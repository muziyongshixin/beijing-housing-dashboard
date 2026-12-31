import { test } from 'node:test'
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
  assert.match(contact.textContent, /购买 Token/)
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
  assert.match(select('#zhPage').textContent, /不扣 Token/)
  assert.deepEqual(seen, ['./data/sh-explorer.json.gz'])
})
