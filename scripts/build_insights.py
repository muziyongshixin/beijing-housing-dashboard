"""Create server-only community report evidence from the SAME displayed prices as Pages.

No individual rows, raw prices, account details or generated reports go to Pages.
The location triple is used to bind metered receipts and stays in Postgres.
"""
from __future__ import annotations

import argparse
import bisect
import gzip
import hashlib
import json
import os
from collections import Counter, defaultdict
from pathlib import Path
from statistics import median

from build_explorer import WEB, PRIVATE, PERIODS, encode, read, month, med
from cloud_price_mask import local
from price_mask import load_price_key, mask_prices
from home_check import transaction, windows as comparison_windows, assessment, alternatives

DATASETS = {'bj-history': (463664, '2026-01-01', 7945), 'bj-current': (524893, '2026-11-09', 7951),
            'sh-history': (298685, '2025-08-02', 13057)}


def metrics(rows, start, end, months):
    """Count, months with data, unit median, change, gap, days, size, matched gap, matched count."""
    width = min(months // 2, 3) if months else 12
    left, right = month(start, width-1), month(end, 1-width)
    first = med(t[1] for t in rows if t[0] <= left)
    last = med(t[1] for t in rows if t[0] >= right)
    change = round((last / first - 1)*100, 2) if first and last else None
    return [len(rows), len({t[0] for t in rows}), med(t[1] for t in rows), change,
            med(t[4] for t in rows), med(t[5] for t in rows), med(t[2] for t in rows), None, None]


def match(subject, rows, peers, facts):
    # Pooled same-business-area reference, never a single identifiable neighbor.
    if not facts[6] or len(rows) < 5:
        return
    size = facts[6]
    lo, hi = size * .85, size * 1.15
    own = [t for t in rows if lo <= t[2] <= hi and t[3]]
    if len(own) < 5:
        return
    freq = Counter(t[3] for t in own)
    rooms = min(freq, key=lambda k: (-freq[k], k))
    own_prices = [t[1] for t in own if t[3] == rooms]
    if len(own_prices) < 5:
        return
    other = peers[rooms]
    lo_i, hi_i = bisect.bisect_left(other, (lo,)), bisect.bisect_right(other, (hi, float('inf')))
    pool = [(r[1], r[2]) for r in other[lo_i:hi_i] if r[2] != subject]
    if len(pool) >= 10 and len({cid for _, cid in pool}) >= 3:
        facts[7] = round((median(own_prices) / median(p for p, _ in pool)-1)*100, 1)
        facts[8] = [rooms, len(own_prices), len(pool), len({cid for _, cid in pool})]


def sales(city, catalog, source, key):
    if city == 'bj':
        with read(WEB/'transactions.sqlite3') as db:
            for d, b, c, day, area, unit, price, listing, days, rooms, floor, layout in db.execute("""
                select d.name,b.name,c.name,t.sale_date,t.area/100.0,t.unit_price,
                t.sale_price/100.0,t.listing_price/100.0,t.cycle_days,l.rooms,f.name,l.name
                from transactions t join communities c on c.id=t.community_id
                join business_areas b on b.id=c.business_area_id join districts d on d.id=b.district_id
                left join layouts l on t.layout_id=l.id left join floors f on t.floor_id=f.id order by t.rowid"""):
                date = str(day)
                yield (d,b,c), f'{date[:4]}-{date[4:6]}-{date[6:]}', area, unit, price, listing, days, rooms, floor, layout
        path = source
        q = """select id,district,business_area,community,sale_date,area,unit_price,
               sale_price,listing_price,cycle_days,rooms,floor,layout from transactions where sale_date>='2026-01-02' order by id"""
    else:
        path = catalog/'sh.sqlite3'
        q = 'select rowid,district,areaName,name,date,area,unit,sold,ask,days,rooms,floor,layout from sales order by rowid'
    with read(path) as db:
        for identity,d,b,c,day,area,unit,price,listing,days,rooms,floor,layout in db.execute(q):
            price,listing,unit = mask_prices(key,city,identity,price,listing,unit)
            yield (d,b,c),day,area,unit,price,listing,days,rooms,floor,layout


def build_city(city, catalog, source, out):
    key = load_price_key()
    with read(catalog/f'{city}.sqlite3') as db:
        codes = {(d,b,c):i for i,d,b,c in db.execute('select id,district,areaName,name from homes')}
    public = json.loads(gzip.decompress((WEB/f'{city}-explorer.json.gz').read_bytes()))
    known = {home[0]:home for home in public['homes']}
    grouped = defaultdict(list)
    for place, *fields in sales(city, catalog, source, key):
        grouped[place].append(transaction(*fields))
    for scope, (n, last, home_count) in DATASETS.items():
        if not scope.startswith(city+'-'):
            continue
        selected = {p:[t for t in rows if t[6]<=last] for p,rows in grouped.items()}
        selected = {p:rows for p, rows in selected.items() if rows}
        if (sum(map(len, selected.values())), max(r[6] for rows in selected.values() for r in rows), len(selected)) != (n,last,home_count):
            raise ValueError(f'Wrong snapshot for {scope}')
        end = month(last[:7],-1)
        windows = [[month(end,1-p) if p else public['windows'][-1][0],end,p] for p in PERIODS]
        if scope.endswith('history') and windows!=public['windows']:
            raise ValueError('Unexpected public time window')
        items = {p:[] for p in selected}
        regions = defaultdict(list)
        for idx,(start,through,count) in enumerate(windows):
            bounds = comparison_windows(start, through, count)
            by_area, by_district = defaultdict(dict),defaultdict(list)
            for p, all_rows in selected.items():
                rows = [t for t in all_rows if start<=t[0]<=through]
                by_area[p[:2]][p] = rows
                by_district[p[0]].extend(rows)
            for places in by_area.values():
                peers = defaultdict(list)
                for p, rows in places.items():
                    for t in rows:
                        if t[10]:
                            peers[t[3]].append((t[2],t[1],codes[p],t[7]))
                for group in peers.values():
                    group.sort()
                for p,rows in places.items():
                    facts = metrics(rows,start,through,count)
                    match(codes[p],rows,peers,facts)
                    if scope.endswith('history'):
                        h = known[codes[p]]
                        if list(p) != h[1:4] or [facts[0],facts[2]] != h[6+idx][:2]:
                            raise ValueError('Public report and dashboard differ')
                    extra = assessment(rows, selected[p], bounds)
                    options = alternatives(codes[p], peers, extra.get('typical'))
                    items[p].append(facts + [extra, options])
            for district,rows in by_district.items():
                regions[district].append(metrics(rows,start,through,count))
        for p,values in sorted(items.items()):
            out.write(encode([scope, codes[p], list(p), values])+'\n')
        for district,values in sorted(regions.items()):
            out.write(encode([scope, 'd:'+district, [district], values])+'\n')
        print(scope,len(items),len(regions),end,'12m eligible',sum(v[1][0]>=6 and v[1][1]>=3 for v in items.values()),flush=True)


def prepare(catalog, source):
    os.umask(0o077)
    PRIVATE.mkdir(mode=0o700,exist_ok=True)
    raw, masked, _ = local(source,compare_pages=True)
    tmp = PRIVATE/'insight-facts.tmp'
    with tmp.open('w',encoding='utf-8') as out:
        for city in ('bj','sh'):
            build_city(city,catalog,source,out)
    digest = hashlib.sha256(tmp.read_bytes()).hexdigest()
    tmp.replace(PRIVATE/'insight-facts.ndjson')
    (PRIVATE/'insight-facts.json').write_text(encode(dict(version=digest,raw=raw,masked=masked)))


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('catalog',type=Path)
    parser.add_argument('--source',type=Path,required=True)
    args = parser.parse_args()
    prepare(args.catalog,args.source)
