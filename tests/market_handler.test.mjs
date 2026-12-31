import {test} from 'node:test';import assert from 'node:assert/strict';import {gzipSync} from 'node:zlib';
import {createMarketHandler} from '../supabase/functions/market-report/handler.mjs';
import {normalizeParams,historicalMonths,digest,cacheKey} from '../supabase/functions/market-report/contract.mjs';
const id='00000000-0000-4000-8000-000000000001',origin='https://liyongzhi.xyz';
async function fixture(options={}){
 const contents={},manifest={months:{}};
 async function ref(name,data){const raw=JSON.stringify(data),bytes=gzipSync(raw),path='data/history/'+name+'.json.gz';contents[path]=bytes;return {path,sha256:await digest(bytes),bytes:bytes.length,raw_bytes:Buffer.byteLength(raw)};}
 manifest.catalog=await ref('catalog',[['测试','测试','甲']]);manifest.months['2025-08']=await ref('2025-08',[['2025-08',0,80,40000,null,null,'2']]);manifest.years={'2025':await ref('year-2025',[['2025-08',0,80,40000,null,null,'2']])};
 const calls=[],urls=[];const handler=createMarketHandler({manifest,publicBase:'https://raw.githubusercontent.com/muziyongshixin/beijing-housing-dashboard/'+ 'a'.repeat(40)+'/docs/',
 authenticate:async()=>options.unauthorized?null:id,delay:async()=>{},computeParts:options.computeParts,
 fetchPublic:async url=>{urls.push(url);return new Response(options.corrupt?new Uint8Array([1]):contents[url.split('/docs/')[1]]);},
 rpc:async(name,args)=>{calls.push({name,args});if(options.fail===name)throw Error('synthetic_failure');if(name==='housing_market_meta')return {revision:1,latest_date:'2026-08-29'};if(name==='housing_market_begin')return options.hit?{ready:true}:options.pending?{pending:true}:{lease:id};if(name==='housing_market_private_rows')return {rows:[],next_id:null};if(name==='housing_market_deliver')return {report:{},charged:true};return{ok:true};}});
 const run=(body={params:{},request_id:id},options={})=>handler(new Request('https://example.test/market-report',{method:'POST',headers:{origin,Authorization:'Bearer synthetic'},body:JSON.stringify(body),...options}));return {run,calls,urls};
}
test('normalized keys ignore presentation, include data filters/version, preserve zero, pre-roll and custom ranges',async()=>{
 const a=normalizeParams({window:24,min_total:0}),b=normalizeParams({window:'24',min_total:'0',level:'community',district:'海淀',sort:'area_change',limit:100});assert.deepEqual(a,b);assert.equal(a.trend_start,'2022-09');assert.equal(a.history_start,'2020-10');assert.equal(a.min_total,0);
 const local=normalizeParams({district:'海淀',business_area:'中关村'});assert.equal(local.district,'海淀');assert.equal(local.business_area,'中关村');
 assert.notEqual(await cacheKey(a,'x',1),await cacheKey(a,'x',2));assert.notEqual(await cacheKey(a,'x',1),await cacheKey(normalizeParams({metric:'p60'}),'x',1));
 for(const input of [{url:'evil'},{window:25},{metric:'invalid'},{area_min:NaN},{end_month:'2026-09'},[]])assert.throws(()=>normalizeParams(input));
 const params=normalizeParams({compare:'custom',base_start:'2018-04',base_end:'2018-12'});assert.deepEqual(historicalMonths(params,{months:{'2018-04':{},'2019-01':{},'2022-04':{},'2025-08':{}}}),['2018-04','2022-04','2025-08']);
});
test('unauthorized, oversized and unexpected params cannot fetch public source or calculate',async()=>{
 const a=await fixture({unauthorized:true});assert.equal((await a.run()).status,401);assert.equal(a.calls.length,0);
 const b=await fixture();assert.equal((await b.run({params:{},request_id:id,history:[]})).status,400);assert.equal(b.calls.length,0);assert.equal((await b.run({value:'x'.repeat(9000)})).status,413);
 assert.equal((await b.run(undefined,{headers:{origin:'https://evil.test'}})).status,403);
});
test('cold report uses only trusted verified snapshot and debits only after successful store',async()=>{
 const f=await fixture(),r=await f.run();assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(r.headers.get('access-control-allow-origin'),origin);
 assert.deepEqual(f.calls.map(x=>x.name),['housing_market_meta','housing_market_begin','housing_market_private_rows','housing_market_store','housing_market_deliver']);
 assert.equal(f.calls[2].args.p_lease,id);assert.equal(f.calls[3].args.p_payload.data_through,'2026-08-29');assert.equal(f.calls[3].args.p_payload.benchmark.current_volume,0);assert.ok(f.urls.every(u=>u.startsWith('https://raw.githubusercontent.com/')));
});
test('cache hits authorize/deliver without fetching history; integrity or SQL failure releases lease and never delivers',async()=>{
 const hit=await fixture({hit:true});await hit.run();assert.equal(hit.urls.length,0);assert.equal(hit.calls.at(-1).name,'housing_market_deliver');
 for(const options of [{corrupt:true},{fail:'housing_market_private_rows'},{fail:'housing_market_store'}]){const f=await fixture(options);assert.equal((await f.run()).status,400);assert.equal(f.calls.at(-1).name,'housing_market_release');assert.ok(!f.calls.some(c=>c.name==='housing_market_deliver'));}
 const busy=await fixture({pending:true});assert.equal((await (await busy.run()).json()).error,'compute_busy');assert.equal(busy.urls.length,0);
});

test('internal compute failure never stores or charges; all parts must complete before delivery',async()=>{
 const fail=await fixture({computeParts:async()=>{throw Error('compute_resource_limit')}});
 assert.equal((await (await fail.run()).json()).error,'compute_resource_limit');
 assert.deepEqual(fail.calls.map(x=>x.name),['housing_market_meta','housing_market_begin','housing_market_release']);
 const success=await fixture({computeParts:async({uid,lease,params})=>{assert.equal(uid,id);assert.equal(lease,id);assert.equal(params.window,6);return {benchmark:{},trends:{}}}});
 assert.equal((await success.run()).status,200);assert.equal(success.urls.length,0);
 assert.deepEqual(success.calls.map(x=>x.name),['housing_market_meta','housing_market_begin','housing_market_store','housing_market_deliver']);
});

test('annual Pages file may overlap, but only the protected database supplies September 2025 and later',async()=>{
  const {computeReportPart}=await import('../supabase/functions/market-report/handler.mjs');
  const files=new Map();
  async function add(name,rows){
    const raw=JSON.stringify(rows),bytes=gzipSync(raw),path='data/history/'+name+'.json.gz';
    files.set(path,bytes);
    return {path,sha256:await digest(bytes),bytes:bytes.length,raw_bytes:Buffer.byteLength(raw)};
  }
  const manifest={
    catalog:await add('catalog',[['甲区','甲','甲小区']]),
    months:{'2025-08':{},'2025-09':{}},
    years:{'2025':await add('year-2025',[
      ['2025-08',0,80,51000,null,null,'2室'],
      ['2025-09',0,80,52000,null,null,'2室']
    ])}
  };
  const params=normalizeParams({end_month:'2025-09',window:1});
  assert.deepEqual(historicalMonths(params,manifest),['2025-08']);
  const result=await computeReportPart({uid:id,lease:id,params,manifest,
    publicBase:'https://raw.githubusercontent.com/muziyongshixin/beijing-housing-dashboard/'+'a'.repeat(40)+'/docs/',
    fetchPublic:async url=>new Response(files.get(url.split('/docs/')[1])),
    rpc:async()=>({rows:[['2025-09','甲区','甲','甲小区',80,53000,null,null,'2室']],next_id:null})});
  assert.equal(result.benchmark.base_price,51000);
  assert.equal(result.benchmark.current_price,53000);
  assert.equal(result.benchmark.current_volume,1);
});

test('Edge pins the adjusted Pages history, retaining only public months up to August 2025',async()=>{
  const {readFile}=await import('node:fs/promises');
  const load=async file=>JSON.parse(await readFile(new URL(file,import.meta.url),'utf8'));
  const edge=await load('../supabase/functions/market-report/public-history-manifest.json');
  const pages=await load('../docs/data/history/manifest.json');
  const meta=await load('../docs/data/meta.json');
  assert.ok(edge.price_mask?.version);
  assert.deepEqual(edge.price_mask,meta.price_mask);
  assert.equal(edge.source_sha256,pages.source_sha256);
  assert.deepEqual(edge.catalog,pages.catalog);
  assert.equal(edge.through,'2025-08-31');
  assert.deepEqual(edge.months,Object.fromEntries(Object.entries(pages.months).filter(([m])=>m<='2025-08')));
  assert.deepEqual(edge.years,Object.fromEntries(Object.entries(pages.years).filter(([y])=>y<='2025')));
});

test('trend workers skip custom baseline files and preserve empty district series at assembly',async()=>{
  const {computeReportPart}=await import('../supabase/functions/market-report/handler.mjs');
  const {computeMarket,assembleReport}=await import('../supabase/functions/market-report/compute.mjs');
  const files=new Map(),catalog=[['旧区','旧商圈','甲'],['新区','新商圈','乙']];
  const rows=[['2018-05',0,80,43000,null,null,'2室'],['2021-01',1,80,41000,9,0,'2室'],
              ['2025-08',1,80,51000,9,0,'2室']];
  async function add(name,items){
    const raw=JSON.stringify(items),bytes=gzipSync(raw),path='data/history/'+name+'.json.gz';
    files.set(path,bytes);
    return {path,sha256:await digest(bytes),bytes:bytes.length,raw_bytes:Buffer.byteLength(raw)};
  }
  const manifest={catalog:await add('catalog',catalog),months:{},years:{}};
  for(const row of rows){
    const year=row[0].slice(0,4);
    manifest.months[row[0]]={};
    manifest.years[year]=await add('year-'+year,[row]);
  }
  const params=normalizeParams({window:24,compare:'custom',base_start:'2018-04',base_end:'2026-11',metric:'mean'},'2026-11');
  const parts=[];
  for(const part of ['summary_global','summary_communities','city_trend','district_trends']){
    const requested=[];
    parts.push(await computeReportPart({uid:id,lease:id,params,manifest,part,
      publicBase:'https://raw.githubusercontent.com/muziyongshixin/beijing-housing-dashboard/'+'a'.repeat(40)+'/docs/',
      fetchPublic:async url=>{
        const file=url.split('/docs/')[1];requested.push(file);return new Response(files.get(file));
      },
      rpc:async()=>({rows:[],next_id:null})}));
    assert.equal(requested.includes(manifest.years['2018'].path),part.startsWith('summary'));
    assert.ok(requested.includes(manifest.years['2021'].path),'pre-roll month must be included');
  }
  const report=assembleReport(parts);
  assert.deepEqual(report,computeMarket(params,{communities:catalog,rows},[]));
  assert.ok(report.trends['旧区'].points.every(p=>p.price===null&&p.window_volume===0));
  assert.equal(report.trends['新区'].points[0].price,41000);
});

test('split trends retain pre-roll and exact medians across the join and the public/private boundary', async () => {
  const {computeReportPart}=await import('../supabase/functions/market-report/handler.mjs');
  const {combineTrends,trendParts}=await import('../supabase/functions/market-report/compute.mjs');
  const files=new Map(),catalog=[['甲区','甲','旧'],['乙区','乙','跨期']];
  const privateRows=[['2025-09','乙区','乙','跨期',80,41000,25,0,'2室'],['2026-11','丙区','丙','新',70,42000,null,null,'1室']];
  async function add(name,rows){
    const raw=JSON.stringify(rows),bytes=gzipSync(raw),path='data/history/'+name+'.json.gz';
    files.set(path,bytes);
    return {path,sha256:await digest(bytes),bytes:bytes.length,raw_bytes:Buffer.byteLength(raw)};
  }
  const manifest={catalog:await add('catalog',catalog),months:{},years:{}};
  for(const month of ['2021-01','2023-01','2024-11','2025-08']){
    const year=month.slice(0,4);
    manifest.months[month]={};
    manifest.years[year]=await add('year-'+year,[[month,year==='2021'?0:1,85,Number(year)*10,9,0,'2室']]);
  }
  for(const metric of ['median','mean','p30']){
    const params=normalizeParams({window:24,compare:'yoy',metric},'2026-11');
    const run=part=>computeReportPart({uid:id,lease:id,params,manifest,part,
      publicBase:'https://raw.githubusercontent.com/muziyongshixin/beijing-housing-dashboard/'+'a'.repeat(40)+'/docs/',
      fetchPublic:async url=>new Response(files.get(url.split('/docs/')[1])),
      rpc:async(name,args)=>{
        assert.ok(!part.endsWith('_first'));
        assert.equal(args.p_params,params);
        return {rows:privateRows,next_id:null};
      }});
    for(const scope of ['city_trend','district_trends']){
      const chunks=await Promise.all(trendParts.filter(p=>p.startsWith(scope)).map(run));
      assert.deepEqual(combineTrends(params,chunks),await run(scope));
    }
  }
});
