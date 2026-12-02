"""Join official EPA TRI Basic CSVs and the GHGRP direct-emitter workbook to verified plants.

Usage: python3 scripts/build-annual-emissions.py --dir /path/to/EPA/downloads
The GHGRP workbook reader requires openpyxl. CI consumes the committed result.
"""
import argparse
import csv
import hashlib
import json
import re
from collections import Counter
from decimal import Decimal
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
TRI_PAGE = "https://www.epa.gov/toxics-release-inventory-tri-program/tri-basic-data-files-calendar-years-1987-present"
TRI_URL = "https://data.epa.gov/efservice/downloads/tri/mv_tri_basic_download/{year}_US/csv"
GHG_PAGE = "https://www.epa.gov/ghgreporting/data-sets"
GHG_URL = "https://www.epa.gov/system/files/other-files/2024-10/2023_data_summary_spreadsheets.zip"
# EPA's Superfund site history identifies 2018 as the end of Formosa's operation in Delaware City.
# https://cumulis.epa.gov/supercpad/SiteProfiles/index.cfm?fuseaction=second.cleanup&id=0300091
END_YEARS = {"110000338536": 2018}


# The Arizona SEC prospectus states incorporation in November 2020 and 100% TSMC ownership.
# https://www.sec.gov/Archives/edgar/data/1046179/000119312522108080/d257631d424b5.htm
# Nan Ya America identifies its establishment in 1989 with 100% investment by Nan Ya Taiwan,
# and lists the Batchelor plant. Only accept TRI forms actually identifying Nan Ya at this site.
# https://nanyaamericasc.com/about_nanya_america.html
FIRST_FULL_YEAR = {"110071274693": 2021, "110002066120": 1990}


def in_period(site, year):
    since = site.get("controlSince")
    if site["registryId"] in FIRST_FULL_YEAR:
        return year >= FIRST_FULL_YEAR[site["registryId"]]
    if not since or year >= END_YEARS.get(site["registryId"], 9999):
        return False
    # The legacy crosswalk uses January 1 for some year-only acquisition dates.
    # Start with the following calendar year so no transition year is included.
    return year > int(since[:4])


def amount(raw):
    if raw is None or str(raw).strip().upper() in {"", "NA", "N/A", "NO", "NO DATA"}:
        return None
    value = Decimal(str(raw).strip().replace(",", ""))
    if not value.is_finite() or value < 0:
        raise ValueError(f"Unexpected release quantity: {raw!r}")
    return int(value) if value == value.to_integral_value() else float(value)


def register(sites, key):
    result = {}
    for site in sites:
        for program_id in site["programIds"].get(key, []):
            if program_id in result and result[program_id]["registryId"] != site["registryId"]:
                raise ValueError(f"Conflicting EPA crosswalk for {program_id}")
            result[program_id] = site
    return result


def tri_file(path, year, plants, output, chemicals, audit):
    records = set()
    with path.open(encoding="utf-8-sig", errors="replace", newline="") as source:
        reader = csv.reader(source)
        fields = {re.sub(r"^\d+\.\s*", "", name.strip()): i for i, name in enumerate(next(reader))}
        required = ["YEAR", "TRIFD", "FRS ID", "DOC_CTRL_NUM", "CHEMICAL", "TRI CHEMICAL/COMPOUND ID",
                    "FORM TYPE", "UNIT OF MEASURE", "5.1 - FUGITIVE AIR", "5.2 - STACK AIR", "5.3 - WATER", "ON-SITE RELEASE TOTAL"]
        index = [fields[name] for name in required]
        for row in reader:
            if not row or row[index[1]] not in plants:
                continue
            filing_year, plant, frs, number, name, chemical, form, unit, fugitive, stack, water, total = [row[i].strip() for i in index]
            site = plants[plant]
            if int(filing_year) != year or not number:
                raise ValueError(f"Invalid document/year in {path.name}")
            if site["registryId"] == "110002066120" and "NAN YA" not in row[fields["FACILITY NAME"]].upper():
                audit["differentOperator"] += 1
                continue
            if not in_period(site, year):
                audit["outsideVerifiedPeriod"] += 1
                continue
            if frs and frs != site["registryId"]:
                audit["differentFRS"] += 1
                continue
            if number in records:
                raise ValueError(f"Duplicate TRI form {number}")
            if not chemical or '�' in name or unit not in {"Pounds", "Grams"} or form not in {"A", "R"}:
                raise ValueError(f"Unknown chemical, form or unit on {number}: {name!r}, {form!r}, {unit!r}")
            records.add(number)
            # Each Form A is an alternate-threshold certification without a reported amount.
            # Some Basic files display zero for its numeric columns.
            values = [None] * 4 if form == "A" else [amount(x) for x in (fugitive, stack, water, total)]
            label = (name, chemical)
            chemicals.add(label)
            target = output.setdefault(site["registryId"], {}).setdefault(str(year), {})
            target.setdefault("tri", []).append([name, chemical, unit, form, plant, number, *values])
    return len(records)


def ghg_file(path, plants, output, audit):
    from openpyxl import load_workbook
    with ZipFile(path) as archive:
        book = load_workbook(BytesIO(archive.read("ghgp_data_by_year_2023.xlsx")), read_only=True, data_only=True)
    sheet = book["Direct Point Emitters"]
    rows = iter(sheet.values)
    header = next(row for row in rows if row[0] == "Facility Id")
    annual = {i: int(str(label)[:4]) for i, label in enumerate(header)
              if re.fullmatch(r"\d{4} Total reported direct emissions", str(label))}
    if not annual:
        raise ValueError("Missing annual direct-emissions columns")
    count = 0
    for row in rows:
        plant = str(row[0])
        if plant not in plants:
            continue
        site = plants[plant]
        if row[1] is not None and str(row[1]).strip() != site["registryId"]:
            audit["differentGHGFRS"] += 1
            continue
        for column, year in annual.items():
            value = amount(row[column])
            if value is None or not in_period(site, year):
                continue
            target = output.setdefault(site["registryId"], {}).setdefault(str(year), {})
            if "ghg" in target:
                raise ValueError(f"Duplicate direct-emitter record for {plant}, {year}")
            target["ghg"] = {"facilityId": plant, "tonnesCO2e": value}
            count += 1
    book.close()
    return count


def aosta_file(path):
    from openpyxl import load_workbook
    book = load_workbook(path, read_only=True, data_only=True)
    rows = iter(book["data"].values)
    header = next(row for row in rows if row[0] == "REGISTRY_CODE")
    matches = [dict(zip(header, row)) for row in rows if
               row[0] == "IT" and str(row[3]) == "73" and row[4] == "IT-A-92"]
    if len(matches) != 1:
        raise ValueError("Expected exactly one Italian installation IT 73 / IT-A-92")
    row = matches[0]
    # Walsin Lihwa's acquisition closed 1 December 2022, per Cogne's notice.
    years = {key[-4:]: value for key, value in row.items() if
             re.fullmatch(r"VERIFIED_EMISSIONS_\d{4}", str(key)) and int(key[-4:]) >= 2023
             and isinstance(value, (int, float))}
    if not years:
        raise ValueError("No verified emissions in the ownership period")
    target = ROOT / "data/aosta-ets.json"
    info = json.loads(target.read_text())
    info.update(facility=row["INSTALLATION_NAME"], registry="IT", installation="73", permitId="IT-A-92",
                extractedByCommission=book["Read Me"]["B1"].value.date().isoformat(),
                sha256=hashlib.sha256(path.read_bytes()).hexdigest(), years=dict(sorted(years.items())))
    target.write_text(json.dumps(info, ensure_ascii=False, indent=2) + "\n")
    book.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dir", type=Path, required=True)
    parser.add_argument("--eu", type=Path, help="EU Registry verified-emissions workbook for the Aosta permit")
    parser.add_argument("--first", type=int, default=1987)
    parser.add_argument("--last", type=int, default=2024)
    parser.add_argument("--output", type=Path, default=ROOT / "data/annual-emissions.json")
    args = parser.parse_args()
    sites = json.loads((ROOT / "data/echo-programs.json").read_text())["sites"]
    plants = register(sites, "toxics")
    output, audit, chemicals, files = {}, Counter(), set(), []
    for year in range(args.first, args.last + 1):
        path = args.dir / f"tri-{year}.csv"
        filings = tri_file(path, year, plants, output, chemicals, audit)
        files.append({"year": year, "forms": filings, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()})
    ghg = args.dir / "ghg.zip"
    ghg_count = ghg_file(ghg, register(sites, "ghg"), output, audit)
    for annual in output.values():
        for year in annual.values():
            if "tri" in year:
                year["tri"].sort(key=lambda row: (row[0], row[5]))
    result = {"triSource": TRI_PAGE, "triFile": TRI_URL, "ghgSource": GHG_PAGE, "ghgFile": GHG_URL,
              "triFiles": files, "ghgSHA256": hashlib.sha256(ghg.read_bytes()).hexdigest(),
              "ghgReports": ghg_count, "sites": output}
    args.output.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + "\n")
    if args.eu:
        aosta_file(args.eu)
    print(f"{len(output)} facilities; {sum(f['forms'] for f in files)} TRI forms; {len(chemicals)} chemicals; "
          f"{ghg_count} annual GHG reports. Exclusions: {dict(audit)}.")


if __name__ == "__main__":
    main()
