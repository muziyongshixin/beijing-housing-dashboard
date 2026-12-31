"""Community-level pricing checks from beijing-home-check/references/pricing.md.

All inputs use the site's displayed amounts. Work within a single city, district,
business area, community and authorized cutoff. Report aggregates only.
"""
import bisect
from collections import defaultdict
from statistics import median
import math
import re

from build_explorer import month

NON_HOUSING = re.compile(r'车位|车库|商铺|写字楼|办公室|办公楼|商办|底商|储藏室')


def transaction(day, area, unit, sold, ask, days, rooms, floor, layout):
    # Keep the first seven positions compatible with the shared market summary.
    # High floor and explicit top floor are two separate strata.
    level = (floor or '').strip()[:1]
    level = level if level in ('底', '低', '中', '高', '顶') else None
    bedroom = int(rooms[0]) if rooms in ('1室', '2室', '3室', '4室及以上') else 0
    comparable = bool(bedroom and area and area > 0 and unit and unit > 0 and sold and sold > 0
                      and abs(unit * area / (10000 * sold) - 1) <= .02
                      and not (floor or '').strip().startswith('地下')
                      and not NON_HOUSING.search(layout or ''))
    gap = (1-sold/ask)*100 if ask and ask > 0 else None
    return (day[:7], unit, area, bedroom, gap, days if days and days > 0 else None, day,
            sold, ask, level, comparable)


def quantiles(values):
    """P25/P50/P75 with linear interpolation. Never quote a band from 1-4 sales."""
    a = sorted(values)
    def at(f):
        pos = (len(a)-1)*f
        i = math.floor(pos)
        return round(a[i] + (a[math.ceil(pos)]-a[i])*(pos-i), 2)
    return [at(.25) if len(a) >= 5 else None, at(.5) if len(a) >= 3 else None,
            at(.75) if len(a) >= 5 else None]


def difference(a, b):
    return round((b/a-1)*100, 2) if a and b else None


def windows(start, end, length):
    # Six/twelve months vs the same calendar months a year earlier. Longer
    # windows compare full years, aligning the first window by calendar month.
    width = 6 if length == 6 else 12
    newest = month(end, 1-width)
    if length in (6, 12):
        lag = 12
    else:
        span = 12*(int(newest[:4])-int(start[:4])) + int(newest[-2:])-int(start[-2:])
        lag = 12 * (span // 12)
        if lag < 12:
            raise ValueError('comparison periods overlap')
    return month(newest, -lag), month(end, -lag), newest, end


def strata(before, after, with_floor=False):
    """Method used by the skill's compare.py matched(), with calendar windows."""
    cells = defaultdict(lambda: [[], []])
    for side, rows in enumerate((before, after)):
        for r in rows:
            if not r[10] or (with_floor and not r[9]):
                continue
            k = (r[3], math.floor(r[2] / 10) * 10, r[9] if with_floor else None)
            cells[k][side].append(r[1])
    kept = [(k, len(a), len(b), median(a), median(b)) for k, (a, b) in cells.items()
            if min(len(a), len(b)) >= 2]
    if not kept:
        return None
    changes = [(b/a-1)*100 for _, _, _, a, b in kept]
    kept.sort(key=lambda x: (-min(x[1], x[2]), -x[1]-x[2], x[0]))
    result = {'groups':len(kept), 'before':sum(x[1] for x in kept),
              'after':sum(x[2] for x in kept), 'change':round(median(changes), 2)}
    if not with_floor:
        result['down'] = sum(x < 0 for x in changes)
        result['examples'] = [[k[0], k[1], n, m, a, b] for k, n, m, a, b in kept[:3]]
    return result


def compare(all_rows, bounds):
    start, middle, later, end = bounds
    a = [r for r in all_rows if start <= r[0] <= middle]
    b = [r for r in all_rows if later <= r[0] <= end]
    def summarize(rows):
        return [len(rows), median(r[1] for r in rows) if len(rows) >= 3 else None]
    out = {'dates':list(bounds), 'a':summarize(a), 'b':summarize(b)}
    if min(len(a), len(b)) >= 3:
        out['raw'] = difference(out['a'][1], out['b'][1])
        match = strata(a, b)
        if match:
            out['match'] = match
            floor = strata(a, b, True)
            if floor:
                out['floor'] = floor
    return out


def contract(rows):
    cuts = [r[8]-r[7] for r in rows if r[4] is not None]
    days = [r[5] for r in rows if r[5] is not None]
    return {'listed':len(cuts), 'discount':quantiles(cuts),
            'days':len(days), 'slow':sum(d > 90 for d in days),
            'cheaper':sum(c > 0 for c in cuts), 'duration':quantiles(days)}


def typical(rows):
    # Group by room count first to avoid using the gap between two distinct
    # products as a benchmark. Choose the most populated median ±15% band.
    by_room = defaultdict(list)
    for r in rows:
        if r[10]:
            by_room[r[3]].append(r)
    cohorts = []
    for rooms, group in by_room.items():
        center = median(r[2] for r in group)
        lo, hi = round(center*.85, 2), round(center*1.15, 2)
        same = [r for r in group if lo <= r[2] <= hi]
        if len(same) >= 3:
            cohorts.append((rooms, lo, hi, same))
    if not cohorts:
        return None
    rooms, lo, hi, same = min(cohorts, key=lambda c: (-len(c[3]), c[0]))
    return {'rooms':rooms, 'lo':lo, 'hi':hi, 'n':len(same), 'last':max(r[6] for r in same),
            'months':len({r[0] for r in same}), 'unit':quantiles(r[1] for r in same),
            'total':quantiles(r[7] for r in same), 'area':round(median(r[2] for r in same), 2)}


def assessment(rows, all_rows, bounds):
    # Only own-community metrics belong here. Peer data has a distinct field
    # which is always removed for individual metered access at the SQL boundary.
    result = {'last':max((t[6] for t in rows), default=None),
              'excluded':sum(not t[10] for t in rows),
              'trend':compare(all_rows, bounds)}
    if rows:
        result['terms'] = contract(rows)
        cohort = typical(rows)
        if cohort:
            result['typical'] = cohort
    return result


def alternatives(subject, peers, group):
    """Match the exact same cohort in other developments of this micro-market."""
    if not group:
        return []
    rows = peers[group['rooms']]
    lo = bisect.bisect_left(rows, (group['lo'],))
    hi = bisect.bisect_right(rows, (group['hi'], float('inf')))
    buckets = defaultdict(list)
    for area, unit, cid, total in rows[lo:hi]:
        if cid != subject:
            buckets[cid].append((area, unit, total))
    options = []
    for cid, other in buckets.items():
        if len(other) < 3:
            continue
        size, price, total = zip(*other)
        options.append({'id':cid,'n':len(other),'area':round(median(size), 2),
                        'unit':median(price),'total':round(median(total), 2)})
    return sorted(options, key=lambda x: (-x['n'], abs(x['area']-group['area']), x['id']))[:3]
