"""Check the reader-facing routes, sources and local links of a static build."""
import json
import sys
import xml.etree.ElementTree as ET
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "out"


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags = Counter()
        self.ids = Counter()
        self.targets = set()
        self.anchors = set()
        self.link_languages = set()

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        self.tags[tag] += 1
        if fields.get("id"):
            self.ids[fields["id"]] += 1
        attribute = {"a": "href", "link": "href", "script": "src", "img": "src", "form": "action"}.get(tag)
        if attribute and fields.get(attribute):
            self.targets.add(fields[attribute])
        if tag == "a" and fields.get("href"):
            self.anchors.add(fields["href"])
        if tag == "a" and fields.get("hreflang"):
            self.link_languages.add((fields.get("href"), fields["hreflang"]))


def review():
    pages = {}
    errors = []
    for file in OUT.rglob("*.html"):
        path = "/" if file == OUT / "index.html" else "/" + file.relative_to(OUT).with_suffix("").as_posix()
        page = Page()
        page.feed(file.read_text(encoding="utf-8"))
        pages[path] = page
        if page.tags["h1"] != 1 or page.tags["main"] != 1:
            errors.append(f"{path} needs one main landmark and one page title")
        errors.extend(f"{path} duplicate id {key}" for key, count in page.ids.items() if count > 1)

    required = {"/", "/search", "/companies", "/places", "/map", "/reports", "/about", "/404", "/versions"}
    companies = json.loads((ROOT / "data/epa-data.json").read_text())
    for company in companies:
        path = "/companies/" + company["id"]
        required.add(path)
        required.update(path + "/facilities/" + str(f["facilityId"]) for f in company["facilities"])
    events = json.loads((ROOT / "data/news.json").read_text())["events"]
    for event in events:
        path = "/events/" + event["id"]
        required.add(path)
        if path in pages:
            for source in event["sources"]:
                if source.get("language") and (source["url"], source["language"]) not in pages[path].link_languages:
                    errors.append(f"{path} missing the document language on {source['url']}")
                for key in ("url", "archiveUrl"):
                    if source.get(key) and source[key] not in pages[path].targets:
                        errors.append(f"{path} missing source link {source[key]}")
            if event["sources"] and "sources" not in pages[path].ids:
                errors.append(f"{path} missing the sources section targeted by search results")
    if events and "/search" in pages:
        targets = pages["/search"].targets
        result_links = {href for href in targets if href.startswith("/events/") and not urlsplit(href).fragment}
        if not result_links:
            errors.append("the public search page needs event results in its initial HTML")
        sourced_events = {"/events/" + event["id"] for event in events if event["sources"]}
        for href in sorted(result_links):
            if urlsplit(href).path in sourced_events and href + "#sources" not in targets:
                errors.append(f"search result {href} is missing its evidence shortcut")
    required.update("/reports/" + file.stem for file in (ROOT / "content/reports").glob("*.js") if file.stem != "index")
    errors.extend(f"missing page {path}" for path in sorted(required - pages.keys()))

    for path, page in pages.items():
        for target in page.targets:
            url = urlsplit(urljoin("https://preview.invalid" + path, target))
            if url.hostname != "preview.invalid":
                continue
            local = unquote(url.path).rstrip("/") or "/"
            if local == "/versions" and path != "/versions":
                errors.append(f"{path} includes a design review link in the public layout")
            if local not in pages and not (OUT / local.lstrip("/")).is_file():
                errors.append(f"{path} links to missing {target}")
    # Follow the same links a reader without JavaScript can follow, starting at each
    # language's own homepage. The sitemap and noindex search tools do not count as navigation.
    sitemap = ET.parse(OUT / "sitemap.xml")
    indexable = {urlsplit(item.text).path for item in sitemap.findall(".//{*}loc")}
    prefixes = {"/" + prop.stem for prop in (ROOT / "public/locales").glob("*.json")}
    def homepage(path):
        first = "/" + path.lstrip("/").partition("/")[0]
        return first if first in prefixes else "/"

    for start in ["/", *sorted(prefixes)]:
        queue = [start]
        reached = set()
        while queue:
            page_url = queue.pop()
            if page_url in reached or page_url not in indexable or page_url not in pages:
                continue
            reached.add(page_url)
            for href in pages[page_url].anchors:
                dest = urlsplit(urljoin("https://formosaoversee.com" + page_url, href))
                path = unquote(dest.path).rstrip("/") or "/"
                if dest.hostname == "formosaoversee.com" and homepage(path) == start and path not in reached:
                    queue.append(path)
        expected = {path for path in indexable if homepage(path) == start}
        for path in sorted(expected - reached):
            errors.append(f"{path} is unreachable from {start} through same-language page links")
    return len(pages), errors


if __name__ == "__main__":
    total, errors = review()
    if errors:
        sys.exit("\n".join(errors))
    print(f"Verified {total} exported pages, links, landmarks, event sources and crawlability from each language homepage.")
