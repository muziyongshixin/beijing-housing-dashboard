import * as homeCheck from './home-check.mjs'
// Server-to-server only. There is no arbitrary prompt, model, tool, or URL argument.
const MODEL = '@cf/openai/gpt-oss-20b'
const SYSTEM = '你是二手住宅成交研究员，帮用户选择最值得核对的一组原始记录。输入是匿名统计分档，相同分档只表示处于同一区间。返回中文 JSON。focus 从候选字段选一项，单个小区优先考虑有价差的同类参照，对比时优先考虑变化方向分歧或组内价差。risk 写一个与该字段有关的具体假设，以“如果”开头，说明可能怎样误判。next 写一句能直接照做的核查动作，与假设用同一个分组变量。每句二十五至四十五个汉字。页面另有数字，文字用中文描述。核查依据限于以下口径。'
const angles={
  ...homeCheck.angles,
  样本覆盖:'成交分布可能集中在某几个月，核对各月成交记录的户型占比。',
  首尾单价:'如果期初和期末成交的户型分布不同，单价中位数的变化可能混入户型差异。只谈可比性，方向未知。选楼层或居室一个特征分组复算。',
  议价率:'首次挂牌与调价后的挂牌是不同基准，核对挂牌日期、历次调价与签约记录。',
  成交周期:'只含已售样本，补看尚未售出的挂牌，还要核对撤牌重挂。',
  同类参照:'同商圈样本已匹配居室和大致面积。价差可能来自楼层、电梯、装修或房龄，选其中一项复核。',
  组内价差:'单价中位数之差可能来自楼龄、户型或面积构成的差异，选其中一项复核。'
}
const fields=['focus','risk','next']
const topics=Object.keys(angles)
const choices=[
  ['样本量','较少','中等','较多'],
  ['月份覆盖','零散','间断','连续'],
  ['首尾单价','不足','明显回落','略降','接近持平','略升','明显抬升'],
  ['议价率','不足','整体溢价','接近挂牌','有一定让价','让价较多'],
  ['成交周期','不足','一个月内','一至三个月','超过三个月'],
  ['同商圈同居室相近面积价差','不足','低于参照','接近参照','高于参照'],
  ['组内单价','不比较','较低','居中','较高','接近']
]
export function makeRequest(input){
  if(!input||!['home','district'].includes(input.kind)||![6,12,36,60,0].includes(input.months)||
    typeof input.stale!=='boolean'||!Array.isArray(input.rows)||input.rows.length<1||input.rows.length>3||
    Object.keys(input).some(k=>!['kind','months','stale','rows','topics','check'].includes(k)))throw Error('invalid')
  if(!Array.isArray(input.topics)||input.topics.length<1||input.topics.length>topics.length||
    !input.topics.every(t=>topics.includes(t)))throw Error('invalid')
  let schema={type:'object',properties:{focus:{type:'string',enum:input.topics},risk:{type:'string'},
    next:{type:'string'}},required:fields,additionalProperties:false}
  const single=input.check!==undefined
  if(single){
    if(input.kind!=='home'||input.rows.length!==1)throw Error('invalid')
    schema=homeCheck.schema(input.topics)
  }
  const subjects=input.rows.map((row,i)=>{
    if(!Array.isArray(row)||row.length!==choices.length)throw Error('invalid')
    const obj={对象:input.rows.length===1?'本小区':'甲乙丙'[i]}
    row.forEach((x,j)=>{
      const list=choices[j]
      if(!Number.isInteger(x)||x<0||x>=list.length-1)throw Error('invalid')
      if(!x&&j>=2)return
      obj[list[0]]=list[x+1]
    })
    return obj
  })
  const facts={类型:input.kind==='home'?'小区':'行政区',完整月份区间:({6:'近半年',12:'近一年',36:'近三年',60:'近五年',0:'历史全段'})[input.months],时效:input.stale?'旧样本':'截至样本期末',统计:subjects}
  facts.候选字段=input.topics
  if(single){
    facts.同期对比=input.months===6?'最近半年与去年同期':input.months===12?'最近一年与之前一年':'区间内首尾两个对齐月份的年度'
    facts.核查依据=homeCheck.describe(input.check)
  }else facts.首尾窗口=input.months?'期初和期末各三个月':'期初和期末各十二个月'
  const guide=input.topics.map(t=>t+'，'+angles[t]).join('')
  return {messages:[{role:'system',content:(single?homeCheck.system:SYSTEM)+guide},{role:'user',content:JSON.stringify(facts)}],
    max_tokens:1200,temperature:0.2,reasoning_effort:'low',stream:false,
    response_format:{type:'json_schema',json_schema:{name:'housing_insight',strict:true,schema}}}
}

export function extract(result){
  // Never forward generated reasoning, raw provider errors, or extra fields.
  const text=result?.choices?.[0]?.message?.content ?? result?.response ??
    result?.output?.find(x=>x.type==='message')?.content?.find(x=>x.type==='output_text')?.text
  const obj=typeof text==='string'?JSON.parse(text.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'')):text
  if(typeof obj?.strategy==='string'&&typeof obj.next==='string'&&obj.next.length<=128){
    const [focus,probe]=obj.strategy.split('/')
    if(!topics.includes(focus)||!homeCheck.probes.includes(probe)||!homeCheck.schema([focus]).properties.strategy.enum.includes(obj.strategy))throw Error('response')
    return {focus,probe,next:obj.next.trim()}
  }
  if(!obj||!topics.includes(obj.focus)||fields.some(k=>typeof obj[k]!=='string'||obj[k].length<(k==='focus'?3:6)||obj[k].length>128))throw Error('response')
  return Object.fromEntries(fields.map(k=>[k,obj[k].trim()]))
}

function permitted(request,env){
  const secret=env.INSIGHT_GATE
  if(!/^[0-9a-f]{64}$/.test(secret||''))return false
  const header=request.headers.get('authorization')||''
  const enc=new TextEncoder()
  const a=enc.encode(header),b=enc.encode('Bearer '+secret)
  return a.length===b.length&&crypto.subtle.timingSafeEqual(a,b)
}
export default {
  async fetch(req,env){
    const reply=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'private, no-store'}})
    if(req.method!=='POST'||new URL(req.url).pathname!=='/review'||!permitted(req,env))
      return reply({error:'not_found'},404)
    let payload
    try{
      const body=await req.text()
      if(body.length>512)throw Error('body')
      payload=makeRequest(JSON.parse(body))
    }catch{return reply({error:'invalid'},400)}
    try{
      const answer=await env.AI.run(MODEL,payload)
      return reply({advice:extract(answer),model:'gpt-oss-20b'})
    }catch{return reply({error:'unavailable'},503)}
  }
}
