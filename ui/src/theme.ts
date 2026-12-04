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
import { createContext, useContext } from 'react'

/** Petiht's own look ("B · Gallery with one command bar"), the default. */
const EVERYDAY = {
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
  /** The panels' frame and the Halloween glow (everyday: the plain border). */
  frame: '#2C333D',
  ember: '#F5C518',
}

/**
 * Haunted night (the owner's mockup, 4 Dec 2026): warm near-black, ember-orange frames,
 * candle gold, parchment for the light cards. Contrast (measured by the layout test):
 *   text #F7EEE3 on panel ~16:1, muted #D2C1AC ~10:1, parchment text #1F140B on #F6ECD9 ~16:1.
 */
const HAUNTED = {
  ...EVERYDAY,
  page: '#0B0806',
  panel: 'rgba(17, 11, 8, 0.9)',
  panel2: '#1F150E',
  border: '#4A3220',
  text: '#F7EEE3',
  muted: '#D2C1AC',
  light: '#F6ECD9',
  onLight: '#1F140B',
  ok: '#A6E35F',
  frame: 'rgba(255, 138, 31, 0.55)',
  ember: '#FF9A2E',
}

export type Palette = typeof EVERYDAY

/**
 * The palette in use. Petiht's own look unless the user turned the Halloween look on in
 * Settings → Appearance (spec halloween-theme HW12-HW15). StudioPage calls setLook() before its
 * children render, so every `C.x` read while rendering gets the chosen look.
 */
export let C: Palette = EVERYDAY

export function setLook(halloween: boolean): void {
  C = halloween ? HAUNTED : EVERYDAY
}

/** True while the Halloween look is on (Settings → Appearance; off by default). */
export const LookContext = createContext(false)
export function useHalloween(): boolean {
  return useContext(LookContext)
}

/** Our own class names, so hover and focus states work without the dashboard's CSS. Petiht's own look. */
const baseSheet = () => `
.ps-root, .ps-root * { box-sizing: border-box; }
.ps-root { position: relative; color: ${C.text}; background: ${C.page}; font: 14px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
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
.ps-demo { background: ${C.light} !important; color: ${C.onLight} !important; border: 2px dashed ${C.blue} !important; letter-spacing: .5px; }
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
/* Settings → Appearance: a switch (a checkbox with role="switch"); the off track keeps 3:1 against the panel. */
.ps-switch { display: inline-flex; align-items: center; gap: 10px; cursor: pointer; min-height: 40px; }
.ps-switch input { appearance: none; -webkit-appearance: none; margin: 0; flex: none; width: 46px; height: 26px; border-radius: 999px; border: 2px solid ${C.muted}; background: ${C.page}; position: relative; cursor: pointer; transition: background .15s, border-color .15s; }
.ps-switch input::after { content: ""; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 999px; background: ${C.muted}; transition: left .15s, background .15s; }
.ps-switch input:checked { background: ${C.yellow}; border-color: ${C.yellow}; }
.ps-switch input:checked::after { left: 23px; background: ${C.onYellow}; }
.ps-switch input:disabled { opacity: .55; cursor: not-allowed; }
@media (prefers-reduced-motion: reduce) { .ps-switch input, .ps-switch input::after { transition: none; } }
/* Register (spec registration RG1.5): gold, never red (red is the Make button's only). */
.ps-register-btn { background: ${C.yellow}; color: ${C.onYellow}; border-color: ${C.yellow}; font-weight: 700; }
.ps-register-btn:hover:not(:disabled) { border-color: ${C.text}; }
.ps-register { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 0; border-radius: 16px; overflow: hidden; border: 1px solid ${C.frame}; background: ${C.panel}; }
.ps-register-hero { padding: 28px 28px 24px; background: radial-gradient(ellipse 380px 260px at 20% 0%, rgba(245,197,24,.18), transparent 70%), linear-gradient(160deg, ${C.panel2} 0%, ${C.page} 100%); border-right: 1px solid ${C.border}; }
.ps-register-title { margin: 0 0 8px; font-size: 26px; line-height: 1.2; color: ${C.text}; }
.ps-register-lead { margin: 0 0 18px; color: ${C.muted}; font-size: 15px; line-height: 1.5; }
.ps-register-perks { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
.ps-register-perks li { display: flex; gap: 12px; align-items: flex-start; line-height: 1.45; }
.ps-register-ico { width: 34px; height: 34px; border-radius: 999px; display: grid; place-items: center; flex: none; background: ${C.yellow}; color: ${C.onYellow}; }
.ps-register-card { position: relative; padding: 24px 28px; }
.ps-register-close { position: absolute; top: 14px; right: 14px; }
.ps-register-form-h { margin: 0 44px 14px 0; font-size: 18px; }
.ps-register-card [data-testid="su-submit"], .ps-register-card [data-testid="su-activate"] { background: ${C.yellow}; color: ${C.onYellow}; border-color: ${C.yellow}; font-weight: 700; }
.ps-register-card [data-testid="su-submit"]:hover:not(:disabled), .ps-register-card [data-testid="su-activate"]:hover:not(:disabled) { border-color: ${C.text}; }
/* Buy on Petiht's site (spec petiht-portal): gold for Buy AI credits, the others plain; never red. */
.ps-buy { display: inline-flex; gap: 8px; flex-wrap: wrap; align-items: center; vertical-align: middle; }
.ps-buy-btn svg { color: ${C.yellow}; flex: none; }
.ps-buy-main { background: ${C.yellow}; color: ${C.onYellow}; border-color: ${C.yellow}; font-weight: 700; }
.ps-buy-main svg { color: ${C.onYellow}; }
.ps-buy-main:hover:not(:disabled) { border-color: ${C.text}; }
.ps-buy-compact .ps-btn { min-height: 36px; padding: 6px 10px; }
.ps-buy-compact .ps-buy-icon { min-width: 40px; justify-content: center; }
.ps-err-buy .ps-buy { margin-top: 8px; display: flex; }
/* Anchored to the app (the page root is positioned and does not scroll), above the scroll area. */
.ps-portal-notes { position: absolute; right: 16px; bottom: 16px; z-index: 7; display: grid; gap: 8px; width: min(420px, calc(100% - 32px)); }
.ps-portal-note { display: flex; gap: 10px; align-items: flex-start; padding: 12px 12px 12px 14px; border-radius: 12px; background: ${C.panel2}; color: ${C.text}; border: 1px solid ${C.border}; border-left: 4px solid ${C.yellow}; box-shadow: 0 8px 28px rgba(0,0,0,.55); line-height: 1.45; }
.ps-portal-note-ok { border-left-color: ${C.ok}; }
.ps-portal-note svg { color: ${C.yellow}; }
.ps-portal-x { position: static; flex: none; }
/* Profile menu (spec profile-menu): the credit chip, the profile button and its drop-down, in both looks. */
.ps-profile { position: relative; display: inline-flex; align-items: center; gap: 8px; }
.ps-credit-chip { min-height: 36px; padding: 3px 12px 3px 4px; gap: 6px; font-size: 13px; cursor: pointer; }
.ps-credit-chip .ps-pill-ico { width: 26px; height: 26px; }
.ps-credit-chip:hover { box-shadow: 0 0 0 2px ${C.text}; }
.ps-profile-btn { cursor: pointer; padding: 4px 10px 4px 5px; gap: 8px; }
.ps-profile-btn:hover, .ps-profile-btn[aria-expanded="true"] { border-color: ${C.yellow}; }
.ps-profile-name { font-weight: 600; white-space: nowrap; max-width: 180px; overflow: hidden; text-overflow: ellipsis; }
.ps-profile-caret { color: ${C.yellow}; flex: none; transition: transform .15s; }
.ps-profile-btn[aria-expanded="true"] .ps-profile-caret { transform: rotate(180deg); }
.ps-avatar-sm { position: relative; border-radius: 999px; display: grid; place-items: center; color: #FFFFFF; font-weight: 800; flex: none; }
.ps-avatar-crown { position: absolute; top: -7px; right: -7px; width: 18px; height: 18px; border-radius: 999px; background: ${C.yellow}; color: ${C.onYellow}; display: grid; place-items: center; box-shadow: 0 0 0 2px ${C.panel2}; }
.ps-menu { position: absolute; top: calc(100% + 8px); right: 0; z-index: 30; width: 300px; max-width: calc(100vw - 16px); padding: 6px; border-radius: 12px; background: ${C.panel2}; color: ${C.text}; border: 1px solid ${C.border}; box-shadow: 0 14px 36px rgba(0,0,0,.55); text-align: left; }
.ps-menu-left { right: auto; left: 0; }
.ps-menu-head { display: flex; gap: 12px; align-items: center; padding: 10px 10px 12px; margin-bottom: 6px; border-bottom: 1px solid ${C.border}; }
.ps-menu-name { font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ps-menu-sub { color: ${C.muted}; font-size: 13px; line-height: 1.4; }
.ps-menu-item { display: flex; width: 100%; align-items: center; gap: 10px; min-height: 42px; padding: 8px 12px; border: none; border-radius: 8px; background: none; color: ${C.text}; cursor: pointer; text-align: left; }
.ps-menu-item svg { color: ${C.yellow}; flex: none; }
.ps-menu-item:hover, .ps-menu-item:focus { background: ${C.page}; }
.ps-root .ps-menu-item:focus-visible { outline-offset: -3px; }
.ps-menu-sep { height: 1px; margin: 6px 4px; background: ${C.border}; }
@media (prefers-reduced-motion: reduce) { .ps-profile-caret { transition: none; } }
`

/** The Halloween look's rules (spec halloween-theme), only in the page while the switch is on. */
const halloweenSheet = () => `
/* Halloween look (spec halloween-theme), only under .ps-hw. Candle-yellow glow and ghost white, the Haiti palette only. */
.ps-hw { position: relative; }
.ps-hw .ps-head { background: radial-gradient(ellipse 420px 90px at 12% 0%, rgba(245,197,24,.16), transparent 70%), linear-gradient(180deg, ${C.panel} 0%, ${C.page} 100%); }
.ps-hw .ps-head-logo { box-shadow: 0 0 0 2px ${C.yellow}, 0 0 18px 2px rgba(245,197,24,.45); }
.ps-hw .ps-chip[aria-checked="true"] { box-shadow: 0 0 14px 1px rgba(245,197,24,.45); }
.ps-hw .ps-chip:hover svg { animation: ps-wiggle .5s ease-in-out; }
.ps-spooky { position: absolute; inset: 0; z-index: 4; pointer-events: none; overflow: hidden; container-type: size; }
.ps-rise { position: absolute; top: 100%; display: block; opacity: 0; animation-name: ps-rise; animation-timing-function: linear; animation-iteration-count: infinite; will-change: transform, opacity; }
.ps-sway { display: block; animation-name: ps-sway; animation-timing-function: ease-in-out; animation-iteration-count: infinite; animation-direction: alternate; }
.ps-ember { border-radius: 999px; background: ${C.yellow}; box-shadow: 0 0 6px 1px rgba(245,197,24,.7); }
.ps-bats { position: absolute; top: 6px; left: min(44%, 440px); display: flex; gap: 26px; pointer-events: none; animation: ps-drift 7s ease-in-out infinite alternate; }
.ps-bat { transform-origin: center; animation: ps-flap .42s ease-in-out infinite alternate; }
.ps-bat-b { width: 24px; margin-top: 14px; animation-delay: -.2s; }
.ps-web { position: absolute; top: 0; right: 0; z-index: -1; pointer-events: none; border-top-right-radius: 14px; }
@keyframes ps-rise { 0% { transform: translateY(0); opacity: 0; } 8% { opacity: var(--ps-o); } 85% { opacity: var(--ps-o); } 100% { transform: translateY(calc(-100cqh - 130%)); opacity: 0; } }
@keyframes ps-sway { from { transform: translateX(calc(var(--ps-sway) * -1)) rotate(var(--ps-tilt)); } to { transform: translateX(var(--ps-sway)) rotate(calc(var(--ps-tilt) * -1)); } }
@keyframes ps-flap { from { transform: scaleY(1); } to { transform: scaleY(.4); } }
@keyframes ps-drift { from { transform: translate(0, 0); } to { transform: translate(60px, 6px); } }
@keyframes ps-wiggle { 0%, 100% { transform: rotate(0); } 30% { transform: rotate(-14deg); } 65% { transform: rotate(10deg); } }
@media (prefers-reduced-motion: reduce) { .ps-spooky, .ps-bats { display: none; } .ps-hw .ps-chip:hover svg { animation: none; } }
/* Haunted night v2 (the owner's mockup): the scene behind, warm frames, serif titles. */
.ps-hw { container: ps-hw / inline-size; background: radial-gradient(ellipse 900px 420px at 58% -80px, #2A160A 0%, transparent 70%), radial-gradient(ellipse 420px 380px at 0% 0%, #22120A 0%, transparent 70%), ${C.page}; }
.ps-hw > [data-testid="ps-scroll"] { position: relative; z-index: 1; }
/* A preview (.ps-lb) lives inside the scroll area's layer; while one is open, that layer goes above the sticky header (z 5) so the header never covers the preview's buttons. */
.ps-hw > [data-testid="ps-scroll"]:has(.ps-lb) { z-index: 6; }
.ps-hw .ps-head { background: linear-gradient(180deg, rgba(8,5,3,.55) 0%, rgba(8,5,3,0) 100%); border-bottom: none; padding-top: 18px; padding-bottom: 14px; }
.ps-hw .ps-head-title { font-family: Georgia, "Palatino Linotype", "Book Antiqua", "Times New Roman", serif; font-size: 34px !important; font-weight: 700 !important; color: #FFF1D6; letter-spacing: .5px; text-shadow: 0 0 18px rgba(255,140,30,.55), 0 2px 0 #000; }
.ps-hw .ps-head-tag { font-family: Georgia, "Palatino Linotype", "Times New Roman", serif; font-style: italic; font-size: 15px !important; color: ${C.yellow} !important; text-shadow: 0 1px 0 #000; }
.ps-hw .ps-head-logo { width: 64px; height: 64px; box-shadow: 0 0 0 3px #E8891F, 0 0 26px 6px rgba(255,138,31,.55); }
.ps-hw .ps-logo-wrap { position: relative; flex: none; }
.ps-logo-hat { position: absolute; left: -14px; top: -26px; transform: rotate(-16deg); pointer-events: none; }
.ps-hw .ps-pill, .ps-hw .ps-head .ps-btn { background: rgba(14,9,6,.85); border-color: #6A4524; }
.ps-hw .ps-head .ps-register-btn { background: ${C.yellow}; color: ${C.onYellow}; border-color: ${C.yellow}; box-shadow: 0 0 14px rgba(245,197,24,.4); }
.ps-hw .ps-head .ps-buy-main { background: ${C.yellow}; color: ${C.onYellow}; border-color: ${C.yellow}; }
.ps-hw .ps-credits { background: rgba(14,9,6,.9) !important; color: ${C.yellow} !important; border: 1.5px solid ${C.yellow} !important; box-shadow: 0 0 14px rgba(245,197,24,.4); }
.ps-hw .ps-credits .ps-pill-ico { background: none !important; color: ${C.yellow} !important; }
.ps-hw .ps-chip { border-radius: 12px; padding: 6px 11px; gap: 7px; font-size: 13px; background: rgba(20,12,7,.92); border-color: rgba(255,138,31,.55); color: #F7EEE3; box-shadow: inset 0 0 10px rgba(255,120,20,.12); }
.ps-hw .ps-chip svg { color: #FFB13B; }
.ps-hw .ps-chip:hover { border-color: #FFB13B; box-shadow: 0 0 12px rgba(255,138,31,.45); }
.ps-hw .ps-chip[aria-checked="true"] { background: ${C.yellow}; color: ${C.onYellow}; border-color: ${C.yellow}; }
.ps-hw .ps-chip[aria-checked="true"] svg { color: ${C.onYellow}; }
.ps-hw .ps-bar-card { border-color: rgba(255,138,31,.85) !important; box-shadow: 0 0 22px rgba(255,120,20,.35), inset 0 0 26px rgba(255,100,10,.08) !important; }
.ps-hw .ps-bar-input { background: rgba(8,5,3,.85); border-color: #5A3A1E; font-style: italic; }
.ps-hw .ps-bar-input:not(:placeholder-shown) { font-style: normal; }
.ps-hw .ps-make { background-image: linear-gradient(180deg, #F0405C 0%, #D21034 50%, #A10A26 100%); box-shadow: 0 0 18px rgba(230,40,30,.4); }
.ps-hw .ps-make .ps-drip { position: absolute; left: 6%; right: 6%; bottom: -14px; height: 16px; width: 88%; color: #D21034; pointer-events: none; }
.ps-hw .ps-bar-make { position: relative; font-family: Georgia, "Times New Roman", serif; font-size: 19px; }
.ps-hw h2 { font-family: Georgia, "Palatino Linotype", "Book Antiqua", "Times New Roman", serif; font-style: italic; color: #FFE7BD; letter-spacing: .3px; }
.ps-hw .ps-flourish { display: inline-block; width: 90px; height: 2px; margin-left: 12px; vertical-align: middle; background: linear-gradient(90deg, #FF8A1F, rgba(255,138,31,0)); border-radius: 2px; }
.ps-hw .ps-h-ico { color: #FFB13B; vertical-align: -5px; margin-right: 8px; }
.ps-hw .ps-job-row { background: rgba(30,20,13,.75) !important; border: 1px solid rgba(255,138,31,.12); }
.ps-hw .ps-job-thumb { width: 30px; height: 30px; border-radius: 6px; display: inline-grid; place-items: center; background: #2B1E14; color: #CBB79E; flex: none; }
.ps-scene { position: absolute; inset: 0; z-index: 0; pointer-events: none; overflow: hidden; }
.ps-scene > * { position: absolute; }
.ps-moon-glow { left: calc(50% - 160px); top: -220px; width: 560px; height: 460px; background: radial-gradient(circle, rgba(255,150,40,.35) 0%, rgba(255,120,20,.12) 40%, transparent 70%); }
.ps-moon { left: calc(50% + 20px); top: -40px; filter: drop-shadow(0 0 30px rgba(255,160,60,.6)); }
.ps-house { left: calc(50% + 70px); top: 0; }
.ps-scene-bats { left: calc(50% - 250px); top: 6px; }
.ps-tree { left: -20px; top: -10px; }
.ps-web-big { right: 0; top: 70px; }
.ps-cauldron { left: 0; top: 150px; }
.ps-lantern { left: 22px; top: 360px; transform-origin: 50% 0; animation: ps-swing 4s ease-in-out infinite alternate; }
.ps-lamp { filter: drop-shadow(0 0 10px rgba(255,170,60,.9)); }
.ps-jack { right: 8px; top: 196px; filter: drop-shadow(0 0 16px rgba(255,130,20,.65)); }
.ps-ghost-big { right: 6px; top: 320px; animation: ps-float 6s ease-in-out infinite alternate; }
.ps-fence { left: 0; bottom: 70px; }
.ps-jack-low { left: -10px; bottom: -10px; filter: drop-shadow(0 0 18px rgba(255,130,20,.7)); }
.ps-jack-small { left: 104px; bottom: 6px; filter: drop-shadow(0 0 10px rgba(255,130,20,.6)); }
.ps-tomb { right: -2px; bottom: -6px; width: 100px; } .ps-tomb svg { width: 100%; height: auto; display: block; }
.ps-tomb-text { position: absolute; left: 18%; right: 14%; top: 36%; text-align: center; font-family: Georgia, "Times New Roman", serif; font-style: italic; font-size: 10.5px; line-height: 1.3; color: #ECE3D6; text-transform: uppercase; text-shadow: 0 1px 0 #000; }
.ps-fog { left: -10%; right: -10%; height: 220px; bottom: -40px; background: radial-gradient(ellipse at 30% 60%, rgba(220,214,205,.12), transparent 60%), radial-gradient(ellipse at 75% 40%, rgba(220,214,205,.10), transparent 55%); animation: ps-fog 26s ease-in-out infinite alternate; }
.ps-fog-b { bottom: 120px; opacity: .6; animation-duration: 34s; animation-direction: alternate-reverse; }
.ps-cauldron .ps-smoke { animation: ps-smoke 3.2s ease-in-out infinite alternate; transform-origin: 50% 100%; }
.ps-brew { filter: drop-shadow(0 0 10px rgba(110,255,60,.85)); }
@keyframes ps-swing { from { transform: rotate(-6deg); } to { transform: rotate(6deg); } }
@keyframes ps-float { from { transform: translateY(0) rotate(-2deg); } to { transform: translateY(-18px) rotate(2deg); } }
@keyframes ps-fog { from { transform: translateX(-4%); } to { transform: translateX(4%); } }
@keyframes ps-smoke { from { transform: scaleY(.9) translateX(-2px); opacity: .8; } to { transform: scaleY(1.12) translateX(3px); opacity: 1; } }
@container ps-hw (min-width: 980px) { .ps-hw [data-testid="ps-scroll"] { padding-left: 112px !important; padding-right: 96px !important; } .ps-hw .ps-head { padding-left: 34px; padding-right: 30px; } }
@container ps-hw (max-width: 979px) { .ps-tree, .ps-cauldron, .ps-lantern, .ps-jack, .ps-ghost-big, .ps-fence, .ps-jack-low, .ps-jack-small, .ps-tomb, .ps-web-big { display: none; } }
@media (prefers-reduced-motion: reduce) { .ps-lantern, .ps-ghost-big, .ps-fog, .ps-cauldron .ps-smoke { animation: none; } }
`

/** The page's style sheet for the look in use (call after setLook). */
export function styleSheet(halloween: boolean): string {
  return baseSheet() + (halloween ? halloweenSheet() : '')
}
