"""Read aggregate measurements from a Search Console Performance ZIP or directory."""

import csv
from datetime import date
from io import StringIO
from pathlib import Path
from zipfile import ZipFile


def read_tables(source):
    if source.is_dir():
        for path in source.rglob("*.csv"):
            yield path.read_text(encoding="utf-8-sig")
    else:
        with ZipFile(source) as archive:
            for entry in archive.infolist():
                if entry.filename.lower().endswith(".csv") and "__MACOSX/" not in entry.filename:
                    yield archive.read(entry).decode("utf-8-sig")


def parse_performance_export(source: Path):
    columns = {
        "date": {"date", "日期"}, "clicks": {"clicks", "點擊", "點擊次數", "總點擊次數"},
        "impressions": {"impressions", "曝光", "曝光次數", "總曝光次數"},
        "position": {"position", "average position", "排名", "平均排名", "刊登位置", "平均排序"},
        "query": {"top queries", "query", "熱門查詢", "熱門搜尋查詢", "查詢", "熱門查詢項目"},
    }
    daily, opportunities, query_count = [], None, None
    for table in read_tables(source):
        reader = csv.DictReader(StringIO(table))
        fields = {c: hdr for hdr in (reader.fieldnames or []) for c, names in columns.items()
                  if hdr.strip().lower() in names}
        if not ({"date", "query"} & fields.keys()):
            continue
        if not {"clicks", "impressions", "position"} <= fields.keys():
            raise ValueError("Expected a single-period Performance export with clicks, impressions and position")
        if ("date" in fields and daily) or ("query" in fields and query_count is not None):
            raise ValueError("The input includes multiple Performance exports; use one range at a time")
        count = near = 0
        for row in reader:
            values = {k: float(row[h].strip().replace(",", "")) for k, h in fields.items()
                      if k in ("clicks", "impressions", "position")}
            if values["clicks"] < 0 or values["impressions"] < 0 or values["clicks"] > values["impressions"]:
                raise ValueError("Invalid counts in the Performance export")
            if "date" in fields:
                day = row[fields["date"]].strip().replace("/", "-")
                year, month, day_number = (int(i) for i in day.split("-"))
                daily.append((date(year, month, day_number), values))
            else:
                count += 1
                near += 8 <= values["position"] <= 30 and values["impressions"] >= 10
        if "query" in fields:
            query_count, opportunities = count, near
    if not daily and query_count is None:
        raise ValueError("No standard English or Traditional Chinese date or query table in the Performance export")
    report = {"status": "measured" if daily or query_count else "no_data", "source": "local_performance_export",
              "returned_query_count": query_count, "queries_position_8_to_30_min_10_impressions": opportunities,
              "periods": [], "change_vs_previous_28_days": None}
    if daily:
        dates = [d for d, _ in daily]
        if len(set(dates)) != len(dates):
            raise ValueError("Overlapping date rows in Performance export")
        clicks = sum(int(row["clicks"]) for _, row in daily)
        impressions = sum(int(row["impressions"]) for _, row in daily)
        report["periods"].append({"startDate": str(min(dates)), "endDate": str(max(dates)),
                                  "reported_days": len(dates), "totals": {
                                      "clicks": clicks, "impressions": impressions,
                                      "ctr": clicks / impressions if impressions else None,
                                      "position": (sum(row["position"] * row["impressions"] for _, row in daily)
                                                   / impressions if impressions else None)},
                                  "position_method": "weighted mean of rounded daily export positions"})
    return report
