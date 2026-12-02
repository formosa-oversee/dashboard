"""Check the reader-facing routes, sources and local links of a static build."""
import json
import sys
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

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        self.tags[tag] += 1
        if fields.get("id"):
            self.ids[fields["id"]] += 1
        attribute = {"a": "href", "link": "href", "script": "src", "img": "src", "form": "action"}.get(tag)
        if attribute and fields.get(attribute):
            self.targets.add(fields[attribute])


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
                for key in ("url", "archiveUrl"):
                    if source.get(key) and source[key] not in pages[path].targets:
                        errors.append(f"{path} missing source link {source[key]}")
    required.update("/reports/" + file.stem for file in (ROOT / "content/reports").glob("*.js") if file.stem != "index")
    errors.extend(f"missing page {path}" for path in sorted(required - pages.keys()))

    for path, page in pages.items():
        for target in page.targets:
            url = urlsplit(urljoin("https://preview.invalid" + path, target))
            if url.hostname != "preview.invalid":
                continue
            local = unquote(url.path).rstrip("/") or "/"
            if local not in pages and not (OUT / local.lstrip("/")).is_file():
                errors.append(f"{path} links to missing {target}")
    return len(pages), errors


if __name__ == "__main__":
    total, errors = review()
    if errors:
        sys.exit("\n".join(errors))
    print(f"Verified {total} exported pages, local links, landmarks and event source links.")
