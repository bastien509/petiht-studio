#!/usr/bin/env node
/**
 * Real-browser test of the Petiht Studio page in a stub host. Builds test/index.html,
 * serves it on loopback, opens it in headless Chrome or Edge (DevTools protocol, Node 22's
 * built-in WebSocket, no npm dependency) in a 600 px tall dashboard shell, and checks:
 *   1. no section is clipped, and the page's scroll container really scrolls
 *      (Dokiman Desk's layout bug), and the last gallery tile is visible after scrolling;
 *   2. the Make button is Haiti red with white text, the credits badge yellow with dark text (Petiht's own look, the default;
 *      the Halloween look, an option in Settings, is checked in part 19);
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

import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'

const here = fileURLToPath(new URL('.', import.meta.url))

/** A real PNG file (sky over a field) to put in the file inputs, like a user's photo. */
function pngFile(path, w, h, [r1, g1, b1], [r2, g2, b2]) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c >>> 0
  })
  const crc = (buf) => {
    let c = 0xffffffff
    for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const td = Buffer.concat([Buffer.from(type), data])
    const c = Buffer.alloc(4)
    c.writeUInt32BE(crc(td))
    return Buffer.concat([len, td, c])
  }
  const rows = []
  for (let y = 0; y < h; y++) {
    const row = Buffer.alloc(1 + w * 3)
    const f = y / h
    for (let x = 0; x < w; x++) {
      const field = y > h * 0.62 + Math.sin(x / 20) * 8
      row[1 + x * 3] = field ? 46 : Math.round(r1 + (r2 - r1) * f)
      row[2 + x * 3] = field ? 125 : Math.round(g1 + (g2 - g1) * f)
      row[3 + x * 3] = field ? 79 : Math.round(b1 + (b2 - b1) * f)
    }
    rows.push(row)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]))
  return path
}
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
/** Optional (PS_SHOT_DIR): a picture of one element of the stub-host page for docs/img (fake data, not Kiro Crew). */
const shotOf = async (selector, name) => {
  const { writeFileSync: write } = await import('node:fs')
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 1700, deviceScaleFactor: 1, mobile: false })
  await evaluate(`document.getElementById('shell').style.height = '1700px'; document.activeElement?.blur?.(); document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ block: 'start' })`)
  await sleep(600)
  const r = await evaluate(`(() => { const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height } })()`)
  const pad = 12
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: Math.min(1200, r.w + 2 * pad), height: Math.min(1700, r.h + 2 * pad), scale: 1 } })
  write(join(process.env.PS_SHOT_DIR, name), Buffer.from(shot.result.data, 'base64'))
  console.log(`screenshot: ${name}`)
  await evaluate(`document.getElementById('shell').style.height = '600px'`)
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false })
  await sleep(200)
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

  // 2. Brand colors, 3. contrast, 4. no purple, 5. names. PAGE_AUDIT runs again in the Halloween look (part 19).
  const PAGE_AUDIT = `(() => { ${PAGE_HELPERS}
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
      badgeBg: bd.backgroundColor, badgeFg: bd.color, badgeBorder: bd.borderTopColor, badgeRatio: ratio(rgb(bd.color), rgb(bd.backgroundColor)),
      low, purples, unnamed,
    }
  })()`
  const A = await evaluate(PAGE_AUDIT)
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
  // Petiht's own look is the default (spec halloween-theme HW12-HW14): its palette, plain titles, no Halloween part at all.
  const LOOK = `(() => { const root = document.querySelector('.ps-root'); const h2 = document.querySelector('#ps-jobs-h'); const bar = document.querySelector('[data-testid="command-bar"]')
    const parts = ['[data-testid="ghost-particles"]', '[data-testid="haunted-scene"]', '[data-testid="header-bats"]', '.ps-logo-hat', '.ps-drip', '.ps-flourish', '.ps-h-ico', '.ps-job-thumb', '[data-testid="bar-icon"]', '.ps-chip svg[data-icon]', '.ps-logo-wrap'].filter((q) => document.querySelector(q))
    return { look: root.dataset.look, hwClass: root.classList.contains('ps-hw'), parts, page: getComputedStyle(root).backgroundColor, panel: getComputedStyle(bar).backgroundColor, border: getComputedStyle(bar).borderTopColor,
      tag: document.querySelector('.ps-head-tag').textContent, jobs: h2 && h2.textContent, h2font: h2 ? getComputedStyle(h2).fontFamily : '', title: getComputedStyle(document.querySelector('.ps-head-title')).fontFamily,
      hwCss: [...root.querySelectorAll('style')].some((x) => x.textContent.includes('.ps-hw')), words: /Summon|Haunted|haunted|tonight/.test(root.innerText + (document.getElementById('ps-bar')?.placeholder ?? '')),
      switchOn: document.querySelector('[data-testid="halloween-switch"]')?.checked ?? null } })()`
  const isPetiht = (x) => x.look === 'petiht' && !x.hwClass && x.parts.length === 0 && x.page === 'rgb(15, 18, 22)' && x.panel === 'rgb(23, 27, 33)' && x.border === 'rgb(44, 51, 61)'
    && x.tag === 'Turn your wildest ideas into creative magic.' && x.jobs === 'Making now' && !/Georgia/.test(x.h2font + x.title) && !x.hwCss && !x.words
  const D0 = await evaluate(LOOK)
  check(isPetiht(D0), `Petiht's own look by default: page #0F1216, panels #171B21, borders #2C333D, the tagline, plain titles, no Halloween part, word or style (${JSON.stringify(D0)})`)

  // 6. Keyboard focus ring.
  await evaluate(`document.body.focus()`)
  await key('Tab', 'Tab', 9)
  await key('Tab', 'Tab', 9)
  const F = await evaluate(`(() => { const el = document.activeElement; const cs = getComputedStyle(el); return { tag: el.tagName, text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 20), style: cs.outlineStyle, width: cs.outlineWidth, color: cs.outlineColor } })()`)
  check(F.style === 'solid' && F.width === '3px', `Tab shows a 3 px focus ring on ${F.tag} "${F.text}" (${F.style} ${F.width} ${F.color})`)

  // 8. Upload previews (R16), with real files set on the Restore drop zone's input.
  const files = mkdtempSync(join(tmpdir(), 'ps-files-'))
  const photos = [
    pngFile(join(files, 'grann-1962.png'), 640, 480, [126, 200, 227], [252, 233, 178]),
    pngFile(join(files, 'lakay-jakmel.png'), 480, 640, [247, 178, 103], [252, 233, 178]),
    pngFile(join(files, 'fanmi-a.png'), 600, 400, [111, 177, 252], [232, 241, 255]),
  ]
  const setFiles = async (paths) => {
    const { result } = await send('Runtime.evaluate', { expression: `document.querySelector('[data-testid="panel-restore"] [data-testid="drop-input"]')` })
    await send('DOM.setFileInputFiles', { objectId: result.result.objectId, files: paths })
  }
  const waitFor = async (expr, tries = 30) => {
    for (let i = 0; i < tries; i++) {
      const v = await evaluate(expr)
      if (v) return v
      await sleep(100)
    }
    return null
  }
  // The header has one profile menu (spec profile-menu): Settings is one of its items; signed out, the Sign in button opens it.
  const openMenu = async () => {
    await evaluate(`document.querySelector('[data-testid="ps-scroll"]').scrollTop = 0; document.querySelector('[data-testid="profile-menu"]') || document.querySelector('[data-testid="profile-btn"]').click()`)
    return waitFor(`!!document.querySelector('[data-testid="profile-menu"] [role="menu"]')`)
  }
  const openSettings = async () => {
    if (await evaluate(`!!document.getElementById('ps-settings')`)) return true
    if (await evaluate(`!!document.querySelector('[data-testid="signin-btn"]')`)) await evaluate(`document.querySelector('[data-testid="signin-btn"]').click()`)
    else { await openMenu(); await evaluate(`document.querySelector('[data-testid="menu-settings"]').click()`) }
    return waitFor(`!!document.getElementById('ps-settings')`)
  }
  const closeSettings = async () => {
    await evaluate(`document.querySelector('[data-testid="settings-close"]')?.click()`)
    return waitFor(`!document.getElementById('ps-settings')`)
  }
  await send('DOM.enable')
  await setFiles([photos[0]])
  const single = await waitFor(`(() => { ${PAGE_HELPERS}
    const z = document.querySelector('[data-testid="panel-restore"] [data-testid="drop-single"]'); if (!z) return null
    const img = z.querySelector('[data-testid="drop-thumb"]'); if (!img || !img.complete || !img.naturalWidth) return null
    const cs = getComputedStyle(img); const buttons = [...z.querySelectorAll('button')].map((b) => b.textContent.trim())
    return { fit: cs.objectFit, radius: parseFloat(cs.borderTopLeftRadius), bg: cs.backgroundColor, w: img.clientWidth, h: img.clientHeight, nw: img.naturalWidth, src: img.src.slice(0, 5),
      name: z.querySelector('[data-testid="drop-name"]').textContent, size: z.querySelector('[data-testid="drop-size"]').textContent, buttons,
      dark: lum(rgb(cs.backgroundColor)) < 0.05 }
  })()`)
  check(!!single, 'one photo: the drop zone shows its thumbnail')
  if (single) {
    check(single.fit === 'contain' && single.radius >= 8 && single.dark, `thumbnail is contained, rounded, on the dark card (${single.fit}, ${single.radius}px, ${single.bg})`)
    check(single.src === 'blob:' && single.nw === 640, `thumbnail is the chosen file itself, full sharpness (${single.src} ${single.nw}px wide in a ${single.w}×${single.h} box)`)
    check(single.name === 'grann-1962.png' && /^\d[\d.,]* (KB|MB)$/.test(single.size), `file name and size shown ("${single.name}", "${single.size}")`)
    check(single.buttons.includes('Replace') && single.buttons.includes('Remove'), `Replace and Remove buttons (${single.buttons.join(', ')})`)
  }
  if (process.env.PS_SHOT_DIR) await shotOf('[data-testid="panel-restore"]', 'stub-host-upload-single.png')
  // 2b. Header: logo, credits pill, user, Settings on one row; the uploaded photo opens big.
  const H = await evaluate(`(() => { const h = document.querySelector('[data-testid="ps-header"]'); const logo = h.querySelector('[data-testid="ps-logo"]'); const r = h.getBoundingClientRect()
    return { logo: !!logo && logo.complete && logo.naturalWidth >= 64, h: r.height, user: h.querySelector('[data-testid="profile-btn"]')?.textContent, settings: !!h.querySelector('[data-testid="profile-btn"]') } })()`)
  check(H.logo && H.settings && H.user?.includes('manmanjo') && H.h < 110, `header: Petiht logo, credit chip, profile button, compact (${JSON.stringify(H)})`)
  await evaluate(`document.querySelector('[data-testid="panel-restore"] button.ps-zoom').click()`)
  const LB = await waitFor(`(() => { const d = document.querySelector('[data-testid="lightbox"]'); const img = d && d.querySelector('[data-testid="lightbox-img"]'); return img && img.complete && img.naturalWidth ? { w: img.clientWidth, modal: d.getAttribute('aria-modal'), focus: document.activeElement.getAttribute('aria-label') } : null })()`)
  check(!!LB && LB.w > 300 && LB.modal === 'true' && LB.focus === 'Close the preview', `the chosen photo opens large (${JSON.stringify(LB)})`)
  const LBC = await evaluate(`(() => { const b = document.querySelector('[data-testid="lightbox-close"]'); const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) })()`)
  check(LBC === true, "the chosen photo's Close button is above the header and takes the click")
  await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
  check(!!(await waitFor(`!document.querySelector('[data-testid="lightbox"]')`)), 'Escape closes the large photo')
  await evaluate(`[...document.querySelectorAll('[data-testid="panel-restore"] [data-testid="drop-single"] button')].find((b) => b.textContent.trim() === 'Remove').click()`)
  const emptyAgain = await waitFor(`!document.querySelector('[data-testid="panel-restore"] [data-testid="drop-single"]') && !!document.querySelector('[data-testid="panel-restore"] .ps-drop[role="button"]')`)
  check(!!emptyAgain, 'Remove empties the drop zone')
  await setFiles(photos)
  const grid = await waitFor(`(() => {
    const z = document.querySelector('[data-testid="panel-restore"] [data-testid="drop-grid"]'); if (!z) return null
    const cells = [...z.querySelectorAll('[data-testid="drop-cell"]')]
    if (!cells.every((c) => { const i = c.querySelector('img'); return i && i.complete && i.naturalWidth > 0 })) return null
    return { count: z.querySelector('[data-testid="drop-count"]').textContent, cells: cells.length, removes: cells.map((c) => c.querySelector('button.ps-x').getAttribute('aria-label')), views: cells.map((c) => c.querySelector('button.ps-zoom')?.getAttribute('aria-label')),
      price: document.querySelector('[data-testid="panel-restore"] [data-testid="price-card"]').textContent }
  })()`)
  check(!!grid && grid.cells === 3 && grid.count === '3 photos chosen', `batch: count and a grid of 3 thumbnails (${JSON.stringify(grid && { count: grid.count, cells: grid.cells })})`)
  check(!!grid && grid.removes.join('|') === 'Remove grann-1962.png|Remove lakay-jakmel.png|Remove fanmi-a.png', `a Remove button on each thumbnail, named after its file (${grid?.removes.join(', ')})`)
  check(!!grid && grid.views.join('|') === 'View grann-1962.png larger|View lakay-jakmel.png larger|View fanmi-a.png larger', `each thumbnail opens a larger view (${grid?.views.join(', ')})`)
  check(!!grid && grid.price.includes('3 × 21 credits'), `batch price is N × Petiht's price ("${grid?.price.slice(0, 40)}")`)
  if (process.env.PS_SHOT_DIR) await shotOf('[data-testid="panel-restore"]', 'stub-host-upload-batch.png')
  await evaluate(`document.querySelector('[data-testid="panel-restore"] [aria-label="Remove lakay-jakmel.png"]').click()`)
  const after = await waitFor(`(() => { const z = document.querySelector('[data-testid="panel-restore"] [data-testid="drop-grid"]'); return z && z.querySelectorAll('[data-testid="drop-cell"]').length === 2 && z.querySelector('[data-testid="drop-count"]').textContent })()`)
  check(after === '2 photos chosen', `removing one thumbnail leaves 2 ("${after}")`)
  rmSync(files, { recursive: true, force: true })

  // 9. Gallery pictures (R14): every tile, local and Petiht, gets its picture through the loader.
  const G = await waitFor(`(async () => {
    const sc = document.querySelector('[data-testid="ps-scroll"]'); sc.scrollTop = sc.scrollHeight
    const tiles = [...document.querySelectorAll('[data-testid="tile"]')]
    const out = tiles.map((t) => { const img = t.querySelector('[data-testid="tile-img"]'); return { kind: t.dataset.kind, origin: t.dataset.origin, ok: !!img && img.complete && img.naturalWidth > 0, placeholder: !img && /No picture yet/.test(t.textContent), play: !!t.querySelector('[data-testid="play-mark"]'), label: t.querySelector('.ps-tile-media').getAttribute('aria-label') } })
    return out.filter((x) => x.ok || x.placeholder).length === tiles.length ? out : null
  })()`, 50)
  check(!!G, 'every gallery tile shows its picture or a "No picture yet" placeholder')
  if (G) {
    check(G.filter((x) => x.ok).length === 7 && G.filter((x) => x.placeholder).length === 1, `7 pictures loaded, 1 video without a poster (${G.filter((x) => x.ok).length} + ${G.filter((x) => x.placeholder).length})`)
    check(G.filter((x) => x.origin === 'petiht').every((x) => x.ok), 'Petiht gallery items have pictures too')
    check(G.filter((x) => x.kind !== 'photo').every((x) => x.play) && G.filter((x) => x.kind === 'photo').every((x) => !x.play), 'videos and episodes have a play mark, photos do not')
    check(G.every((x) => /^(Open .+ large|Play .+)$/.test(x.label)), 'every picture is a named button (open or play)')
  }
  const media = await evaluate(`({ ...window.__media })`)
  check(media['thumb:cr-0000000000000003'] === 3, `a picture still being fetched is asked again until ready (${media['thumb:cr-0000000000000003']} tries)`)
  check(Object.keys(media).every((k) => !k.startsWith('full:')), 'cards load only the small preview, not the full file')
  const before = media.creations
  await sleep(2500) // the active job polls every 900 ms in the harness
  const reloads = (await evaluate(`window.__media.creations`)) - before
  check(reloads === 0, `the gallery does not reload while the page polls a job (${reloads} reloads in 2.5 s)`)
  if (process.env.PS_SHOT_DIR) await shotOf('[data-testid="gallery"]', 'stub-host-gallery.png')
  // Card actions: hidden at rest, shown on hover and on keyboard focus.
  const tileBox = await evaluate(`(() => { const t = document.querySelector('[data-testid="tile"]'); t.scrollIntoView({ block: 'center' }); const r = t.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.width / 2 } })()`)
  const actOpacity = `Number(getComputedStyle(document.querySelector('[data-testid="tile"] .ps-actions')).opacity)`
  const rest = await evaluate(actOpacity)
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: tileBox.x, y: tileBox.y })
  await sleep(350)
  const hover = await evaluate(actOpacity)
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 })
  await evaluate(`document.querySelector('[data-testid="tile"] .ps-actions button').focus()`)
  await sleep(350)
  const focused = await evaluate(actOpacity)
  const names = await evaluate(`[...document.querySelector('[data-testid="tile"] .ps-actions').querySelectorAll('button')].map((b) => b.getAttribute('aria-label')).join(' | ')`)
  check(rest === 0 && hover === 1 && focused === 1, `card actions hidden at rest, shown on hover and focus (${rest} / ${hover} / ${focused}): ${names}`)

  // 10. Large preview (R15).
  await evaluate(`document.querySelector('[data-testid="tile"][data-kind="photo"] .ps-tile-media').click()`)
  const P = await waitFor(`(() => { const d = document.querySelector('[data-testid="preview"] [role="dialog"]'); if (!d) return null; const img = d.querySelector('[data-testid="lightbox-img"]'); if (!img || !img.complete || !img.naturalWidth) return null
    return { buttons: [...d.querySelectorAll('button')].map((b) => b.textContent.trim()), focus: document.activeElement.getAttribute('aria-label'), w: img.clientWidth, modal: d.getAttribute('aria-modal'), fit: getComputedStyle(img).objectFit } })()`)
  check(!!P, 'clicking a photo opens the large preview with the full photo')
  check(!!P && ['Download', 'Open folder', 'Close'].every((b) => P.buttons.includes(b)), `preview has Download, Open folder, Close (${P?.buttons.join(', ')})`)
  check(!!P && P.focus === 'Close the preview' && P.modal === 'true' && P.w > 400, `focus on Close, aria-modal, large picture (${P?.focus}, ${P?.w}px)`)
  // The preview is above the app header: a click in the middle of each of its buttons reaches that button.
  const PT = await evaluate(`(() => { const d = document.querySelector('[data-testid="preview"] [role="dialog"]'); const bs = [...d.querySelectorAll('.ps-lb-bar button')]
    const hidden = bs.filter((b) => { const r = b.getBoundingClientRect(); return !b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }).map((b) => b.textContent.trim() + ' under ' + (document.elementFromPoint(b.getBoundingClientRect().x + 4, b.getBoundingClientRect().y + 4)?.closest('[data-testid]')?.dataset.testid || '?'))
    const bd = getComputedStyle(document.querySelector('[data-testid="lightbox-backdrop"]')).zIndex; const h = document.querySelector('[data-testid="ps-header"]').getBoundingClientRect()
    return { buttons: bs.length, hidden, headerCovered: !document.querySelector('[data-testid="ps-header"]').contains(document.elementFromPoint(h.x + 8, h.y + 8)), bd } })()`)
  check(PT.buttons >= 3 && PT.hidden.length === 0 && PT.headerCovered, `the preview is above the header: every button in its bar takes the click (${JSON.stringify(PT)})`)
  check((await evaluate(`window.__media['full:cr-0000000000000000']`)) === 1, 'the preview loads the full file once')
  if (process.env.PS_SHOT_DIR) await shotOf('[data-testid="preview"]', 'stub-host-preview.png')
  await evaluate(`[...document.querySelectorAll('[data-testid="preview"] button')].find((b) => b.textContent.trim() === 'Open folder').click()`)
  check((await waitFor(`window.__media.openFolder === 1`)) === true, 'Open folder in the preview asks the backend to open it')
  await key('Escape', 'Escape', 27)
  const closed = await waitFor(`!document.querySelector('[data-testid="preview"]') && document.activeElement?.classList.contains('ps-tile-media') && document.activeElement.getAttribute('aria-label')`)
  check(typeof closed === 'string', `Escape closes the preview and focus returns to the card ("${closed}")`)
  // Tile 6 is the local "Market video" (with a poster).
  await evaluate(`document.querySelectorAll('[data-testid="tile"]')[5].querySelector('.ps-tile-media').click()`)
  const V = await waitFor(`(() => { const v = document.querySelector('[data-testid="preview"] [data-testid="lightbox-video"]'); return v && { controls: v.controls, autoplay: v.autoplay, src: v.src.slice(0, 11) } })()`)
  check(!!V && V.controls && V.autoplay && V.src === 'data:video/', `clicking a video opens it playing, with controls (${JSON.stringify(V)})`)
  await evaluate(`[...document.querySelectorAll('[data-testid="preview"] button')].find((b) => b.textContent.trim() === 'Close').click()`)
  check(!!(await waitFor(`!document.querySelector('[data-testid="preview"]')`)), 'Close closes the preview')
  await evaluate(`document.querySelector('[data-testid="ps-scroll"]').scrollTop = 0`)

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
    panel = await evaluate(`(() => { const p = document.querySelector('[data-testid="panel-video"]'); if (!p) return null; const r = [...p.querySelectorAll('[role=radio][aria-checked=true]')].map((b) => b.textContent); const a = p.querySelector('[data-testid="story-actions"]'); return { checked: r, prompt: a ? a.value : '' } })()`)
  }
  check(!!panel, 'Enter in the command bar opens the Video panel')
  check(!!panel && panel.checked.includes('10 s') && panel.prompt === 'a 10 second video of my shop', `Video panel has 10 s chosen and the text as prompt (${JSON.stringify(panel)})`)
  const price = await evaluate(`(async () => { for (let i = 0; i < 20; i++) { const t = document.querySelector('[data-testid="panel-video"] [data-testid="price-card"]')?.textContent || ''; if (t.includes('57')) return t; await new Promise((r) => setTimeout(r, 100)) } return '' })()`)
  check(price.includes('57 credits'), `Video panel shows the price from the API ("${price.slice(0, 50)}")`)
  // 11. The selected Video chip draws its icon (R17; the owner saw an empty spot there).
  const chip = await evaluate(`(() => { ${PAGE_HELPERS}
    const c = [...document.querySelectorAll('.ps-chip')].find((x) => x.textContent.trim() === 'Video'); const s = c.querySelector('svg'); const r = s.getBoundingClientRect()
    return { checked: c.getAttribute('aria-checked'), parts: s.querySelectorAll('path, rect, line, circle, polyline').length, w: r.width, ratio: ratio(rgb(getComputedStyle(s).color), rgb(getComputedStyle(c).backgroundColor)) }
  })()`)
  check(chip.checked === 'true' && chip.parts > 0 && chip.w >= 14 && chip.ratio >= 3, `selected Video chip shows its icon (${chip.parts} shapes, ${chip.w}px, contrast ${chip.ratio.toFixed(2)}:1)`)
  // 12. Story video (the app's Story Studio): a photo, Petiht's description, people, @Person tags.
  const { result: storyIn } = await send('Runtime.evaluate', { expression: `document.querySelector('[data-testid="story-panel"] [data-testid="drop-input"]')` })
  const storyFiles = mkdtempSync(join(tmpdir(), 'ps-story-'))
  const streetPhoto = pngFile(join(storyFiles, 'lari-jakmel.png'), 640, 480, [126, 200, 227], [252, 233, 178])
  await send('DOM.setFileInputFiles', { objectId: storyIn.result.objectId, files: [streetPhoto] })
  const ST = await waitFor(`(() => { const p = document.querySelector('[data-testid="story-panel"]'); const people = p.querySelectorAll('[data-testid="story-person"]'); if (people.length < 2) return null
    return { people: people.length, who: people[0].querySelector('textarea').value, scene: p.querySelector('textarea').value, tags: [...p.querySelectorAll('.ps-tag')].map((b) => b.textContent) } })()`)
  check(!!ST && ST.people === 2 && ST.who.startsWith('A woman') && ST.scene.includes('shop') && ST.tags.join() === '@Person1,@Person2', `Story video: Petiht's scene and 2 people from the photo, tag buttons (${JSON.stringify(ST)})`)
  await evaluate(`(() => { const a = document.querySelector('[data-testid="story-actions"]'); a.focus(); a.setSelectionRange(0, 0); [...document.querySelectorAll('[data-testid="story-panel"] .ps-tag')][1].click() })()`)
  const tagged = await waitFor(`document.querySelector('[data-testid="story-actions"]').value.startsWith('@Person2 ') && document.querySelector('[data-testid="story-actions"]').value`)
  const storyThumb = await waitFor(`(() => { const i = document.querySelector('[data-testid="story-panel"] [data-testid="drop-thumb"]'); return i && i.complete && { nw: i.naturalWidth, src: i.src.slice(0, 30) } })()`)
  check(!!storyThumb && storyThumb.nw > 0, `Story video shows the chosen photo (${JSON.stringify(storyThumb)})`)
  check(!!tagged, `a tag button writes @Person2 where the cursor is ("${String(tagged).slice(0, 40)}")`)
  const why = await evaluate(`document.querySelector('[data-testid="story-panel"] [id="story-blocked"]')?.textContent || ''`)
  check(/Person 1/.test(why), `Make explains what is missing ("${why}")`)
  if (process.env.PS_SHOT_DIR) await shotOf('[data-testid="panel-video"]', 'stub-host-story.png')
  rmSync(storyFiles, { recursive: true, force: true })
  // 13. Telenovela: series list -> series (cast with photos, episodes) -> watch -> episode script.
  await evaluate(`[...document.querySelectorAll('.ps-chip')].find((x) => x.textContent.trim() === 'Telenovela').click()`)
  const S1 = await waitFor(`(() => { const b = document.querySelector('[data-testid="tn-series-list"] button'); return b && b.textContent })()`)
  check(!!S1 && S1.includes('Lakay Grann') && S1.includes('2 characters'), `Telenovela: the series list ("${String(S1).slice(0, 60)}")`)
  await evaluate(`document.querySelector('[data-testid="tn-series-list"] button').click()`)
  const S2 = await waitFor(`(() => { const c = document.querySelectorAll('[data-testid="tn-cast"] img.ps-avatar'); const e = document.querySelectorAll('[data-testid="tn-episodes"] li'); return c.length === 2 && [...c].every((i) => i.complete && i.naturalWidth) && e.length === 2 && { cast: c.length, episodes: [...e].map((x) => x.textContent) } })()`)
  check(!!S2, `a series shows its cast with photos and its episodes (${JSON.stringify(S2)})`)
  if (process.env.PS_SHOT_DIR) await shotOf('[data-testid="panel-telenovela"]', 'stub-host-telenovela.png')
  await evaluate(`[...document.querySelectorAll('[data-testid="tn-episodes"] button')].find((b) => b.textContent.includes('Watch')).click()`)
  check(!!(await waitFor(`!!document.querySelector('[data-testid="lightbox-video"]')`)), 'a finished episode plays large')
  await evaluate(`document.querySelector('[data-testid="lightbox-close"]').click()`)
  await evaluate(`[...document.querySelectorAll('[data-testid="tn-episodes"] button')].find((b) => b.textContent.includes('Open')).click()`)
  await waitFor(`!!document.querySelector('#ps-tn-idea')`)
  await evaluate(`[...document.querySelectorAll('[data-testid="panel-telenovela"] .ps-tag')][0].click()`)
  await evaluate(`[...document.querySelectorAll('[data-testid="panel-telenovela"] button')].find((b) => b.textContent.includes('Write the episode')).click()`)
  const S3 = await waitFor(`(() => { const l = document.querySelectorAll('[data-testid="tn-lines"] li'); return l.length === 2 && { lines: [...l].map((x) => x.querySelector('select').value + ' ' + x.querySelector('textarea').value), words: document.querySelector('[data-testid="panel-telenovela"]').textContent.match(/\\d+ of \\d+ spoken words/)?.[0] } })()`)
  check(!!S3 && S3.lines[0] === '@Grann Ou an reta ankò!' && !!S3.words, `the written episode: one line per speaker, editable, word budget (${JSON.stringify(S3)})`)
  if (process.env.PS_SHOT_DIR) await shotOf('[data-testid="panel-telenovela"]', 'stub-host-episode.png')
  if (process.env.PS_SHOT_DIR) {
    // The whole page: header, command bar with the Video panel, jobs, the top of the gallery.
    const { writeFileSync: write } = await import('node:fs')
    await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 1500, deviceScaleFactor: 1, mobile: false })
    await evaluate(`document.getElementById('shell').style.height = '1500px'; document.activeElement.blur(); document.querySelector('[data-testid="ps-scroll"]').scrollTop = 0`)
    await sleep(600)
    const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1200, height: 1500, scale: 1 } })
    write(join(process.env.PS_SHOT_DIR, 'stub-host-video-panel.png'), Buffer.from(shot.result.data, 'base64'))
    console.log('screenshot: stub-host-video-panel.png')
    await evaluate(`document.getElementById('shell').style.height = '600px'`)
    await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false })
  }

  // 14. Content Crew (spec content-crew): plan cards, ONE total, one confirmation (rule 9).
  const audit = (root) => `(() => { ${PAGE_HELPERS}
    const low = [], purples = [], unnamed = []
    for (const el of document.querySelectorAll(${JSON.stringify(root)} + ' *')) {
      if (!visible(el)) continue
      const cs = getComputedStyle(el)
      for (const p of ['color', 'backgroundColor', 'borderTopColor', 'borderLeftColor', 'outlineColor', 'fill', 'stroke']) if (purple(rgb(cs[p] || ''))) purples.push(el.tagName + '.' + p)
      if (el.closest('[disabled], [aria-disabled="true"]')) continue
      if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) { const r = ratio(rgb(cs.color), bgOf(el)); if (r < 4.5) low.push(el.tagName + ' "' + el.textContent.trim().slice(0, 30) + '" ' + r.toFixed(2)) }
      if (el.matches('input:not([type=hidden]):not([type=file]), select, textarea, button')) {
        const named = el.getAttribute('aria-label') || (el.id && document.querySelector('label[for="' + el.id + '"]')) || el.closest('label') || el.textContent.trim()
        if (!named) unnamed.push(el.outerHTML.slice(0, 80))
      }
    }
    return { low, purples, unnamed }
  })()`
  const drafts0 = await waitFor(`(() => { const s = document.querySelector('[data-testid="drafts"]'); return s && { h: s.querySelector('h2').textContent, cards: s.querySelectorAll('[data-testid="draft-card"]').length, link: s.querySelector('a.ps-link')?.href } })()`)
  check(!!drafts0 && drafts0.h === 'Post drafts (1 to post)' && drafts0.cards === 2 && drafts0.link === 'https://petiht.com/posts/77', `drafts section: count to post, cards, link to the posted one (${JSON.stringify(drafts0)})`)
  await evaluate(`(() => { const b = document.getElementById('ps-bar'); b.focus(); b.select() })()`)
  await send('Input.insertText', { text: "Plan my shop's week: 3 photos and 2 short videos for Boutik Lakay" })
  const pickedPlan = await waitFor(`(() => { const t = document.querySelector('[data-testid="bar-picked"]').textContent; return t.includes('Plan') && t })()`)
  check(!!pickedPlan, `command bar picks Plan for a week request ("${String(pickedPlan).trim().slice(0, 40)}")`)
  await key('Enter', 'Enter', 13)
  const req = await waitFor(`(() => { const b = document.querySelector('[data-testid="plan-it"]'); return b && b.closest('[data-testid="panel-plan"], section').querySelector('textarea').value })()`)
  check(String(req).startsWith("Plan my shop's week"), `Enter opens the Plan panel with the request ("${String(req).slice(0, 40)}")`)
  await evaluate(`document.querySelector('[data-testid="plan-agent"]').click()`)
  const chat = await evaluate(`JSON.stringify(window.__chat?.[0] ?? null)`)
  check(chat.includes('"agent":"petiht-content-crew"') && chat.includes('Boutik Lakay'), `"Plan with the agent" opens the Content Crew chat with the request (${chat.slice(0, 80)})`)
  await evaluate(`document.querySelector('[data-testid="plan-it"]').click()`)
  const PL = await waitFor(`(() => { const cards = [...document.querySelectorAll('[data-testid="plan-card"]')]; const t = document.querySelector('[data-testid="total-card"]')?.textContent || ''
    return cards.length === 5 && t.includes('138') && { prices: cards.map((c) => c.querySelector('[data-testid="plan-card-price"]').textContent), total: t, make: document.querySelector('[data-testid="make-all"]').disabled } })()`)
  check(!!PL && PL.prices.join('|') === '8 credits|8 credits|8 credits|57 credits|57 credits', `5 plan cards, each with Petiht's price (${PL?.prices.join(', ')})`)
  check(!!PL && PL.total.includes('138 credits') && PL.total.includes("Sum of Petiht's prices for 5 items") && PL.make === false, `one total, labelled as the sum of Petiht's prices ("${PL?.total.slice(0, 70)}")`)
  const PA = await evaluate(audit('[data-testid="plan"]'))
  check(PA.low.length + PA.purples.length + PA.unnamed.length === 0, `plan cards: contrast, no purple, every control named (${JSON.stringify(PA).slice(0, 160)})`)
  if (process.env.PS_SHOT_DIR) await shotOf('[data-testid="panel-plan"]', 'stub-host-plan.png')
  await evaluate(`document.querySelector('[data-testid="make-all"]').click()`)
  const ask = await waitFor(`document.querySelector('[data-testid="total-ask"]')?.textContent`)
  check(ask === 'Spend 138 credits for 5 items?' && (await evaluate(`window.__plan.make.length`)) === 0, `Make all asks once for the total and spends nothing yet ("${ask}")`)
  await evaluate(`[...document.querySelectorAll('[data-testid="panel-plan"] [role="group"] button')].find((b) => b.textContent.trim() === 'Confirm and make').click()`)
  const made = await waitFor(`window.__plan.make.length === 1 && JSON.stringify(window.__plan.make)`)
  check(made === '[138]', `one yes sends the confirmed total once (${made})`)
  const makingNote = await waitFor(`[...document.querySelectorAll('[data-testid="plan-card-price"]')].every((x) => !/credits/.test(x.textContent)) && !document.querySelector('[data-testid="make-all"]')`)
  check(!!makingNote, 'after the yes, the cards show progress and Make all is gone')

  // 15. Posting (rule 10): Post only after the preview is on screen, privacy shown, one Post.
  await evaluate(`document.querySelector('[data-testid="draft-card"] button.ps-act').click()`)
  const PD0 = await waitFor(`(() => { const d = document.querySelector('[data-testid="post-dialog"]'); const img = document.querySelector('[data-testid="lightbox-img"]'); return d && img && img.complete && img.naturalWidth && { post: d.querySelector('[data-testid="post-button"]').disabled, privacy: d.querySelector('[data-testid="post-privacy"]').textContent } })()`)
  check(!!PD0 && PD0.post === true && /public/.test(PD0.privacy), `the preview shows the media and the privacy; Post waits for the preview to be recorded (${JSON.stringify(PD0)})`)
  const PD1 = await waitFor(`window.__plan.preview.length === 1 && !document.querySelector('[data-testid="post-button"]').disabled`)
  check(!!PD1 && (await evaluate(`window.__plan.post.length`)) === 0, 'Post is enabled once the preview is recorded, and nothing was posted yet')
  const DA = await evaluate(audit('[data-testid="lightbox"]'))
  check(DA.low.length + DA.purples.length + DA.unnamed.length === 0, `post preview: contrast, no purple, every control named (${JSON.stringify(DA).slice(0, 160)})`)
  if (process.env.PS_SHOT_DIR) await shotOf('[data-testid="lightbox"]', 'stub-host-post.png')
  await evaluate(`(() => { const a = document.querySelector('[data-testid="post-dialog"] textarea'); a.focus(); a.setSelectionRange(a.value.length, a.value.length) })()`)
  await send('Input.insertText', { text: ' Bèl kalite.' })
  const dirty = await waitFor(`document.querySelector('[data-testid="post-button"]').disabled && /Save the caption first/.test(document.querySelector('[data-testid="post-dialog"]').textContent)`)
  check(!!dirty, 'an edited caption disables Post until it is saved')
  await evaluate(`[...document.querySelectorAll('[data-testid="post-dialog"] button')].find((b) => b.textContent.trim() === 'Save caption').click()`)
  const saved = await waitFor(`window.__plan.edit.length === 1 && window.__plan.preview.length === 2 && !document.querySelector('[data-testid="post-button"]').disabled`)
  check(!!saved, 'saving the caption records a new preview, then Post is enabled again')
  await evaluate(`document.querySelector('[data-testid="post-button"]').click()`)
  const posted = await waitFor(`window.__plan.post.length === 1 && /Posted on your Petiht feed/.test(document.querySelector('[data-testid="post-dialog"]').textContent) && !document.querySelector('[data-testid="post-button"]')`)
  check(!!posted, 'Post posts once and the dialog says it is on the feed')
  await key('Escape', 'Escape', 27)
  const after2 = await waitFor(`!document.querySelector('[data-testid="lightbox"]') && document.querySelector('[data-testid="drafts"] h2').textContent`)
  check(after2 === 'Post drafts (0 to post)', `closing the preview reloads the drafts ("${after2}")`)

  // 16. Scheduled drops (spec scheduled-drops): the command bar, Petiht's price, caps, one confirmation (rule 11).
  await evaluate(`(() => { const b = document.getElementById('ps-bar'); b.focus(); b.select() })()`)
  await send('Input.insertText', { text: 'Every Monday at 8:00, make a promo video from my Brand kit' })
  check(!!(await waitFor(`document.querySelector('[data-testid="bar-picked"]').textContent.includes('Schedules')`)), 'command bar picks Schedules for "Every Monday at 8:00, …"')
  await key('Enter', 'Enter', 13)
  const SF = await waitFor(`(() => { const f = document.querySelector('[data-testid="panel-schedules"] [data-testid="sched-form"]'); if (!f) return null
    const price = f.querySelector('[data-testid="price-card"]').textContent; if (!price.includes('57')) return null
    return { prompt: f.querySelector('textarea').value, mon: f.querySelector('[data-testid="sched-day-mon"]').getAttribute('aria-checked'), tue: f.querySelector('[data-testid="sched-day-tue"]').getAttribute('aria-checked'),
      time: f.querySelector('input[type="time"]').value, price, capRun: f.querySelector('[data-testid="sched-cap-run"]').value, capWeek: f.querySelector('[data-testid="sched-cap-week"]').value,
      auto: [...f.querySelectorAll('input[type="checkbox"]')].map((c) => c.checked) } })()`)
  check(!!SF && SF.prompt.startsWith('Every Monday at 8:00') && SF.mon === 'true' && SF.tue === 'false' && SF.time === '08:00', `the form takes the request, Monday and 08:00 (${JSON.stringify(SF && { prompt: SF.prompt.slice(0, 20), mon: SF.mon, time: SF.time })})`)
  check(!!SF && SF.price.includes('57 credits') && SF.capRun === '57' && SF.capWeek === '57', `Petiht's price for one run, caps start at it (${SF?.capRun} / ${SF?.capWeek})`)
  check(!!SF && SF.auto.join() === 'true,false', `Brand kit on, auto-post off by default (${SF?.auto.join()})`)
  const SL = await evaluate(`(() => { const c = [...document.querySelectorAll('[data-testid="sched-card"]')]; return { n: c.length, text: c[0]?.textContent || '', check: document.querySelector('[data-testid="sched-check"]')?.textContent || '' } })()`)
  check(SL.n === 1 && SL.text.includes('Friday photo') && SL.text.includes('Credits this week: 8 of 16') && SL.text.includes('above your cap of 8 per run'), `the saved schedule shows this week's credits and its last result (${SL.text.slice(0, 120)})`)
  check(SL.check.includes("Kiro Crew's scheduler last checked") && !SL.check.includes('kirocrew cron list'), `when Kiro Crew's scheduler last checked ("${SL.check.slice(0, 70)}")`)
  await evaluate(`document.querySelector('[data-testid="sched-form"] input.ps-input').focus()`)
  await send('Input.insertText', { text: 'Monday promo' })
  await evaluate(`(() => { const i = document.querySelector('[data-testid="sched-cap-week"]'); i.focus(); i.select() })()`)
  await send('Input.insertText', { text: '120' })
  await evaluate(`document.querySelector('[data-testid="sched-save"]').click()`)
  const sAsk = await waitFor(`document.querySelector('[data-testid="sched-ask"]')?.textContent`)
  check(sAsk === "Petiht's price today is 57 credits a run. Runs stop, spending nothing, above 57 a run or 120 a week. Save this schedule?" && (await evaluate(`window.__sched.create.length`)) === 0,
    `Save asks with Petiht's price and the caps, nothing saved yet ("${sAsk}")`)
  if (process.env.PS_SHOT_DIR) await shotOf('[data-testid="sched-form"]', 'stub-host-schedule-form.png')
  await evaluate(`[...document.querySelectorAll('[data-testid="sched-form"] button')].find((b) => b.textContent.trim() === 'Yes, save it').click()`)
  const created = await waitFor(`window.__sched.create.length === 1 && JSON.stringify(window.__sched.create[0])`)
  const C1 = created ? JSON.parse(created) : null
  check(!!C1 && C1.confirmPrice === 57 && C1.input.days.join() === 'mon' && C1.input.time === '08:00' && C1.input.capRun === 57 && C1.input.capWeek === 120 && C1.input.autoPost === false && C1.input.tool === 'video' && !!C1.input.tz,
    `one yes saves it with the confirmed price (${created})`)
  const card = `[...document.querySelectorAll('[data-testid="sched-card"]')].find((c) => c.textContent.includes('Monday promo'))`
  const NC = await waitFor(`(() => { const c = ${card}; return c && { state: c.querySelector('[data-testid="sched-state"]').textContent, spent: c.querySelector('[data-testid="sched-spent"]').textContent, next: c.querySelector('[data-testid="sched-next"]').textContent } })()`)
  check(!!NC && NC.state === 'Active' && NC.spent.startsWith('Credits this week: 0 of 120') && NC.spent.includes("sum of Petiht's prices") && NC.next.startsWith('Next run: '), `the new schedule: active, next run, credits this week (${JSON.stringify(NC)})`)
  const SA = await evaluate(audit('[data-testid="panel-schedules"]'))
  check(SA.low.length + SA.purples.length + SA.unnamed.length === 0, `schedules panel: contrast, no purple, every control named (${JSON.stringify(SA).slice(0, 160)})`)
  if (process.env.PS_SHOT_DIR) await shotOf('[data-testid="panel-schedules"]', 'stub-host-schedules.png')
  await evaluate(`${card}.querySelector('[data-testid="sched-pause"]').click()`)
  const paused = await waitFor(`(() => { const c = ${card}; return c.querySelector('[data-testid="sched-state"]').textContent === 'Paused' && c.querySelector('[data-testid="sched-next"]').textContent })()`)
  check(paused === 'Next run: none while paused' && (await evaluate(`JSON.stringify(window.__sched.update)`)) === '[{"id":"sc-0000000000000002","changes":{"paused":true}}]', `Pause pauses it ("${paused}")`)
  await evaluate(`${card}.querySelector('[data-testid="sched-run"]').click()`)
  const rAsk = await waitFor(`${card}.querySelector('[data-testid="sched-confirm"]')?.textContent`)
  check(rAsk === 'Spend 57 credits to run Monday promo now?' && (await evaluate(`window.__sched.quote.length`)) === 1 && (await evaluate(`window.__sched.run.length`)) === 0,
    `Run now reads Petiht's price and asks first ("${rAsk}")`)
  await evaluate(`[...${card}.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Confirm and make').click()`)
  const ran = await waitFor(`window.__sched.run.length === 1 && JSON.stringify(window.__sched.run[0])`)
  const lastTxt = await waitFor(`(() => { const t = ${card}.querySelector('[data-testid="sched-last"]').textContent; return t.includes('Draft ready') && t })()`)
  check(ran === '{"id":"sc-0000000000000002","confirmPrice":57}' && !!lastTxt, `one yes runs it once with that price (${ran}; "${String(lastTxt).slice(0, 50)}")`)
  const friday = `[...document.querySelectorAll('[data-testid="sched-card"]')].find((c) => c.textContent.includes('Friday photo'))`
  await evaluate(`${friday}.querySelector('[data-testid="sched-delete"]').click()`)
  const dAsk = await waitFor(`${friday}.querySelector('[data-testid="sched-confirm"]')?.textContent`)
  check(!!dAsk && dAsk.startsWith('Delete Friday photo?') && (await evaluate(`window.__sched.del.length`)) === 0, `Delete asks first ("${dAsk}")`)
  await evaluate(`[...${friday}.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Yes, delete').click()`)
  const gone = await waitFor(`window.__sched.del.length === 1 && document.querySelectorAll('[data-testid="sched-card"]').length === 1 && window.__sched.del[0]`)
  check(gone === 'sc-0000000000000001', `Yes deletes it (${gone})`)

  // 17. Family Archive (spec family-archive): a folder, ONE total, one yes, albums, before/after, memory video, share page.
  await evaluate(`[...document.querySelectorAll('.ps-chip')].find((x) => x.textContent.trim() === 'Family Archive').click()`)
  await waitFor(`!!document.querySelector('[data-testid="arch-input"]')`)
  const archFiles = mkdtempSync(join(tmpdir(), 'ps-arch-'))
  const archPhotos = [
    pngFile(join(archFiles, 'grann-1962.png'), 640, 480, [126, 200, 227], [252, 233, 178]),
    pngFile(join(archFiles, 'granpe-1962.png'), 640, 480, [247, 178, 103], [252, 233, 178]),
    pngFile(join(archFiles, 'lakay.png'), 640, 480, [111, 177, 252], [232, 241, 255]),
  ]
  writeFileSync(join(archFiles, 'notes.txt'), 'not a photo')
  const { result: archIn } = await send('Runtime.evaluate', { expression: `document.querySelector('[data-testid="arch-input"]')` })
  await send('DOM.setFileInputFiles', { objectId: archIn.result.objectId, files: [archFiles] })  // a folder, as the user picks it (webkitdirectory)
  const ar_AF = await waitFor(`document.querySelector('[data-testid="arch-found"]')?.textContent`)
  check(!!ar_AF && ar_AF.includes('3 photos found in ps-arch-') && ar_AF.includes('1 files left out'), `the folder: 3 photos found, the text file left out ("${String(ar_AF).slice(0, 80)}")`)
  await evaluate(`document.querySelector('[data-testid="arch-add"]').click()`)
  const ar_AT = await waitFor(`(() => { const t = document.querySelector('[data-testid="archive"] [data-testid="total-card"]')?.textContent || ''; return t.includes('63') && t })()`)
  const archMade = await evaluate(`JSON.stringify([window.__arch.create[0]?.name.startsWith('ps-arch-'), window.__arch.create[0]?.items.map((i) => i.relPath.split('/').slice(1).join('/'))])`)
  check(archMade === '[true,["grann-1962.png","granpe-1962.png","lakay.png"]]' && (await evaluate(`window.__arch.start.length`)) === 0, `adding uploads the 3 photos and spends nothing (${archMade})`)
  check(!!ar_AT && ar_AT.includes('63 credits') && ar_AT.includes("3 × Petiht's price for one restoration (21 credits)"), `ONE total, labelled as count × Petiht's price ("${String(ar_AT).slice(0, 90)}")`)
  check((await evaluate(`document.querySelector('[data-testid="archive"] [data-testid="make-all"]').textContent.trim()`)) === 'Restore all', 'the button says Restore all')
  await evaluate(`document.querySelector('[data-testid="archive"] [data-testid="make-all"]').click()`)
  const aAsk = await waitFor(`document.querySelector('[data-testid="archive"] [data-testid="total-ask"]')?.textContent`)
  check(aAsk === 'Restore 3 photos for 63 credits?' && (await evaluate(`window.__arch.start.length`)) === 0, `one question for the total ("${aAsk}")`)
  await evaluate(`[...document.querySelectorAll('[data-testid="archive"] [role="group"] button')].find((b) => b.textContent.trim() === 'Confirm and make').click()`)
  const ar_started = await waitFor(`window.__arch.start.length === 1 && JSON.stringify(window.__arch.start[0])`)
  check(ar_started === '{"id":"ar-0000000000000001","confirmTotal":63}', `one yes starts the batch once with that total (${ar_started})`)
  const ar_AP = await waitFor(`(() => { const c = document.querySelector('[data-testid="arch-counts"]')?.textContent || ''; if (!c.startsWith('2 restored')) return null
    const tiles = [...document.querySelectorAll('[data-testid="arch-tile"]')]; if (!tiles.every((t) => { const i = t.querySelector('img'); return i && i.complete && i.naturalWidth })) return null
    return { counts: c, states: tiles.map((t) => t.dataset.state), status: document.querySelector('[data-testid="arch-status"]').textContent, bar: document.querySelector('[role="progressbar"]').getAttribute('aria-valuenow'), retry: document.querySelector('[data-testid="arch-retry"]')?.textContent } })()`, 80)
  check(!!ar_AP && ar_AP.counts === '2 restored · 1 not restored · 0 left · 3 photos' && ar_AP.states.join() === 'done,done,failed' && ar_AP.bar === '3', `progress: counts, a picture on every tile (${JSON.stringify(ar_AP)})`)
  check(!!ar_AP && ar_AP.status.includes('Some photos were not restored') && ar_AP.retry === 'Retry the 1 photos not restored', `the failed photo can be ar_retried ("${ar_AP?.retry}")`)
  const ar_AA = await evaluate(audit('[data-testid="panel-archive"]'))
  check(ar_AA.low.length + ar_AA.purples.length + ar_AA.unnamed.length === 0, `archive panel: contrast, no purple, every control named (${JSON.stringify(ar_AA).slice(0, 160)})`)
  await evaluate(`document.querySelector('[data-testid="arch-retry"]').click()`)
  const ar_rTotal = await waitFor(`(() => { const t = document.querySelector('[data-testid="archive"] [data-testid="total-card"]')?.textContent || ''; return t.includes('21 credits') && t })()`)
  await evaluate(`document.querySelector('[data-testid="archive"] [data-testid="make-all"]').click()`)
  const ar_rAsk = await waitFor(`document.querySelector('[data-testid="archive"] [data-testid="total-ask"]')?.textContent`)
  await evaluate(`[...document.querySelectorAll('[data-testid="archive"] [role="group"] button')].find((b) => b.textContent.trim() === 'Confirm and make').click()`)
  const ar_retried = await waitFor(`window.__arch.retry.length === 1 && JSON.stringify(window.__arch.retry[0])`)
  check(!!ar_rTotal && ar_rAsk === 'Restore 1 photos for 21 credits?' && ar_retried === '{"id":"ar-0000000000000001","confirmTotal":21}', `retry has its own total and one yes (${ar_retried})`)
  await evaluate(`[...document.querySelectorAll('[data-testid="archive"] [role="radio"]')].find((b) => b.textContent.trim() === 'By year').click()`)
  const ar_years = await waitFor(`(() => { const a = [...document.querySelectorAll('[data-testid="arch-album"] h4')].map((h) => h.textContent); return a.length === 2 && a })()`)
  check(!!ar_years && ar_years[0].startsWith('1962') && ar_years[1].startsWith('Unknown date') && (await evaluate(`window.__arch.group.join()`)) === 'date', `albums by year (${JSON.stringify(ar_years)})`)
  if (process.env.PS_SHOT_DIR) await shotOf('[data-testid="panel-archive"]', 'stub-host-archive.png')
  // The before/after slider in the large viewer.
  await evaluate(`document.querySelector('[data-testid="arch-tile"][data-state="done"] .ps-tile-media').click()`)
  const ar_BA = await waitFor(`(() => { const b = document.querySelector('[data-testid="ba-before"]'), a = document.querySelector('[data-testid="ba-after"]'); if (!b || !a || !b.complete || !a.complete || !b.naturalWidth || !a.naturalWidth) return null
    const s = document.querySelector('[data-testid="ba-slider"]'); return { clip: b.style.clipPath, value: s.value, label: s.getAttribute('aria-label'), modal: document.querySelector('[data-testid="lightbox"]').getAttribute('aria-modal') } })()`)
  check(!!ar_BA && ar_BA.value === '50' && ar_BA.clip === 'inset(0px 50% 0px 0px)' && ar_BA.label === 'Before and after' && ar_BA.modal === 'true', `the viewer shows before over after, cut at 50% (${JSON.stringify(ar_BA)})`)
  await evaluate(`document.querySelector('[data-testid="ba-slider"]').focus()`)
  for (let i = 0; i < 10; i++) await key('ArrowRight', 'ArrowRight', 39)
  const ar_moved = await waitFor(`(() => { const s = document.querySelector('[data-testid="ba-slider"]'); return s.value === '60' && document.querySelector('[data-testid="ba-before"]').style.clipPath })()`)
  check(ar_moved === 'inset(0px 40% 0px 0px)', `arrow keys move the slider (${ar_moved})`)
  const ar_VA = await evaluate(audit('[data-testid="lightbox"]'))
  check(ar_VA.low.length + ar_VA.purples.length + ar_VA.unnamed.length === 0, `viewer: contrast, no purple, every control named (${JSON.stringify(ar_VA).slice(0, 160)})`)
  if (process.env.PS_SHOT_DIR) await shotOf('[data-testid="lightbox"]', 'stub-host-before-after.png')
  await evaluate(`document.querySelector('[data-testid="lightbox-close"]').click()`)
  // Choose 2 photos: the memory video (its own price) and the share page.
  await evaluate(`[...document.querySelectorAll('[data-testid="arch-pick"]')].forEach((b) => b.click())`)
  const ar_MV = await waitFor(`(() => { const m = document.querySelector('[data-testid="arch-memory"]'); const p = m?.querySelector('[data-testid="price-card"]')?.textContent || ''; return p.includes('57') && { chosen: document.querySelector('[data-testid="arch-chosen"] strong').textContent, price: p } })()`)
  check(!!ar_MV && ar_MV.chosen === '2 photos chosen' && ar_MV.price.includes('57 credits'), `the memory video shows its own Petiht price (${JSON.stringify(ar_MV)})`)
  await evaluate(`document.querySelector('[data-testid="arch-memory-make"]').click()`)
  const ar_mAsk = await waitFor(`document.querySelector('[data-testid="arch-memory-ask"]')?.textContent`)
  check(ar_mAsk === 'Spend 57 Petiht credits?' && (await evaluate(`window.__arch.memory.length`)) === 0, `it asks first ("${ar_mAsk}")`)
  await evaluate(`[...document.querySelectorAll('[data-testid="arch-memory"] button')].find((b) => b.textContent.trim() === 'Confirm and make').click()`)
  const ar_mem = await waitFor(`window.__arch.memory.length === 1 && JSON.stringify(window.__arch.memory[0])`)
  check(ar_mem === '{"id":"ar-0000000000000001","items":[0,1],"confirmPrice":57}', `one yes makes it once with that price (${ar_mem})`)
  await evaluate(`document.querySelector('[data-testid="arch-caption"]').focus()`)
  await send('Input.insertText', { text: 'Grann, 1962' })
  await evaluate(`document.querySelector('[data-testid="arch-share-save"]').click()`)
  const ar_sh = await waitFor(`window.__arch.share.length === 1 && JSON.stringify(window.__arch.share[0])`)
  const ar_shNote = await waitFor(`(() => { const t = document.querySelector('[data-testid="arch-share"]').textContent; return t.includes("Saved in Kiro Crew's Artifacts") && !!document.querySelector('[data-testid="arch-share-download"]') && t })()`)
  const shared = ar_sh ? JSON.parse(ar_sh) : null
  check(!!shared && shared.title === (await evaluate('window.__arch.create[0].name')) && JSON.stringify(shared.items) === '[{"n":0,"caption":"Grann, 1962"},{"n":1,"caption":""}]',
    `the share page sends only the chosen photos and their captions (${ar_sh})`)
  check(!!ar_shNote, 'saved as an artifact, and the page can be downloaded')
  rmSync(archFiles, { recursive: true, force: true })

  // 18. Writers' Room (spec writers-room): a room from a series, agents in chat, continuity, free writing, ONE total, season page.
  await evaluate(`[...document.querySelectorAll('.ps-chip')].find((x) => x.textContent.trim() === "Writers' Room").click()`)
  await waitFor(`!!document.querySelector('[data-testid="room-new"] select')`)
  await evaluate(`(() => { const s = document.querySelector('[data-testid="room-new"] select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, '3'); s.dispatchEvent(new Event('change', { bubbles: true })) })()`)
  await evaluate(`document.querySelector('[data-testid="room-create"]').click()`)
  const wr_R = await waitFor(`(() => { const o = document.querySelectorAll('[data-testid="room-outline"]'); return o.length === 10 && { outlines: o.length, cast: document.querySelectorAll('[data-testid="room-cast"] li').length, first: o[0].querySelector('input').value, create: JSON.stringify(window.__room.create[0]) } })()`)
  check(!!wr_R && wr_R.cast === 2 && wr_R.first === 'The world and the people' && wr_R.create === '{"seriesId":3,"duration":10,"resolution":"720p"}', `a room from the series: the bible's cast and 10 outlines (${JSON.stringify(wr_R)})`)
  await evaluate(`document.querySelector('[data-testid="room-chat-petiht-writer"]').click()`)
  const wr_chat = await evaluate(`JSON.stringify(window.__chat[window.__chat.length - 1])`)
  check(wr_chat.includes('"agent":"petiht-writer"') && wr_chat.includes('rm-0000000000000001') && wr_chat.includes('petiht_room_get'), `"Plan with the writer" opens the writer's chat for this room (${wr_chat.slice(0, 120)})`)
  await evaluate(`document.querySelector('[data-testid="room-check"]').click()`)
  const wr_issues = await waitFor(`(() => { const l = [...document.querySelectorAll('[data-testid="room-issues"] li')].map((x) => x.textContent); return l.length === 2 && l })()`)
  check(!!wr_issues && wr_issues[0] === 'Episode 3: @Lili is not in the bible.' && wr_issues[1] === 'Episode 1: 30 spoken words; this length takes up to 25.', `the continuity check lists what to fix (${JSON.stringify(wr_issues)})`)
  await evaluate(`document.querySelector('[data-testid="room-write-all"]').click()`)
  const wr_written = await waitFor(`(() => { const o = [...document.querySelectorAll('[data-testid="room-outline"]')]; return o.every((x) => x.dataset.status === 'written') && { scripts: document.querySelectorAll('[data-testid="room-script"]').length, words: document.querySelector('[data-testid="room-words"]').textContent } })()`, 80)
  check(!!wr_written && wr_written.scripts === 10 && wr_written.words === '6 of 25 spoken words' && (await evaluate(`JSON.stringify(window.__room.write)`)) === '["all"]', `Write all (free) writes the 10 episodes, with the word budget (${JSON.stringify(wr_written)})`)
  const wr_total = await waitFor(`(() => { const t = document.querySelector('[data-testid="room-season"] [data-testid="total-card"]')?.textContent || ''; return t.includes('1240') && t })()`)
  check(!!wr_total && wr_total.includes('1240 credits') && wr_total.includes("10 × Petiht's price for one 10 s 720p episode (124 credits)"), `ONE total for the season, labelled as count × Petiht's price ("${String(wr_total).slice(0, 90)}")`)
  const WA = await evaluate(audit('[data-testid="panel-room"]'))
  check(WA.low.length + WA.purples.length + WA.unnamed.length === 0, `writers' room: contrast, no purple, every control named (${JSON.stringify(WA).slice(0, 160)})`)
  if (process.env.PS_SHOT_DIR) await shotOf('[data-testid="panel-room"]', 'stub-host-writers-room.png')
  await evaluate(`document.querySelector('[data-testid="room-season"] [data-testid="make-all"]').click()`)
  const wr_ask = await waitFor(`document.querySelector('[data-testid="room-season"] [data-testid="total-ask"]')?.textContent`)
  check(wr_ask === 'Make 10 episodes for 1240 credits?' && (await evaluate(`window.__room.make.length`)) === 0, `one question for the season ("${wr_ask}")`)
  await evaluate(`[...document.querySelectorAll('[data-testid="room-season"] [role="group"] button')].find((b) => b.textContent.trim() === 'Confirm and make').click()`)
  const wr_made = await waitFor(`window.__room.make.length === 1 && JSON.stringify(window.__room.make[0])`)
  const wr_done = await waitFor(`document.querySelector('[data-testid="room-season-status"]').textContent.startsWith('All written episodes are made') && [...document.querySelectorAll('[data-testid="room-outline"]')].every((x) => x.dataset.status === 'done')`, 80)
  check(wr_made === '{"id":"rm-0000000000000001","confirmTotal":1240}' && !!wr_done, `one yes makes the season once with that total (${wr_made})`)
  await evaluate(`document.querySelector('[data-testid="room-page-save"]').click()`)
  const wr_page = await waitFor(`window.__room.page.length === 1 && JSON.stringify(window.__room.page[0])`)
  const wr_pageNote = await waitFor(`document.querySelector('[data-testid="room-page"]').textContent.includes("Saved in Kiro Crew's Artifacts") && !!document.querySelector('[data-testid="room-page-download"]')`)
  check(wr_page === '{"id":"rm-0000000000000001","title":"Lakay Grann","parts":["bible","outlines"]}' && !!wr_pageNote, `the season page holds the picked parts only, saved as an artifact (${wr_page})`)

  // 19. Halloween look (spec halloween-theme): an option in Settings → Appearance, off by default (HW12-HW15).
  const setHalloween = async (on) => {
    await openSettings()
    await waitFor(`!!document.querySelector('[data-testid="halloween-switch"]')`)
    const sw = await evaluate(`(() => { const s = document.querySelector('[data-testid="halloween-switch"]'); const out = { label: s.closest('label').textContent.trim(), role: s.getAttribute('role'), was: s.checked,
      hint: document.getElementById(s.getAttribute('aria-describedby'))?.textContent, heading: s.closest('[data-testid="settings-appearance"]').querySelector('h3').textContent }; if (s.checked !== ${on}) s.click(); return out })()`)
    const done = await waitFor(`document.querySelector('.ps-root').dataset.look === '${on ? 'halloween' : 'petiht'}' && document.querySelector('[data-testid="halloween-switch"]').checked === ${on} && !document.querySelector('[data-testid="halloween-switch"]').disabled`)
    await closeSettings()
    return { ...sw, done: !!done }
  }
  await openSettings()
  await waitFor(`!!document.querySelector('[data-testid="halloween-switch"]')`)
  const SWA = await evaluate(`(() => { ${PAGE_HELPERS} const s = document.querySelector('[data-testid="halloween-switch"]'); const cs = getComputedStyle(s)
    return { checked: s.checked, track: ratio(rgb(cs.borderTopColor), bgOf(s.parentElement)) } })()`)
  check(SWA.checked === false && SWA.track >= 3, `Settings → Appearance: the Halloween look switch is off by default, its track 3:1 against the panel (${JSON.stringify(SWA)})`)
  if (process.env.PS_SHOT_DIR) await shotOf('#ps-settings', 'stub-host-settings-look.png')
  await closeSettings()
  const SW1 = await setHalloween(true)
  check(SW1.done && SW1.role === 'switch' && SW1.label === 'Halloween look' && SW1.heading === 'Appearance' && SW1.hint?.startsWith('Optional'), `the switch turns the Halloween look on (${JSON.stringify(SW1)})`)
  const H0 = await evaluate(LOOK)
  check(H0.look === 'halloween' && H0.hwClass && H0.hwCss && H0.tag === 'Summon your creativity. Bring your wildest ideas to life.' && H0.jobs === 'The Summoning Chamber' && /Georgia/.test(H0.h2font) && H0.parts.includes('[data-testid="ghost-particles"]'),
    `Halloween look on: the mockup's words, serif titles, its parts (${JSON.stringify({ tag: H0.tag, jobs: H0.jobs, parts: H0.parts.length })})`)
  const HA = await evaluate(PAGE_AUDIT)
  check(HA.badgeFg === 'rgb(245, 197, 24)' && HA.badgeBorder === 'rgb(245, 197, 24)' && HA.badgeRatio >= 4.5, `Halloween look: credits badge gold #F5C518 on dark, contrast ${HA.badgeRatio.toFixed(2)}:1 (${HA.badgeBg})`)
  check(HA.low.length === 0 && HA.purples.length === 0 && HA.unnamed.length === 0 && HA.makeBg === 'rgb(210, 16, 52)', `Halloween look: every text >= 4.5:1, no purple, every control named, Make still Haiti red (${JSON.stringify({ low: HA.low.slice(0, 3), purples: HA.purples.slice(0, 3), unnamed: HA.unnamed.slice(0, 2) })})`)
  const HW = await evaluate(`(() => { ${PAGE_HELPERS}
    const layer = document.querySelector('[data-testid="ghost-particles"]'); const cs = getComputedStyle(layer)
    const rises = [...layer.querySelectorAll('.ps-rise')]
    const icons = [...document.querySelectorAll('.ps-chip svg')].map((s) => s.dataset.icon)
    const sel = [...document.querySelectorAll('.ps-chip')].find((c) => c.getAttribute('aria-checked') === 'true')
    const bats = document.querySelector('[data-testid="header-bats"]'), web = document.querySelector('[data-testid="haunted-scene"]')
    const fills = [...layer.querySelectorAll('path, circle, ellipse, .ps-ember')].map((e) => getComputedStyle(e)).flatMap((s) => [s.fill, s.backgroundColor])
    return { hidden: layer.getAttribute('aria-hidden'), pe: cs.pointerEvents, z: cs.zIndex, headZ: getComputedStyle(document.querySelector('[data-testid="ps-header"]')).zIndex,
      ghosts: rises.filter((r) => r.dataset.kind === 'ghost').length, embers: rises.filter((r) => r.dataset.kind === 'ember').length,
      anim: getComputedStyle(rises[0]).animationName, icons: icons.join(','), bar: document.querySelector('[data-testid="bar-icon"]')?.dataset.icon,
      glow: sel ? getComputedStyle(sel).boxShadow : '', decor: [bats?.getAttribute('aria-hidden'), web?.getAttribute('aria-hidden'), getComputedStyle(bats).pointerEvents, getComputedStyle(web).pointerEvents].join(','),
      purple: fills.filter((f) => purple(rgb(f || ''))).length }
  })()`)
  check(HW.hidden === 'true' && HW.pe === 'none' && HW.ghosts === 12 && HW.embers === 10 && HW.anim === 'ps-rise', `ghost particles: 12 ghosts and 10 embers rising, aria-hidden, no pointer events (${JSON.stringify({ hidden: HW.hidden, pe: HW.pe, g: HW.ghosts, e: HW.embers, anim: HW.anim })})`)
  check(Number(HW.z) < Number(HW.headZ), `the particles pass under the sticky header (z ${HW.z} < ${HW.headZ})`)
  check(HW.icons === 'potion,camera,bat,spell-book,cauldron,crystal-ball,moon-star,chest,quill' && HW.bar === 'wand', `every chip and the command bar use the Halloween icon set (${HW.icons}; bar ${HW.bar})`)
  check(HW.glow.includes('rgba(245, 197, 24'), `the selected chip has a candle-yellow glow (${HW.glow})`)
  check(HW.decor === 'true,true,none,none' && HW.purple === 0, `bats and the haunted scene (moon, house, cobweb, cauldron, ghost, tombstone) are decorative; no purple in the particles (${HW.decor}, ${HW.purple} purple)`)
  // Clicks and hover still reach the page under the ghosts: what is under each chip's centre is the chip.
  const hit = await evaluate(`(() => { const layer = document.querySelector('[data-testid="ghost-particles"]'); const rect = (el) => el.getBoundingClientRect()
    const chips = [...document.querySelectorAll('.ps-chip')]; const ok = chips.filter((c) => { const r = rect(c); return c.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }).length
    const mk = document.querySelector('[data-testid="bar-make"]'); const r = rect(mk)
    return { chips: chips.length, ok, make: mk.contains(document.elementFromPoint(r.x + r.width - 6, r.y + 6)), layerHit: [...chips].some((c) => { const b = rect(c); return layer.contains(document.elementFromPoint(b.x + 4, b.y + 4)) }) } })()`)
  check(hit.ok === hit.chips && hit.make && !hit.layerHit, `ghosts and the scene never take a click (${JSON.stringify(hit)})`)
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  const rm = await evaluate(`[getComputedStyle(document.querySelector('[data-testid="ghost-particles"]')).display, getComputedStyle(document.querySelector('[data-testid="header-bats"]')).display].join(',')`)
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
  check(rm === 'none,none', `with reduced motion, no particles and no bats (${rm})`)
  if (process.env.PS_SHOT_DIR) await shotOf('[data-testid="command-bar"]', 'stub-host-halloween-bar.png')
  const SW0 = await setHalloween(false)
  const H1 = await evaluate(LOOK)
  check(SW0.done && isPetiht(H1), `the switch off: Petiht's own look again, none of the Halloween look drawn (${JSON.stringify(H1)})`)

  // 20. Create a Petiht account (spec registration): link, form, terms links, field messages, cooldown, activation, welcome, DEMO.
  const typeInto = async (testid, text) => {
    await evaluate(`(() => { const i = document.querySelector('[data-testid="${testid}"]'); i.focus(); i.select && i.select() })()`)
    await send('Input.insertText', { text })
  }
  await openMenu()
  await evaluate(`document.querySelector('[data-testid="menu-signout"]').click()`)
  const SO = await waitFor(`(() => { ${PAGE_HELPERS} const h = document.querySelector('[data-testid="ps-header"]'); const b = h.querySelector('[data-testid="signin-btn"]'); if (!b) return null
    const cs = getComputedStyle(b); return { names: [...h.querySelectorAll('button, a')].map((x) => x.textContent.trim()), focus: document.activeElement === b, chip: !!h.querySelector('[data-testid="credits-badge"]'),
      ratio: ratio(rgb(cs.color), bgOf(b)), demo: document.querySelector('[data-testid="demo-banner"]')?.textContent, demoInHeader: !!h.querySelector('[data-testid="demo-banner"]') } })()`)
  check(!!SO && SO.names.join('|') === 'Sign in' && !SO.chip && SO.focus && SO.ratio >= 4.5, `Sign out from the profile menu: the header has only "Sign in", no credit chip, focus on it, contrast ${SO?.ratio.toFixed(2)}:1 (${JSON.stringify(SO && SO.names)})`)
  check(!!SO && SO.demo?.startsWith('DEMO') && !SO.demoInHeader, `the DEMO banner for the local Petiht is at the top of the page, not in the header (${SO?.demo})`)
  await evaluate(`document.querySelector('[data-testid="signin-btn"]').click()`)
  const su0 = await waitFor(`(() => { const l = document.querySelector('#ps-settings [data-testid="to-signup"]'); return l && { link: l.textContent.trim(), focus: document.activeElement?.id } })()`)
  check(!!su0 && su0.link === 'Create a Petiht account' && su0.focus === 'ps-settings', `Sign in opens Settings → Petiht account, with "Create a Petiht account" under Sign in (${JSON.stringify(su0)})`)
  await closeSettings()
  await evaluate(`document.querySelector('[data-testid="notice-register"]').click()`)
  const RP = await waitFor(`(() => { const r = document.querySelector('[data-testid="register-page"]'); return r && r.querySelector('[data-testid="signup-form"]') && { title: r.querySelector('h2').textContent,
    perks: r.querySelectorAll('.ps-register-perks li').length, settings: !!document.getElementById('ps-settings'), focus: document.activeElement?.id } })()`)
  check(!!RP && RP.title === 'Join Petiht' && RP.perks === 4 && !RP.settings && RP.focus === 'ps-register', `"create an account" in the notice opens the register page: welcome side, the form, focus on it (${JSON.stringify(RP)})`)
  await evaluate(`document.querySelector('[data-testid="register-close"]').click()`)
  const RN = await waitFor(`(() => { const n = document.querySelector('[data-testid="signed-out-notice"]'); return !document.querySelector('[data-testid="register-page"]') && n && n.textContent.trim() })()`)
  check(RN === 'You are signed out of Petiht. Sign in or create an account', `Close; the notice offers Sign in or create an account ("${RN}")`)
  await evaluate(`document.querySelector('[data-testid="notice-register"]').click()`)
  await waitFor(`!!document.querySelector('[data-testid="register-page"] [data-testid="su-to-signin"]')`)
  await evaluate(`document.querySelector('[data-testid="su-to-signin"]').click()`)
  const RS = await waitFor(`!document.querySelector('[data-testid="register-page"]') && !!document.querySelector('#ps-settings [data-testid="to-signup"]')`)
  check(!!RS, '"Already have an account? Sign in" opens the sign-in form in Settings')
  await closeSettings()
  await evaluate(`document.querySelector('[data-testid="notice-register"]').click()`)
  const su1 = await waitFor(`(() => { const f = document.querySelector('[data-testid="register-page"] [data-testid="signup-form"]'); if (!f) return null
    const a = (id) => { const x = f.querySelector('[data-testid="' + id + '"]'); return { href: x.href, target: x.target, rel: x.rel } }
    return { fields: [...f.querySelectorAll('input')].map((i) => i.dataset.testid + ':' + i.type + ':' + (i.labels[0]?.textContent.trim() || '')),
      terms: a('su-terms-link'), privacy: a('su-privacy-link'), back: f.querySelector('[data-testid="su-to-signin"]').closest('p').textContent.trim() } })()`)
  check(!!su1 && su1.fields.join('|') === 'su-username:text:Username|su-email:email:Email|su-password:password:Password|su-passwordConfirm:password:Confirm password|su-firstName:text:First name (optional)|su-lastName:text:Last name (optional)|su-terms:checkbox:I agree to the Petiht Terms and Privacy Policy',
    `the form: username, email, password, confirm, optional names, terms checkbox (${su1?.fields.join(', ')})`)
  check(!!su1 && su1.terms.href === 'https://petiht.com/static/terms' && su1.privacy.href === 'https://petiht.com/static/privacy' && su1.terms.target === '_blank' && su1.privacy.rel.includes('noopener'),
    `the Terms and Privacy links open petiht.com in the browser (${JSON.stringify(su1 && [su1.terms, su1.privacy])})`)
  check(!!su1 && su1.back === 'Already have an account? Sign in', `"Already have an account? Sign in" (${su1?.back})`)
  await evaluate(`document.querySelector('[data-testid="su-submit"]').click()`)
  const su2 = await waitFor(`(() => { const e = (id) => document.querySelector('[data-testid="err-' + id + '"]')?.textContent; return e('su-username') && { u: e('su-username'), p: e('su-password'), t: e('su-terms') } })()`)
  check(!!su2 && su2.u.startsWith('Use 3 to 32') && !!su2.p && su2.t.startsWith('Agree to the Terms') && (await evaluate(`window.__signup.signup.length`)) === 0,
    `an empty form shows what to fix next to each field and sends nothing (${JSON.stringify(su2)})`)
  await sleep(2200)
  await typeInto('su-username', 'manmanjo')
  await typeInto('su-email', 'tijan@example.com')
  await typeInto('su-password', 'Kreyol-Nouvo-2026!')
  await typeInto('su-passwordConfirm', 'Kreyol-Nouvo-2026!')
  await evaluate(`document.querySelector('[data-testid="su-terms"]').click()`)
  await evaluate(`document.querySelector('[data-testid="su-submit"]').click()`)
  const su3busy = await evaluate(`document.querySelector('[data-testid="su-submit"]').disabled`)
  const su3 = await waitFor(`(() => { const e = document.querySelector('[data-testid="err-su-username"]'); return e && e.textContent.includes('belongs') && { msg: e.textContent, disabled: document.querySelector('[data-testid="su-submit"]').disabled,
    pw: document.querySelector('[data-testid="su-password"]').value, pw2: document.querySelector('[data-testid="su-passwordConfirm"]').value,
    invalid: document.querySelector('[data-testid="su-username"]').getAttribute('aria-invalid') } })()`)
  check(su3busy === true, 'the button is disabled while Petiht answers')
  check(!!su3 && su3.msg === 'Sorry, it looks like manmanjo belongs to an existing account' && su3.invalid === 'true', `Petiht's own message next to the username (${su3?.msg})`)
  check(!!su3 && su3.pw === '' && su3.pw2 === '', 'both password fields are cleared as the form is sent')
  check(!!su3 && su3.disabled === true, 'after an error the button waits before the next try')
  const su3sent = await evaluate(`JSON.stringify(window.__signup.signup[0])`)
  check(su3sent === '{"username":"manmanjo","email":"tijan@example.com","password":"set","passwordConfirm":"set","firstName":"","lastName":"","terms":true}', `the page sends the form once (${su3sent})`)
  const cooled = await waitFor(`!document.querySelector('[data-testid="su-submit"]').disabled`, 40)
  check(!!cooled, 'the button is usable again about 2 seconds later')
  const SU = await evaluate(audit('[data-testid="register-page"]'))
  check(SU.low.length + SU.purples.length + SU.unnamed.length === 0, `register page: contrast, no purple, every control named (${JSON.stringify(SU).slice(0, 160)})`)
  if (process.env.PS_SHOT_DIR) await shotOf('[data-testid="register-page"]', 'stub-host-signup.png')
  await typeInto('su-username', 'tijan.lakay')
  await typeInto('su-password', 'Kreyol-Nouvo-2026!')
  await typeInto('su-passwordConfirm', 'Kreyol-Nouvo-2026!')
  await evaluate(`document.querySelector('[data-testid="su-submit"]').click()`)
  const su4 = await waitFor(`(() => { const f = document.querySelector('[data-testid="activation-form"]'); return f && f.querySelector('h3').textContent.trim() })()`)
  check(su4 === 'Enter the code we emailed you', `activation needed: the code step ("${su4}")`)
  await typeInto('su-code', '111111')
  await evaluate(`document.querySelector('[data-testid="su-activate"]').click()`)
  const su5 = await waitFor(`document.querySelector('[data-testid="err-su-code"]')?.textContent`)
  check(su5 === 'Invalid verification code', `a wrong code: Petiht's message next to the code field (${su5})`)
  await sleep(2200)
  await evaluate(`document.querySelector('[data-testid="su-resend"]').click()`)
  const su6 = await waitFor(`window.__signup.resend.length === 1 && document.querySelector('[data-testid="activation-form"]').textContent.includes('A new code is on its way')`)
  check(!!su6, 'Resend code asks Petiht for a new code')
  await typeInto('su-code', '482910')
  await evaluate(`document.querySelector('[data-testid="su-activate"]').click()`)
  const su7 = await waitFor(`(() => { const w = document.querySelector('[data-testid="signup-welcome"]'); const b = document.querySelector('[data-testid="credits-badge"]'); return w && b && { welcome: w.textContent, credits: b.textContent } })()`)
  check(!!su7 && su7.welcome.startsWith('Welcome to Petiht, @tijan.lakay!') && su7.credits.includes('479'), `signed in: the welcome message and the credit balance (${JSON.stringify(su7)})`)
  const RG = await evaluate(`({ page: !!document.querySelector('[data-testid="register-page"]'), btn: !!document.querySelector('[data-testid="signin-btn"]'), menu: !!document.querySelector('[data-testid="profile-btn"]') })`)
  check(!RG.page && !RG.btn && RG.menu, `signed in: the register page and Sign in are gone, the profile button is back (${JSON.stringify(RG)})`)

  // 21. Buy on Petiht's site (spec petiht-portal): buttons in the top bar, Settings and the error messages;
  // the backend opens the portal (here a fake that records the target); the watch shows what was bought.
  const BUY_PB = await waitFor(`(() => { const h = document.querySelector('[data-testid="ps-header"]'); const s = document.querySelector('[data-testid="buy-settings"]')
    return s && { header: [...h.querySelectorAll('button, a')].map((b) => b.dataset.testid), settings: [...s.querySelectorAll('button')].map((b) => b.textContent.trim()), hint: document.querySelector('#ps-settings')?.textContent.includes('Payment stays on Petiht') } })()`)
  check(!!BUY_PB && BUY_PB.header.join('|') === 'credits-badge|profile-btn' && BUY_PB.settings.join('|') === 'Buy AI credits|Get Pro|Add money' && BUY_PB.hint,
    `no buy buttons in the header (credit chip and profile button only); Buy AI credits, Get Pro, Add money in Settings → Petiht account (${JSON.stringify(BUY_PB)})`)
  await openMenu()
  await evaluate(`document.querySelector('[data-testid="menu-credits"]').click()`)
  const BUY_PW = await evaluate(`({ disabled: [...document.querySelectorAll('.ps-buy-btn')].every((b) => b.disabled), menu: !!document.querySelector('[data-testid="profile-menu"]'), focus: document.activeElement?.dataset.testid })`)
  check(BUY_PW.disabled && !BUY_PW.menu && BUY_PW.focus === 'profile-btn', `the menu's Buy AI credits closes the menu (focus back on the profile button); the buy buttons wait for the link (${JSON.stringify(BUY_PW)})`)
  const BUY_PO = await waitFor(`(() => { const n = document.querySelector('[data-testid="portal-open"]'); return n && window.__portal.opened.length === 1 && { opened: window.__portal.opened, text: n.textContent, role: n.getAttribute('role') } })()`)
  check(!!BUY_PO && BUY_PO.opened[0] === 'credits' && BUY_PO.text.includes('Continue as @tijan.lakay') && BUY_PO.role === 'status', `Buy AI credits opens the portal once, and says what to press there (${JSON.stringify(BUY_PO)})`)
  // Bought in the browser: the window gets focus back.
  await evaluate(`window.__portal.credits = 579; window.dispatchEvent(new Event('focus'))`)
  const BUY_PC = await waitFor(`(() => { const n = document.querySelector('[data-testid="portal-added"]'); const b = document.querySelector('[data-testid="credits-badge"]'); return n && b.textContent.includes('579') && { note: n.textContent, badge: b.textContent } })()`)
  check(!!BUY_PC && BUY_PC.note === '+100 credits added', `on focus: "+100 credits added" and the new balance in the top bar (${JSON.stringify(BUY_PC)})`)
  // Pro bought in the browser: found by the 15 s re-read (4 s here), without a focus.
  await evaluate(`window.__portal.pro = true`)
  const BUY_PP = await waitFor(`(() => { const n = document.querySelector('[data-testid="portal-pro"]'); const b = document.querySelector('[data-testid="profile-btn"]'); const crown = b && b.querySelector('[data-testid="pro-crown"]'); return n && crown && { note: n.textContent, name: b.textContent.trim(), getPro: !!document.querySelector('[data-testid="buy-settings-pro"]') } })()`, 80)
  check(!!BUY_PP && BUY_PP.note === "You're Pro now: Pro Monthly" && BUY_PP.name.includes('@tijan.lakay') && BUY_PP.name.includes('Petiht Pro') && !BUY_PP.getPro,
    `every 15 s: "You're Pro now" with Petiht's package name, a crown on the avatar, Get Pro gone from Settings (${JSON.stringify(BUY_PP)})`)
  await openMenu()
  const BUY_MP = await evaluate(`({ pro: document.querySelector('[data-testid="menu-pro"]').textContent.trim(), plan: document.querySelector('[data-testid="profile-plan"]').textContent, credits: document.querySelector('[data-testid="profile-credits"]').textContent })`)
  check(BUY_MP.pro === 'Manage Pro' && BUY_MP.plan === 'Petiht Pro · Pro Monthly' && BUY_MP.credits === '579 credits', `while Pro, the menu says "Manage Pro" and "Petiht Pro · Pro Monthly" (${JSON.stringify(BUY_MP)})`)
  await key('Escape', 'Escape', 27)
  await waitFor(`!document.querySelector('[data-testid="profile-menu"]')`)
  const BUY_PN = await evaluate(`(() => { ${PAGE_HELPERS} const s = document.querySelector('[data-testid="profile-btn"]').getBoundingClientRect()
    return { settingsFree: document.querySelector('[data-testid="profile-btn"]').contains(document.elementFromPoint(s.x + s.width / 2, s.y + s.height / 2)) } })()`)
  const BUY_PNA = await evaluate(audit('[data-testid="portal-notes"]'))
  check(BUY_PN.settingsFree && BUY_PNA.low.length === 0 && BUY_PNA.purples.length === 0 && BUY_PNA.unnamed.length === 0, `the notes: contrast, no purple, every control named, the header stays usable (${JSON.stringify({ ...BUY_PN, ...BUY_PNA })})`)
  if (process.env.PS_SHOT_DIR) {
    const { writeFileSync: write } = await import('node:fs')
    await evaluate(`document.querySelector('[data-testid="ps-scroll"]').scrollTop = 0; document.activeElement?.blur?.()`)
    await sleep(400)
    const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1200, height: 800, scale: 1 } })
    write(join(process.env.PS_SHOT_DIR, 'stub-host-buy.png'), Buffer.from(shot.result.data, 'base64'))
    console.log('screenshot: stub-host-buy.png')
  }
  // Too many links: Petiht's 429 in plain words; the buttons wait 2 seconds before the next try.
  await evaluate(`window.__portal.fail = 'TOO_MANY_LINKS'; document.querySelector('[data-testid="buy-settings-topup"]').click()`)
  const BUY_PE = await waitFor(`(() => { const n = document.querySelector('[data-testid="portal-open"]'); return n && n.getAttribute('role') === 'alert' && n.textContent })()`)
  await sleep(900)
  const BUY_PEd = await evaluate(`document.querySelector('[data-testid="buy-settings-topup"]').disabled`)
  await sleep(1600)
  const BUY_PEe = await evaluate(`!document.querySelector('[data-testid="buy-settings-topup"]').disabled && window.__portal.opened.length === 1`)
  check(BUY_PE?.startsWith('Too many tries. Wait a few minutes.') && BUY_PEd === true && BUY_PEe === true, `too many links: "Too many tries. Wait a few minutes.", the buttons wait 2 s, nothing opened (${BUY_PE}, ${BUY_PEd}, ${BUY_PEe})`)
  await evaluate(`document.querySelector('[data-testid="portal-added"] button').click()`)
  check(!!(await waitFor(`!document.querySelector('[data-testid="portal-added"]')`)), 'a note closes with its Close button')

  // 22. The look is saved with the settings: a restart (page reload) keeps it (spec halloween-theme HW12).
  const restart = async () => {
    await send('Page.reload', { ignoreCache: false })
    await sleep(400)
    return waitFor(`!!document.querySelector('[data-testid="ps-scroll"]') && document.querySelectorAll('[data-testid="tile"]').length === 8 && !!document.querySelector('[data-testid="credits-badge"]')?.textContent.includes('479')`, 60)
  }
  await setHalloween(true)
  const R1 = (await restart()) && (await evaluate(LOOK))
  check(!!R1 && R1.look === 'halloween' && R1.parts.includes('[data-testid="ghost-particles"]'), `on, restart: the Halloween look stays on (${R1 && R1.look})`)
  await setHalloween(false)
  const R2ok = await restart()
  const R2 = R2ok && (await evaluate(LOOK))
  await openSettings()
  const R2sw = await waitFor(`(() => { const s = document.querySelector('[data-testid="halloween-switch"]'); return s ? (s.checked ? 'on' : 'off') : null })()`)
  check(!!R2 && isPetiht(R2) && R2sw === 'off', `off, restart: it stays off, Petiht's own look (${JSON.stringify(R2 && { look: R2.look, switch: R2sw, parts: R2.parts })})`)

  // 23. The profile menu (spec profile-menu): the header has the logo, the credit chip and one profile button; the menu
  // by click and by keyboard, its 5 items in order, Esc / Tab / a click outside, focus back, inside a narrow window, both looks.
  await closeSettings()
  const MENU_STATE = `(() => { const m = document.querySelector('[data-testid="profile-menu"]'); const b = document.querySelector('[data-testid="profile-btn"]')
    return { open: !!m, expanded: b.getAttribute('aria-expanded'), chipExpanded: document.querySelector('[data-testid="credits-badge"]').getAttribute('aria-expanded'), focus: document.activeElement?.dataset.testid || document.activeElement?.id || document.activeElement?.tagName, menus: document.querySelectorAll('[role="menu"]').length } })()`
  const menuChecks = async (look) => {
    await evaluate(`document.querySelector('[data-testid="ps-scroll"]').scrollTop = 0; document.activeElement?.blur?.()`)
    const HD = await evaluate(`(() => { const h = document.querySelector('[data-testid="ps-header"]'); const b = h.querySelector('[data-testid="profile-btn"]')
      return { controls: [...h.querySelectorAll('button, a, input, select')].map((x) => x.dataset.testid), logo: !!h.querySelector('[data-testid="ps-logo"]'), title: h.querySelector('h1').textContent,
        haspopup: b.getAttribute('aria-haspopup'), expanded: b.getAttribute('aria-expanded'), controlsId: b.getAttribute('aria-controls'), chipPopup: h.querySelector('[data-testid="credits-badge"]').getAttribute('aria-haspopup'),
        name: b.textContent.trim(), caret: !!b.querySelector('.ps-profile-caret') } })()`)
    check(HD.controls.join('|') === 'credits-badge|profile-btn' && HD.logo && HD.title === 'Petiht Studio' && HD.haspopup === 'menu' && HD.expanded === 'false' && HD.chipPopup === 'menu' && HD.caret,
      `${look}: the header has only the logo, the credit chip and the profile button (aria-haspopup="menu", aria-expanded="false") (${JSON.stringify(HD)})`)
    // By click: the menu, the summary, the 5 items in order, focus on the first.
    await evaluate(`document.querySelector('[data-testid="profile-btn"]').click()`)
    const M = await waitFor(`(() => { const p = document.querySelector('[data-testid="profile-menu"]'); const m = p && p.querySelector('[role="menu"]'); if (!m) return null
      const items = [...m.children].map((x) => x.getAttribute('role') === 'separator' ? '—' : x.getAttribute('role') + ':' + x.textContent.trim())
      return { items, heights: [...m.querySelectorAll('[role="menuitem"]')].map((x) => Math.round(x.getBoundingClientRect().height)), focus: document.activeElement?.dataset.testid,
        summary: p.querySelector('[data-testid="profile-summary"]').textContent, id: m.id, expanded: document.querySelector('[data-testid="profile-btn"]').getAttribute('aria-expanded'),
        icons: [...m.querySelectorAll('[role="menuitem"] svg')].length } })()`)
    check(!!M && M.items.join('|') === 'menuitem:Buy AI credits|menuitem:Wallet · Add money|menuitem:Get Pro|menuitem:Settings|—|menuitem:Sign out' && M.icons === 5 && M.id === HD.controlsId && M.expanded === 'true',
      `${look}: a click opens role="menu" with Buy AI credits, Wallet · Add money, Get Pro, Settings, a separator, Sign out (${JSON.stringify(M && M.items)})`)
    check(!!M && M.focus === 'menu-credits' && M.heights.every((h) => h >= 40) && M.summary.includes('@manmanjo') && M.summary.includes('479 credits') && M.summary.includes('Free plan'),
      `${look}: focus on the first item, items at least 40 px, the summary with @username, credits and "Free plan" (${JSON.stringify(M && { focus: M.focus, h: M.heights, summary: M.summary })})`)
    const MA = await evaluate(audit('[data-testid="ps-header"]'))
    check(MA.low.length === 0 && MA.purples.length === 0 && MA.unnamed.length === 0, `${look}: the open menu: contrast, no purple, every control named (${JSON.stringify(MA)})`)
    if (process.env.PS_SHOT_DIR && look === "Petiht's look") {
      const { writeFileSync: write } = await import('node:fs')
      await sleep(400) // the caret's turn has finished
      const r = await evaluate(`(() => { const h = document.querySelector('[data-testid="ps-header"]').getBoundingClientRect(); const m = document.querySelector('[data-testid="profile-menu"]').getBoundingClientRect(); return { x: Math.max(0, m.right - 640), y: 0, w: Math.min(640, m.right + 12), h: m.bottom + 14 } })()`)
      const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 1 } })
      write(join(process.env.PS_SHOT_DIR, 'stub-host-profile-menu.png'), Buffer.from(shot.result.data, 'base64'))
      console.log('screenshot: stub-host-profile-menu.png')
    }
    // Arrows, Home, End move the focus (and wrap); Esc closes and gives focus back to the button.
    const moves = []
    for (const [k, code, kc] of [['ArrowDown', 'ArrowDown', 40], ['ArrowDown', 'ArrowDown', 40], ['End', 'End', 35], ['ArrowDown', 'ArrowDown', 40], ['ArrowUp', 'ArrowUp', 38], ['Home', 'Home', 36]]) {
      await key(k, code, kc)
      moves.push(await evaluate(`document.activeElement?.dataset.testid`))
    }
    check(moves.join(',') === 'menu-topup,menu-pro,menu-signout,menu-credits,menu-signout,menu-credits', `${look}: Arrow Down / Up, Home and End move through the items and wrap (${moves.join(', ')})`)
    await key('Escape', 'Escape', 27)
    const E1 = await waitFor(`(() => { const s = ${MENU_STATE}; return !s.open && s }) ()`)
    check(!!E1 && E1.focus === 'profile-btn' && E1.expanded === 'false', `${look}: Esc closes it and gives focus back to the profile button (${JSON.stringify(E1)})`)
    // By keyboard on the focused button: Enter, Space and Arrow Down open it on the first item (Arrow Up on the last); Tab closes it.
    const opened = []
    for (const [k, code, kc] of [['Enter', 'Enter', 13], [' ', 'Space', 32], ['ArrowDown', 'ArrowDown', 40], ['ArrowUp', 'ArrowUp', 38]]) {
      await evaluate(`document.querySelector('[data-testid="profile-btn"]').focus()`)
      if (k === ' ') { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code, windowsVirtualKeyCode: kc, text: ' ' }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code, windowsVirtualKeyCode: kc }) }
      else await key(k, code, kc)
      opened.push(await waitFor(`document.querySelector('[data-testid="profile-menu"]') && document.activeElement?.dataset.testid`))
      await key('Escape', 'Escape', 27)
      await waitFor(`!document.querySelector('[data-testid="profile-menu"]')`)
    }
    check(opened.join(',') === 'menu-credits,menu-credits,menu-credits,menu-signout', `${look}: Enter, Space and Arrow Down open it on the first item, Arrow Up on the last (${opened.join(', ')})`)
    await evaluate(`document.querySelector('[data-testid="profile-btn"]').focus()`)
    await key('ArrowDown', 'ArrowDown', 40)
    await waitFor(`!!document.querySelector('[data-testid="profile-menu"]')`)
    await key('ArrowDown', 'ArrowDown', 40)
    const FR = await evaluate(`(() => { const a = document.activeElement; const cs = getComputedStyle(a); return { item: a.dataset.testid, ring: cs.outlineStyle + ' ' + cs.outlineWidth, color: cs.outlineColor } })()`)
    check(FR.item === 'menu-topup' && FR.ring === 'solid 3px' && FR.color === 'rgb(245, 197, 24)', `${look}: from the keyboard, the focused item shows the 3 px yellow focus ring (${JSON.stringify(FR)})`)
    await key('Escape', 'Escape', 27)
    await waitFor(`!document.querySelector('[data-testid="profile-menu"]')`)
    await evaluate(`document.querySelector('[data-testid="profile-btn"]').focus()`)
    await key('Enter', 'Enter', 13)
    await waitFor(`!!document.querySelector('[data-testid="profile-menu"]')`)
    await key('Tab', 'Tab', 9)
    const T1 = await waitFor(`(() => { const s = ${MENU_STATE}; return !s.open && s }) ()`)
    check(!!T1, `${look}: Tab closes it (${JSON.stringify(T1)})`)
    // The credit chip opens the same menu; a click outside closes it; only one menu at a time.
    await evaluate(`document.querySelector('[data-testid="credits-badge"]').click()`)
    const C1 = await waitFor(`(() => { const s = ${MENU_STATE}; return s.open && s }) ()`)
    const out = await evaluate(`(() => { const r = document.querySelector('[data-testid="command-bar"]').getBoundingClientRect(); return { x: r.x + 20, y: r.y + r.height - 10 } })()`)
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: out.x, y: out.y, button: 'left', clickCount: 1 })
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: out.x, y: out.y, button: 'left', clickCount: 1 })
    const O1 = await waitFor(`(() => { const s = ${MENU_STATE}; return !s.open && s }) ()`)
    check(!!C1 && C1.chipExpanded === 'true' && C1.menus === 1 && !!O1, `${look}: the credit chip opens the same single menu; a click outside closes it (${JSON.stringify({ chip: C1, out: O1 })})`)
    // The menu's Settings item opens Settings.
    await openMenu()
    await evaluate(`document.querySelector('[data-testid="menu-settings"]').click()`)
    const S1 = await waitFor(`(() => !document.querySelector('[data-testid="profile-menu"]') && document.activeElement?.id === 'ps-settings')()`)
    check(!!S1, `${look}: Settings in the menu opens the Settings page`)
    await closeSettings()
  }
  await menuChecks("Petiht's look")
  // A narrow window: the menu stays inside the screen.
  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 760, deviceScaleFactor: 1, mobile: false })
  await sleep(300)
  await openMenu()
  const NW = await evaluate(`(() => { const r = document.querySelector('[data-testid="profile-menu"]').getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), w: innerWidth, align: document.querySelector('[data-testid="profile-menu"]').dataset.align } })()`)
  check(NW.left >= 0 && NW.right <= NW.w, `a 360 px window: the menu stays inside the screen (${JSON.stringify(NW)})`)
  await key('Escape', 'Escape', 27)
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false })
  await sleep(300)
  await setHalloween(true)
  await menuChecks('Halloween look')
  await setHalloween(false)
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
