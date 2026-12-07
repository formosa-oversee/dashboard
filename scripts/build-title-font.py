"""Refresh the webfont supplement after updating event titles or translations.

Run with a Python environment containing fonttools[woff] from the repo root.
The static site uses the checked-in WOFF2 and does not need Python to serve it.
"""
import json
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
FONTS = ROOT / 'public/fonts/genryu'


def main():
    events = json.loads((ROOT / 'data/news-events.json').read_text())
    titles = {event['title'] for event in events}
    titles.update({'當地發生了什麼？', '廠區排放申報'})
    characters = set(''.join(titles))
    for path in sorted((ROOT / 'public/locales').glob('*.json')):
        translations = json.loads(path.read_text())
        for title in titles:
            characters.update(translations.get(title, ''))

    with TTFont(FONTS / 'titles.woff2') as base, TTFont(FONTS / 'complete.woff2', recalcTimestamp=False) as face:
        missing = {ord(c) for c in characters} - base.getBestCmap().keys()
        wanted = missing & face.getBestCmap().keys()
        options = subset.Options()
        options.layout_features = ['*']
        builder = subset.Subsetter(options)
        builder.populate(unicodes=wanted)
        builder.subset(face)
        face.save(FONTS / 'titles-extra.woff2')


if __name__ == '__main__':
    main()
