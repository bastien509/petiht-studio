/**
 * Petiht Studio page: design "B · Gallery with one command bar".
 *
 * Layout in inline styles plus our own scoped stylesheet (theme.ts): the dashboard's
 * CSS is not guaranteed to have every utility. The page fills the host's bounded column;
 * the scroll area is a grid whose rows take their content height
 * (gridAutoRows: max-content), the fix Dokiman Desk found for squeezed sections.
 * Checked in a real browser by test/layout.test.mjs.
 */
import { BookOpen, Brush, CalendarClock, CalendarDays, Clapperboard, Images, Film, LogOut, Settings, Sparkles, Wand2, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import { toStudioError, type Job, type Lang, type RouteResult, type Status, type StudioApi, type Tool } from './api'
import { DraftsSection, PlanPanel } from './content'
import { SchedulesPanel } from './schedules'
import { ArchivePanel } from './archive'
import { RoomPanel } from './room'
import { ActivationForm, RegisterPage, SignUpForm } from './signup'
import { Gallery } from './gallery'
import { BuyButtons, ErrorText, PortalProvider } from './portal'
import { ProfileMenu, SignInButton } from './profile'
import { errorText, LANG_NAMES, LANGS, translator, type MessageKey, type T } from './i18n'
import { BrandKitPanel, RestorePanel, SkillsPanel, type Ctx } from './panels'
import { VideoPanel } from './story'
import { TelenovelaPanel } from './telenovela'
import { LOGO_SRC } from './logo'
import { C, LookContext, setLook, styleSheet, useHalloween } from './theme'
import {
  BatIcon, CauldronIcon, GhostParticles, HeaderBats, MoonStarIcon, PotionIcon, WandIcon,
} from './halloween'
import {
  CameraIcon, ChestIcon, CrystalBallIcon, HauntedScene, LogoHat, MakeDrip, PictureIcon, QuillIcon, SkullIcon, SpellBookOpenIcon,
} from './haunted'
import { credits, Field, Notice, section, Spinner } from './ui'

const PAGE_STYLE = { display: 'flex', flexDirection: 'column', flex: '1 1 0%', minHeight: 0 } as const
const SCROLL_STYLE = {
  flex: '1 1 0%',
  minHeight: 0,
  overflowY: 'auto',
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gridAutoRows: 'max-content',
  alignContent: 'start',
  rowGap: 16,
  padding: '16px 24px 32px',
} as const

// Lucide (everyday) and the Halloween set (halloween.tsx) both take these props.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ChipIcon = ComponentType<any>
// Each tool's icon in Petiht's own look and in the Halloween look.
const TOOLS: { id: Tool; icon: ChipIcon; hwIcon: ChipIcon; key: MessageKey }[] = [
  { id: 'restore', icon: Wand2, hwIcon: PotionIcon, key: 'tool.restore' },
  { id: 'video', icon: Film, hwIcon: CameraIcon, key: 'tool.video' },
  { id: 'telenovela', icon: Clapperboard, hwIcon: BatIcon, key: 'tool.telenovela' },
  { id: 'skills', icon: Sparkles, hwIcon: SpellBookOpenIcon, key: 'tool.skills' },
  { id: 'brandkit', icon: Brush, hwIcon: CauldronIcon, key: 'tool.brandkit' },
  { id: 'plan', icon: CalendarDays, hwIcon: CrystalBallIcon, key: 'tool.plan' },
  { id: 'schedules', icon: CalendarClock, hwIcon: MoonStarIcon, key: 'tool.schedules' },
  { id: 'archive', icon: Images, hwIcon: ChestIcon, key: 'tool.archive' },
  { id: 'room', icon: BookOpen, hwIcon: QuillIcon, key: 'tool.room' },
]

export interface PageProps {
  studio: StudioApi
  initialLang?: Lang
  /** Test hook: open a tool at start. */
  initialTool?: Tool | null
  pollMs?: number
  /** Test hook: how long to wait before asking again for media Petiht Studio is still fetching. */
  mediaRetryMs?: number
  /** Test hook: how often to re-read credits and Pro after opening Petiht (15 s). */
  portalEveryMs?: number
}

export default function StudioPage({ studio, initialLang = 'en', initialTool = null, pollMs = 2000, mediaRetryMs, portalEveryMs }: PageProps) {
  const [lang, setLang] = useState<Lang>(initialLang)
  // One function per language: a new one each render made the gallery reload every 2 s (R14.10).
  const t = useMemo(() => translator(lang), [lang])
  const [status, setStatus] = useState<Status | null>(null)
  const [balance, setBalance] = useState<number | null>(null)
  const [backendDown, setBackendDown] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [registerOpen, setRegisterOpen] = useState(false)
  const registerRef = useRef<HTMLDivElement>(null)
  const [text, setText] = useState('')
  const [route, setRoute] = useState<RouteResult | null>(null)
  const [tool, setTool] = useState<Tool | null>(initialTool)
  const [panelPrompt, setPanelPrompt] = useState('')
  const [hints, setHints] = useState<RouteResult['hints']>({})
  const [jobs, setJobs] = useState<Job[]>([])
  const [brandSuffix, setBrandSuffix] = useState('')
  const [galleryKey, setGalleryKey] = useState(0)
  const [draftsKey, setDraftsKey] = useState(0)
  const bumpDrafts = useCallback(() => setDraftsKey((k) => k + 1), [])
  const [pickHint, setPickHint] = useState(false)
  const panelRef = useRef<HTMLElement>(null)
  const settingsRef = useRef<HTMLElement>(null)
  const chipRefs = useRef<(HTMLButtonElement | null)[]>([])

  // The AI credit balance (wallet/balance ai_gen_credits).
  const readBalance = useCallback(() => studio.credits().then((c) => setBalance(c.credits ?? c.videoCredits)), [studio])
  const refreshStatus = useCallback(async () => {
    try {
      const s = await studio.status()
      setStatus(s)
      setLang(s.language)
      setBackendDown(false)
      if (s.signedIn) {
        readBalance().catch(() => setBalance(null))
      } else setBalance(null)
    } catch {
      setBackendDown(true)
    }
  }, [studio, readBalance])

  useEffect(() => {
    void refreshStatus()
    studio.jobs().then((d) => setJobs(d.jobs.slice(0, 8))).catch(() => undefined)
    studio.brandkit().then((d) => setBrandSuffix(d.suffix)).catch(() => undefined)
  }, [refreshStatus, studio])

  // Live job status: poll while any job is active.
  const anyActive = jobs.some((j) => j.active)
  useEffect(() => {
    if (!anyActive) return
    const h = setInterval(async () => {
      try {
        const { jobs: fresh } = await studio.jobs()
        setJobs((old) => {
          const wasActive = new Set(old.filter((j) => j.active).map((j) => j.id))
          if (fresh.some((j) => wasActive.has(j.id) && !j.active)) {
            setGalleryKey((k) => k + 1)
            void refreshStatus()
          }
          return fresh.slice(0, 8)
        })
      } catch {
        /* keep the last view */
      }
    }, pollMs)
    return () => clearInterval(h)
  }, [anyActive, studio, pollMs, refreshStatus])

  // Command bar routing, debounced.
  useEffect(() => {
    if (!text.trim()) return setRoute(null)
    const h = setTimeout(() => {
      studio.route(text).then(setRoute).catch(() => setRoute(null))
    }, 250)
    return () => clearTimeout(h)
  }, [text, studio])

  const openTool = (id: Tool, prompt = '') => {
    setTool(id)
    setPanelPrompt(prompt)
    setPickHint(false)
    setTimeout(() => panelRef.current?.focus(), 0)
  }
  const make = async () => {
    let r = route
    if (text.trim() && !r) r = await studio.route(text).catch(() => null)
    if (r?.tool) {
      setHints(r.hints)
      openTool(r.tool, text)
    } else {
      setPickHint(true)
      chipRefs.current[0]?.focus()
    }
  }
  const onJob = (job: Job) => {
    setJobs((j) => [job, ...j.filter((x) => x.id !== job.id)].slice(0, 8))
  }
  const ctx: Ctx = { t, studio, signedIn: !!status?.signedIn, brandSuffix, onJob }
  const openSettings = () => {
    setRegisterOpen(false)
    setSettingsOpen(true)
    setTimeout(() => settingsRef.current?.focus(), 0)
  }
  const signOut = () => {
    studio.signOut().then((s) => {
      setStatus(s)
      setBalance(null)
      setGalleryKey((k) => k + 1)
      setTimeout(() => document.getElementById('ps-signin-btn')?.focus(), 0)
    }).catch(() => undefined)
  }
  // Petiht's own look unless the Halloween look is on in Settings → Appearance (saved with the settings).
  const hw = status?.halloween === true
  setLook(hw)
  const picked = route?.tool ? t(TOOLS.find((x) => x.id === route.tool)!.key) : null

  return (
    <LookContext.Provider value={hw}>
    <div lang={lang} className={hw ? 'ps-root ps-hw' : 'ps-root'} style={{ ...PAGE_STYLE, backgroundColor: C.page }} data-look={hw ? 'halloween' : 'petiht'}>
      <style>{styleSheet(hw)}</style>
      <PortalProvider t={t} studio={studio} signedIn={!!status?.signedIn} username={status?.username ?? null} balance={balance} onBalance={setBalance} everyMs={portalEveryMs}>
      {hw && <HauntedScene t={t} />}
      {hw && <GhostParticles />}
      <header className="ps-head" data-testid="ps-header">
        {hw && <HeaderBats />}
        <div className="ps-head-brand">
          {hw ? (
            <span className="ps-logo-wrap">
              <LogoHat />
              <img src={LOGO_SRC} alt="" className="ps-head-logo" data-testid="ps-logo" />
            </span>
          ) : (
            <img src={LOGO_SRC} alt="" className="ps-head-logo" data-testid="ps-logo" />
          )}
          <div style={{ minWidth: 0 }}>
            <h1 className="ps-head-title" style={{ margin: 0, fontSize: 21, fontWeight: 800, lineHeight: 1.2 }}>{t('app.title')}</h1>
            <div className="ps-head-tag" style={{ color: C.muted, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{hw ? t('app.subtitleHw') : t('app.subtitle')}</div>
          </div>
        </div>
        <div className="ps-head-tools">
          {/* Spec profile-menu: the credit chip and one profile menu; signed out, a Sign in button. */}
          {status?.signedIn ? (
            <ProfileMenu t={t} username={status.username ?? ''} balance={balance} onSettings={openSettings} onSignOut={signOut} />
          ) : status ? (
            <SignInButton t={t} onClick={openSettings} />
          ) : null}
        </div>
      </header>

      <div data-testid="ps-scroll" style={SCROLL_STYLE}>
        {status?.demo && (
          <div className="ps-pill ps-demo" data-testid="demo-banner" title={t('demo.hint')} style={{ justifySelf: 'start' }}>
            <strong>{t('demo.label')}</strong> <span>{t('demo.local')}</span>
          </div>
        )}
        {backendDown && <Notice tone="warn">{t('err.BACKEND_UNREACHABLE')}</Notice>}
        {status && !status.configured && !settingsOpen && (
          <Notice tone="warn">
            {t('setup.needKeys')}{' '}
            <button type="button" className="ps-link" onClick={() => setSettingsOpen(true)}>
              {t('setup.open')}
            </button>
          </Notice>
        )}
        {status && status.configured && !status.signedIn && !settingsOpen && !registerOpen && (
          <Notice tone="warn">
            <span data-testid="signed-out-notice">
              {t('register.signedOut')}{' '}
              <button type="button" className="ps-link" onClick={() => setSettingsOpen(true)}>{t('setup.signIn')}</button>
              {' '}{t('register.or')}{' '}
              <button type="button" className="ps-link" data-testid="notice-register" aria-controls="ps-register"
                onClick={() => { setRegisterOpen(true); setTimeout(() => registerRef.current?.focus(), 0) }}>{t('register.create')}</button>
            </span>
          </Notice>
        )}
        {registerOpen && status && !status.signedIn && (
          <div id="ps-register" ref={registerRef} tabIndex={-1}>
            <RegisterPage
              t={t}
              studio={studio}
              status={status}
              onStatus={(s) => {
                setStatus(s)
                setLang(s.language)
                if (s.signedIn) {
                  readBalance().catch(() => undefined)
                  setGalleryKey((k) => k + 1)
                  setRegisterOpen(false)
                  setSettingsOpen(true) // the welcome message, next to the account
                }
              }}
              onSignIn={() => { setRegisterOpen(false); setSettingsOpen(true); setTimeout(() => settingsRef.current?.focus(), 0) }}
              onClose={() => setRegisterOpen(false)}
            />
          </div>
        )}

        {settingsOpen && status && (
          <section id="ps-settings" ref={settingsRef} tabIndex={-1} aria-labelledby="ps-settings-h" style={section()}>
            <SettingsPanel
              t={t}
              studio={studio}
              status={status}
              lang={lang}
              onStatus={(s) => {
                setStatus(s)
                setLang(s.language)
                if (s.signedIn) readBalance().catch(() => undefined)
                setGalleryKey((k) => k + 1)
              }}
              onClose={() => setSettingsOpen(false)}
            />
          </section>
        )}

        <section aria-labelledby="ps-bar-label" className="ps-bar-card" style={{ ...section(), padding: 16, position: 'relative', isolation: 'isolate' }} data-testid="command-bar">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void make()
            }}
            style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}
          >
            <label id="ps-bar-label" htmlFor="ps-bar" className="ps-sr">
              {t('bar.label')}
            </label>
            <div style={{ position: 'relative', flex: '1 1 320px', minWidth: 0 }}>
              {hw ? (
                <WandIcon size={20} color={C.yellow} aria-hidden style={{ position: 'absolute', left: 12, top: 13 }} data-testid="bar-icon" />
              ) : (
                <Sparkles size={20} color={C.yellow} aria-hidden style={{ position: 'absolute', left: 12, top: 12 }} />
              )}
              <input
                id="ps-bar"
                className="ps-input ps-bar-input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={hw ? t('bar.placeholderHw') : t('bar.label')}
                aria-describedby="ps-bar-picked"
                autoComplete="off"
                style={{ paddingLeft: 42, minHeight: 46, fontSize: 16 }}
              />
            </div>
            <button type="submit" className="ps-btn ps-make ps-bar-make" data-testid="bar-make" style={{ minHeight: 46, padding: '8px 22px' }}>
              {hw && <WandIcon size={20} aria-hidden />}
              {t('make')}
              {hw && <MakeDrip />}
            </button>
          </form>
          <div id="ps-bar-picked" aria-live="polite" style={{ marginTop: 8, color: C.muted, minHeight: 21 }} data-testid="bar-picked">
            {picked ? (
              <>
                {t('bar.picked')} <strong style={{ color: C.yellow }}>{picked}</strong>
                {route?.hints.duration ? ` · ${t('seconds', { n: route.hints.duration })}` : ''} · {t('bar.change')}
              </>
            ) : text.trim() ? (
              t('bar.none')
            ) : (
              t('bar.examples')
            )}
          </div>
          <div role="radiogroup" aria-label={t('tools.label')} style={{ display: 'flex', flexWrap: 'wrap', gap: hw ? 6 : 8, marginTop: 10 }}>
            {TOOLS.map((x, i) => {
              const Icon = hw ? x.hwIcon : x.icon
              return (
                <button
                  key={x.id}
                  ref={(el) => {
                    chipRefs.current[i] = el
                  }}
                  type="button"
                  role="radio"
                  aria-checked={tool === x.id}
                  tabIndex={tool === x.id || (tool === null && i === 0) ? 0 : -1}
                  className="ps-chip"
                  onClick={() => openTool(x.id, text)}
                  onKeyDown={(e) => {
                    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
                    if (d) {
                      e.preventDefault()
                      chipRefs.current[(i + d + TOOLS.length) % TOOLS.length]?.focus()
                    }
                  }}
                >
                  {/* Color from state (R17): dark on the selected yellow chip, yellow otherwise. */}
                  <Icon size={16} color={tool === x.id ? C.onYellow : C.yellow} aria-hidden data-testid={`chip-icon-${x.id}`} /> {t(x.key)}
                </button>
              )
            })}
          </div>
          {pickHint && <div style={{ marginTop: 8 }}><Notice tone="info">{t('bar.pickTool')}</Notice></div>}
        </section>

        {tool && (
          <section ref={panelRef} tabIndex={-1} aria-labelledby="ps-panel-h" style={section()} data-testid={`panel-${tool}`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <h2 id="ps-panel-h" style={{ margin: 0, fontSize: 18, flex: 1 }}>
                {t(TOOLS.find((x) => x.id === tool)!.key)}
              </h2>
              <button type="button" className="ps-btn" onClick={() => setTool(null)} aria-label={t('panel.close')}>
                <X size={16} aria-hidden />
              </button>
            </div>
            {tool === 'restore' && <RestorePanel ctx={ctx} initialPrompt={panelPrompt} />}
            {tool === 'video' && <VideoPanel ctx={ctx} initialPrompt={panelPrompt} hints={hints} />}
            {tool === 'telenovela' && <TelenovelaPanel ctx={ctx} initialPrompt={panelPrompt} />}
            {tool === 'skills' && <SkillsPanel ctx={ctx} />}
            {tool === 'brandkit' && <BrandKitPanel ctx={ctx} onSaved={setBrandSuffix} />}
            {tool === 'plan' && <PlanPanel ctx={ctx} initialPrompt={panelPrompt} onDraftsChanged={bumpDrafts} />}
            {tool === 'archive' && <ArchivePanel ctx={ctx} />}
            {tool === 'room' && <RoomPanel ctx={ctx} />}
            {tool === 'schedules' && <SchedulesPanel ctx={ctx} lang={lang} initialPrompt={panelPrompt} hints={hints} />}
          </section>
        )}

        {jobs.length > 0 && <JobsStrip t={t} jobs={jobs} />}

        {status?.signedIn && <DraftsSection t={t} studio={studio} refreshKey={galleryKey + draftsKey} retryMs={mediaRetryMs} />}

        <Gallery t={t} studio={studio} refreshKey={galleryKey} signedIn={!!status?.signedIn} retryMs={mediaRetryMs} />
      </div>
      </PortalProvider>
    </div>
    </LookContext.Provider>
  )
}

// ---------------------------------------------------------------- Settings
function SettingsPanel({ t, studio, status, lang, onStatus, onClose }: { t: T; studio: StudioApi; status: Status; lang: Lang; onStatus: (s: Status) => void; onClose: () => void }) {
  const [baseUrl, setBaseUrl] = useState(status.baseUrl)
  const [apiKey, setApiKey] = useState('')
  const [apiSecret, setApiSecret] = useState('')
  const [user, setUser] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [twoFactor, setTwoFactor] = useState<string | null>(status.twoFactorPending?.method ?? null)
  const [creating, setCreating] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const run = async (f: () => Promise<Status>, ok?: string) => {
    setBusy(true)
    setMsg(null)
    try {
      const s = await f()
      onStatus(s)
      setTwoFactor(s.twoFactor?.method ?? null)
      if (s.twoFactor) setMsg({ tone: 'ok', text: t('settings.twoFactorAsk', { method: s.twoFactor.method }) })
      else if (ok) setMsg({ tone: 'ok', text: ok })
    } catch (e) {
      const err = toStudioError(e)
      setMsg({ tone: 'warn', text: errorText(t, err.code, err.message) })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 10 }}>
        <h2 id="ps-settings-h" style={{ margin: 0, fontSize: 18, flex: 1 }}>
          {t('header.settings')}
        </h2>
        <button type="button" className="ps-btn" onClick={onClose} aria-label={t('settings.close')} data-testid="settings-close">
          <X size={16} aria-hidden />
        </button>
      </div>
      {msg && <div style={{ marginBottom: 12 }}><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      <div style={{ display: 'grid', gap: 20, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
        <div>
          <h3 style={{ marginTop: 0, fontSize: 15 }}>{t('settings.account')}</h3>
          {status.mode === 'account' && !status.signedIn && <p style={{ color: C.muted, marginTop: 0 }}>{t('settings.accountHint')}</p>}
          {status.signedIn ? (
            <>
              <p>{t('header.signedInAs', { name: status.username ?? '' })}</p>
              <p style={{ color: C.muted, fontSize: 13, margin: '0 0 8px' }}>{t('portal.hint')}</p>
              <div style={{ marginBottom: 12 }}><BuyButtons where="settings" /></div>
              {status.welcome && <div style={{ marginBottom: 10 }} data-testid="signup-welcome"><Notice tone="ok">{t('signup.welcome', { name: status.username ?? '' })}</Notice></div>}
              <button type="button" className="ps-btn" disabled={busy} onClick={() => void run(() => studio.signOut(), t('settings.signedOut'))}>
                <LogOut size={16} aria-hidden /> {t('settings.signOut')}
              </button>
            </>
          ) : status.activationPending ? (
            <ActivationForm t={t} studio={studio} onStatus={(s) => { setCreating(false); onStatus(s) }} />
          ) : creating ? (
            <SignUpForm t={t} studio={studio} onStatus={onStatus} onSignIn={() => setCreating(false)} />
          ) : twoFactor ? (
            <form onSubmit={(e) => { e.preventDefault(); void run(() => studio.twoFactor(code), t('settings.signedIn')) }}>
              <Field label={t('settings.code')} hint={t('settings.twoFactorAsk', { method: twoFactor })}>
                {(id, h) => <input id={id} aria-describedby={h} className="ps-input" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />}
              </Field>
              <button type="submit" className="ps-btn" disabled={busy || !code.trim()}>{t('settings.verify')}</button>
              <p style={{ color: C.muted, fontSize: 13 }}>{t('settings.twoFactorFallback')}</p>
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const pw = password
                setPassword('') // never kept in the page after sending
                void run(() => studio.signIn(user, pw), t('settings.signedIn'))
              }}
            >
              <Field label={t('settings.user')}>{(id) => <input id={id} className="ps-input" autoComplete="username" value={user} onChange={(e) => setUser(e.target.value)} />}</Field>
              <Field label={t('settings.password')} hint={t('settings.passwordHint')}>
                {(id, h) => <input id={id} aria-describedby={h} className="ps-input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
              </Field>
              <button type="submit" className="ps-btn" disabled={busy || !status.configured || !user.trim() || !password}>
                {t('settings.signIn')}
              </button>
              {!status.configured && <p style={{ color: C.muted, fontSize: 13 }}>{t('setup.needKeys')}</p>}
              <p style={{ marginBottom: 0 }}>
                {t('signup.noAccount')}{' '}
                <button type="button" className="ps-link" data-testid="to-signup" disabled={!status.configured} onClick={() => { setMsg(null); setCreating(true) }}>
                  {t('signup.link')}
                </button>
              </p>
            </form>
          )}
          <div style={{ marginTop: 16 }}>
            <Field label={t('settings.language')}>
              {(id) => (
                <select id={id} className="ps-input" value={lang} onChange={(e) => void run(() => studio.saveSettings({ language: e.target.value as Lang }))}>
                  {LANGS.map((l) => (
                    <option key={l} value={l}>{LANG_NAMES[l]}</option>
                  ))}
                </select>
              )}
            </Field>
          </div>
          {/* Appearance (spec halloween-theme HW12): Petiht's own look by default; the Halloween look is optional. */}
          <div style={{ marginTop: 16 }} data-testid="settings-appearance">
            <h3 style={{ margin: '0 0 8px', fontSize: 15 }}>{t('settings.appearance')}</h3>
            <label className="ps-switch">
              <input type="checkbox" role="switch" data-testid="halloween-switch" checked={status.halloween === true} disabled={busy}
                aria-describedby="ps-hw-hint" onChange={(e) => void run(() => studio.saveSettings({ halloween: e.target.checked }))} />
              <span>{t('settings.halloween')}</span>
            </label>
            <p id="ps-hw-hint" style={{ color: C.muted, fontSize: 13, margin: '6px 0 0' }}>{t('settings.halloweenHint')}</p>
          </div>
        </div>
        <details open={status.mode === 'key'} data-testid="settings-advanced">
          <summary style={{ cursor: 'pointer', color: C.yellow, fontWeight: 600 }}>{t('settings.advanced')}</summary>
          <p style={{ color: C.muted, fontSize: 13 }}>{t('settings.advancedHint')}</p>
          {status.mode === 'key' && (
            <button
              type="button"
              className="ps-btn"
              disabled={busy}
              style={{ marginBottom: 12 }}
              onClick={() =>
                void run(async () => {
                  const s = await studio.saveSettings({ useAccount: true })
                  setBaseUrl(s.baseUrl)
                  return s
                }, t('settings.saved'))
              }
            >
              {t('settings.useAccount')}
            </button>
          )}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void run(async () => {
              const s = await studio.saveSettings({ baseUrl, apiKey, apiSecret })
              setApiKey('')
              setApiSecret('')
              return s
            }, t('settings.saved'))
          }}
        >
          <h3 style={{ marginTop: 0, fontSize: 15 }}>{t('settings.keys')}</h3>
          <Field label={t('settings.baseUrl')}>{(id) => <input id={id} className="ps-input" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} autoComplete="off" spellCheck={false} />}</Field>
          <Field label={t('settings.apiKey')} hint={status.configured ? t('settings.keySaved') : t('settings.keyHint')}>
            {(id, h) => <input id={id} aria-describedby={h} className="ps-input" type="password" autoComplete="off" value={apiKey} onChange={(e) => setApiKey(e.target.value)} />}
          </Field>
          <Field label={t('settings.apiSecret')} hint={status.configured ? t('settings.keySaved') : undefined}>
            {(id, h) => <input id={id} aria-describedby={h} className="ps-input" type="password" autoComplete="off" value={apiSecret} onChange={(e) => setApiSecret(e.target.value)} />}
          </Field>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="submit" className="ps-btn" disabled={busy}>{t('settings.save')}</button>
            {status.configured && (
              <button type="button" className="ps-btn" disabled={busy} onClick={() => void run(() => studio.forgetKeys(), t('settings.forgot'))}>
                {t('settings.forget')}
              </button>
            )}
          </div>
        </form>
        </details>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Jobs
function jobLabel(t: T, j: Job): string {
  const tool = ({ restore: 'tool.restore', batch_restore: 'tool.batch', video: 'tool.video', telenovela: 'tool.telenovela', skill: 'tool.skills', tn_write: 'job.tnWrite', tn_describe: 'job.tnDescribe' } as Record<string, MessageKey>)[j.tool]
  return tool ? t(tool) : j.tool
}

function JobsStrip({ t, jobs }: { t: T; jobs: Job[] }) {
  const hw = useHalloween()
  return (
    <section aria-labelledby="ps-jobs-h" style={section()} data-testid="jobs">
      <h2 id="ps-jobs-h" style={{ margin: '0 0 10px', fontSize: hw ? 20 : 16 }}>
        {hw && <SkullIcon size={22} className="ps-h-ico" aria-hidden />}
        {hw ? t('jobs.titleHw') : t('jobs.title')}
        {hw && <span className="ps-flourish" aria-hidden />}
      </h2>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }} aria-live="polite">
        {jobs.map((j) => {
          const stateKey = `state.${j.state}` as MessageKey
          return (
            <li key={j.id} className="ps-job-row" style={{ background: C.panel2, borderRadius: 10, padding: '8px 12px', display: 'grid', gap: 4 }}>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                {hw && <span className="ps-job-thumb" aria-hidden><PictureIcon size={18} /></span>}
                <strong>{jobLabel(t, j)}</strong>
                <span style={{ color: j.state === 'done' ? C.ok : j.active ? C.yellow : C.muted }}>
                  {j.active ? <Spinner label={t(stateKey)} /> : t(stateKey)}
                </span>
                {j.price && <span style={{ color: C.muted }}>{t('price.credits', { price: credits(j.price.credits) })}{j.price.count && j.price.count > 1 ? ` × ${j.price.count}` : ''}</span>}
                {j.owner === 'mcp' && <span style={{ color: C.muted }}>· {t('jobs.byAgent')}</span>}
              </div>
              {j.batch && (
                <div style={{ color: C.muted }}>
                  {t('jobs.batch', { done: j.batch.done, failed: j.batch.failed, total: j.batch.total })}
                  {j.batch.items.filter((i) => i.error).map((i) => (
                    <div key={i.photoId}>· {i.name}: <ErrorText t={t} code={i.error!.code} message={i.error!.message} /></div>
                  ))}
                </div>
              )}
              {j.error && !j.batch && <div style={{ color: C.text }}><ErrorText t={t} code={j.error.code} message={j.error.message} /></div>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

