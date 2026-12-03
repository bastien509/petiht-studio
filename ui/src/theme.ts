/**
 * "B · Gallery with one command bar" colors. Haiti palette only (checked by
 * tests/test_ui_source.py and in the browser by test/layout.test.mjs).
 * Contrast (WCAG, measured by the layout test in the browser):
 *   text     #F2F4F7 on panel #171B21   ~15.8:1
 *   muted    #B9C0CA on panel #171B21   ~9.6:1
 *   Make     #FFFFFF on red  #D21034    ~5.6:1
 *   badge    #1A1300 on yellow #F5C518  ~11.6:1
 *   light    #121826 on #F4F6FB         ~16:1, blue #00209F on #F4F6FB ~11.9:1
 */
export const C = {
  page: '#0F1216',
  panel: '#171B21',
  panel2: '#1E232B',
  border: '#2C333D',
  text: '#F2F4F7',
  muted: '#B9C0CA',
  yellow: '#F5C518',
  onYellow: '#1A1300',
  red: '#D21034',
  onRed: '#FFFFFF',
  light: '#F4F6FB',
  onLight: '#121826',
  blue: '#00209F',
  ok: '#8FE3A1',
} as const

/** Our own class names, so hover and focus states work without the dashboard's CSS. */
export const STYLE_SHEET = `
.ps-root, .ps-root * { box-sizing: border-box; }
.ps-root { color: ${C.text}; background: ${C.page}; font: 14px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
.ps-root button, .ps-root input, .ps-root textarea, .ps-root select { font: inherit; }
.ps-root :focus { outline: none; }
.ps-root :focus-visible { outline: 3px solid ${C.yellow}; outline-offset: 2px; }
.ps-root section[tabindex="-1"]:focus-visible { outline: none; }
.ps-root .ps-on-light :focus-visible, .ps-root .ps-on-light:focus-visible { outline-color: ${C.blue}; }
.ps-root input::placeholder, .ps-root textarea::placeholder { color: #9AA3AF; opacity: 1; }
.ps-btn { min-height: 40px; padding: 8px 14px; border-radius: 8px; border: 1px solid ${C.border}; background: ${C.panel2}; color: ${C.text}; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
.ps-btn:hover:not(:disabled) { border-color: ${C.yellow}; }
.ps-btn:disabled { opacity: .55; cursor: not-allowed; }
.ps-make { background: ${C.red}; border-color: ${C.red}; color: ${C.onRed}; font-weight: 700; }
.ps-make:hover:not(:disabled) { border-color: ${C.onRed}; }
.ps-chip { min-height: 40px; padding: 6px 14px; border-radius: 999px; border: 1px solid ${C.border}; background: ${C.panel2}; color: ${C.text}; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; }
.ps-chip:hover { border-color: ${C.yellow}; }
.ps-chip[aria-checked="true"] { background: ${C.yellow}; color: ${C.onYellow}; border-color: ${C.yellow}; font-weight: 700; }
.ps-chip svg { color: ${C.yellow}; flex: none; }
.ps-chip[aria-checked="true"] svg { color: ${C.onYellow}; }
.ps-tile-media:hover img { transform: scale(1.03); }
.ps-tile-media img { transition: transform .15s; }
.ps-thumb { background: ${C.page}; border: 1px solid ${C.border}; border-radius: 10px; object-fit: contain; display: block; }
.ps-x { position: absolute; top: 4px; right: 4px; width: 26px; height: 26px; border-radius: 999px; border: 1px solid ${C.border}; background: rgba(15,18,22,.88); color: ${C.text}; display: grid; place-items: center; cursor: pointer; padding: 0; }
.ps-x:hover { border-color: ${C.yellow}; }
@media (prefers-reduced-motion: reduce) { .ps-tile-media img { transition: none; } }
.ps-input { width: 100%; min-height: 40px; padding: 8px 10px; border-radius: 8px; border: 1px solid ${C.border}; background: ${C.page}; color: ${C.text}; }
.ps-input:focus-visible { border-color: ${C.yellow}; }
.ps-drop { border: 2px dashed #5B6573; border-radius: 12px; padding: 20px; text-align: center; color: ${C.muted}; cursor: pointer; background: ${C.page}; }
.ps-drop:hover, .ps-drop[data-over="true"] { border-color: ${C.yellow}; color: ${C.text}; }
.ps-card-choice { border: 2px solid ${C.border}; border-radius: 10px; padding: 8px 12px; background: ${C.panel2}; color: ${C.text}; cursor: pointer; min-height: 40px; }
.ps-card-choice[aria-checked="true"] { background: ${C.light}; color: ${C.onLight}; border-color: ${C.blue}; font-weight: 700; }
.ps-card-choice[aria-checked="true"]:focus-visible { outline-color: ${C.blue}; }
.ps-tile { position: relative; border: 1px solid ${C.border}; border-radius: 12px; overflow: hidden; background: ${C.panel}; }
.ps-tile .ps-actions { opacity: 0; transition: opacity .12s; }
.ps-tile:hover .ps-actions, .ps-tile:focus-within .ps-actions { opacity: 1; }
.ps-act { min-height: 34px; padding: 4px 8px; border-radius: 6px; border: 1px solid ${C.border}; background: ${C.page}; color: ${C.text}; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; font-size: 12px; }
.ps-act:hover:not(:disabled) { border-color: ${C.yellow}; }
.ps-act:disabled { opacity: .5; cursor: not-allowed; }
.ps-link { background: none; border: none; color: ${C.yellow}; text-decoration: underline; cursor: pointer; padding: 0; }
.ps-lb { position: fixed; inset: 0; z-index: 60; background: rgba(6,8,10,.9); display: grid; place-items: center; padding: 16px; }
.ps-lb-box { width: min(1200px, 100%); max-height: 100%; display: flex; flex-direction: column; background: ${C.panel}; border: 1px solid ${C.border}; border-radius: 16px; overflow: hidden; }
.ps-lb-bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 12px 16px; border-bottom: 1px solid ${C.border}; }
.ps-lb-title { margin: 0; font-size: 16px; flex: 1 1 200px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ps-lb-stage { position: relative; display: grid; place-items: center; background: #050608; min-height: 240px; padding: 12px 56px; }
.ps-lb-media { display: block; max-width: 100%; max-height: calc(100vh - 170px); object-fit: contain; border-radius: 8px; }
.ps-lb-arrow { position: absolute; top: 50%; transform: translateY(-50%); width: 44px; height: 44px; border-radius: 999px; border: 1px solid ${C.border}; background: rgba(15,18,22,.85); color: ${C.text}; display: grid; place-items: center; cursor: pointer; padding: 0; }
.ps-lb-arrow:hover { border-color: ${C.yellow}; color: ${C.yellow}; }
@media (max-width: 640px) { .ps-lb-stage { padding: 8px; } .ps-lb-arrow { top: auto; bottom: 8px; transform: none; } }
.ps-zoom { position: relative; padding: 0; border: none; background: none; cursor: zoom-in; display: block; border-radius: 10px; }
.ps-zoom .ps-zoom-tag { position: absolute; right: 6px; bottom: 6px; width: 28px; height: 28px; border-radius: 999px; background: rgba(15,18,22,.85); border: 1px solid ${C.border}; display: grid; place-items: center; color: ${C.yellow}; }
.ps-head { position: sticky; top: 0; z-index: 5; display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 14px 24px; background: linear-gradient(180deg, ${C.panel} 0%, ${C.page} 100%); border-bottom: 1px solid ${C.border}; }
.ps-head-brand { display: flex; align-items: center; gap: 12px; flex: 1 1 260px; min-width: 0; }
.ps-head-logo { width: 48px; height: 48px; border-radius: 999px; flex: none; box-shadow: 0 0 0 2px ${C.yellow}; }
.ps-head-tools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.ps-pill { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 4px 14px 4px 6px; border-radius: 999px; border: 1px solid ${C.border}; background: ${C.panel2}; color: ${C.text}; }
.ps-pill-ico { width: 30px; height: 30px; border-radius: 999px; display: grid; place-items: center; flex: none; }
.ps-icon-btn { width: 40px; height: 40px; padding: 0; justify-content: center; }
@media (max-width: 560px) { .ps-head { padding: 12px 14px; } .ps-head-tools { width: 100%; justify-content: flex-start; } .ps-hide-sm { display: none; } }
.ps-seg { display: inline-flex; padding: 4px; gap: 4px; border-radius: 12px; background: ${C.page}; border: 1px solid ${C.border}; flex-wrap: wrap; }
.ps-seg button { min-height: 38px; padding: 6px 14px; border-radius: 9px; border: none; background: none; color: ${C.text}; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
.ps-seg button[aria-selected="true"] { background: ${C.yellow}; color: ${C.onYellow}; font-weight: 700; }
.ps-card { background: ${C.panel2}; border: 1px solid ${C.border}; border-radius: 12px; padding: 14px; }
.ps-grid2 { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(min(320px, 100%), 1fr)); align-items: start; }
.ps-step { display: flex; align-items: center; gap: 10px; margin: 0 0 10px; font-size: 15px; }
.ps-step b { width: 26px; height: 26px; border-radius: 999px; background: ${C.yellow}; color: ${C.onYellow}; display: grid; place-items: center; font-size: 13px; flex: none; }
.ps-tag { display: inline-flex; align-items: center; min-height: 32px; padding: 2px 10px; border-radius: 999px; border: 1px solid ${C.yellow}; color: ${C.yellow}; background: none; cursor: pointer; font-weight: 700; font-size: 13px; }
.ps-tag:hover { background: ${C.yellow}; color: ${C.onYellow}; }
.ps-avatar { width: 56px; height: 56px; border-radius: 999px; object-fit: cover; background: ${C.page}; border: 2px solid ${C.border}; flex: none; display: grid; place-items: center; color: ${C.yellow}; font-weight: 800; overflow: hidden; }
.ps-row { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border: 1px solid ${C.border}; border-radius: 12px; background: ${C.panel2}; }
.ps-row-btn { width: 100%; text-align: left; cursor: pointer; color: ${C.text}; font: inherit; }
.ps-row-btn:hover { border-color: ${C.yellow}; }
.ps-badge { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; background: rgba(15,18,22,.82); color: ${C.text}; border: 1px solid ${C.border}; }
.ps-sr { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
@media (prefers-reduced-motion: reduce) { .ps-tile .ps-actions { transition: none; } }
`
