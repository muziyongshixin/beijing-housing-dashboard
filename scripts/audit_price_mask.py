#!/usr/bin/env python3
"""Compare the Beijing release with its private source. Print only aggregate checks."""
from __future__ import annotations

import json
import sqlite3
import statistics
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts.export_pages_site import OUTPUT_DB, PUBLIC_CUTOFF_DATE, SOURCE_DB
from scripts.price_mask import load_price_key, mask_prices


def audit(source: sqlite3.Connection, public: sqlite3.Connection, key: bytes) -> dict:
    original = source.execute("""
        SELECT id, sale_date, district, business_area, community, sale_price, listing_price, unit_price
        FROM transactions WHERE sale_date < ? ORDER BY id
    """, (PUBLIC_CUTOFF_DATE,))
    release = public.execute("""
        SELECT t.sale_date, d.name, b.name, c.name, t.sale_price, t.listing_price, t.unit_price, t.source_code
        FROM transactions t JOIN communities c ON c.id=t.community_id
        JOIN business_areas b ON b.id=c.business_area_id JOIN districts d ON d.id=b.district_id ORDER BY t.rowid
    """)
    max_error = {"sale": 0, "listing": 0, "unit": 0}
    max_premium_pp = 0
    decreased = increased = unchanged_at_two_decimals = 0
    premium_deltas = []
    by_month = defaultdict(lambda: ([], []))
    for old, new in zip(original, release, strict=True):
        identity, date, d, b, c, sold, ask, unit = old
        if new[:4] != (int(date.replace("-", "")), d, b, c) or new[7] is not None:
            raise ValueError("逐笔日期、小区或来源字段异常")
        sale, listing, price = new[4:7]
        ns, na, nu = mask_prices(key, "bj", identity, sold, ask, unit)
        if (sale, listing, price) != (round(ns * 100, 2), None if na is None else round(na * 100, 2), nu):
            raise ValueError("发布金额与按原始成交编号计算的金额不一致")
        increased += ns > sold
        decreased += ns < sold
        unchanged_at_two_decimals += round(ns, 2) == sold
        for metric, before, after in (("sale", sold, ns), ("listing", ask, na), ("unit", unit, nu)):
            if before is not None:
                change = abs(after / before - 1)
                if not 0 < change < .01:
                    raise ValueError("存在原价或价格偏差达到 1%")
                max_error[metric] = max(max_error[metric], change)
        if ask:
            if (sold > ask, sold < ask) != (ns > na, ns < na):
                raise ValueError("溢价方向发生变化")
            premium_deltas.append(abs(ns / na - sold / ask) * 100)
            max_premium_pp = max(max_premium_pp, premium_deltas[-1])
        monthly = by_month[date[:7]]
        monthly[0].append(unit)
        monthly[1].append(price)
    medians = [(statistics.median(a), statistics.median(b)) for _, (a, b) in sorted(by_month.items())]
    max_median_pct = max(abs(after / before - 1) * 100 for before, after in medians)
    max_mom_pp = max((abs(d / b - c / a) * 100 for (a, b), (c, d) in zip(medians, medians[1:])), default=0)
    # The release begins and ends partway through a month. Compare like-for-like
    # complete calendar months separately so a single day cannot drive the result.
    full = medians[1:-1]
    changes = [(c / a - 1, d / b - 1) for (a, b), (c, d) in zip(full, full[1:])]
    return {"rows": decreased + increased, "increased": increased, "decreased": decreased,
            "max_error_pct": {k: round(v * 100, 7) for k, v in max_error.items()},
            "same_sale_at_two_decimals": unchanged_at_two_decimals,
            "max_premium_change_pp": round(max_premium_pp, 7),
            "p99_premium_change_pp": round(statistics.quantiles(premium_deltas, n=100)[-1], 7) if len(premium_deltas) >= 2 else None,
            "complete_months": len(full),
            "complete_month_mean_abs_median_error_pct": round(statistics.mean(abs(b / a - 1) * 100 for a, b in full), 7) if full else None,
            "complete_month_mom_sign_changes": sum(a * b < 0 for a, b in changes),
            "months": len(by_month), "max_monthly_median_error_pct": round(max_median_pct, 7),
            "max_monthly_median_growth_change_pp": round(max_mom_pp, 7)}


if __name__ == "__main__":
    with sqlite3.connect(SOURCE_DB.as_uri() + "?mode=ro", uri=True) as source, \
         sqlite3.connect(OUTPUT_DB.as_uri() + "?mode=ro", uri=True) as public:
        print(json.dumps(audit(source, public, load_price_key()), indent=2))
