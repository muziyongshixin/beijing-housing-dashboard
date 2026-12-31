// Execute the real public WASM analytics in a worker-like VM (not a browser test).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,webcrypto} from 'node:crypto';
import {gzipSync} from 'node:zlib';

const root=fileURLToPath(new URL('../docs/',import.meta.url));
test('published HTML and worker imports carry matching content versions',()=>{
  const version=name=>createHash('sha256').update(readFileSync(resolve(root,name))).digest('hex').slice(0,16);
  for(const name of ['index.html','admin.html']){
    const html=readFileSync(resolve(root,name),'utf8');
    const assets=[...html.matchAll(/(?:src|href)="\.\/([^"?]+\.(?:js|css))(?:\?v=([a-f0-9]+))?"/g)];
    assert.ok(assets.length>0);
    for(const [,asset,hash]of assets)assert.equal(hash,version(asset),asset);
  }
  for(const [file,child]of [['pages-client.js','pages-worker.js'],['pages-worker.js','pages-data.js']])
    assert.ok(readFileSync(resolve(root,file),'utf8').includes(`./${child}?v=${version(child)}`));
});
test('worker serves presets and community shards without loading SQLite, with custom fallback',async()=>{
  let serial=0;const pending=new Map(),progress=[],fetched=[],imports=[];
  const context=vm.createContext({console,crypto:webcrypto,URL,URLSearchParams,TextDecoder,TextEncoder,Response,Blob,Uint8Array,AbortController,DecompressionStream,
    setTimeout,clearTimeout,WorkerGlobalScope:class{},location:{href:'https://example.test/housing/pages-worker.js'},
    fetch:async (input,options)=>{
      const url=new URL(input,'https://example.test/housing/pages-worker.js');
      fetched.push(url.pathname);
      assert.equal(url.origin,'https://example.test');
      if(url.pathname.endsWith('/meta.json'))assert.equal(options.cache,'no-store');
      if(url.pathname.endsWith('.gz')){assert.equal(options.cache,options.headers?.Range?'no-store':'force-cache');assert.match(url.searchParams.get('v'),/^[a-f0-9]{64}$/);}
      const path=resolve(root,url.pathname.replace(/^\/housing\//,''));
      assert.ok(path.startsWith(root));
      const bytes=readFileSync(path);return new Response(bytes,{headers:{'content-type':path.endsWith('.wasm')?'application/wasm':'application/octet-stream','content-length':String(bytes.length)}});
    },
    postMessage:r=>{if(r.progress!==undefined){progress.push(r.progress);return;}const p=pending.get(r.id);pending.delete(r.id);r.error?p.reject(Error(r.error)):p.resolve(structuredClone(r.value));}
  });
  context.self=context;
  context.importScripts=(...paths)=>paths.forEach(path=>{imports.push(path);vm.runInContext(readFileSync(resolve(root,path.split('?')[0]),'utf8'),context,{filename:path});});
  vm.runInContext(readFileSync(resolve(root,'pages-worker.js'),'utf8'),context);
  const call=(method,params='')=>new Promise((resolve,reject)=>{const id=++serial;pending.set(id,{resolve,reject});context.onmessage({data:{id,method,params}});});
  const initializing=call('initialize');
  const analyzing=call('analyze','level=district&limit=500');
  const meta=await initializing,result=await analyzing;
  assert.equal(meta.date_max,'2026-01-01');assert.equal(meta.cleaning.kept_rows,463664);
  assert.ok(progress.some(p=>p.includes('无需下载整库')));
  assert.ok(result.rows.length>3);assert.ok(result.rows.length<=500);assert.equal(result.config.limit,500);
  assert.ok(result.rows.every(r=>r.current_volume>=10&&r.base_volume>=10));
  await assert.rejects(call('unknown'),/Unknown calculation/);
  const trend=await call('trend');assert.ok(trend.points.length>0);
  const communities=await call('searchCommunities','q=阳光南里');assert.ok(communities.results.length);
  const item=communities.results[0];
  const details=await call('communityDetail',new URLSearchParams({district:item.district,business_area:item.business_area,community:item.community}).toString());
  assert.ok(details.transactions.length);assert.ok(details.transactions.every(t=>t.sale_date<='2026-01-01'));
  assert.ok(!fetched.some(p=>p.includes('sqlite3')||p.includes('wasm')));
  assert.ok(!imports.some(p=>p.includes('wasm')));
  const before=fetched.length;
  await call('communityDetail',new URLSearchParams({district:item.district,business_area:item.business_area,community:item.community,metric:'p30'}).toString());
  assert.equal(fetched.length,before,'same community reuses its shard');
  const custom=await call('analyze','metric=mean&level=district');
  assert.equal(custom.config.metric,'mean');
  assert.equal(fetched.filter(p=>p.endsWith('transactions.sqlite3.gz')).length,1);
  await call('analyze','metric=p30&district=朝阳');assert.equal(fetched.filter(p=>p.endsWith('transactions.sqlite3.gz')).length,1);
});

test('worker client routes concurrent responses, progress, and loading errors',async()=>{
  let worker;class TestWorker{constructor(url){assert.equal(url,'./pages-worker.js');worker=this;}messages=[];postMessage(m){this.messages.push(m);}terminate(){}}
  const context=vm.createContext({Worker:TestWorker,window:{},setTimeout,clearTimeout});
  vm.runInContext(readFileSync(new URL('../static/pages-client.js',import.meta.url),'utf8'),context);
  const data=context.window.DashboardData,progress=[];
  const initialization=data.initialize(v=>progress.push(v)),analysis=data.analyze(new URLSearchParams('limit=500'));
  worker.onmessage({data:{id:1,progress:'50%'}});worker.onmessage({data:{id:2,value:{rows:[]}}});worker.onmessage({data:{id:1,value:{ready:true}}});
  assert.deepEqual(progress,['50%']);assert.equal((await initialization).ready,true);assert.deepEqual(await analysis,{rows:[]});
  assert.equal(worker.messages[1].params,'limit=500');
  const failure=data.trend(new URLSearchParams());worker.onerror();await assert.rejects(failure,/后台计算加载失败/);await assert.rejects(data.analyze(),/后台计算加载失败/);
});

test('unresponsive worker rejects concurrent requests and a retry creates a fresh worker',async()=>{
  const workers=[],timers=new Map();let timerId=0;
  class TestWorker{constructor(){workers.push(this);}messages=[];postMessage(m){this.messages.push(m);}terminate(){this.terminated=true;}}
  const context=vm.createContext({Worker:TestWorker,window:{},setTimeout:(fn,ms)=>{timers.set(++timerId,{fn,ms});return timerId;},clearTimeout:id=>timers.delete(id)});
  vm.runInContext(readFileSync(new URL('../static/pages-client.js',import.meta.url),'utf8'),context);
  const data=context.window.DashboardData;
  const a=assert.rejects(data.analyze(),/后台计算超时/),b=assert.rejects(data.trend(),/后台计算超时/);
  assert.equal(workers.length,1);assert.equal(timers.get(1).ms,240000);
  timers.get(1).fn();await Promise.all([a,b]);assert.equal(timers.size,0);assert.equal(workers[0].terminated,true);
  const retry=data.analyze();assert.equal(workers.length,2);
  workers[0].onmessage({data:{id:1,value:'late'}});workers[0].onerror();
  workers[1].onmessage({data:{id:3,value:{rows:[]}}});assert.deepEqual(await retry,{rows:[]});assert.equal(timers.size,0);
});

// A small, incompressible-on-purpose fixture spanning more than six ranges.
// Test the source directly so this also covers a build before docs/ is exported.
const block=512*1024, plain=Buffer.alloc(block*8+23,34);
for(let n=0;n<8;n++)plain[n*block]=n;
const zipped=gzipSync(plain,{level:0});
const file='data/transactions.sqlite3.gz';
const sha=createHash('sha256').update(zipped).digest('hex');
const versionedFile=file+'?v='+sha;
const workerURL='https://example.test/housing/pages-worker.js';
const absolute=path=>new URL(path,workerURL).href;
function publicCache(){
  const values=new Map();
  const key=p=>typeof p==='string'?absolute(p):p.url;
  const cache={
    match:async p=>values.has(key(p))?new Response(values.get(key(p))):undefined,
    put:async(p,response)=>{assert.equal(response.status,200);values.set(key(p),Buffer.from(await response.arrayBuffer()));},
    delete:async p=>values.delete(key(p)),
    keys:async()=>[...values.keys()].map(url=>({url})),
  };
  return {values,open:async name=>{assert.equal(name,'beijing-housing-public-sqlite-v1');return cache;}};
}

async function databaseWorker(respond,{caches,clock=setTimeout}={}){
  const ref={path:file,bytes:zipped.length,sha256:sha};
  const calls=[],messages=[];
  let opens=0;
  class Database{
    constructor(bytes){opens++;assert.ok(plain.equals(bytes));}
    exec(){return [{values:[[1,20260101]]}];}
    prepare(){return {bind(){},step(){return false;},free(){}};}
  }
  const ctx=vm.createContext({
    URL,URLSearchParams,Uint8Array,AbortController,TextDecoder,Blob,Response,DecompressionStream,
    location:{href:workerURL},crypto:webcrypto,caches,setTimeout:clock,clearTimeout,
    initSqlJs:async()=>({Database}),
    fetch:async (path,options)=>{
      if(path==='data/meta.json')return Response.json({max_month:'2026-01',default_end_month:'2025-12',
        date_max:'2026-01-01',cleaning:{kept_rows:1},pages:{database_gzip:ref}});
      assert.equal(path,versionedFile);
      assert.equal(options.credentials,'omit');
      assert.equal(options.mode,'same-origin');
      assert.equal(options.cache,'no-store');
      const range=options.headers?.Range;
      calls.push(range);
      const [,a,b]=range?.match(/^bytes=(\d+)-(\d+)$/)||[];
      return respond(Number(a),Number(b),options.signal,calls);
    }
  });
  ctx.self=ctx;ctx.window=ctx;
  vm.runInContext(readFileSync(new URL('../static/pages-data.js',import.meta.url),'utf8'),ctx);
  await ctx.DashboardData.initialize(msg=>messages.push(msg));
  assert.equal(calls.length,0,'startup must never start the full download');
  return {calls,messages,opened:()=>opens,run:()=>ctx.DashboardData.analyze(new URLSearchParams('metric=mean'))};
}

const rangeReply=(a,b,data=zipped,range=`bytes ${a}-${b}/${zipped.length}`)=>
  new Response(data.subarray(a,b+1),{status:206,headers:{'Content-Range':range}});

test('bounded parallel SQLite ranges retry only a failed piece and cache only the verified public gzip',async()=>{
  const caches=publicCache(),other=absolute('unrelated.gz');
  caches.values.set(absolute(file+'?v=old'),Buffer.of(1));
  caches.values.set(other,Buffer.of(2));
  let active=0,peak=0,retried=false;
  const w=await databaseWorker(async(a,b,signal,calls)=>{
    assert.equal(b,Math.min(a+block,zipped.length)-1);
    peak=Math.max(peak,++active);
    await new Promise(resolve=>setImmediate(resolve));
    if(a===0)assert.equal(calls.length,1,'wait for 206 before starting other ranges');
    active--;
    if(a===block&&!retried){retried=true;return new Response(null,{status:503});}
    return rangeReply(a,b);
  },{caches});
  await Promise.all([w.run(),w.run()]);
  assert.equal(peak,6);assert.equal(w.opened(),1);
  assert.equal(w.calls[0],'bytes=0-524287');
  assert.equal(w.calls.length,Math.ceil(zipped.length/block)+1);
  assert.equal(new Set(w.calls).size,w.calls.length-1);
  assert.ok(w.messages.some(m=>m.includes('100%')));
  assert.deepEqual([...caches.values.keys()].sort(),[absolute(versionedFile),other].sort());
  assert.ok(caches.values.get(absolute(versionedFile)).equals(zipped));
  const warm=await databaseWorker(()=>assert.fail('cache miss'),{caches});
  await warm.run();assert.equal(warm.calls.length,0);
  caches.values.get(absolute(versionedFile))[40]^=1;
  const repaired=await databaseWorker(()=>new Response(zipped),{caches});
  await repaired.run();assert.equal(repaired.calls.length,1);
  assert.ok(caches.values.get(absolute(versionedFile)).equals(zipped));
});

test('HTTP 200 reuses the probe body and explicit range rejection retries as one regular GET',async()=>{
  const local=await databaseWorker(()=>new Response(zipped),{caches:{open:async()=>{throw Error('storage disabled');}}});
  await local.run();assert.deepEqual(local.calls,['bytes=0-524287']);
  const legacy=await databaseWorker((a,b,signal,calls)=>calls.length===1?new Response(null,{status:416}):new Response(zipped));
  await legacy.run();assert.deepEqual(legacy.calls,['bytes=0-524287',undefined]);
});

test('wrong Content-Range, short reads and invalid SHA-256 cannot initialize SQLite or populate storage',async()=>{
  const broken=Buffer.from(zipped);broken[block+42]^=1;
  for(const [respond,message] of [
    [(a,b)=>rangeReply(a,b,zipped,`bytes ${a}-${b}/${zipped.length+1}`),/分片范围/],
    [(a,b)=>rangeReply(a,b,zipped.subarray(0,b)),/长度不一致/],
    [(a,b)=>rangeReply(a,b,broken),/校验失败/],
    [()=>new Response(broken),/校验失败/],
  ]){
    const caches=publicCache(),w=await databaseWorker(respond,{caches});
    await assert.rejects(w.run(),message);
    assert.equal(w.opened(),0);assert.equal(caches.values.size,0);
    assert.ok(w.calls.length<=Math.ceil(zipped.length/block));
  }
});

test('the overall database deadline cancels parallel downloads and a later call can retry',async()=>{
  let expire,stalled=true,aborted=0;
  const clock=(fn,ms)=>{if(ms===180000)expire=fn;return setTimeout(fn,ms);};
  const w=await databaseWorker((a,b,signal,calls)=>{
    if(!a||!stalled)return rangeReply(a,b);
    if(calls.length===7)queueMicrotask(expire);
    return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>{
      aborted++;reject(new DOMException('timeout','AbortError'));
    }));
  },{clock});
  await assert.rejects(w.run(),/超时/);
  assert.equal(w.calls.length,7);assert.equal(aborted,6);assert.equal(w.opened(),0);
  stalled=false;await w.run();assert.equal(w.opened(),1);
});

test('only known public snapshot files may use the repository, verified against the published digest', async()=>{
  const hashes = name=>createHash('sha256').update(readFileSync(resolve(root,name))).digest('hex');
  const page = readFileSync(resolve(root,'index.html'),'utf8');
  for(const city of ['bj','sh'])assert.ok(page.includes(`data-${city}="${hashes('data/'+city+'-explorer.json.gz')}"`));
  assert.ok(readFileSync(resolve(root,'pages-worker.js'),'utf8').includes('./public-download.js?v='+hashes('public-download.js').slice(0,16)));
  let requests=0,stale=false,aborted=false;
  const ctx=vm.createContext({
    location:{hostname:'liyongzhi.xyz'},AbortController,crypto:webcrypto,Uint8Array,clearTimeout,
    setTimeout:(fn,ms)=>setTimeout(fn,ms===1250?0:ms),
    fetch:async(url,opts)=>{
      requests++;
      assert.equal(url,'https://raw.githubusercontent.com/muziyongshixin/beijing-housing-dashboard/main/docs/'+file);
      assert.equal(opts.credentials,'omit');
      assert.equal(opts.referrerPolicy,'no-referrer');
      return new Response(stale?Buffer.of(0):zipped);
    }
  });
  vm.runInContext(readFileSync(resolve(root,'public-download.js'),'utf8'),ctx);
  const read=ctx.readPublicSnapshot;
  for(const path of ['data/transactions.sqlite3','data/private.json.gz',file+'?v=test','../'+file]){
    assert.equal(await read(path,sha,async()=>7),7);
  }
  assert.equal(await read(file,sha,async()=>9),9);
  assert.equal(requests,0);
  const bytes=await read(file,sha,signal=>new Promise((resolve,reject)=>{
    signal.addEventListener('abort',()=>{aborted=true;reject(Error('cancelled'));});
  }));
  assert.ok(aborted);
  assert.ok(zipped.equals(bytes));
  stale=true;
  await assert.rejects(read(file,sha,async()=>{throw Error('primary unavailable');}),/primary unavailable/);
  assert.equal(requests,2);
});
