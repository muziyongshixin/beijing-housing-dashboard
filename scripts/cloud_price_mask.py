#!/usr/bin/env python3
"""Publish private Beijing display adjustments without uploading the mask key.

Set PAGES_PRICE_KEY_FILE to the SAME private key used to build Pages.
Run "manifest" after rebuilding Pages, then commit the compact Edge manifest
with that snapshot. Pin MARKET_PUBLIC_BASE_V2 to the commit's raw /docs/ URL
and deploy market-compute and market-report. Retain the old MARKET_PUBLIC_BASE
for a coordinated rollback (supabase/rollback/202612310011_display_prices.sql).
Use "check", "rehearse" (rollback), "install" (one transaction), then "verify"
with --source /path/to/the/original/transactions.sqlite3 and --confirm-project.
Use "append" after a later private import. Reads with missing adjustments fail
and roll back any charge. An accidental key change fails the display audit.
Only "install" and "append" commit database changes.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import sqlite3
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts.import_supabase import PROJECT, execute
from scripts.price_mask import PRICE_MASK, load_price_key, mask_ppm, mask_prices

DATA = ROOT / "docs/data"
MIGRATION = ROOT / "supabase/migrations/202612310011_display_prices.sql"
EDGE = ROOT / "supabase/functions/market-report/public-history-manifest.json"


def edge_manifest():
    """Keep Aug 2025 as the LAST Edge public month even for a newer UI."""
    meta = json.loads((DATA / "meta.json").read_text())
    m = json.loads((DATA / "history/manifest.json").read_text())
    if (meta.get("price_mask") != PRICE_MASK or m["source_sha256"] != meta["pages"]["database_sha256"]
            or m["through"] != "2026-01-01" or "2025-08" not in m["months"]):
        raise RuntimeError("Expected reviewed, adjusted Pages history through 2026-01-01")
    m.update(through="2025-08-31", price_mask=PRICE_MASK,
             months={k: v for k, v in m["months"].items() if k <= "2025-08"},
             years={k: v for k, v in m["years"].items() if k <= "2025"})
    if max(r["raw_bytes"] for r in m["years"].values()) > 6_000_000:
        raise RuntimeError("Annual snapshot exceeds the Edge input limit")
    EDGE.write_text(json.dumps(m, ensure_ascii=False, separators=(",", ":")) + "\n")
    print("Pinned adjusted annual files through 2025, restricted to", len(m["months"]), "months ending Aug 2025")


def fingerprint(relation):
    """Compare IDs, dates, hundredths of m², unit prices and both totals in yuan."""
    return f"""(select encode(sha256(convert_to(string_agg(
        concat_ws(':',id,to_char(sale_date,'YYYY-MM-DD'),round(area*100)::bigint,
                  round(unit_price)::bigint,round(sale_price*10000)::bigint,
                  coalesce(round(listing_price*10000)::bigint::text,'-')),
        '|' order by id),'UTF8')),'hex') from housing_private.{relation})"""


def local(source, *, compare_pages):
    offsets = bytearray()
    key = load_price_key()
    raw, masked = hashlib.sha256(), hashlib.sha256()
    with sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True) as db:
        if compare_pages:
            db.execute("attach database ? as pages", ((DATA / "transactions.sqlite3").as_uri() + "?mode=ro",))
            pages = db.execute("""select sale_date,area,unit_price,round(sale_price*100),
                round(listing_price*100) from pages.transactions where sale_date>=20250901 order by rowid""")
        rows = db.execute("""select id,sale_date,area,unit_price,sale_price,listing_price from main.transactions
            where sale_date>='2025-09-01' order by id""")
        for i, date, area, unit, sold, ask in rows:
            sale, listing, price = mask_prices(key, "bj", i, sold, ask, unit)
            if ask and ((sold > ask, sold < ask) != (sale > listing, sale < listing)):
                raise RuntimeError("Premium direction changed")
            if compare_pages and date <= "2026-01-01":
                if next(pages, None) != (int(date.replace("-", "")), round(area * 100), price,
                                         round(sale * 10000), None if not listing else round(listing * 10000)):
                    raise RuntimeError("Pages and private display amounts differ in overlapping history")
            prefix = ("|" if offsets else "") + f"{i}:{date}:{round(area*100)}:"
            for digest, amount, offer, per_m2 in ((raw, sold, ask, unit), (masked, sale, listing, price)):
                suffix = "-" if offer is None else str(round(offer * 10000))
                digest.update(f"{prefix}{round(per_m2)}:{round(amount*10000)}:{suffix}".encode())
            offsets.extend(struct.pack(">H", 6000 + mask_ppm(key, "bj", i)))
        if not offsets or compare_pages and next(pages, None) is not None:
            raise RuntimeError("Unexpected history coverage")
    return raw.hexdigest(), masked.hexdigest(), offsets


def require_digest(relation, expected):
    return f"""do $$ begin
      if {fingerprint(relation)} is distinct from '{expected}' then
        raise exception 'Price verification failed for {relation}';
      end if;
    end $$;"""


def publish_sql(mode, raw, masked, offsets):
    # Encode just two bytes per fact in verified ID order. No per-row price,
    # private key or raw transaction payload is sent to the management API.
    payload = base64.b64encode(offsets).decode("ascii")
    return f"""begin;
      set local lock_timeout='6s';
      set local statement_timeout='45s';
      lock table housing_private.transactions in share mode;
      {require_digest("transactions", raw)}
      {MIGRATION.read_text() if mode != "append" else ""}
      with data as materialized (select decode('{payload}','base64') b),
      numbered as (select id,2*(row_number() over(order by id)-1)::int pos from housing_private.transactions)
      insert into housing_private.price_offsets(id,ppm)
        select id,get_byte(b,pos)*256+get_byte(b,pos+1)-6000 from numbered cross join data
        on conflict(id) do nothing;
      analyze housing_private.price_offsets;
      {require_digest("display_transactions", masked)}
      {'rollback' if mode == 'rehearse' else 'commit'};
      select count(*) n, max(sale_date) latest, (select revision from housing_private.market_dataset) revision
      from housing_private.transactions;"""


def verify_sql(raw, masked=None):
    return f"""begin read only;
        {require_digest("transactions", raw)}
        {require_digest("display_transactions", masked) if masked else ""}
        commit;
        select count(*) n, count(*) filter(where sale_date>=date '2026-01-02') paid,
          max(sale_date) latest, (select revision from housing_private.market_dataset) revision
        from housing_private.transactions;"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["manifest", "check", "rehearse", "install", "verify", "append"])
    parser.add_argument("--source", type=Path)
    parser.add_argument("--confirm-project", choices=[PROJECT])
    args = parser.parse_args()
    if args.mode == "manifest":
        return edge_manifest()
    if not args.source or not args.confirm_project:
        parser.error("Supply --source and --confirm-project for cloud operations")
    (ROOT / ".private").mkdir(mode=0o700, exist_ok=True)
    raw, masked, offsets = local(args.source, compare_pages=args.mode != "check")
    if args.mode in ("verify", "check"):
        sql = verify_sql(raw, None if args.mode == "check" else masked)
    else:
        sql = publish_sql(args.mode, raw, masked, offsets)
    result = execute(sql)
    if int(result[0]["n"]) * 2 != len(offsets):
        raise RuntimeError("Coverage changed")
    print(args.mode, result[0])


if __name__ == "__main__":
    main()
