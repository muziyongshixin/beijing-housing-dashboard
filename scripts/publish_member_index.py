"""Prepare the non-metered Beijing index. Never write it into the Pages tree."""
import argparse
import base64
import gzip
import hashlib
import os
from pathlib import Path

from build_explorer import build, encode, read, ROOT, WEB, PRIVATE
from cloud_price_mask import local, require_digest
from import_supabase import PROJECT, execute
from price_mask import load_price_key, mask_prices


def extra_sales(source):
    key = load_price_key()
    with read(source) as db:
        rows = db.execute("""select id,district,business_area,community,sale_date,area,unit_price,
              sale_price,listing_price,cycle_days from transactions where sale_date>='2026-01-02'
              order by id""")
        for identity, district, area_name, name, day, area, unit, sold, ask, days in rows:
            sold, ask, unit = mask_prices(key, 'bj', identity, sold, ask, unit)
            yield (identity,district,area_name,name,day.replace('-', ''),area,unit,sold,ask,days,None,None,None)


def prepare(source, catalog):
    raw, masked, _ = local(source, compare_pages=True)
    full = build('bj', catalog, None, additional_sales=extra_sales(source))
    if hashlib.sha256((WEB/'transactions.sqlite3').read_bytes()).hexdigest() != full['source']:
        raise ValueError('Unexpected public snapshot')
    summary = {k:v for k,v in full.items() if k != 'homes'}
    if (sum(row[5] for row in full['homes']) != full['count']
        or sum(m[7] for m in full['regions']['全市']['months'].values()) != full['count']
        or len({row[0] for row in full['homes']}) != len(full['homes'])):
        raise ValueError('Inconsistent city volume or duplicate community identity')
    encoded = {k:gzip.compress(encode(v).encode(),compresslevel=9,mtime=0)
               for k,v in [('city',summary),('homes',full)]}
    print(full['count'],full['last'],full['end'],len(full['homes']),
          {k:len(v) for k,v in encoded.items()},flush=True)
    return raw,masked,encoded


def publish(source, catalog, *, rehearse=False):
    PRIVATE.mkdir(mode=0o700,exist_ok=True)
    raw, masked, data = prepare(source, catalog)
    sql = ['begin;', "set local lock_timeout='6s';", "set local statement_timeout='45s';",
           'lock table housing_private.market_dataset in share mode;',
           require_digest('transactions',raw), require_digest('display_transactions',masked),
           (ROOT/'supabase/migrations/202612310013_bj_member_index.sql').read_text()]
    for kind, compressed in data.items():
        payload = base64.b64encode(compressed).decode('ascii')
        digest = hashlib.sha256(compressed).hexdigest()
        sql.append(f"""
          insert into housing_private.bj_member_index(section, revision, last_sale, snapshot)
            select '{kind}',revision,date '2026-11-09',decode('{payload}','base64')
            from housing_private.market_dataset
            on conflict(section) do update set revision=excluded.revision,
              last_sale=excluded.last_sale,snapshot=excluded.snapshot;
          do $$ begin
            if not exists (select 1 from housing_private.bj_member_index where section='{kind}'
              and encode(sha256(snapshot),'hex')='{digest}') then
              raise exception 'Snapshot verification failed';
            end if;
          end $$;
        """)
    sql.append('rollback; select true as rehearsal;' if rehearse else
               'commit; select section,last_sale,revision,octet_length(snapshot) as bytes from housing_private.bj_member_index;')
    print(execute('\n'.join(sql)))


if __name__ == '__main__':
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument('catalog', type=Path)
    parser.add_argument('--source', type=Path, required=True)
    parser.add_argument('--confirm-project',choices=[PROJECT],required=True)
    parser.add_argument('--rehearse',action='store_true')
    args = parser.parse_args()
    publish(args.source,args.catalog,rehearse=args.rehearse)
