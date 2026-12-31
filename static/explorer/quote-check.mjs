// beijing-home-check / pricing.md, for already authorized sales only.
// A user's quotation never enters the network request or shared report cache.
const finite=x=>Number.isFinite(x)&&x>0
const median=values=>percentile(values,.5)
function percentile(values,q){
  if(!values.length)return null
  const a=values.slice().sort((a,b)=>a-b),pos=(a.length-1)*q,i=Math.floor(pos)
  return a[i]+(a[Math.ceil(pos)]-a[i])*(pos-i)
}
export function bedrooms(layout){
  const x=String(layout??'').trim().match(/^(\d+|[一二三四五六七八九十])\s*(?:室|居|房)/)
  return x?Math.min(4,Number(x[1])||'一二三四五六七八九十'.indexOf(x[1])+1):0
}
export function level(floor){
  return String(floor??'').trim().match(/^[底低中高顶]/)?.[0]||''
}
function validSale(r){
  return finite(r.area)&&finite(r.unit_price)&&finite(r.sale_price)&&bedrooms(r.layout)>0&&
    !/车位|车库|商铺|写字楼|办公室|办公楼|商办|底商|储藏室/.test(r.layout)&&
    !/^地下/.test(String(r.floor??'').trim())&&Math.abs(r.unit_price*r.area/10000/r.sale_price-1)<=.02
}
export function defaultInput(rows,typical,room,size){
  const band=size?size.split(',').map(Number):null
  const selected=rows.filter(r=>validSale(r)&&(!room||r.layout===room)&&
     (!band||(r.area>=band[0]&&r.area<band[1])))
  let count=bedrooms(room)||(!band?typical?.rooms:0)
  if(!count){
    const freq=[0,0,0,0,0]
    selected.forEach(r=>freq[bedrooms(r.layout)]++)
    count=freq.indexOf(Math.max(...freq))
  }
  const mid=room||size||!typical?median(selected.filter(r=>bedrooms(r.layout)===count).map(r=>r.area)):typical.area
  return {area:mid?Number(mid.toFixed(2)):'',rooms:count||'',level:'',tol:15}
}

export function evaluate(rows,input){
  const {area,rooms,level:floor='',tol=15,ask=null,bid=null,extra=null}=input
  if(!finite(area)||area>2000||![1,2,3,4].includes(rooms)||!['','低','底','中','高','顶'].includes(floor)
     ||![5,10,15].includes(tol)||[ask,bid].some(v=>v!=null&&(!finite(v)||v>1000000))
     ||(extra!=null&&(!Number.isFinite(extra)||extra<0||extra>1000000)))return null
  const lo=Number((area*(1-tol/100)).toFixed(2)), hi=Number((area*(1+tol/100)).toFixed(2))
  const eligible=rows.filter(validSale)
  const sizes=eligible.filter(r=>r.area>=lo&&r.area<=hi)
  const same=sizes.filter(r=>bedrooms(r.layout)===rooms)
  const strict=same.filter(r=>!floor||level(r.floor)===floor)
    .sort((a,b)=>b.sale_date.localeCompare(a.sale_date)||Math.abs(a.area-area)-Math.abs(b.area-area))
  const n=strict.length,units=strict.map(r=>r.unit_price).sort((a,b)=>a-b)
  const mid=n>=3?median(units):null
  const observed=new Set(strict.map(r=>r.sale_date.slice(0,7))).size
  const enough=n>=5&&observed>=3
  const result={area,rooms,lo,hi,floor,n,observed,excluded:rows.length-eligible.length,
    sizeN:sizes.length,roomN:same.length,unknown:same.filter(r=>!level(r.floor)).length,
    samples:strict.slice(0,5),mid,latest:strict[0]?.sale_date,
    sensitivity:n>=4?[median(units.slice(0,-1)),median(units.slice(1))]:null,
    range:enough?[.25,.75].map(q=>percentile(units,q)*area/10000):null,
    offers:[],saving:ask&&bid?ask-bid:null,extra}
  for(const [title,total] of [['挂牌',ask],['意向',bid]]){
    if(!total)continue
    const unit=total*10000/area
    result.offers.push({title,total,unit,subtotal:extra!=null?total+extra:null,
      diff:enough?total-mid*area/10000:null,pct:enough?(unit/mid-1)*100:null,
      lower:enough?units.filter(x=>x<unit).length:null})
  }
  if(ask&&enough){
    const pairs=strict.filter(t=>finite(t.listing_price))
    const gaps=pairs.map(t=>(1-t.sale_price/t.listing_price)*100)
    if(gaps.length>=5&&new Set(pairs.map(t=>t.sale_date.slice(0,7))).size>=3){
      const want=bid?100*(1-bid/ask):100*(1-mid*area/10000/ask)
      result.negotiation={n:gaps.length,median:median(gaps),want,fromBid:!!bid,
        reached:gaps.filter(g=>g+1e-8>=want).length}
    }
  }
  return result
}
