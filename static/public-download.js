// The public site and its GitHub repository serve identical, versioned bytes.
// Only these three large, public datasets can use the repository fallback.
// Never copy query strings, user input, referrers or credentials to GitHub.
globalThis.readPublicSnapshot = async function(path, sha, primary) {
  const local = new AbortController()
  const run = () => primary(local.signal)
  if (!['liyongzhi.xyz','muziyongshixin.github.io'].includes(globalThis.location?.hostname) ||
      !/^data\/(transactions\.sqlite3|(?:bj|sh)-explorer\.json)\.gz$/.test(path) ||
      !/^[a-f0-9]{64}$/.test(sha) || !globalThis.crypto?.subtle || !Promise.any) return run()

  const other = new AbortController()
  let delay, deadline, start
  const ready = new Promise(resolve => { start = resolve; delay = setTimeout(resolve, 1250) })
  const mirror = async () => {
    await ready
    if (other.signal.aborted) throw Error('cancelled')
    deadline = setTimeout(() => other.abort(), 60000)
    const response = await fetch('https://raw.githubusercontent.com/muziyongshixin/beijing-housing-dashboard/main/docs/' + path,
      { credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', signal: other.signal })
    if (response.status !== 200) throw Error('snapshot_unavailable')
    const bytes = new Uint8Array(await response.arrayBuffer())
    const hash = await crypto.subtle.digest('SHA-256', bytes)
    if (Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('') !== sha)
      throw Error('snapshot_mismatch')
    return bytes
  }
  try {
    return await Promise.any([run().catch(error => { start(); throw error }), mirror()])
  } catch (error) {
    throw error.errors?.[0] || error
  } finally {
    clearTimeout(delay)
    clearTimeout(deadline)
    local.abort()
    other.abort()
    start()
  }
}
