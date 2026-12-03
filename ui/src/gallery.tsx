/**
 * The gallery: tiles with previews, and the large preview dialog (R14, R15).
 *
 * Every picture comes from the backend through the SDK's signed `raw()` loader as a
 * blob URL: `thumb` for cards (a small JPEG, or a video's poster), `full` for the
 * preview. The page never loads a Petiht URL. A 202 (the backend is still fetching
 * the file from Petiht) is asked again; an error shows Retry instead of "Loading…".
 */
import { Copy, Download, FolderOpen, Image as ImageIcon, Play, RotateCw, Sparkles, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { toStudioError, type Creation, type StudioApi } from './api'
import { errorText, type MessageKey, type T } from './i18n'
import { C } from './theme'
import { Notice, SECTION, Spinner } from './ui'

const FILTERS = ['all', 'photos', 'videos', 'episodes'] as const
const PREPARING_TRIES = 20
const PREPARING_WAIT_MS = 1500

type MediaState = 'idle' | 'loading' | 'ready' | 'none' | 'error'

/** A blob URL for one item's thumb or full file; aborted and revoked when no longer needed. */
export function useMedia(studio: StudioApi, id: string, which: 'thumb' | 'full', enabled: boolean, retryMs = PREPARING_WAIT_MS) {
  const [url, setUrl] = useState<string | null>(null)
  const [state, setState] = useState<MediaState>('idle')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const ctrl = new AbortController()
    let made: string | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    setState('loading')
    const load = async (tries: number): Promise<void> => {
      try {
        const u = await (which === 'thumb' ? studio.thumbUrl(id, ctrl.signal) : studio.fullUrl(id, ctrl.signal))
        if (ctrl.signal.aborted) return URL.revokeObjectURL(u)
        made = u
        setUrl(u)
        setState('ready')
      } catch (e) {
        if (ctrl.signal.aborted) return
        const err = toStudioError(e)
        if (err.code === 'MEDIA_PREPARING' && tries < PREPARING_TRIES) {
          timer = setTimeout(() => void load(tries + 1), retryMs)
          return
        }
        setState(err.code === 'NO_POSTER' ? 'none' : 'error')
      }
    }
    void load(1)
    return () => {
      ctrl.abort()
      if (timer) clearTimeout(timer)
      if (made) URL.revokeObjectURL(made)
      setUrl(null)
    }
  }, [studio, id, which, enabled, attempt, retryMs])
  return { url, state, retry: () => setAttempt((a) => a + 1) }
}

function saveBlob(url: string, item: Creation, isVideo: boolean) {
  const a = document.createElement('a')
  a.href = url
  a.download = `${item.title || item.id}.${item.mediaType ?? (isVideo ? 'mp4' : 'jpg')}`.replace(/[\\/:*?"<>|]/g, '_')
  a.click()
}

export function Gallery({ t, studio, refreshKey, signedIn, retryMs }: { t: T; studio: StudioApi; refreshKey: number; signedIn: boolean; retryMs?: number }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all')
  const [items, setItems] = useState<Creation[] | null>(null)
  const [remoteError, setRemoteError] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [open, setOpen] = useState<{ item: Creation; from: HTMLElement | null } | null>(null)
  // Words change with the language; reloading the gallery must not (R14.10).
  const tRef = useRef(t)
  tRef.current = t
  const load = useCallback(async () => {
    try {
      const d = await studio.creations(filter)
      setItems(d.items)
      setRemoteError(d.remoteError)
    } catch (e) {
      const err = toStudioError(e)
      setMsg(errorText(tRef.current, err.code, err.message))
      setItems([])
    }
  }, [studio, filter])
  useEffect(() => void load(), [load, refreshKey, signedIn])
  const act = async (f: () => Promise<unknown>, ok?: string) => {
    setMsg(null)
    try {
      await f()
      if (ok) setMsg(ok)
      await load()
    } catch (e) {
      const err = toStudioError(e)
      setMsg(errorText(tRef.current, err.code, err.message))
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
            <Tile key={it.id} t={t} studio={studio} item={it} act={act} onOpen={(from) => setOpen({ item: it, from })} retryMs={retryMs} />
          ))}
        </ul>
      )}
      {open && (
        <Preview
          t={t}
          studio={studio}
          item={open.item}
          retryMs={retryMs}
          onFolder={() => void act(() => studio.openFolder(open.item.hasLocal ? open.item.id : undefined))}
          onClose={() => {
            const from = open.from
            setOpen(null)
            setTimeout(() => from?.focus(), 0)
          }}
        />
      )}
    </section>
  )
}

const kindKey = (item: Creation): MessageKey => (item.kind === 'photo' ? 'kind.photo' : item.kind === 'video' ? 'kind.video' : 'kind.episode')

function Tile({ t, studio, item, act, onOpen, retryMs }: { t: T; studio: StudioApi; item: Creation; act: (f: () => Promise<unknown>, ok?: string) => Promise<void>; onOpen: (from: HTMLElement) => void; retryMs?: number }) {
  const [visible, setVisible] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const ref = useRef<HTMLLIElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return setVisible(true)
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setVisible(true), { rootMargin: '300px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  const thumb = useMedia(studio, item.id, 'thumb', visible, retryMs)
  const isVideo = item.kind !== 'photo'
  const name = item.title || t(kindKey(item))
  const media: CSSProperties = { width: '100%', height: '100%', objectFit: 'cover', display: 'block' }
  let picture: ReactNode
  if (thumb.state === 'ready' && thumb.url) picture = <img src={thumb.url} alt="" style={media} data-testid="tile-img" />
  else if (thumb.state === 'none' || thumb.state === 'error')
    picture = (
      // Videos: the play mark sits in the middle, so the words go under it.
      <div style={{ ...media, display: 'grid', placeItems: isVideo ? 'end center' : 'center', color: C.muted, textAlign: 'center', padding: isVideo ? '0 10px 22%' : 10 }}>
        <div>
          {!isVideo && <ImageIcon size={28} color={C.yellow} aria-hidden />}
          <div style={{ fontSize: 13 }}>{thumb.state === 'none' ? t('gallery.noPoster') : t('gallery.previewError')}</div>
        </div>
      </div>
    )
  else picture = <div style={{ ...media, display: 'grid', placeItems: 'center', color: C.muted }}><Spinner label={t('loading')} /></div>
  return (
    <li ref={ref} className="ps-tile" data-testid="tile" data-kind={item.kind} data-origin={item.origin}>
      <div style={{ position: 'relative' }}>
      <button
        type="button"
        className="ps-tile-media"
        aria-label={isVideo ? t('gallery.playOf', { title: name }) : t('gallery.openOf', { title: name })}
        onClick={(e) => onOpen(e.currentTarget)}
        style={{ position: 'relative', display: 'block', width: '100%', aspectRatio: '1 / 1', padding: 0, border: 'none', background: C.page, cursor: 'zoom-in', overflow: 'hidden' }}
      >
        {picture}
        {isVideo && (
          <span data-testid="play-mark" aria-hidden style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', width: 48, height: 48, borderRadius: 999, background: 'rgba(15,18,22,.78)', border: `2px solid ${C.yellow}`, display: 'grid', placeItems: 'center' }}>
            <Play size={22} color={C.yellow} fill={C.yellow} aria-hidden style={{ marginLeft: 3 }} />
          </span>
        )}
      </button>
      {/* Actions overlay the bottom of the picture, shown on hover and keyboard focus, so cards stay compact. */}
      <div className="ps-actions" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, display: 'flex', gap: 6, justifyContent: 'flex-end', padding: '22px 8px 8px', background: 'linear-gradient(to top, rgba(15,18,22,.92), rgba(15,18,22,0))' }}>
        {item.hasLocal ? (
          <button type="button" className="ps-act" title={t('act.download')} onClick={() => void act(async () => {
            const u = await studio.fullUrl(item.id)
            saveBlob(u, item, isVideo)
            setTimeout(() => URL.revokeObjectURL(u), 10_000)
          })} aria-label={t('act.downloadOf', { title: name })}>
            <Download size={16} aria-hidden />
          </button>
        ) : (
          <button type="button" className="ps-act" title={t('act.keep')} onClick={() => void act(() => studio.keepCopy(item.id), t('act.kept'))} disabled={!item.remoteUrl} aria-label={t('act.keepOf', { title: name })}>
            <Download size={16} aria-hidden />
          </button>
        )}
        <button type="button" className="ps-act" title={t('act.folder')} onClick={() => void act(() => studio.openFolder(item.hasLocal ? item.id : undefined))} aria-label={t('act.folder')}>
          <FolderOpen size={16} aria-hidden />
        </button>
        <button type="button" className="ps-act" title={t('act.copy')} disabled={!item.remoteUrl} onClick={() => void act(() => navigator.clipboard.writeText(item.remoteUrl ?? ''), t('act.copied'))} aria-label={t('act.copyOf', { title: name })}>
          <Copy size={16} aria-hidden />
        </button>
        {item.hasLocal && (
          <button type="button" className="ps-act" title={t('act.delete')} onClick={() => setConfirmDelete(true)} aria-label={t('act.deleteOf', { title: name })}>
            <Trash2 size={16} aria-hidden />
          </button>
        )}
      </div>
      </div>
      {thumb.state === 'error' && (
        <div style={{ padding: '6px 10px 0' }}>
          <button type="button" className="ps-act" onClick={thumb.retry} aria-label={t('gallery.retryOf', { title: name })}>
            <RotateCw size={14} aria-hidden /> {t('gallery.retry')}
          </button>
        </div>
      )}
      <div style={{ padding: '8px 10px 10px' }}>
        <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.title}>{name}</div>
        <div style={{ color: C.muted, fontSize: 12 }}>
          {t(kindKey(item))} · {item.createdAt.slice(0, 10)} · {item.origin === 'petiht' ? t('gallery.petiht') : item.source === 'mcp' ? t('gallery.byAgent') : t('gallery.local')}
        </div>
        {confirmDelete && (
          <div role="group" aria-label={t('act.deleteAsk')} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 6 }}>
            <span style={{ fontSize: 12 }}>{t('act.deleteAsk')}</span>
            <button type="button" className="ps-act" autoFocus onClick={() => void act(() => studio.deleteLocal(item.id), t('act.deleted'))}>{t('yes')}</button>
            <button type="button" className="ps-act" onClick={() => setConfirmDelete(false)}>{t('no')}</button>
          </div>
        )}
      </div>
    </li>
  )
}

/** The large preview: the full photo, or the video playing (R15). */
function Preview({ t, studio, item, onClose, onFolder, retryMs }: { t: T; studio: StudioApi; item: Creation; onClose: () => void; onFolder: () => void; retryMs?: number }) {
  const full = useMedia(studio, item.id, 'full', true, retryMs)
  const closeRef = useRef<HTMLButtonElement>(null)
  const isVideo = item.kind !== 'photo'
  const name = item.title || t(kindKey(item))
  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'Tab') {
        // Keep focus inside the dialog (aria-modal).
        const dlg = document.querySelector('[data-testid="preview"]')
        const els = dlg ? [...dlg.querySelectorAll<HTMLElement>('button:not([disabled]), video, [tabindex]:not([tabindex="-1"])')] : []
        if (els.length === 0) return
        const first = els[0]!, last = els[els.length - 1]!
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  const box: CSSProperties = { maxWidth: '100%', maxHeight: 'calc(100vh - 220px)', display: 'block', margin: '0 auto', borderRadius: 10, background: '#000' }
  return (
    <div
      data-testid="preview-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(6,8,10,.82)', display: 'grid', placeItems: 'center', padding: 24 }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="ps-preview-h" data-testid="preview" style={{ ...SECTION, width: 'min(1100px, 100%)', maxHeight: '100%', overflow: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <h2 id="ps-preview-h" style={{ margin: 0, fontSize: 17, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</h2>
          <button type="button" className="ps-btn" disabled={!full.url} onClick={() => full.url && saveBlob(full.url, item, isVideo)}>
            <Download size={16} aria-hidden /> {t('act.download')}
          </button>
          <button type="button" className="ps-btn" onClick={onFolder}>
            <FolderOpen size={16} color={C.yellow} aria-hidden /> {t('act.folder')}
          </button>
          <button ref={closeRef} type="button" className="ps-btn" onClick={onClose} aria-label={t('preview.close')}>
            <X size={16} aria-hidden /> {t('preview.closeShort')}
          </button>
        </div>
        {full.state === 'ready' && full.url ? (
          isVideo ? (
            <video src={full.url} controls autoPlay playsInline style={box} aria-label={name} data-testid="preview-video" />
          ) : (
            <img src={full.url} alt={name} style={{ ...box, objectFit: 'contain' }} data-testid="preview-img" />
          )
        ) : full.state === 'error' || full.state === 'none' ? (
          <Notice tone="warn">
            {t('gallery.previewError')}{' '}
            <button type="button" className="ps-link" onClick={full.retry}>{t('gallery.retry')}</button>
          </Notice>
        ) : (
          <div style={{ padding: 40, textAlign: 'center' }}><Spinner label={item.origin === 'petiht' ? t('preview.fetching') : t('loading')} /></div>
        )}
        {item.prompt && <p style={{ color: C.muted, marginBottom: 0 }}>{item.prompt}</p>}
      </div>
    </div>
  )
}
