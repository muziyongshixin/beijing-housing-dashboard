"""Publish the private archive in resumable chunks. Run from the linked project."""
import argparse, concurrent.futures, json, subprocess, time, urllib.request, urllib.error
from import_supabase import ROOT, PROJECT, execute

# The temporary importer can write only to the RLS-protected lookup table.
IMPORT = """
create or replace function public.housing_import_explorer_v1(batch jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 insert into housing_private.explorer_v1(kind,code,part,body)
 select r->>0,r->>1,(r->>2)::integer,r->3 from jsonb_array_elements(batch) r
 on conflict (kind,code,part) do update set body=excluded.body;
 get diagnostics n = row_count;
 return n;
end;
$$;
revoke all on function public.housing_import_explorer_v1(jsonb) from public,anon,authenticated;
grant execute on function public.housing_import_explorer_v1(jsonb) to service_role;
notify pgrst, 'reload schema';
"""
CLEAN = "drop function if exists public.housing_import_explorer_v1(jsonb); notify pgrst, 'reload schema';"


def chunks(path):
    batch, size = [], 0
    for row in path.open('rb'):
        kind, code, part, body = json.loads(row)
        if kind=='sh':
            assert body['sales'] and all(len(t)==9 and t[0]<='2025-08-02' for t in body['sales'])
        elif kind=='bj':
            assert not body['sales']
        else:
            assert kind=='directory' and all(len(t)==10 for t in body)
        if size+len(row)>900000 and batch:
            yield batch
            batch, size = [], 0
        batch.append(row)
        size+=len(row)
    if batch:
        yield batch


def publish(city):
    path = ROOT/'.private'/f'{city}-explorer.ndjson'
    batches = list(chunks(path))
    assert batches
    keys = json.loads(subprocess.run(['npx','--yes','supabase@2.117.0','projects','api-keys','--project-ref',PROJECT,'--reveal','-o','json'],capture_output=True,check=True,timeout=90).stdout)
    secret = next(k['api_key'] for k in keys if k['name']=='service_role')
    def send(i):
        batch=batches[i]
        request=urllib.request.Request('https://'+PROJECT+'.supabase.co/rest/v1/rpc/housing_import_explorer_v1',
          data=b'{"batch":['+b','.join(batch)+b']}',headers={'apikey':secret,'Authorization':'Bearer '+secret,'Content-Type':'application/json'})
        for attempt in range(5):
            try:
                with urllib.request.urlopen(request,timeout=55) as response:
                    assert json.load(response)==len(batch)
                return
            except (OSError,urllib.error.URLError) as err:
                print('retry', i, getattr(err,'code',type(err).__name__),flush=True)
                if attempt==4: raise RuntimeError('Import failed at batch '+str(i)) from None
                time.sleep(2**attempt)
    schema=(ROOT/'supabase/migrations/202612310012_explorer.sql').read_text()
    execute('begin;'+schema+IMPORT+'commit; select true as ready;')
    try:
        time.sleep(2)
        send(0)
        print('accepted',len(batches),'batches scheduled',flush=True)
        with concurrent.futures.ThreadPoolExecutor(3) as pool:
            for i,_ in enumerate(pool.map(send,range(1,len(batches))),2):
                if i%10==0:print('loaded',i,flush=True)
    finally:
        execute(CLEAN+' select true as removed;')
    print(execute("""select kind,count(*) as objects,sum(case when kind='directory' then jsonb_array_length(body)
      else jsonb_array_length(body->'sales') end) as records from housing_private.explorer_v1 group by kind;"""))


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--confirm-project',required=True,choices=[PROJECT])
    parser.add_argument('city',choices=['bj','sh'])
    publish(parser.parse_args().city)
