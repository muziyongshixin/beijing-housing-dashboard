"""Build public charts from adjusted sales. Put the extra private catalogs outside Pages."""
from __future__ import annotations

import argparse
import gzip
import json
from itertools import chain
import os
import sqlite3
from collections import defaultdict
from pathlib import Path
from statistics import median, mean
from price_mask import load_price_key, mask_prices

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / 'docs/data'
PRIVATE = ROOT / '.private'
PERIODS = (6, 12, 36, 60, 0)
FIELDS = ('address','year','households','greenRate','buildingType','propertyType','ownership','snapshot','marketAligned')


def encode(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':'), allow_nan=False)


def read(path):
    return sqlite3.connect(path.resolve().as_uri() + '?mode=ro', uri=True)


def month(m, delta):
    y, m = map(int, m.split('-'))
    y, m = divmod(y*12 + m - 1 + delta, 12)
    return f'{y:04d}-{m+1:02d}'


def med(values, minimum=3, digits=2):
    v = [x for x in values if x is not None]
    return round(median(v), digits) if len(v) >= minimum else None


def change(sample, start, end, period):
    width = min(3, period // 2) if period else 12
    a, b = month(start, width - 1), month(end, 1 - width)
    first = med(v[1] for v in sample if start <= v[0] <= a)
    last = med(v[1] for v in sample if b <= v[0] <= end)
    return round((last / first - 1) * 100, 3) if first and last else None


def monthly(group):
    result = {}
    for m, sample in sorted(group.items()):
        result[m] = [med(v[i] for v in sample) for i in range(1, 8)] + [len(sample)]
    return result


def stats(rows, start, end, period, district=False):
    sample = [r for r in rows if start <= r[0] <= end]
    count = len(sample)
    growth = change(sample, start, end, period)
    if district:
        return [count, round(mean(r[1] for r in sample)) if count >= 3 else None, growth]
    return [count, med(v[1] for v in sample), med(v[3] for v in sample), growth,
            med(-v[5] for v in sample if v[5] is not None and v[5] < 0),
            med(v[5] for v in sample if v[5] is not None and v[5] > 0)]


def build(city, source, archive, *, additional_sales=None):
    """A latest Beijing index is returned in memory only, never exported into docs."""
    protected = additional_sales is not None
    if protected and (city != "bj" or archive is not None):
        raise ValueError("The private extension is only valid for Beijing aggregates")
    db = read(source / f'{city}.sqlite3')
    homes = {}
    for cid, district, area, name, terms, profile in db.execute(
        'select h.id,h.district,h.areaName,h.name,l.terms,p.payload from homes h join lookup l on h.id=l.hid left join profiles p on h.id=p.home order by h.id'
    ):
        homes[district, area, name] = (cid, '|'.join(t for t in terms.split('|') if t.isascii()), json.loads(profile or '{}'))
    by_home, by_region = defaultdict(list), defaultdict(lambda: defaultdict(list))
    sh_data = defaultdict(list)
    deviations = [0.0] * 4
    if city == 'bj':
        info = json.loads((WEB/'meta.json').read_text())
        assert info.get('price_mask') or info['pages'].get('price_mask'), 'Build masked Beijing snapshot first'
        bj = read(WEB/'transactions.sqlite3')
        rows = bj.execute("""select t.rowid,d.name,b.name,c.name,t.sale_date,t.area/100.0,t.unit_price,
            t.sale_price/100.0,t.listing_price/100.0,t.cycle_days,null,null,null
            from transactions t join communities c on c.id=t.community_id join business_areas b on b.id=c.business_area_id
            join districts d on d.id=b.district_id order by t.rowid""")
        if protected:
            rows = chain(rows, additional_sales)
    else:
        key = load_price_key()
        rows = db.execute('select rowid,district,areaName,name,date,area,unit,sold,ask,days,layout,orientation,floor from sales order by rowid')
    first, last, n = '9999', '', 0
    for identity, district, market, name, date, area, unit, sold, ask, days, layout, orientation, floor in rows:
        if city == 'sh':
            assert '2018-04-01' <= date <= '2025-08-02'
            raw = sold, ask, unit
            sold, ask, unit = mask_prices(key, city, identity, sold, ask, unit)
            errors = [abs(a/b - 1) for a,b in zip((sold,ask,unit),raw)]
            assert all(0 < x < .01 for x in errors)
            errors.append(abs(sold / ask - raw[0] / raw[1]))
            deviations = list(map(max, deviations, errors))
            sh_data[homes[district,market,name][0]].append([date, layout, orientation, floor, area, ask, sold, unit, days])
        else:
            date = str(date)
            date = f'{date[:4]}-{date[4:6]}-{date[6:]}'
            assert date <= ('2026-11-09' if protected else '2026-01-01')
        m = date[:7]
        first, last, n = min(first, date), max(last, date), n+1
        r = (m, unit, ask*10000/area if ask else None, sold, ask, (1-sold/ask)*100 if ask else None,
             ask-sold if ask else None, days if days and days > 0 else None)
        by_home[district,market,name].append(r)
        by_region[district][m].append(r)
        by_region['全市'][m].append(r)
    end = month(last[:7], -1)
    windows = [(month(end, 1-p) if p else month(first[:7], int(first[-2:]!='01')), end, p) for p in PERIODS]
    catalog, profiles = [], 0
    for (d,b,c), entries in sorted(by_home.items()):
        cid, terms, profile = homes[d,b,c]
        catalog.append([cid, d, b, c, terms, len(entries), *[stats(entries,*w) for w in windows]])
        if archive and (profile or city=='sh'):
            payload = {k:profile[k] for k in FIELDS if k in profile}
            profiles += bool(payload)
            archive.write(encode([city,cid,0,{'profile':payload,'sales':sh_data.get(cid,[])}])+'\n')
    regions = {}
    for district, groups in by_region.items():
        entries = [r for group in groups.values() for r in group]
        regions[district] = {'months':monthly(groups),'periods':[stats(entries,*w,district=True) for w in windows]}
    result = dict(city=city, first=first, last=last, end=end, count=n, windows=windows, regions=regions, homes=catalog)
    if city=='bj':
        result['source'] = info['pages']['database_sha256']
    if protected:
        if (n,last,end,len(catalog)) != (524893,'2026-11-09','2026-10',7951):
            raise ValueError('Unrecognized private Beijing snapshot')
        return result
    out = WEB/f'{city}-explorer.json.gz'
    out.write_bytes(gzip.compress(encode(result).encode(),compresslevel=8,mtime=0))
    # Render city charts independently of the much larger community picker.
    summary = {k: v for k, v in result.items() if k != 'homes'}
    (WEB/f'{city}-city.json.gz').write_bytes(gzip.compress(encode(summary).encode(), compresslevel=8, mtime=0))
    print(city, n, len(catalog), profiles, first, last, 'max relative errors and premium delta', deviations,flush=True)


def directory(source, archive):
    index = json.loads((source/'directory/directory.json').read_text())
    with (source/'directory/directory.bin').open('rb') as f:
        for city,(offset,size,n) in index.items():
            f.seek(offset)
            data = json.loads(gzip.decompress(f.read(size)))
            assert len(data)==n and all(len(r)==10 for r in data)
            for i in range(0,n,150):
                archive.write(encode(['directory',city,i//150,data[i:i+150]])+'\n')
    (WEB/'directory-cities.json').write_text(encode(list(index)))
    print('directory',len(index),sum(v[2] for v in index.values()),flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    parser.add_argument('--city',choices=['bj','sh','all'],default='all')
    args = parser.parse_args()
    os.umask(0o077)
    PRIVATE.mkdir(exist_ok=True,mode=0o700)
    for city in ['sh','bj']:
        if args.city not in ('all',city):
            continue
        target = PRIVATE / f'{city}-explorer.ndjson'
        tmp = target.with_suffix('.tmp')
        with tmp.open('w') as archive:
            build(city,args.source,archive)
            if city=='sh':
                directory(args.source,archive)
        tmp.replace(target)
