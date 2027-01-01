// All inputs are public statistics, independent of transaction entitlements.
// Build with esbuild static/macro/index.js --bundle --minify --charset=utf8 --format=iife --outfile=static/zh-macro.js
const spark = require('./chart');
const { paint, indexAt } = require('./miniapp/chart');
const national = require('./miniapp/national');
const beijing = require('./beijing');
const market = require('./miniapp/market');
const sources = require('./miniapp/national-sources');

const groups = ['新房与二手房', '货币与信贷', '人口与家庭'];
const monthly = [
  ['单月成交', '年内累计', '累计同比'],
  ['住户贷款', '货币余额', '货币同比', '剪刀差'],
];
const ranges = [12, 36, 60, 120];
const instances = new WeakMap();

function indicators({ bj, group, month, range, housing }) {
  if (bj && group === 2 && housing !== 0) return beijing.housingPlots(housing === 2);
  if (bj) return beijing.rows.filter(r => r.group === group).map(r => beijing.plot(r.index));
  if (month) return monthly[group].map((_, i) =>
    group ? market.loans(i, ranges[range]) : market.country(i));
  return national.indicators(group).map((_, i) => national.series(group, i).plot);
}

function references(plot, point) {
  if (point.legend.every(s => s.value === '—')) return [];
  if (plot.beijingHousing) return plot.sources[point.index];
  if (plot.national) {
    const refs = [sources[point.refId]];
    if (plot.series[0].name === '新建商品住宅均价') refs.push(sources['Y19-09']);
    return refs;
  }
  if (plot.annual) {
    const i = plot.source.length === 1 ? 0 : plot.isSparse ? (point.index === 4 ? 0 : 1) : point.index;
    return [['北京市统计局', plot.ref, plot.source[i]]];
  }
  if (plot.table) {
    const period = point.sourceYear + ' 年 1 至 ' + Number(point.stamp.slice(-2)) + ' 月';
    return [['国家统计局', period + '全国房地产市场基本情况', plot.source[point.index]]];
  }
  return ['L', 'M'].map(key => sources[key + point.sourceYear]);
}

function link([site, title, url], label) {
  return `<a href="${url}" target="_blank" rel="noopener noreferrer" title="${site} · ${title}">${label || site + ' · ' + title} <span aria-hidden="true">↗</span></a>`;
}

function figures(plot, point) {
  return point.legend.map((s, i) => {
    const comparative = plot.annual && (plot.delta || ['常住人口增量', '迁移及统计调整残差'].includes(s.name) || ['‰', '%'].includes(plot.unit));
    return `<div class="zm-figure">
      <div class="zm-figure-label"><i style="background:${s.color}"></i>${s.name}</div>
      <div class="zm-amount"><strong>${s.value}</strong></div>
      ${plot.isSparse || (plot.beijingHousing && i === 1) ? '' : `<div class="zm-deltas">
        <span>${plot.cumulative ? '累计同比' : comparative ? '较上年' : '同比'} <b>${s.change.yoy}</b></span>
        ${plot.annual || plot.cumulative ? '' : `<span>环比 <b>${s.change.mom}</b></span>`}
      </div>`}
    </div>`;
  }).join('');
}

function areaDetails(point) {
  return `<div class="zm-panel zm-area">
    <div class="zm-row"><strong>${point.sourceYear} 年 1 至 ${Number(point.stamp.slice(-2))} 月</strong><span>年内累计</span></div>
    <table><thead><tr><th>全国口径</th><th>面积（万㎡）</th><th>累计同比</th></tr></thead>
      <tbody>${point.table.map(([name, area, change]) => `<tr><th>${name}</th><td>${area}</td><td>${change}</td></tr>`).join('')}</tbody>
    </table>
  </div>`;
}

function controls(key, label, names, selected, order=names.map((_, i) => i)) {
  return `<div role="group" aria-label="${label}" class="zm-switch zm-${key}">${order.map(index =>
    `<button type="button" data-zm="${key}" data-value="${index}" aria-pressed="${selected === index}">${names[index]}</button>`).join('')}</div>`;
}

function marriageCard() {
  const year = beijing.marriages[0].period.slice(0, 4);
  return `<section class="zm-panel zm-marriages">
    <div class="zm-row"><strong>${year} 年结婚登记</strong><span>北京市民政局 · 年内累计</span></div>
    <div>${beijing.marriages.map(r => {
      const period = '1–' + Number(r.period.slice(-2)) + ' 月';
      return link(['北京市民政局', year+' 年 '+period+'社会服务统计季报表', r.url],
        `<small>${period}</small><b>${r.value} 万对</b>`);
    }).join('')}</div></section>`;
}

function beijingPeriod(state, plot) {
  if (state.group === 2) return `<div class="zm-row zm-period"><strong>${plot.annual ? '年度数据' : beijing.year+' 年'}</strong>
    ${controls('housing','住宅统计周期',['历年','年内累计','单月'],state.housing,beijing.hasSingle?[1,2,0]:[1,0])}</div>`;
  const year = plot.labels.at(-1);
  return `<div class="zm-row zm-coverage"><strong>${plot.isSparse?'抽样与普查':'年度统计'} · 截至 ${year} 年</strong>
    <span>${state.group === 0 ? '人口按年发布' : '结婚登记另有季报'}</span></div>`;
}

function metricButton(plot, i, selected) {
  const last = market.focus(plot, plot.labels.length - 1).legend[0];
  return `<button type="button" data-zm="metric" data-value="${i}" class="zm-metric" aria-pressed="${selected === i}">
    <span>${last.name}</span>${spark(plot)}<span class="zm-latest">${last.value}${plot.unit}</span>
  </button>`;
}

function panel(state, rows, plot) {
  const { bj, month, group, metric } = state;
  if (month && group === 0) return `<div class="zm-cumulative"></div>
    <div class="zm-hint">新建商品房含非住宅。二手房统计网签面积，空白表示缺少可比数据。</div>`;
  if (month) return `<div class="zm-panel zm-credit"><strong>信贷口径</strong>
    <div class="zm-hint">${plot.notes}</div><div class="zm-papers"></div></div>`;
  const end = plot.labels[plot.labels.length - 1];
  return `<div class="zm-row zm-list-title"><strong>${bj ? beijing.groups[group] : '切换指标'}</strong>
      <span class="zm-list-period">${bj ? '' : '近 10 年走势 · ' + end + ' 年数值'}</span>
    </div>
    <div class="zm-panel zm-metrics">${rows.map((r, i) => metricButton(r, i, metric)).join('')}</div>
    ${bj ? `<div class="zm-hint">北京市统计局 · ${plot.ref}。${group===0?'2026 年版年鉴收录至 2025 年。':''}${plot.notes}</div>` : ''}
    ${!bj && group === 0 ? '<div class="zm-hint">二手房网签面积已收录 2023–2025 年，早期缺少同口径数据。查看本年成交请切到「月度」。</div>' : ''}
    ${!bj && group === 2 ? `<div class="zm-panel zm-papers">${link(sources.A2025,'全国统计公报')}${link(sources.H2025,'金融机构贷款投向统计报告')}</div>` : ''}`;
}

function mount(container, mode = 'national') {
  instances.get(container)?.();
  const root = document.createElement('div');
  root.className = mode === 'beijing' ? 'zh-macro zm-beijing' : 'zh-macro';
  container.replaceChildren(root);
  const query = selector => root.querySelector(selector);
  const bj = mode === 'beijing';
  const state = { bj, group: bj ? 2 : 0, month: false, range: 0, metric: bj ? 2 : 0, housing:1 };
  let plot, rows, period, graph, resize;
  let drag = false;

  function renderChart() {
    if (graph.clientWidth && graph.clientHeight) {
      paint(query('canvas'), graph.clientWidth, graph.clientHeight, window.devicePixelRatio, plot, period);
    }
  }

  function focus(index) {
    period = Math.max(0, Math.min(index, plot.labels.length - 1));
    const point = market.focus(plot, period);
    if (state.bj) {
      query('.zm-list-period').textContent = point.stamp + ' · 点指标切换';
      root.querySelectorAll('.zm-latest').forEach((el, i) => {
        const r = rows[i];
        const v = r.series[0].data[period];
        el.textContent = v == null ? '—' : market.fmt(v, r.digits) + r.unit;
      });
    }
    query('.zm-stamp').textContent = point.stamp;
    query('[data-zm="prev"]').disabled = period === 0;
    query('[data-zm="next"]').disabled = period === plot.labels.length - 1;
    query('.zm-figures').innerHTML = figures(plot, point);
    const refs = references(plot, point);
    const full = refs.length ? refs.map(r => link(r)).join('') : '该期未收录同口径数据';
    query('.zm-references').innerHTML = full;
    if (plot.table) query('.zm-cumulative').innerHTML = areaDetails(point);
    if (state.month && state.group === 1) {
      query('.zm-papers').innerHTML = full;
    } else {
      const label = state.bj ? '统计来源' : plot.annual ? '原表与来源' : '公报原文';
      query('.zm-source').innerHTML = refs.length ? link(refs[0], label) : '该年未收录';
    }
    graph.setAttribute('aria-valuenow', period);
    graph.setAttribute('aria-valuetext', point.stamp + ' ' + point.legend.map(s => s.name + ' ' + s.value + plot.unit).join('，'));
    renderChart();
  }

  function render(keepTime = false) {
    resize?.disconnect();
    const { bj, month, group, metric, range } = state;
    rows = indicators(state);
    const oldTime = keepTime ? plot.labels[period] : null;
    plot = rows[metric];
    const end = plot.labels.length - 1;
    const previous = plot.labels.indexOf(oldTime);
    period = previous >= 0 && plot.series.some(s => Number.isFinite(s.data[previous])) ? previous : end;
    const title = month ? (group ? '信贷月度走势' : plot.labels[0].slice(0, 4) + ' 年成交') : plot.labels[0] + '–' + plot.labels[end] + ' 年';
    root.innerHTML = `
      <div class="zm-toolbar">
        ${controls('group', '指标分类', bj ? beijing.groups : groups, group, bj ? [2,0,1] : undefined)}
        ${bj ? beijingPeriod(state, plot) : `<div class="zm-row zm-period"><strong>${title}</strong>
          ${group < 2 ? controls('frequency', '数据频率', ['近 10 年', '月度'], Number(month)) : '<span>近 10 个完整年度</span>'}
        </div>`}
        ${month && group === 1 ? controls('range', '月度区间', ranges.map(n => '近 ' + n / 12 + ' 年'), range) : ''}
      </div>
      <div class="zm-layout">
        <div class="zm-primary">
          <div class="zm-panel zm-main">
            <div class="zm-row zm-nav">
              <div class="zm-steps">
                <button type="button" data-zm="prev" aria-label="上一期">‹</button>
                <strong class="zm-stamp"></strong>
                <button type="button" data-zm="next" aria-label="下一期">›</button>
                <span>${plot.unit}</span>
              </div>
              <button type="button" data-zm="info" aria-haspopup="dialog">ⓘ 口径</button>
            </div>
            <div class="zm-figures" aria-live="polite"></div>
            <div class="zm-chart" role="slider" tabindex="0" aria-label="选择统计时间，使用左右方向键切换" aria-valuemin="0" aria-valuemax="${end}"><canvas></canvas><div class="zm-tooltip" hidden></div></div>
            <div class="zm-row zm-caption"><span>${plot.caption}</span><span class="zm-source">拖动查看各月</span></div>
            ${month ? controls('metric', '切换指标', monthly[group], metric) : ''}
          </div>
          ${plot.national ? `<div class="zm-hint">${plot.notes}</div>` : ''}
          ${bj && group===1 ? marriageCard() : ''}
        </div>
        <div class="zm-side">${panel(state, rows, plot)}</div>
      </div>
      <dialog class="zm-dialog" aria-label="统计口径">
        <div class="zm-row"><strong>统计口径</strong><button data-zm="close" type="button" aria-label="关闭">×</button></div>
        <p>${plot.notes}</p><div class="zm-references"></div>
      </dialog>`;
    graph = query('.zm-chart');
    focus(period);
    if (window.ResizeObserver) {
      resize = new ResizeObserver(renderChart);
      resize.observe(graph);
    }
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button[data-zm]');
    if (!button || button.disabled) return;
    const key = button.dataset.zm;
    if (key === 'info') return query('.zm-dialog').showModal();
    if (key === 'close') return query('.zm-dialog').close();
    if (key === 'prev' || key === 'next') {
      focus(period + (key === 'prev' ? -1 : 1));
      return;
    }
    if (button.getAttribute('aria-pressed') === 'true') return;
    const value = Number(button.dataset.value);
    if (key === 'group') {
      state.group = value;
      if (value === 2) state.month = false;
    }
    if (key === 'frequency') state.month = !!value;
    if (key === 'metric' || key === 'range' || key === 'housing') state[key] = value;
    else state.metric = state.bj && state.group === 2 ? 2 : 0;
    render(key === 'metric' || key === 'range' || key === 'housing');
    if (event.detail === 0) query(`[data-zm="${key}"][data-value="${value}"]`).focus({ preventScroll: true });
    if (key === 'metric' && !state.month && root.getBoundingClientRect().top < -70) {
      root.scrollIntoView?.({ block: 'start' });
    }
  });

  root.addEventListener('keydown', event => {
    if (event.target !== graph) return;
    const dest = { ArrowRight: period + 1, ArrowLeft: period - 1, Home: 0, End: plot.labels.length - 1 };
    if (!Object.hasOwn(dest, event.key)) return;
    event.preventDefault();
    focus(dest[event.key]);
  });

  function pointer(event) {
    if (!graph.contains(event.target)) return;
    const x = event.clientX - graph.getBoundingClientRect().left;
    const index = indexAt(x, graph.clientWidth, plot.labels.length);
    const tip = query('.zm-tooltip');
    if (drag) {
      tip.hidden = true;
      if (period !== index) focus(index);
    } else if (event.pointerType === 'mouse') {
      const point = market.focus(plot, index);
      tip.innerHTML = `<strong>${point.stamp}</strong>` + point.legend.map(s =>
        `<div>${s.name}　${s.value}${s.value === '—' ? '' : plot.unit}</div>`).join('');
      tip.hidden = false;
      tip.style.left = Math.max(0, Math.min(x - tip.offsetWidth / 2, graph.clientWidth - tip.offsetWidth)) + 'px';
    }
  }
  root.addEventListener('pointermove', pointer);
  root.addEventListener('pointerdown', event => {
    if (!graph.contains(event.target)) return;
    drag = true;
    graph.setPointerCapture?.(event.pointerId);
    pointer(event);
  });
  root.addEventListener('pointerout', event => {
    if (graph.contains(event.target) && !graph.contains(event.relatedTarget)) query('.zm-tooltip').hidden = true;
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    root.addEventListener(type, () => { drag = false; });
  }

  render();
  function dispose() {
    resize?.disconnect();
    root.remove();
    if (instances.get(container) === dispose) instances.delete(container);
  }
  instances.set(container, dispose);
  return dispose;
}

window.ZhMacro = { mount };
