#!/usr/bin/env node
/**
 * Real-browser test of the Petiht Studio page in a stub host. Builds test/index.html,
 * serves it on loopback, opens it in headless Chrome or Edge (DevTools protocol, Node 22's
 * built-in WebSocket, no npm dependency) in a 600 px tall dashboard shell, and checks:
 *   1. no section is clipped, and the page's scroll container really scrolls
 *      (Dokiman Desk's layout bug), and the last gallery tile is visible after scrolling;
 *   2. the Make button is Haiti red with white text, the credits badge yellow with dark text;
 *   3. every visible text has contrast >= 4.5:1 against its real background;
 *   4. no purple, violet or magenta in any computed color on the page;
 *   5. every form control and button has an accessible name;
 *   6. keyboard: Tab puts a visible 3 px focus ring on the focused control;
 *   7. the command bar: typing "a 10 second video of my shop" shows "Video · 10 s",
 *      Enter opens the Video panel, with 10 s chosen.
 * Exit 0 on pass, 1 on failure. Run: npm run test:layout (in ui/).
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const here = fileURLToPath(new URL('.', import.meta.url))
const out = join(here, '.harness')
await build({ configFile: join(here, 'vite.harness.config.ts') })

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((req, res) => {
  const path = normalize(join(out, decodeURIComponent((req.url ?? '/').split('?')[0]).replace(/^\/+$/, 'index.html')))
  if (!path.startsWith(out) || !existsSync(path)) return void res.writeHead(404).end()
  res.writeHead(200, { 'Content-Type': types[extname(path)] ?? 'application/octet-stream' }).end(readFileSync(path))
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const url = `http://127.0.0.1:${server.address().port}/index.html`

const BROWSERS = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium']
const exe = BROWSERS.find((p) => existsSync(p))
if (!exe) {
  console.error('layout test: no Chrome or Edge found')
  process.exit(1)
}
const port = 9400 + Math.floor(Math.random() * 400)
const profile = mkdtempSync(join(tmpdir(), 'ps-layout-'))
// --disable-lcd-text: grayscale text anti-aliasing, so a screenshot has no colored sub-pixel fringes.
const browser = spawn(exe, ['--headless=new', '--disable-lcd-text', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let targets
for (let i = 0; i < 50 && !targets; i++) {
  await sleep(200)
  targets = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => undefined)
}
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl)
await new Promise((r) => ws.addEventListener('open', r, { once: true }))
let id = 0
const pending = new Map()
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data)
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m)
    pending.delete(m.id)
  }
})
const send = (method, params = {}) => new Promise((res) => (pending.set(++id, res), ws.send(JSON.stringify({ id, method, params }))))
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'evaluate failed')
  return r.result.result.value
}
const key = async (k, code, keyCode) => {
  // Enter needs its text ("\r") for the browser to submit the form, as a real key press does.
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: keyCode, ...(k === 'Enter' ? { text: '\r' } : {}) })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode })
}

// Helpers that run in the page.
const PAGE_HELPERS = `
  const rgb = (s) => { const m = s.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 } }
  const lum = ({ r, g, b }) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c && c.a > 0.5) return c } return { r: 11, g: 13, b: 16, a: 1 } }
  const hue = ({ r, g, b }) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d === 0) return { h: 0, s: 0, l: mx }; let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; const l = (mx + mn) / 2; return { h, s: d / (1 - Math.abs(2 * l - 1)), l } }
  const purple = (c) => { if (!c || c.a === 0) return false; const { h, s, l } = hue(c); return h >= 255 && h <= 335 && s > 0.25 && l > 0.08 && l < 0.95 }
  const visible = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05 }
`

let failed = false
const check = (ok, what) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`)
  if (!ok) failed = true
}

try {
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url })
  let ready = false
  for (let i = 0; i < 50 && !ready; i++) {
    await sleep(200)
    ready = await evaluate(`!!document.querySelector('[data-testid="ps-scroll"]') && document.querySelectorAll('[data-testid="tile"]').length === 8 && !!document.querySelector('[data-testid="credits-badge"]')?.textContent.includes('479')`)
  }
  if (!ready) throw new Error('the page did not render header, gallery and panel')

  // 1. Layout.
  const L = await evaluate(`(() => {
    const scroll = document.querySelector('[data-testid="ps-scroll"]')
    const sections = [...scroll.querySelectorAll(':scope > section')].map((s) => ({ name: s.dataset.testid || s.id, clientHeight: s.clientHeight, scrollHeight: s.scrollHeight }))
    const before = { clientHeight: scroll.clientHeight, scrollHeight: scroll.scrollHeight, scrollWidth: scroll.scrollWidth, clientWidth: scroll.clientWidth }
    scroll.scrollTop = scroll.scrollHeight
    const box = scroll.getBoundingClientRect()
    const tiles = scroll.querySelectorAll('[data-testid="tile"]')
    const last = tiles[tiles.length - 1].getBoundingClientRect()
    return { sections, before, scrollTop: scroll.scrollTop, boxTop: box.top, boxBottom: box.bottom, lastTop: last.top, lastBottom: last.bottom }
  })()`)
  for (const s of L.sections) check(s.scrollHeight <= s.clientHeight + 1, `section "${s.name}" not clipped (content ${s.scrollHeight}px, shown ${s.clientHeight}px)`)
  check(L.sections.length >= 4, `command bar, panel, jobs and gallery rendered (${L.sections.length} sections)`)
  check(L.before.scrollHeight > L.before.clientHeight, `scroll container has more content than the shell (${L.before.scrollHeight}px > ${L.before.clientHeight}px)`)
  check(L.scrollTop > 0, `scroll container scrolls (scrollTop ${L.scrollTop}px)`)
  check(L.before.scrollWidth <= L.before.clientWidth + 1, `no horizontal overflow (${L.before.scrollWidth}px in ${L.before.clientWidth}px)`)
  check(L.lastTop >= L.boxTop - 1 && L.lastBottom <= L.boxBottom + 1, `last gallery tile visible after scrolling (${Math.round(L.lastTop)}-${Math.round(L.lastBottom)} in ${Math.round(L.boxTop)}-${Math.round(L.boxBottom)})`)
  await evaluate(`document.querySelector('[data-testid="ps-scroll"]').scrollTop = 0`)

  // 2. Brand colors, 3. contrast, 4. no purple, 5. names.
  const A = await evaluate(`(() => { ${PAGE_HELPERS}
    const make = document.querySelector('[data-testid="bar-make"]'), badge = document.querySelector('[data-testid="credits-badge"]')
    const mk = getComputedStyle(make), bd = getComputedStyle(badge)
    const low = []
    for (const el of document.querySelectorAll('.ps-root *')) {
      if (!visible(el) || el.closest('[disabled], [aria-disabled="true"]')) continue
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
      if (!own) continue
      const r = ratio(rgb(getComputedStyle(el).color), bgOf(el))
      if (r < 4.5) low.push(el.tagName + ' "' + el.textContent.trim().slice(0, 30) + '" ' + r.toFixed(2))
    }
    const purples = []
    for (const el of document.querySelectorAll('.ps-root, .ps-root *')) {
      const cs = getComputedStyle(el)
      for (const p of ['color', 'backgroundColor', 'borderTopColor', 'borderLeftColor', 'outlineColor', 'fill', 'stroke']) {
        if (purple(rgb(cs[p] || ''))) purples.push(el.tagName + '.' + p + '=' + cs[p])
      }
    }
    const unnamed = []
    for (const el of document.querySelectorAll('.ps-root input:not([type=hidden]):not([hidden]), .ps-root select, .ps-root textarea, .ps-root button, .ps-root [role=button], .ps-root [role=radio]')) {
      if (el.hidden || el.type === 'file') continue
      const named = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || (el.id && document.querySelector('label[for="' + el.id + '"]')) || el.closest('label') || el.textContent.trim()
      if (!named) unnamed.push(el.outerHTML.slice(0, 80))
    }
    return {
      makeBg: mk.backgroundColor, makeFg: mk.color, makeRatio: ratio(rgb(mk.color), rgb(mk.backgroundColor)),
      badgeBg: bd.backgroundColor, badgeRatio: ratio(rgb(bd.color), rgb(bd.backgroundColor)),
      low, purples, unnamed,
    }
  })()`)
  check(A.makeBg === 'rgb(210, 16, 52)' && A.makeFg === 'rgb(255, 255, 255)', `Make button is Haiti red #D21034 with white text (${A.makeBg}, ${A.makeFg})`)
  check(A.makeRatio >= 4.5, `Make button contrast ${A.makeRatio.toFixed(2)}:1 >= 4.5`)
  check(A.badgeBg === 'rgb(245, 197, 24)' && A.badgeRatio >= 4.5, `credits badge yellow #F5C518, contrast ${A.badgeRatio.toFixed(2)}:1`)
  check(A.low.length === 0, `every visible text >= 4.5:1 (${A.low.length} below${A.low.length ? ': ' + A.low.slice(0, 5).join('; ') : ''})`)
  check(A.purples.length === 0, `no purple in any computed color (${A.purples.slice(0, 5).join('; ') || 'none'})`)
  check(A.unnamed.length === 0, `every control has an accessible name (${A.unnamed.slice(0, 3).join(' | ') || 'all named'})`)
  // Icons must stay visible on their chip (a yellow icon on the yellow selected chip vanished once).
  const icons = await evaluate(`(() => { ${PAGE_HELPERS}
    return [...document.querySelectorAll('.ps-chip')].map((c) => { const s = c.querySelector('svg'); if (!s) return 99; return ratio(rgb(getComputedStyle(s).color), bgOf(c)) }).filter((r) => r < 3)
  })()`)
  check(icons.length === 0, `chip icons contrast >= 3:1 with their chip (${icons.length} below)`)

  // 6. Keyboard focus ring.
  await evaluate(`document.body.focus()`)
  await key('Tab', 'Tab', 9)
  await key('Tab', 'Tab', 9)
  const F = await evaluate(`(() => { const el = document.activeElement; const cs = getComputedStyle(el); return { tag: el.tagName, text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 20), style: cs.outlineStyle, width: cs.outlineWidth, color: cs.outlineColor } })()`)
  check(F.style === 'solid' && F.width === '3px', `Tab shows a 3 px focus ring on ${F.tag} "${F.text}" (${F.style} ${F.width} ${F.color})`)

  // 7. Command bar.
  await evaluate(`document.getElementById('ps-bar').focus()`)
  await send('Input.insertText', { text: 'a 10 second video of my shop' })
  let picked = ''
  for (let i = 0; i < 20 && !picked.includes('Video'); i++) {
    await sleep(100)
    picked = await evaluate(`document.querySelector('[data-testid="bar-picked"]').textContent`)
  }
  check(picked.includes('Tool picked:') && picked.includes('Video') && picked.includes('10 s'), `command bar shows the picked tool ("${picked.trim().slice(0, 60)}")`)
  await key('Enter', 'Enter', 13)
  let panel = null
  for (let i = 0; i < 20 && !panel; i++) {
    await sleep(100)
    panel = await evaluate(`(() => { const p = document.querySelector('[data-testid="panel-video"]'); if (!p) return null; const r = [...p.querySelectorAll('[role=radio][aria-checked=true]')].map((b) => b.textContent); return { checked: r, prompt: p.querySelector('textarea').value } })()`)
  }
  check(!!panel, 'Enter in the command bar opens the Video panel')
  check(!!panel && panel.checked.includes('10 s') && panel.prompt === 'a 10 second video of my shop', `Video panel has 10 s chosen and the text as prompt (${JSON.stringify(panel)})`)
  const price = await evaluate(`(async () => { for (let i = 0; i < 20; i++) { const t = document.querySelector('[data-testid="panel-video"] [data-testid="price-card"]')?.textContent || ''; if (t.includes('57')) return t; await new Promise((r) => setTimeout(r, 100)) } return '' })()`)
  check(price.includes('57 credits'), `Video panel shows the price from the API ("${price.slice(0, 50)}")`)
  if (process.env.PS_SHOT) {
    // Optional: a picture of the stub-host page (docs/img), not of Kiro Crew itself.
    const { writeFileSync } = await import('node:fs')
    await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 1500, deviceScaleFactor: 1, mobile: false })
    await evaluate(`document.getElementById('shell').style.height = '1500px'; document.activeElement.blur(); document.querySelector('[data-testid="ps-scroll"]').scrollTop = 0`)
    await sleep(500)
    const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1200, height: 1500, scale: 1 } })
    writeFileSync(process.env.PS_SHOT, Buffer.from(shot.result.data, 'base64'))
    console.log(`screenshot: ${process.env.PS_SHOT}`)
  }
} catch (e) {
  console.log(`FAIL ${e.message}`)
  failed = true
} finally {
  ws.close()
  browser.kill()
  server.close()
  await sleep(300)
  try {
    rmSync(profile, { recursive: true, force: true })
  } catch {
    /* the browser may still hold it for a moment */
  }
}
console.log(failed ? 'layout test: FAILED' : 'layout test: passed')
process.exit(failed ? 1 : 0)
