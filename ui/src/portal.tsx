/**
 * Buy AI credits, Get Pro, Add money (spec petiht-portal; security rules 20-22).
 * The page only asks the backend to open the Petiht portal in the browser: payment stays
 * on Petiht's site, the one-time link never reaches the page, and the app shows no price of its own.
 * After an opening, the credits and the Pro status are read again on window focus and every
 * 15 seconds for 5 minutes: "+N credits added", "You're Pro now".
 */
import { Coins, Crown, Wallet, X } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { toStudioError, type PortalTarget, type StudioApi } from './api'
import { errorText, type MessageKey, type T } from './i18n'
import { credits } from './ui'

const WATCH_MS = 5 * 60 * 1000
const EVERY_MS = 15 * 1000
const COOLDOWN_MS = 2000

type Note = { id: number; tone: 'ok' | 'info' | 'warn'; text: string; testid: string }
interface PortalState {
  t: T
  busy: boolean
  isPro: boolean
  packageName: string | null
  open: (to: PortalTarget) => void
}
const Ctx = createContext<PortalState | null>(null)

export function usePortal(): PortalState | null {
  return useContext(Ctx)
}

export function PortalProvider({
  t, studio, signedIn, username, balance, onBalance, everyMs = EVERY_MS, watchMs = WATCH_MS, children,
}: {
  t: T
  studio: StudioApi
  signedIn: boolean
  username: string | null
  balance: number | null
  onBalance: (n: number) => void
  everyMs?: number
  watchMs?: number
  children: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const [plan, setPlan] = useState<{ isPro: boolean; packageName: string | null }>({ isPro: false, packageName: null })
  const [notes, setNotes] = useState<Note[]>([])
  const [watching, setWatching] = useState(false)
  const until = useRef(0)
  const last = useRef<number | null>(balance)
  const wasPro = useRef<boolean | null>(null)
  const seq = useRef(0)
  useEffect(() => { last.current = balance }, [balance])

  const note = useCallback((tone: Note['tone'], text: string, testid: string) => {
    seq.current += 1
    const n = { id: seq.current, tone, text, testid }
    // One note of each kind, newest first, at most three.
    setNotes((old) => [n, ...old.filter((x) => x.testid !== testid)].slice(0, 3))
  }, [])

  // The Pro status, at sign-in.
  useEffect(() => {
    if (!signedIn) {
      setPlan({ isPro: false, packageName: null })
      wasPro.current = null
      setWatching(false)
      return
    }
    studio.accountPlan().then((p) => { wasPro.current = p.isPro; setPlan(p) }).catch(() => undefined)
  }, [signedIn, studio])

  const check = useCallback(async () => {
    const [c, p] = await Promise.allSettled([studio.credits(), studio.accountPlan()])
    if (c.status === 'fulfilled') {
      const n = c.value.credits ?? c.value.videoCredits
      if (typeof n === 'number') {
        if (last.current != null && n > last.current) note('ok', t('portal.added', { n: credits(n - last.current) }), 'portal-added')
        last.current = n
        onBalance(n)
      }
    }
    if (p.status === 'fulfilled') {
      if (wasPro.current === false && p.value.isPro) {
        note('ok', p.value.packageName ? t('portal.proNowPackage', { package: p.value.packageName }) : t('portal.proNow'), 'portal-pro')
      }
      if (wasPro.current !== null || p.value.isPro) wasPro.current = p.value.isPro
      setPlan(p.value)
    }
    if (Date.now() > until.current) setWatching(false)
  }, [studio, t, note, onBalance])

  // The watch: on window focus and every 15 s, until 5 minutes after the last opening.
  useEffect(() => {
    if (!watching) return
    const onFocus = () => void check()
    window.addEventListener('focus', onFocus)
    const h = setInterval(() => void check(), everyMs)
    return () => {
      window.removeEventListener('focus', onFocus)
      clearInterval(h)
    }
  }, [watching, check, everyMs])

  const open = useCallback((to: PortalTarget) => {
    if (busy) return
    setBusy(true)
    if (wasPro.current === null) wasPro.current = plan.isPro
    studio.portal(to).then(
      (r) => {
        setBusy(false)
        if (r.demo) return note('info', t('portal.demo'), 'portal-open')
        note('info', t('portal.opened', { name: username ?? '' }), 'portal-open')
        until.current = Date.now() + watchMs
        setWatching(true)
      },
      (e) => {
        const err = toStudioError(e)
        note('warn', errorText(t, err.code, err.message), 'portal-open')
        setTimeout(() => setBusy(false), COOLDOWN_MS) // no quick second try after an error
      },
    )
  }, [busy, plan.isPro, studio, t, note, username, watchMs])

  return (
    <Ctx.Provider value={{ t, busy, isPro: plan.isPro, packageName: plan.packageName, open }}>
      {children}
      {notes.length > 0 && (
        <div className="ps-portal-notes" data-testid="portal-notes">
          {notes.map((n) => (
            <div key={n.id} className={`ps-portal-note ps-portal-note-${n.tone}`} role={n.tone === 'warn' ? 'alert' : 'status'} data-testid={n.testid}>
              {n.testid === 'portal-pro' && <Crown size={18} aria-hidden style={{ flex: 'none' }} />}
              {n.testid === 'portal-added' && <Coins size={18} aria-hidden style={{ flex: 'none' }} />}
              <span style={{ flex: 1 }}>{n.text}</span>
              <button type="button" className="ps-x ps-portal-x" aria-label={t('portal.closeNote')} onClick={() => setNotes((o) => o.filter((x) => x.id !== n.id))}>
                <X size={14} aria-hidden />
              </button>
            </div>
          ))}
        </div>
      )}
    </Ctx.Provider>
  )
}

const BUY: Record<'credits' | 'pro' | 'topup', { key: MessageKey; icon: typeof Coins }> = {
  credits: { key: 'portal.buyCredits', icon: Coins },
  pro: { key: 'portal.getPro', icon: Crown },
  topup: { key: 'portal.addMoney', icon: Wallet },
}

/** Any of the three buttons. "Get Pro" is left out while the account is Pro. */
export function BuyButtons({ targets = ['credits', 'pro', 'topup'], compact = false, where }: { targets?: ('credits' | 'pro' | 'topup')[]; compact?: boolean; where: string }) {
  const p = usePortal()
  if (!p) return null
  const shown = targets.filter((to) => !(to === 'pro' && p.isPro))
  if (shown.length === 0) return null
  return (
    <span className={compact ? 'ps-buy ps-buy-compact' : 'ps-buy'} data-testid={`buy-${where}`}>
      {shown.map((to) => {
        const { key, icon: Icon } = BUY[to]
        const label = p.t(key)
        // In the top bar only Buy AI credits keeps its words; Get Pro and Add money are icons with their name and a tooltip.
        const iconOnly = compact && to !== 'credits'
        return (
          <button key={to} type="button" className={`ps-btn ps-buy-btn${to === 'credits' ? ' ps-buy-main' : ''}${iconOnly ? ' ps-buy-icon' : ''}`} data-testid={`buy-${where}-${to}`}
            disabled={p.busy} aria-busy={p.busy} aria-label={compact ? label : undefined} title={iconOnly ? label : undefined} onClick={() => p.open(to)}>
            <Icon size={16} aria-hidden />{iconOnly ? null : <> <span className={compact ? 'ps-hide-sm' : undefined}>{label}</span></>}
          </button>
        )
      })}
    </span>
  )
}

/** An error's words; for not enough credits and Pro only, the buttons that fix it (PT1.3). */
export function ErrorText({ t, code, message }: { t: T; code: string; message: string }) {
  const text = errorText(t, code, message)
  const targets = code === 'NOT_ENOUGH_CREDITS' ? (['credits', 'topup'] as const) : code === 'PRO_REQUIRED' ? (['pro'] as const) : null
  if (!targets) return <>{text}</>
  return (
    <span className="ps-err-buy">
      {text} <BuyButtons targets={[...targets]} where={code === 'PRO_REQUIRED' ? 'pro-required' : 'no-credits'} />
    </span>
  )
}

/** For places that keep an error in state: the words, with the buttons when they help. */
export function errorNode(t: T, code: string, message: string): ReactNode {
  return code === 'NOT_ENOUGH_CREDITS' || code === 'PRO_REQUIRED' ? <ErrorText t={t} code={code} message={message} /> : errorText(t, code, message)
}
