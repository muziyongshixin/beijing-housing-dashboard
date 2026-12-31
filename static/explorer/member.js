// Private statistics live only for the current verified session. The server
// re-checks non-metered access for every read, including individual homes.
export const unmetered = user => user.is_admin === true ||
  (user.tier === 'paid' && user.unlimited_views === true && Date.parse(user.expires_at) > Date.now())

export function memberIndexes(rpc) {
  let generation = 0
  const active = new Map(), ready = new Map()
  function reset() {
    ++generation
    ready.clear()
    active.clear()
  }
  async function load(summary) {
    const type = summary ? 'city' : 'homes'
    if (ready.has('homes')) return ready.get('homes')
    if (ready.has(type)) return ready.get(type)
    if (!active.has(type)) {
      const ticket = generation
      const task = (async () => {
        const response = await rpc('housing_bj_latest', {p_section:type})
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
        ready.set(type, obj)
        return obj
      })().finally(() => { if (ticket === generation) active.delete(type) })
      active.set(type, task)
    }
    return active.get(type)
  }
  return { reset, load, catalog: () => ready.get('homes') }
}

export function membership(user, context) {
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
  if (member && Number(user.remaining_views) > 0) {
    const remain = Math.max(0,Math.trunc(Number(user.remaining_views)))
    if (detail) return wrap('会员可查至 2026-11-09', `剩余 ${remain} 次，查到新成交才扣次。`, cta('unlock','查看最新 · 1 次'),'is-member')
    if (homes) return wrap('当前榜单为免费历史', `剩余 ${remain} 次，进入小区后点「查看最新」。`,'','is-member')
    return wrap('北京成交更新至 2026-11-09', city ? '下方为免费历史，进入市场分析后可查询最新报告。' :
      '进入北京小区详情或市场分析，按需查看新数据。', cta('market','去市场分析'),'is-member')
  }
  const headline = member ? '会员次数已用完' : '北京成交更新至 2026-11-09'
  const instructions = member ? '续费后兑换会员码，继续查看最新数据' : signed ? '在账号页兑换会员码，查看最新数据' :
    '登录并兑换会员码，查看最新数据'
  return wrap(headline, instructions, cta('contact', member ? '续费会员' : '购买会员'), 'is-offer')
}
