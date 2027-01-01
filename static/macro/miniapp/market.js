// qicheng-weapp 1.5.1 market.js, macro and chart helpers only.
const national = require('./national-housing');
const { changes } = require('./changes');
const previous = require('./previous');
const finance = require('./finance');
const palette = ['#69e6c4', '#ffc181', '#c5afff'];
function fmt(v, digits = 0) {
  if (v == null || !Number.isFinite(v)) return '—';
  const parts = Number(v.toFixed(digits)).toString().split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return parts.join('.');
}
function point(labels, series, unit, bar, digits, caption, notes, source) {
  return {
    labels,
    series: series.map((s, i) => Object.assign({ color: palette[i] }, s)),
    unit,
    bar,
    digits,
    caption,
    notes,
    source,
  };
}
function country(metric) {
  const cumulative = metric === 1,
    yoy = metric === 2;
  const source = national
    .map((r, i) => {
      const prev = national[i - 1];
      return Object.assign({}, r, {
        new: prev ? r.newArea - prev.newArea : null,
        used: prev && prev.usedArea != null && r.usedArea != null ? r.usedArea - prev.usedArea : null,
      });
    })
    .slice(metric === 0 ? 1 : 0);
  const series = ['new', 'used'].map((field, i) => ({
    name: i ? '二手房网签' : '新建商品房销售',
    official: cumulative ? source.map((r) => r[field + 'YoY']) : null,
    yearBase:
      i || cumulative
        ? null
        : yoy
          ? previous.growth
          : previous.area.slice(1).map((v, k) => v - previous.area[k]),
    data: source.map((r) => r[field + (cumulative ? 'Area' : yoy ? 'YoY' : '')]),
  }));
  const g = point(
    source.map((r) => '2026-' + String(r.month).padStart(2, '0')),
    series,
    yoy ? '%' : '万㎡',
    !yoy,
    yoy ? 1 : 0,
    metric === 0 ? '相邻累计差 · 二手房从 9 月起' : '二手房从 1–8 月累计值起',
    '国家统计局 · 新建商品房含非住宅，二手房按网签面积统计。单月为相邻累计值之差，可能包含修订。单月同比按两年发布面积复算，累计同比取官方可比口径。累计环比比较相邻两次累计值。缺少相邻期时保留空白。',
    source.map((r) => r.source),
  );
  g.table = source.map((r) => [
    ['新建商品房', fmt(r.newArea), fmt(r.newYoY, 1) + '%'],
    ['其中住宅', fmt(r.resArea), fmt(r.resYoY, 1) + '%'],
    ['二手房网签', fmt(r.usedArea), r.usedYoY == null ? '—' : fmt(r.usedYoY, 1) + '%'],
  ]);
  return g;
}
function loans(metric,months=12) {
  const current=finance.slice(-months);
  const field=(r,i)=>i===6?+(r[4]-r[5]).toFixed(3):i>=4?r[i]:r[i]/10000;
  const prev=finance.slice(-months-12,-months);
  const row=(r)=>r[0].replace('-','.');

  const fields = [
    [[1, '住户中长期贷款']],
    [
      [2, 'M2'],
      [3, 'M1'],
    ],
    [
      [4, 'M2 同比'],
      [5, 'M1 同比'],
    ],
    [[6, 'M2 同比 − M1 同比']],
  ][metric];
  return point(
    current.map((r) => r[0]),
    fields.map(([i, name]) => ({
      name,
      official: i === 2 || i === 3 ? current.map((r) => r[i + 2]) : null,
      breakAt:i===3?'2025-01':'',
      data: current.map(r=>field(r,i)),
      prior:prev.map(r=>field(r,i)),
    })),
    ['万亿元', '万亿元', '%', '个百分点'][metric],
    false,
    metric < 2 ? 2 : 3,
    row(current[0])+'–'+row(current[current.length-1]),
    '按人民银行月末余额复算增速，可能与官方可比同比不同。2025 年起 M1 扩大口径，修订当月不算余额环比，2025 年同比使用回溯基数。剪刀差为 M2 同比减 M1 同比。',
  );
}
const changeCache=new WeakMap();
function cachedChanges(g,s,index) {
  let perChart=changeCache.get(g);
  if(!perChart){perChart=new WeakMap();changeCache.set(g,perChart)}
  let values=perChart.get(s);
  if(!values){values=[];perChart.set(s,values)}
  if(!values[index])values[index]=changes(g,s,index);
  return values[index];
}
function focus(g, i) {
  const index = Math.max(0, Math.min(g.labels.length - 1, i));
  return {
    index,
    refId:g.refIds?.[index]||'',
    sourceYear:g.labels[index].slice(0,4),
    stamp: g.stamps?.[index] || g.labels[index].replace('-', '.') + (g.annual ? ' 年' : ''),
    incomplete: !!((g.partial && index === g.labels.length - 1) || (g.firstPartial && index === 0)),
    legend: g.series.map((s) => ({
      name: s.name,
      color: s.color,
      value: g.missingVolume && s.data[index] == null ? '无样本' : fmt(s.data[index], g.digits),
      change: cachedChanges(g, s, index),
      n: !g.bar && s.counts ? s.counts[index] : null,
    })),
    table: g.table ? g.table[index] : [],
  };
}
function spark(data,breakIndex=-1) {
  const valid = data.filter((x) => x != null);
  const min = Math.min(...valid),
    range = Math.max(...valid) - min || 1;
  const dx = 126 / (data.length - 1),
    lines = [];
  for (let i = 1; i < data.length; i++) {
    if (i===breakIndex || data[i] == null || data[i - 1] == null) continue;
    const dy = ((data[i - 1] - data[i]) * 46) / range;
    lines.push(
      'left:' +
        (i - 1) * dx +
        'rpx;top:' +
        (49 - ((data[i - 1] - min) * 46) / range) +
        'rpx;width:' +
        (Math.sqrt(dx * dx + dy * dy) + 1) +
        'rpx;transform:rotate(' +
        Math.atan2(dy, dx) +
        'rad)',
    );
  }
  return lines;
}
module.exports = {country, loans, focus, fmt, spark};
