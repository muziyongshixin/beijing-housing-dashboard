const trace = require('./trace');
const left = 44,
  right = 9;
function indexAt(x, width, n) {
  return Math.max(0, Math.min(n - 1, Math.floor(((x - left) * n) / (width - left - right))));
}
function paint(canvas, width, height, dpr, graph, index) {
  const scale = Math.min(dpr || 2, 3);
  const resize = canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (resize || !ctx.setTransform) {
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.scale(scale, scale);
  } else {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);
  }
  ctx.globalAlpha = 1;
  const { labels, series, bar } = graph;
  const vals = [];
  series.forEach((s) =>
    s.data.forEach((v) => {
      if (v != null) vals.push(v);
    }),
  );
  ctx.font = '11px sans-serif';
  ctx.fillStyle = '#b5cad2';
  if (!vals.length) {
    ctx.textAlign = 'center';
    ctx.fillText('区间内暂无有效样本', width / 2, height / 2);
    return;
  }
  const top = 10,
    base = height - 24,
    w = width - left - right;
  const span = w / labels.length;
  let hi = Math.max(...vals),
    lo = Math.min(...vals);
  const pad = (hi - lo) * 0.12 || Math.abs(hi) * 0.05 || 1;
  hi += pad;
  lo = bar ? 0 : lo - pad;
  if (bar && !graph.annual) {
    const step = Math.pow(10, Math.floor(Math.log10(Math.max(1, hi / 3))));
    hi = Math.max(3, Math.ceil(hi / 3 / step) * step * 3);
  }
  function y(v) {
    return base - ((v - lo) / (hi - lo)) * (base - top);
  }
  function x(i) {
    return left + (i + 0.5) * span;
  }
  const format = (v) =>
    graph.national && Math.abs(v)>=1000 ? String(Math.round(v)) : graph.annual && Math.abs(v) < 10000
      ? String(+v.toFixed(2))
      : bar && Math.abs(v) < 100000
        ? String(Math.round(v))
        : Math.abs(v) >= 10000
          ? (v / 10000).toFixed(2).replace(/\.?0+$/, '') + '万'
          : Math.abs(v) >= 100 || bar
            ? String(Math.round(v))
            : String(+v.toFixed(2));
  ctx.strokeStyle = '#3b535f';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 0.7;
  ctx.setLineDash([2, 3]);
  for (let i = 0; i <= 3; i++) {
    const v = lo + ((hi - lo) * i) / 3;
    const at = y(v);
    ctx.fillText(format(v), left - 6, at);
    ctx.beginPath();
    ctx.moveTo(left, at);
    ctx.lineTo(width - right, at);
    ctx.stroke();
  }
  ctx.textBaseline = 'alphabetic';
  const steps = Math.max(1,Math.min(labels.length-1,w < 175 ? 2 : 3));
  for (let j = 0; j <= steps; j++) {
    if (graph.isSparse && j !== 0 && j !== steps) continue;
    const i = Math.round(((labels.length - 1) * j) / steps);
    ctx.textAlign = j === 0 ? 'left' : j === steps ? 'right' : 'center';
    ctx.fillText(
      graph.tickLabels?.[i] || (graph.annual ? labels[i] : labels[i].slice(2).replace('-', '.')),
      j === 0 ? left : j === steps ? width - right : x(i),
      height - 3,
    );
  }
  if (graph.isSparse) {
    ctx.textAlign = 'center';
    ctx.fillText(labels[4], x(4), height - 3);
  }
  const partial = (i) => (graph.partial && i === labels.length - 1) || (graph.firstPartial && i === 0);
  labels.forEach((_, i) => {
    if (!partial(i) && index !== i) return;
    ctx.fillStyle = index === i ? 'rgba(226,255,252,.085)' : 'rgba(255,215,143,.06)';
    ctx.fillRect(x(i) - span / 2, top - 3, span, base - top + 3);
  });
  ctx.beginPath();
  ctx.strokeStyle = '#9fb6be';
  ctx.moveTo(x(index), top - 3);
  ctx.lineTo(x(index), base);
  ctx.stroke();
  ctx.setLineDash([]);
  series.forEach((s, j) => {
    ctx.fillStyle = s.color;
    ctx.strokeStyle = s.color;
    const pts = [];
    s.data.forEach((v, i) => {
      if (v != null) pts.push({ x: x(i), y: y(v), i });
    });
    if (bar) {
      const bw = (span * 0.8) / series.length;
      for (const p of pts) {
        ctx.globalAlpha = p.i === index ? 1 : partial(p.i) ? 0.42 : 0.76;
        ctx.fillRect(p.x - span * 0.4 + j * bw, p.y, Math.max(0.55, bw * 0.9), base - p.y);
      }
      ctx.globalAlpha = 1;
      return;
    }
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    let run = [];
    function stroke() {
      if (run.length > 1) {
        ctx.beginPath();
        trace(ctx, run);
        ctx.stroke();
      }
      run = [];
    }
    for (const p of pts) {
      const prev = run[run.length - 1];
      if (prev && s.breakAt===labels[p.i]) {
        stroke();
      } else if (prev && (p.i > prev.i + 1 || partial(p.i) || partial(prev.i))) {
        stroke();
        ctx.beginPath();
        ctx.setLineDash([4, 4]);
        const mid = (prev.x + p.x) / 2;
        ctx.moveTo(prev.x, prev.y);
        ctx.bezierCurveTo(mid, prev.y, mid, p.y, p.x, p.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      run.push(p);
    }
    stroke();
    for (const p of pts) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.i === index ? 3.8 : pts.length > 36 ? 1.2 : 2, 0, 2 * Math.PI);
      ctx.fill();
      if (partial(p.i)) {
        ctx.fillStyle = '#142b36';
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = s.color;
      }
    }
  });
}
module.exports = { paint, indexAt };
