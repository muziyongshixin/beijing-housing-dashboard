// Adapt the mini-program's canvas and period comparisons to DOM events.
import {paint,indexAt} from '../macro/miniapp/chart'
import {focus,fmt} from '../macro/miniapp/market'
import {quantile,monthShift} from '../detail-math.mjs'
export {fmt,monthShift}
export const periods=['近6个月','近1年','近3年','近5年','全部']
export const labels=['成交单价','挂牌单价','成交总价','挂牌总价','议价率','议价额','成交周期','成交量']
export const units=['元/㎡','元/㎡','万','万','%','万','天','笔']
export const digits=[0,0,2,2,2,2,1,0]
export const esc = v=>String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))
export const pct = n=>n==null?'—':`<span class="${n>0?'z-up':n<0?'z-down':''}">${n>0?'+':''}${fmt(n,2)}%</span>`
export const seg=(names,idx,key='period',extra='')=>`<div class="z-seg ${extra}">${names.map((name,i)=>`<button data-${key}="${i}" aria-pressed="${i===idx}">${esc(name)}</button>`).join('')}</div>`

export function byMonth(rows){
  const buckets={}
  for(const r of rows){
    const ask=r.listing_price, sale=r.sale_price
    const item=[r.unit_price,ask?ask*10000/r.area:null,sale,ask,ask?100*(1-sale/ask):null,ask?ask-sale:null,r.cycle_days>0?r.cycle_days:null]
    ;(buckets[r.sale_date.slice(0,7)]??=[]).push(item)
  }
  return Object.fromEntries(Object.entries(buckets).map(([m,group])=>[m,[...group[0].map((_,i)=>quantile(group.map(row=>row[i]))),group.length]]))
}
const axes=[[0,1],[2,3],[4],[7],[6],[5]]
let observer
export function releasePlot(){observer?.disconnect()}
export function plot(host,items,start,end,{compare=false,partial=false,onMonth,volume=false}={}){
  releasePlot()
  const names=compare?labels:['单价','总价','议价率','成交量','周期','议价额']
  const colors=['#69e6c4','#ffc181','#c5afff']
  const months=[]
  for(let m=start;m<=end;m=monthShift(m,1))months.push(m)
  let metric=volume?(compare?7:3):0,index=months.length-1-(partial?1:0), graph
  const draw=()=>{
    const canvas=host.querySelector('canvas')
    if(canvas?.clientWidth)paint(canvas,canvas.clientWidth,canvas.clientHeight,window.devicePixelRatio,graph,index)
  }
  function select(i){
    index=Math.max(0,Math.min(i,months.length-1))
    const pt=focus(graph,index)
    host.querySelector('[data-at]').textContent=pt.stamp+(pt.incomplete?' · 部分月':'')
    host.querySelector('.z-values').innerHTML=pt.legend.map(x=>`<div><div class="z-value-title"><i style="background:${x.color}"></i>${esc(x.name)}</div>
      <b>${x.value}</b><small>${esc(graph.unit)}</small><p><span>同比 <strong>${x.change.yoy}</strong></span> <span>环比 <strong>${x.change.mom}</strong></span></p></div>`).join('')
    host.querySelector('[data-prev]').disabled=index===0
    host.querySelector('[data-next]').disabled=index===months.length-1
    draw()
  }
  function update(){
    const keys=compare?[metric]:axes[metric],key=keys[0],series=[]
    items.forEach(item=>keys.forEach(k=>{
      const value=m=>item.months[m]?.[k]??null
      series.push({name:compare?item.name:labels[k],color:colors[series.length],data:months.map(value),prior:Array.from({length:12},(_,i)=>value(monthShift(start,i-12)))})
    }))
    graph={labels:months,unit:units[key],bar:key===7,series,digits:digits[key],partial,missingVolume:true}
    host.innerHTML=`<div class="z-plot">
     <div class="z-line"><div class="z-stamp"><button data-prev aria-label="上一个月">‹</button><b data-at></b><button data-next aria-label="下一个月">›</button></div>
        <span>${key===7?'按月统计':'月度中位数'} · ${units[key]}</span></div>
     <div class="z-values" style="--series:${series.length}"></div>
     <canvas tabindex="0" aria-label="${esc(names[metric])}历史趋势，用左右键选择月份"></canvas>
     <div class="z-line z-caption"><span>${partial?'末月样本不完整':'按自然月统计'} · 缺失月份留空</span>${onMonth?'<button data-month>看本月成交 〉</button>':'<span>滑动查看各月</span>'}</div>
     ${seg(names,metric,'metric',compare?'z-eight':'')}</div>`
    host.querySelector('[data-prev]').onclick=()=>select(index-1)
    host.querySelector('[data-next]').onclick=()=>select(index+1)
    if(onMonth)host.querySelector('[data-month]').onclick=()=>onMonth(months[index])
    host.querySelectorAll('[data-metric]').forEach(b=>b.onclick=()=>{metric=Number(b.dataset.metric);update()})
    const canvas=host.querySelector('canvas')
    canvas.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();select(index+(e.key==='ArrowLeft'?-1:1))}}
    canvas.onpointermove=canvas.onpointerdown=e=>select(indexAt(e.clientX-canvas.getBoundingClientRect().left,canvas.clientWidth,months.length))
    select(index)
  }
  update()
  observer=new ResizeObserver(draw)
  observer.observe(host)
}
