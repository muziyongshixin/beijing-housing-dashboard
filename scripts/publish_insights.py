"""Stage verified aggregate evidence, then atomically switch the active version."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import re
import subprocess
import urllib.request
import time

from build_explorer import PRIVATE, ROOT
from cloud_price_mask import require_digest
from import_supabase import execute, PROJECT

MIGRATIONS = [ROOT/'supabase/migrations'/name for name in
              ('202612310014_community_insight.sql', '202612310015_home_check.sql')]
BATCH = 360


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def publish(rehearse):
    meta = json.loads((PRIVATE/'insight-facts.json').read_text())
    data = (PRIVATE/'insight-facts.ndjson').read_bytes()
    version = hashlib.sha256(data).hexdigest()
    if version != meta['version'] or any(not re.fullmatch('[a-f0-9]{64}',meta[k]) for k in ('raw','masked')):
        raise ValueError('Build aggregate evidence before publishing')
    checks = require_digest('transactions',meta['raw'])+require_digest('display_transactions',meta['masked'])
    base = "begin; set local lock_timeout='8s'; set local statement_timeout='60s';"
    end='rollback;' if rehearse else 'commit;'
    schema = '\n'.join(file.read_text() for file in MIGRATIONS)
    print(execute(base+schema+checks+end+'select true as validated;'),flush=True)
    if rehearse:
        return
    rows = data.decode().splitlines()
    expected = {'bj-history':7961,'bj-current':7967,'sh-history':13073}
    if len(rows) != sum(expected.values()):
        raise ValueError('Unexpected number of subjects')
    for row in rows:
        scope,code,place,periods = json.loads(row)
        district = code.startswith('d:')
        if scope not in expected or len(place)!=(1 if district else 3) or len(periods)!=5:
            raise ValueError('Unsupported subject')
        if any(len(m)!=(9 if district else 11) for m in periods):
            raise ValueError('Unsupported evidence record')
        if not district:
            for m in periods:
                if not isinstance(m[9],dict) or 'trend' not in m[9] or 'peers' in m[9]:
                    raise ValueError('Missing own-community evidence')
                if len(m[10])>3 or any(p['n']<3 or p['id']==code for p in m[10]):
                    raise ValueError('Invalid alternative community')
    keys = json.loads(subprocess.run(['npx','--yes','supabase@2.117.0','projects','api-keys',
        '--project-ref',PROJECT,'--reveal','-o','json'],capture_output=True,check=True,timeout=90).stdout)
    service = next(k['api_key'] for k in keys if k['name']=='service_role')
    # Exactly one version may be staged by this temporary service-only RPC.
    install = f"""
       create or replace function public.housing_stage_insights(batch jsonb)
       returns int language plpgsql security definer set search_path='' as $$
       declare n integer;
       begin
         if jsonb_array_length(batch)>{BATCH} then raise exception 'batch_too_large'; end if;
         insert into housing_private.insight_facts(version,scope,code,place,periods)
           select '{version}',r->>0,r->>1,r->2,r->3 from jsonb_array_elements(batch) r
           on conflict do nothing;
         select count(*) into n from jsonb_array_elements(batch) r join housing_private.insight_facts f
            on f.version='{version}' and f.scope=r->>0 and f.code=r->>1 and f.place=r->2 and f.periods=r->3;
         return n;
       end; $$;
       revoke all on function public.housing_stage_insights(jsonb) from public,anon,authenticated;
       grant execute on function public.housing_stage_insights(jsonb) to service_role;
       notify pgrst,'reload schema';
    """
    remove="drop function if exists public.housing_stage_insights(jsonb); notify pgrst,'reload schema';"
    def upload(start):
        batch = rows[start:start+BATCH]
        data = ('{"batch":['+','.join(batch)+']}').encode()
        req=urllib.request.Request('https://'+PROJECT+'.supabase.co/rest/v1/rpc/housing_stage_insights',
            data=data,headers={'Content-Type':'application/json','apikey':service,'Authorization':'Bearer '+service})
        client = urllib.request.build_opener(NoRedirect)
        for attempt in range(5):
            try:
                with client.open(req, timeout=40) as response:
                    if json.load(response)!=len(batch):
                        raise ValueError('Evidence differs from source')
                return len(batch)
            except OSError as e:
                if attempt==4:
                    raise RuntimeError('Staging failed at offset '+str(start)) from None
                print('Retry',start,getattr(e,'code',type(e).__name__),flush=True)
                time.sleep(2**attempt)
    try:
        execute(base+install+'commit;select true as installed;')
        time.sleep(2)
        with ThreadPoolExecutor(3) as pool:
            total = 0
            for n in pool.map(upload,range(0,len(rows),BATCH)):
                total+=n
                print('Verified',total,flush=True)
    finally:
        execute(remove+'select true as removed;')
    counts = execute(f"select scope,count(*) n from housing_private.insight_facts where version='{version}' group by scope;")
    if {item['scope']:int(item['n']) for item in counts} != expected:
        raise ValueError('Staging counts differ, retaining previous version')
    # Preserve the older facts for rollback. Old cached text cannot cross versions.
    print(execute(base+"lock table housing_private.market_dataset in share mode;"+checks+f"""
       insert into housing_private.insight_snapshot(id,version,revision)
         select true,'{version}',revision from housing_private.market_dataset where id
         on conflict(id) do update set version=excluded.version,revision=excluded.revision;
       commit;
       select revision,(version='{version}') as active from housing_private.insight_snapshot;
    """))


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--confirm-project',required=True,choices=[PROJECT])
    parser.add_argument('--rehearse',action='store_true')
    publish(parser.parse_args().rehearse)
