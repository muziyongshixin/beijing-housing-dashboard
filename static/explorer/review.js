// Statistical part of qicheng-weapp/cloud/home-check.js. Only rows supplied by
// the current view are used. No external research, account or report services.
import { esc, fmt, pct, monthShift } from './trend'
import { quantile as median } from '../detail-math.mjs'

const delta = (x,y) => x != null && y > 0 ? (x/y-1)*100 : null
const price = rows => median(rows.map(r=>r[1]))
const positive = x => Number.isFinite(x) && x > 0 ? x : null
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/
const index = m => Number(m.slice(0,4))*12 + Number(m.slice(5))
function bedrooms(layout){
  const found = String(layout||'').match(/(\d+|[一二三四五六七八九十])\s*(?:室|居|房)/)
  if(!found)return 0
  return Math.min(4,Number(found[1])||'一二三四五六七八九十'.indexOf(found[1])+1)
}

// Use the original report's sample order: month, unit, area, rooms, days,
// negotiation rate, sale price. Skip unavailable fields instead of using zero.
function summarize(item,name,start,end,width){
  const tx=[]
  for(const r of item.transactions || []){
    const month=String(r.sale_date||'').slice(0,7)
    if(!monthPattern.test(month)||month<start||month>end||!positive(r.unit_price))continue
    const ask=positive(r.listing_price), sale=positive(r.sale_price)
    tx.push([month,r.unit_price,positive(r.area),bedrooms(r.layout),positive(r.cycle_days),
      ask && sale ? (1-sale/ask)*100 : null,sale])
  }
  const listed=tx.map(r=>r[5]).filter(Number.isFinite)
  const cycles=tx.map(r=>r[4]).filter(Number.isFinite)
  const firstEnd=monthShift(start,width-1),lastStart=monthShift(end,1-width)
  const left=tx.filter(r=>r[0]<=firstEnd)
  const right=tx.filter(r=>r[0]>=lastStart)
  const change=Math.min(left.length,right.length)>=3 ? delta(price(right),price(left)) : null
  const available=i=>tx.filter(r=>r[i]!=null).length>=3?median(tx.map(r=>r[i])):null
  return {name,tx,n:tx.length,observed:new Set(tx.map(r=>r[0])).size,unit:price(tx),
    value:available(6),size:available(2),change,
    gap:median(listed),gapN:listed.length,days:median(cycles),daysN:cycles.length}
}

// Anchor on the first community's median size and most common room count
// within that size band. Both sides must have at least three matched sales.
function matched(subject,peers){
  if(!subject.size)return null
  const lower=subject.size*.85,upper=subject.size*1.15
  const band=r=>r[2]>=lower&&r[2]<=upper
  const freq=new Map()
  for(const r of subject.tx.filter(band))if(r[3])freq.set(r[3],1+(freq.get(r[3])||0))
  const mode=Array.from(freq).sort((a,b)=>b[1]-a[1]||a[0]-b[0])[0]
  if(!mode)return null
  const same=r=>band(r)&&r[3]===mode[0]
  const own=subject.tx.filter(same)
  const options=peers.map(p=>({name:p.name,items:p.tx.filter(same)}))
    .filter(x=>x.items.length>=3).sort((a,b)=>b.items.length-a.items.length)
  if(own.length<3||!options.length)return null
  const label=mode[0]===4?'四室及以上':mode[0]+' 室'
  const base=price(own)
  return {label:label+' · '+lower.toFixed(1)+'–'+upper.toFixed(1)+' ㎡',n:own.length,unit:base,
    options:options.map(({items,name})=>({name,n:items.length,unit:price(items),difference:delta(base,price(items))}))}
}

function overview(s,months,width){
  const title=`<b>${esc(s.name)} · ${fmt(s.n)} 笔</b>`
  if(s.n<3)return `<div class="z-stat">${title}<p class="z-hint">区间样本不足 3 笔，暂不计算中位数与涨跌幅。</p></div>`
  const coverage=`${s.observed} / ${months} 个月有成交记录`
  const density=s.observed<Math.ceil(months*.75)?'空白月份仅代表未收录成交':s.n>=12?'样本较连续':'样本总量较少'
  const reason=width?'首尾至少一段不足 3 笔，暂不计算涨跌幅':'单月不计算区间涨跌幅'
  const gap=s.gapN>=3 ? fmt(s.gap,2)+'%' : '—'
  const days=s.daysN>=3 ? fmt(s.days,1) : '—'
  return `<div class="z-stat z-profile">${title}
    <div class="z-facts">
      <div>单价（元/㎡）<b>${fmt(s.unit)}</b></div>
      <div>总价（万）<b>${fmt(s.value,2)}</b></div>
      <div>面积（㎡）<b>${fmt(s.size,2)}</b></div>
      <div>议价率<b>${gap}</b></div>
      <div>周期（天）<b>${days}</b></div>
      <div>单价变化<b>${s.change==null?'—':pct(s.change)}</b></div>
    </div>
    <small>${coverage}，${density}。挂牌价有效 ${s.gapN} 笔，周期有效 ${s.daysN} 笔。${s.change==null?reason+'。':''}</small>
  </div>`
}

function comparison(all){
  const base=all[0]
  const pair=matched(base,all.slice(1))
  if(!pair)return '<p class="z-hint">按首个小区的面积中位数上下 15% 和该范围内最常见的室数筛选，暂时没有双方都达到 3 笔的可比样本。</p>'
  return `<div class="z-stat"><b>相近户型 · ${pair.label}</b>
    <p class="z-hint">${esc(base.name)} ${pair.n} 笔，单价中位数 ${fmt(pair.unit)} 元/㎡。${pair.options.map(o=>
      `${esc(o.name)} ${o.n} 笔，${fmt(o.unit)} 元/㎡，首个小区相对该小区 ${pct(o.difference)}。`).join('')}</p>
    <small>按首个小区的面积中位数上下 15% 和该范围内最常见的室数筛选，仅列双方均满 3 笔的组合。楼层、楼龄与成交月份仍可能不同。</small>
  </div>`
}

export function review(items,start,end,city){
  if(!items?.length||!monthPattern.test(start)||!monthPattern.test(end)||end<start)return ''
  const months=index(end)-index(start)+1
  // The Pages selector has 6/12/36/60 months and full history. Match the
  // 12-month edges in build_explorer.py for full history.
  const width=Math.min(months>60?12:3,Math.floor(months/2))
  const all=items.map(item=>{
    const same=items.some(other=>item!==other&&item.name===other.name)
    const name=same?[item.district,item.areaName,item.name].filter(Boolean).join(' · '):item.name
    return summarize(item,name,start,end,width)
  })
  return `<details class="z-card z-review">
    <summary><b>统计解读</b>　<small>${city==='sh'?'上海':'北京'} · ${months} 个完整月</small></summary>
    <p class="z-hint">${esc(start)} 至 ${esc(end)} · 按区间内可见成交计算中位数。各项有效样本不足 3 笔时留空。</p>
    ${all.map(s=>overview(s,months,width)).join('')}
    ${all.length>1?comparison(all):''}
    <small>议价率为挂牌价减成交价后除以挂牌价，负值表示溢价。${width?`单价变化比较期末与期初各 ${width} 个月的中位数，户型及面积构成也会影响结果。`:''}</small>
  </details>`
}
