"""Verify the translations of text actually published in the static export."""
import json
import re
import sys
from collections import Counter
from decimal import Decimal
from html.parser import HTMLParser
from pathlib import Path

EXPORT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("out")
LOCALES = ("en", "ja", "id", "vi", "th")
CHINESE = re.compile(r"[\u3400-\u9fff]")
ATTRIBUTES = {"aria-label", "aria-description", "placeholder", "alt", "title", "data-label"}
LANGUAGE_NAMES = {"繁體中文", "日本語", "English", "Bahasa Indonesia", "Tiếng Việt", "ไทย"}


class PageText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ignored = 0
        self.strings = set()

    def add(self, value):
        value = value.strip()
        if value not in LANGUAGE_NAMES and CHINESE.search(value):
            self.strings.add(value)

    def handle_starttag(self, tag, attrs):
        if tag in ("style", "script", "noscript", "title"):
            self.ignored += 1
        if not self.ignored:
            metadata = dict(attrs)
            for name, value in attrs:
                if value and name in ATTRIBUTES:
                    self.add(value)

    def handle_endtag(self, tag):
        if tag in ("style", "script", "noscript", "title"):
            self.ignored -= 1

    def handle_data(self, value):
        if not self.ignored:
            self.add(value)


seen = {}
identifiers = set()
agency_terms = set()
sources = set()
foreign_titles = set()
NEXT_DATA = re.compile(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>', re.S)
AGENCY_FIELDS = {"violationType", "violationTypeDesc", "description", "comment", "parameterDesc",
                 "rncDetectionDesc", "rncResolutionDesc", "agencyType", "status"}
ID_FIELDS = {"violationId", "violationCode", "standardUnit", "parameterCode", "facilityId"}
chinese_titles = json.loads((Path(__file__).resolve().parents[1] / "lib/zh-source-text.json").read_text())
for page in sorted(EXPORT.rglob("*.html")):
    # Chinese source text is the dictionary key. Foreign HTML has its own export audit.
    if page.relative_to(EXPORT).parts[0] in LOCALES or page.stem in LOCALES:
        continue
    document = PageText()
    html = page.read_text()
    document.feed(html)
    if page.parent.name == "companies" and page.name.startswith("tw-"):
        props = json.loads(NEXT_DATA.search(html)[1])["props"]["pageProps"]
        for field, values, *_ in props.get("epa", {}).get("columns", []):
            if field in ID_FIELDS:
                identifiers.update(value for value in values if isinstance(value, str) and value)
            if field in AGENCY_FIELDS:
                agency_terms.update(value.strip() for value in values if isinstance(value, str)
                                    and re.search("[A-Za-z]{2}", value) and value not in {"N/A", "pH"}
                                    and not re.fullmatch("[A-Z./-]{1,5}", value)
                                    and not value.startswith("http"))
    if page.parent.name == "events":
        props = json.loads(NEXT_DATA.search(html)[1])["props"]["pageProps"]
        for source in (props.get("event") or {}).get("sources", []):
            if source.get("title"):
                sources.add(source["title"].strip())
                if not source.get("language", "zh").startswith("zh"):
                    foreign_titles.add(source["title"].strip())
    for value in document.strings:
        seen.setdefault(value, page.relative_to(EXPORT))

# Year selection exposes chemical names and document IDs that do not appear in
# the latest year's server-rendered table. Review the whole published series.
data_dir = Path(__file__).resolve().parents[1] / "data"
annual = json.loads((data_dir / "annual-emissions.json").read_text())
chemical_names = set()
form_counts = Counter()
documents = set()
ghg_count = 0
errors = []
for site, years in annual["sites"].items():
    for year, series in years.items():
        if "ghg" in series:
            ghg_count += 1
        for name, chemical, unit, form, plant, doc, *quantities in series.get("tri", []):
            if doc in documents or (form == "A" and any(q is not None for q in quantities)):
                errors.append(f"Duplicate TRI form or quantity on Form A: {doc}")
            if len(quantities) != 4 or unit not in {"Pounds", "Grams"}:
                errors.append(f"Unexpected release fields: {doc}")
            documents.add(doc)
            form_counts[int(year)] += 1
            chemical_names.add(name)
            identifiers.update((chemical, plant, doc))
for filing in annual["triFiles"]:
    if form_counts[filing["year"]] != filing["forms"]:
        errors.append(f"TRI form count differs from the source manifest: {filing['year']}")
if ghg_count != annual["ghgReports"]:
    errors.append("GHGRP report count differs from the source manifest")
for term in chemical_names:
    if not chinese_titles.get(term):
        errors.append(f"zh-Hant missing a TRI chemical: {term}")
companies = json.loads((data_dir / "epa-data.json").read_text())
facility_names = {facility["name"] for company in companies for facility in company["facilities"]}
for lang in LOCALES:
    messages = json.loads((EXPORT / "locales" / (lang + ".json")).read_text())
    # A stock code must retain its registered issuer and a facility its EPA identity.
    for company in companies:
        legal_name = company.get("englishName")
        if legal_name and messages.get(company["name"], company["name"]) != legal_name:
            errors.append(f'{lang} company {company["companyCode"]} does not match its registered name: {legal_name}')
    for name in facility_names:
        if messages.get(name, name) != name:
            errors.append(f"{lang} changed an EPA facility name: {name}")
    for text, path in seen.items():
        if not messages.get(text):
            errors.append(f"{lang} {path} {text[:130]}")
    for term in agency_terms | sources | chemical_names:
        if not messages.get(term):
            errors.append(f"{lang} missing agency term or source title: {term[:90]}")
    for original, localized in messages.items():
        aggregate = re.fullmatch(r"([\d,]+) 筆（US\$([\d,.]+)\s*(萬|億)?）", original)
        if not aggregate:
            continue
        count, amount, scale = aggregate.groups()
        dollars = Decimal(amount.replace(",", "")) * {None: 1, "萬": 10000, "億": 100000000}[scale]
        displayed = re.findall(r"\d+", localized.replace(",", "").replace(".", ""))
        if displayed != [count.replace(",", ""), str(int(dollars))]:
            errors.append(f"{lang} incorrect count or dollar amount: {original} -> {localized}")
    for term in identifiers:
        if messages.get(term, term) != term:
            errors.append(f"{lang} changed a record identifier: {term}")
    if any("經同意非營利使用" in text for text in messages):
        errors.append(f"{lang} contains a removed source notice")
for title in foreign_titles:
    if not chinese_titles.get(title):
        errors.append(f"zh-Hant missing a foreign source title: {title[:100]}")
for term in agency_terms:
    if not CHINESE.search(term) and not chinese_titles.get(term):
        errors.append(f"zh-Hant missing an EPA translation: {term[:100]}")
if errors:
    print("\n".join(errors[:50]))
    sys.exit(f"{len(errors)} missing or outdated translations")
print(f"Verified {len(seen)} published strings, {len(agency_terms)} EPA terms, {len(chemical_names)} TRI chemical names and {len(identifiers)} record identifiers across six languages.")
