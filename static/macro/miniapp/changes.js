const isPartial = (g, i) => (g.partial && i === g.labels.length - 1) || (g.firstPartial && i === 0);
function signed(value, suffix) {
  const n = Number(value.toFixed(2));
  return (n > 0 ? '+' : '') + n + suffix;
}
function diff(now, then, unit) {
  if (!Number.isFinite(now) || !Number.isFinite(then)) return '—';
  if (unit === '%' || unit === '个百分点') return signed(now - then, ' 个百分点');
  if (unit === '‰') return signed(now - then, '‰');
  if (then <= 0 || now < 0) return '—';
  return signed(((now - then) * 100) / then, '%');
}
function changes(g, s, i) {
  const empty = { yoy: '—', mom: '—' };
  if (isPartial(g, i) || s.data[i] == null) return empty;
  const previous = (n) => {
    const k = i - n;
    if (k >= 0) return isPartial(g, k) ? null : s.data[k];
    if (!s.prior) return null;
    return s.prior[s.prior.length + k];
  };
  const v = s.data[i];
  const annualBase = s.yearBase ? s.yearBase[i] : previous(g.annual ? 1 : 12);
  if (g.annual && (s.name === '常住人口增量' || s.name === '迁移及统计调整残差')) {
    return { yoy: Number.isFinite(annualBase) ? signed(v - annualBase, ' 万人') : '—', mom: '—' };
  }
  return {
    yoy: s.official && s.official[i] != null ? signed(s.official[i], '%') : diff(v, annualBase, g.unit),
    mom: g.annual || s.breakAt===g.labels[i] ? '—' : diff(v, previous(1), g.unit),
  };
}
module.exports = { changes, diff };
