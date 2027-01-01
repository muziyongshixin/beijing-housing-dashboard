import '../public-download.js'
import {memberIndexes,membership,metered,unmetered} from './member'
import {review} from './review'
import {analysisPanel,insightButton} from './insight'
import {esc,fmt,pct,plot,seg,periods,monthShift,byMonth,releasePlot} from './trend'
import {openBudget,budgetList} from './budget'
import house from './House-on.png'
import globe from './Earth.png'
import cityIcon from './Landmark.png'
import trade from './TradeSearch.png'
import columns from './Columns2.png'
import person from './UserRound.png'
import calculator from './Calculator-on.png'

if(window.DASHBOARD_STATIC_BUILD) start()
function start(){
 const $=id=>document.getElementById(id), header=$('zhHeader'), page=$('zhPage'), detail=$('zhDetail')
 const tabs=['全国','城市','小区成交','对比','我的'],icons=[globe,cityIcon,trade,columns,person]
 const params=new URLSearchParams(location.search)
 const places={bj:'北京',sh:'上海'}, cache={}, compare={bj:[[],[]],sh:[[],[]]}
 let city=params.get('city')==='sh'?'sh':'bj', tab=0, sub='', district='全市', period=1, mode=0, board=0, side=0, top=20, filter='', query='', limit=30, compareMode=0, personal=0, sort=0, regionSort=0, regionReverse=false
 let session='',hadUnlimited=false,data, selection, sales=[], paid=false, user=accessState, prior=0, dispose, toastTimeout, revision=0, searchVersion=0
 let room='',size='',order=0,month='',profile={},overview=null,showHistory=false,hadMetered=false
 const get=(k)=>{try{return JSON.parse(localStorage.getItem('zh-web-'+k))||[]}catch{return []}}
 const save=(k,v)=>{try{localStorage.setItem('zh-web-'+k,JSON.stringify(v))}catch{toast('浏览器无法保存，请检查隐私设置')}}
 const favorites=()=>get(city+'-favorites'), recent=()=>get(city+'-recent')
 const signed=()=>user.tier!=='free'
 const insights=analysisPanel({login:()=>openAccessDialog(),buy:()=>contact(),
   load:(query,signal)=>cloud.communityInsight(query,signal)})
 const memberCache=memberIndexes((...args)=>cloud.rpc(...args))
 const full=()=>city==='bj'&&unmetered(user)
 const summaries=()=>city==='bj'&&(unmetered(user)||metered(user))
 const badge=()=>user.is_admin?'超级管理员':user.tier==='paid'?'会员中心':signed()?'我的账号':'登录'
 const identity=()=>JSON.stringify([user.user_id,identifier(),user.tier,!!user.is_admin,unmetered(user),metered(user)])
 const inMarket=()=>city==='bj'&&tab===1&&sub==='market'
 const place=()=>places[city]
 const chosen=(i=compareMode)=>compare[city][i]
 const heads=()=>Object.keys(data.regions).filter(x=>x!=='全市')
 const lookup=id=>data?.map?.get(id)
 const scope=h=>({district:h[1],business_area:h[2],community:h[3]})
 const homeID=r=>data?.homes?.find(h=>h[1]===r.district&&h[2]===r.business_area&&h[3]===r.community)?.[0]
 const cityLabel=d=>d==='浦东'?'浦东新区':d==='全市'?d:d+'区'
 const identifier=()=>user.email||''
 const nav=(title,idx)=>`<button class="z-link" data-tab="${idx}">${esc(title)} 〉</button>`
 const budgetLink=`<button class="z-link" data-action="loan"><img src="${calculator}" alt="">算月供</button>`
 const districtOptions=(list,selected)=>list.map(x=>`<option value="${esc(x)}" ${selected===x?'selected':''}>${esc(x||'全部行政区')}</option>`).join('')
 const citySwitch=()=>`<label class="z-place"><select aria-label="切换城市" data-change="city">${Object.entries(places).map(([k,v])=>`<option value="${k}" ${k===city?'selected':''}>${v}</option>`).join('')}</select></label>`
 const directoryLink='<button class="z-link" data-action="directory">全国查小区 〉</button>'
 const title=(name,right='',hint='')=>`<div class="z-line z-title"><div><h1>${esc(name)}</h1>${hint?`<p>${esc(hint)}</p>`:''}</div><div class="z-actions">${right}</div></div>`
 const blank=msg=>`<div class="z-card z-empty">${esc(msg)}</div>`
 const locked=()=>`<div class="z-card z-empty">邮箱登录后可免费查询，不扣次数。<button class="z-primary" data-action="login">登录查看</button></div>`
 const report=()=>'<button class="z-link" data-action="market">地图与市场报告 〉</button>'
 function toast(msg){$('zhToast').textContent=msg;$('zhToast').hidden=false;clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>$('zhToast').hidden=true,2600)}
 function renderHeader(){
   const count=compare[city].flat().length
   header.innerHTML=`<div class="z-bar"><button class="z-brand" data-tab="0"><i><img src="${house}" alt=""></i>智慧买房</button>
     ${tab>0&&!(tab===2&&!sub)?citySwitch():''}
     <nav aria-label="主导航">${tabs.map((name,i)=>`<button data-tab="${i}" ${i===tab?'aria-current="page"':''}><img src="${icons[i]}" alt="">${name}${i===3&&count?`<b>${count}</b>`:''}</button>`).join('')}</nav>
     <div class="z-tools"><button data-action="contact">联系我<span>${unmetered(user)?'':' · 购买会员'}</span></button><button data-action="login" class="z-account">${badge()}</button></div></div>`
 }
 function go(i,view='',replace=false){
   if(i!==2||view!=='detail')closeCommunityView()
   if(i!==tab)district='全市'
   if(i===1&&city!=='bj'&&['macro','market'].includes(view))view=''
   tab=i;sub=view;selection=null
   const key='#'+['national','city','homes','compare','me'][tab]+(view?'/'+view:'')
   if(location.hash!==key)history[replace?'replaceState':'pushState']({tab,view},'',key)
   render()
   window.scrollTo(0,0)
 }
 function onRoute(){
   const [target,view]=location.hash.slice(1).split('/')
   const i=['national','city','homes','compare','me'].indexOf(target)
   const tabParam=Number(params.get('tab'))
   go(i<0?({1:1,2:1,3:2}[tabParam]||0):i,['market','macro','directory'].includes(view)?view:'',true)
 }
 function teardown(){
   insights.close()
   dispose?.();dispose=null;releasePlot();revision++;searchVersion++
   $('zhAccount').hidden=true
   document.querySelector('.access-banner').hidden=true
   $('communityDetail').hidden=true
   $('marketSection').hidden=true
   page.hidden=false
   page.innerHTML=''
   renderHeader()
 }
 const pending=new Map()
 async function fetchIndex(id,summary){
   const file=id+(summary?'-city':'-explorer')
   const path=`data/${file}.json.gz`
   const sha=summary?'':header.dataset[id]
   const fetchLocal=async signal=>{
     const controller=new AbortController(),cancel=()=>controller.abort()
     signal.addEventListener('abort',cancel)
     const timer=setTimeout(cancel,60000)
     try{
       const res=await fetch('./'+path+(sha?'?v='+sha:''),{signal:controller.signal})
       if(!res.ok)throw Error('数据目录加载失败')
       return new Uint8Array(await res.arrayBuffer())
     }finally{clearTimeout(timer);signal.removeEventListener('abort',cancel)}
   }
   const bytes=await globalThis.readPublicSnapshot(path,sha,fetchLocal)
   const body=bytes[0]===31?new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))):new Response(bytes)
   const obj=await body.json()
   if(!summary)obj.map=new Map(obj.homes.map(h=>[h[0],h]))
   return obj
 }
 async function load(summary=false){
   if(summaries())return memberCache.load(summary,full())
   const id=city,key=summary?id+'-city':id
   if(cache[id]||cache[key])return cache[id]||cache[key]
   if(!pending.has(key)){
     pending.set(key,fetchIndex(id,summary).then(obj=>cache[key]=obj).finally(()=>pending.delete(key)))
   }
   return pending.get(key)
 }
 function fail(e){
   console.warn('查询未完成', e.name)
   if(summaries())return blank(/rate_limited/.test(e.message)?'查询较频繁，请稍后重试。':'最新数据暂时无法加载，请重试或重新登录。')+'<button class="z-primary" data-action="retry">重试加载最新数据</button>'
   return blank(/rate_limited/.test(e.message)?'查询频繁，请稍后重试。':'暂时无法读取数据，请检查网络后重试。')+'<button class="z-primary" data-action="retry">重新加载</button>'
 }
 async function render(){
   teardown()
   const tick=revision
   if(tab===0||tab===1&&sub==='macro'){
      page.innerHTML=tab===0?title('全国宏观',nav(place()+'行情',1),'帮助大家消除买房信息差'):cityTabs()
      if(tab===1)$('zStatus').textContent='北京公开统计 · 所有用户均可查看'
      else if(!unmetered(user))page.insertAdjacentHTML('beforeend',membership(user,'national'))
      page.insertAdjacentHTML('beforeend','<div id="zMacro"></div>')
      dispose=window.ZhMacro.mount($('zMacro'),tab===0?'national':'beijing')
      return
   }
   if(tab===1&&sub==='market'){
     page.innerHTML=cityTabs()+(signed()&&user.tier!=='registered'?'':membership(user,'market'))
     $('marketSection').hidden=false
     window.HousingMarketAccess?.enter?.()
     if(state.result&&state.trend)window.dispatchEvent(new Event('resize'))
     if(state.meta&&!state.result)void analyze()
     if(!state.amapConfig?.configured)void loadPublicMapConfig()
     return
   }
   page.innerHTML=blank('正在读取'+place()+(summaries()?'最新行情':'数据')+'…')
   try{
     if(tab===2&&sub==='directory'){await directory();return}
     if(tab===4&&!recent().length&&!favorites().length){mine();return}
     const loaded=await load(tab===1||tab===3&&compareMode===1)
     if(tick!==revision)return
     data=loaded
     if(loaded.map)compare[city][0]=chosen(0).filter(id=>loaded.map.has(id))
     if(tab===1){
       cityPage()
       if(!navigator.connection?.saveData)void load().catch(()=>{})
     }
     if(tab===2)browse()
     if(tab===3)await comparePage()
     if(tab===4)mine()
   }catch(e){if(tick===revision)page.innerHTML=fail(e)}
 }
 const cityTabs=()=>`<div class="z-line z-city-head"><div class="z-seg z-toggle"><button data-tab="1" aria-pressed="${!sub}">全市行情</button>${city==='bj'?`<button data-action="macro" aria-pressed="${sub==='macro'}">城市宏观</button><button data-action="market" aria-pressed="${sub==='market'}">市场分析</button>`:''}</div>${city==='bj'?'<small id="zStatus"></small>':''}</div>`
 const note=()=>city==='bj'?membership(user,tab===1?'city':'homes'):`<div class="z-notice">上海历史样本 · 截至 ${data.last}，8 月只含 2 天</div>`
 const periodBar=()=>seg(periods,period)
 const plus=(id,type=0)=>`<button class="z-plus" aria-pressed="${chosen(type).includes(id)}" data-add="${esc(id)}" data-kind="${type}" aria-label="${chosen(type).includes(id)?'移出':'加入'}对比 ${esc(type?id:lookup(id)?.[3])}">${chosen(type).includes(id)?'✓':'+'}</button>`
 function cityPage(){
   const [start,end]=data.windows[period],region=data.regions[district]||data.regions['全市']
   const [n,avg,growth]=region.periods[period]
   const d=district==='全市'?place():cityLabel(district)
   const districts=heads().sort((a,b)=>{
     const x=data.regions[a].periods[period][regionSort],y=data.regions[b].periods[period][regionSort]
     return x==null?1:y==null?-1:(regionReverse?x-y:y-x)
   })
   page.innerHTML=cityTabs()+title(d+'二手房',directoryLink+budgetLink,data.latest?'':'免费至 '+data.last)+note()+
    `<div class="z-grid"><div>${periodBar()}<div class="z-change z-line"><b>单价涨跌幅</b><span>${start} 至 ${end}</span><b>${pct(growth)}</b></div><div id="zPlot"></div>
     <div class="z-card z-facts"><div>区间成交笔数<b>${fmt(n)} 笔</b></div><div>成交均价<b>${fmt(avg)} 元/㎡</b></div><div>${district==='全市'?'<button class="z-link" data-tab="2">查小区 〉</button>':'<button class="z-link" data-region="全市">返回全市 〉</button>'}</div></div>
     <p class="z-hint">区间统计按完整月计算。涨跌幅比较首尾各 ${period===4?12:3} 个月单价中位数，每端至少 3 笔。月度价格不足 3 笔留空。</p>
     ${city==='bj'?`<div class="z-card z-line"><div><b>最新市场报告</b><p class="z-hint">样本至 2026-11-09 · 11 月仅含月初</p></div>${report()}</div>`:''}</div>
     <div class="z-card"><div class="z-line"><h2>行政区行情</h2><small>${periods[period]} · 点击看走势</small></div>
     <div class="z-row z-areas z-head"><span>区域</span>${['成交数','均价','涨跌幅'].map((t,i)=>`<button data-sort="${i}">${t}${regionSort===i?regionReverse?'↑':'↓':'↕'}</button>`).join('')}<span>对比</span></div>
     ${districts.map(key=>{const [count,price,p]=data.regions[key].periods[period];return `<div class="z-row z-areas ${district===key?'z-selected':''}"><button data-region="${esc(key)}">${esc(cityLabel(key))}</button><span>${fmt(count)}</span><b>${fmt(price)}</b>${pct(p)}${plus(key,1)}</div>`}).join('')}
     </div></div>`
   plot($('zPlot'),[region],start,data.latest?data.last.slice(0,7):end,{partial:data.latest})
 }
 function homeRow(h,index='',val='',change='',compact=false){
    const [id,d,b,c]=h
    return `<div class="z-row z-house ${compact?'z-compact':''}">${compact?'':`<span class="z-num">${index}</span>`}<button data-home="${id}"><b>${esc(c)}</b><small>${esc(cityLabel(d))} · ${esc(b)}</small></button><strong>${val}</strong>${compact?'':`<span>${change}</span>`}${plus(id)}</div>`
 }
 function browse(){
   page.innerHTML=`<div class="z-cover ${city}"><div>${citySwitch()}<b>二手房成交</b></div>${directoryLink}</div>
    ${seg(['热门榜','全部小区'],mode,'mode','z-switch')}
    <div class="z-browse"><div class="z-side">
    ${mode?`<form class="z-find" id="zSearch"><input type="search" aria-label="搜索小区" value="${esc(query)}" maxlength="60" placeholder="小区、商圈或拼音首字母"><button>搜索</button></form>`:
     seg(['最热成交榜','涨跌幅榜','绝对价格榜','溢价空间榜'],board,'board','z-board')}
    <div class="z-selects"><select aria-label="行政区" data-change="filter">${districtOptions(['',...heads()],filter)}</select>
     ${mode?`<select aria-label="排序" data-change="sort">${['近1年成交最多','历史成交最多','小区名称'].map((name,i)=>`<option value="${i}" ${i===sort?'selected':''}>${name}</option>`).join('')}</select>`:
     `<select aria-label="时间范围" data-change="period">${periods.map((p,i)=>`<option value="${i}" ${i===period?'selected':''}>${p}</option>`).join('')}</select><select aria-label="排行数" data-change="top">${[20,30].map(x=>`<option value="${x}" ${top===x?'selected':''}>Top ${x}</option>`).join('')}</select>`}
    </div>
    ${!mode&&board?seg([[],['涨幅榜','跌幅榜'],['成交单价','成交总价'],['溢价榜','议价榜']][board],side,'side'):''}
    ${note()}
    ${city==='bj'&&!data.latest?'<p class="z-hint">当前展示免费历史，截至 2026-01-01</p>':''}
    ${mode?'<p class="z-hint">可搜索小区、区域、商圈、全拼或首字母。</p>':`<details class="z-hint"><summary>${data.windows[period].slice(0,2).join(' 至 ')}　统计口径</summary>按完整月排名，涨跌比较首尾各 ${period===4?12:3} 个月单价中位数。价格和涨跌两端至少 3 笔，溢价及议价按成交与挂牌之差占挂牌价比例的绝对值分方向统计，取至少 3 笔的中位数。</details>`}
    <div class="z-desk-actions">${nav('查看对比',3)}${budgetLink}</div></div><div id="zResults" class="z-card"></div></div>`
   if(mode){
     const form=$('zSearch')
     form.oninput=()=>{query=form.elements[0].value;limit=30;list()}
     form.onsubmit=e=>{e.preventDefault();query=form.elements[0].value;list();form.elements[0].blur()}
   }
   list()
 }
 function list(){
   const host=$('zResults'), key=[0,3,1,4][board]+(board>=2?side:0)
   const words=query.trim().toLowerCase().split(/\s+/)
   let rows=data.homes.filter(h=>!filter||h[1]===filter)
   if(mode){
     if(query.trim())rows=rows.filter(h=>words.every(w=>[h[1],cityLabel(h[1]),h[2],h[3],h[4],cityLabel(h[1])+h[2]+h[3]].join('|').toLowerCase().includes(w)))
     rows.sort((a,b)=>sort===2?a[3].localeCompare(b[3],'zh-Hans'):sort===1?b[5]-a[5]:b[7][0]-a[7][0]||b[5]-a[5])
   }else{
     rows=rows.filter(h=>{const v=h[6+period][key];return v!=null&&(board!==1?v>0:side?v<0:v>0)})
     rows.sort((a,b)=>Math.abs(b[6+period][key])-Math.abs(a[6+period][key]))
   }
   const heading=mode?sort===0?'近1年成交':'历史成交':['成交笔数','涨跌幅',side?'总价 / 万':'单价 / 元','幅度'][board]
   host.innerHTML=`<div class="z-row z-house z-head ${mode?'z-compact':''}">${mode?'':'<span>#</span>'}<span>${mode?fmt(rows.length)+' 个小区':'小区'}</span><span>${heading}</span>${mode?'':`<span>${board?'成交笔数':'涨跌幅'}</span>`}<span>对比</span></div>`+
   rows.slice(0,mode?limit:top).map((h,i)=>{
     if(mode)return homeRow(h,'',fmt(sort===0?h[7][0]:h[5])+' 笔','',true)
     const v=h[6+period]
     return homeRow(h,i+1,board===1?pct(v[key]):board===3?fmt(v[key],2)+'%':fmt(v[key],key===2?2:0),board?fmt(v[0]):pct(v[3]))
   }).join('')+
   (mode&&rows.length>limit?'<button class="z-link z-more" data-action="more">加载更多</button>':'')
   host.classList.toggle('z-result-empty',rows.length===0)
   const version=++searchVersion
   if(!rows.length){
     host.innerHTML=blank('未找到符合条件的小区，请更换关键词或筛选条件。')
     if(mode&&city==='bj'&&!filter&&query.trim().length>1){
       cloud.rpc('housing_search_catalog',{p_query:query.trim()}).then(results=>{
         if(version!==searchVersion||!results?.length)return
         host.replaceChildren()
         for(const r of results){
           const b=document.createElement('button')
           b.className='z-link z-more'
           b.textContent=`${r.community} · ${r.district} · ${r.business_area} · 仅付费期`
           b.onclick=()=>openCommunity(r,true)
           host.appendChild(b)
         }
       }).catch(()=>{})
     }
   }
 }


 const archive=(kind,id,q='',p=0)=>cloud.rpc('housing_explorer',{p_kind:kind,p_code:id,p_query:q,p_page:p})
 const parseSH=rows=>rows.map(([sale_date,layout,orientation,floor,area,listing_price,sale_price,unit_price,cycle_days])=>({sale_date,layout,orientation,floor,area,listing_price,sale_price,unit_price,cycle_days}))
 const visibleRows=async h=>{
   if(city==='sh')return parseSH((await archive('sh',h[0])).sales)
   const latest=!!data.latest
   const request=new URLSearchParams({...scope(h),end_month:latest?'2025-12':data.end,window:'6',metric:'median',compare:'adjacent'})
   const local=DashboardData.communityDetail(request).then(r=>r.transactions).catch(e=>{
     if(latest&&/未找到.*成交记录/.test(e.message))return []
     throw e
   })
   if(!latest||!full())return local
   const current=cloud.rpc('housing_bj_latest',{p_section:'home',...communityArgs(scope(h)),p_request_id:crypto.randomUUID()})
     .then(r=>r.transactions||[]).catch(e=>{if(e.message==='no_new_data')return [];throw e})
   const [old,recent]=await Promise.all([local,current])
   return [...old.filter(r=>r.sale_date<='2026-01-01'),...recent.filter(r=>r.sale_date>'2026-01-01')]
 }
 async function comparePage(){
   const group=chosen()
   const aggregateOnly=city==='bj'&&data.latest&&!full()
   const options=compareMode?heads().map(d=>[d,cityLabel(d)]):data.homes.map(h=>[h[0],h[3]+' · '+h[1]+' '+h[2]])
   page.innerHTML=title('同口径对比',budgetLink+(group.length>=2?insightButton(true,aggregateOnly):''))+seg(['小区对比','行政区对比'],compareMode,'compare','z-toggle')+
    `<div class="z-choices">${group.map(id=>`<button data-add="${esc(id)}" data-kind="${compareMode}">${esc(compareMode?cityLabel(id):lookup(id)?.[3])}　×</button>`).join('')}
    ${group.length<3?`<button class="z-add" data-action="choose">＋ 选${compareMode?'行政区':'小区'}</button>`:''}</div><div id="zChoose" class="z-card" hidden></div>
    <div id="zCompare"></div>`
   const chooser=$('zChoose')
   function showOptions(){
     chooser.hidden=!chooser.hidden
     if(chooser.hidden)return
     chooser.innerHTML=`<div class="z-find"><input type="search" aria-label="添加对比" placeholder="搜索${compareMode?'行政区':'小区或商圈'}"><button data-action="choose">收起</button></div><div id="zPick"></div>`
     const field=chooser.querySelector('input')
     field.oninput=()=>{
       const choices=options.filter(([id,t])=>!group.includes(id)&&t.toLowerCase().includes(field.value.trim().toLowerCase())).slice(0,10)
       $('zPick').innerHTML=choices.map(([id,t])=>`<button class="z-option" data-add="${esc(id)}" data-kind="${compareMode}">${esc(t)}<b>＋</b></button>`).join('')||blank('暂无匹配项')
     }
     field.oninput()
   }
   const choose=page.querySelector('[data-action="choose"]')
   if(choose)choose.onclick=()=>{if(chooser.hidden)showOptions();chooser.querySelector('input')?.focus()}
   chooser.onclick=e=>{if(e.target.closest('[data-action=choose]'))showOptions()}
   if(group.length<2){
     showOptions()
     $('zCompare').innerHTML='<p class="z-hint">选择同一城市的 2 至 3 个对象，按相同月份和指标比较。</p>'
     return
   }
   const result=$('zCompare')
   if(!compareMode&&city==='sh'&&!signed()){result.innerHTML=locked();return}
   const tick=revision
   const [start,end]=data.windows[period]
   result.innerHTML=blank('正在汇总可见成交…')
   const rows=await Promise.all(group.map(async id=>{
     if(compareMode)return {name:cityLabel(id),...data.regions[id]}
     const h=lookup(id)
     const same=group.filter(k=>lookup(k)?.[3]===h[3])
     const [transactions,summary]=await Promise.all([visibleRows(h),aggregateOnly?memberCache.trend(scope(h),data):null])
     return {transactions,district:h[1],areaName:h[2],name:same.length>1?h[1]+'·'+h[2]+'·'+h[3]:h[3],months:{...byMonth(transactions),...summary?.months},periods:[h[6+period]]}
   }))
   if(tick!==revision)return
   result.innerHTML=`<div class="z-grid"><div>${periodBar()}<div id="zPlot"></div></div><div class="z-card"><h2>区间数据</h2>
    <p class="z-hint">${start} 至 ${end} · ${data.latest?'已含最新完整月':'仅对比免费完整月'}，不扣次数</p>
    ${rows.map(item=>{const [n,p,,v]=compareMode?[...item.periods[period].slice(0,2),null,item.periods[period][2]]:item.periods[0];return `<div class="z-stat"><b>${esc(item.name)}</b><div class="z-line"><span>成交 ${fmt(n)} 笔</span><span>${compareMode?'均价':'中位数'} ${fmt(p)} 元/㎡</span><b>${pct(v)}</b></div></div>`}).join('')}
    <p class="z-hint">涨跌比较首尾各 ${period===4?12:3} 个月中位数，每端至少 3 笔。成交较少时，请结合户型和面积核对可比性。</p></div></div>`
   if(aggregateOnly)result.insertAdjacentHTML('beforeend','<p class="z-hint">最新汇总不扣次。AI 历史对比使用截至 2025 年 12 月的完整月数据。</p>')
   else if(!compareMode)result.insertAdjacentHTML('beforeend',review(rows,start,end,city))
   plot($('zPlot'),rows,start,data.latest?data.last.slice(0,7):end,{compare:true,partial:data.latest,
     volume:aggregateOnly&&rows.every(r=>!Number.isFinite(r.months[end]?.[0]))})
 }
 function profileHTML(p){
   const facts=[['竣工年份',p.year,' 年'],['总户数',p.households,' 户'],['绿化率',p.greenRate,'%'],['建筑类型',p.buildingType],['物业类型',p.propertyType],['房屋性质',p.ownership]]
   return `<div class="z-profile">${p.address?`<p>${esc(p.address)}</p>`:''}<div class="z-facts">${facts.filter(x=>x[1]!=null&&x[1]!=='').map(([k,v,u])=>`<div>${k}<b>${esc(v)}${u||''}</b></div>`).join('')}</div><small>档案批次 ${esc(p.snapshot||'2026-09')}${p.marketAligned===false?' · 商圈划分有差异，请核对地址':''}</small></div>`
 }
 async function directory(){
   const req=revision
   page.innerHTML=title('全国查小区',nav('回到小区',2),'按所在城市查询住宅档案')
   if(!signed()){page.insertAdjacentHTML('beforeend',locked());return}
   const names=await (await fetch('./data/directory-cities.json')).json()
   if(req!==revision)return
   page.insertAdjacentHTML('beforeend',`<div class="z-card"><form id="zDirectory"><input aria-label="档案城市" list="zPlaces" placeholder="输入城市" value="${place()}" required><datalist id="zPlaces">${names.map(c=>`<option value="${esc(c)}"></option>`).join('')}</datalist><input type="search" placeholder="小区、区域或地址" required maxlength="60"><button class="z-primary">搜索</button></form><p class="z-hint">收录 ${names.length} 个城市和地区标签，含县级地区。档案不含房价。</p><div id="zMatches"></div></div>`)
   const f=$('zDirectory'),out=$('zMatches')
   async function run(c,q,p){
     const id=++searchVersion
     if(!names.includes(c)||!q){out.innerHTML=blank('请选择已收录的城市，填写小区名、区域或地址。');return}
     if(!p)out.innerHTML=blank('正在查询…')
     try{
       const hits=await archive('directory',c,q,p)
       if(req!==revision||id!==searchVersion)return
       if(!p)out.innerHTML=''
       out.querySelector('button')?.remove()
       out.insertAdjacentHTML('beforeend',hits.slice(0,20).map(([name,d,b,address,year,households,greenRate,buildingType,propertyType,ownership])=>`<details class="z-stat"><summary><b>${esc(name)}</b>　${esc(c)} · ${esc(d)} · ${esc(b)}</summary>${profileHTML({address,year,households,greenRate,buildingType,propertyType,ownership})}</details>`).join('')||blank('未找到匹配档案'))
       if(hits.length>20){
         out.insertAdjacentHTML('beforeend','<button class="z-link z-more">加载更多</button>')
         out.querySelector('button').onclick=()=>run(c,q,p+1)
       }
     }catch(e){if(req===revision&&id===searchVersion)out.innerHTML=fail(e)}
   }
   f.onsubmit=e=>{e.preventDefault();run(f.elements[0].value.trim().replace(/市$/,''),f.elements[1].value.trim(),0)}
 }
 function mine(){
   const ids=personal?favorites():recent()
   page.innerHTML=title('我的',budgetLink)+`<div class="z-grid"><div>
    <div class="z-plot z-member"><div class="z-line"><b id="zTier"></b><button data-action="login">${user.is_admin?'账号详情':signed()?'兑换会员码':'邮箱登录'} 〉</button></div>
    <p id="zQuota"></p><p id="zEmail"></p><div class="z-line"><button data-action="contact">${user.is_admin?'联系我':'联系我 · 购买会员'}</button>${signed()?'<button data-action="logout">退出登录</button>':''}</div></div>
    <div class="z-card z-menu"><button data-action="plans">预算方案 〉</button><button data-action="directory">全国查小区 〉</button><button data-action="guide">使用指南 〉</button><button data-action="contact">联系与反馈 〉</button>
    ${user.is_admin?'<a href="./admin.html">管理员后台 〉</a>':''}</div></div>
    <div>${seg(['浏览记录 · '+recent().length,'收藏小区 · '+favorites().length],personal,'personal')}
    <div class="z-card"><div class="z-line"><h2>${place()} · ${personal?'收藏小区':'浏览记录'}</h2>${!personal&&ids.length?'<button class="z-link" data-action="clean">清空记录</button>':nav('查小区',2)}</div>
    ${ids.map(lookup).filter(Boolean).map(h=>homeRow(h,'',fmt(h[5])+' 笔','',true)).join('')||blank(personal?'在小区详情页点击收藏，方便下次查看。':'查看小区后，浏览记录会出现在这里。')}
    <p class="z-hint">浏览记录、收藏及预算方案仅保存在当前浏览器。</p></div></div></div>`
   quota()
 }
 function quota(){
   if(!$('zTier'))return
   $('zTier').textContent=$('accessTier').textContent
   $('zQuota').textContent=signed()?$('accountQuota').textContent:'北京成交免费至 2026-01-01。登录并兑换会员码后，可查至 2026-11-09。'
   $('zEmail').textContent=identifier()+(user.expires_at&&user.tier==='paid'?' · 有效至 '+new Date(user.expires_at).toLocaleDateString('zh-CN'):'')
 }
 function clearDetail(){
   insights.close()
   revision++
   window.dispatchEvent(new Event('zh-clear'))
   sales=[];paid=false;profile={};overview=null;showHistory=false;month=room=size='';order=0
   detail.innerHTML=''
   if(sub==='detail')releasePlot()
 }
 function beginDetail(item){
   if(sub!=='detail'){
     prior=tab
     history.pushState({tab:2},'','#homes/detail')
   }
   city='bj';data=summaries()?memberCache.catalog():cache.bj
   tab=2;sub='detail';teardown()
   selection={...item,id:homeID(item)}
   page.hidden=true
   $('communityDetail').hidden=false
   detail.innerHTML=blank('正在读取成交记录…')
   window.scrollTo(0,0)
 }
 async function renderDetail(result,isPaid,warning=''){
   const tick=revision
   let loaded=data
   try{loaded ||= await load()}catch(e){
     if(tick===revision)detail.innerHTML=fail(e)
     return
   }
   if(tick!==revision||!selection)return
   data=loaded
   selection.id??=homeID(selection)
   sales=result?.transactions||[];paid=isPaid
   if(!paid&&metered(user)&&data.latest){
     try{
       const summary=await memberCache.trend(selection,data)
       if(tick!==revision)return
       overview=summary
     }catch{
       if(tick!==revision)return
       warning ||= '最新汇总暂时无法读取，当前显示免费历史。'
     }
   }
   if(result&&!state.amapConfig?.configured&&!state.mapConnectionFailed)void loadPublicMapConfig()
   remember()
   drawHome(warning)
   if(signed()&&selection.id){
      try{
        const res=await archive('bj',selection.id)
        if(tick!==revision)return
        profile=res.profile
        if($('zProfile'))$('zProfile').innerHTML=profileBox()
      }catch{if(tick===revision&&$('zProfile'))$('zProfile').textContent='档案暂时无法读取'}
   }
 }
 function remember(){
    const id=selection?.id
    if(id)save(city+'-recent',[id,...recent().filter(k=>k!==id)].slice(0,30))
 }
 async function openHome(id){
   const h=lookup(id)
   if(!h)return
   if(city==='bj'){
     if(!state.meta){
       const tick=revision
       for(let i=0;i<60&&!state.meta;i++)await new Promise(resolve=>setTimeout(resolve,100))
       if(tick!==revision)return
       if(!state.meta){toast('数据尚未就绪，请稍后重试');return}
     }
     return openCommunity(scope(h),true)
   }
   if(sub!=='detail'){prior=tab;history.pushState({tab:2},'','#homes/detail')}
   tab=2;sub='detail';teardown();clearDetail()
   selection={...scope(h),id}
   remember()
   window.scrollTo(0,0)
   const tick=revision
   if(!signed()){
     page.innerHTML=title(h[3],nav('返回小区',2),h[1]+' · '+h[2])+locked()
     return
   }
   page.innerHTML=blank('正在读取上海历史…')
   try{
     const res=await archive('sh',id)
     if(tick!==revision)return
     sales=parseSH(res.sales).sort((a,b)=>b.sale_date.localeCompare(a.sale_date))
     profile=res.profile
     page.hidden=true;$('communityDetail').hidden=false
     drawHome()
   }catch(e){if(tick===revision)page.innerHTML=fail(e)}
 }
 function profileBox(){
   if(!signed())return '<button class="z-link" data-action="login">登录查小区档案 〉</button>'
   if(!Object.keys(profile).length)return '<small>暂无已匹配档案</small>'
   return `<details><summary>小区档案<span>　${esc(profile.address||'查看详情')}</span></summary>${profileHTML(profile)}</details>`
 }
 const options=(key,pairs,v)=>`<select data-change="${key}" aria-label="${esc(pairs[0][1])}">${pairs.map(([x,t])=>`<option value="${esc(x)}" ${x==v?'selected':''}>${esc(t)}</option>`).join('')}</select>`
 function filtered(){
   return sales.filter(r=>(!room||r.layout===room)&&(!size||r.area>=Number(size.split(',')[0])&&r.area<Number(size.split(',')[1])))
 }
 function drawSummary(){
   const [start,end]=data.windows[period], last=data.last.slice(0,7)
   const months={...byMonth(sales),...overview.months}
   const keys=Object.keys(overview.months).filter(k=>k>=start&&k<=last).sort().reverse()
   const volume=!Number.isFinite(months[end]?.[0])
   detail.insertAdjacentHTML('beforeend',`<div class="z-grid z-home-grid"><div>${periodBar()}
     <div id="zPlot"></div>
     <p class="z-hint">2026 年起每月每项指标至少 3 笔才显示中位数，11 月仅含 1 至 9 日。查看最新逐套成交后，AI 分析会纳入最新完整月。</p>
     <div class="z-line">${sales.length?'<button class="z-link" data-action="history">免费逐套历史与筛选 〉</button>':''}${nav('对比小区',3)}</div></div>
     <div id="zOverview" class="z-card"><div class="z-line"><h2>2026 年成交</h2><small>所选区间 · 按月汇总</small></div>
     <div class="z-month-summary z-head"><span>月份</span><span>成交笔数</span><span>单价中位数（元/㎡）</span></div>
     ${keys.map(k=>`<div class="z-month-summary"><span>${esc(k)}</span><b>${fmt(months[k][7])}</b><b>${fmt(months[k][0])}</b></div>`).join('')||'<p class="z-hint">所选区间内暂无成交</p>'}
     </div></div>`)
   plot($('zPlot'),[{months}],start,last,{partial:true,volume})
 }
 function drawHome(warning=''){
   if(!selection)return
   const {id,district,business_area,community}=selection
   const rows=filtered()
   const preview=overview&&overview.new_count>0&&!showHistory
   const end=paid?'2026-11':data.latest?'2025-12':data.end, start=period===4?data.windows[4][0]:monthShift(end,1-data.windows[period][2])
   const latest=paid?'2026-11-09':data.last
   const lastSale=paid?sales.reduce((date,r)=>date>r.sale_date?date:r.sale_date,''):''
   const layouts=[...new Set(sales.map(r=>r.layout))].filter(Boolean).sort()
   $('communityDetail').dataset.city=city
   detail.innerHTML=`<div class="z-line z-crumb"><button data-action="back">‹ 返回</button><span>${esc(place())} 〉 ${esc(district)} 〉 ${esc(business_area)}</span><button data-action="records">${preview?'月度汇总':'逐套成交'} ↓</button></div>
    ${title(community,id?`<button class="z-link" data-action="favorite">${favorites().includes(id)?'♥ 已收藏':'♡ 收藏'}</button>${plus(id)}`:'')}
    <div class="z-line z-meta"><div id="zProfile">${profileBox()}</div><div class="z-actions">${budgetLink}${id&&sales.length?insightButton(false,!!overview):''}</div></div>
    ${city==='bj'&&!paid?(full()&&/暂未收录新数据/.test(warning)?'':membership(user,'detail',overview)):`<p class="z-hint z-current">${paid?'本小区最近成交 '+esc(lastSale):'上海历史'} · 数据截至 ${latest}，末月不完整</p>`}
    ${warning?`<p role="status" class="z-hint">${esc(warning)}</p>`:''}`
   if(preview)return drawSummary()
   detail.insertAdjacentHTML('beforeend',`${city==='bj'&&!paid?`<div class="z-line"><p class="z-hint">免费成交截至 2026-01-01</p>${showHistory?'<button class="z-link" data-action="history">返回最新走势 〉</button>':''}</div>`:''}
    ${sales.length?`<div class="z-grid z-home-grid"><div>${periodBar()}
     <div class="z-selects">${options('room',[['','户型不限'],...layouts.map(x=>[x,x])],room)}${options('size',[['','面积不限'],['0,60','60㎡ 以下'],['60,90','60–90㎡'],['90,120','90–120㎡'],['120,501','120㎡ 及以上']],size)}${options('order',[[0,'最新成交'],[1,'单价从低到高'],[2,'总价从低到高']],order)}</div>
     <div id="zPlot"></div>
     <p class="z-hint">按月展示筛选后的成交样本。虚线连接非连续月份，稀疏样本易受户型和面积影响。</p>
     <div class="z-line">${city==='bj'?'<button class="z-link" data-action="advanced">滑动趋势与地图 ↓</button>':''}${nav('对比小区',3)}</div></div>
     <div id="zRecords" class="z-card"></div></div>`:blank('该小区在免费范围内暂无成交。')}`)
   if(!sales.length)return
   const completeEnd=paid?monthShift(end,-1):end
   const completeStart=period===4?start:monthShift(completeEnd,1-data.windows[period][2])
   $('zPlot').insertAdjacentHTML('afterend',review([{name:community,district,areaName:business_area,transactions:rows}],completeStart,completeEnd,city))
   plot($('zPlot'),[{months:byMonth(rows)}],completeStart,end,{partial:paid,onMonth:m=>{month=m;records();$('zRecords').scrollIntoView({block:'start'})}})
   records()
 }
 function records(){
   const rows=filtered().filter(r=>!month||r.sale_date.startsWith(month))
   rows.sort((a,b)=>order===1?a.unit_price-b.unit_price:order===2?a.sale_price-b.sale_price:b.sale_date.localeCompare(a.sale_date))
   const box=$('zRecords')
   box.innerHTML=`<div class="z-line"><h2>逐套成交 · ${fmt(rows.length)} 笔</h2>${month?`<button class="z-link" data-action="allMonths">${month} ×</button>`:'<small>参考价 · 万元及元/㎡</small>'}</div>
    <div class="z-ledger"><div class="z-trade z-head"><span>户型 / 日期</span><span>总价 / 挂牌</span><span>单价 / 面积</span><span>议价 / 周期</span></div>
    ${rows.map((r,i)=>{
      const gap=r.listing_price?100*(1-r.sale_price/r.listing_price):null
      return `<details><summary class="z-trade"><div>${esc(r.layout)}<small>${r.sale_date.slice(2).replaceAll('-','.')}</small></div><div>${fmt(r.sale_price,2)}万<small>${r.listing_price?fmt(r.listing_price,2)+'万':'—'}</small></div><div>${fmt(r.unit_price)}<small>${fmt(r.area,2)}㎡</small></div><div>${gap==null?'—':(gap<0?'溢':'')+fmt(Math.abs(gap),2)+'%'}<small>${r.cycle_days?r.cycle_days+' 天':'—'}</small></div></summary>
      <div class="z-line z-more-info"><span>${esc(r.floor)}　${esc(r.orientation)}<br>${r.sale_date} · ${fmt(r.unit_price)} 元/㎡</span><button class="z-link" data-calc="${i}">算月供 〉</button></div></details>`
    }).join('')||blank('当前条件下暂无成交')}</div>`
   box.querySelectorAll('[data-calc]').forEach(b=>b.onclick=()=>{const r=rows[Number(b.dataset.calc)];openBudget(Number(r.sale_price.toFixed(2)),city==='sh'||r.sale_date>'2026-01-01')})
 }


 function accountChanged(next){
   const previous=session, wasUnlimited=hadUnlimited, wasMetered=hadMetered
   const sameUser=user.user_id===next.user_id&&identifier()===(next.email||'')
   const oldEmail=identifier(),oldQuota=user.remaining_views
   user=next;session=identity();hadUnlimited=unmetered(next);hadMetered=metered(next)
   quota()
   const changed=previous!==session
   if(!changed){
     // A top-up or refill can leave the plan type unchanged. Update the
     // visible count without restarting a search or opening paid details.
     if(hadMetered&&oldQuota!==next.remaining_views){
       document.querySelectorAll('[data-member-quota]').forEach(el=>el.textContent=String(next.remaining_views))
     }
     return
   }
   // The final purchased detail only needs chart windows, not a fresh
   // download or a retained copy of the now-inaccessible member catalog.
   const lastView=sub==='detail'&&city==='bj'&&wasMetered&&sameUser&&user.tier==='paid'&&
     user.remaining_views===0&&typeof privateVisible!=='undefined'&&privateVisible
   insights.close()
   memberCache.reset()
   if((wasUnlimited||wasMetered)&&city==='bj')data=lastView&&data?.windows?{windows:data.windows}:cache.bj
   if((wasUnlimited||wasMetered)&&(!sameUser||!hadUnlimited&&!hadMetered))compare.bj[0]=[]
   renderHeader()
   if(sub==='detail'&&selection){
      if(city==='sh')void openHome(selection.id)
      if(city==='bj'&&currentSelection&&!lastView&&(hadUnlimited||wasUnlimited||hadMetered||wasMetered)){
        void openCommunity(currentSelection,true)
      }
   }else{
      if(tab===1&&sub==='market'){
        page.innerHTML=cityTabs()+(signed()&&user.tier!=='registered'?'':membership(user,'market'))
      }else void render()
   }
   if(!oldEmail&&identifier()&&(sub==='directory'||city==='sh'&&sub==='detail'))$('accessDialog').close()
 }
 function add(id,kind){
   const arr=chosen(kind),at=arr.indexOf(id)
   if(at===-1){
     if(arr.length>=3)return toast('最多同时对比 3 个，请先移除一个')
     arr.push(id)
   }else arr.splice(at,1)
   compareMode=kind
   if(tab===3)return render()
   renderHeader()
   document.querySelectorAll('[data-add]').forEach(b=>{
     if(b.dataset.add===id&&Number(b.dataset.kind)===kind)b.outerHTML=plus(id,kind)
   })
   toast(at===-1?'已加入对比':'已移出对比')
 }
 function contact(){
   openAccessDialog()
   $('purchasePhone').focus({preventScroll:true})
   const dialog=$('accessDialog')
   dialog.classList.add('z-contact-only')
   const login=document.createElement('button')
   login.textContent=user.is_admin?'查看管理员账号':signed()?'已有会员码，去兑换':'登录 / 兑换会员码'
   login.className='primary-button full-button'
   const reset=()=>{dialog.classList.remove('z-contact-only');login.remove()}
   login.onclick=()=>{reset();openAccessDialog();dialog.scrollTop=0}
   dialog.appendChild(login)
   dialog.scrollTop=0
   dialog.addEventListener('close',reset,{once:true})
 }
 function search(){
   mode=1;query='';filter='';limit=30;go(2)
   requestAnimationFrame(()=>$('zSearch')?.querySelector('input').focus())
 }
 function showInsights(){
   const multi=tab===3, region=multi&&compareMode===1
   if(!multi&&(!selection?.id||sub!=='detail'||!sales.length))return
   const codes=multi?chosen().slice():[selection.id]
   if(multi&&codes.length<2)return
   const names=new Map()
   let preview=''
   const current=city==='bj'&&(multi?full()&&!!data.latest:paid)
   const scope=city==='sh'?'sh-history':current?'bj-current':'bj-history'
   const end=current?'2026-10':city==='sh'?data.end:'2025-12'
   const start=period===4?data.windows[4][0]:monthShift(end,1-data.windows[period][2])
   for(const code of codes){
     const h=region?null:lookup(code)
     const same=multi&&h&&codes.some(id=>id!==code&&lookup(id)?.[3]===h[3])
     const name=region?cityLabel(code):multi?(same?h[1]+' · '+h[2]+' · '+h[3]:h[3]):selection.community
     names.set(region?'d:'+code:code,name)
   }
   if(multi)preview=Array.from(names.values()).join('、')+' 将按相同月份对比。'
   else{
     const samples=sales.filter(t=>t.sale_date.slice(0,7)>=start&&t.sale_date.slice(0,7)<=end)
     const months=new Set(samples.map(r=>r.sale_date.slice(0,7))).size
     preview=`在当前可见区间，${fmt(samples.length)} 笔成交分布在 ${months} 个月。`+
       (samples.length<6||months<3?'本期样本有限，可先核对具体房源。':'开通会员可核对具体房源的报价。')
   }
   const member=user.is_admin===true||(user.tier==='paid'&&Date.parse(user.expires_at)>Date.now())
   const receipt=current&&!multi&&!unmetered(user)&&typeof communityReceipt==='string'?communityReceipt:null
   insights.open({names,preview,period,start,end,scope,receipt,member,district:region,signed:signed(),
     rows:multi?null:sales,room,size,label:id=>lookup(id)?.[3],profile:()=>profile})
 }
 function back(){go(prior===2?2:prior,'',true)}
 const actions={
   insight:showInsights,
   bjCity:()=>{if(city!=='bj'){city='bj';district='全市';filter=query=''}go(1)},
   retry:()=>sub==='detail'&&selection?(city==='bj'?openCommunity(selection,true):openHome(selection.id)):render(),
   market:()=>{if(city!=='bj'){city='bj';district='全市';filter=query=''}go(1,'market')},macro:()=>go(1,'macro'),directory:()=>go(2,'directory'),
   loan:()=>openBudget(),plans:()=>budgetList(),login:openAccessDialog,logout:()=>logout(),
   contact,guide:()=>$('openGuide').click(),back,more:()=>{limit+=30;list()},
   clean:()=>{save(city+'-recent',[]);mine()},
   records:()=>($('zOverview')||$('zRecords'))?.scrollIntoView({block:'start'}),
   history:()=>{showHistory=!showHistory;month=room=size='';order=0;drawHome()},
   advanced:()=>{document.querySelector('.detail-header').scrollIntoView({block:'start'});window.dispatchEvent(new Event('resize'))},
   favorite:()=>{
      const id=selection.id,f=favorites(),remove=f.includes(id)
      save(city+'-favorites',remove?f.filter(k=>k!==id):[id,...f].slice(0,150))
      detail.querySelector('[data-action="favorite"]').textContent=remove?'♡ 收藏':'♥ 已收藏'
      toast(remove?'已取消收藏':'已收藏到「我的」')
   },
   unlock:()=>requestLatest(currentSelection),
   allMonths:()=>{month='';records()}
 }
 function clicked(e){
   const b=e.target.closest('button')
   if(!b||b.closest('.zh-macro'))return
   const d=b.dataset
   if(d.tab!==undefined)return go(+d.tab)
   if(d.action)return actions[d.action]?.()
   if(d.home)return openHome(d.home)
   if(d.add)return add(d.add,+d.kind)
   if(d.region){district=d.region;cityPage();window.scrollTo(0,0);return}
   if(d.sort!==undefined){regionReverse=+d.sort===regionSort?!regionReverse:false;regionSort=+d.sort;return cityPage()}
   if(d.mode!==undefined){mode=+d.mode;limit=30;return browse()}
   if(d.board!==undefined){board=+d.board;side=0;return browse()}
   if(d.side!==undefined){side=+d.side;return browse()}
   if(d.personal!==undefined){personal=+d.personal;return mine()}
   if(d.compare!==undefined){compareMode=+d.compare;return render()}
   if(d.period!==undefined){
     period=+d.period;month=''
     if(sub==='detail')return drawHome()
     if(tab===1)return cityPage()
     if(tab===3)return render()
   }
 }
 function changed(e){
   const key=e.target.dataset.change,value=e.target.value
   if(!key)return
   if(key==='city'){
     if(value===city)return
     city=value;district='全市';query=filter='';limit=30;data=cache[city]
     return go(tab)
   }
   if(sub==='detail'){
     if(key==='size')size=value
     if(key==='room')room=value
     if(key==='order')order=+value
     return drawHome()
   }
   if(key==='filter')filter=value
   if(key==='period')period=+value
   if(key==='top')top=+value
   if(key==='sort')sort=+value
   limit=30;browse()
 }
 for(const host of [header,page,detail]){
   host.addEventListener('click',clicked)
   host.addEventListener('change',changed)
 }
 window.Zh={beginDetail,renderDetail,clearDetail,accountChanged,search,inMarket}
 session=identity();hadUnlimited=unmetered(user);hadMetered=metered(user)
 $('closeCommunity').onclick=back
 document.body.classList.add('zh-web')
 header.hidden=false
 window.addEventListener('popstate',onRoute)
 onRoute()
}
