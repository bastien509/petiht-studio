/**
 * Telenovela Writers' Room (spec writers-room): a season for one Petiht series. The bible
 * and 10 outlines (edited here or by the Kiro Crew agents in chat), the continuity check,
 * free writing with Petiht's episode-write, ONE total and one yes to make the season, and a
 * season page with only the parts the user picks.
 */
import { useChatLauncher } from '@kirocrew/app-sdk'
import { Bot, Download, ListChecks, PenLine, Square } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { toStudioError, type ArchiveQuote, type Room, type RoomIssue, type RoomOutline, type Series } from './api'
import { TotalConfirm } from './content'
import { type MessageKey, type T } from './i18n'
import { ErrorText, errorNode } from './portal'
import type { Ctx } from './panels'
import { C } from './theme'
import { ChoiceCards, credits, Field, Notice, Spinner, Toggle } from './ui'

const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0)

export function RoomPanel({ ctx }: { ctx: Ctx }) {
  const { t, studio } = ctx
  const [series, setSeries] = useState<Series[]>([])
  const [saved, setSaved] = useState<{ id: string; title: string; written: number }[]>([])
  const [pick, setPick] = useState<number | ''>('')
  const [duration, setDuration] = useState(10)
  const [resolution, setResolution] = useState('720p')
  const [room, setRoom] = useState<Room | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<ReactNode>(null)
  const load = useCallback(() => {
    studio.tnSeries().then((d) => setSeries(d.series)).catch(() => undefined)
    studio.rooms().then((d) => setSaved(d.rooms)).catch(() => undefined)
  }, [studio])
  useEffect(() => {
    if (ctx.signedIn) load()
  }, [ctx.signedIn, load])
  if (!ctx.signedIn) return <Notice tone="warn">{t('err.NOT_SIGNED_IN')}</Notice>
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <p style={{ color: C.muted, margin: 0 }}>{t('room.intro')}</p>
      {saved.length > 0 && (
        <Field label={t('room.saved')}>
          {(id) => (
            <select id={id} className="ps-input" value={room?.id ?? ''} onChange={async (e) => {
              if (!e.target.value) return setRoom(null)
              try {
                setRoom((await studio.room(e.target.value)).room)
              } catch (err) {
                const x = toStudioError(err)
                setMsg(errorNode(t, x.code, x.message))
              }
            }}>
              <option value="">{t('room.pick')}</option>
              {saved.map((r) => <option key={r.id} value={r.id}>{`${r.title} · ${t('room.writtenN', { n: r.written })}`}</option>)}
            </select>
          )}
        </Field>
      )}
      {!room && (
        <div data-testid="room-new" style={{ display: 'grid', gap: 4, background: C.panel2, border: `1px solid ${C.border}`, borderRadius: 12, padding: 12 }}>
          <strong style={{ marginBottom: 6 }}>{t('room.new')}</strong>
          {series.length === 0 ? (
            <Notice tone="info">{t('room.noSeries')}</Notice>
          ) : (
            <>
              <Field label={t('room.series')}>
                {(id) => (
                  <select id={id} className="ps-input" value={pick} onChange={(e) => setPick(e.target.value ? Number(e.target.value) : '')}>
                    <option value="">{t('room.pickSeries')}</option>
                    {series.map((s) => <option key={s.id} value={s.id}>{`${s.title} · ${t('room.castN', { n: s.character_count ?? 0 })}`}</option>)}
                  </select>
                )}
              </Field>
              <ChoiceCards label={t('video.duration')} value={duration} onChange={setDuration} options={[5, 8, 10, 15].map((d) => ({ value: d, label: t('seconds', { n: d }) }))} />
              <ChoiceCards label={t('room.resolution')} value={resolution} onChange={setResolution} options={['360p', '720p'].map((r) => ({ value: r, label: r }))} />
              <button type="button" className="ps-btn" style={{ justifySelf: 'start' }} data-testid="room-create" disabled={pick === '' || busy} onClick={async () => {
                setBusy(true)
                setMsg(null)
                try {
                  setRoom((await studio.createRoom(pick as number, duration, resolution)).room)
                  load()
                } catch (e) {
                  const x = toStudioError(e)
                  setMsg(errorNode(t, x.code, x.message))
                } finally {
                  setBusy(false)
                }
              }}>{busy ? <Spinner label={t('loading')} /> : t('room.create')}</button>
            </>
          )}
        </div>
      )}
      {msg && <Notice tone="warn">{msg}</Notice>}
      {room && <RoomView key={room.id} ctx={ctx} initial={room} onClose={() => { setRoom(null); load() }} />}
    </div>
  )
}

function RoomView({ ctx, initial, onClose }: { ctx: Ctx; initial: Room; onClose: () => void }) {
  const { t, studio } = ctx
  const { openChat } = useChatLauncher()
  const [r, setR] = useState(initial)
  const [budget, setBudget] = useState<number | null>(null)
  const [issues, setIssues] = useState<RoomIssue[] | null>(null)
  const [quote, setQuote] = useState<ArchiveQuote | null>(null)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'warn' | 'info'; text: ReactNode } | null>(null)
  const fail = (e: unknown) => {
    const x = toStudioError(e)
    setMsg({ tone: 'warn', text: errorNode(t, x.code, x.message) })
    return x
  }
  useEffect(() => {
    studio.tnConfig().then((c) => setBudget(c.max_speech_words_by_duration[String(r.duration)] ?? null)).catch(() => undefined)
  }, [studio, r.duration])
  const busy = r.season.status === 'running' || r.outlines.some((o) => o.status === 'writing' || o.status === 'queued' || o.status === 'making')
  useEffect(() => {
    if (!busy) return
    const h = setInterval(() => studio.room(r.id).then((d) => setR(d.room)).catch(() => undefined), 2000)
    return () => clearInterval(h)
  }, [busy, r.id, studio])
  const written = r.outlines.filter((o) => o.status === 'written').length
  useEffect(() => {
    if (busy || written === 0) return setQuote(null)
    studio.quoteSeason(r.id).then(setQuote).catch(fail)
  }, [busy, written, r.id, studio]) // eslint-disable-line react-hooks/exhaustive-deps
  const chat = (agent: string) =>
    openChat({ agent, autoSend: true, message: t('room.chatMessage', { id: r.id, title: r.title }) })
  return (
    <div style={{ display: 'grid', gap: 14 }} data-testid="room">
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0, fontSize: 16, flex: 1 }}>{r.title} <span style={{ color: C.muted, fontWeight: 400 }}>· {t('seconds', { n: r.duration })} · {r.resolution}</span></h3>
        <button type="button" className="ps-btn" onClick={onClose}>{t('room.other')}</button>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} data-testid="room-agents">
        {(['petiht-writer', 'petiht-director', 'petiht-kreyol-coach'] as const).map((a) => (
          <button key={a} type="button" className="ps-btn" onClick={() => chat(a)} data-testid={`room-chat-${a}`}>
            <Bot size={16} color={C.yellow} aria-hidden /> {t(`room.agent.${a}` as MessageKey)}
          </button>
        ))}
      </div>
      <p style={{ color: C.muted, fontSize: 13, margin: 0 }}>{t('room.agentsHint')}</p>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <Bible t={t} r={r} onSave={async (b) => { try { setR((await studio.saveBible(r.id, b)).room); setMsg({ tone: 'ok', text: t('room.bibleSaved') }) } catch (e) { fail(e) } }} />
      <section aria-labelledby="ps-room-eps">
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
          <h4 id="ps-room-eps" style={{ margin: 0, fontSize: 15, flex: 1 }}>{t('room.episodes')}</h4>
          <button type="button" className="ps-btn" data-testid="room-check" onClick={async () => { try { setIssues((await studio.checkRoom(r.id)).issues) } catch (e) { fail(e) } }}>
            <ListChecks size={16} aria-hidden /> {t('room.check')}
          </button>
          <button type="button" className="ps-btn" data-testid="room-write-all" disabled={busy} onClick={async () => { setMsg(null); try { setR((await studio.writeRoom(r.id)).room) } catch (e) { fail(e) } }}>
            <PenLine size={16} aria-hidden /> {t('room.writeAll')}
          </button>
        </div>
        {issues && (
          <div data-testid="room-issues" style={{ marginBottom: 10 }}>
            {issues.length === 0 ? <Notice tone="ok">{t('room.noIssues')}</Notice> : (
              <Notice tone="warn">
                <strong>{t('room.issuesN', { n: issues.length })}</strong>
                <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                  {issues.map((i, k) => <li key={k}>{issueText(t, i)}</li>)}
                </ul>
              </Notice>
            )}
          </div>
        )}
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
          {r.outlines.map((o) => (
            <OutlineCard key={o.n} t={t} o={o} budget={budget} disabled={busy}
              onSave={async (f) => { try { setR((await studio.saveOutline(r.id, o.n, f)).room) } catch (e) { fail(e) } }}
              onWrite={async () => { setMsg(null); try { setR((await studio.writeRoom(r.id, [o.n])).room) } catch (e) { fail(e) } }} />
          ))}
        </ol>
      </section>
      <section aria-labelledby="ps-room-season" data-testid="room-season" style={{ display: 'grid', gap: 8 }}>
        <h4 id="ps-room-season" style={{ margin: 0, fontSize: 15 }}>{t('room.season')}</h4>
        <div data-testid="room-season-status">{t(`room.status.${r.season.status}` as MessageKey)}{r.season.reason && r.season.status !== 'running' ? <> <ErrorText t={t} code={r.season.reason.code} message={r.season.reason.message} /></> : null}</div>
        {r.season.status === 'running' ? (
          <button type="button" className="ps-btn" style={{ justifySelf: 'start' }} onClick={async () => { try { setR((await studio.stopSeason(r.id)).room) } catch (e) { fail(e) } }}>
            <Square size={14} aria-hidden /> {t('arch.stop')}
          </button>
        ) : written > 0 && !busy ? (
          <TotalConfirm t={t} total={quote?.total ?? null} count={quote?.count ?? written} loading={!quote}
            label={quote ? t('room.totalLabel', { n: quote.count, price: credits(quote.unit), d: r.duration, res: r.resolution }) : undefined}
            askKey="room.ask" makeLabel={t('room.make')}
            onConfirm={async (total) => {
              setMsg(null)
              try {
                setR((await studio.makeSeason(r.id, total)).room)
              } catch (e) {
                const x = fail(e)
                if (x.code === 'PRICE_CHANGED' && typeof x.extra.total === 'number') setQuote((q) => (q ? { ...q, total: x.extra.total as number, unit: Number(x.extra.unit) } : q))
              }
            }} />
        ) : (
          <p style={{ color: C.muted, margin: 0 }}>{t('room.writeFirst')}</p>
        )}
      </section>
      <SeasonPage t={t} studio={studio} r={r} />
    </div>
  )
}

function issueText(t: T, i: RoomIssue): string {
  const key = `room.issue.${i.code}` as MessageKey
  const v = { n: i.n ?? '', tag: i.tag ?? '', words: i.words ?? '', max: i.max ?? '' }
  const s = t(key, v)
  return s === key ? i.text : s
}

function Bible({ t, r, onSave }: { t: T; r: Room; onSave: (b: Partial<Room['bible']>) => Promise<void> }) {
  const [logline, setLogline] = useState(r.bible.logline)
  const [setting, setSetting] = useState(r.bible.setting)
  const [rules, setRules] = useState(r.bible.rules.join('\n'))
  const [chars, setChars] = useState(r.bible.characters)
  useEffect(() => {
    setLogline(r.bible.logline)
    setSetting(r.bible.setting)
    setRules(r.bible.rules.join('\n'))
    setChars(r.bible.characters)
  }, [r.bible])
  return (
    <section aria-labelledby="ps-room-bible" data-testid="room-bible" style={{ display: 'grid', gap: 4, background: C.panel2, border: `1px solid ${C.border}`, borderRadius: 12, padding: 12 }}>
      <h4 id="ps-room-bible" style={{ margin: '0 0 6px', fontSize: 15 }}>{t('room.bible')}</h4>
      <Field label={t('room.logline')}>{(id) => <input id={id} className="ps-input" maxLength={400} value={logline} onChange={(e) => setLogline(e.target.value)} />}</Field>
      <Field label={t('room.setting')}>{(id) => <input id={id} className="ps-input" maxLength={400} value={setting} onChange={(e) => setSetting(e.target.value)} />}</Field>
      <Field label={t('room.rules')} hint={t('room.rulesHint')}>{(id, h) => <textarea id={id} aria-describedby={h} className="ps-input" rows={2} value={rules} onChange={(e) => setRules(e.target.value)} />}</Field>
      <div style={{ fontWeight: 600, margin: '6px 0' }}>{t('room.cast')}</div>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }} data-testid="room-cast">
        {chars.map((c, i) => (
          <li key={c.tag} style={{ border: `1px solid ${C.border}`, borderRadius: 10, padding: 10, display: 'grid', gap: 2 }}>
            <div><strong>{c.name}</strong> <code style={{ color: C.yellow }}>{c.tag}</code></div>
            <Field label={t('room.voiceOf', { tag: c.tag })}>{(id) => <input id={id} className="ps-input" maxLength={120} value={c.voice} onChange={(e) => setChars((x) => x.map((y, k) => (k === i ? { ...y, voice: e.target.value } : y)))} />}</Field>
            <Field label={t('room.personalityOf', { tag: c.tag })}>{(id) => <input id={id} className="ps-input" maxLength={200} value={c.personality} onChange={(e) => setChars((x) => x.map((y, k) => (k === i ? { ...y, personality: e.target.value } : y)))} />}</Field>
          </li>
        ))}
      </ul>
      <button type="button" className="ps-btn" style={{ justifySelf: 'start', marginTop: 8 }} data-testid="room-bible-save"
        onClick={() => void onSave({ logline, setting, rules: rules.split('\n').map((x) => x.trim()).filter(Boolean), characters: chars })}>{t('room.saveBible')}</button>
    </section>
  )
}

function OutlineCard({ t, o, budget, disabled, onSave, onWrite }: { t: T; o: RoomOutline; budget: number | null; disabled: boolean; onSave: (f: Partial<RoomOutline>) => Promise<void>; onWrite: () => Promise<void> }) {
  const [title, setTitle] = useState(o.title)
  const [arc, setArc] = useState(o.arc)
  const [idea, setIdea] = useState(o.idea)
  useEffect(() => {
    setTitle(o.title)
    setArc(o.arc)
    setIdea(o.idea)
  }, [o.title, o.arc, o.idea])
  const editable = !disabled && ['outline', 'written', 'failed'].includes(o.status)
  const spoken = o.lines.reduce((s, l) => s + words(l.line), 0)
  const stateKey = `room.ep.${o.status}` as MessageKey
  return (
    <li data-testid="room-outline" data-status={o.status} style={{ background: C.panel2, border: `1px solid ${C.border}`, borderRadius: 12, padding: 12, display: 'grid', gap: 4 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <strong>{t('room.epN', { n: o.n })}</strong>
        <span style={{ marginLeft: 'auto', fontSize: 13, fontWeight: 700, color: o.status === 'done' ? C.ok : o.status === 'failed' || o.status === 'unknown' ? C.text : C.yellow }} data-testid="room-outline-status">{t(stateKey)}</span>
      </div>
      <Field label={t('room.title')}>{(id) => <input id={id} className="ps-input" maxLength={120} value={title} disabled={!editable} onChange={(e) => setTitle(e.target.value)} onBlur={() => title !== o.title && void onSave({ title })} />}</Field>
      <Field label={t('room.arc')}>{(id) => <input id={id} className="ps-input" maxLength={300} value={arc} disabled={!editable} onChange={(e) => setArc(e.target.value)} onBlur={() => arc !== o.arc && void onSave({ arc })} />}</Field>
      <Field label={t('room.idea')} hint={t('room.ideaHint')}>{(id, h) => <textarea id={id} aria-describedby={h} className="ps-input" rows={2} maxLength={600} value={idea} disabled={!editable} onChange={(e) => setIdea(e.target.value)} onBlur={() => idea !== o.idea && void onSave({ idea })} />}</Field>
      {o.scene && (
        <div data-testid="room-script" style={{ borderLeft: `4px solid ${C.yellow}`, paddingLeft: 10, margin: '4px 0', display: 'grid', gap: 4 }}>
          <div style={{ fontSize: 14 }}>{o.scene}</div>
          {o.lines.map((l, k) => <div key={k} style={{ fontSize: 14 }}><strong>{l.tag}</strong> {l.line}</div>)}
          <div style={{ fontSize: 12, color: budget != null && spoken > budget ? C.yellow : C.muted }} data-testid="room-words">
            {budget != null ? t('room.words', { n: spoken, max: budget }) : ''}
          </div>
        </div>
      )}
      {o.error && <div style={{ fontSize: 13, color: C.muted }}><ErrorText t={t} code={o.error.code} message={o.error.message} /></div>}
      {editable && (
        <button type="button" className="ps-btn" style={{ justifySelf: 'start' }} onClick={() => void onWrite()} aria-label={t('room.writeOf', { n: o.n })}>
          <PenLine size={16} aria-hidden /> {o.scene ? t('room.rewrite') : t('room.write')}
        </button>
      )}
    </li>
  )
}

function SeasonPage({ t, studio, r }: { t: T; studio: Ctx['studio']; r: Room }) {
  const [title, setTitle] = useState(r.title)
  const [parts, setParts] = useState({ bible: true, outlines: true, scripts: false })
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ artifact: { name: string } | null } | null>(null)
  const [msg, setMsg] = useState<ReactNode>(null)
  const chosen = (Object.keys(parts) as (keyof typeof parts)[]).filter((k) => parts[k])
  return (
    <section aria-labelledby="ps-room-page" data-testid="room-page" style={{ display: 'grid', gap: 4 }}>
      <h4 id="ps-room-page" style={{ margin: '0 0 4px', fontSize: 15 }}>{t('room.page')}</h4>
      <span style={{ color: C.muted, fontSize: 13, marginBottom: 6 }}>{t('room.pageHint')}</span>
      <Field label={t('arch.shareTitle')}>{(id) => <input id={id} className="ps-input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
      <Toggle label={t('room.part.bible')} checked={parts.bible} onChange={(v) => setParts((p) => ({ ...p, bible: v }))} />
      <Toggle label={t('room.part.outlines')} checked={parts.outlines} onChange={(v) => setParts((p) => ({ ...p, outlines: v }))} />
      <Toggle label={t('room.part.scripts')} checked={parts.scripts} onChange={(v) => setParts((p) => ({ ...p, scripts: v }))} />
      {msg && <Notice tone="warn">{msg}</Notice>}
      {done && <Notice tone={done.artifact ? 'ok' : 'info'}>{done.artifact ? t('arch.savedArtifact', { name: done.artifact.name }) : t('room.pageFile')}</Notice>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="ps-btn" data-testid="room-page-save" disabled={busy || chosen.length === 0} onClick={async () => {
          setBusy(true)
          setMsg(null)
          try {
            setDone((await studio.seasonPage(r.id, { title, parts: chosen })).page)
          } catch (e) {
            const x = toStudioError(e)
            setMsg(errorNode(t, x.code, x.message))
          } finally {
            setBusy(false)
          }
        }}>{busy ? <Spinner label={t('arch.sharing')} /> : t('room.pageSave')}</button>
        {done && (
          <button type="button" className="ps-btn" data-testid="room-page-download" onClick={async () => {
            try {
              const url = await studio.seasonPageUrl(r.id)
              const a = document.createElement('a')
              a.href = url
              a.download = `${(title || r.title).replace(/[^\w\- ]+/g, '').trim() || 'season'}.html`
              document.body.appendChild(a)
              a.click()
              a.remove()
              setTimeout(() => URL.revokeObjectURL(url), 5000)
            } catch (e) {
              const x = toStudioError(e)
              setMsg(errorNode(t, x.code, x.message))
            }
          }}><Download size={16} aria-hidden /> {t('arch.download')}</button>
        )}
      </div>
    </section>
  )
}
