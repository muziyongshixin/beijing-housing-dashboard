"""Rebuild the public Beijing releases. Run with uv run --with xlrd; review before publishing."""
from __future__ import annotations

import argparse
import json
import math
import re
import subprocess
from pathlib import Path
from urllib.parse import urljoin

TABLES = 'https://tjj.beijing.gov.cn/tjsj_31433/yjdsj_31440/fdc_31846/'
CIVIL = 'https://mzj.beijing.gov.cn/col/col263/'
OUTPUT = Path(__file__).resolve().parents[1] / 'static/macro/beijing-releases.json'


def fetch(url):
    return subprocess.check_output(['curl', '-fsS', '--retry', '2', '--max-time', '25', url])


def parse_sheet(sheet, year, month):
    period = re.sub(r'\s+', '', sheet.cell_value(1, 0))
    expected = {f'{year}年1-{month}月'}
    if month == 6:
        expected.add(f'{year}年上半年')
    if period not in expected or sheet.cell_value(0, 0).strip() != '房地产开发和销售情况' or (
            sheet.row_values(2)[:3] != ['项目', '绝对量', '同比增长']):
        raise ValueError(f'Unexpected sheet for {year}-{month}: {period}')
    row_numbers = {str(sheet.cell_value(i, 0)).strip(): i for i in range(sheet.nrows)}
    values, rates = [], []
    for label in ['房屋新开工面积', '房屋竣工面积', '商品房销售面积']:
        i = row_numbers[label + '（万平方米）'] + 1
        name, area, rate = sheet.row_values(i)[:3]
        if name.strip() != '其中：住宅' or not (math.isfinite(area) and area >= 0 and math.isfinite(rate)):
            raise ValueError(f'Unexpected residential series at {year}-{month} {label}')
        values.append(round(area, 4))
        rates.append(round(rate, 1))
    return values, rates


def reports(year):
    import xlrd
    base = f'{TABLES}{year}/'
    page = fetch(base).decode()
    paths = re.findall(r'\./\d{6}/t\d{8}_\d+\.html', re.search(r'link\s*=\s*"([^"]+)"', page)[1])
    result = []
    for month, path in enumerate(reversed(paths), 2):
        url = urljoin(base, path)
        detail = fetch(url).decode()
        xls = re.search(r'href="(\./P\d+\.xls)"', detail, re.I)[1]
        sheet = xlrd.open_workbook(file_contents=fetch(urljoin(url, xls))).sheet_by_index(0)
        area, yoy = parse_sheet(sheet, year, month)
        result.append(dict(period=f'{year}-{month:02}', area=area, yoy=yoy, url=url))
    if not 1 <= len(result) <= 11:
        raise ValueError('No usable housing releases')
    return result


def marriages():
    page = fetch(CIVIL).decode()
    entries = re.findall(r"""urls\[i\] = '(/art/\d+/\d+/\d+/art_263_\d+\.html)';\s*headers\[i\] = "\s*(\d{4})年社会服务统计季报表（([一二三四])季度）";""", page)
    rows = []
    year = max(y for _, y, _ in entries)
    for path, y, q in reversed(entries):
        if y != year:
            continue
        quarter = '一二三四'.index(q) + 1
        url = urljoin(CIVIL, path)
        html = fetch(url).decode()
        if quarter != len(rows)+1 or f'{year}年社会服务统计季报表（{q}季度）' not in html:
            raise ValueError('Non-consecutive marriage releases')
        cells = re.sub(r'\s+|&nbsp;|<[^>]+>', '', html.split('<tr',1)[-1])
        value = float(re.search(r'结婚登记万对(\d+(?:\.\d+)?)离婚登记', cells)[1])
        rows.append(dict(period=f'{year}-{quarter*3:02}', value=value, url=url))
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true', help='Write reviewed public numbers to source JSON only')
    args = parser.parse_args()
    year = int(re.search(r"\./(\d{4})/index.html", fetch(TABLES).decode())[1])
    previous, latest = reports(year-1), reports(year)
    if len(previous) != 11:
        raise ValueError('Incomplete comparison year')
    data = {'housing': previous + latest, 'marriages': marriages()}
    prior = json.loads(OUTPUT.read_text()) if OUTPUT.exists() else {}
    for key, rows in data.items():
        period = rows[-1]['period']
        print(key, len(rows), period, rows[-1]['url'])
        if key in prior and period < prior[key][-1]['period']:
            raise ValueError(f'Refusing to shorten {key}')
    if args.write:
        OUTPUT.write_text('{\n' + ',\n'.join(
            f'  "{key}": [\n    ' + ',\n    '.join(json.dumps(row, ensure_ascii=False) for row in rows) + '\n  ]'
            for key, rows in data.items()) + '\n}\n')
    elif prior != data:
        raise SystemExit('Public series changed. Check sources, then run with --write.')


if __name__ == '__main__':
    main()
