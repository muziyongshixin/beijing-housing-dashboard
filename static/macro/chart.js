// The main plot uses the mini-program canvas. The compact indicator rows use
// static SVGs so only the main plot needs a canvas and a resize observer.
function spark({ labels, bar, series }) {
  const { data, breakAt } = series[0];
  const points = data.filter(Number.isFinite);
  const min = bar ? 0 : Math.min(...points);
  const range = Math.max(...points) - min || 1;
  let line = '', marks = '';
  data.forEach((v, i) => {
    if (!Number.isFinite(v)) return;
    const x = labels.length === 1 ? 32 : (i * 59 / (labels.length - 1)) + 2;
    const y = 24 - (v - min) * 22 / range;
    if (bar) {
      marks += `<rect x="${x - 2}" y="${y}" width="4.2" height="${24 - y}" rx="1" fill="#299989"/>`;
      return;
    }
    const prev = Number.isFinite(data[i - 1]) && labels[i] !== breakAt;
    line += `${prev ? 'L' : 'M'}${x} ${y}`;
    if (!prev && !Number.isFinite(data[i + 1])) {
      marks += `<circle cx="${x}" cy="${y}" r="1.4" fill="#00776b"/>`;
    }
  });
  if (line) marks += `<path d="${line}" stroke="#00776b" fill="none" stroke-width="1.25" stroke-linejoin="round"/>`;
  return `<svg viewBox="0 0 64 26" aria-hidden="true">${marks}</svg>`;
}
module.exports = spark;
