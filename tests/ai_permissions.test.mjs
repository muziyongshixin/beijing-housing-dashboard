import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
const uid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const buyer=uid(1),admin=uid(2),other=uid(3),rid=n=>uid(100+n);
before(async()=>{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,is_anonymous boolean);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 grant usage on schema auth,public to anon,authenticated,service_role;`);
 for(const f of ['202609170001_account_entitlements.sql','202609170002_catalog_and_read_limits.sql','202609170003_admin_and_view_quotas.sql','202609220007_market_cache.sql','202609220009_market_private_pages.sql','202612200010_paid_after_jan01.sql','202612310014_community_insight.sql','202612310015_home_check.sql'])await db.exec(await readFile(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'));
 await db.exec(`insert into auth.users values('${buyer}','buyer@example.test',now(),false),('${admin}','admin@example.test',now(),false),('${other}','other@example.test',now(),false);
 insert into housing_private.super_admins values('${admin}',true,now());
 insert into housing_private.communities(id,district,business_area,community) values(1,'测试','测试','甲');
 insert into housing_private.transactions(id,community_id,sale_date,area,unit_price,sale_price) values(1,1,'2026-08-29',80,50000,400);
 insert into housing_private.paid_tokens(order_ref,token_hash,duration_days,redeem_before,redeemed_by,redeemed_at,expires_at,max_views) values('TEST-CACHE',repeat('a',64),30,now()+interval '1 day','${buyer}',now(),now()+interval '1 day',2);`);
 await loadFacts()
});
after(()=>db.close());
async function as(role,who,sql,args=[]){await db.exec('begin');try{await db.query("select set_config('request.jwt.claim.sub',$1,true)",[who]);await db.exec('set local role '+role);const r=await db.query(sql,args);await db.exec('commit');return r.rows[0]?.r;}catch(e){await db.exec('rollback');throw e;}}
const rpc=(name,args)=>as('service_role','',`select public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) r`,args);

const [a,b,c]=['a','b','c'].map(x=>x.repeat(16))
const advice={finding:'样本连续',risk:'户型影响',next:'核对楼层'}
const q=(who,{ids=[a],scope='bj-current',period=1,receipt=null,refresh=false,lease=null,value=null}={})=>
 rpc('housing_ai_report',[who,scope,ids,period,receipt,refresh,lease,value])
async function loadFacts(){
 await db.exec(`insert into housing_private.insight_snapshot(version,revision)
   select repeat('b',64),revision from housing_private.market_dataset;
   insert into housing_private.view_receipts(user_id,request_id,community_id,token_id)
     select '${buyer}','${rid(1)}',1,id from housing_private.paid_tokens where redeemed_by='${buyer}';
   update housing_private.paid_tokens set used_views=max_views;`)
 for(const scope of ['bj-history','bj-current','sh-history']){
  for(const [id,name,n] of [[a,'甲',12],[b,'乙',66],[c,'丙',2],['d:甲','甲',56],['d:乙','乙',65]]){
   const row=[n,6,43088,-1,6,44,77,6,[2,15,30,4],{trend:{raw:-3}},[{id:b,n:6,unit:52345}]]
   await db.query("insert into housing_private.insight_facts values(repeat('b',64),$1,$2,$3,$4)",
    [scope,id,JSON.stringify(['测试','测试',name]),JSON.stringify(Array(5).fill(row))])
  }
 }
}
test('only the server can access report data, reserve slots or publish results',async()=>{
 for(const role of ['anon','authenticated']){
  await assert.rejects(as(role,buyer,'select public.housing_ai_report($1,$2,$3,$4) r',[admin,'bj-current',[a],1]),/permission denied/)
  for (const table of ['insight_cache','insight_facts','insight_snapshot','insight_limits'])
   await assert.rejects(as(role,buyer,'select * from housing_private.'+table),/permission denied/)
 }
 await assert.rejects(q(uid(86)),/verified_email_required/)
 assert.equal((await q(other,{scope:'bj-history'})).error,'membership_required')
 for (const ids of [[],[a,a],[a,'d:甲'],['d:甲'],['id'],[a,b,c,'a']])assert.equal((await q(admin,{ids})).error,'invalid_request')
 assert.equal((await q(admin,{ids:['e'.repeat(16)]})).error,'unknown_target')
 assert.equal((await q(admin,{ids:[c]})).status,'sparse')
})
test('one reservation per report, cached comparison survives reversal, revision and scope matter',async()=>{
 const job=await q(admin,{ids:[b,a]})
 assert.equal(job.status,'generate')
 assert.deepEqual(job.facts.map(f=>f.id),[a,b])
 assert.equal((await q(admin,{ids:[a,b]})).status,'pending')
 assert.equal((await q(admin,{ids:[b,a],lease:uid(33),value:advice})).error,'stale_report')
 assert.equal((await q(admin,{ids:[b,a],lease:job.lease,value:advice})).cached,false)
 assert.deepEqual((await q(admin,{ids:[a,b]})).advice,advice)
 assert.equal((await q(buyer,{ids:[b,a]})).error,'community_locked')
 for(const options of [{ids:[b,a],scope:'sh-history'},{ids:[a,b],period:0},{ids:['d:乙','d:甲']}]){
   const r=await q(admin,options)
   assert.equal(r.status,'generate')
   assert.equal((await q(admin,{...options,lease:r.lease})).status,'unavailable')
   assert.equal((await q(admin,options)).status,'unavailable')
 }
 const reset=await q(admin,{ids:[b,a],refresh:true})
 const kept=await q(admin,{ids:[a,b],refresh:true,lease:reset.lease})
 assert.equal(kept.refresh_failed,true);assert.deepEqual(kept.advice,advice)
})
test('per-member cap allows the twentieth attempt and preserves cached results',async()=>{
 const req={scope:'bj-history',period:3,ids:[b]}
 await db.query("insert into housing_private.insight_limits(day,actor,used) values((now() at time zone 'UTC')::date,$1,19)",[buyer])
 const task=await q(buyer,req)
 assert.equal(task.status,'generate')
 const done=await q(buyer,{...req,lease:task.lease,value:advice})
 assert.equal(done.status,'ready')
 assert.equal((await q(buyer,{...req,period:4})).status,'limit')
 assert.equal((await q(buyer,req)).cached,true)
 const counts=await db.query('delete from housing_private.insight_limits where actor=$1 returning used',[buyer])
 assert.equal(counts.rows[0].used,20)
})
test('expired reports require a new generation. An expired lease cannot overwrite its successor',async()=>{
 const req={scope:'sh-history',period:2,ids:[b]}
 const abandoned=await q(admin,req)
 await db.query("update housing_private.insight_cache set reserved_until=now()-interval '1 minute' where lease=$1",[abandoned.lease])
 const fresh=await q(admin,req)
 assert.equal(fresh.status,'generate')
 assert.notEqual(abandoned.lease,fresh.lease)
 assert.equal((await q(admin,{...req,lease:abandoned.lease,value:advice})).error,'stale_report')
 const stamp={...advice,source:'fresh'}
 assert.equal((await q(admin,{...req,lease:fresh.lease,value:stamp})).status,'ready')
 await db.exec("update housing_private.insight_cache set created_at=now()-interval '31 days' where advice->>'source'='fresh'")
 const renew=await q(admin,req)
 assert.equal(renew.status,'generate')
 assert.equal((await q(admin,{...req,lease:renew.lease})).status,'unavailable')
})
test('last-view receipt is scoped to one home, no cross-cache, no extra billing, revocation checked again',async()=>{
 const receipt=rid(1)
 assert.equal((await q(buyer)).error,'community_locked')
 assert.equal((await q(buyer,{ids:[b],receipt})).error,'community_locked')
 assert.equal((await q(buyer,{receipt,refresh:true})).error,'membership_required')
 const job=await q(buyer,{receipt})
 assert.equal(job.status,'generate');assert.equal(job.facts[0].m[7],null)
 assert.equal(job.facts[0].m[8],null)
 assert.equal(job.facts[0].m[9].trend.raw,-3)
 assert.equal(job.facts[0].m[10],null)
 assert.doesNotMatch(JSON.stringify(job),/52345/)
 assert.equal((await q(buyer,{receipt,lease:job.lease,value:advice})).status,'ready')
 const reread=await q(buyer,{receipt})
 assert.equal(reread.cached,true)
 assert.equal(reread.facts[0].m[10],null)
 assert.equal((await q(admin,{receipt})).status,'generate')
 const current=await q(buyer,{scope:'bj-history'})
 assert.equal(current.status,'generate')
 assert.equal(current.facts[0].m[10][0].unit,52345)
 await db.exec("update housing_private.paid_tokens set revoked_at=now()")
 assert.equal((await q(buyer,{scope:'bj-history',lease:current.lease,value:advice})).error,'membership_required')
 assert.equal((await q(buyer,{receipt})).error,'membership_required')
 const result=await db.query('select used_views from housing_private.paid_tokens')
 assert.equal(result.rows[0].used_views,2)
})
test('limits affect new generations, not valid cache reads. Stale revisions fail closed',async()=>{
 await db.exec("update housing_private.insight_limits set used=80 where actor='all'")
 assert.equal((await q(admin,{ids:[b]})).status,'limit')
 assert.equal((await q(admin,{ids:[a,b]})).cached,true)
 await db.exec("update housing_private.market_dataset set revision=revision+1")
 assert.equal((await q(admin,{ids:[a,b]})).error,'snapshot_unavailable')
})
