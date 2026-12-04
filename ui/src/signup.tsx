/**
 * Create a Petiht account (spec registration): the form, the activation step, field messages
 * and the cooldown (security rule 18). Both passwords leave the page in one request and the
 * fields are cleared as it is sent (rule 15).
 */
import { Coins, ExternalLink, MailCheck, ShieldCheck, Smartphone, Sparkles, UserPlus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toStudioError, type SignUpForm, type Status, type StudioApi } from './api'
import { errorText, type MessageKey, type T } from './i18n'
import { C } from './theme'
import { Field, Notice, Spinner } from './ui'

export const TERMS_URL = 'https://petiht.com/static/terms'
export const PRIVACY_URL = 'https://petiht.com/static/privacy'
const COOLDOWN_MS = 2000
/** The Petiht Studio bridge takes at most 256 characters per field. */
const FIELD_MAX = 256
const USERNAME_RE = /^[a-z0-9_.]{3,32}$/

type Fields = 'username' | 'email' | 'password' | 'passwordConfirm' | 'firstName' | 'lastName' | 'terms' | 'code' | 'form'
type Errors = Partial<Record<Fields, string>>
/** Refusals shown with Petiht's own message (RG3.1, RG3.2, RG3.4). */
const PETIHTS_WORDS = ['SIGNUP_REFUSED', 'ACTIVATION_REFUSED', 'RATE_LIMITED']

/** Busy while the request runs; then, after an error, 2 more seconds (rule 18). */
function useCooldown() {
  const [busy, setBusy] = useState(false)
  const [cooling, setCooling] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  useEffect(() => () => clearTimeout(timer.current), [])
  const run = async (f: () => Promise<void>) => {
    if (busy || cooling) return
    setBusy(true)
    let failed = false
    try {
      await f()
    } catch {
      failed = true
    } finally {
      setBusy(false)
      if (failed) {
        setCooling(true)
        timer.current = setTimeout(() => setCooling(false), COOLDOWN_MS)
      }
    }
  }
  return { busy, waiting: busy || cooling, run }
}

/** A refusal for the field it is about: Petiht's words for Petiht's refusals, the page's words for ours. */
function fieldErrors(t: T, e: unknown): Errors {
  const err = toStudioError(e)
  const field = (typeof err.extra.field === 'string' ? err.extra.field : 'form') as Fields
  if (PETIHTS_WORDS.includes(err.code) && err.message) return { [field]: err.message }
  if (err.code === 'BAD_REQUEST') {
    const key = `signup.bad.${field}` as MessageKey
    const own = t(key)
    if (own !== key) return { [field]: own }
  }
  // Our own words in the page's language; never a raw exception (INTERNAL is "Something went wrong").
  return { [field]: errorText(t, err.code, err.message) }
}

function Under({ id, text }: { id: string; text?: string }) {
  if (!text) return null
  return (
    <div id={id} role="alert" data-testid={`err-${id}`} style={{ color: C.yellow, fontSize: 13, margin: '-6px 0 10px', fontWeight: 600 }}>
      {text}
    </div>
  )
}

/** The register page (RG1.5): a welcome side and the form, or the code step when Petiht asks for it. */
export function RegisterPage({ t, studio, status, onStatus, onSignIn, onClose }: {
  t: T; studio: StudioApi; status: Status; onStatus: (s: Status) => void; onSignIn: () => void; onClose: () => void
}) {
  const perks: { icon: typeof Sparkles; key: MessageKey }[] = [
    { icon: Smartphone, key: 'register.perk.same' },
    { icon: Sparkles, key: 'register.perk.make' },
    { icon: Coins, key: 'register.perk.credits' },
    { icon: ShieldCheck, key: 'register.perk.safe' },
  ]
  return (
    <section className="ps-register" aria-labelledby="ps-register-h" data-testid="register-page">
      <div className="ps-register-hero">
        <h2 id="ps-register-h" className="ps-register-title">{t('register.title')}</h2>
        <p className="ps-register-lead">{t('register.lead')}</p>
        <ul className="ps-register-perks">
          {perks.map(({ icon: Icon, key }) => (
            <li key={key}>
              <span className="ps-register-ico" aria-hidden><Icon size={18} /></span>
              <span>{t(key)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="ps-register-card">
        <button type="button" className="ps-btn ps-icon-btn ps-register-close" onClick={onClose} aria-label={t('register.close')} data-testid="register-close">
          <X size={16} aria-hidden />
        </button>
        {status.activationPending ? (
          <ActivationForm t={t} studio={studio} onStatus={onStatus} />
        ) : (
          <SignUpForm t={t} studio={studio} onStatus={onStatus} onSignIn={onSignIn} heading={false} />
        )}
      </div>
    </section>
  )
}

export function SignUpForm({ t, studio, onStatus, onSignIn, heading = true }: { t: T; studio: StudioApi; onStatus: (s: Status) => void; onSignIn: () => void; heading?: boolean }) {
  const [f, setF] = useState<SignUpForm>({ username: '', email: '', password: '', passwordConfirm: '', firstName: '', lastName: '', terms: false })
  const [errors, setErrors] = useState<Errors>({})
  const { busy, waiting, run } = useCooldown()
  const set = (p: Partial<SignUpForm>) => {
    setF((x) => ({ ...x, ...p }))
    setErrors((e) => {
      const n = { ...e }
      for (const k of Object.keys(p)) delete n[k as Fields]
      delete n.form
      return n
    })
  }
  // The page checks the same rules the backend checks (rule 16), so most mistakes show before sending.
  const local = (): Errors => {
    const e: Errors = {}
    if (!USERNAME_RE.test(f.username.trim())) e.username = t('signup.bad.username')
    if (!f.email.trim() || !f.email.includes('@') || f.email.trim().length > 200) e.email = t('signup.bad.email')
    if (f.password.length < 6 || f.password.length > FIELD_MAX) e.password = t('signup.bad.password')
    if (f.passwordConfirm !== f.password) e.passwordConfirm = t('signup.bad.passwordConfirm')
    if (!f.terms) e.terms = t('signup.bad.terms')
    return e
  }
  const submit = () =>
    run(async () => {
      const e = local()
      if (Object.keys(e).length) {
        setErrors(e)
        throw new Error('form')
      }
      const sent = { ...f, username: f.username.trim(), email: f.email.trim() }
      setF((x) => ({ ...x, password: '', passwordConfirm: '' })) // never kept in the page after sending
      try {
        onStatus(await studio.signUp(sent))
      } catch (err) {
        setErrors(fieldErrors(t, err))
        throw err
      }
    })
  const input = (field: keyof SignUpForm, label: string, extra: { type?: string; autoComplete?: string; hint?: string; maxLength: number }) => (
    <>
      <Field label={label} hint={extra.hint}>
        {(id, h) => (
          <input id={id} aria-describedby={[h, errors[field as Fields] ? `su-${field}` : ''].filter(Boolean).join(' ') || undefined}
            aria-invalid={!!errors[field as Fields]} className="ps-input" type={extra.type ?? 'text'} autoComplete={extra.autoComplete}
            maxLength={extra.maxLength} value={f[field] as string} data-testid={`su-${field}`} onChange={(e) => set({ [field]: e.target.value })} />
        )}
      </Field>
      <Under id={`su-${field}`} text={errors[field as Fields]} />
    </>
  )
  return (
    <form data-testid="signup-form" noValidate onSubmit={(e) => { e.preventDefault(); void submit() }}>
      {heading ? (
        <>
          <h3 style={{ marginTop: 0, fontSize: 15 }}><UserPlus size={16} color={C.yellow} aria-hidden style={{ verticalAlign: -3 }} /> {t('signup.title')}</h3>
          <p style={{ color: C.muted, marginTop: 0, fontSize: 13 }}>{t('signup.intro')}</p>
        </>
      ) : (
        <h3 className="ps-register-form-h">{t('signup.title')}</h3>
      )}
      {input('username', t('signup.username'), { autoComplete: 'username', hint: t('signup.usernameHint'), maxLength: 32 })}
      {input('email', t('signup.email'), { type: 'email', autoComplete: 'email', maxLength: 200 })}
      {input('password', t('settings.password'), { type: 'password', autoComplete: 'new-password', hint: t('signup.passwordHint'), maxLength: FIELD_MAX })}
      {input('passwordConfirm', t('signup.passwordConfirm'), { type: 'password', autoComplete: 'new-password', maxLength: FIELD_MAX })}
      <div style={{ display: 'grid', gap: 0, gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', columnGap: 10 }}>
        <div>{input('firstName', t('signup.firstName'), { autoComplete: 'given-name', maxLength: 60 })}</div>
        <div>{input('lastName', t('signup.lastName'), { autoComplete: 'family-name', maxLength: 60 })}</div>
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', margin: '4px 0 10px' }}>
        <input id="ps-su-terms" type="checkbox" required checked={f.terms} data-testid="su-terms" aria-invalid={!!errors.terms}
          aria-describedby={errors.terms ? 'su-terms' : undefined} onChange={(e) => set({ terms: e.target.checked })}
          style={{ width: 20, height: 20, marginTop: 2, accentColor: C.yellow, flex: 'none' }} />
        <label htmlFor="ps-su-terms">
          {t('signup.agree1')}{' '}
          <a href={TERMS_URL} target="_blank" rel="noopener noreferrer" className="ps-link" data-testid="su-terms-link">{t('signup.terms')}<ExternalLink size={12} aria-hidden /></a>
          {' '}{t('signup.and')}{' '}
          <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer" className="ps-link" data-testid="su-privacy-link">{t('signup.privacy')}<ExternalLink size={12} aria-hidden /></a>
        </label>
      </div>
      <Under id="su-terms" text={errors.terms} />
      {errors.form && <div style={{ marginBottom: 10 }} data-testid="err-su-form"><Notice tone="warn">{errors.form}</Notice></div>}
      <button type="submit" className="ps-btn" data-testid="su-submit" disabled={waiting} aria-busy={busy}>
        {busy ? <Spinner label={t('signup.creating')} /> : <UserPlus size={16} aria-hidden />} {t('signup.create')}
      </button>
      <p style={{ marginBottom: 0 }}>
        {t('signup.haveAccount')}{' '}
        <button type="button" className="ps-link" data-testid="su-to-signin" onClick={onSignIn}>{t('settings.signIn')}</button>
      </p>
    </form>
  )
}

export function ActivationForm({ t, studio, onStatus }: { t: T; studio: StudioApi; onStatus: (s: Status) => void }) {
  const [code, setCode] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [sent, setSent] = useState(false)
  const { busy, waiting, run } = useCooldown()
  const act = (f: () => Promise<Status>, after?: (s: Status) => void) =>
    run(async () => {
      setErrors({})
      try {
        const s = await f()
        after?.(s)
        onStatus(s)
      } catch (e) {
        setErrors(fieldErrors(t, e))
        // The bridge no longer takes the new account's token: the backend forgot it; back to Sign in.
        if (toStudioError(e).code === 'NOT_SIGNED_IN') studio.status().then(onStatus).catch(() => undefined)
        throw e
      }
    })
  return (
    <form data-testid="activation-form" noValidate onSubmit={(e) => { e.preventDefault(); void act(() => studio.activate(code)) }}>
      <h3 style={{ marginTop: 0, fontSize: 15 }}><MailCheck size={16} color={C.yellow} aria-hidden style={{ verticalAlign: -3 }} /> {t('signup.activateTitle')}</h3>
      <Field label={t('signup.code')} hint={t('signup.codeHint')}>
        {(id, h) => (
          <input id={id} aria-describedby={[h, errors.code ? 'su-code' : ''].filter(Boolean).join(' ')} aria-invalid={!!errors.code}
            className="ps-input" inputMode="numeric" autoComplete="one-time-code" maxLength={12} value={code} data-testid="su-code"
            onChange={(e) => { setCode(e.target.value); setErrors({}) }} />
        )}
      </Field>
      <Under id="su-code" text={errors.code} />
      {errors.form && <div style={{ marginBottom: 10 }}><Notice tone="warn">{errors.form}</Notice></div>}
      {sent && !errors.form && <div style={{ marginBottom: 10 }}><Notice tone="ok">{t('signup.resent')}</Notice></div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="submit" className="ps-btn" data-testid="su-activate" disabled={waiting || !code.trim()} aria-busy={busy}>{t('settings.verify')}</button>
        <button type="button" className="ps-btn" data-testid="su-resend" disabled={waiting}
          onClick={() => void act(() => studio.resendActivation(), () => setSent(true))}>{t('signup.resend')}</button>
        <button type="button" className="ps-btn" data-testid="su-back" disabled={busy}
          onClick={() => void act(() => studio.signOut())}>{t('signup.back')}</button>
      </div>
    </form>
  )
}
