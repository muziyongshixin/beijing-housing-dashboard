import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import beijing from '../static/macro/miniapp/annual.js';
import national from '../static/macro/miniapp/national.js';
import market from '../static/macro/miniapp/market.js';

function render(mode) {
  const dom = new JSDOM('<div id="host"></div>', { runScripts: 'outside-only' });
  const { window } = dom;
  window.eval(readFileSync(new URL('../static/zh-macro.js', import.meta.url), 'utf8'));
  const host = window.document.querySelector('#host');
  const select = q => host.querySelector(q);
  const count = q => host.querySelectorAll(q).length;
  const dispose = window.ZhMacro.mount(host, mode);
  function choose(key, i) {
    const element = select('[data-zm="' + key + '"]' + (i == null ? '' : '[data-value="' + i + '"]'));
    assert.ok(element, `Missing control ${key} ${i}`);
    element.click();
  }
  const key = key => select('.zm-chart').dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles:true }));
  return { select, choose, key, host, count, dispose, window };
}

test('全国近十年 24 个指标和原表按年份联动，二手房缺口和 M1 调整保留', () => {
  const { select, choose, key, count } = render('national');
  let seen = 0;
  for (const [group, length] of [6, 7, 11].entries()) {
    choose('group', group);
    assert.equal(count('.zm-metrics button'), length);
    for (let i = 0; i < length; i++) {
      choose('metric', i);
      const { plot } = national.series(group, i);
      const last = market.focus(plot, 9).legend[0];
      assert.equal(select('.zm-amount').textContent, last.value);
      assert.equal(select('.zm-deltas b').textContent, last.change.yoy);
      assert.match(select('.zm-source a').href, /^https:\/\//);
      assert.equal(select('.zm-stamp').textContent, '2025 年');
      if (group === 0 && i === 2) {
        assert.equal(last.value, '73,685');
        key('Home');
        assert.equal(select('.zm-stamp').textContent, '2016 年');
        assert.equal(select('.zm-amount').textContent, '—');
        assert.equal(count('a'), 0);
        key('End');
      }
      if (group === 1 && i === 3) assert.equal(last.change.yoy, '+3.8%');
      if (group === 2 && i === 1) {
        for (let year = 2025; year > 2020; year--) choose('prev');
        assert.match(select('.zm-source a').title, /人口普查/);
        key('End');
      }
      seen++;
    }
  }
  assert.equal(seen, 24);
  assert.equal(count('[data-zm=frequency]'), 0);
});

test('北京 16 个指标，家庭户仅展示 2020 与 2025，切换页面时可释放实例', () => {
  const { select, choose, key, count, window, host, dispose } = render('beijing');
  assert.equal(count('[data-zm=frequency]'), 0);
  let seen = 0;
  for (const group of [0,1,2]) {
    choose('group',group);
    if (group === 2) choose('housing',0);
    const rows = beijing.rows.filter(r => r.group === group);
    assert.equal(count('.zm-metrics button'), rows.length);
    for (const [i,row] of rows.entries()) {
      choose('metric', i);
      assert.equal(select('.zm-amount').textContent + row.unit, row.latest);
      assert.match(select('.zm-source a').href, /^https:\/\//);
      if (row.isSparse) {
        choose('prev');
        assert.equal(select('.zm-amount').textContent, '—');
        assert.equal(count('.zm-source a'), 0);
        for (let year = 2024; year > 2020; year--) key('ArrowLeft');
        assert.equal(select('.zm-source a').href, row.links[0]);
        key('End');
      }
      seen++;
    }
  }
  assert.equal(seen, 16);
  const cleanup = window.ZhMacro.mount(host, 'national');
  dispose();
  assert.equal(count('.zh-macro'), 1);
  assert.equal(count('[data-zm=frequency]'), 2);
  cleanup();
  assert.equal(host.innerHTML, '');
});

test('北京住宅供需默认展示最新累计，选择时间同步两年数据、指标列表及来源',()=>{
  const { select, choose, key, count } = render('beijing');
  const value = () => select('.zm-amount').textContent;
  const stamp = () => select('.zm-stamp').textContent;
  assert.equal(stamp(), '2026 年 1–11 月');
  assert.equal(value(), '659.8');
  assert.equal(select('.zm-figure:nth-child(2) .zm-amount').textContent, '618');
  assert.equal(select('.zm-deltas').textContent.trim(), '累计同比 +6.8%');
  assert.equal(count('.zm-references a'),2);
  assert.match(select('.zm-source a').href, /20261216_4995701/);
  for(const [i,[v,yoy]] of [['420.5','-34.1%'],['346.2','-27.9%'],['659.8','+6.8%']].entries()){
    choose('metric',i);
    assert.equal(value(),v);
    assert.equal(select('.zm-deltas b').textContent,yoy);
  }
  choose('prev');
  assert.equal(stamp(),'2026 年 1–10 月');
  assert.equal(value(),'616.1');
  assert.equal(select('.zm-metrics .zm-latest').textContent,'395.1万㎡');
  assert.match(select('.zm-source a').href, /20261117/);
  key('Home');
  assert.equal(stamp(),'2026 年 1–2 月');
  assert.equal(value(),'66.4');
  key('End');
  choose('housing',2);
  assert.equal(stamp(),'2026 年 11 月');
  assert.equal(value(),'43.7');
  assert.equal(count('.zm-references a'),4);
  key('Home');
  assert.equal(stamp(),'2026 年 3 月');
  assert.equal(value(),'104.6');
  assert.equal(select('.zm-deltas span:last-child b').textContent,'—');
  choose('metric',0);
  choose('next');
  assert.equal(value(),'0');
  choose('housing',0);
  assert.equal(stamp(),'2025 年');
  assert.equal(value(),'727.8');
  choose('group',0);
  assert.match(select('.zm-coverage').textContent,/年度统计.*2025 年/);
  assert.equal(value(),'2,180');
  assert.equal(count('[data-zm=housing]'),0);
  choose('group',1);
  assert.equal(count('.zm-marriages a'),3);
  assert.match(select('.zm-marriages a:last-child').textContent,/1–9 月.*10\.8 万对/);
  assert.match(select('.zm-marriages a:last-child').href,/mzj\.beijing\.gov\.cn.*695342/);
  assert.equal(stamp(),'2025 年');
  assert.equal(value(),'154,339');
});

test('月度成交、信贷四个时间范围、口径变化及累计表与所选年份联动', () => {
  const { select, choose, key, count } = render('national');
  choose('frequency', 1);
  for (const i of [0,1,2]) {
    choose('metric', i);
    assert.equal(select('.zm-stamp').textContent, '2026.11');
    assert.match(select('.zm-cumulative').textContent, /74,689/);
    assert.equal(count('.zm-figure'), 2);
    assert.match(select('.zm-source a').href, /stats.gov.cn/);
  }
  key('Home');
  assert.equal(select('.zm-stamp').textContent, '2026.02');
  assert.equal(select('.zm-cumulative tbody tr:last-child td').textContent, '—');
  choose('group', 1);
  for (const [i,n] of [12,36,60,120].entries()) {
    choose('range', i);
    for (const m of [0,1,2,3]) {
      choose('metric', m);
      assert.equal(select('.zm-chart').getAttribute('aria-valuemax'), String(n-1));
      assert.equal(select('.zm-stamp').textContent, '2026.11');
      assert.equal(count('.zm-papers a'), 2);
      assert.match(select('.zm-papers a').title, /2026/);
    }
  }
  choose('metric', 1);
  for (let i = 0; i < 22; i++) key('ArrowLeft');
  assert.equal(select('.zm-stamp').textContent, '2025.01');
  assert.match(select('.zm-papers a').title, /2025/);
  assert.match(select('.zm-figure:nth-child(2) .zm-deltas').textContent, /同比 \+0.39%\s+环比 —/);
});
