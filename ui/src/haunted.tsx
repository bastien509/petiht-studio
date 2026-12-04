/**
 * The haunted night scene (spec halloween-theme, v2 from the owner's mockup): moon and haunted
 * house behind the header, a bare tree, a cobweb, a bubbling cauldron, a lantern, jack-o'-
 * lanterns, a big ghost, an iron fence, a tombstone and fog. All drawn here as SVG (no image
 * files), behind the page's content, decorative only (aria-hidden, no pointer events).
 * Side pieces are hidden when the page is narrow (CSS container query). Haiti rules: no
 * colours outside the Haiti palette, red only on Make.
 */
import type { T } from './i18n'
import { icon } from './halloween'

const BAT = 'M12 4.6c.8 0 1.3-.9 1.4-1.8l1.4 1.5c1.6-.9 3.9-1.3 6.7-.6-1.4 1.1-2.1 2.8-2 4.8-1.4-1-3-1.3-4.3-.7.1 1.5-.5 3-1.7 4-.5-1.1-.9-1.6-1.5-1.6s-1 .5-1.5 1.6c-1.2-1-1.8-2.5-1.7-4-1.3-.6-2.9-.3-4.3.7.1-2-.6-3.7-2-4.8 2.8-.7 5.1-.3 6.7.6l1.4-1.5c.1.9.6 1.8 1.4 1.8Z'

function JackOLantern({ width, className }: { width: number; className: string }) {
  return (
    <svg className={className} viewBox="0 0 120 110" width={width} height={(width * 110) / 120}>
      <defs>
        <radialGradient id="ps-pk" cx="45%" cy="40%" r="65%">
          <stop offset="0" stopColor="#FFA33A" />
          <stop offset="0.7" stopColor="#E26A12" />
          <stop offset="1" stopColor="#9A3F08" />
        </radialGradient>
      </defs>
      <path d="M58 18c-2-8 2-14 9-16l3 3c-5 2-7 7-5 13Z" fill="#4E5A1C" />
      <ellipse cx="38" cy="62" rx="30" ry="40" fill="url(#ps-pk)" />
      <ellipse cx="82" cy="62" rx="30" ry="40" fill="url(#ps-pk)" />
      <ellipse cx="60" cy="62" rx="30" ry="44" fill="url(#ps-pk)" />
      <path d="M60 18c-9 14-9 74 0 88M60 18c9 14 9 74 0 88" stroke="#A9480B" strokeWidth="2" fill="none" opacity=".7" />
      <path d="m30 50 14-12 8 16Z M90 50 76 38l-8 16Z M60 58l-6 10h12Z" fill="#FFE27A" />
      <path d="M28 74c8 14 56 14 64 0l-8 4-5-5-6 6-6-6-6 6-6-6-6 6-5-5Z" fill="#FFE27A" />
    </svg>
  )
}

export function HauntedScene({ t }: { t: T }) {
  return (
    <div className="ps-scene" aria-hidden="true" data-testid="haunted-scene">
      <div className="ps-moon-glow" />
      <svg className="ps-moon" viewBox="0 0 200 200" width="170" height="170">
        <defs>
          <radialGradient id="ps-mn" cx="42%" cy="38%" r="62%">
            <stop offset="0" stopColor="#FFE2A0" />
            <stop offset="0.55" stopColor="#F8A33E" />
            <stop offset="1" stopColor="#C8631B" />
          </radialGradient>
        </defs>
        <circle cx="100" cy="100" r="92" fill="url(#ps-mn)" />
        <g fill="#B4561A" opacity=".35">
          <circle cx="70" cy="80" r="14" />
          <circle cx="128" cy="64" r="9" />
          <circle cx="118" cy="128" r="18" />
          <circle cx="62" cy="134" r="8" />
        </g>
      </svg>
      <svg className="ps-house" viewBox="0 0 200 170" width="170" height="145">
        <g fill="#0A0604">
          <path d="M0 170c40-14 160-14 200 0Z" />
          <path d="M14 168v-44h172v44Z" />
          <path d="M85 168V55h30v113Z" />
          <path d="M80 58 100 0l20 58Z" />
          <path d="M30 124V80h45v44Z" />
          <path d="M24 83 52 50l29 33Z" />
          <path d="M135 124V70h25v54Z" />
          <path d="M130 72 147 30l18 42Z" />
          <path d="M16 126v-24h14v24Z M12 104 23 80l11 24Z" />
        </g>
        <g fill="#FFB13B">
          <rect x="93" y="70" width="6" height="10" rx="3" />
          <rect x="102" y="70" width="6" height="10" rx="3" />
          <rect x="95" y="100" width="10" height="14" rx="5" />
          <rect x="40" y="92" width="8" height="10" rx="1" />
          <rect x="58" y="92" width="8" height="10" rx="1" />
          <rect x="143" y="85" width="8" height="11" rx="4" />
          <rect x="24" y="134" width="8" height="10" />
          <rect x="60" y="136" width="9" height="12" />
          <rect x="128" y="136" width="9" height="12" />
          <rect x="164" y="136" width="9" height="12" />
          <path d="M93 168v-14a7 7 0 0 1 14 0v14Z" />
        </g>
      </svg>
      <svg className="ps-scene-bats" viewBox="0 0 320 90" width="320" height="90">
        <g fill="#060302">
          <path d={BAT} transform="translate(10 40) scale(2.2)" />
          <path d={BAT} transform="translate(120 8) scale(1.6)" />
          <path d={BAT} transform="translate(250 30) scale(1.3)" />
          <path d={BAT} transform="translate(200 62) scale(1)" />
        </g>
      </svg>
      <svg className="ps-tree" viewBox="0 0 220 320" width="210" height="305">
        <g fill="#060403">
          <path d="M0 0h46c-6 46 8 80 2 128-4 40-22 76-48 96Z" />
          <path d="M34 62c42-10 74-32 116-72l7 5c-32 42-74 70-118 84Z" />
          <path d="M38 118c54 0 96 22 138 66l-5 6c-42-34-84-50-133-55Z" />
          <path d="M120 12 144-6l4 4-21 18Z M150 158l30 4v6l-32-3Z M92 32l10-30 6 2-9 30Z M110 150l8 34-6 2-9-33Z" />
          <path d="M40 200c30 6 56 22 78 50l-5 5c-24-24-48-38-76-45Z" />
        </g>
      </svg>
      <svg className="ps-web-big" viewBox="0 0 140 140" width="140" height="140">
        <g fill="none" stroke="#BDB2A4" strokeOpacity=".32" strokeWidth="1.1" strokeLinecap="round">
          <path d="M140 0 30 110M140 0 70 128M140 0 6 60M140 0 108 138M140 0 2 18" />
          <path d="M116 0c4 14 8 22 24 24M92 0c6 22 16 36 48 44M66 0c8 30 26 52 74 66M40 0c10 38 38 68 100 88M14 0c12 48 50 86 126 110" />
        </g>
        <path d="M78 52v26" stroke="#BDB2A4" strokeOpacity=".4" />
        <path d="M72 80c0-6 12-6 12 0s-12 8-12 0Z M70 78l-5-3M70 82l-5 3M86 78l5-3M86 82l5 3" fill="#0A0605" stroke="#0A0605" strokeWidth="1.4" />
      </svg>
      <svg className="ps-cauldron" viewBox="0 0 140 160" width="118" height="135">
        <g className="ps-smoke" fill="none" stroke="#7DFF4A" strokeLinecap="round">
          <path d="M58 64c-10-12 8-20-2-34s6-22 2-30" strokeWidth="6" opacity=".35" />
          <path d="M82 64c10-14-6-22 4-36s-4-18 2-26" strokeWidth="5" opacity=".28" />
        </g>
        <path d="M30 140c6-10 14-14 22-10l-6 14Z M110 140c-6-10-14-14-22-10l6 14Z" fill="#141210" />
        <path d="M44 146c4-12 10-18 14-10 2-10 10-16 12-4 4-10 12-12 14 2 4-6 10-4 10 12Z" fill="#FF8A1F" opacity=".85" />
        <path d="M20 76c0 42 22 62 50 62s50-20 50-62Z" fill="#100E0C" />
        <ellipse cx="70" cy="76" rx="54" ry="11" fill="#22201D" />
        <ellipse cx="70" cy="76" rx="47" ry="7.5" fill="#6BFF3A" className="ps-brew" />
        <g fill="#B8FF8F">
          <circle cx="52" cy="74" r="3" />
          <circle cx="84" cy="73" r="2.2" />
          <circle cx="70" cy="77" r="1.6" />
        </g>
        <path d="M34 92c4 20 16 32 34 36" stroke="#3A3530" strokeWidth="3" fill="none" opacity=".6" />
      </svg>
      <svg className="ps-lantern" viewBox="0 0 60 130" width="44" height="96">
        <path d="M30 0v26" stroke="#1C140C" strokeWidth="2" />
        <path d="M18 34 30 24l12 10Z" fill="#20160D" />
        <rect x="16" y="34" width="28" height="44" rx="4" fill="#FFB347" className="ps-lamp" />
        <path d="M16 34h28M16 78h28M30 34v44M16 56h28" stroke="#24180E" strokeWidth="2.4" />
        <path d="M14 78h32l-6 8H20Z" fill="#20160D" />
      </svg>
      <JackOLantern width={92} className="ps-jack" />
      <svg className="ps-ghost-big" viewBox="0 0 160 200" width="150" height="188">
        <defs>
          <radialGradient id="ps-gh" cx="50%" cy="35%" r="70%">
            <stop offset="0" stopColor="#F4F1EC" stopOpacity=".55" />
            <stop offset="1" stopColor="#F4F1EC" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path d="M50 60c0-30 18-46 34-46s32 16 32 46l26-34c6-4 12 2 8 8l-24 42c6 30 8 60 4 110-12-10-22-6-30 4-8-12-18-12-26 0-8-10-18-14-30-4 2-40 4-74 10-100L24 50c-4-6 2-12 8-8Z" fill="url(#ps-gh)" />
        <ellipse cx="72" cy="58" rx="6" ry="9" fill="#120C08" opacity=".7" />
        <ellipse cx="96" cy="58" rx="6" ry="9" fill="#120C08" opacity=".7" />
        <ellipse cx="84" cy="84" rx="8" ry="12" fill="#120C08" opacity=".6" />
      </svg>
      <svg className="ps-fence" viewBox="0 0 200 130" width="170" height="110">
        <g fill="#050302">
          <path d="M0 64h200v6H0Z M0 112h200v6H0Z" />
          {Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={`M${10 + i * 22} 130V30l-5 4 7-18 7 18-5-4v100Z`} />
          ))}
        </g>
      </svg>
      <JackOLantern width={128} className="ps-jack-low" />
      <JackOLantern width={56} className="ps-jack-small" />
      <div className="ps-tomb">
        <svg viewBox="0 0 160 210" width="150" height="196">
          <defs>
            <linearGradient id="ps-st" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#6B655E" />
              <stop offset="1" stopColor="#2C2825" />
            </linearGradient>
          </defs>
          <path d="M18 210V74a62 62 0 0 1 124 0v136Z" fill="url(#ps-st)" />
          <path d="M40 40c6 10 2 16 8 24M120 150l-10 14 6 10" stroke="#24201D" strokeWidth="2" fill="none" />
          <path d="M126 210c-2-14 2-22 6-26l2 6c2-6 6-8 8-4 2-4 6-4 6 2 4-2 6 2 4 8l-6 14Z" fill="#D9CFC0" />
        </svg>
        <div className="ps-tomb-text">{t('hw.tombstone')}</div>
      </div>
      <div className="ps-fog ps-fog-a" />
      <div className="ps-fog ps-fog-b" />
    </div>
  )
}

/** A small witch hat on the logo. */
export function LogoHat() {
  return (
    <svg className="ps-logo-hat" viewBox="0 0 64 48" width="58" height="44" aria-hidden="true">
      <path d="M4 40c10 6 46 6 56 0-8-4-48-4-56 0Z" fill="#0F0A07" stroke="#3A2A1A" strokeWidth="1.5" />
      <path d="M18 39 30 6c2-4 7-4 8 1l2 10-5 3 13 19Z" fill="#120C08" stroke="#3A2A1A" strokeWidth="1.5" />
      <path d="M20 33h26l2 5H18Z" fill="#E87A1C" />
    </svg>
  )
}

/** The blood drip under the Make button (red, the Make button's own colour). */
export function MakeDrip() {
  return (
    <svg className="ps-drip" viewBox="0 0 120 22" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 0h120v4c-6 0-7 3-8 8-1 6-6 6-6 0 0-4-3-6-7-6-5 0-5 4-6 12-1 6-7 6-7 0 0-7-3-10-9-10-5 0-6 3-7 7-1 5-6 5-6 0 0-5-4-7-10-7-5 0-6 3-7 9-1 7-7 7-7 0 0-6-3-9-8-9-3 0-5 2-6 5-1 4-6 4-6 0Z" fill="currentColor" />
    </svg>
  )
}

// The rest of the mockup's icon set (ui/src/halloween.tsx has the others).
export const CameraIcon = icon('camera', (
  <>
    <circle cx="7" cy="5.5" r="2.5" />
    <circle cx="13.5" cy="5.5" r="2.5" />
    <path d="M3 10h13v9H3Z" />
    <path d="m16 13 5-3v9l-5-3" />
  </>
))

export const CrystalBallIcon = icon('crystal-ball', (
  <>
    <circle cx="12" cy="10" r="7" />
    <path d="M8.5 8.5a4 4 0 0 1 3-2.5" />
    <path d="m14.5 9 .5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5Z" fill="currentColor" strokeWidth={1} />
    <path d="M7 16.5 5 21h14l-2-4.5" />
  </>
))

export const ChestIcon = icon('chest', (
  <>
    <path d="M3 11a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5v9H3Z" />
    <path d="M3 12h18" />
    <path d="M10.5 10.5h3v4h-3Z" fill="currentColor" />
    <path d="M7 6v14M17 6v14" />
  </>
))

export const QuillIcon = icon('quill', (
  <>
    <path d="M20 3c-6 0-12 4-14 12l-2 6" />
    <path d="M20 3c0 6-4 11-11 13" />
    <path d="M9 9h5M7.5 12.5h4" />
  </>
))

export const SpellBookOpenIcon = icon('spell-book', (
  <>
    <path d="M4.5 19V5a2 2 0 0 1 2-2H19v16H6.5a2 2 0 0 0 0 4H19" />
    <path d="m12 6.5.9 1.9 2.1.3-1.5 1.5.4 2.1-1.9-1-1.9 1 .4-2.1L9 8.7l2.1-.3Z" fill="currentColor" strokeWidth={1} />
  </>
))

export const SkullIcon = icon('skull', (
  <>
    <path d="M12 3a8 8 0 0 0-5 14.2V20h10v-2.8A8 8 0 0 0 12 3Z" />
    <circle cx="9" cy="11.5" r="1.8" fill="currentColor" />
    <circle cx="15" cy="11.5" r="1.8" fill="currentColor" />
    <path d="M10 20v-2M14 20v-2M12 14.5l-.8 1.5h1.6Z" />
  </>
))

export const HauntedHouseIcon = icon('haunted-house', (
  <>
    <path d="M3 21V12l4-3 4 3v9" />
    <path d="M11 21V8l3-5 3 5v13" />
    <path d="M17 21v-6h4v6" />
    <path d="M2 21h20" />
    <path d="M13.2 11h1.6M6.2 15h1.6" />
  </>
))

export const PictureIcon = icon('picture', (
  <>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="9" cy="10" r="2" />
    <path d="m21 16-5-5-9 9" />
  </>
))
