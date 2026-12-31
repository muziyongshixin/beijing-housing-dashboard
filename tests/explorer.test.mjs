import { test } from 'node:test'
import { gunzipSync, gzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'

const asset = path => readFileSync(new URL('../docs/' + path, import.meta.url))
const tick = () => new Promise(resolve => setTimeout(resolve, 5))

function site(t, hash = '') {
  const { window: w } = new JSDOM(asset('index.html').toString(), {
    url: 'https://example.org/beijing-housing-dashboard/' + hash, runScripts: 'outside-only'
  })
  t.after(() => w.close())
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')}
  w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open')}
  const seen = []
  Object.assign(w, {
    Response, Blob, DecompressionStream, DASHBOARD_STATIC_BUILD: true,
    accessState: { tier: 'free' }, closeCommunityView() {}, scrollTo() {},
    openAccessDialog() { w.document.getElementById('accessDialog').setAttribute('open', '') },
    ResizeObserver: class { observe() {} disconnect() {} },
    async fetch(path) {
      path = path.split('?')[0]
      seen.push(path)
      return new Response(asset(path))
    }
  })
  Object.defineProperty(w.navigator, 'connection', { value: { saveData: true } })
  const select = selector => w.document.querySelector(selector)
  const tab = i => select(`#zhHeader nav [data-tab="${i}"]`).click()
  async function wait(selector) {
    for (let i = 0; i < 200 && !select(selector); i++) await tick()
    assert.ok(select(selector), 'Missing ' + selector)
    return select(selector)
  }
  for (const name of ['zh-macro.js', 'zh.js']) w.eval(asset(name).toString())
  return { w, seen, select, tab, wait }
}

test('全国、账户和登录提示不依赖小区索引，购买和页脚文案保留', async t => {
  const { w, seen, select, tab, wait } = site(t)
  assert.ok(select('.zm-chart'))
  assert.deepEqual(Array.from(w.document.querySelectorAll('#zhHeader nav button'), b => b.textContent), ['全国','城市','小区成交','对比','我的'])
  const note = '数据来源于公开渠道和模型计算，仅供学术研究和参考，不构成购房建议'
  assert.equal(w.document.body.lastElementChild.id, 'zhFoot')
  assert.equal(select('#zhFoot').textContent, note)
  assert.equal(w.document.body.textContent.split(note).length, 2)
  tab(4)
  const contact = await wait('.z-member [data-action=contact]')
  assert.match(contact.textContent, /购买会员/)
  contact.click()
  assert.ok(select('#accessDialog[open].z-contact-only #purchasePhone'))
  select('.z-menu [data-action=directory]').click()
  await wait('#zhPage [data-action=login]')
  assert.deepEqual(seen, [])
})

test('节流模式下只用城市速览即可对比行政区，进入小区后复用索引', async t => {
  const { w, seen, select, tab, wait } = site(t, '#city')
  await wait('#zPlot canvas')
  const buttons = w.document.querySelectorAll('[data-kind="1"]')
  buttons[0].click()
  buttons[1].click()
  tab(3)
  await wait('#zCompare canvas')
  assert.equal(w.document.querySelectorAll('#zCompare .z-stat').length, 2)
  assert.deepEqual(seen, ['./data/bj-city.json.gz'])
  tab(2)
  const first = await wait('[data-home]')
  assert.ok(first.textContent.length)
  select('[data-mode="1"]').click()
  const search = select('#zSearch input')
  search.value = 'syjbl'
  search.dispatchEvent(new w.Event('input', { bubbles: true }))
  assert.match(select('#zResults').textContent, /芍药居北里/)
  tab(1)
  await wait('#zPlot canvas')
  assert.deepEqual(seen, ['./data/bj-city.json.gz','./data/bj-explorer.json.gz'])
})

test('上海公开榜单可查，匿名浏览不能读取单套成交', async t => {
  const { select, wait, seen } = site(t, '?city=sh#homes')
  const first = await wait('[data-home]')
  first.click()
  await wait('#zhPage [data-action=login]')
  assert.match(select('#zhPage').textContent, /不扣次数/)
  assert.deepEqual(seen, ['./data/sh-explorer.json.gz'])
})

const admin = { tier:'admin', is_admin:true, email:'test@example.invalid', unlimited_views:true }
const basic = { tier:'registered', email:admin.email }
function signedFixture(){
  const d=JSON.parse(gunzipSync(asset('data/bj-city.json.gz')))
  d.end='2026-10'
  d.last='2026-11-09'
  d.windows[1]=['2025-11','2026-10',12]
  d.regions['全市'].months['2026-10']=[58127,68000,500,550,4,40,28,10]
  d.regions['全市'].months['2026-11']=[57800,68100,502,558,3,41,26,5]
  return {through:d.last,snapshot:gzipSync(JSON.stringify(d)).toString('base64')}
}

test('同邮箱从免费切换管理员时重新加载城市，降级后清除曲线与内存数据',async t=>{
  const {w,select,wait}=site(t,'#city')
  let count=0
  w.cloud={rpc:async(name,args)=>{
    assert.equal(name,'housing_bj_latest')
    assert.equal(args.p_section,'city')
    count++
    return signedFixture()
  }}
  await wait('.z-change')
  assert.match(select('.z-change').textContent,/2025-12/)
  w.Zh.accountChanged(basic)
  await wait('.z-change')
  w.Zh.accountChanged(admin)
  await wait('.z-pass.is-current')
  assert.equal(select('.z-account').textContent,'超级管理员')
  assert.match(select('.z-change').textContent,/2026-10/)
  select('[data-next]').click()
  assert.match(select('[data-at]').textContent,/2026.11/)
  assert.ok(!w.localStorage.length&&!w.sessionStorage.length)
  w.Zh.accountChanged(basic)
  assert.equal(select('.z-pass.is-current'),null)
  await wait('.z-change')
  assert.match(select('.z-change').textContent,/2025-12/)
  assert.doesNotMatch(select('#zPlot').textContent,/57,800/)
  w.Zh.accountChanged(admin)
  await wait('.z-pass.is-current')
  assert.equal(count,2)
})

test('退出后到达的旧请求不可覆盖免费界面，按次会员浏览行情时不自动调用付费接口',async t=>{
  const {w,select,wait,tab}=site(t,'#city')
  await wait('#zPlot')
  let finish,calls=0
  w.cloud={rpc:async()=>{calls++;return new Promise(resolve=>{finish=resolve})}}
  w.Zh.accountChanged(admin)
  w.Zh.accountChanged({tier:'free'})
  await wait('.z-pass.is-offer')
  finish(signedFixture())
  await tick()
  assert.match(select('.z-change').textContent,/2025-12/)
  w.Zh.accountChanged({...basic,tier:'paid',expires_at:new Date(Date.now()+60000).toISOString(),unlimited_views:false,remaining_views:3})
  await wait('.z-pass.is-member')
  assert.equal(select('.z-account').textContent,'会员中心')
  tab(2)
  await wait('[data-home]')
  assert.match(select('.z-pass').textContent,/剩余 3 次/)
  assert.equal(calls,1)
})

test('全国页有登录和会员说明，购买入口到微信联系方式及会员码兑换',async t=>{
  const {select,wait}=site(t)
  assert.equal(select('#zhHeader .z-account').textContent,'登录')
  assert.match(select('#zhPage .z-pass').textContent,/登录.*会员码.*查看最新数据/)
  const button=select('#zhPage .z-pass button')
  assert.match(button.textContent,/购买会员/)
  button.click()
  await wait('#accessDialog[open].z-contact-only')
  assert.match(select('#purchaseTitle').textContent,/购买会员.*查看最新数据/)
  assert.doesNotMatch(select('#accessDialog').textContent,/Token/i)
})

async function selectPair(t){
  const ui=site(t,'#city')
  const {w,tab,wait}=ui
  await wait('#zPlot canvas')
  const buttons=w.document.querySelectorAll('[data-kind="1"]')
  buttons[0].click();buttons[1].click()
  tab(3)
  await wait('#zCompare canvas')
  return ui
}

test('AI preview links to signup, authenticated comparison uses the visible period and declines late reports after logout',async t=>{
  const {w,select,wait}=await selectPair(t)
  let calls=0,finish,stopped
  w.cloud={communityInsight:async(query,signal)=>{
    calls++
    stopped=signal
    assert.equal(query.scope,'bj-history')
    assert.equal(query.receipt,null)
    assert.equal(query.period,1)
    assert.equal(query.ids.length,2)
    return new Promise(resolve=>{finish=()=>resolve({scope:query.scope,period:1,status:'ready',facts:query.ids.map(id=>({id,m:[21,11,37000,1.3]})),
      advice:{focus:'首尾单价',finding:'某私有报告',risk:'各种风险',next:'检查房源'}})})
  }}
  select('.z-ai-open').click()
  assert.ok(select('.za-preview'));assert.equal(calls,0)
  select('[data-ai=login]').click()
  assert.ok(select('#accessDialog[open]'))
  select('#accessDialog').close()
  w.Zh.accountChanged({...basic,tier:'paid',expires_at:new Date(Date.now()+60000).toISOString(),unlimited_views:false,remaining_views:1})
  await wait('#zCompare canvas')
  select('.z-ai-open').click()
  assert.equal(calls,1)
  assert.ok(select('.za-pending'))
  w.Zh.accountChanged({tier:'free'})
  finish()
  await tick()
  assert.equal(stopped.aborted,true)
  assert.equal(select('#zAiDialog'),null)
  assert.doesNotMatch(w.document.body.textContent,/某私有报告/)
})
test('AI comparison maps labels by response id, escapes text and shows statistics during fallback',async t=>{
  const {w,select,wait}=await selectPair(t)
  let status='ready'
  w.cloud={communityInsight:async q=>({status,scope:q.scope,period:q.period,facts:q.ids.slice().reverse().map(id=>({id,m:[30,10,45000,2.3,4,70]})),
    advice:status==='ready'?{focus:'首尾单价',finding:'<img src=x>',risk:'风险',next:'复核'}:null,
    model:'demo',created:'2026-11-15',cached:true,admin:false})}
  w.Zh.accountChanged({...basic,tier:'paid',expires_at:new Date(Date.now()+60000).toISOString(),unlimited_views:false,remaining_views:2})
  await wait('#zCompare canvas')
  const names=[...w.document.querySelectorAll('#zCompare .z-stat > b')].map(node=>node.textContent)
  assert.equal(names.length,2)
  select('.z-ai-open').click()
  await wait('.za-advice')
  assert.deepEqual([...w.document.querySelectorAll('.za-subject h3')].map(node=>node.textContent),['甲'+names[1],'乙'+names[0]])
  assert.equal(select('.za-advice img'),null)
  assert.match(select('.za-meta').textContent,/已保存/)
  assert.equal(select('[data-ai=refresh]'),null)
  for(const code of ['limit','sparse','unavailable']){
    status=code
    select('[data-ai=close]').click()
    select('.z-ai-open').click()
    await wait('.za-fallback')
    assert.equal(select('.za-advice'),null)
    assert.ok(select('.za-evidence'))
  }
})

test('an authorized home keeps the buyer checks when the model is unavailable. Quote inputs never enter RPC calls',async t=>{
  const {w,select,wait}=site(t,'#homes')
  const button=await wait('[data-home]')
  const catalog=JSON.parse(gunzipSync(asset('data/bj-explorer.json.gz')))
  const [id,district,business_area,community]=catalog.homes.find(x=>x[0]===button.dataset.home)
  const calls=[]
  const sales=Array.from({length:6},(_,i)=>({area:90,layout:'2室1厅',unit_price:50000,
    sale_date:'2025-0'+(i+1)+'-01',sale_price:450,listing_price:500,cycle_days:46,floor:'高楼层 (共7层)'}))
  const trend={dates:['2024-01','2024-12','2025-01','2025-12'],a:[0,null],b:[6,50000]}
  w.state={amapConfig:{configured:true}}
  w.currentSelection=null
  w.cloud={rpc:async()=>({profile:{}}),communityInsight:async q=>{
    calls.push(q)
    return {status:'unavailable',scope:'bj-history',period:1,facts:[{id,m:[6,6,50000,0,10,46,90,null,null,
      {trend,excluded:0,last:'2025-06-01'},[]]}]}
  }}
  w.Zh.accountChanged({...basic,tier:'paid',expires_at:new Date(Date.now()+60000).toISOString(),remaining_views:1})
  await wait('.z-pass.is-member')
  w.Zh.beginDetail({district,business_area,community})
  await w.Zh.renderDetail({transactions:sales},false)
  select('.z-ai-open').click()
  await wait('.hc-form')
  assert.ok(select('.za-fallback'))
  assert.equal(select('.za-advice'),null)
  assert.match(select('.hc-move').textContent,/找不到足够/)
  select('.hc-tabs [data-hc=quote]').click()
  function write(id,value){
    const el=select('[data-field='+id+']')
    el.value=value
    el.dispatchEvent(new w.Event('input',{bubbles:true}))
  }
  write('ask','512.87')
  write('bid','500.21')
  assert.match(select('.hc-offer').textContent,/512.87/)
  assert.match(select('.hc-bargain').textContent,/2.47%/)
  write('level','顶')
  assert.match(select('.hc-answer').textContent,/没有直接可比成交/)
  assert.doesNotMatch(select('.hc-answer').textContent,/比同类中位单价折算/)
  select('.hc-tabs [data-hc=visit]').click()
  assert.match(select('.hc-message').textContent,/明确顶层/)
  assert.doesNotMatch(select('.hc-message').textContent,/512.87|500.21/)
  assert.equal(calls.length,1)
  assert.doesNotMatch(JSON.stringify(calls),/512.87|500.21|顶|报价/)
  w.Zh.accountChanged({tier:'free'})
  assert.equal(select('#zAiDialog'),null)
  assert.doesNotMatch(w.document.body.textContent,/512.87|500.21/)
})
