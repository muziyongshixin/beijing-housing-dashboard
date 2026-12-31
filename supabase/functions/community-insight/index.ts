import { createHandler } from './handler.mjs'

const url=Deno.env.get('SUPABASE_URL')!
const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const worker=Deno.env.get('INSIGHT_URL')||''
const gate=Deno.env.get('INSIGHT_GATE')||''
Deno.serve(createHandler({
  async authenticate(bearer:string){
    const res=await fetch(url+'/auth/v1/user',{headers:{apikey:key,Authorization:bearer},
      redirect:'error',signal:AbortSignal.timeout(8000)})
    if(!res.ok)return null
    const user=await res.json()
    return user.email_confirmed_at&&!user.is_anonymous?user.id:null
  },
  async report(args:unknown){
    const res=await fetch(url+'/rest/v1/rpc/housing_ai_report',{method:'POST',headers:{
      apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(args),
      redirect:'error',signal:AbortSignal.timeout(10000)})
    if(!res.ok)throw Error('report_unavailable')
    return res.json()
  },
  async generate(input:unknown){
    if(!/^https:\/\/housing-insight\.[a-z0-9-]+\.workers\.dev\/review$/.test(worker)||!gate)
      throw Error('unconfigured')
    const res=await fetch(worker,{method:'POST',headers:{Authorization:'Bearer '+gate,
      'Content-Type':'application/json'},redirect:'error',body:JSON.stringify(input),signal:AbortSignal.timeout(27500)})
    if(!res.ok)throw Error('unavailable')
    return (await res.json()).advice
  }
}))
