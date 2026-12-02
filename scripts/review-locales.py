"""Verify the translations of text actually published in the static export."""
import json
import re
import sys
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
        if tag in ("style", "script", "noscript"):
            self.ignored += 1
        if not self.ignored:
            metadata = dict(attrs)
            if tag == "meta" and metadata.get("name") == "description" and metadata.get("content"):
                self.add(metadata["content"])
            for name, value in attrs:
                if value and name in ATTRIBUTES:
                    self.add(value)

    def handle_endtag(self, tag):
        if tag in ("style", "script", "noscript"):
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

errors = []
for lang in LOCALES:
    messages = json.loads((EXPORT / "locales" / (lang + ".json")).read_text())
    for text, path in seen.items():
        if not messages.get(text):
            errors.append(f"{lang} {path} {text[:130]}")
    for term in agency_terms | sources:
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
print(f"Verified {len(seen)} published strings, {len(agency_terms)} EPA terms and {len(identifiers)} record identifiers across six languages.")
