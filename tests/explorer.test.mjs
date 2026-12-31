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
