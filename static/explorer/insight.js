import {mountCheck} from './home-check'
import {esc,fmt,periods} from './trend'

const stars=`<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M10 3C9 10 8 11 1 12c7 1 8 2 9 9 1-7 2-8 9-9-7-1-8-2-9-9ZM19 0c-.6 3.7-1.3 4.4-5 5 3.7.6 4.4 1.3 5 5 .6-3.7 1.3-4.4 5-5-3.7-.6-4.4-1.3-5-5Zm0 15c-.4 2.9-1 3.5-4 4 3 .5 3.6 1.1 4 4 .4-2.9 1-3.5 4-4-3-.5-3.6-1.1-4-4Z"/></svg>`
export const insightButton=(compare=false,history=false)=>`<button class="z-ai-open" aria-haspopup="dialog" data-action="insight">${stars}AI ${history?'历史':''}${compare?'对比':'分析'}</button>`

const value=(n,suffix='',places=0)=>Number.isFinite(n)?fmt(n,places)+suffix:'—'
const change=n=>n==null?'—':(n>0?'+':'')+value(n,'%',1)
const metric=(title,s)=>`<span>${title}<b>${s}</b></span>`
const flag=(t,i)=>`<span class="za-tag">${t[i]}</span>`
const colored=(title,text,icon)=>`<div class="za-point"><i aria-hidden="true">${icon}</i><div><h3>${title}</h3><p>${esc(text)}</p></div></div>`

function evidence(facts,names,focus){
  const multi=facts.length>1
  return facts.map(({id,m:[n,observed,unit,delta,gap,days,,peer,match,checks]},i)=>{
    const same=checks?.trend?.match
    const coverage=multi&&checks?.trend?
      `<p class="za-peer">${same?'同室数、同面积段的 '+same.groups+' 组涨跌中位数 '+change(same.change)+'，本期纳入 '+same.after+' 笔。'+(same.groups===1?'仅一组可比，代表性有限。':''):'两期没有足够的同室数、同面积段成交，暂不判断同类涨跌。'}</p>`:''
    const other=match&&peer!=null&&focus!=='同类参照'?`<p class="za-peer">同商圈${match[0]===4?'四室及以上':match[0]+' 室'}、相近面积的成交中，本小区单价中位数${Math.abs(peer)<.1?'与周边持平':(peer>0?'高于':'低于')+'参照组 '+value(Math.abs(peer),'%',1)}。本小区 ${match[1]} 笔，另有 ${match[3]} 个小区共 ${match[2]} 笔。</p>`:''
    return `<div class="za-subject">${multi?`<h3>${flag('甲乙丙',i)}${esc(names.get(id))}</h3>`:''}
      <div class="za-values">${metric('成交样本',value(n,' 笔'))}${metric('单价中位数',value(unit,' 元/㎡'))}${metric('首尾变化',change(delta))}</div>
      ${multi?coverage:`<div class="za-values za-more">${metric('有成交月份',value(observed,' 个月'))}${metric('议价率中位数',value(gap,'%',1))}${metric('周期中位数',value(days,' 天',1))}</div>${other}`}
    </div>`
  }).join('')
}

function fallback(status,period){
  const messages={
    sparse:['样本不足，暂不生成判断','每个对象至少需要 6 笔成交，覆盖 3 个完整月。'+(period===4?'建议先补充同类房源记录。':'可切换到更长的时间段再试。')],
    limit:['今日新报告额度已用完','已生成的报告仍可查看。下面保留统计结果，未消耗会员查看次数。'],
    unavailable:['正在展示统计解读','本次没有获得可核实的模型回复。可以先查看下方数据，稍后再试。']
  }
  const [title,text]=messages[status]||messages.unavailable
  return `<div class="za-fallback"><h3>${title}</h3><p>${text}</p></div>`
}

function report(r,o,body){
  const ready=r.status==='ready'&&r.advice
  const date=ready?new Date(r.created).toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'}):''
  const meta=`<div class="za-meta"><span>${ready?`AI 复核 · ${esc(r.model)}<br>${date}${r.cached?' · 已保存的报告':''}`:'统计解读 · 未使用模型结论'}</span>
    ${r.admin&&r.status!=='sparse'&&r.status!=='limit'?'<button data-ai="refresh">重新生成</button>':''}</div>`
  if(o.names.size===1&&r.facts[0].m?.[9]?.trend&&Array.isArray(o.rows)){
    body.closest('dialog').classList.add('hc-dialog')
    mountCheck(body,r,{...o,name:[...o.names.values()][0]},{meta,point:colored})
    return
  }
  const view=ready?`<div class="za-advice">
     ${colored('重点核查 · '+esc(r.advice.focus),r.advice.finding,'↗')}
     ${colored('可能的误判',r.advice.risk,'!')}
     ${colored('下一步核实',r.advice.next,'✓')}
   </div>`:fallback(r.status,o.period)
  const proof=`<div class="za-evidence">${evidence(r.facts,o.names,ready?r.advice.focus:null)}</div>`
  body.innerHTML=`${r.refresh_failed?'<p class="za-fallback">本次更新未完成，保留上次报告。</p>':''}
    ${ready?proof+view:view+proof}
    <details class="za-method"><summary>统计口径与样本范围</summary>
      <p>按${o.district?'各区':'各小区'}全部户型、面积的成交计算，未满月的数据不参与。单价取逐套中位数，首尾变化比较期初与期末各 ${o.period===4?12:3} 个月，任一端不足 3 笔不计算。议价率为挂牌价减成交价后除以挂牌价，负数表示溢价。缺失或有效样本不足时显示「—」。</p>
      ${o.names.size>1&&r.facts.some(x=>x.m[9]?.trend)?'<p>同类涨跌按各小区分别匹配。近半年或一年对比上一年同期，长区间对比区间内首尾月份对齐的年度。每个室数与 10 ㎡ 面积档两期各至少 2 笔，再对各组涨跌取中位数。小区之间的房屋条件仍可能不同。</p>':''}
      ${o.names.size===1&&r.facts.some(x=>x.m[8])?'<p>参照组取同一商圈、主力居室相同、面积在本小区中位数上下 15% 内的成交。本小区至少 5 笔，参照组至少 3 个其他小区、10 笔。</p>':''}
    </details>
    ${meta}`
}

function preview(o){
  return `<div class="za-preview">
    <div class="za-badge">会员报告预览</div>
    <h3>${o.names.size>1?'把几个选择放在同一时间段里看':'哪些成交能作为价格参照？'}</h3>
    <p>${esc(o.preview)}</p>
    ${o.names.size>1?colored('成交与议价','比较各组的价格、成交周期和样本范围。','↗'):colored('同类房价怎么变','按室数和每 10 ㎡ 分组，再分楼层，看看同类成交和全小区涨跌是否一致。','↗')}
    ${o.names.size>1?colored('可比性','核查整组价差是否可能来自房型构成。','!'):colored('换个小区能省多少','在同一商圈对齐室数和面积，比较总价、单价和实际买到的面积。','!')}
    ${o.names.size>1?colored('下一步核实','根据差异列出需要补充的材料。','✓'):colored('核对具体房源','输入面积、楼层与报价，查相似成交和议价差额，生成可以直接发给经纪人的问题。','✓')}
    <div class="za-buttons"><button data-ai="login">${o.signed?'兑换会员码':'登录 / 兑换会员码'}</button><button data-ai="buy">购买会员</button></div>
    <p class="za-fine">AI 分析包含在会员权益内，不额外扣次。仅分析当前可查看的数据。</p></div>`
}

const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
export function analysisPanel({load,login,buy}){
  let run,dialog
  function close(){
    run?.abort()
    run=null
    if(dialog?.open)dialog.close()
    dialog?.remove()
    dialog=null
  }
  function open(o){
    close()
    const multi=o.names.size>1, name=multi?(o.district?'行政区对比':'小区对比'):[...o.names.values()][0]
    const el=dialog=document.createElement('dialog')
    el.className='za-dialog'
    el.id='zAiDialog'
    el.setAttribute('aria-labelledby','zaHeading')
    el.innerHTML=`<div class="za-shell"><div class="za-top"><div class="za-label">${stars}AI ${multi?'对比分析':'小区分析'}</div>
      <button type="button" data-ai="close" aria-label="关闭分析" autofocus>×</button>
      <h2 id="zaHeading">${esc(name)}</h2>
      <p>${o.scope==='bj-current'?'北京最新成交':o.scope==='bj-history'?'北京免费历史':'上海历史样本'} · ${periods[o.period]} · ${esc(o.start)} 至 ${esc(o.end)}</p>
      <small>${multi?'全部户型与面积':'小区概况含全部户型'} · 仅统计完整月 · 不额外扣次</small></div>
      <div class="za-body" aria-live="polite"></div></div>`
    document.getElementById('zhFoot').before(el)
    const body=el.querySelector('.za-body')
    async function generate(refresh=false){
      run?.abort()
      const controller=run=new AbortController()
      const current=()=>dialog===el&&!controller.signal.aborted
      const request={scope:o.scope,period:o.period,ids:[...o.names.keys()],refresh,receipt:o.receipt||null}
      body.innerHTML=`<div class="za-pending" role="status"><div class="za-spin">${stars}</div>
         <h3>${refresh?'正在更新报告':'正在分析成交样本'}</h3><p>正在核对成交时段、同类房型与价差</p><i></i><i></i><i></i></div>`
      el.scrollTop=0;body.scrollTop=0;body.onclick=null
      try{
        for(let i=0;i<15;i++){
          if(!current())return
          const r=await load(request,controller.signal)
          if(!current())return
          if(r.status==='pending'){
            request.refresh=false
            await wait(1800)
            continue
          }
          if(r.scope!==o.scope||r.period!==o.period||r.facts?.length!==o.names.size||
            !r.facts.every(x=>o.names.has(x.id)))throw Error('report_unavailable')
          report(r,o,body)
          return
        }
        throw Error('busy')
      }catch(e){
        if(!current())return
        const auth=['verified_email_required','membership_required'].includes(e.message)
        const text=auth?'请登录有效会员账号后再试。':e.message==='community_locked'?'请先在小区详情查看最新成交，再分析已解锁的数据。':
          e.message==='rate_limited'?'查询较频繁，请稍后再试。':'报告暂时无法读取。可先返回页面查看统计解读。'
        body.innerHTML=`<div class="za-fallback"><h3>本次未生成报告</h3><p>${text}</p></div>
          <div class="za-buttons"><button data-ai="close">返回</button><button data-ai="${auth?'login':'retry'}">${auth?'登录 / 兑换会员码':'重试'}</button></div>`
      }
    }
    el.onclick=event=>{
      if(dialog!==el)return
      const action=event.target.closest('[data-ai]')?.dataset.ai
      if(event.target===el||action==='close')return close()
      if(action==='buy'||action==='login'){close();return action==='buy'?buy():login()}
      if(action==='refresh'||action==='retry')void generate(action==='refresh')
    }
    el.oncancel=e=>{e.preventDefault();close()}
    el.onclose=()=>{if(dialog===el)close()}
    el.showModal()
    if(o.member)void generate()
    else body.innerHTML=preview(o)
  }
  return {open,close}
}
