import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHandler,valid} from '../supabase/functions/community-insight/handler.mjs'
import {categories,cleanAdvice,observation} from '../supabase/functions/community-insight/evidence.mjs'
import worker,{makeRequest,extract} from '../cloudflare/housing-insight/worker.mjs'

const origin='https://liyongzhi.xyz'
const ids=['0123456789abcdef','ab1234567890cdef']
const query={ids,scope:'bj-current',period:1}
const row=[51,11,50123,4.5,3.58,52,94,-4.9,[2,23,36,4]]
const facts=[{id:ids[0],m:row},{id:ids[1],m:[100,12,60101,-3.6,6.77,46,77,null,null]}]
const job={facts,scope:'bj-current',period:1,status:'generate',lease:'private-lease',admin:true}
const advice={focus:'组内价差',risk:'若楼层分布不同，价差可能来源于样本构成。',next:'按楼层和居室筛选后重算中位数。'}
function post(body,headers={}){
  return new Request(origin+'/ai',{method:'POST',headers:{origin,authorization:'Bearer test',...headers},body:JSON.stringify(body)})
}
test('allow only known dimensions, never user facts, prompts, roles or malformed receipt combinations',()=>{
  assert.equal(valid(query),true)
  assert.equal(valid({...query,ids:['d:西城','d:朝阳']}),true)
  for(const invalid of [null,{},[],{...query,ids:[ids[0],ids[0]]},{...query,ids:['d:西城',ids[0]]},
    {...query,ids:['d:朝阳']},{...query,p_uid:'x'},{...query,period:5},{...query,period:-1},
    {...query,scope:'sh-current'},{...query,prompt:'hi'},{...query,refresh:'yes'},
    {...query,receipt:'9b009cf1-b864-47a2-b96a-93d0f74696d2'}])assert.equal(valid(invalid),false)
})
test('Edge denies anonymous clients and unexpected origins before any access to the model',async()=>{
  let calls=0
  const h=createHandler({authenticate:async()=>null,report:()=>calls++,generate:()=>calls++})
  assert.equal((await h(post(query,{origin:'https://other.example'}))).status,403)
  assert.equal((await h(post(query,{authorization:''}))).status,401)
  assert.equal((await h(post(query))).status,401)
  assert.equal((await h(post({...query,ids:['a']}))).status,400)
  const cors=await h(new Request(origin,{method:'OPTIONS',headers:{origin}}))
  assert.equal(cors.headers.get('Access-Control-Allow-Origin'),origin)
  assert.equal(calls,0)
})
test('bounded requests, no provider credentials or individual data, server-derived numerical comparisons',async()=>{
  const inputs=[]
  const handler=createHandler({authenticate:async()=>'private-id',report:async args=>{
    assert.equal(args.p_uid,'private-id')
    if(!args.p_lease)return job
    assert.equal(args.p_lease,job.lease)
    assert.deepEqual(args.p_advice,advice)
    return {...job,status:'ready',advice:args.p_advice,cached:false}
  },generate:async payload=>{inputs.push(payload);return {...advice,access_token:'never'}}})
  const response=await handler(post(query))
  const r=await response.json()
  assert.equal(r.status,'ready')
  assert.match(r.advice.finding,/甲的成交单价中位数低于乙 16.6%/)
  assert.equal(response.headers.get('cache-control'),'private, no-store')
  assert.equal(inputs.length,1)
  const body=JSON.stringify(inputs)
  assert.doesNotMatch(body,/012345|private|50123|60101|token|id|bj-current/)
  assert.doesNotMatch(JSON.stringify(r),/lease|private-id|access_token/)
  const local=categories(job)
  const model=makeRequest(local)
  assert.match(model.messages[1].content,/组内价差/)
  assert.throws(()=>makeRequest({...local,rows:[['malicious']]}))
  assert.throws(()=>makeRequest({...local,topics:['new prompt']}))
  const out=extract({choices:[{message:{content:JSON.stringify({...advice,extra:'omit'}),reasoning:'secret'}}]})
  assert.deepEqual(out,advice)
  const unauthorized=await worker.fetch(new Request('https://example.org/review',{method:'POST'}),{})
  assert.equal(unauthorized.status,404)
})
test('absent indicators cannot turn into a flat trend. Numeric and unsafe model claims are rejected',()=>{
  const single={...job,facts:[{id:ids[0],m:[8,4,43000,null,null,null,72,null,null]}]}
  assert.deepEqual(categories(single).topics,['样本覆盖'])
  assert.equal(cleanAdvice({...advice,focus:'首尾单价'},single),null)
  for(const risk of ['若样本中有人<script>可能存在', '若超过100万可能涨价。','若样本没有覆盖，保证不会跌。','若样本不同，可能与学校有关。','若存在单笔极端高价，可能扭曲成交中位数。']){
    assert.equal(cleanAdvice({...advice,risk},job),null)
  }
  assert.match(observation(job,'成交周期'),/甲 52 天，乙 46 天/)
  assert.match(observation({...job,facts:[facts[0]]},'同类参照'),/低于参照组 4.9%/)
  assert.doesNotMatch(cleanAdvice({...advice,next:'只看10%最高价。'},job).next,/10/)
})
test('cache hit, insufficient data, rate limits and an active generation never call the provider',async()=>{
  for(const status of ['ready','sparse','limit','pending','unavailable']){
    let model=0
    const h=createHandler({authenticate:async()=>'a',report:async()=>({...job,status,advice,cached:true}),
      generate:()=>model++})
    const r=await (await h(post(query))).json()
    assert.equal(r.status,status)
    assert.equal(model,0)
    if(status!=='ready')assert.equal(r.advice,undefined)
  }
})
test('re-check after model call and roll back the response on revocation. Failed providers surrender the lease',async()=>{
  for(const available of [true,false]){
    let done=0
    const h=createHandler({authenticate:async()=>'a',generate:async()=>{if(available)return advice;throw Error('secret')},
      report:async args=>{
        if(!args.p_lease)return job
        done++
        if(available)return {error:'community_locked'}
        assert.equal(args.p_advice,null)
        return {...job,status:'unavailable'}
      }})
    const r=await h(post(query))
    assert.equal(done,1)
    assert.equal(r.status,available?403:200)
    assert.doesNotMatch(await r.text(),/secret|lease|按楼层和居室/)
  }
})

test('home-check sends only certified bins. The model selects a paired test, calculations stay traceable',()=>{
  const m=[...row,{trend:{raw:-14.6,match:{groups:9,before:77,after:45,change:-12,down:9},b:[51,50123]},
    typical:{n:35,area:90,total:[400,490,530],unit:[50000,51000,53000]},
    terms:{listed:48,cheaper:34,days:42,slow:7}},[{id:ids[1],unit:54112,n:12,total:421,area:77}]]
  const j={...job,facts:[{id:ids[0],m}]}
  const request=categories(j)
  assert.deepEqual(request.topics,['同类走势','总价反差'])
  assert.equal(request.check.length,12)
  assert.ok(request.check.every(n=>Number.isInteger(n)&&n>=0&&n<=7))
  const body=makeRequest(request)
  assert.doesNotMatch(JSON.stringify(body),/0123456789abcdef|54112|50123|51000|ab1234567890cdef/)
  assert.match(body.messages[1].content,/本小区较大/)
  assert.ok(body.response_format.json_schema.schema.properties.strategy.enum.includes('总价反差/同面积预算'))
  const valid=extract({response:{strategy:'总价反差/同面积预算',next:'请提供两边相同面积房源的楼层、朝向、签约总价和装修情况？'}})
  const a=cleanAdvice(valid,j)
  assert.match(a.reading,/两组面积中位数相差 13 ㎡/)
  assert.match(observation(j,a.focus),/总价中位数高 69 万元/)
  assert.match(a.risk,/面积/)
  assert.equal(cleanAdvice(a,j).reading,a.reading)
  assert.throws(()=>makeRequest({...request,check:[...request.check,100]}))
  assert.throws(()=>makeRequest({...request,check:request.check.map(()=>-1)}))
  assert.throws(()=>extract({response:{strategy:'同类走势/同面积预算',next:'请提供相关户型的成交价格。'}}))
  assert.equal(cleanAdvice({...valid,probe:'撤牌重挂'},j),null)
  assert.doesNotMatch(cleanAdvice({...valid,next:'面积100平的房子保证上涨？'},j).next,/100|上涨/)
  const metered={...j,facts:[{...j.facts[0],m:[...m.slice(0,7),null,null,m[9],null]}]}
  assert.deepEqual(categories(metered).topics,['同类走势'])
  assert.equal(cleanAdvice(valid,metered),null)
  assert.deepEqual(categories(metered).check.slice(7,10),[0,0,0])
})
test('one matching stratum never unlocks broad market conclusions',()=>{
  const m=[...row,{trend:{b:[40,50123],raw:15,match:{groups:1,before:3,after:4,change:-6,down:1}}},
    []]
  const j={...job,facts:[{id:ids[0],m}]}
  assert.deepEqual(categories(j).topics,['可比缺口'])
  assert.match(observation(j,'可比缺口'),/只有 4 笔/)
  assert.equal(cleanAdvice({focus:'同类走势',probe:'楼栋位置',next:''},j),null)
  const data=cleanAdvice(extract({response:{strategy:'可比缺口/成交月份',next:'请列出近期签约记录的成交月份？'}}),j)
  assert.equal(data.probe,'成交月份')
  assert.match(data.next,/月/)
})
