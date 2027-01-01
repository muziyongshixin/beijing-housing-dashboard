import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'

const db = new PGlite()
const sql = name => readFile(new URL('../'+name,import.meta.url),'utf8')
const users = Object.fromEntries(['admin','admin2','buyer','other','guest','unconfirmed'].map(k=>[k,randomUUID()]))
const address = name => name+'@example.test'
before(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,is_anonymous boolean);
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid$$;
    grant usage on schema public,auth to anon,authenticated,service_role;
  `)
  for (const n of ['202609170001_account_entitlements','202609170002_catalog_and_read_limits',
    '202609170003_admin_and_view_quotas','202609220007_market_cache','202612200010_paid_after_jan01',
    '202612310013_bj_member_index','202612310014_community_insight','202612310015_home_check',
    '202701010016_bj_member_summary','202701010017_admin_membership']) {
    await db.exec(await sql('supabase/migrations/'+n+'.sql'))
  }
  for (const [name,id] of Object.entries(users)) {
    await db.query('insert into auth.users values($1,$2,$3,$4)',
      [id,address(name),name==='unconfirmed'?null:'2026-12-01',name==='guest'])
    if (name.startsWith('admin')) await db.query('insert into housing_private.super_admins(user_id) values($1)',[id])
  }
  await db.exec(`
    insert into housing_private.communities(id,district,business_area,community) values(1,'测试区','测试商圈','测试小区');
    insert into housing_private.transactions(id,community_id,sale_date,area,unit_price,sale_price)
      values (1,1,'2026-10-12',75,40000,300);
    insert into housing_private.bj_member_index select 'city',revision,date '2026-11-09',
      decode(repeat('ab',30),'hex') from housing_private.market_dataset;
  `)
})
after(()=>db.close())

async function run(who,statement,params=[],role='authenticated') {
  return db.transaction(async tx=>{
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [users[who]||''])
    await tx.exec('set local role '+role)
    return (await tx.query(statement,params)).rows[0]?.result
  })
}
const manage = ({who='admin',email=address('buyer'),action='lookup',version=null,id=null,days=null,
                 views=null,unlimited=false,pending=false,note='',role}={}) =>
  run(who,'select public.housing_admin_member($1,$2,$3,$4,$5,$6,$7,$8,$9) as result',
    [email,action,version,id,days,views,unlimited,pending,note],role)
const access = (who='buyer')=>run(who,'select public.housing_access() as result')
const view = (id=randomUUID())=>run('buyer',
  "select public.housing_view_community('测试区','测试商圈','测试小区',$1) as result",[id])
const issue = async (ch,name='buyer',amount=3)=>{
  const code='bj_'+ch.repeat(43)
  const issued=await run('admin','select public.housing_admin_issue($1,$2,$3,12,14,$4) as result',
    [address(name),code,'membership-test-'+ch,amount])
  assert.equal(issued.ok,true)
  return code
}
const redeem = (code,name='buyer')=>run(name,'select public.housing_redeem($1) as result',[code])
const auditCount=async()=>Number((await db.query('select count(*) as n from housing_private.membership_changes')).rows[0].n)

test('production smoke rolls back synthetic admin, plans, receipts and audit rows',async()=>{
  await db.exec(await sql('scripts/verify_admin_membership.sql'))
  assert.equal(await auditCount(),0)
  assert.equal((await db.query('select * from housing_private.paid_tokens')).rows.length,0)
})

test('only verified super admins can search exact addresses or write, even if a user knows the version',async()=>{
  const member=await manage({email:'  BUYER@example.test  '})
  assert.equal(member.email,address('buyer'))
  assert.match(member.version,/^[0-9a-f]{64}$/)
  assert.equal(member.active_count,0)
  for(const action of ['lookup','reset','refill','cancel']){
    const params={action,version:member.version,id:randomUUID(),...(action==='reset'?{days:30,views:12}:{})}
    await assert.rejects(manage({...params,role:'anon'}),/permission denied/)
    for(const who of ['buyer','other'])await assert.rejects(manage({...params,who}),/admin_required/)
    for(const who of ['guest','unconfirmed'])await assert.rejects(manage({...params,who}),/verified_email_required/)
  }
  for(const who of ['buyer','admin']){
    await assert.rejects(run(who,'select * from housing_private.membership_changes'),/permission denied/)
    await assert.rejects(run(who,'select housing_private.member_plans($1) as result',[users.buyer]),/permission denied/)
  }
  for(const name of ['admin','admin2']){
    const email=address(name),s=await manage({email})
    assert.equal(s.protected,true)
    assert.equal((await manage({email,action:'reset',version:s.version,id:randomUUID(),days:30,views:12})).error,'protected_account')
  }
  for(const name of ['missing','guest','unconfirmed','%','bu_er']) {
    assert.equal((await manage({email:address(name)})).error,'recipient_not_verified')
  }
  assert.equal(await auditCount(),0)
})

test('limits are explicit, versions are account-bound and invalid requests are side-effect free',async()=>{
  const {version}=await manage()
  const reset={action:'reset',id:randomUUID(),version,days:30,views:999}
  for(const bad of [{days:null},{days:0},{days:3661},{views:null},{views:0},{views:1000001},
    {unlimited:true},{id:null},{version:null},{pending:true},{note:'a'.repeat(201)},{action:'other'}]){
    assert.equal((await manage({...reset,...bad})).error,'invalid_membership_parameters')
  }
  assert.equal((await manage({...reset,email:address('other')})).error,'membership_changed')
  assert.equal((await manage({action:'cancel',version,id:randomUUID()})).error,'no_active_membership')
  assert.equal((await manage({action:'refill',version,id:randomUUID()})).error,'no_used_views')
  assert.equal((await access()).tier,'registered')
  assert.equal(await auditCount(),0)
})

test('reset replaces every active plan, retains unredeemed codes and order history, and cannot replay across admins',async()=>{
  const originalCode=await issue('A')
  await redeem(originalCode)
  await redeem(await issue('B','buyer',null))
  const pending=await issue('C')
  const otherCode=await issue('D','other')
  const original=await manage()
  assert.equal(original.active_count,2)
  assert.equal(original.unlimited_views,true)
  assert.equal(original.pending_count,1)
  const reset={action:'reset',id:randomUUID(),version:original.version,days:15,views:2,note:'换套餐'}
  const plan=await manage(reset)
  assert.equal(plan.active_count,1)
  assert.equal(plan.remaining_views,2)
  assert.equal(plan.pending_count,1)
  assert.equal(plan.unlimited_views,false)
  assert.equal(plan.history[0].note,'换套餐')
  assert.equal(plan.history[0].prior_count,2)
  assert.equal(plan.history[0].views,2)
  assert.equal(plan.history[0].days,15)
  assert.ok(Math.abs(Date.parse(plan.expires_at)-Date.now()-15*86400000)<10000)
  assert.doesNotMatch(JSON.stringify(plan),/token_hash|order_ref|actor_id|user_id|"id"|bj_/)
  const receipt=randomUUID()
  assert.equal((await view(receipt)).access.remaining_views,1)
  const replay=await manage(reset)
  assert.equal(replay.replayed,true)
  assert.equal(replay.remaining_views,1)
  assert.equal(replay.expires_at,plan.expires_at)
  for(const change of [{who:'admin2'},{email:address('other')},{note:'改变备注'},{days:30}])
    assert.equal((await manage({...reset,...change})).error,'membership_request_conflict')
  assert.equal((await manage({...reset,id:randomUUID()})).error,'membership_changed')
  const orders=await db.query("select order_ref,revoked_at from housing_private.paid_tokens where redeemed_by=$1",[users.buyer])
  assert.equal(orders.rows.length,3)
  assert.equal(orders.rows.filter(x=>x.revoked_at).length,2)
  assert.equal((await redeem(originalCode)).ok,false)
  const refill={action:'refill',id:randomUUID(),version:replay.version}
  const restored=await manage(refill)
  assert.equal(restored.remaining_views,2)
  assert.equal(restored.history[0].restored,1)
  assert.equal(restored.expires_at,plan.expires_at)
  assert.equal((await view(receipt)).charged,false)
  assert.equal((await view()).access.remaining_views,1)
  assert.equal((await manage(refill)).remaining_views,1)
  assert.equal(await auditCount(),2)
  const beforeCancel=await manage()
  const cancelled=await manage({action:'cancel',id:randomUUID(),version:beforeCancel.version})
  assert.equal(cancelled.active_count,0)
  assert.equal(cancelled.pending_count,1)
  assert.equal((await access()).tier,'registered')
  assert.equal((await view(receipt)).error,'community_locked')
  assert.equal((await redeem(pending)).ok,true)
  const afterCode=await manage()
  await issue('E')
  const freshCode=await issue('F')
  assert.equal((await manage({action:'cancel',id:randomUUID(),version:afterCode.version,pending:true})).error,'membership_changed')
  const current=await manage()
  const result=await manage({action:'cancel',id:randomUUID(),version:current.version,pending:true})
  assert.equal(result.active_count,0)
  assert.equal(result.pending_count,0)
  assert.equal(result.history[0].voided,2)
  assert.equal((await redeem(pending)).ok,false)
  assert.equal((await redeem(freshCode)).ok,false)
  assert.equal((await redeem(otherCode,'other')).ok,true)
  assert.equal((await access('other')).remaining_views,3)
  assert.equal((await manage(reset)).active_count,0)
  assert.equal(result.history.length,3)
  assert.equal(await auditCount(),4)
})

test('refilling mixed plans leaves unlimited, expired and unrelated plans alone',async()=>{
  const email=address('other')
  const initial=await manage({email})
  await db.query("update housing_private.paid_tokens set used_views=2 where redeemed_by=$1",[users.other])
  await redeem(await issue('G','other',null),'other')
  await db.query("update housing_private.paid_tokens set used_views=6 where redeemed_by=$1 and max_views is null",[users.other])
  await db.query(`insert into housing_private.paid_tokens(order_ref,token_hash,duration_days,redeem_before,redeemed_by,
    redeemed_at,expires_at,max_views,used_views) values
    ('expired-plan',repeat('a',64),1,now(),$1,now()-interval '4 days',now()-interval '3 days',2,2)`,[users.other])
  const s=await manage({email})
  assert.equal(s.active_count,2)
  assert.equal(s.metered_used,2)
  assert.equal(s.unlimited_views,true)
  const restored=await manage({email,action:'refill',id:randomUUID(),version:s.version})
  assert.equal(restored.metered_used,0)
  assert.equal(restored.expires_at,s.expires_at)
  assert.equal(restored.plans.find(x=>x.max_views!=null).expires_at,initial.expires_at)
  assert.deepEqual(restored.plans.map(p=>p.expires_at),s.plans.map(p=>p.expires_at))
  assert.equal(restored.plans.find(x=>x.max_views===null).used_views,6)
  const cancel=await manage({email,action:'cancel',id:randomUUID(),version:restored.version})
  assert.equal(cancel.active_count,0)
  const expired=(await db.query("select used_views,revoked_at from housing_private.paid_tokens where order_ref='expired-plan'")).rows[0]
  assert.deepEqual(expired,{used_views:2,revoked_at:null})
})

test('cancel invalidates both existing receipts, AI and latest summaries, including after reactivation',async()=>{
  const initial=await manage()
  const r=await manage({action:'reset',id:randomUUID(),version:initial.version,days:30,views:4})
  const communityId=randomUUID(),marketId=randomUUID(),key='e'.repeat(64)
  await db.query(`insert into housing_private.market_cache(cache_key,params,public_version,private_version,algorithm_version,payload,expires_at)
    select $1,'{}','t',revision,'t','{"ok":true}',now()+interval '1 hour' from housing_private.market_dataset`,[key])
  const deliver=()=>run(null,'select public.housing_market_deliver($1,$2,$3) as result',[users.buyer,marketId,key],'service_role')
  const validate=()=>run('buyer','select public.housing_validate_views($1,$2) as result',[marketId,communityId])
  const current=()=>run('buyer',"select public.housing_bj_summary('city') as result")
  const insight=()=>run(null,`select public.housing_ai_report($1,'bj-current',array[repeat('a',16)],1,$2) as result`,
    [users.buyer,communityId],'service_role')
  await db.exec("insert into housing_private.insight_snapshot(version,revision) select repeat('a',64),revision from housing_private.market_dataset")
  assert.equal((await view(communityId)).charged,true)
  assert.equal((await deliver()).charged,true)
  assert.deepEqual(await validate(),{market_valid:true,community_valid:true})
  assert.equal((await current()).through,'2026-11-09')
  const billed=await manage()
  assert.equal(billed.remaining_views,r.remaining_views-2)
  const result=await manage({action:'cancel',id:randomUUID(),version:billed.version})
  assert.equal(result.active_count,0)
  assert.equal((await insight()).error,'membership_required')
  await assert.rejects(current(),/membership_required/)
  for(const reactivate of [false,true]){
    if(reactivate){
      await manage({action:'reset',id:randomUUID(),version:result.version,days:30,views:9})
      assert.equal((await insight()).error,'community_locked')
    }
    assert.equal((await view(communityId)).error,'community_locked')
    assert.equal((await deliver()).error,'market_locked')
    assert.deepEqual(await validate(),{market_valid:false,community_valid:false})
  }
  assert.equal((await access()).remaining_views,9)
})

test('an insert failure rolls back revocations and the server rate limit applies to lookup and writes',async()=>{
  const id=randomUUID()
  await run('admin',"select public.housing_admin_issue($1,$2,$3,10,5,1) as result",
    [address('other'),'bj_'+'Z'.repeat(43),'ADMIN-'+id])
  const initial=await manage()
  const change={action:'reset',id,version:initial.version,days:14,views:11}
  const n=await auditCount()
  await assert.rejects(manage(change),/unique constraint/)
  assert.deepEqual(await manage(),initial)
  assert.equal(await auditCount(),n)
  await db.query('update housing_private.read_limits set attempts=120,window_start=now() where user_id=$1',[users.admin])
  assert.equal((await manage()).error,'rate_limited')
  assert.equal((await manage(change)).error,'rate_limited')
})
