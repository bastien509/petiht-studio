/**
 * Scheduled drops (spec scheduled-drops): make a schedule after seeing Petiht's price and
 * setting caps per run and per week; list schedules with the next run, the last result and
 * this week's credits; Pause/Resume, Run now (its own price confirmation) and Delete (rule 11).
 */
import { CalendarClock, Pause, Play, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { toStudioError, type Lang, type Schedule, type ScheduleInput, type ScheduleRun } from './api'
import { type MessageKey } from './i18n'
import { errorNode } from './portal'
import type { Ctx } from './panels'
import { C } from './theme'
import { ChoiceCards, credits, Field, Notice, PriceCard, Spinner, Toggle } from './ui'

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
const HOUR = 3600_000
const LOCALES: Record<Lang, string> = { en: 'en-US', fr: 'fr-FR', ht: 'fr-HT' }
const userZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

function when(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString(LOCALES[lang], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

/** The command bar's text asks for a photo, not a video (the tool can be changed in the form). */
const photoAsked = (s: string) => /\b(photos?|foto|picture|image)\b/i.test(s) && !/vid[eé]o|videyo/i.test(s)

const runKey = (s: ScheduleRun['state']) => `run.${s}` as MessageKey

export function SchedulesPanel({ ctx, lang, initialPrompt = '', hints = {} }: { ctx: Ctx; lang: Lang; initialPrompt?: string; hints?: { days?: string[]; time?: string } }) {
  const { t, studio } = ctx
  const [list, setList] = useState<Schedule[] | null>(null)
  const [lastCheck, setLastCheck] = useState<string | null>(null)
  const [adding, setAdding] = useState(!!initialPrompt)
  useEffect(() => {
    if (initialPrompt) setAdding(true)
  }, [initialPrompt])
  const [msg, setMsg] = useState<{ tone: 'ok' | 'warn' | 'info'; text: ReactNode } | null>(null)
  const load = useCallback(async () => {
    try {
      const d = await studio.schedules()
      setList(d.schedules)
      setLastCheck(d.lastCheck)
      if (d.schedules.length === 0) setAdding(true)
    } catch (e) {
      const err = toStudioError(e)
      setMsg({ tone: 'warn', text: errorNode(t, err.code, err.message) })
    }
  }, [studio, t])
  useEffect(() => {
    if (ctx.signedIn) void load()
  }, [ctx.signedIn, load])
  // Follow runs being made.
  const busy = list?.some((s) => s.runs.some((r) => r.state === 'making' || r.state === 'posting'))
  useEffect(() => {
    if (!busy) return
    const h = setInterval(() => void load(), 4000)
    return () => clearInterval(h)
  }, [busy, load])
  if (!ctx.signedIn) return <Notice tone="warn">{t('err.NOT_SIGNED_IN')}</Notice>
  const stale = !lastCheck || Date.now() - new Date(lastCheck).getTime() > HOUR
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <p style={{ color: C.muted, margin: 0 }}>{t('sched.intro')}</p>
      {list && list.length > 0 && (
        <div data-testid="sched-check" style={{ fontSize: 13, color: C.muted }}>
          {lastCheck ? t('sched.check', { when: when(lastCheck, lang) }) : t('sched.checkNever')}
          {stale && <div style={{ marginTop: 4 }}><Notice tone="info">{t('sched.checkStale')}</Notice></div>}
        </div>
      )}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {list && list.length === 0 && !adding && <p style={{ margin: 0 }}>{t('sched.none')}</p>}
      {list && list.length > 0 && (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }} data-testid="sched-list">
          {list.map((s) => (
            <ScheduleCard key={s.id} ctx={ctx} lang={lang} s={s} onChanged={load} />
          ))}
        </ul>
      )}
      {adding ? (
        <ScheduleForm
          key={initialPrompt}
          ctx={ctx}
          initialPrompt={initialPrompt}
          hints={hints}
          onCancel={list && list.length > 0 ? () => setAdding(false) : undefined}
          onSaved={() => {
            setAdding(false)
            setMsg({ tone: 'ok', text: t('sched.saved') })
            void load()
          }}
        />
      ) : (
        <button type="button" className="ps-btn" style={{ justifySelf: 'start' }} data-testid="sched-add" onClick={() => { setMsg(null); setAdding(true) }}>
          <CalendarClock size={16} color={C.yellow} aria-hidden /> {t('sched.add')}
        </button>
      )}
    </div>
  )
}

function ScheduleForm({ ctx, onSaved, onCancel, initialPrompt = '', hints = {} }: { ctx: Ctx; onSaved: () => void; onCancel?: () => void; initialPrompt?: string; hints?: { days?: string[]; time?: string } }) {
  const { t, studio } = ctx
  const tz = useMemo(userZone, [])
  const [f, setF] = useState<ScheduleInput>({
    name: '', tool: photoAsked(initialPrompt) ? 'photo' : 'video', prompt: initialPrompt, captionHt: '', caption: '', useBrandKit: true,
    days: hints.days?.length ? hints.days : ['mon'], time: hints.time ?? '08:00', tz,
    duration: 10, aspect: photoAsked(initialPrompt) ? '1:1' : '9:16', capRun: 0, capWeek: 0, autoPost: false,
  })
  const [price, setPrice] = useState<{ credits: number; usd: number | null } | null>(null)
  const [loading, setLoading] = useState(false)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ReactNode>(null)
  const set = (p: Partial<ScheduleInput>) => {
    setAsking(false)
    setF((x) => ({ ...x, ...p }))
  }
  const priceKey = `${f.tool}:${f.duration}`
  useEffect(() => {
    setLoading(true)
    studio
      .quoteSchedule({ tool: f.tool, duration: f.duration, aspect: f.aspect, days: f.days, time: f.time, tz })
      .then((q) => {
        setPrice(q)
        // Start the caps at Petiht's price: one run, and one run per chosen day.
        setF((x) => (x.capRun ? x : { ...x, capRun: q.credits, capWeek: q.credits * Math.max(1, x.days.length) }))
      })
      .catch((e) => {
        const err = toStudioError(e)
        setError(errorNode(t, err.code, err.message))
      })
      .finally(() => setLoading(false))
  }, [priceKey, studio]) // eslint-disable-line react-hooks/exhaustive-deps
  const blocked = !f.name.trim() || !f.prompt.trim() || f.days.length === 0 || !(f.capRun > 0) || !(f.capWeek > 0) || !price
  const save = async () => {
    if (!price) return
    setBusy(true)
    setError(null)
    try {
      await studio.createSchedule(f, price.credits)
      onSaved()
    } catch (e) {
      const err = toStudioError(e)
      if ((err.code === 'PRICE_CHANGED' || err.code === 'CONFIRM_PRICE_REQUIRED') && typeof err.extra.price === 'number') {
        setPrice((p) => ({ credits: err.extra.price as number, usd: p?.usd ?? null }))
      }
      setAsking(false)
      setError(
        err.code === 'CAP_TOO_LOW'
          ? err.extra.which === 'run'
            ? t('sched.capRunLow', { price: credits(Number(err.extra.price)) })
            : t('sched.capWeekLow')
          : errorNode(t, err.code, err.message),
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      data-testid="sched-form"
      onSubmit={(e) => e.preventDefault()}
      style={{ display: 'grid', gap: 4, background: C.panel2, border: `1px solid ${C.border}`, borderRadius: 12, padding: 14 }}
    >
      <h3 style={{ margin: '0 0 8px', fontSize: 16 }}>{t('sched.add')}</h3>
      <Field label={t('sched.name')}>
        {(id) => <input id={id} className="ps-input" value={f.name} maxLength={80} placeholder={t('sched.namePh')} onChange={(e) => set({ name: e.target.value })} />}
      </Field>
      <ChoiceCards label={t('sched.kind')} value={f.tool} onChange={(v) => set({ tool: v, aspect: v === 'video' ? '9:16' : '1:1', capRun: 0, capWeek: 0 })}
        options={[{ value: 'video', label: t('kind.video') }, { value: 'photo', label: t('kind.photo') }]} />
      <Field label={t('sched.prompt')} hint={t('sched.promptHint')}>
        {(id, h) => <textarea id={id} aria-describedby={h} className="ps-input" rows={3} maxLength={1500} value={f.prompt} onChange={(e) => set({ prompt: e.target.value })} />}
      </Field>
      <Toggle label={t('sched.useBrand')} checked={f.useBrandKit} onChange={(v) => set({ useBrandKit: v })} />
      <Field label={t('sched.captionHt')}>
        {(id) => <input id={id} className="ps-input" maxLength={400} value={f.captionHt} onChange={(e) => set({ captionHt: e.target.value })} />}
      </Field>
      <Field label={t('sched.caption')}>
        {(id) => <input id={id} className="ps-input" maxLength={400} value={f.caption} onChange={(e) => set({ caption: e.target.value })} />}
      </Field>
      <div role="group" aria-labelledby="ps-sched-days" style={{ display: 'grid', gap: 6, marginBottom: 12 }}>
        <div id="ps-sched-days" style={{ fontWeight: 600 }}>{t('sched.days')}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {DAYS.map((d) => {
            const on = f.days.includes(d)
            return (
              <button key={d} type="button" role="checkbox" aria-checked={on} className="ps-card-choice" data-testid={`sched-day-${d}`}
                onClick={() => set({ days: on ? f.days.filter((x) => x !== d) : DAYS.filter((x) => x === d || f.days.includes(x)) })}>
                {t(`day.${d}` as MessageKey)}
              </button>
            )
          })}
        </div>
      </div>
      <Field label={t('sched.time')} hint={t('sched.timeHint', { tz })}>
        {(id, h) => <input id={id} aria-describedby={h} type="time" className="ps-input" style={{ maxWidth: 160 }} value={f.time} onChange={(e) => set({ time: e.target.value })} />}
      </Field>
      {f.tool === 'video' && (
        <ChoiceCards label={t('video.duration')} value={f.duration ?? 10} onChange={(v) => set({ duration: v, capRun: 0, capWeek: 0 })}
          options={[5, 8, 10, 15].map((d) => ({ value: d, label: t('seconds', { n: d }) }))} />
      )}
      <PriceCard t={t} quote={price ? { tool: f.tool, credits: price.credits, usd: price.usd, source: '', count: 1 } : null} loading={loading} />
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <Field label={t('sched.capRun')}>
          {(id) => <input id={id} type="number" min={0} step="any" className="ps-input" style={{ maxWidth: 200 }} data-testid="sched-cap-run" value={f.capRun || ''} onChange={(e) => set({ capRun: Number(e.target.value) })} />}
        </Field>
        <Field label={t('sched.capWeek')}>
          {(id) => <input id={id} type="number" min={0} step="any" className="ps-input" style={{ maxWidth: 200 }} data-testid="sched-cap-week" value={f.capWeek || ''} onChange={(e) => set({ capWeek: Number(e.target.value) })} />}
        </Field>
      </div>
      <p style={{ color: C.muted, fontSize: 13, margin: '0 0 10px' }}>{t('sched.capHint')}</p>
      <Toggle label={t('sched.autoPost')} hint={t('sched.autoPostHint')} checked={f.autoPost} onChange={(v) => set({ autoPost: v })} />
      {error && <Notice tone="warn">{error}</Notice>}
      {!asking ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="ps-btn" data-testid="sched-save" disabled={blocked || loading} onClick={() => { setError(null); setAsking(true) }}>
            {t('sched.save')}
          </button>
          {onCancel && <button type="button" className="ps-btn" onClick={onCancel}>{t('cancel')}</button>}
        </div>
      ) : (
        <div role="group" aria-label={t('confirm.title')} style={{ display: 'grid', gap: 8 }}>
          <span style={{ fontWeight: 600 }} data-testid="sched-ask">
            {t('sched.ask', { price: credits(price!.credits), capRun: credits(f.capRun), capWeek: credits(f.capWeek) })}
          </span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="ps-btn" autoFocus disabled={busy} onClick={() => void save()}>
              {busy ? <Spinner label={t('confirm.starting')} /> : t('sched.yesSave')}
            </button>
            <button type="button" className="ps-btn" disabled={busy} onClick={() => setAsking(false)}>{t('cancel')}</button>
          </div>
        </div>
      )}
    </form>
  )
}

function ScheduleCard({ ctx, lang, s, onChanged }: { ctx: Ctx; lang: Lang; s: Schedule; onChanged: () => Promise<void> }) {
  const { t, studio } = ctx
  const [ask, setAsk] = useState<null | { kind: 'run'; price: number } | { kind: 'delete' }>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'warn'; text: ReactNode } | null>(null)
  const fail = (e: unknown) => {
    const err = toStudioError(e)
    setMsg({ tone: 'warn', text: errorNode(t, err.code, err.message) })
    return err
  }
  const act = async (f: () => Promise<unknown>) => {
    setBusy(true)
    setMsg(null)
    try {
      await f()
      await onChanged()
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }
  const days = s.days.map((d) => t(`day.${d}` as MessageKey)).join(', ')
  const what = s.tool === 'video' ? `${t('kind.video')} ${t('seconds', { n: s.duration ?? 10 })}` : t('kind.photo')
  const last = s.lastRun
  return (
    <li data-testid="sched-card" style={{ background: C.panel2, border: `1px solid ${C.border}`, borderRadius: 12, padding: 12, display: 'grid', gap: 6 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 15 }}>{s.name}</strong>
        <span data-testid="sched-state" style={{ fontSize: 12, fontWeight: 700, borderRadius: 999, padding: '2px 10px', background: s.paused ? C.border : C.yellow, color: s.paused ? C.text : C.onYellow }}>
          {s.paused ? t('sched.paused') : t('sched.active')}
        </span>
        <span style={{ color: C.muted }}>· {what} · {s.autoPost ? t('sched.autoOn') : t('sched.autoOff')}</span>
      </div>
      <div>{t('sched.every', { days, time: s.time })}</div>
      <div data-testid="sched-next">{s.nextRun ? t('sched.next', { when: when(s.nextRun, lang) }) : t('sched.nextNone')}</div>
      <div data-testid="sched-last" style={{ color: C.muted }}>
        {last ? t('sched.last', { when: when(last.at, lang), state: t(runKey(last.state)) }) : t('sched.lastNone')}
        {last?.note && <div style={{ color: C.text, fontSize: 13, marginTop: 2 }}>{last.note.text}</div>}
        {last?.postUrl && (
          <a href={last.postUrl} target="_blank" rel="noopener noreferrer" className="ps-link" style={{ fontSize: 13 }}>{t('drafts.open')}</a>
        )}
      </div>
      <div data-testid="sched-spent">
        <strong>{t('sched.spent', { spent: credits(s.spentWeek), cap: credits(s.capWeek) })}</strong>
        <span style={{ color: C.muted, fontSize: 13 }}> · {t('sched.spentLabel')}</span>
      </div>
      <div style={{ color: C.muted, fontSize: 13 }}>{t('sched.caps', { run: credits(s.capRun), week: credits(s.capWeek) })}</div>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {!ask ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="ps-btn" disabled={busy} aria-label={t(s.paused ? 'sched.resumeOf' : 'sched.pauseOf', { name: s.name })}
            data-testid="sched-pause" onClick={() => void act(() => studio.updateSchedule(s.id, { paused: !s.paused }))}>
            {s.paused ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />} {s.paused ? t('sched.resume') : t('sched.pause')}
          </button>
          <button type="button" className="ps-btn" disabled={busy} aria-label={t('sched.runOf', { name: s.name })} data-testid="sched-run"
            onClick={async () => {
              setMsg(null)
              try {
                const q = await studio.quoteSavedSchedule(s.id) // Petiht's fresh price, right before asking
                setAsk({ kind: 'run', price: q.credits })
              } catch (e) {
                fail(e)
              }
            }}>
            {t('sched.runNow')}
          </button>
          <button type="button" className="ps-btn" disabled={busy} aria-label={t('sched.deleteOf', { name: s.name })} data-testid="sched-delete" onClick={() => { setMsg(null); setAsk({ kind: 'delete' }) }}>
            <Trash2 size={16} aria-hidden /> {t('sched.delete')}
          </button>
        </div>
      ) : (
        <div role="group" aria-label={t('confirm.title')} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontWeight: 600 }} data-testid="sched-confirm">
            {ask.kind === 'run' ? t('sched.runAsk', { price: credits(ask.price), name: s.name }) : t('sched.deleteAsk', { name: s.name })}
          </span>
          {ask.kind === 'run' ? (
            <button type="button" className="ps-btn ps-make" autoFocus disabled={busy} onClick={() => void act(async () => {
              try {
                await studio.runSchedule(s.id, ask.price)
                setAsk(null)
                setTimeout(() => setMsg({ tone: 'ok', text: t('sched.runStarted') }))
              } catch (e) {
                const err = toStudioError(e)
                if (err.code === 'PRICE_CHANGED' && typeof err.extra.price === 'number') setAsk({ kind: 'run', price: err.extra.price })
                else setAsk(null)
                throw err
              }
            })}>
              {busy ? <Spinner label={t('confirm.starting')} /> : t('confirm.yes')}
            </button>
          ) : (
            <button type="button" className="ps-btn" autoFocus disabled={busy} onClick={() => void act(async () => { await studio.deleteSchedule(s.id); setAsk(null) })}>
              {t('sched.yesDelete')}
            </button>
          )}
          <button type="button" className="ps-btn" disabled={busy} onClick={() => setAsk(null)}>{t('cancel')}</button>
        </div>
      )}
    </li>
  )
}
