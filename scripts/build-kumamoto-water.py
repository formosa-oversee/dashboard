"""Read Kumamoto City's six dated river monitoring sheets with pdftotext -layout.
Download each PDF from its public source in data/kumamoto-water.json to a local
directory under its original basename, then run this script with that directory.
"""
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
INDEX = 'https://www.city.kumamoto.jp/kiji00351285/'
FILES = [('2023-07','3_51285_385003_up_H1R1OXKN.pdf'), ('2024-01','3_51285_385004_up_H5I04XUX.pdf'),
         ('2024-07','3_51285_439741_up_212zazj5.pdf'), ('2025-01','3_51285_439742_up_oymz0siz.pdf'),
         ('2025-07','3_51285_472613_up_1qkqstjb.pdf'), ('2026-01','3_51285_493844_up_w2ed0gki.pdf')]
NAMES = '鎘|總氰化物|鉛|六價鉻|砷|總汞|烷基汞|多氯聯苯|二氯甲烷|四氯化碳|1,2-二氯乙烷|1,1-二氯乙烯|順式-1,2-二氯乙烯|1,1,1-三氯乙烷|1,1,2-三氯乙烷|三氯乙烯|四氯乙烯|1,3-二氯丙烯|福美雙|草滅淨|殺丹|苯|硒|硼|氟|硝酸鹽氮與亞硝酸鹽氮合計|硝酸鹽氮|亞硝酸鹽氮|1,4-二氧六環|PFOS + PFOA|PFOS|PFOA|PFHxS'.split('|')
ORIGINAL = 'カドミウム|全シアン|鉛|六価クロム|砒素|総水銀|アルキル水銀|PCB|ジクロロメタン|四塩化炭素|1，2-ジクロロエタン|1，1-ジクロロエチレン|シス-1，2-ジクロロエチレン|1，1，1-トリクロロエタン|1，1，2-トリクロロエタン|トリクロロエチレン|テトラクロロエチレン|1，3-ジクロロプロペン|チウラム|シマジン|チオベンカルブ|ベンゼン|セレン|ほう素|ふっ素|硝酸性窒素及び亜硝酸性窒素|硝酸性窒素|亜硝酸性窒素|1，4-ジオキサン|PFOS及びPFOA|PFOS|PFOA|PFHxS'.split('|')


def parse(path):
    text = subprocess.check_output(['pdftotext', '-layout', str(path), '-'], text=True)
    if not re.search(r'測定地点名\s+髙橋\s+上代橋', text):
        raise ValueError(f'Unexpected station order in {path.name}')
    rows = []
    lines = text.splitlines()
    for i, line in enumerate(lines):
        unit = re.search(r'[mn]g/L', line)
        if not unit:
            continue
        index = len(rows)
        if ORIGINAL[index] not in (line[:unit.start()] or '').strip() and ORIGINAL[index] not in lines[i-1]:
            raise ValueError(f'Unexpected analyte in {path.name}: {line}')
        result = re.sub(r'※\d+', '', line[unit.end():]).split()
        pair = []
        for value in result[-2:]:
            if re.fullmatch(r'[0-9.]+未満', value):
                value = '<' + value[:-2]
            elif value == '検出されない':
                value = 'ND'
            elif value == '-':
                value = None
            elif not re.fullmatch(r'[0-9.]+', value):
                raise ValueError(value)
            pair.append(value)
        rows.append(pair)
    if len(rows) not in (32,33):
        raise ValueError(f'Unexpected number of analytes: {path.name}')
    return rows


if __name__ == '__main__':
    rounds = []
    for month, filename in FILES:
        path = Path(sys.argv[1]) / filename
        rounds.append({'month': month, 'source': INDEX+filename, 'sha256': hashlib.sha256(path.read_bytes()).hexdigest(), 'values': parse(path)})
    output = {'source': INDEX+'index.html', 'names': NAMES, 'rounds': rounds}
    (ROOT/'data/kumamoto-water.json').write_text(json.dumps(output, ensure_ascii=False, separators=(',', ':'))+'\n')
