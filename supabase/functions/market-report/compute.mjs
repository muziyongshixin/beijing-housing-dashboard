import {shiftMonth} from './contract.mjs';

const SEP='\u0001';
const round=value=>Number.isFinite(value)?Math.round(value*1e6)/1e6:null;
const change=(current,base)=>current!=null&&base!=null&&base!==0?round(current/base-1):null;
const between=(value,start,end)=>value>=start&&value<=end;

// Select an exact order statistic in-place without sorting the entire window.
// Median-of-three partitioning is bounded; adversarial input falls back to the
// native numeric sort. No random approximation or per-month percentiles.
function select(values,k){
  let left=0,right=values.length-1,budget=2*Math.ceil(Math.log2(values.length+1));
  while(left<right){
    if(--budget<0){values.subarray(left,right+1).sort();return values[k];}
    const mid=(left+right)>>>1,a=values[left],b=values[mid],c=values[right];
    const pivot=a<b?(b<c?b:Math.max(a,c)):(a<c?a:Math.max(b,c));
    let low=left,cursor=left,high=right;
    while(cursor<=high){
      const value=values[cursor];
      if(value<pivot){values[cursor++]=values[low];values[low++]=value;}
      else if(value>pivot){values[cursor]=values[high];values[high--]=value;}
      else cursor++;
    }
    if(k<low)right=low-1;else if(k>high)left=high+1;else return pivot;
  }
  return values[k];
}
export function metric(values,name){
  const size=values.length;
  if(!size)return null;
  if(name==='mean'||name==='min'||name==='max'){
    let value=name==='min'?Infinity:name==='max'?-Infinity:0;
    for(const item of values)value=name==='min'?Math.min(value,item):name==='max'?Math.max(value,item):value+item;
    return round(name==='mean'?value/size:value);
  }
  const working=values instanceof Float64Array?values:Float64Array.from(values);
  const percentile=name==='p30'?.3:name==='p60'?.6:.5,index=(size-1)*percentile;
  const lower=Math.floor(index),upper=Math.ceil(index),lo=select(working,lower);
  if(lower===upper)return round(lo);
  let hi=Infinity;for(let i=upper;i<size;i++)if(working[i]<hi)hi=working[i];
  return round(lo+(hi-lo)*(index-lower));
}
function months(start,end){const result=[];for(let month=start;month<=end;month=shiftMonth(month,1))result.push(month);return result;}
function bucket(metricName){return{metric:metricName,prices:[],sum:0,areas:[],cycles:[],discounts:[],months:new Set(),volume:0};}
function addPrice(target,price){
  target.volume++;
  if(target.metric==='mean')target.sum+=price;
  else target.prices.push(price);
}
function priceMetric(target){
  if(target.metric==='mean')return target.volume?round(target.sum/target.volume):null;
  return metric(target.prices,target.metric);
}
function addBucket(target,month,area,price,cycle,discount){
  addPrice(target,price);target.months.add(month);target.areas.push(area);
  if(Number.isFinite(cycle))target.cycles.push(cycle);if(Number.isFinite(discount))target.discounts.push(discount);
}
function finishBucket(target,name){return{
  [`${name}_price`]:priceMetric(target),[`${name}_volume`]:target.volume,[`${name}_months`]:target.months.size,
  [`${name}_area`]:metric(target.areas,'median'),[`${name}_cycle`]:metric(target.cycles,'median'),[`${name}_discount`]:metric(target.discounts,'median'),
};}
function pair(metricName,values={}){return{...values,current:bucket(metricName),base:bucket(metricName)};}
function finishPair(value){return{district:value.district,business_area:value.business_area??null,community:value.community??null,
  ...finishBucket(value.current,'current'),...finishBucket(value.base,'base')};}
// Each scope owns one copy of its monthly facts. Windows advance by merging
// sorted incoming values and removing outgoing values; percentiles are O(1).
// Merge and expire in one pass. Building an intermediate window just to
// delete the outgoing month doubles allocation on every sliding-window step.
function slideSorted(active,incoming,outgoing){
  if(!incoming.length&&!outgoing?.length)return active;
  if(!active.length)return incoming;
  const expired=outgoing?.length||0;
  const result=new Float64Array(active.length-expired+incoming.length);
  let drop=0,add=0,write=0;
  for(let i=0;i<active.length;i++){
    const value=active[i];
    if(drop<expired&&value===outgoing[drop]){drop++;continue;}
    while(add<incoming.length&&incoming[add]<value)result[write++]=incoming[add++];
    result[write++]=value;
  }
  if(add<incoming.length)result.set(incoming.subarray(add),write);
  return result;
}
function sortedMetric(values,name){
  if(!values.length)return null;
  if(name==='mean')return metric(values,name);
  if(name==='min')return round(values[0]);if(name==='max')return round(values.at(-1));
  const q=name==='p30'?.3:name==='p60'?.6:.5,i=(values.length-1)*q,lo=Math.floor(i),hi=Math.ceil(i);
  return round(values[lo]+(values[hi]-values[lo])*(i-lo));
}
function trend(monthly,params){
  // Display unit prices are whole yuan. Their sums stay within the exact
  // integer range here, so means require neither sorting nor re-scanning.
  const mean=params.metric==='mean';
  const fields=mean?['areas','cycles','discounts']:['areas','cycles','discounts','prices'];
  const start=shiftMonth(params.trend_start,1-params.window);
  const current=fields.map(()=>new Float64Array()),sorted=new Map(),points=[];
  let volume=0,sum=0;
  for(const month of months(start,params.current_end)){
    const incoming=monthly.get(month),values=fields.map(field=>Float64Array.from(incoming?.[field]||[]).sort());sorted.set(month,values);
    const previous=shiftMonth(month,-params.window),outgoing=sorted.get(previous),expired=monthly.get(previous);
    volume+=(incoming?.volume||0)-(expired?.volume||0);
    if(mean)sum+=(incoming?.sum||0)-(expired?.sum||0);
    for(let i=0;i<fields.length;i++)current[i]=slideSorted(current[i],values[i],outgoing?.[i]);
    sorted.delete(previous);
    if(month>=params.trend_start){
      const price=mean?(volume?round(sum/volume):null):sortedMetric(current[3],params.metric);
      points.push({month,price,volume:incoming?.volume||0,window_volume:volume,
        area:sortedMetric(current[0],'median'),cycle:sortedMetric(current[1],'median'),discount:sortedMetric(current[2],'median')});
    }
  }
  return {points};
}
function qualify(row,params,cityChange){
  row.price_change=change(row.current_price,row.base_price);row.volume_change=change(row.current_volume,row.base_volume);
  row.area_change=change(row.current_area,row.base_area);row.cycle_change=change(row.current_cycle,row.base_cycle);
  row.discount_change=row.current_discount!=null&&row.base_discount!=null?round(row.current_discount-row.base_discount):null;
  row.relative_beijing=row.price_change!=null&&cityChange!=null?round(row.price_change-cityChange):null;
  row.total_volume=(row.current_volume||0)+(row.base_volume||0);
  row.eligible=(row.current_volume||0)>=params.min_current&&(row.base_volume||0)>=params.min_base&&row.total_volume>=params.min_total&&
    (row.current_months||0)>=params.min_active_months&&(row.base_months||0)>=params.min_active_months&&row.price_change!=null;
  return row;
}

// Cut only between output points. Every worker still sees every individual
// observation in each of its sliding windows, including the full pre-roll.
export const trendParts=['city_trend_first','city_trend_last','district_trends_first','district_trends_last'];
export function trendWindow(params,first){
  const split=shiftMonth(params.trend_start,24);
  if(split>params.current_end)throw Error('invalid_trend_span');
  return first?{...params,current_end:shiftMonth(split,-1)}:{...params,trend_start:split};
}
export function combineTrends(params,[first,last]){
  const emptyFirst=trend(new Map(),trendWindow(params,true));
  const emptyLast=trend(new Map(),trendWindow(params,false));
  const scopes=new Set([...Object.keys(first.trends),...Object.keys(last.trends)]);
  const entries=[...scopes].map(name=>{
    const left=first.trends[name]??emptyFirst,right=last.trends[name]??emptyLast;
    if(left.points.length!==emptyFirst.points.length||right.points.length!==emptyLast.points.length)
      throw Error('incomplete_trend');
    return [name,{points:left.points.concat(right.points)}];
  });
  return {trends:Object.fromEntries(entries)};
}

// Partition by community name so a complete location (including all its
// historical and recent sales) always goes to a single worker.
export const communityParts=['summary_communities_0','summary_communities_1','summary_communities_2'];
function partition(name){
  let h=0;
  for(let i=0;i<name.length;i++)h=(Math.imul(h,31)+name.charCodeAt(i))>>>0;
  return h%communityParts.length;
}
const collator=new Intl.Collator('zh-CN');
const compareLocations=(a,b)=>collator.compare(a.district,b.district)||collator.compare(a.business_area,b.business_area)||collator.compare(a.community,b.community);
export function combineCommunities(parts){
  return {communities:parts.flatMap(p=>p.communities).sort(compareLocations)};
}
export function createMarketAccumulator(params,catalog,part=null){
  const shard=communityParts.indexOf(part);
  if(shard>=0)part='summary_communities';
  const included=shard<0?null:catalog.map(c=>partition(c[2])===shard);
  const summary=!part||['summary','summary_global','summary_communities'].includes(part),globalSummary=summary&&part!=='summary_communities',communitySummary=summary&&part!=='summary_global',cityTrend=!part||part==='city_trend',districtTrends=!part||part==='district_trends';
  const benchmark=pair(params.metric),districts=new Map(),communities=new Map(),mapGroups=new Map(),trendScopes=new Map(cityTrend?[['全部',new Map()]]:[]);
  const trendHistoryStart=shiftMonth(params.trend_start,1-params.window);
  const group=(store,key,values)=>{let value=store.get(key);if(!value){value=pair(params.metric,values);store.set(key,value);}return value;};
  // Memoize per-catalog keys. A long comparison can reuse each key hundreds of times.
  const catalogKeys=communitySummary?catalog.map(location=>location.join(SEP)):[];
  function addMonthly(scope,month,area,price,cycle,discount){
    const monthly=trendScopes.get(scope);
    let value=monthly.get(month);
    if(!value){value=bucket(params.metric);monthly.set(month,value);}
    addBucket(value,month,area,price,cycle,discount);
  }
  function add(month,district,businessArea,community,area,price,cycle,discount,rooms,catalogKey){
    if(!Number.isFinite(area)||!Number.isFinite(price))throw Error('invalid_fact');
    if(!between(month,params.history_start,params.history_end)||area<params.area_min||area>params.area_max||(params.rooms!=='全部'&&rooms!==params.rooms))return;
    const scoped=(params.district==='全部'||district===params.district)&&(params.business_area==='全部'||businessArea===params.business_area);
    if(summary){
      const current=between(month,params.current_start,params.current_end),base=between(month,params.base_start,params.base_end);
      if(globalSummary&&(current||base)){
        // The benchmark only needs price, area and volume. Map groups only need price and volume.
        const mapDistrict=district==='开发区'?'大兴':district;
        const mapPair=mapGroups.get(mapDistrict)||group(mapGroups,mapDistrict,{district:mapDistrict});
        if(current){
          addPrice(benchmark.current,price);benchmark.current.areas.push(area);
          addPrice(mapPair.current,price);
        }
        if(base){
          addPrice(benchmark.base,price);benchmark.base.areas.push(area);
          addPrice(mapPair.base,price);
        }
        if(scoped){
          const value=districts.get(district)||group(districts,district,{district});
          if(current)addBucket(value.current,month,area,price,cycle,discount);
          if(base)addBucket(value.base,month,area,price,cycle,discount);
        }
      }
      if(communitySummary&&scoped&&(current||base)){
        const key=catalogKey??(district+SEP+businessArea+SEP+community);
        const value=communities.get(key)||group(communities,key,{district,business_area:businessArea,community});
        if(current)addBucket(value.current,month,area,price,cycle,discount);
        if(base)addBucket(value.base,month,area,price,cycle,discount);
      }
    }
    if(!scoped||(!cityTrend&&!districtTrends))return;
    if(districtTrends&&!trendScopes.has(district))trendScopes.set(district,new Map());
    if(!between(month,trendHistoryStart,params.current_end))return;
    if(cityTrend)addMonthly('全部',month,area,price,cycle,discount);
    if(districtTrends)addMonthly(district,month,area,price,cycle,discount);
  }
  function addPublic(rows,allowedMonths=null){
    for(const row of rows){
      if(!Array.isArray(row)||row.length<7)throw Error('public_snapshot_mismatch');const location=catalog[row[1]];if(!location)throw Error('public_snapshot_mismatch');
      if(included&&!included[row[1]])continue;
      if(allowedMonths&&!allowedMonths.has(row[0]))continue;
      add(String(row[0]),location[0],location[1],location[2],Number(row[2]),Number(row[3]),row[4]==null?null:Number(row[4]),row[5]==null?null:Number(row[5]),row[6]??null,catalogKeys[row[1]]);
    }
  }
  function addPrivate(rows){
    for(const row of rows){
      if(!Array.isArray(row)||row.length!==9)throw Error('private_snapshot_mismatch');
      if(shard>=0&&partition(row[3])!==shard)continue;
      add(String(row[0]),String(row[1]),String(row[2]),String(row[3]),Number(row[4]),Number(row[5]),row[6]==null?null:Number(row[6]),row[7]==null?null:Number(row[7]),row[8]??null);
    }
  }
  function finish(){
    if(!summary){const trends={};for(const [scope,monthly] of trendScopes)trends[scope]=trend(monthly,params);return {trends};}
    const currentPrice=priceMetric(benchmark.current),basePrice=priceMetric(benchmark.base),cityChange=change(currentPrice,basePrice);
    const benchmarkResult={current_price:currentPrice,base_price:basePrice,price_change:cityChange,current_volume:benchmark.current.volume,base_volume:benchmark.base.volume,
      volume_change:change(benchmark.current.volume,benchmark.base.volume),current_area:metric(benchmark.current.areas,'median'),base_area:metric(benchmark.base.areas,'median')};
    const districtRows=[...districts.values()].map(finishPair).map(row=>qualify(row,params,cityChange));
    const communityRows=[...communities.values()].map(finishPair).map(row=>qualify(row,params,cityChange));
    const resilience=new Map();for(const row of communityRows){if(!row.eligible)continue;const value=resilience.get(row.district)||{count:0,good:0};value.count++;value.good+=Number(row.price_change>cityChange);resilience.set(row.district,value);}
    for(const row of districtRows){const value=resilience.get(row.district);row.resilient_ratio=value?.count?round(value.good/value.count):null;row.eligible_community_count=value?.count||0;}
    for(const row of communityRows){row.resilient_ratio=null;row.eligible_community_count=null;}
    const map=[...mapGroups.values()].map(finishPair).map(row=>({district:row.district,price_change:change(row.current_price,row.base_price),current_volume:row.current_volume,base_volume:row.base_volume,
      eligible:row.current_volume>=params.min_current&&row.base_volume>=params.min_base&&row.current_volume+row.base_volume>=params.min_total&&row.current_price!=null&&row.base_price!=null&&row.base_price!==0}));
    const trends={};for(const [scope,monthly] of trendScopes)trends[scope]=trend(monthly,params);
    const textSort=(a,b)=>collator.compare(String(a),String(b));districtRows.sort((a,b)=>textSort(a.district,b.district));
    if(shard<0)communityRows.sort(compareLocations);
    map.sort((a,b)=>textSort(a.district,b.district));
    if(part==='summary_communities')return {communities:communityRows};
    return {config:params,benchmark:benchmarkResult,districts:districtRows,communities:communityRows,map,...(part?{}:{trends})};
  }
  return {addPublic,addPrivate,finish};
}

export function computeMarket(params,history,privateRows=[]){const accumulator=createMarketAccumulator(params,history.communities||[]);accumulator.addPublic(history.rows||[]);accumulator.addPrivate(privateRows);return accumulator.finish();}

// Combine independent scopes, never period percentiles. Global and community
// statistics were each computed from all raw observations in their own scope.
export function assembleReport(parts){
  const [global,communities,city,districts]=parts,change=global.benchmark.price_change;
  const counts=new Map();
  for(const row of communities.communities){
    row.relative_beijing=row.price_change!=null&&change!=null?round(row.price_change-change):null;
    if(row.eligible){const count=counts.get(row.district)||{total:0,good:0};count.total++;count.good+=Number(row.price_change>change);counts.set(row.district,count);}
  }
  for(const row of global.districts){const count=counts.get(row.district);row.resilient_ratio=count?.total?round(count.good/count.total):null;row.eligible_community_count=count?.total||0;}
  const trends={...city.trends,...districts.trends};
  // Districts found only in the old comparison window still need an empty
  // time series, even though trend workers no longer fetch those older years.
  for(const row of global.districts){
    if(!Object.hasOwn(trends,row.district))trends[row.district]=trend(new Map(),global.config);
  }
  return {...global,communities:communities.communities,trends};
}
