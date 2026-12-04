/**
 * The Halloween look (spec halloween-theme): an icon set drawn here, ghost particles and a
 * few decorations. Everything is decorative (aria-hidden, no pointer events) and off with
 * prefers-reduced-motion. Haiti palette only (security rule 8). Drawn only while the
 * Halloween look is on (Settings → Appearance; off by default, Petiht's own look first).
 */
import { useMemo, type SVGProps } from 'react'
import { C } from './theme'

type IconProps = SVGProps<SVGSVGElement> & { size?: number; color?: string }
export type HIcon = (p: IconProps) => JSX.Element

/** One line style for all: 24 px grid, 2 px round strokes, currentColor (like the rest of the page). */
export function icon(name: string, body: JSX.Element): HIcon {
  const Icon = ({ size = 24, color, style, ...rest }: IconProps) => (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" data-icon={name} style={{ color, ...style }} {...rest}>
      {body}
    </svg>
  )
  Icon.displayName = `Halloween(${name})`
  return Icon
}

export const PotionIcon = icon('potion', (
  <>
    <path d="M9.5 3h5" />
    <path d="M10.5 3v4.4a6.5 6.5 0 1 0 3 0V3" />
    <path d="M6.2 14.5h11.6" />
    <circle cx="10" cy="17.3" r="0.9" fill="currentColor" stroke="none" />
    <circle cx="13.6" cy="16.6" r="0.7" fill="currentColor" stroke="none" />
  </>
))

export const GhostIcon = icon('ghost', (
  <>
    <path d="M5 21V10a7 7 0 0 1 14 0v11l-2.3-1.8-2.3 1.8-2.4-1.8-2.4 1.8-2.3-1.8Z" />
    <circle cx="9.5" cy="10.5" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="14.5" cy="10.5" r="1.1" fill="currentColor" stroke="none" />
    <path d="M11 14.5a1.2 1.2 0 0 0 2 0" />
  </>
))

export const BatIcon = icon('bat', (
  <>
    {/* A filled silhouette: wings, ears, body (lines alone read as a moustache at 16 px). */}
    <path d="M1.5 9.5c2.7-.9 5.2-.4 6.8 1L9.6 7.6l1.2 1.5h2.4l1.2-1.5 1.3 2.9c1.6-1.4 4.1-1.9 6.8-1-1.7 1.5-2.2 3.5-2 5.6-1.5-1-3.3-1.2-4.8-.4-.3 1.6-1.6 2.9-3.7 3.7-2.1-.8-3.4-2.1-3.7-3.7-1.5-.8-3.3-.6-4.8.4.2-2.1-.3-4.1-2-5.6Z" fill="currentColor" strokeWidth={1} />
  </>
))

export const CauldronIcon = icon('cauldron', (
  <>
    <path d="M3.5 10.5h17" />
    <path d="M5 10.5c0 4.6 3 7.6 7 7.6s7-3 7-7.6" />
    <path d="M7.5 17 6 20.5M16.5 17l1.5 3.5" />
    <circle cx="9.5" cy="6.5" r="1.6" />
    <circle cx="14.2" cy="5" r="1.1" />
    <circle cx="12" cy="2.4" r="0.6" fill="currentColor" stroke="none" />
  </>
))

export const WitchHatIcon = icon('witch-hat', (
  <>
    <path d="M3 18.2c2.6 1.7 15.4 1.7 18 0" />
    <path d="m6.8 17.6 4.4-13.3a.6.6 0 0 1 1.1-.1l1.6 4.3-1.3.7 4.6 8.4" />
    <path d="M8 14.4h8.2" />
  </>
))

export const PumpkinIcon = icon('pumpkin', (
  <>
    <path d="M12 6.2V3.8c0-.8.6-1.4 1.6-1.3" />
    <path d="M12 6.2c-2-1.2-5-.8-6.8 1.3-1.9 2.3-1.9 7.1 0 9.6 1.8 2.4 4.6 2.6 6.8 1.5 2.2 1.1 5 .9 6.8-1.5 1.9-2.5 1.9-7.3 0-9.6C17 5.4 14 5 12 6.2Z" />
    <path d="m8.2 11.4 1.3-1.8 1.3 1.8Z" fill="currentColor" />
    <path d="m13.2 11.4 1.3-1.8 1.3 1.8Z" fill="currentColor" />
    <path d="m8 14.4 1.3 1 1.4-1 1.3 1 1.3-1 1.4 1 1.3-1" />
  </>
))

export const MoonStarIcon = icon('moon-star', (
  <>
    <path d="M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1Z" />
    <path d="m17 3 .6 1.5L19 5l-1.4.6L17 7l-.6-1.4L15 5l1.4-.5Z" fill="currentColor" strokeWidth={1} />
  </>
))

export const CandleIcon = icon('candle', (
  <>
    <path d="M12 3c1.6 1.8 2.1 3 2.1 4.1a2.1 2.1 0 0 1-4.2 0c0-1.1.5-2.3 2.1-4.1Z" />
    <path d="M9 11h6v10H9Z" />
    <path d="M11.2 11v2.8" />
    <path d="M5.5 21h13" />
  </>
))

export const SpellBookIcon = icon('spell-book', (
  <>
    <path d="M4.5 19V5a2 2 0 0 1 2-2H19v16H6.5a2 2 0 0 0 0 4H19" />
    <path d="m12 6.5.9 1.9 2.1.3-1.5 1.5.4 2.1-1.9-1-1.9 1 .4-2.1L9 8.7l2.1-.3Z" fill="currentColor" strokeWidth={1} />
  </>
))

export const WandIcon = icon('wand', (
  <>
    <path d="m4 20 11-11" />
    <path d="m14 7 3 3" />
    <path d="m18 2.5.6 1.6 1.6.6-1.6.6L18 6.9l-.6-1.6-1.6-.6 1.6-.6Z" fill="currentColor" strokeWidth={1} />
    <path d="M8 3.5v2.5M6.8 4.8h2.5" />
    <path d="M20 11v2.5M18.8 12.2h2.5" />
  </>
))

/** A small seeded random, so the particles are the same on every render. */
function rand(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

const GHOST_PATH = 'M2 22V9a8 8 0 0 1 16 0v13l-2.7-2-2.6 2-2.7-2-2.7 2-2.6-2Z'

/** Ghosts and embers drifting up over the page (HW1). Hidden with reduced motion (CSS). */
export function GhostParticles({ ghosts = 12, embers = 10 }: { ghosts?: number; embers?: number }) {
  const parts = useMemo(() => {
    const r = rand(20261031)
    const g = Array.from({ length: ghosts }, (_, i) => ({
      key: `g${i}`, left: 3 + r() * 92, size: 18 + Math.round(r() * 26), dur: 18 + r() * 16, delay: r() * 30,
      sway: 10 + Math.round(r() * 22), opacity: 0.1 + r() * 0.1, tilt: -8 + r() * 16,
    }))
    const e = Array.from({ length: embers }, (_, i) => ({
      key: `e${i}`, left: 2 + r() * 96, size: 3 + Math.round(r() * 3), dur: 12 + r() * 12, delay: r() * 24,
      sway: 6 + Math.round(r() * 14), opacity: 0.25 + r() * 0.25, tilt: 0,
    }))
    return { g, e }
  }, [ghosts, embers])
  const style = (p: (typeof parts.g)[number]) =>
    ({ left: `${p.left}%`, width: p.size, animationDuration: `${p.dur}s`, animationDelay: `-${p.delay}s`,
      ['--ps-o' as string]: p.opacity, ['--ps-sway' as string]: `${p.sway}px`, ['--ps-tilt' as string]: `${p.tilt}deg` }) as React.CSSProperties
  return (
    <div className="ps-spooky" aria-hidden="true" data-testid="ghost-particles">
      {parts.g.map((p) => (
        <span key={p.key} className="ps-rise" style={style(p)} data-kind="ghost">
          <svg className="ps-sway" viewBox="0 0 20 24" width={p.size} height={p.size * 1.2} style={{ animationDuration: `${3 + (p.dur % 3)}s` }}>
            <path d={GHOST_PATH} fill={C.text} />
            <circle cx="7" cy="9.5" r="1.4" fill={C.page} />
            <circle cx="13" cy="9.5" r="1.4" fill={C.page} />
            <ellipse cx="10" cy="14" rx="1.3" ry="1.7" fill={C.page} />
          </svg>
        </span>
      ))}
      {parts.e.map((p) => (
        <span key={p.key} className="ps-rise" style={style(p)} data-kind="ember">
          <span className="ps-sway ps-ember" style={{ width: p.size, height: p.size, animationDuration: `${2 + (p.dur % 2)}s` }} />
        </span>
      ))}
    </div>
  )
}

/** Two small bats over the header (HW4). */
export function HeaderBats() {
  const bat = (cls: string) => (
    <svg className={`ps-bat ${cls}`} viewBox="0 0 24 13" width="34" height="18">
      <path d="M12 4.6c.8 0 1.3-.9 1.4-1.8l1.4 1.5c1.6-.9 3.9-1.3 6.7-.6-1.4 1.1-2.1 2.8-2 4.8-1.4-1-3-1.3-4.3-.7.1 1.5-.5 3-1.7 4-.5-1.1-.9-1.6-1.5-1.6s-1 .5-1.5 1.6c-1.2-1-1.8-2.5-1.7-4-1.3-.6-2.9-.3-4.3.7.1-2-.6-3.7-2-4.8 2.8-.7 5.1-.3 6.7.6l1.4-1.5c.1.9.6 1.8 1.4 1.8Z" fill="#8C95A1" />
    </svg>
  )
  return (
    <span className="ps-bats" aria-hidden="true" data-testid="header-bats">
      {bat('ps-bat-a')}
      {bat('ps-bat-b')}
    </span>
  )
}

/** A cobweb in a card's top-right corner (HW4), behind the card's content. */
export function Cobweb() {
  return (
    <svg className="ps-web" viewBox="0 0 80 80" width="80" height="80" aria-hidden="true" data-testid="cobweb">
      <g fill="none" stroke="#3A424D" strokeWidth="1.2" strokeLinecap="round">
        <path d="M80 0 22 58M80 0 46 70M80 0 10 34M80 0 66 78M80 0 2 12" />
        <path d="M66 0c2 8 4 12 14 14M52 0c3 13 9 21 28 26M38 0c4 18 15 30 42 38M22 0c6 22 22 40 58 52" />
      </g>
    </svg>
  )
}
