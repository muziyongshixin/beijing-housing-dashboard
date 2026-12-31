function edgeSlope(h0, h1, d0, d1) {
  let s = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
  if (s * d0 <= 0) return 0;
  if (d0 * d1 < 0 && Math.abs(s) > 3 * Math.abs(d0)) return 3 * d0;
  return s;
}

function trace(ctx, points) {
  const n = points.length;
  if (!n) return;
  ctx.moveTo(points[0].x, points[0].y);
  if (n === 1) return;

  const h = [],
    d = [],
    m = new Array(n);
  for (let i = 0; i < n - 1; i++) {
    h[i] = points[i + 1].x - points[i].x;
    d[i] = (points[i + 1].y - points[i].y) / h[i];
  }

  if (n === 2) {
    m[0] = m[1] = d[0];
  } else {
    m[0] = edgeSlope(h[0], h[1], d[0], d[1]);
    m[n - 1] = edgeSlope(h[n - 2], h[n - 3], d[n - 2], d[n - 3]);
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) {
        m[i] = 0;
      } else {
        const w1 = 2 * h[i] + h[i - 1];
        const w2 = h[i] + 2 * h[i - 1];
        m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
      }
    }
  }

  for (let i = 0; i < n - 1; i++) {
    const a = points[i],
      b = points[i + 1],
      t = h[i] / 3;
    ctx.bezierCurveTo(a.x + t, a.y + m[i] * t, b.x - t, b.y - m[i + 1] * t, b.x, b.y);
  }
}

module.exports = trace;
