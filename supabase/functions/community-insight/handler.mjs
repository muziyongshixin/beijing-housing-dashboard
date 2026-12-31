import {categories,cleanAdvice,observation} from './evidence.mjs'
// The browser chooses subjects only. The database owns the snapshot, entitlement,
// sample sizes, billing boundary, report lease, cooldown, and cache.
const origins=new Set(['https://liyongzhi.xyz','https://muziyongshixin.github.io',
  'http://127.0.0.1:18876','http://127.0.0.1:18881'])
const periods=[6,12,36,60,0]
const receipt=/^[0-9a-f]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i
const allowedKeys=['scope','ids','period','refresh','receipt']
const errors={membership_required:403,community_locked:403,rate_limited:429,
  invalid_request:400,unknown_target:404,snapshot_unavailable:503,stale_report:409}

export function valid(request){
  const {scope,period,ids,refresh,receipt:key}=request||{}
  if(!['bj-history','sh-history','bj-current'].includes(scope)||!Number.isInteger(period)||
    !periods.hasOwnProperty(period)||!Array.isArray(ids)||ids.length<1||ids.length>3||
    new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string')||
    (refresh!==undefined&&typeof refresh!=='boolean')||
    (key!=null&&(scope!=='bj-current'||ids.length!==1||typeof key!=='string'||!receipt.test(key)))||
    Object.keys(request).some(k=>!allowedKeys.includes(k)))return false
  return ids.every(id=>/^[0-9a-f]{16}$/.test(id))||
    (ids.length>=2&&ids.every(id=>/^d:[\p{Script=Han}]{1,16}$/u.test(id)))
}

export function createHandler({authenticate,report,generate}){
  return async request=>{
    const origin=request.headers.get('origin')||''
    const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Vary':'Origin',
      ...(origins.has(origin)?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
        'Access-Control-Allow-Methods':'POST, OPTIONS'}:{})}
    const reply=(body,status=200)=>new Response(JSON.stringify(body),{headers,status})
    const fail=(error,status)=>reply({error},status)
    if(origin&&!origins.has(origin))return fail('origin_denied',403)
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers})
    if(request.method!=='POST')return fail('method_not_allowed',405)
    if(!request.headers.get('authorization')?.startsWith('Bearer '))return fail('verified_email_required',401)
    if(Number(request.headers.get('content-length'))>1536)return fail('invalid_request',400)
    let params
    try{
      const raw=await request.text()
      if(raw.length>1024)return fail('invalid_request',400)
      params=JSON.parse(raw)
      if(!valid(params))return fail('invalid_request',400)
    }catch{return fail('invalid_request',400)}
    try{
      const uid=await authenticate(request.headers.get('authorization'))
      if(!uid)return fail('verified_email_required',401)
      const query={p_uid:uid,p_scope:params.scope,p_period:params.period,p_ids:params.ids,
        p_refresh:params.refresh===true,p_receipt:params.receipt||null}
      let job=await report(query)
      if(job.status==='generate'){
        let advice=null
        try{advice=cleanAdvice(await generate(categories(job)),job)}catch{/* No provider detail in the response. */}
        job=await report({...query,p_lease:job.lease,p_advice:advice})
      }
      if(job.error&&Object.hasOwn(errors,job.error))return fail(job.error,errors[job.error])
      if(job.status==='pending')return reply({status:'pending'},202)
      if(!['ready','sparse','limit','unavailable'].includes(job.status))throw Error('unexpected')
      const data={status:job.status,scope:job.scope,period:job.period,facts:job.facts,
        admin:job.admin===true}
      if(job.status==='ready'){
        const advice=cleanAdvice(job.advice,job)
        if(!advice)return reply({...data,status:'unavailable'})
        return reply({...data,advice:{...advice,finding:observation(job,advice.focus)},created:job.created,cached:job.cached===true,
          refresh_failed:job.refresh_failed===true,model:'GPT-OSS 20B'})
      }
      return reply(data)
    }catch{return fail('report_unavailable',503)}
  }
}
