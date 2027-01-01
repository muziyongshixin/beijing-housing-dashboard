// Aggregates never authorize row reads. The server checks each request and
// private results live only in memory for the current verified session.
export const unmetered = user => user.is_admin === true ||
  (user.tier === 'paid' && user.unlimited_views === true && Date.parse(user.expires_at) > Date.now())
export const metered = user => user.tier === 'paid' && user.unlimited_views === false &&
  Date.parse(user.expires_at) > Date.now() && Number(user.remaining_views) > 0

export function memberIndexes(rpc) {
  let generation = 0
  const active = new Map(), ready = new Map()
  function reset() {
    ++generation
    ready.clear()
    active.clear()
  }
  async function load(summary, automatic) {
    const type = summary ? 'city' : 'homes'
    if (ready.has('homes')) return ready.get('homes')
    if (ready.has(type)) return ready.get(type)
    if (!active.has(type)) {
      const ticket = generation
      const task = (async () => {
        const response = await rpc(automatic ? 'housing_bj_latest' : 'housing_bj_summary', {p_section:type})
        if (ticket !== generation) throw Error('session_changed')
        if (response?.error || !response?.snapshot) throw Error(response?.error || 'snapshot_unavailable')
        const binary = atob(response.snapshot)
        const bytes = Uint8Array.from(binary, c => c.charCodeAt(0))
        const body = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')))
        const obj = await body.json()
        if (ticket !== generation) throw Error('session_changed')
        if (obj.city !== 'bj' || obj.last !== response.through || obj.last <= '2026-01-01' ||
            !obj.regions?.['全市'] || !obj.windows?.length || (!summary && !obj.homes?.length))
          throw Error('snapshot_unavailable')
        if (!summary) obj.map = new Map(obj.homes.map(h => [h[0],h]))
        obj.latest = true
        obj.revision = response.revision
        ready.set(type, obj)
        return obj
      })().finally(() => { if (ticket === generation) active.delete(type) })
      active.set(type, task)
    }
    return active.get(type)
  }
  async function trend(place, index) {
    const ticket = generation
    const r = await rpc('housing_bj_summary', {p_section:'trend', p_district:place.district,
      p_business_area:place.business_area, p_community:place.community})
    if (ticket !== generation) throw Error('session_changed')
    if (r?.through !== index.last || r?.revision !== index.revision || !r?.months ||
        !Number.isSafeInteger(r.new_count) || r.new_count < 0) throw Error('snapshot_unavailable')
    return r
  }
  return { reset, load, trend, catalog: () => ready.get('homes') }
}

export function membership(user, context, summary) {
  const signed = user.tier !== 'free'
  const member = user.tier === 'paid'
  const full = unmetered(user)
  const detail = context === 'detail', city = context === 'city', homes = context === 'homes'
  const cta = (action, label) => `<button data-action="${action}">${label} <span aria-hidden="true">›</span></button>`
  const wrap = (title, text, button = '', style = '') =>
    `<div class="z-pass ${style}"><div><strong>${title}</strong><p>${text}</p></div>${button}</div>`
  if (full) {
    if (detail) return wrap('已开通最新成交', '查看北京成交至 2026-11-09，不扣次数。', cta('unlock','重试'), 'is-current')
    return wrap('北京成交更新至 2026-11-09', homes ? '榜单统计至10月，点进小区可看11月成交。' :
      '11月仅含1至9日，统计截至10月', city ? cta('market','市场报告') : '', 'is-current')
  }
  if (metered(user)) {
    const remain = `<span data-member-quota>${Math.max(0,Math.trunc(Number(user.remaining_views)))}</span>`
    if (detail && summary?.new_count === 0) return wrap('暂无新增成交', '2026 年 1 月 2 日起暂无新记录，本次未扣次数。','','is-member')
    if (detail) return wrap(summary ? `新增 ${summary.new_count} 笔成交 · 截至 2026-11-09` : '会员可查至 2026-11-09',
      `剩余 ${remain} 次，查看走势不扣次。`, cta('unlock','查看最新逐套成交 · 1 次'),'is-member')
    if (homes) return wrap('会员榜单 · 统计至 2026 年 10 月', `剩余 ${remain} 次。看榜单和走势不扣次，逐套成交可查至 11 月 9 日。`,'','is-member')
    if (city) return wrap('北京成交更新至 2026-11-09', '全市和各区行情不扣次。11 月仅含 1 至 9 日，涨跌统计至 10 月。', cta('market','去市场分析'),'is-member')
    return wrap('北京成交更新至 2026-11-09', '行情、榜单和走势不扣次，最新逐套成交和完整报告按次查看。', cta('bjCity','看最新行情'),'is-member')
  }
  const headline = member ? '会员次数已用完' : '北京成交更新至 2026-11-09'
  const instructions = member ? '续费后兑换会员码，继续查看最新数据' : signed ? '在账号页兑换会员码，查看最新数据' :
    '登录并兑换会员码，查看最新数据'
  return wrap(headline, instructions, cta('contact', member ? '续费会员' : '购买会员'), 'is-offer')
}
