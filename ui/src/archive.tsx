/**
 * Family Archive (spec family-archive): drop a folder of old photos, see the count and ONE
 * total (count × Petiht's price), confirm once; follow the batch; albums by folder or year;
 * a before/after slider in the large viewer; retry failed photos for their own total;
 * a family memory video with its own price; a share page with only the chosen photos.
 */
import { Download, FolderOpen, Square } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { toStudioError, type Archive, type ArchiveItem, type ArchiveQuote, type StudioApi } from './api'
import { TotalConfirm } from './content'
import { useMedia } from './gallery'
import { type MessageKey, type T } from './i18n'
import { ErrorText, errorNode } from './portal'
import { Lightbox } from './lightbox'
import type { Ctx } from './panels'
import { C } from './theme'
import { ChoiceCards, credits, Field, Notice, PriceCard, Spinner } from './ui'

const MAX_PHOTO = 10 * 1024 * 1024
const MAX_PHOTOS = 100
const OK_TYPES = /^image\/(jpeg|png|webp)$/
const OK_NAMES = /\.(jpe?g|png|webp)$/i

interface Found {
  name: string
  files: { file: File; relPath: string }[]
  skipped: number
}

async function aspectOf(file: File): Promise<'3:4' | '4:3'> {
  try {
    const bmp = await createImageBitmap(file)
    const a = bmp.width > bmp.height ? '4:3' : '3:4'
    bmp.close()
    return a
  } catch {
    return '3:4'
  }
}

/** Every file under a dropped folder (the browser's FileSystemEntry API, read only). */
async function walk(entry: FileSystemEntry, path: string, out: { file: File; relPath: string }[]): Promise<void> {
  if (entry.isFile) {
    const file = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej))
    out.push({ file, relPath: `${path}${entry.name}` })
    return
  }
  const reader = (entry as FileSystemDirectoryEntry).createReader()
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej))
    if (batch.length === 0) break
    for (const e of batch) await walk(e, `${path}${entry.name}/`, out)
  }
}

function sortOut(all: { file: File; relPath: string }[]): Found {
  const ok = all.filter(({ file }) => (OK_TYPES.test(file.type) || OK_NAMES.test(file.name)) && file.size > 0 && file.size <= MAX_PHOTO)
  ok.sort((a, b) => a.relPath.localeCompare(b.relPath))
  const first = all[0]?.relPath ?? ''
  const name = (first.includes('/') ? first.split('/')[0]! : 'Family photos').slice(0, 80)
  return { name, files: ok.slice(0, MAX_PHOTOS), skipped: all.length - Math.min(ok.length, MAX_PHOTOS) }
}

function useBefore(studio: StudioApi, aid: string, n: number, enabled: boolean) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!enabled) return
    const ctrl = new AbortController()
    let made: string | null = null
    studio
      .beforeUrl(aid, n, ctrl.signal)
      .then((u) => {
        if (ctrl.signal.aborted) return URL.revokeObjectURL(u)
        made = u
        setUrl(u)
      })
      .catch(() => undefined)
    return () => {
      ctrl.abort()
      if (made) URL.revokeObjectURL(made)
      setUrl(null)
    }
  }, [studio, aid, n, enabled])
  return url
}

export function ArchivePanel({ ctx }: { ctx: Ctx }) {
  const { t, studio } = ctx
  const [saved, setSaved] = useState<{ id: string; name: string; counts: Archive['counts'] }[]>([])
  const [current, setCurrent] = useState<Archive | null>(null)
  const [found, setFound] = useState<Found | null>(null)
  const [groupBy, setGroupBy] = useState<'folder' | 'date'>('folder')
  const [adding, setAdding] = useState<{ done: number; total: number } | null>(null)
  const [msg, setMsg] = useState<ReactNode>(null)
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const loadSaved = useCallback(() => {
    studio.archives().then((d) => setSaved(d.archives)).catch(() => undefined)
  }, [studio])
  useEffect(() => {
    if (ctx.signedIn) loadSaved()
  }, [ctx.signedIn, loadSaved])
  useEffect(() => {
    // The folder picker attribute is not in React's types.
    input.current?.setAttribute('webkitdirectory', '')
  }, [])
  if (!ctx.signedIn) return <Notice tone="warn">{t('err.NOT_SIGNED_IN')}</Notice>

  const onDrop = async (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    const all: { file: File; relPath: string }[] = []
    for (const item of [...e.dataTransfer.items]) {
      const entry = item.webkitGetAsEntry?.()
      if (entry) await walk(entry, '', all)
    }
    setFound(sortOut(all))
  }
  const add = async () => {
    if (!found) return
    setMsg(null)
    setAdding({ done: 0, total: found.files.length })
    const items: { photoId: string; relPath: string; lastModified: number; aspect: string }[] = []
    let skipped = found.skipped
    for (const [i, { file, relPath }] of found.files.entries()) {
      try {
        const p = await studio.addPhoto(file)
        items.push({ photoId: p.photoId, relPath, lastModified: file.lastModified, aspect: await aspectOf(file) })
      } catch {
        skipped++
      }
      setAdding({ done: i + 1, total: found.files.length })
    }
    try {
      if (items.length === 0) throw new Error(t('arch.noneAdded'))
      const { archive } = await studio.createArchive({ name: found.name, groupBy, items })
      setCurrent(archive)
      setFound(null)
      if (skipped > found.skipped) setMsg(t('arch.someSkipped', { n: skipped }))
      loadSaved()
    } catch (e) {
      const err = toStudioError(e)
      setMsg(errorNode(t, err.code, err.message))
    } finally {
      setAdding(null)
    }
  }
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <p style={{ color: C.muted, margin: 0 }}>{t('arch.intro')}</p>
      <div
        className="ps-drop"
        role="button"
        tabIndex={0}
        aria-label={t('arch.choose')}
        data-testid="arch-drop"
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), input.current?.click())}
        onDragOver={(e) => (e.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => void onDrop(e)}
        style={{ borderColor: over ? C.yellow : undefined, display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'center', padding: 18 }}
      >
        <FolderOpen size={22} color={C.yellow} aria-hidden /> {t('arch.drop')}
      </div>
      <input ref={input} type="file" multiple hidden data-testid="arch-input" onChange={(e) => {
        const files = [...(e.target.files ?? [])].map((file) => ({ file, relPath: file.webkitRelativePath || file.name }))
        e.target.value = ''
        if (files.length) setFound(sortOut(files))
      }} />
      {found && (
        <div data-testid="arch-found" style={{ background: C.panel2, border: `1px solid ${C.border}`, borderRadius: 12, padding: 12, display: 'grid', gap: 8 }}>
          <strong>{t('arch.found', { n: found.files.length, name: found.name })}</strong>
          {found.skipped > 0 && <span style={{ color: C.muted, fontSize: 13 }}>{t('arch.skipped', { n: found.skipped })}</span>}
          <ChoiceCards label={t('arch.groupBy')} value={groupBy} onChange={setGroupBy}
            options={[{ value: 'folder', label: t('arch.byFolder') }, { value: 'date', label: t('arch.byYear') }]} />
          {adding ? (
            <div aria-live="polite"><Spinner label={t('arch.adding', { done: adding.done, total: adding.total })} /> {t('arch.adding', { done: adding.done, total: adding.total })}</div>
          ) : (
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="ps-btn" data-testid="arch-add" disabled={found.files.length === 0} onClick={() => void add()}>{t('arch.add')}</button>
              <button type="button" className="ps-btn" onClick={() => setFound(null)}>{t('cancel')}</button>
            </div>
          )}
        </div>
      )}
      {msg && <Notice tone="warn">{msg}</Notice>}
      {saved.length > 0 && (
        <Field label={t('arch.saved')}>
          {(id) => (
            <select id={id} className="ps-input" value={current?.id ?? ''} onChange={async (e) => {
              if (!e.target.value) return setCurrent(null)
              try {
                setCurrent((await studio.archive(e.target.value)).archive)
              } catch (err) {
                const x = toStudioError(err)
                setMsg(errorNode(t, x.code, x.message))
              }
            }}>
              <option value="">{t('arch.pick')}</option>
              {saved.map((s) => <option key={s.id} value={s.id}>{`${s.name} · ${s.counts.total}`}</option>)}
            </select>
          )}
        </Field>
      )}
      {current && <ArchiveView key={current.id} ctx={ctx} initial={current} onDeleted={() => { setCurrent(null); loadSaved() }} />}
    </div>
  )
}

function ArchiveView({ ctx, initial, onDeleted }: { ctx: Ctx; initial: Archive; onDeleted: () => void }) {
  const { t, studio } = ctx
  const [a, setA] = useState(initial)
  const [quote, setQuote] = useState<ArchiveQuote | null>(null)
  const [retry, setRetry] = useState<ArchiveQuote | null>(null)
  const [loading, setLoading] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'warn' | 'info'; text: ReactNode } | null>(null)
  const [chosen, setChosen] = useState<number[]>([])
  const [open, setOpen] = useState<number | null>(null)
  const fail = (e: unknown) => {
    const err = toStudioError(e)
    setMsg({ tone: 'warn', text: errorNode(t, err.code, err.message) })
    return err
  }
  const running = a.status === 'running' || a.status === 'stopping'
  useEffect(() => {
    if (!running) return
    const h = setInterval(() => studio.archive(a.id).then((d) => setA(d.archive)).catch(() => undefined), 2000)
    return () => clearInterval(h)
  }, [running, a.id, studio])
  const waiting = a.counts.waiting
  useEffect(() => {
    if (running || waiting === 0) return setQuote(null)
    setLoading(true)
    studio.quoteArchive(a.id).then(setQuote).catch(fail).finally(() => setLoading(false))
  }, [a.id, a.status, waiting, running, studio]) // eslint-disable-line react-hooks/exhaustive-deps
  const done = useMemo(() => a.items.filter((i) => i.state === 'done'), [a.items])
  const finished = a.counts.done + a.counts.failed + a.counts.unknown
  const statusKey = `arch.status.${a.status}` as MessageKey
  const openItem = open == null ? null : a.items.find((i) => i.n === open) ?? null
  const doneIdx = openItem ? done.findIndex((i) => i.n === openItem.n) : -1
  return (
    <div style={{ display: 'grid', gap: 12 }} data-testid="archive">
      <h3 style={{ margin: 0, fontSize: 16 }}>{a.name}</h3>
      <div data-testid="arch-status" aria-live="polite">{t(statusKey)}{a.reason && a.status !== 'running' ? <> <ErrorText t={t} code={a.reason.code} message={a.reason.message} /></> : null}</div>
      <div role="progressbar" aria-label={t('arch.progress')} aria-valuemin={0} aria-valuemax={a.counts.total} aria-valuenow={finished}
        style={{ height: 10, borderRadius: 999, background: C.border, overflow: 'hidden' }}>
        <div style={{ width: `${(100 * finished) / Math.max(1, a.counts.total)}%`, height: '100%', background: C.yellow }} />
      </div>
      <div data-testid="arch-counts" style={{ color: C.muted, fontSize: 13 }}>
        {t('arch.counts', { done: a.counts.done, failed: a.counts.failed, left: a.counts.waiting + a.counts.working, total: a.counts.total })}
      </div>
      {a.counts.unknown > 0 && <Notice tone="info">{t('arch.unknown', { n: a.counts.unknown })}</Notice>}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {running ? (
        <button type="button" className="ps-btn" style={{ justifySelf: 'start' }} data-testid="arch-stop" disabled={a.status === 'stopping'}
          onClick={async () => { try { setA((await studio.stopArchive(a.id)).archive) } catch (e) { fail(e) } }}>
          <Square size={14} aria-hidden /> {t('arch.stop')}
        </button>
      ) : waiting > 0 ? (
        <TotalConfirm
          t={t}
          total={quote?.total ?? null}
          count={quote?.count ?? waiting}
          loading={loading}
          label={quote ? t('arch.totalLabel', { n: quote.count, price: credits(quote.unit) }) : undefined}
          askKey="arch.ask"
          makeLabel={a.counts.done > 0 || a.counts.failed > 0 ? t('arch.continue') : t('arch.restoreAll')}
          onConfirm={async (total) => {
            setMsg(null)
            try {
              setA((await studio.startArchive(a.id, total)).archive)
            } catch (e) {
              const err = fail(e)
              if (err.code === 'PRICE_CHANGED' && typeof err.extra.total === 'number') setQuote((q) => (q ? { ...q, total: err.extra.total as number, unit: Number(err.extra.unit) } : q))
            }
          }}
        />
      ) : a.counts.failed > 0 ? (
        retry ? (
          <TotalConfirm t={t} total={retry.total} count={retry.count} loading={false} label={t('arch.totalLabel', { n: retry.count, price: credits(retry.unit) })}
            askKey="arch.ask" makeLabel={t('arch.retryN', { n: retry.count })}
            onConfirm={async (total) => {
              try {
                setA((await studio.retryArchive(a.id, total)).archive)
                setRetry(null)
              } catch (e) {
                fail(e)
              }
            }} />
        ) : (
          <button type="button" className="ps-btn" style={{ justifySelf: 'start' }} data-testid="arch-retry"
            onClick={async () => { try { setRetry(await studio.retryQuoteArchive(a.id)) } catch (e) { fail(e) } }}>
            {t('arch.retryN', { n: a.counts.failed })}
          </button>
        )
      ) : null}
      <ChoiceCards label={t('arch.groupBy')} value={a.groupBy} onChange={async (v) => { try { setA((await studio.groupArchive(a.id, v)).archive) } catch (e) { fail(e) } }}
        options={[{ value: 'folder', label: t('arch.byFolder') }, { value: 'date', label: t('arch.byYear') }]} />
      {a.albums.map((al) => (
        <section key={al.name || '-'} aria-label={al.name || t('arch.noDate')} data-testid="arch-album">
          <h4 style={{ margin: '4px 0 8px', fontSize: 15 }}>{al.name || t('arch.noDate')} <span style={{ color: C.muted, fontWeight: 400 }}>· {al.items.length}</span></h4>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
            {al.items.map((n) => {
              const it = a.items.find((i) => i.n === n)!
              return (
                <ArchiveTile key={n} t={t} studio={studio} aid={a.id} it={it} chosen={chosen.includes(n)}
                  onToggle={() => setChosen((c) => (c.includes(n) ? c.filter((x) => x !== n) : [...c, n]))} onOpen={() => setOpen(n)} />
              )
            })}
          </ul>
        </section>
      ))}
      {chosen.length > 0 && (
        <div data-testid="arch-chosen" style={{ display: 'grid', gap: 12, background: C.panel2, border: `1px solid ${C.border}`, borderRadius: 12, padding: 12 }}>
          <strong>{t('arch.chosen', { n: chosen.length })}</strong>
          <MemoryBox ctx={ctx} aid={a.id} chosen={chosen} />
          <ShareBox t={t} studio={studio} a={a} chosen={chosen} />
        </div>
      )}
      {!running && (
        <button type="button" className="ps-btn" style={{ justifySelf: 'start' }}
          onClick={async () => { try { await studio.deleteArchive(a.id); onDeleted() } catch (e) { fail(e) } }}>{t('arch.delete')}</button>
      )}
      {openItem && openItem.state === 'done' && (
        <Viewer t={t} studio={studio} aid={a.id} it={openItem} position={`${doneIdx + 1} / ${done.length}`}
          onPrev={doneIdx > 0 ? () => setOpen(done[doneIdx - 1]!.n) : undefined}
          onNext={doneIdx < done.length - 1 ? () => setOpen(done[doneIdx + 1]!.n) : undefined}
          onClose={() => setOpen(null)} />
      )}
    </div>
  )
}

function ArchiveTile({ t, studio, aid, it, chosen, onToggle, onOpen }: { t: T; studio: StudioApi; aid: string; it: ArchiveItem; chosen: boolean; onToggle: () => void; onOpen: () => void }) {
  const isDone = it.state === 'done' && !!it.creationId
  const after = useMedia(studio, it.creationId ?? '', 'thumb', isDone)
  const before = useBefore(studio, aid, it.n, !isDone)
  const src = isDone ? after.url : before
  const stateKey = `arch.item.${it.state}` as MessageKey
  return (
    <li data-testid="arch-tile" data-state={it.state} style={{ background: C.panel2, border: `1px solid ${chosen ? C.yellow : C.border}`, borderRadius: 10, overflow: 'hidden', display: 'grid' }}>
      <button type="button" className="ps-tile-media" disabled={!isDone} onClick={onOpen} aria-label={isDone ? t('arch.openOf', { name: it.name }) : it.name}
        style={{ padding: 0, border: 0, background: C.page, aspectRatio: '1 / 1', cursor: isDone ? 'zoom-in' : 'default', display: 'block', width: '100%' }}>
        {src && <img src={src} alt="" data-testid="arch-img" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', opacity: isDone ? 1 : 0.55 }} />}
      </button>
      <div style={{ padding: '6px 8px', display: 'flex', gap: 6, alignItems: 'center', minWidth: 0 }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: it.state === 'done' ? C.ok : it.state === 'failed' || it.state === 'unknown' ? C.text : C.yellow }}>{t(stateKey)}</span>
        {isDone && (
          <button type="button" role="checkbox" aria-checked={chosen} className="ps-act" style={{ marginLeft: 'auto' }} onClick={onToggle}
            aria-label={t('arch.chooseOf', { name: it.name })} data-testid="arch-pick">
            {chosen ? t('arch.picked') : t('arch.pickOne')}
          </button>
        )}
      </div>
      {it.error && it.state !== 'done' && <div style={{ padding: '0 8px 8px', fontSize: 12, color: C.muted }}><ErrorText t={t} code={it.error.code} message={it.error.message} /></div>}
    </li>
  )
}

/** Before/after: the restored photo, the original over it cut at the slider (FA3.2). */
export function BeforeAfter({ t, before, after, name }: { t: T; before: string | null; after: string | null; name: string }) {
  const [pos, setPos] = useState(50)
  if (!after) return <Spinner label={t('loading')} />
  const img = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' } as const
  return (
    <div style={{ display: 'grid', gap: 10, width: 'min(900px, 100%)' }} data-testid="before-after">
      <div style={{ position: 'relative', width: '100%', height: 'min(70vh, 640px)' }}>
        <img src={after} alt={t('arch.afterOf', { name })} style={img} data-testid="ba-after" />
        {before && <img src={before} alt={t('arch.beforeOf', { name })} style={{ ...img, clipPath: `inset(0 ${100 - pos}% 0 0)` }} data-testid="ba-before" />}
        <div aria-hidden style={{ position: 'absolute', top: 0, bottom: 0, left: `${pos}%`, width: 3, marginLeft: -1.5, background: C.yellow }} />
        <span aria-hidden style={{ position: 'absolute', top: 8, left: 8, background: 'rgba(15,18,22,.85)', color: C.text, borderRadius: 6, padding: '2px 8px', fontSize: 13 }}>{t('arch.before')}</span>
        <span aria-hidden style={{ position: 'absolute', top: 8, right: 8, background: 'rgba(15,18,22,.85)', color: C.text, borderRadius: 6, padding: '2px 8px', fontSize: 13 }}>{t('arch.after')}</span>
      </div>
      <input type="range" min={0} max={100} step={1} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label={t('arch.slider')}
        aria-valuetext={t('arch.sliderValue', { n: pos })} data-testid="ba-slider" style={{ width: '100%', accentColor: C.yellow }} />
    </div>
  )
}

function Viewer({ t, studio, aid, it, position, onPrev, onNext, onClose }: { t: T; studio: StudioApi; aid: string; it: ArchiveItem; position: string; onPrev?: () => void; onNext?: () => void; onClose: () => void }) {
  const after = useMedia(studio, it.creationId!, 'full', true)
  const before = useBefore(studio, aid, it.n, true)
  return (
    <Lightbox t={t} title={it.name} src={after.url} loading={after.state === 'loading'} position={position} onPrev={onPrev} onNext={onNext} onClose={onClose}
      stage={<BeforeAfter t={t} before={before} after={after.url} name={it.name} />} />
  )
}

function MemoryBox({ ctx, aid, chosen }: { ctx: Ctx; aid: string; chosen: number[] }) {
  const { t, studio } = ctx
  const [price, setPrice] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'warn'; text: ReactNode } | null>(null)
  const key = chosen.join(',')
  const tooMany = chosen.length > 5
  useEffect(() => {
    setAsking(false)
    if (tooMany) return setPrice(null)
    setLoading(true)
    studio.memoryQuote(aid, chosen).then((q) => setPrice(q.credits)).catch(() => setPrice(null)).finally(() => setLoading(false))
  }, [key, aid, studio]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div data-testid="arch-memory" style={{ display: 'grid', gap: 8 }}>
      <strong>{t('arch.memory')}</strong>
      <span style={{ color: C.muted, fontSize: 13 }}>{tooMany ? t('arch.memoryMax') : t('arch.memoryHint')}</span>
      {!tooMany && <PriceCard t={t} quote={price != null ? { tool: 'video', credits: price, usd: null, source: '', count: 1 } : null} loading={loading} />}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {!asking ? (
        <button type="button" className="ps-btn ps-make" style={{ justifySelf: 'start' }} data-testid="arch-memory-make" disabled={tooMany || price == null || loading}
          onClick={() => { setMsg(null); setAsking(true) }}>{t('arch.memoryMake')}</button>
      ) : (
        <div role="group" aria-label={t('confirm.title')} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontWeight: 600 }} data-testid="arch-memory-ask">{t('confirm.ask', { price: credits(price ?? 0) })}</span>
          <button type="button" className="ps-btn ps-make" autoFocus disabled={busy} onClick={async () => {
            setBusy(true)
            try {
              const { job } = await studio.makeMemory(aid, chosen, price!)
              ctx.onJob(job)
              setAsking(false)
              setMsg({ tone: 'ok', text: t('arch.memoryStarted') })
            } catch (e) {
              const err = toStudioError(e)
              if (err.code === 'PRICE_CHANGED' && typeof err.extra.price === 'number') setPrice(err.extra.price)
              setAsking(false)
              setMsg({ tone: 'warn', text: errorNode(t, err.code, err.message) })
            } finally {
              setBusy(false)
            }
          }}>{busy ? <Spinner label={t('confirm.starting')} /> : t('confirm.yes')}</button>
          <button type="button" className="ps-btn" disabled={busy} onClick={() => setAsking(false)}>{t('cancel')}</button>
        </div>
      )}
    </div>
  )
}

function ShareBox({ t, studio, a, chosen }: { t: T; studio: StudioApi; a: Archive; chosen: number[] }) {
  const [title, setTitle] = useState(a.name)
  const [intro, setIntro] = useState('')
  const [caps, setCaps] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<NonNullable<Archive['share']> | null>(null)
  const [msg, setMsg] = useState<ReactNode>(null)
  const items = chosen.map((n) => a.items.find((i) => i.n === n)!).filter(Boolean)
  return (
    <div data-testid="arch-share" style={{ display: 'grid', gap: 4 }}>
      <strong style={{ marginBottom: 4 }}>{t('arch.share')}</strong>
      <span style={{ color: C.muted, fontSize: 13, marginBottom: 8 }}>{t('arch.shareHint')}</span>
      <Field label={t('arch.shareTitle')}>
        {(id) => <input id={id} className="ps-input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />}
      </Field>
      <Field label={t('arch.shareIntro')}>
        {(id) => <textarea id={id} className="ps-input" rows={2} maxLength={600} value={intro} onChange={(e) => setIntro(e.target.value)} />}
      </Field>
      {items.map((it) => (
        <Field key={it.n} label={t('arch.captionOf', { name: it.name })}>
          {(id) => <input id={id} className="ps-input" maxLength={300} value={caps[it.n] ?? ''} data-testid="arch-caption" onChange={(e) => setCaps((c) => ({ ...c, [it.n]: e.target.value }))} />}
        </Field>
      ))}
      {msg && <Notice tone="warn">{msg}</Notice>}
      {result && (
        <Notice tone={result.artifact ? 'ok' : 'info'}>
          {result.artifact ? t('arch.savedArtifact', { name: result.artifact.name }) : t('arch.savedFile')}
        </Notice>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="ps-btn" data-testid="arch-share-save" disabled={busy || items.length === 0} onClick={async () => {
          setBusy(true)
          setMsg(null)
          try {
            setResult((await studio.shareArchive(a.id, { title, intro, items: items.map((it) => ({ n: it.n, caption: caps[it.n] ?? '' })) })).share)
          } catch (e) {
            const err = toStudioError(e)
            setMsg(err.code === 'TOO_LARGE' ? t('arch.tooLarge') : errorNode(t, err.code, err.message))
          } finally {
            setBusy(false)
          }
        }}>{busy ? <Spinner label={t('arch.sharing')} /> : t('arch.shareSave')}</button>
        {result && (
          <button type="button" className="ps-btn" data-testid="arch-share-download" onClick={async () => {
            try {
              const url = await studio.shareFileUrl(a.id)
              const link = document.createElement('a')
              link.href = url
              link.download = `${(title || a.name).replace(/[^\w\- ]+/g, '').trim() || 'album'}.html`
              document.body.appendChild(link)
              link.click()
              link.remove()
              setTimeout(() => URL.revokeObjectURL(url), 5000)
            } catch (e) {
              const err = toStudioError(e)
              setMsg(errorNode(t, err.code, err.message))
            }
          }}><Download size={16} aria-hidden /> {t('arch.download')}</button>
        )}
      </div>
    </div>
  )
}
