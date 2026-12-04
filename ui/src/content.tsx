/**
 * Content Crew (spec content-crew): a week plan with Petiht's price per item and ONE
 * total, one confirmation for that total (rule 9), and post drafts the user previews and
 * posts (rule 10). `TotalConfirm` is shared by every "several paid items" flow.
 */
import { ArrowRight, Bot, CalendarDays, ExternalLink, Send, Trash2 } from 'lucide-react'
import { useChatLauncher } from '@kirocrew/app-sdk'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { toStudioError, type Draft, type Plan, type PlanItem, type PlanQuote, type StudioApi } from './api'
import { useMedia } from './gallery'
import { type MessageKey, type T } from './i18n'
import { ErrorText, errorNode } from './portal'
import { Lightbox } from './lightbox'
import type { Ctx } from './panels'
import { HauntedHouseIcon } from './haunted'
import { C, useHalloween } from './theme'
import { ChoiceCards, credits, Field, Notice, section, Spinner } from './ui'

const DRAFTS_SHOWN = 4

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const

/** One total, labelled as the sum of Petiht's prices, and one yes for it (rule 9). */
export function TotalConfirm({
  t,
  total,
  count,
  loading,
  blocked,
  onConfirm,
  makeLabel,
  askKey = 'total.ask',
  label,
}: {
  t: T
  total: number | null
  count: number
  loading: boolean
  blocked?: string | null
  onConfirm: (total: number) => Promise<void>
  makeLabel?: string
  askKey?: MessageKey
  /** What the total is, when it is not a sum of item prices ("3 × Petiht's price for one restoration"). */
  label?: string
}) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => setConfirming(false), [total, count])
  return (
    <div>
      <div className="ps-on-light" data-testid="total-card" aria-live="polite" style={{ background: C.light, color: C.onLight, borderRadius: 10, padding: '10px 14px', borderLeft: `6px solid ${C.blue}`, marginBottom: 12 }}>
        <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase', color: C.blue }}>{t('total.title')}</div>
        {loading || total == null ? (
          <div>{loading ? t('price.loading') : t('price.none')}</div>
        ) : (
          <>
            <div style={{ fontSize: 18 }}><strong style={{ color: C.blue }}>{t('price.credits', { price: credits(total) })}</strong></div>
            <div style={{ fontSize: 13 }}>{label ?? t('total.label', { n: count })}</div>
          </>
        )}
        <div style={{ fontSize: 12 }}>{t('price.note')}</div>
      </div>
      {blocked && <p style={{ color: C.muted, margin: '8px 0' }}>{blocked}</p>}
      {!confirming ? (
        <button type="button" className="ps-btn ps-make" data-testid="make-all" disabled={!!blocked || loading || total == null || count === 0} onClick={() => setConfirming(true)}>
          {makeLabel ?? t('total.makeAll')}
        </button>
      ) : (
        <div role="group" aria-label={t('confirm.title')} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontWeight: 600 }} data-testid="total-ask">{t(askKey, { price: credits(total ?? 0), n: count })}</span>
          <button
            type="button"
            className="ps-btn ps-make"
            disabled={busy}
            autoFocus
            onClick={async () => {
              setBusy(true)
              try {
                await onConfirm(total ?? 0)
                setConfirming(false)
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? <Spinner label={t('confirm.starting')} /> : t('confirm.yes')}
          </button>
          <button type="button" className="ps-btn" disabled={busy} onClick={() => setConfirming(false)}>{t('cancel')}</button>
        </div>
      )}
    </div>
  )
}

const dayKey = (d: string) => `day.${d}` as MessageKey

export function PlanPanel({ ctx, initialPrompt, onDraftsChanged }: { ctx: Ctx; initialPrompt: string; onDraftsChanged: () => void }) {
  const { t, studio } = ctx
  const { openChat } = useChatLauncher()
  const [request, setRequest] = useState(initialPrompt)
  const [plans, setPlans] = useState<{ id: string; title: string; status: string; count: number }[]>([])
  const [plan, setPlan] = useState<Plan | null>(null)
  const [quote, setQuote] = useState<PlanQuote | null>(null)
  const [loadingQuote, setLoadingQuote] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'warn' | 'info'; text: ReactNode } | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => setRequest(initialPrompt), [initialPrompt])
  const fail = (e: unknown) => {
    const err = toStudioError(e)
    setMsg({ tone: 'warn', text: errorNode(t, err.code, err.message) })
    return err
  }
  const loadList = useCallback(() => {
    if (ctx.signedIn) studio.plans().then((d) => setPlans(d.plans)).catch(() => undefined)
  }, [ctx.signedIn, studio])
  useEffect(loadList, [loadList])
  const planned = useMemo(() => plan?.items.filter((i) => i.status === 'planned') ?? [], [plan])
  const itemsKey = JSON.stringify(planned.map((i) => [i.n, i.tool, i.duration, i.resolution, i.tier]))
  useEffect(() => {
    if (!plan || planned.length === 0) return setQuote(null)
    setLoadingQuote(true)
    studio.quotePlan(plan.id).then(setQuote).catch(fail).finally(() => setLoadingQuote(false))
  }, [plan?.id, itemsKey, studio]) // eslint-disable-line react-hooks/exhaustive-deps
  // While items are being made, follow them; finished ones become drafts.
  const making = plan?.items.some((i) => i.status === 'making')
  useEffect(() => {
    if (!plan || !making) return
    const h = setInterval(async () => {
      try {
        const { plan: p } = await studio.plan(plan.id)
        if (p.items.filter((i) => i.status === 'done').length !== plan.items.filter((i) => i.status === 'done').length) onDraftsChanged()
        setPlan(p)
      } catch {
        /* keep the last view */
      }
    }, 2500)
    return () => clearInterval(h)
  }, [plan, making, studio, onDraftsChanged])

  const priceOf = (n: number) => quote?.items.find((r) => r.n === n)?.credits
  const save = async (it: PlanItem, fields: Partial<PlanItem>) => {
    if (!plan) return
    try {
      setPlan((await studio.updatePlanItem(plan.id, it.n, fields)).plan)
    } catch (e) {
      fail(e)
    }
  }
  if (!ctx.signedIn) return <Notice tone="warn">{t('err.NOT_SIGNED_IN')}</Notice>
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <p style={{ color: C.muted, margin: 0 }}>{t('plan.intro')}</p>
      <Field label={t('plan.request')} hint={t('plan.requestHint')}>
        {(id, h) => <textarea id={id} aria-describedby={h} className="ps-input" rows={2} value={request} maxLength={600} onChange={(e) => setRequest(e.target.value)} placeholder={t('plan.placeholder')} />}
      </Field>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="ps-btn"
          data-testid="plan-it"
          disabled={busy || !request.trim()}
          onClick={async () => {
            setBusy(true)
            setMsg(null)
            try {
              const { plan: p } = await studio.createPlan({ request })
              setPlan(p)
              loadList()
            } catch (e) {
              fail(e)
            } finally {
              setBusy(false)
            }
          }}
        >
          <CalendarDays size={16} color={C.yellow} aria-hidden /> {t('plan.planIt')}
        </button>
        <button
          type="button"
          className="ps-btn"
          data-testid="plan-agent"
          disabled={!request.trim()}
          onClick={() => openChat({ agent: 'petiht-content-crew', message: request, autoSend: true })}
        >
          <Bot size={16} color={C.yellow} aria-hidden /> {t('plan.withAgent')}
        </button>
      </div>
      {plans.length > 0 && (
        <Field label={t('plan.saved')}>
          {(id) => (
            <select id={id} className="ps-input" value={plan?.id ?? ''} onChange={async (e) => e.target.value && setPlan((await studio.plan(e.target.value)).plan)}>
              <option value="">{t('plan.pick')}</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>{`${p.title} · ${p.count}`}</option>
              ))}
            </select>
          )}
        </Field>
      )}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {plan && (
        <div style={{ display: 'grid', gap: 12 }} data-testid="plan">
          <h3 style={{ margin: 0, fontSize: 16 }}>{plan.title}</h3>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
            {plan.items.map((it) => (
              <PlanCard key={it.n} t={t} item={it} price={priceOf(it.n)} onSave={(f) => void save(it, f)}
                onRemove={async () => { try { setPlan((await studio.removePlanItem(plan.id, it.n)).plan) } catch (e) { fail(e) } }} />
            ))}
          </ul>
          {planned.length > 0 ? (
            <TotalConfirm
              t={t}
              total={quote?.total ?? null}
              count={quote?.count ?? planned.length}
              loading={loadingQuote}
              onConfirm={async (total) => {
                setMsg(null)
                try {
                  const { plan: p } = await studio.makePlan(plan.id, total)
                  setPlan(p)
                  setMsg({ tone: 'ok', text: t('plan.started') })
                  loadList()
                } catch (e) {
                  const err = fail(e)
                  if (err.code === 'PRICE_CHANGED' && typeof err.extra.total === 'number') setQuote((q) => (q ? { ...q, total: err.extra.total as number } : q))
                }
              }}
            />
          ) : (
            <Notice tone="info">{making ? t('plan.making') : t('plan.allDone')}</Notice>
          )}
        </div>
      )}
    </div>
  )
}

function PlanCard({ t, item, price, onSave, onRemove }: { t: T; item: PlanItem; price?: number; onSave: (f: Partial<PlanItem>) => void; onRemove: () => void }) {
  const [prompt, setPrompt] = useState(item.prompt)
  const [ht, setHt] = useState(item.captionHt)
  const [cap, setCap] = useState(item.caption)
  useEffect(() => {
    setPrompt(item.prompt)
    setHt(item.captionHt)
    setCap(item.caption)
  }, [item.prompt, item.captionHt, item.caption])
  const editable = item.status === 'planned'
  const kind = item.tool === 'photo' ? t('kind.photo') : t('kind.video')
  const state: Record<string, MessageKey> = { making: 'state.polling', done: 'state.done', failed: 'state.failed', planned: 'plan.planned' }
  return (
    <li style={{ background: C.panel2, border: `1px solid ${C.border}`, borderRadius: 12, padding: 12, display: 'grid', gap: 8 }} data-testid="plan-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <strong>{kind} {item.n + 1}</strong>
        <span style={{ color: C.muted }}>· {t(dayKey(item.day))}</span>
        {item.tool === 'video' && <span style={{ color: C.muted }}>· {t('seconds', { n: item.duration ?? 10 })} · {item.aspect}</span>}
        <span style={{ marginLeft: 'auto', color: item.status === 'done' ? C.ok : item.status === 'failed' ? C.text : C.yellow }} data-testid="plan-card-price">
          {item.status === 'planned' ? (price != null ? t('price.credits', { price: credits(price) }) : '…') : t(state[item.status] ?? 'plan.planned')}
        </span>
      </div>
      <Field label={t('plan.prompt')}>
        {(id) => <textarea id={id} className="ps-input" rows={3} value={prompt} disabled={!editable} maxLength={1500} onChange={(e) => setPrompt(e.target.value)} onBlur={() => prompt !== item.prompt && onSave({ prompt })} />}
      </Field>
      <Field label={t('plan.captionHt')}>
        {(id) => <input id={id} className="ps-input" value={ht} disabled={!editable} maxLength={400} onChange={(e) => setHt(e.target.value)} onBlur={() => ht !== item.captionHt && onSave({ captionHt: ht })} />}
      </Field>
      <Field label={t('plan.caption')}>
        {(id) => <input id={id} className="ps-input" value={cap} disabled={!editable} maxLength={400} onChange={(e) => setCap(e.target.value)} onBlur={() => cap !== item.caption && onSave({ caption: cap })} />}
      </Field>
      {editable && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
          <Field label={t('plan.day')}>
            {(id) => (
              <select id={id} className="ps-input" value={item.day} onChange={(e) => onSave({ day: e.target.value })}>
                {DAYS.map((d) => <option key={d} value={d}>{t(dayKey(d))}</option>)}
              </select>
            )}
          </Field>
          {item.tool === 'video' && (
            <ChoiceCards label={t('video.duration')} value={item.duration ?? 10} onChange={(v) => onSave({ duration: v })} options={[5, 8, 10, 15].map((d) => ({ value: d, label: t('seconds', { n: d }) }))} />
          )}
          <button type="button" className="ps-btn" style={{ marginBottom: 12 }} onClick={onRemove} aria-label={t('plan.removeOf', { n: item.n + 1 })}>
            <Trash2 size={16} aria-hidden /> {t('drop.remove')}
          </button>
        </div>
      )}
      {item.error && <div style={{ color: C.text }}><ErrorText t={t} code={item.error.code} message={item.error.message} /></div>}
    </li>
  )
}

/** Post drafts: media + caption. Posting needs the preview and the user's Post (rule 10). */
export function DraftsSection({ t, studio, refreshKey, retryMs }: { t: T; studio: StudioApi; refreshKey: number; retryMs?: number }) {
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [open, setOpen] = useState<Draft | null>(null)
  const [all, setAll] = useState(false)
  const load = useCallback(() => {
    studio.drafts().then((d) => setDrafts(d.drafts)).catch(() => undefined)
  }, [studio])
  useEffect(load, [load, refreshKey])
  if (drafts.length === 0) return null
  const waiting = drafts.filter((d) => d.status !== 'posted').length
  const hw = useHalloween()
  return (
    <section aria-labelledby="ps-drafts-h" style={section()} data-testid="drafts">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <h2 id="ps-drafts-h" style={{ margin: 0, fontSize: hw ? 20 : 18, flex: 1 }}>
          {hw && <HauntedHouseIcon size={22} className="ps-h-ico" aria-hidden />}
          {hw ? t('drafts.titleHw', { n: waiting }) : t('drafts.title', { n: waiting })}
          {hw && <span className="ps-flourish" aria-hidden />}
        </h2>
        {drafts.length > DRAFTS_SHOWN && (
          <button type="button" className="ps-link" data-testid="drafts-all" aria-expanded={all} onClick={() => setAll((v) => !v)}>
            {all ? t('drafts.fewer') : t('drafts.viewAll', { n: drafts.length })} <ArrowRight size={14} aria-hidden />
          </button>
        )}
      </div>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
        {(all ? drafts : drafts.slice(0, DRAFTS_SHOWN)).map((d) => (
          <DraftCard key={d.id} t={t} studio={studio} draft={d} retryMs={retryMs} onOpen={() => setOpen(d)} />
        ))}
      </ul>
      {open && <PostDialog t={t} studio={studio} draft={open} retryMs={retryMs} onClose={() => { setOpen(null); load() }} onChanged={load} />}
    </section>
  )
}

function DraftCard({ t, studio, draft, onOpen, retryMs }: { t: T; studio: StudioApi; draft: Draft; onOpen: () => void; retryMs?: number }) {
  const thumb = useMedia(studio, draft.creationId, 'thumb', true, retryMs)
  const status: Record<string, MessageKey> = { draft: 'drafts.draft', posting: 'drafts.posting', posted: 'drafts.posted', failed: 'drafts.failed', check: 'drafts.check' }
  return (
    <li style={{ background: C.panel2, border: `1px solid ${C.border}`, borderRadius: 12, overflow: 'hidden', display: 'flex', gap: 10 }} data-testid="draft-card">
      <div style={{ width: 92, flex: 'none', background: C.page }}>
        {thumb.url ? <img src={thumb.url} alt="" style={{ width: 92, height: 92, objectFit: 'cover', display: 'block' }} /> : <div style={{ width: 92, height: 92 }} />}
      </div>
      <div style={{ padding: '8px 10px 8px 0', minWidth: 0, display: 'grid', gap: 4, alignContent: 'start' }}>
        <div style={{ fontSize: 13, color: draft.status === 'posted' ? C.ok : C.yellow, fontWeight: 600 }}>{t(status[draft.status] ?? 'drafts.draft')}</div>
        <div style={{ fontSize: 13, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{draft.caption || t('drafts.noCaption')}</div>
        {draft.status === 'posted' && draft.postUrl ? (
          <a href={draft.postUrl} target="_blank" rel="noopener noreferrer" className="ps-link" style={{ fontSize: 13 }}>
            {t('drafts.open')} <ExternalLink size={12} aria-hidden />
          </a>
        ) : (
          <button type="button" className="ps-act" onClick={onOpen} style={{ justifySelf: 'start' }} aria-label={t('drafts.previewOf', { title: draft.title || draft.caption.slice(0, 30) })}>
            <Send size={14} aria-hidden /> {t('drafts.preview')}
          </button>
        )}
      </div>
    </li>
  )
}

function PostDialog({ t, studio, draft, onClose, onChanged, retryMs }: { t: T; studio: StudioApi; draft: Draft; onClose: () => void; onChanged: () => void; retryMs?: number }) {
  const full = useMedia(studio, draft.creationId, 'full', true, retryMs)
  const [d, setD] = useState(draft)
  const [caption, setCaption] = useState(draft.caption)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'warn'; text: ReactNode } | null>(null)
  const [busy, setBusy] = useState(false)
  // The dialog IS the preview: once the media is on screen, tell the backend the user saw it.
  useEffect(() => {
    if (full.state !== 'ready' || d.previewed || d.status === 'posted') return
    studio.previewDraft(d.id).then((r) => setD(r.draft)).catch(() => undefined)
  }, [full.state, d.previewed, d.id, d.status, studio])
  const dirty = caption !== d.caption
  const err = (e: unknown) => {
    const x = toStudioError(e)
    setMsg({ tone: 'warn', text: errorNode(t, x.code, x.message) })
  }
  return (
    <Lightbox
      t={t}
      title={t('post.title')}
      src={full.url}
      video={d.kind !== 'photo'}
      loading={full.state === 'loading' || full.state === 'idle'}
      onClose={onClose}
      footer={
        <div style={{ display: 'grid', gap: 10, maxWidth: 760, margin: '0 auto', width: '100%' }} data-testid="post-dialog">
          <Field label={t('post.caption')}>
            {(id) => <textarea id={id} className="ps-input" rows={3} value={caption} maxLength={1000} disabled={d.status === 'posted'} onChange={(e) => setCaption(e.target.value)} />}
          </Field>
          <div style={{ color: C.muted, fontSize: 13 }} data-testid="post-privacy">{t('post.privacy')}</div>
          {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {dirty && (
              <button type="button" className="ps-btn" disabled={busy} onClick={async () => {
                setBusy(true)
                try {
                  await studio.editDraft(d.id, caption)
                  const r = await studio.previewDraft(d.id) // the user is looking at it with the new caption
                  setD(r.draft)
                  setCaption(r.draft.caption)
                  onChanged()
                } catch (e) { err(e) } finally { setBusy(false) }
              }}>{t('post.saveCaption')}</button>
            )}
            {d.status === 'posted' ? (
              <Notice tone="ok">{t('drafts.posted')} {d.postUrl && <a href={d.postUrl} target="_blank" rel="noopener noreferrer" className="ps-link">{t('drafts.open')}</a>}</Notice>
            ) : (
              <button type="button" className="ps-btn ps-make" data-testid="post-button" disabled={busy || dirty || !d.previewed || !d.postable || d.status === 'check'} onClick={async () => {
                setBusy(true)
                setMsg(null)
                try {
                  const r = await studio.postDraft(d.id)
                  setD(r.draft)
                  setMsg({ tone: 'ok', text: t('post.done') })
                  onChanged()
                } catch (e) { err(e) } finally { setBusy(false) }
              }}>{t('post.post')}</button>
            )}
            <button type="button" className="ps-btn" onClick={async () => { try { await studio.deleteDraft(d.id); onClose() } catch (e) { err(e) } }}>{t('drafts.delete')}</button>
          </div>
          {!d.postable && <div style={{ color: C.muted, fontSize: 13 }}>{t('err.NOT_POSTABLE')}</div>}
          {dirty && <div style={{ color: C.muted, fontSize: 13 }}>{t('post.saveFirst')}</div>}
        </div>
      }
    />
  )
}
