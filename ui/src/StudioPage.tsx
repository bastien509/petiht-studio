/**
 * Petiht Studio page: design "B · Gallery with one command bar".
 *
 * Layout in inline styles plus our own scoped stylesheet (theme.ts): the dashboard's
 * CSS is not guaranteed to have every utility. The page fills the host's bounded column;
 * the scroll area is a grid whose rows take their content height
 * (gridAutoRows: max-content), the fix Dokiman Desk found for squeezed sections.
 * Checked in a real browser by test/layout.test.mjs.
 */
import { Brush, Clapperboard, Copy, Download, Film, FolderOpen, Image as ImageIcon, LogOut, Settings, Sparkles, Trash2, Wand2, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { toStudioError, type Creation, type Job, type Lang, type RouteResult, type Status, type StudioApi, type Tool } from './api'
import { errorText, LANG_NAMES, LANGS, translator, type MessageKey, type T } from './i18n'
import { BrandKitPanel, RestorePanel, SkillsPanel, TelenovelaPanel, VideoPanel, type Ctx } from './panels'
import { C, STYLE_SHEET } from './theme'
import { credits, Field, Notice, SECTION, Spinner } from './ui'

const PAGE_STYLE = { display: 'flex', flexDirection: 'column', flex: '1 1 0%', minHeight: 0, background: C.page } as const
const SCROLL_STYLE = {
  flex: '1 1 0%',
  minHeight: 0,
  overflowY: 'auto',
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gridAutoRows: 'max-content',
  alignContent: 'start',
  rowGap: 16,
  padding: '0 24px 32px',
} as const

const TOOLS: { id: Tool; icon: typeof Wand2; key: MessageKey }[] = [
  { id: 'restore', icon: Wand2, key: 'tool.restore' },
  { id: 'video', icon: Film, key: 'tool.video' },
  { id: 'telenovela', icon: Clapperboard, key: 'tool.telenovela' },
  { id: 'skills', icon: Sparkles, key: 'tool.skills' },
  { id: 'brandkit', icon: Brush, key: 'tool.brandkit' },
]
const FILTERS = ['all', 'photos', 'videos', 'episodes'] as const

export interface PageProps {
  studio: StudioApi
  initialLang?: Lang
  /** Test hook: open a tool at start. */
  initialTool?: Tool | null
  pollMs?: number
}

export default function StudioPage({ studio, initialLang = 'en', initialTool = null, pollMs = 2000 }: PageProps) {
  const [lang, setLang] = useState<Lang>(initialLang)
  const t = translator(lang)
  const [status, setStatus] = useState<Status | null>(null)
  const [balance, setBalance] = useState<number | null>(null)
  const [backendDown, setBackendDown] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [text, setText] = useState('')
  const [route, setRoute] = useState<RouteResult | null>(null)
  const [tool, setTool] = useState<Tool | null>(initialTool)
  const [panelPrompt, setPanelPrompt] = useState('')
  const [hints, setHints] = useState<RouteResult['hints']>({})
  const [jobs, setJobs] = useState<Job[]>([])
  const [brandSuffix, setBrandSuffix] = useState('')
  const [galleryKey, setGalleryKey] = useState(0)
  const [pickHint, setPickHint] = useState(false)
  const panelRef = useRef<HTMLElement>(null)
  const settingsRef = useRef<HTMLElement>(null)
  const chipRefs = useRef<(HTMLButtonElement | null)[]>([])

  const refreshStatus = useCallback(async () => {
    try {
      const s = await studio.status()
      setStatus(s)
      setLang(s.language)
      setBackendDown(false)
      if (s.signedIn) {
        studio.credits().then((c) => setBalance(c.videoCredits)).catch(() => setBalance(null))
      } else setBalance(null)
    } catch {
      setBackendDown(true)
    }
  }, [studio])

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
  const picked = route?.tool ? t(TOOLS.find((x) => x.id === route.tool)!.key) : null

  return (
    <div lang={lang} className="ps-root" style={PAGE_STYLE}>
      <style>{STYLE_SHEET}</style>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: '14px 24px 12px' }}>
        <div style={{ flex: '1 1 auto', minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>{t('app.title')}</h1>
          <div style={{ color: C.muted, fontSize: 13 }}>{t('app.subtitle')}</div>
        </div>
        {status?.signedIn && (
          <span data-testid="credits-badge" aria-label={t('header.creditsLabel', { n: balance == null ? '…' : credits(balance) })} style={{ background: C.yellow, color: C.onYellow, borderRadius: 999, padding: '6px 12px', fontWeight: 800 }}>
            {t('header.credits', { n: balance == null ? '…' : credits(balance) })}
          </span>
        )}
        {status?.signedIn && status.username && (
          <span style={{ color: C.text }} aria-label={t('header.signedInAs', { name: status.username })}>
            @{status.username}
          </span>
        )}
        <button
          type="button"
          className="ps-btn"
          aria-expanded={settingsOpen}
          aria-controls="ps-settings"
          onClick={() => {
            setSettingsOpen((o) => !o)
            setTimeout(() => settingsRef.current?.focus(), 0)
          }}
        >
          <Settings size={16} color={C.yellow} aria-hidden /> {t('header.settings')}
        </button>
      </header>

      <div data-testid="ps-scroll" style={SCROLL_STYLE}>
        {backendDown && <Notice tone="warn">{t('err.BACKEND_UNREACHABLE')}</Notice>}
        {status && !status.configured && !settingsOpen && (
          <Notice tone="warn">
            {t('setup.needKeys')}{' '}
            <button type="button" className="ps-link" onClick={() => setSettingsOpen(true)}>
              {t('setup.open')}
            </button>
          </Notice>
        )}
        {status && status.configured && !status.signedIn && !settingsOpen && (
          <Notice tone="warn">
            {t('err.NOT_SIGNED_IN')}{' '}
            <button type="button" className="ps-link" onClick={() => setSettingsOpen(true)}>
              {t('setup.signIn')}
            </button>
          </Notice>
        )}

        {settingsOpen && status && (
          <section id="ps-settings" ref={settingsRef} tabIndex={-1} aria-labelledby="ps-settings-h" style={SECTION}>
            <SettingsPanel
              t={t}
              studio={studio}
              status={status}
              lang={lang}
              onStatus={(s) => {
                setStatus(s)
                setLang(s.language)
                if (s.signedIn) studio.credits().then((c) => setBalance(c.videoCredits)).catch(() => undefined)
                setGalleryKey((k) => k + 1)
              }}
              onClose={() => setSettingsOpen(false)}
            />
          </section>
        )}

        <section aria-labelledby="ps-bar-label" style={{ ...SECTION, padding: 16 }} data-testid="command-bar">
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
              <Sparkles size={20} color={C.yellow} aria-hidden style={{ position: 'absolute', left: 12, top: 12 }} />
              <input
                id="ps-bar"
                className="ps-input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t('bar.label')}
                aria-describedby="ps-bar-picked"
                autoComplete="off"
                style={{ paddingLeft: 42, minHeight: 46, fontSize: 16 }}
              />
            </div>
            <button type="submit" className="ps-btn ps-make" data-testid="bar-make" style={{ minHeight: 46, padding: '8px 22px' }}>
              {t('make')}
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
          <div role="radiogroup" aria-label={t('tools.label')} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
            {TOOLS.map((x, i) => {
              const Icon = x.icon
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
                  <Icon size={16} aria-hidden /> {t(x.key)}
                </button>
              )
            })}
          </div>
          {pickHint && <div style={{ marginTop: 8 }}><Notice tone="info">{t('bar.pickTool')}</Notice></div>}
        </section>

        {tool && (
          <section ref={panelRef} tabIndex={-1} aria-labelledby="ps-panel-h" style={SECTION} data-testid={`panel-${tool}`}>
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
          </section>
        )}

        {jobs.length > 0 && <JobsStrip t={t} jobs={jobs} />}

        <Gallery t={t} studio={studio} refreshKey={galleryKey} signedIn={!!status?.signedIn} />
      </div>
    </div>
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
        <button type="button" className="ps-btn" onClick={onClose} aria-label={t('settings.close')}>
          <X size={16} aria-hidden />
        </button>
      </div>
      {msg && <div style={{ marginBottom: 12 }}><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      <div style={{ display: 'grid', gap: 20, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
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

        <div>
          <h3 style={{ marginTop: 0, fontSize: 15 }}>{t('settings.account')}</h3>
          {status.signedIn ? (
            <>
              <p>{t('header.signedInAs', { name: status.username ?? '' })}</p>
              <button type="button" className="ps-btn" disabled={busy} onClick={() => void run(() => studio.signOut(), t('settings.signedOut'))}>
                <LogOut size={16} aria-hidden /> {t('settings.signOut')}
              </button>
            </>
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
        </div>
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
  return (
    <section aria-labelledby="ps-jobs-h" style={SECTION} data-testid="jobs">
      <h2 id="ps-jobs-h" style={{ margin: '0 0 10px', fontSize: 16 }}>{t('jobs.title')}</h2>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }} aria-live="polite">
        {jobs.map((j) => {
          const stateKey = `state.${j.state}` as MessageKey
          return (
            <li key={j.id} style={{ background: C.panel2, borderRadius: 10, padding: '8px 12px', display: 'grid', gap: 4 }}>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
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
                    <div key={i.photoId}>· {i.name}: {errorText(t, i.error!.code, i.error!.message)}</div>
                  ))}
                </div>
              )}
              {j.error && !j.batch && <div style={{ color: C.text }}>{errorText(t, j.error.code, j.error.message)}</div>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

// ---------------------------------------------------------------- Gallery
function Gallery({ t, studio, refreshKey, signedIn }: { t: T; studio: StudioApi; refreshKey: number; signedIn: boolean }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all')
  const [items, setItems] = useState<Creation[] | null>(null)
  const [remoteError, setRemoteError] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const load = useCallback(async () => {
    try {
      const d = await studio.creations(filter)
      setItems(d.items)
      setRemoteError(d.remoteError)
    } catch (e) {
      const err = toStudioError(e)
      setMsg(errorText(t, err.code, err.message))
      setItems([])
    }
  }, [studio, filter, t])
  useEffect(() => void load(), [load, refreshKey, signedIn])
  const act = async (f: () => Promise<unknown>, ok?: string) => {
    setMsg(null)
    try {
      await f()
      if (ok) setMsg(ok)
      await load()
    } catch (e) {
      const err = toStudioError(e)
      setMsg(errorText(t, err.code, err.message))
    }
  }
  const filterKeys: Record<string, MessageKey> = { all: 'filter.all', photos: 'filter.photos', videos: 'filter.videos', episodes: 'filter.episodes' }
  return (
    <section aria-labelledby="ps-gallery-h" style={SECTION} data-testid="gallery">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 12 }}>
        <h2 id="ps-gallery-h" style={{ margin: 0, fontSize: 18, flex: '1 1 auto' }}>{t('gallery.title')}</h2>
        <div role="radiogroup" aria-label={t('gallery.filter')} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {FILTERS.map((f) => (
            <button key={f} type="button" role="radio" aria-checked={filter === f} className="ps-chip" onClick={() => setFilter(f)}>
              {t(filterKeys[f]!)}
            </button>
          ))}
        </div>
      </div>
      {msg && <div style={{ marginBottom: 10 }}><Notice tone="info">{msg}</Notice></div>}
      {remoteError && <div style={{ marginBottom: 10 }}><Notice tone="warn">{t('gallery.remoteError', { why: errorText(t, remoteError, '') })}</Notice></div>}
      {items === null ? (
        <Spinner label={t('loading')} />
      ) : items.length === 0 ? (
        <div data-testid="gallery-empty" style={{ textAlign: 'center', padding: '28px 12px', color: C.muted }}>
          <Sparkles size={28} color={C.yellow} aria-hidden />
          <p style={{ color: C.text, fontWeight: 600, margin: '8px 0 4px' }}>{t('gallery.emptyTitle')}</p>
          <p style={{ margin: 0 }}>{t('gallery.empty')}</p>
        </div>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
          {items.map((it) => (
            <Tile key={it.id} t={t} studio={studio} item={it} act={act} />
          ))}
        </ul>
      )}
    </section>
  )
}

function Tile({ t, studio, item, act }: { t: T; studio: StudioApi; item: Creation; act: (f: () => Promise<unknown>, ok?: string) => Promise<void> }) {
  const [url, setUrl] = useState<string | null>(null)
  const [visible, setVisible] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const ref = useRef<HTMLLIElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return setVisible(true)
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setVisible(true), { rootMargin: '200px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  useEffect(() => {
    if (!visible || !item.hasLocal || item.origin !== 'local') return setUrl(null)
    let u: string | null = null
    studio.mediaUrl(item.id).then((x) => { u = x; setUrl(x) }).catch(() => setUrl(null))
    return () => { if (u) URL.revokeObjectURL(u) }
  }, [visible, item.id, item.hasLocal, item.origin, studio])
  const isVideo = item.kind !== 'photo'
  const kindKey: MessageKey = item.kind === 'photo' ? 'kind.photo' : item.kind === 'video' ? 'kind.video' : 'kind.episode'
  const media: CSSProperties = { width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', display: 'block', background: C.page }
  const save = () => {
    if (!url) return
    const a = document.createElement('a')
    a.href = url
    a.download = `${item.title || item.id}.${item.mediaType ?? (isVideo ? 'mp4' : 'png')}`.replace(/[\\/:*?"<>|]/g, '_')
    a.click()
  }
  let body: ReactNode
  if (url) body = isVideo ? <video src={url} controls preload="metadata" style={media} aria-label={item.title} /> : <img src={url} alt={item.title || t(kindKey)} style={media} />
  else
    body = (
      <div style={{ ...media, display: 'grid', placeItems: 'center', color: C.muted }}>
        <div style={{ textAlign: 'center', padding: 8 }}>
          {isVideo ? <Film size={28} color={C.yellow} aria-hidden /> : <ImageIcon size={28} color={C.yellow} aria-hidden />}
          <div style={{ fontSize: 13 }}>{item.origin === 'petiht' ? t('gallery.onPetiht') : item.hasLocal ? t('loading') : t('gallery.noLocal')}</div>
        </div>
      </div>
    )
  return (
    <li ref={ref} className="ps-tile" data-testid="tile">
      {body}
      <div style={{ padding: '8px 10px' }}>
        <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.title}>{item.title || t(kindKey)}</div>
        <div style={{ color: C.muted, fontSize: 12 }}>
          {t(kindKey)} · {item.createdAt.slice(0, 10)} · {item.origin === 'petiht' ? t('gallery.petiht') : item.source === 'mcp' ? t('gallery.byAgent') : t('gallery.local')}
        </div>
      </div>
      <div className="ps-actions" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '0 10px 10px' }}>
        {item.hasLocal ? (
          <button type="button" className="ps-act" onClick={save} disabled={!url} aria-label={t('act.downloadOf', { title: item.title || t(kindKey) })}>
            <Download size={14} aria-hidden /> {t('act.download')}
          </button>
        ) : (
          <button type="button" className="ps-act" onClick={() => void act(() => studio.keepCopy(item.id), t('act.kept'))} disabled={!item.remoteUrl} aria-label={t('act.keepOf', { title: item.title || t(kindKey) })}>
            <Download size={14} aria-hidden /> {t('act.keep')}
          </button>
        )}
        <button type="button" className="ps-act" onClick={() => void act(() => studio.openFolder(item.hasLocal ? item.id : undefined))} aria-label={t('act.folder')}>
          <FolderOpen size={14} aria-hidden /> {t('act.folder')}
        </button>
        <button
          type="button"
          className="ps-act"
          disabled={!item.remoteUrl}
          onClick={() => void act(() => navigator.clipboard.writeText(item.remoteUrl ?? ''), t('act.copied'))}
          aria-label={t('act.copyOf', { title: item.title || t(kindKey) })}
        >
          <Copy size={14} aria-hidden /> {t('act.copy')}
        </button>
        {item.hasLocal && !confirmDelete && (
          <button type="button" className="ps-act" onClick={() => setConfirmDelete(true)} aria-label={t('act.deleteOf', { title: item.title || t(kindKey) })}>
            <Trash2 size={14} aria-hidden /> {t('act.delete')}
          </button>
        )}
        {confirmDelete && (
          <span role="group" aria-label={t('act.deleteAsk')} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
            <span style={{ fontSize: 12 }}>{t('act.deleteAsk')}</span>
            <button type="button" className="ps-act" autoFocus onClick={() => void act(() => studio.deleteLocal(item.id), t('act.deleted'))}>{t('yes')}</button>
            <button type="button" className="ps-act" onClick={() => setConfirmDelete(false)}>{t('no')}</button>
          </span>
        )}
      </div>
    </li>
  )
}
