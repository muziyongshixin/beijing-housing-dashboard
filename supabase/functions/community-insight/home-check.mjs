// Pricing section of beijing-home-check. Decide what can actually be explained
// before inference. All prices and gaps shown in the UI come from verified rows.
const diff=(a,b)=>(a/b-1)*100
const bucket=(n,...bounds)=>Number.isFinite(n)?1+bounds.filter(edge=>n>=edge).length:0
const slope=n=>bucket(n,-15,-5,-1,1,5,15)
const fmt=n=>Number(n.toFixed(1)).toLocaleString('zh-CN')
const sign=n=>Math.abs(n)<.05?'基本持平':(n>0?'上升 ':'下降 ')+fmt(Math.abs(n))+'%'
const vs=(v,w,unit)=>Math.abs(v-w)<.05?'基本持平':(v>w?'高 ':'低 ')+fmt(Math.abs(v-w))+unit

export function comparator(m){
  const x=m[9]?.typical, peers=m[10]||[]
  if(!x || !peers.length)return null
  const opposite=p=>(x.unit[1]-p.unit)*(x.total[1]-p.total)<0&&
     Math.abs(diff(x.unit[1],p.unit))>=1 && Math.abs(diff(x.total[1],p.total))>=1
  const peer=peers.find(opposite)||peers[0]
  return {x,peer,opposite:opposite(peer),position:peers.indexOf(peer)}
}

export function screening(m){
  const d=m[9]
  if(!d?.trend)return null
  const {raw,match,floor,b}=d.trend
  const alt=comparator(m)
  const coverage=match?match.after/b[0]:0
  const topics=[]
  if(match && match.groups>=2 && coverage>=.25)topics.push('同类走势')
  if(alt && alt.x.n>=5 && alt.peer.n>=3)topics.push(alt.opposite?'总价反差':'替代小区')
  if(!topics.length){
    if(!match||match.groups<2||coverage<.25)topics.push('可比缺口')
    if(m[0]>=12&&m[4]!=null&&d.terms?.listed>=5)topics.push('议价率')
    if(m[0]>=12&&m[5]!=null&&d.terms?.days>=5)topics.push('成交周期')
  }
  // Integer bins only. A single forecast, price, date, id or free-form string
  // cannot enter this transport. Missing values are deliberately encoded as 0.
  const bands=[
    slope(raw),slope(match?.change),slope(floor?.change),
    bucket(match?.groups,2,5,10),bucket(coverage,.25,.5,.8),
    match?bucket(match.down/match.groups,.2,.5,.8):0,
    bucket(d.typical?.n,5,12,30),
    alt?bucket(diff(alt.x.unit[1],alt.peer.unit),-1,1):0,
    alt?bucket(diff(alt.x.total[1],alt.peer.total),-1,1):0,
    alt?bucket(diff(alt.x.area,alt.peer.area),-1,1):0,
    d.terms?.days>=3?bucket(d.terms.slow/d.terms.days,.1,.3,.5):0,
    d.terms?.listed>=3?bucket(d.terms.cheaper/d.terms.listed,.3,.6,.9):0
  ]
  return {topics,bands}
}

export function homeObservation(m,focus){
  const {trend}=m[9]
  const {match,floor}=trend
  if(focus==='同类走势'){
    return `全小区单价中位数${sign(trend.raw)}，${match.groups} 个同室数、同面积段组的涨跌中位数${sign(match.change)}。`+
      (floor?`再按楼层分组，${floor.groups} 组的涨跌中位数${sign(floor.change)}。`:'')
  }
  if(focus==='总价反差'||focus==='替代小区'){
    const {peer,x,position}=comparator(m)
    return `与表中第 ${position+1} 个备选小区相比，本小区同类成交的单价中位数${vs(x.unit[1],peer.unit,' 元/㎡')}，总价中位数${vs(x.total[1],peer.total,' 万元')}。`
  }
  if(focus==='可比缺口'){
    if(!match)return '两期没有足够的同室数、同面积段成交来检验全小区的涨跌。'
    return `只有 ${match.after} 笔本期成交进入 ${match.groups} 个可比组，全小区涨跌不能直接套用到目标房源。`
  }
  return ''
}

const probes={
  同面积预算:['如果本小区成交的房子普遍更大，每平米少花的钱可能抵不过多买的面积。把面积缩到同一档后，若总价排序改变，就不能沿用原来的预算比较。','两边各有哪些同室数、面积相差不到五平方米的签约记录？请标注总价和证载面积。',/面积|总价/],
  楼栋位置:['如果一组里临街楼栋占比更高，看到的价差可能包含噪声折价。只比较朝向相近、都不临街的成交，看看差距是否还在。','能把同户型的成交按临街和小区内部拆开，标出楼号、朝向和签约月份吗？',/临街|楼栋|楼号|朝向/],
  装修差异:['如果较贵的一组刚好有更多翻新房，价差里可能包含装修。先只比较同装修状态的成交，再把准备投入的整修费用加回总预算。','能提供相近面积、同楼层档的原装和翻新成交，分别标出签约价和装修年份吗？',/装修|翻新|整修/],
  电梯停靠:['房源同属高楼层，电梯直达和仍需爬楼的使用体验也可能差很多。若分开后价差明显缩小，应换用停靠条件相同的成交。','相近面积、同室数的高楼层成交里，哪些电梯能直接到入户层，哪些还要爬楼？',/电梯|停靠|爬楼/],
  成交月份:['若两组交易集中在不同月份，比较结果可能混入时间差。只看两边都有成交的月份，若差距缩小，就要降低原比较的权重。','可以把同面积段、同室数的签约记录按月列出，标出两边都有成交的月份吗？',/月份|按月|同月|签约日期/],
  调价记录:['如果记录的是最后一次挂牌价，签约前已发生的降价就没有计入。核对首次挂牌和末次调价后，再区分主动降价与临签议价。','能提供同类成交的首次挂牌、最后调价与签约三个时间点的日期和价格吗？',/调价|挂牌/],
  撤牌重挂:['如果撤牌后重新挂牌，记录天数可能偏短。把前后两段接起来，并补看还在出售的同类房，才适合安排置换时间。','同户型里哪些撤牌后重新挂牌了？能把首次挂牌时间和仍未售出的同类房一起列出来吗？',/重挂|撤牌|在售/]
}

export function buyerCheck(m,focus,probe,question){
  if(!Object.hasOwn(probes,probe))return null
  if(probe==='同面积预算'&&!['总价反差','替代小区'].includes(focus))return null
  if(probe==='调价记录'&&focus!=='议价率'||probe==='撤牌重挂'&&focus!=='成交周期')return null
  const [risk,standard,pattern]=probes[probe]
  const alt=comparator(m)
  let reading=''
  if(alt&&['总价反差','替代小区'].includes(focus)){
    const {x,peer}=alt
    const area=x.area-peer.area
    reading=`两组面积中位数相差 ${fmt(Math.abs(area))} ㎡。都按 ${fmt(x.area)} ㎡折算，本小区对应的总价${vs(x.unit[1]*x.area/10000,peer.unit*x.area/10000,' 万元')}。`
  }
  question=question.replace(/，问[：:]/g,'。').replace(/同类组内?/g,'同户型').replace(/字段/g,'').replace(/[：:]/g,'，')
  question=question.replace(/备选商圈|备选区|备选区域/g,'备选小区')
  const next=pattern.test(question)&&question.length>=17&&question.length<=75&&
    /[？?]$/.test(question)&&!/我建议|需求|趋势|预测|为什么|涨跌|问号|结尾|分档|总价的差异是否影响预算|中位数是否/.test(question)?question:standard
  return {focus,probe,risk,next,...(reading?{reading}:{})}
}
