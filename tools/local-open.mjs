// Shared by the tools that open the local page (golden, perf-frame, shot): every request to the local server needs
// the install secret or a web session (lib/local-auth.js). The server under `url` was started with HOME `home`; its
// install secret (<home>/.claude-terrarium/local-secret) buys a web-session cookie at /open, which is set in the
// driven Chrome before the page is opened.
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { readSecret, HEADER, COOKIE } = require('../lib/local-auth.js')

// The cookie as DevTools' Network.setCookie takes it, or null for a server from before SEC-12 (no /open: 404), e.g.
// the base checkout of a perf comparison.
export async function localCookie(url, home = os.homedir()) {
  const u = new URL(url)
  const secret = readSecret(path.join(home, '.claude-terrarium'))
  const res = await new Promise((resolve, reject) => {
    const headers = { host: u.host, ...(secret ? { [HEADER]: secret } : {}) }
    const r = http.request({ host: '127.0.0.1', port: u.port || 80, path: '/open', headers }, resolve)
    r.on('error', reject)
    r.end()
  })
  res.resume()
  if (res.statusCode === 404) return null
  if (!secret) throw new Error(`no install secret under ${home}/.claude-terrarium: pass --home <the HOME the server runs with>`)
  const set = [].concat(res.headers['set-cookie'] || []).find(c => c.startsWith(COOKIE + '='))
  if (res.statusCode !== 302 || !set) throw new Error(`${u.origin}/open refused the install secret (${res.statusCode})`)
  return { name: COOKIE, value: set.slice(COOKIE.length + 1).split(';')[0], url: u.origin, path: '/', httpOnly: true, sameSite: 'Strict' }
}

// Sets the cookie in the page's browser (p from cdp.mjs page()) before it opens the page.
export async function openLocal(p, url, home) {
  const c = await localCookie(url, home)
  if (!c) return
  const r = await p.send('Network.setCookie', c)
  if (r.error || (r.result && r.result.success === false)) throw new Error('Chrome did not take the cookie: ' + JSON.stringify(r.error || r.result))
}
