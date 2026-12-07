"""Measure search discovery on public HTML without running client-side JavaScript."""

import argparse
import csv
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import sys
from urllib.request import Request, urlopen
from urllib.robotparser import RobotFileParser
import xml.etree.ElementTree as ET
from zipfile import BadZipFile

from search_console_export import parse_performance_export
from search_measurements import EVENT, EVENT_PATH, QUESTIONS, SITE, check_answers, measure_openai, search_console

ROOT = Path(__file__).resolve().parents[1]
USER_AGENT = "FormosaOversee-Monitor/1.0 (+https://github.com/formosa-oversee/dashboard)"


class PublicHTML(HTMLParser):
    def __init__(self):
        super().__init__()
        self.lang = self.canonical = ""
        self.alternates = {}
        self.links = set()
        self.in_heading = False
        self.heading = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "html":
            self.lang = a.get("lang", "")
        if tag == "link":
            rel = a.get("rel", "").lower().split()
            if "canonical" in rel:
                self.canonical = a.get("href", "")
            if "alternate" in rel and "hreflang" in a:
                self.alternates[a["hreflang"].lower()] = a.get("href")
        if tag == "h1":
            self.in_heading = True
        if tag == "a":
            self.links.add(a.get("href"))

    def handle_endtag(self, tag):
        if tag == "h1":
            self.in_heading = False

    def handle_data(self, text):
        if self.in_heading:
            self.heading.append(text)


def get(url):
    with urlopen(Request(url, headers={"User-Agent": USER_AGENT}), timeout=20) as response:
        return response.read().decode("utf-8")


def locale_path(lang):
    return EVENT_PATH if lang == "zh-Hant" else f"/{lang}{EVENT_PATH}"


def language_tags(lang):
    return ("zh-hant", "zh-hant-tw", "zh-tw") if lang == "zh-Hant" else (lang,)


def site_probe(origin, event):
    expected_urls = {lang: SITE + locale_path(lang) for lang in QUESTIONS}
    official = {s["url"] for s in event["sources"] if s["kind"] == "official"}
    try:
        sitemap = ET.fromstring(get(origin + "/sitemap.xml"))
        if sitemap.tag != "{http://www.sitemaps.org/schemas/sitemap/0.9}urlset":
            raise ValueError("Expected a sitemap urlset")
        urls = {n.text for n in sitemap.findall("{*}url/{*}loc")}
        sitemap_result = {"status": "measured", "listed_urls": len(urls)}
    except (OSError, ValueError, ET.ParseError) as e:
        urls = set()
        sitemap_result = {"status": "error", "error": str(e)}

    try:
        robots = RobotFileParser()
        robots.parse(get(origin + "/robots.txt").splitlines())
        sitemap_advertised = SITE + "/sitemap.xml" in (robots.site_maps() or [])
        search_agents = ("Googlebot", "bingbot", "OAI-SearchBot")
        access = {bot: all(robots.can_fetch(bot, url) for url in expected_urls.values()) for bot in search_agents}
        robots_result = {"status": "measured", "sitemap_advertised": sitemap_advertised,
                         "permits_sample": access, "passed": sitemap_advertised and all(access.values())}
    except (OSError, ValueError) as exc:
        robots_result = {"status": "error", "error": str(exc), "passed": False}

    def probe(lang):
        observed = {"language": lang, "url": expected_urls[lang]}
        try:
            page = PublicHTML()
            page.feed(get(origin + locale_path(lang)))
            expected_heading = event["title"]
            if lang != "zh-Hant":
                dictionary = json.loads((ROOT / "public" / "locales" / f"{lang}.json").read_text())
                expected_heading = dictionary[event["title"]]
            heading = " ".join("".join(page.heading).split())
            checks = {"language": page.lang.lower() in language_tags(lang),
                      "event_title": heading == " ".join(expected_heading.split()),
                      "canonical": page.canonical == expected_urls[lang],
                      "all_alternates": all(any(page.alternates.get(t) == url for t in language_tags(k))
                                            for k, url in expected_urls.items())
                                        and page.alternates.get("x-default") == expected_urls["zh-Hant"],
                      "primary_source_link": bool(official & page.links),
                      "in_sitemap": expected_urls[lang] in urls}
            return {**observed, "status": "measured", "checks": checks, "passed": all(checks.values())}
        except (OSError, ValueError, KeyError) as e:
            return {**observed, "status": "error", "error": str(e), "passed": False}

    with ThreadPoolExecutor(max_workers=3) as pool:
        pages = list(pool.map(probe, QUESTIONS))
    return {"sample": EVENT, "sitemap": sitemap_result, "robots": robots_result, "pages": pages,
            "passing_pages": sum(p["passed"] for p in pages), "sample_size": len(pages)}


def summary(report):
    technical = report["technical"]
    lines = ["## Search discovery", "", f"Observed {report['observed_at']}", "",
             f"* Localized event pages passing every public HTML check: {technical['passing_pages']} / {technical['sample_size']}",
             f"* URLs in the live sitemap: {technical['sitemap'].get('listed_urls', 'unavailable')}"]
    robots = technical["robots"]
    lines.append(f"* Sitemap advertised and sampled pages open to search crawlers in robots.txt: {robots['passed']}")
    if "previous_passing_pages" in technical:
        lines.append(f"* Previous observation on {technical['previous_observed_at']}: {technical['previous_passing_pages']} passing pages")
    for page in technical["pages"]:
        if not page["passed"]:
            issues = ", ".join(k for k, v in page.get("checks", {}).items() if not v) or page.get("error")
            lines.append(f"  * {page['language']}: {issues}")
    gsc = report["search_console"]
    lines.append(f"* Search Console: {gsc['status']}")
    if gsc["status"] == "measured" and gsc["periods"]:
        current = gsc["periods"][0]
        data = current["totals"]
        lines.append(f"  * {current['startDate']} to {current['endDate']}: {data['clicks']} clicks, "
                     f"{data['impressions']} impressions")
        if data["position"] is not None and data["ctr"] is not None:
            lines.append(f"  * CTR {data['ctr']:.1%}, mean position {data['position']:.1f}")
    if gsc.get("queries_position_8_to_30_min_10_impressions") is not None:
        lines.append(f"  * {gsc['queries_position_8_to_30_min_10_impressions']} returned queries with at least 10 impressions and position 8–30")
    if gsc.get("change_vs_previous_28_days"):
        delta = gsc["change_vs_previous_28_days"]
        lines.append(f"  * Previous 28 days comparison: clicks {delta['clicks']:+g}, impressions {delta['impressions']:+g}")
    ai = report["ai"]
    lines.append(f"* AI citations: {ai['status']}")
    if "engine" in ai:
        lines.append(f"  * {ai['engine']} ({ai['model']}) on {ai['observed_at']}: "
                     f"{ai['expected_event_citations']} cited the event in {ai['measured_answers']} measured answers. "
                     f"{ai['supported_answers']} supported of {ai['reviewed_answers']} human- or evidence-reviewed answers.")
    return "\n".join(lines) + "\n"


def history_row(report):
    technical, ai, gsc = report["technical"], report["ai"], report["search_console"]
    period = next(iter(gsc.get("periods", [])), {})
    totals = period.get("totals") or {}
    return {
        "observed_at": report["observed_at"], "origin": report["origin"], "revision": report.get("revision"),
        "passing_pages": technical["passing_pages"], "sample_size": technical["sample_size"],
        "sitemap_urls": technical["sitemap"].get("listed_urls"),
        "robots_passed": technical.get("robots", {}).get("passed"), "gsc_status": gsc["status"],
        "gsc_start": period.get("startDate"), "gsc_end": period.get("endDate"),
        "clicks": totals.get("clicks"), "impressions": totals.get("impressions"),
        "ctr": totals.get("ctr"), "position": totals.get("position"),
        "ai_status": ai["status"], "ai_engine": ai.get("engine"), "ai_model": ai.get("model"),
        "ai_observed_at": ai.get("observed_at"), "measured_answers": ai.get("measured_answers"),
        "event_citations": ai.get("expected_event_citations"), "reviewed_answers": ai.get("reviewed_answers"),
        "supported_answers": ai.get("supported_answers"),
    }


def write_history(report, out, previous, previous_file):
    current = history_row(report)
    rows = {}
    if previous:
        path = previous_file.with_name("history.csv")
        if path.is_file():
            with path.open(newline="", encoding="utf-8") as source:
                rows.update((r["observed_at"], r) for r in csv.DictReader(source) if r["origin"] == current["origin"])
        rows[previous["observed_at"]] = history_row(previous)
    rows[current["observed_at"]] = current
    with (out / "history.csv").open("w", newline="", encoding="utf-8") as dest:
        writer = csv.DictWriter(dest, fieldnames=list(current))
        writer.writeheader()
        writer.writerows(rows[key] for key in sorted(rows))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", default=SITE, help="Where to fetch the deployed pages")
    parser.add_argument("--out", type=Path, required=True, help="Directory for dated evidence")
    parser.add_argument("--previous", type=Path, help="A prior observation.json for comparison")
    parser.add_argument("--gsc-export", type=Path, help="Private Search Console Performance ZIP or extracted directory")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--ai-observations", type=Path, help="Import observed answers with actual citations")
    group.add_argument("--run-ai", action="store_true", help="Authorize up to six provider API calls for this run")
    args = parser.parse_args()
    now = datetime.now(timezone.utc)
    event = next(e for e in json.loads((ROOT / "data/news-events.json").read_text()) if e["id"] == EVENT)
    technical = site_probe(args.origin.rstrip("/"), event)
    previous = None
    if args.previous and args.previous.is_file():
        old = json.loads(args.previous.read_text())
        if old.get("version") == 1 and old.get("origin") == args.origin and old["technical"]["sample"] == EVENT:
            previous = old
            technical.update(previous_passing_pages=old["technical"]["passing_pages"], previous_observed_at=old["observed_at"])
    report = {"version": 1, "observed_at": now.isoformat(), "origin": args.origin,
              "revision": os.getenv("GITHUB_SHA"), "technical": technical}
    try:
        report["search_console"] = (parse_performance_export(args.gsc_export) if args.gsc_export else search_console(now.date()))
    except (OSError, ValueError, BadZipFile) as e:
        report["search_console"] = {"status": "error", "error": ("Could not read a valid Performance export" if args.gsc_export else str(e))}
    try:
        observation = None
        if args.run_ai:
            model = os.getenv("SEO_AI_MODEL") or "gpt-4.1-mini"
            observation = measure_openai(model, now.isoformat())
        elif args.ai_observations:
            observation = json.loads(args.ai_observations.read_text())
        known_sources = [url for s in event["sources"] if s["kind"] == "official" for url in (s["url"], s.get("archiveUrl")) if url]
        report["ai"] = (check_answers(observation, known_sources) if observation is not None else
                        {"status": "unmeasured", "questions": QUESTIONS})
    except (OSError, ValueError, KeyError, TypeError) as e:
        report["ai"] = {"status": "error", "error": str(e)}
    args.out.mkdir(parents=True, exist_ok=True)
    write_history(report, args.out, previous, args.previous)
    (args.out / "observation.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    details = summary(report)
    (args.out / "summary.md").write_text(details)
    print(details)
    return int(technical["passing_pages"] != len(QUESTIONS) or not technical["robots"]["passed"] or bool(report["ai"].get("errors"))
               or any(report[k]["status"] == "error" for k in ("ai", "search_console")))


if __name__ == "__main__":
    sys.exit(main())
