"""Verify each searchable page and publish their canonical URLs in the sitemap."""
import json
import re
import sys
import xml.etree.ElementTree as ET
from collections import defaultdict
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://" + (ROOT / "CNAME").read_text().strip()
LANGUAGES = ("zh-Hant", "en", "ja", "id", "vi", "th")
DECISION_ID = re.compile(r"[\u3400-\u9fffA-Za-z]{1,18}[〔［\[]\s*(?:19|20)\d{2}\s*[〕］\]]\s*第?\s*\d+\s*[號号]")
EXCLUDED = {"/404", "/find-motion", "/search", "/type-study", "/versions"}


class Head(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.language = ""
        self.canonicals = []
        self.alternates = defaultdict(list)
        self.descriptions = []
        self.robots = []
        self.open_graph = {}
        self.structured = []
        self.read_schema = False
        self.titles = 0
        self.title = ""
        self.read_title = False
        self.feed(html.partition("</head>")[0])

    def handle_starttag(self, tag, attrs):
        attr = dict(attrs)
        if tag == "html":
            self.language = attr.get("lang", "")
        elif tag == "script" and attr.get("type") == "application/ld+json":
            self.read_schema = True
        elif tag == "meta" and attr.get("property", "").startswith("og:"):
            self.open_graph[attr["property"]] = attr.get("content")
        elif tag == "title":
            self.titles += 1
            self.read_title = True
        elif tag == "link" and attr.get("rel") == "canonical":
            self.canonicals.append(attr.get("href"))
        elif tag == "link" and attr.get("rel") == "alternate" and attr.get("hreflang"):
            self.alternates[attr["hreflang"]].append(attr.get("href"))
        elif tag == "meta" and attr.get("name") == "description":
            self.descriptions.append(attr.get("content", "").strip())
        elif tag == "meta" and attr.get("name") == "robots":
            self.robots.extend(attr.get("content", "").lower().replace(",", " ").split())

    def handle_endtag(self, tag):
        if tag == "title":
            self.read_title = False
        elif tag == "script":
            self.read_schema = False

    def handle_data(self, data):
        if self.read_title:
            self.title += data
        elif self.read_schema:
            self.structured.append(json.loads(data))


def export_path(path):
    if path.name == "index.html":
        return "/" if path.parent == Path(".") else "/" + path.parent.as_posix() + "/"
    return "/" + path.with_suffix("").as_posix()


def language_and_route(url):
    first, _, rest = url[1:].partition("/")
    if first in LANGUAGES[1:]:
        return first, "/" + rest
    return LANGUAGES[0], url


def main():
    out = ROOT / "out"
    groups = defaultdict(dict)
    errors = []
    for file in sorted(out.rglob("*.html")):
        url = export_path(file.relative_to(out))
        language, route = language_and_route(url)
        head = Head(file.read_text(encoding="utf-8"))
        if route in EXCLUDED:
            if "noindex" not in head.robots:
                errors.append(f"{url}: utility or preview page needs noindex")
            continue
        if language in groups[route]:
            errors.append(f"{url}: two HTML files resolve to the same language and route")
        groups[route][language] = (ORIGIN + url, head)

    if "/" not in groups:
        errors.append("missing exported homepage")
    events = json.loads((ROOT / "data/news.json").read_text())["events"]
    by_route = {"/events/" + event["id"]: event for event in events}
    translations = {code: json.loads((ROOT / "public/locales" / (code + ".json")).read_text())
                    for code in LANGUAGES[1:]}
    urls = []
    seen_titles = {}
    for route, editions in groups.items():
        if set(editions) != set(LANGUAGES):
            errors.append(f"{route}: incomplete editions {sorted(editions)}")
            continue
        expected = {code: [url] for code, (url, _) in editions.items()}
        expected["x-default"] = expected[LANGUAGES[0]]
        for language, (url, head) in editions.items():
            if head.language != language:
                errors.append(f"{url}: expected html lang={language}, got {head.language}")
            if head.canonicals != [url]:
                errors.append(f"{url}: expected self-canonical, got {head.canonicals}")
            if head.alternates != expected:
                errors.append(f"{url}: hreflang does not link reciprocally to its six exported editions")
            if "noindex" in head.robots or "none" in head.robots:
                errors.append(f"{url}: content page marked noindex")
            key = (language, head.title.strip())
            if key in seen_titles:
                errors.append(f"{url}: page title duplicates {seen_titles[key]}")
            seen_titles[key] = url
            if head.titles != 1 or not head.title.strip() or len(head.descriptions) != 1 or not head.descriptions[0]:
                errors.append(f"{url}: missing unique title or description tag")
            if head.open_graph.get("og:url") != url or not head.open_graph.get("og:title"):
                errors.append(f"{url}: missing sharing title or incorrect sharing URL")
            if len(head.structured) != 1:
                errors.append(f"{url}: missing or duplicated structured data")
            else:
                entry = head.structured[0]
                if entry.get("url") != url or entry.get("inLanguage") != language:
                    errors.append(f"{url}: structured data identifies the wrong page or language")
                if route.startswith(("/events/", "/reports/")) and not entry.get("headline"):
                    errors.append(f"{url}: editorial record lacks a headline in structured data")
                event = by_route.get(route)
                if event:
                    cited = {doc["url"] for doc in entry.get("citation", [])}
                    if cited != {doc["url"] for doc in event["sources"]}:
                        errors.append(f"{url}: structured citations differ from the curated event sources")
                    title, summary = event["title"], event["summary"]
                    if language != LANGUAGES[0]:
                        title = translations[language].get(title)
                        summary = translations[language].get(summary)
                    if head.open_graph.get("og:title") != title or head.descriptions != [summary]:
                        errors.append(f"{url}: headline or summary does not match the full editorial translation")
                    # Issuing authorities use these exact decision numbers to retrieve a case.
                    for identifier in DECISION_ID.findall(event["summary"]):
                        if identifier not in (summary or ""):
                            errors.append(f"{url}: translated summary lost source decision number {identifier}")
            urls.append(url)
        primary = editions[LANGUAGES[0]][1]
        for language in LANGUAGES[1:]:
            url, head = editions[language]
            if head.descriptions == primary.descriptions:
                errors.append(f"{url}: description repeats the Chinese edition")
            if route.startswith(("/events/", "/reports/")) and head.title == primary.title:
                errors.append(f"{url}: editorial title repeats the Chinese edition")
    if errors:
        for error in errors[:40]:
            print(error, file=sys.stderr)
        sys.exit(f"{len(errors)} search export issue(s)")
    sitemap = ET.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    for url in sorted(urls):
        ET.SubElement(ET.SubElement(sitemap, "url"), "loc").text = url
    ET.indent(sitemap)
    ET.ElementTree(sitemap).write(out / "sitemap.xml", encoding="utf-8", xml_declaration=True)
    print(f"Verified canonical URLs, reciprocal language links and metadata for {len(groups)} pages in six languages. Published {len(urls)} sitemap URLs.")


if __name__ == "__main__":
    main()
