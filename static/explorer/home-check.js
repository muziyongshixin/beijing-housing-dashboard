// Community screen and private quote comparison, following beijing-home-check.
// Keep personalized inputs separate from the shared, server-authorized report.
import {esc,fmt,monthShift} from './trend'
import {defaultInput,evaluate} from './quote-check.mjs'

const num=(x,d=1)=>Number.isFinite(x)?fmt(x,d):'—'
const yuan=x=>num(x,0)
const ratio=(v,w)=>(v/w-1)*100
const change=v=>Number.isFinite(v)?(v>=.05?'+':'')+(Math.abs(v)<.05?'0':num(v))+'%':'—'
const rooms=n=>n===4?'四室及以上':n+' 室'
const money=x=>num(x)+' 万'
const personalMoney=x=>num(x,2)+' 万'
const signedMoney=x=>Math.abs(x)<.05?'基本持平':(x>0?'高 ':'低 ')+money(Math.abs(x))
const when=(a,b)=>esc(a.replace('-','.'))+' – '+esc(b.replace('-','.'))
const cell=(label,value,small='')=>`<div><small>${label}</small><strong>${value}</strong>${small?`<small>${small}</small>`:''}</div>`
const note=text=>`<p class="hc-note">${text}</p>`
const title=(s,k='')=>`<div class="hc-title"><h3>${s}</h3>${k?`<small>${k}</small>`:''}</div>`
const card=(content,style='')=>`<section class="hc-card ${style}">${content}</section>`
const table=(labels,rows,cls='')=>`<table class="hc-table ${cls}"><thead><tr>${labels.map(h=>`<th>${h}</th>`).join('')}</tr></thead>
   <tbody>${rows.map(values=>`<tr>${values.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`
const quoteJump=`<button type="button" class="hc-go" data-hc="quote">拿一套报价来比 <span>→</span></button>`
const lastDay=s=>new Date(s+'T00:00:00+08:00').getTime()
const dated=s=>s&&Date.now()-lastDay(s)>120*86400000
const proportion=(a,b)=>b?num(100*a/b,0)+'%':'—'
const verdict=(n,match,raw,floor)=>{
  if(!match)return n?'找不到足够的同类成交':'这段时间没有完整月成交'
  if(match.groups<2||match.after<n*.25)return '可比房型太少，先看具体成交'
  if(raw*match.change<0&&Math.abs(raw)>=1&&Math.abs(match.change)>=1)return '换成同类房源，涨跌方向反转'
  if(floor&&floor.groups>=2&&floor.change*match.change<0&&Math.abs(floor.change)>=1&&Math.abs(match.change)>=1)return '楼层不同，涨跌结论也不同'
  if(Math.abs(match.change)<1)return '同类成交单价变化不到 1%'
  if(match.down===match.groups)return match.groups+' 组可比房型的单价全部回落'
  if(match.change<0&&match.down/match.groups>=.65)return '多数可比房型单价回落'
  return match.change>0?'同类房型的涨跌中位数为正':'同类房型的涨跌中位数为负'
}

function movement(m,period){
  const {dates:[from,to,start,end],a,b,raw,match:h,floor:f}=m[9].trend
  const label=period<2?'同比':'跨年对比'
  const titleText=verdict(b[0],h,raw,f)
  const base=Number.isFinite(raw)
  const explain=!h?(base?'两期都能计算整体中位数，但同室数、同面积段的成交不够，无法分辨房型变化的影响。':'两期中至少一期不足 3 笔，暂不计算整体涨跌。'):
    h.groups<2||h.after<b[0]*.25?`本期 ${b[0]} 笔里只有 ${h.after} 笔能和基期配成 ${h.groups} 组。这个结果只适用于这些组。`:
    `本期 ${b[0]} 笔中，${h.after} 笔能按室数和每 10 ㎡ 与基期配对。`+
      (h.down===h.groups?'':`${h.groups} 组里有 ${h.down} 组回落。`)+
      (f&&f.groups>=2&&f.change*h.change>0?'再细分楼层后，整体方向仍一致。':
       (Math.abs(raw-h.change)>=3?'调整房型构成前后相差 '+num(Math.abs(raw-h.change))+' 个百分点。':'未控制楼号、朝向和装修。'))
  let detail=table(['成交窗口','笔数','单价中位数'],[[when(from,to),a[0],yuan(a[1])],[when(start,end),b[0],yuan(b[1])]])
  if(h)detail+=`<h4>可比组举例 · 元/㎡</h4>`+table(['户型 / ㎡','基期','本期','变化'],h.examples.map(([r,area,n,k,x,y])=>[
    rooms(r)+`<small>${area}–${area+10}</small>`,yuan(x)+`<small>${n} 笔</small>`,yuan(y)+`<small>${k} 笔</small>`,change(ratio(y,x))]))+
    note(`基期 ${h.before} 笔、本期 ${h.after} 笔进入可比组。每期每组至少 2 笔，先算各组单价中位数的涨跌，再取各组涨跌的中位数。面积分档含下限、不含上限。${f?'再分楼层有 '+f.groups+' 组，分别纳入 '+f.before+' 和 '+f.after+' 笔。':''}`)
  return card(`<span class="hc-kicker">${label} · 同类成交</span><h3 class="hc-headline">${titleText}</h3>
    <p class="hc-period">${when(from,to)} → ${when(start,end)}</p>
    <div class="hc-numbers">${cell('全小区',change(raw),a[0]+' → '+b[0]+' 笔')}${cell('同室数与面积段',change(h?.change),h?h.groups+' 组':'未配对')}${cell('再分楼层',change(f?.change),f?f.groups+' 组':'未配对')}</div>
    <p>${explain}</p>
    ${m[3]!=null&&base&&Math.abs(raw-m[3])>=5?note('所选时段首尾各 '+(period===4?12:3)+' 个月相比为 '+change(m[3])+'，与上方同期比较的时间窗口不同。'):''}
    <details class="hc-details"><summary>查看两期样本与分组</summary>${detail}</details>`,'hc-move')
}

function typical(m,options,o){
  const x=m[9].typical
  if(!x)return card(title('哪类房子可以参考？')+
    `<p>区间内收录 ${m[0]} 笔，没有找到至少 3 笔同室数、相近面积的成交。可以指定目标面积和楼层逐条查。</p>`+quoteJump)
  const peers=options?.map(p=>({...p,name:o.label(p.id)})).filter(p=>p.name)||[]
  const band=`${rooms(x.rooms)} · ${num(x.lo,2)}–${num(x.hi,2)} ㎡`
  const status=x.n<5?'只有 '+x.n+' 笔，不报价格区间':x.months<3?'成交不足 3 个月，不报价格区间':'中间一半成交总价'
  const range=x.n>=5&&x.months>=3?`<strong class="hc-range">${num(x.total[0])}–${num(x.total[2])} <small>万元</small></strong>`:''
  const stamp=`样本分布在 ${x.months} 个月。最近一笔 ${esc(x.last)}。`
  return card(`${title('成交较多的房型',x.n+' 笔')}<h4 class="hc-cohort">${band}</h4>
    <p class="hc-range-label">${status}</p>${range}
    <div class="hc-facts">${cell('总价中位数',money(x.total[1]))}${cell('单价中位数',yuan(x.unit[1])+' 元/㎡')}</div>
    ${note(stamp+(dated(x.last)?'距今已超过 120 天，需补查新成交。':''))}${quoteJump}`,'hc-typical')+
    card(title('同商圈还有哪些选择？','同室数 · 同面积范围')+
      (peers.length?peerTable(x,peers,o.name):`<p>${options==null?'当前仅解锁本小区，未读取其他小区的最新成交。':'这组条件下，未找到至少 3 笔成交的其他小区。可换较长时段再看。'}</p>`),'hc-peers')
}

function peerTable(x,peers,name){
  const ref=peers.find(p=>(x.unit[1]-p.unit)*(x.total[1]-p.total)<0&&
    Math.abs(ratio(x.unit[1],p.unit))>=1&&Math.abs(ratio(x.total[1],p.total))>=1)||peers[0]
  const pct=ratio(x.unit[1],ref.unit),diff=x.total[1]-ref.total
  const dir=Math.abs(pct)<.05?'接近':(pct>0?'高 ':'低 ')+num(Math.abs(pct))+'%'
  const row=p=>[`<b>${esc(p.name)}</b><small>${p.n} 笔</small>`,num(p.area),yuan(p.unit),num(p.total)]
  const list=[row({name,n:x.n,area:x.area,unit:x.unit[1],total:x.total[1]}),...peers.map(row)]
  const adjustment=`都按 ${num(x.area,2)} ㎡ 折算，本小区总价${signedMoney((x.unit[1]-ref.unit)*x.area/10000)}。`
  return `<p class="hc-direct">和 <b>${esc(ref.name)}</b> 相比，所选小区单价中位数${dir}，总价中位数${pct*diff<0?'反而':''}${signedMoney(diff)}。</p>
    ${table(['小区','面积 ㎡','单价 元/㎡','总价 万'],list,'hc-local')}
    ${note(`表中均为各列中位数。两组面积中位数相差 ${num(Math.abs(x.area-ref.area),2)} ㎡。${adjustment}各小区楼层、房龄、装修可能不同。`)}`
}

function contracts(m){
  const terms=m[9].terms
  if(!terms)return ''
  const {listed,discount,days,slow,cheaper,duration}=terms
  const gap=listed>=3?`${cheaper} / ${listed} 笔低于挂牌价成交。逐笔拿挂牌价减成交价，差额中位数为 ${money(discount[1])}。`+
    (listed>=5?`中间一半在 ${num(discount[0])} 至 ${money(discount[2])} 之间。`:''):'有挂牌价的记录不足 3 笔，无法判断挂牌与成交的差距。'
  const daysText=days>=3?`${days} 笔记录了成交周期，其中 ${slow} 笔超过 90 天，占 ${proportion(slow,days)}。`+
    (duration[2]!=null?'约 75% 在 '+num(duration[2])+' 天内成交。':''):'记录成交周期的样本不足 3 笔。'
  return card(`${title('挂牌到签约','全小区 · '+m[0]+' 笔')}
    <div class="hc-facts">${cell('议价率中位数',m[4]!=null?num(m[4])+'%':'—')}${cell('成交周期中位数',m[5]!=null?num(m[5])+' 天':'—')}</div>
    <p>${gap}</p><p>${daysText}</p>${note('挂牌记录可能已经调过价。周期只包含已成交房源，做置换计划还要核对未售挂牌。')}`,'hc-terms')
}

function quoteForm(o,x,seed){
  const field=(label,id,value='',placeholder='选填')=>`<label>${label}
    <input type="text" autocomplete="off" inputmode="decimal" data-field="${id}" value="${esc(value)}" placeholder="${placeholder}" maxlength="11"></label>`
  const select=(label,id,choices,value)=>`<label>${label}<select data-field="${id}">${choices.map(([v,s])=>`<option value="${v}" ${v===value?'selected':''}>${s}</option>`).join('')}</select></label>`
  const floor=[['','不限'],['底','底层'],['低','低楼层'],['中','中楼层'],['高','高楼层'],['顶','明确顶层']]
  return `<div class="hc-private">
    <form class="hc-card hc-form" autocomplete="off">
    ${title('核对一套房的报价','仅在本机计算')}
    ${note(o.room||o.size?'按详情页筛选预填面积和室数，可改为目标房源的实际条件。':x?'按常见房型预填，可改成目标房源的证载面积和室数。':'填写目标房源的证载面积和室数，再看有哪些相近成交。')}
    <div class="hc-fields">
     <div class="hc-span">${select('报价参照时段 · 截至 '+esc(o.end), 'window',[[6,'最近 6 个完整月'],[12,'最近 12 个完整月'],[24,'最近 24 个完整月']],o.period===0?6:12)}</div>
     ${field('面积 ㎡','area',seed.area,'必填')}
     ${select('户型','rooms',[['','选择室数'],...[1,2,3,4].map(n=>[n,rooms(n)])],seed.rooms)}
     ${select('楼层档','level',floor,seed.level)}
     ${select('面积范围','tol',[5,10,15].map(t=>[t,'± '+t+'%']),seed.tol)}
     ${field('挂牌价 万','ask') + field('意向价 万','bid')}
    </div>
    <details class="hc-cost"><summary>计入装修、税费等已知支出</summary>${field('额外费用合计 万','extra','','填写已核实金额')}</details>
    <button class="hc-go" type="submit">核对报价与成交</button>
    ${note('本页输入仅用于本次试算。关闭分析后清空，意向价按你的假设计算。')}
    </form>
    <div class="hc-result" aria-live="polite" tabindex="-1"></div></div>`
}
function formInput(form){
  const query={}
  form.querySelectorAll('[data-field]').forEach(el=>{
    const k=el.dataset.field,v=el.value.trim()
    query[k]=k==='level'?v:v===''?null:/^\d+(?:\.\d{1,2})?$/.test(v)?Number(v):NaN
  })
  return query
}
function sampleTable(samples){
  return table(['日期 / 户型','楼层 / ㎡','单价 元/㎡','总价 万'],samples.map(r=>[
    `${esc(r.sale_date.slice(2).replaceAll('-','.'))}<small>${esc(r.layout||'未知')}</small>`,
    `${esc((r.floor||'未标注').split(/[（( ]/)[0])}<small>${num(r.area,2)}</small>`,
    yuan(r.unit_price),num(r.sale_price,2)]),'hc-sales')
}
function answer(q,o){
  if(!q)return card(`<h3>补充房源信息</h3><p>请选择室数，面积在 0 到 2,000 ㎡ 之间。金额用万元填写正数，均支持两位小数。</p>`)
  const scope=rooms(q.rooms)+' · '+num(q.lo,2)+'–'+num(q.hi,2)+' ㎡'+(q.floor?' · '+q.floor+'层档':'')
  let outcome=''
  if(!q.range){
    outcome=`<div class="hc-warn"><b>${q.n===0?'没有直接可比成交':q.n<5?'同类样本少于 5 笔':'成交集中在不到 3 个月'}</b>
      <p>${q.floor==='顶'?'只认明确标注的顶层，高楼层未计入。':''}${q.floor&&q.roomN>q.n?'放宽楼层可看到 '+q.roomN+' 笔同类成交，不能直接用来给这套定价。':'可扩大时间范围或向经纪人补查同楼栋记录。'}</p></div>`
  }else{
    outcome=`<p class="hc-range-label">按 ${num(q.area,2)} ㎡ 折算 · 中间一半单价对应的总价</p>
      <strong class="hc-range">${num(q.range[0])}–${num(q.range[1])} <small>万元</small></strong>
      ${note('以同类单价中位数 '+yuan(q.mid)+' 元/㎡ 折算为 '+money(q.mid*q.area/10000)+'。仅对应所选历史样本。')}`
  }
  const offers=q.offers.map(p=>{
    const desc=p.pct==null?'条件不足，暂不判断高低':Math.abs(p.pct)<.05?'接近可比单价中位数':
      `比同类中位单价折算${signedMoney(p.diff)}（${change(p.pct)}）`
    return `<div class="hc-offer"><div><strong>${p.title} ${personalMoney(p.total)}</strong><small>${yuan(p.unit)} 元/㎡</small></div>
      <p>${desc}${p.lower==null?'':'。'+q.n+' 笔中有 '+p.lower+' 笔单价更低'}。</p>
      ${p.subtotal==null?'':note('计入已知支出后小计 '+personalMoney(p.subtotal)+'，未填费用另计。')}</div>`
  }).join('')
  const timing=dated(q.latest)?`<p class="hc-warn">最新可比成交在 ${esc(q.latest)}，距今超过 120 天。请先补查近期签约样本。</p>`:''
  const amount=q.saving==null?'':note(q.saving>0?'从挂牌谈至意向价，需要少付 '+personalMoney(q.saving)+'，该金额尚未经卖方确认。':q.saving===0?'意向价与挂牌一致。':'意向价超过挂牌 '+personalMoney(-q.saving)+'，请核对输入。')
  const g=q.negotiation
  const negotiation=g&&g.want>0?`<div class="hc-bargain"><h4>${g.fromBid?'意向价需要让多少？':'降到同类中位单价要让多少？'}</h4>
    <p>从挂牌价下调 <b>${num(g.want,2)}%</b> 才能达到。可比成交中有 ${g.n} 笔记录了挂牌价，议价率中位数 ${num(g.median,2)}%，有 ${g.reached} 笔让价达到这一幅度。</p>
    ${note('这是同类样本的历史分布，不能当作卖方接受报价的概率。')}</div>`:''
  const sense=q.sensitivity?note(`分别去掉单价最高、最低的各一笔后重算，中位单价依次是 ${yuan(q.sensitivity[0])} 和 ${yuan(q.sensitivity[1])} 元/㎡。主结果保留两笔。`):''
  return card(`${title('同小区可比成交',q.n+' 笔')}<h4 class="hc-cohort">${scope}</h4>
    ${note(`${esc(o.start)} 至 ${esc(o.end)} · 面积范围内 ${q.sizeN} 笔，含同室数 ${q.roomN} 笔${q.floor?'，同楼层档 '+q.n+' 笔':''}。`)}
    ${timing}${outcome}${offers}${amount}${negotiation}
    ${q.samples.length?`<h4>最近 ${q.samples.length} 笔可比成交</h4>${sampleTable(q.samples)}${sense}`:''}
    ${note('楼层只按原记录归档。楼栋、电梯、朝向和装修未匹配。历史区间不能证明今天的成交底价。')}`,'hc-answer')
}

function checklist(m,o,q){
  const x=m[9].typical,p=o.profile?.(),where=esc(o.name)
  const scope=q?rooms(q.rooms)+'、'+num(q.lo,2)+'–'+num(q.hi,2)+' ㎡'+(q.floor?'、'+q.floor+'层档':''):x?rooms(x.rooms)+'、'+num(x.lo,2)+'–'+num(x.hi,2)+' ㎡':'面积相近、同户型'
  const floor=q?.floor
  const action=floor==='顶'?['明确顶层','请物业提供本栋屋面防水的维修、验收与保修记录，雨后复看外墙和顶棚。如果是复式，先核对上层是否计入证载面积。']:
    floor==='低'||floor==='底'?['低楼层','在早晚高峰实测沿街噪声和采光。向物业核对本单元排水维修单，查看墙根和柜后是否返潮。']:
    floor==='高'?['高楼层','到本单元确认电梯实际停靠层、末段楼梯与供水情况。核对总层数，确认是否真的顶层。']:
    ['入户条件','从门口走到目标入户层，记录电梯实际停靠、需步行的楼梯和临街噪声。楼栋和单元条件要分别核实。']
  const profile=p?.year&&p.marketAligned!==false&&/^\d{4}$/.test(String(p.year))?`档案竣工年份为 ${p.year} 年，先确认是否为同一期、同一栋。`:''
  const origin=`${esc(q?.start||o.start)} 至 ${esc(o.end)}，${where}${q?'符合试算条件的有 '+q.n+' 笔':'全小区有 '+m[0]+' 笔'}。`
  const budget=q?.offers.length?'我想对照挂牌和实际签约的差别，能否同时标注首次挂牌、调价日期和最终签约价？':'请标出每笔签约月份、楼层、朝向和电梯是否直达。'
  const rows=[
    ['先核签约材料','请卖方出示登记用途、证载面积和附图，核实共有、抵押、租约与交房时间。面积或交付条件不一致，先暂停按当前报价比较。'],
    action,
    ['向物业核对',profile+'索取本栋管线、防水与电梯的维修或验收记录。若工程只覆盖其他楼栋，单独估算本户仍要承担的费用。'],
    ['长期自住','工作日早晚各走一遍通勤路线，在目标房间开窗和关窗各听一次。若对装修投入敏感，按当前实际条件重算总支出。'],
    ['短期置换',m[9].terms?.days>=3?`有周期的 ${m[9].terms.days} 笔已售记录中，${m[9].terms.slow} 笔超过 90 天。再看同户型在售多久、是否撤牌重挂，核对卖旧和买新的时间差。`:'现有记录不足以判断周转速度，补查同户型在售、撤牌重挂和实际签约时间。']
  ]
  return card(title('发给经纪人的问题')+`<p>${origin}</p><div class="hc-message">我在看${where}，请帮我找${scope}的近期签约记录，优先同一栋。${budget}${floor==='顶'?'请单列明确顶层的成交，不要混入仅标注高楼层的房源。':''}</div>
    <button type="button" class="hc-copy" data-hc="copy">复制问题</button>`)+
    card(title('复看顺序','以下事项待核实')+rows.map(([a,b],i)=>`<div class="hc-step"><i>${i+1}</i><div><h4>${a}</h4><p>${b}</p></div></div>`).join(''))
}

const pages={overview:'成交分析',quote:'核对报价',visit:'复看清单'}

export function mountCheck(body,r,o,views){
  const m=r.facts[0].m, d=m[9]
  const records=o.rows.filter(t=>t.sale_date?.slice(0,7)>=o.start&&t.sale_date.slice(0,7)<=o.end)
  const complete=records.length===m[0]
  const recent=len=>o.rows.filter(t=>t.sale_date?.slice(0,7)>=monthShift(o.end,1-len)&&t.sale_date.slice(0,7)<=o.end)
  const seed=defaultInput(recent(o.period===0?6:12),o.period>1?null:d.typical,o.room,o.size)
  const status=r.status==='sparse'?'样本不足，本期只展示成交与核查清单。':r.status==='limit'?'今日新报告额度已用完，以下为统计分析。':'模型未返回可验证的结果，以下为统计分析。'
  const a=r.status==='ready'&&r.advice
  const lead=a?`<div class="za-advice hc-ai">${views.point('AI 复核 · '+esc(a.focus),a.finding+(a.reading||''),'✦')}
    ${views.point(a.probe?'反证 · '+esc(a.probe):'还要核对什么',a.risk,'!')}
    ${views.point('可以这样问经纪人',a.next,'?')}</div>`:`<p class="hc-warn za-fallback">${status}</p>`
  const tabs=Object.entries(pages).map(([key,name])=>`<button data-hc="${key}" aria-pressed="${key==='overview'}">${name}</button>`).join('')
  const endMonth=o.end
  const boundary=dated(d.last)?`<p class="hc-warn">本期最近成交在 ${esc(d.last)}，距今已超过 120 天。请先补查近期签约记录。</p>`:''
  const within=`<p>本期 ${m[0]} 笔，覆盖 ${m[1]} 个月，单价中位数 ${yuan(m[2])} 元/㎡。${m[3]!=null?'本期首尾各 '+(o.period===4?12:3)+' 个月比较为 '+change(m[3])+'，时间窗口与上方同期比较不同。':''}</p>`
  body.innerHTML=`<div class="hc-tabs" role="group" aria-label="分析视图">${tabs}</div>
    <div class="hc-page" data-hc-page="overview">
    ${r.refresh_failed?'<p class="hc-warn">更新未完成，保留上次报告。</p>':''}${boundary}
    <div class="hc-layout">${movement(m,o.period)}${typical(m,m[10],o)}${contracts(m)}</div>
    ${lead}
    <details class="za-method"><summary>数据来源与计算口径</summary>
      ${within}
      <p>小区全户型，完整月截至 ${esc(endMonth)}。少于 3 笔不计算整体变化。近半年和近一年对照去年同期，长区间比较区间内月份对齐的最早和最近两个年度。不同分组的涨跌均按组等权。</p>
      <p>常见房型按各室数的面积中位数上下 15% 筛选，取样本最多的一组。四室及以上合并。中间一半对应第 25 至 75 百分位。备选小区限同区同商圈，按同条件成交量排列，至少 3 笔，最多列 3 个。</p>
      <p>同类匹配排除无室数、地下室、非住宅标记和单价与总价反算相差超过 2% 的记录，本期排除 ${d.excluded} 笔。议价率按挂牌价减成交价后除以挂牌价计算，负数表示溢价。</p>
      <p>遵循小区购前核查流程。价格与样本均由程序计算，AI 根据匿名统计分档选择需要复核的差异和核查方式。分析历史成交，不预测未来售价。</p>
    </details>
    ${views.meta}</div>
    <div class="hc-page" data-hc-page="quote" hidden>${complete?quoteForm(o,d.typical,seed):card('<h3>明细与汇总未对齐</h3><p>请重新进入小区详情后再核对报价。</p>')}</div>
    <div class="hc-page" data-hc-page="visit" hidden></div>`
  const form=body.querySelector('.hc-form')
  const result=body.querySelector('.hc-result')
  const visit=body.querySelector('[data-hc-page=visit]')
  let checked=null
  function calculate(explicit){
    const input=formInput(form)
    const start=monthShift(o.end,1-input.window)
    checked=evaluate(recent(input.window),input)
    if(checked)checked.start=start
    result.innerHTML=answer(checked,{...o,start})
    if(explicit){
      if(window.innerWidth<=780)result.scrollIntoView?.({block:'start'})
      else body.scrollTop=0
    }
  }
  if(form){
    form.onsubmit=e=>{e.preventDefault();calculate(true)}
    form.oninput=()=>calculate(false)
    form.onchange=()=>calculate(false)
    calculate(false)
  }
  body.onclick=async event=>{
    const btn=event.target.closest('[data-hc]')
    if(!btn)return
    const key=btn.dataset.hc
    if(key==='copy'){
      const msg=visit.querySelector('.hc-message')
      try{await navigator.clipboard.writeText(msg.textContent);btn.textContent='已复制'}
      catch{
        const range=document.createRange()
        range.selectNodeContents(msg)
        const sel=window.getSelection()
        sel?.removeAllRanges()
        sel?.addRange(range)
        btn.textContent='已选中，请手动复制'
      }
      return
    }
    if(!Object.hasOwn(pages,key))return
    if(key==='visit')visit.innerHTML=checklist(m,o,checked)
    for(const tab of body.querySelectorAll('.hc-tabs button'))tab.setAttribute('aria-pressed',String(tab.dataset.hc===key))
    for(const page of body.querySelectorAll('.hc-page'))page.hidden=page.dataset.hcPage!==key
    body.scrollTop=0
  }
}
