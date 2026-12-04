/**
 * The gallery: tiles with previews, and the large preview dialog (R14, R15).
 *
 * Every picture comes from the backend through the SDK's signed `raw()` loader as a
 * blob URL: `thumb` for cards (a small JPEG, or a video's poster), `full` for the
 * preview. The page never loads a Petiht URL. A 202 (the backend is still fetching
 * the file from Petiht) is asked again; an error shows Retry instead of "Loading…".
 */
import { Bot, Clapperboard, Cloud, Copy, Download, Film, FolderOpen, HardDrive, Image as ImageIcon, Play, RotateCw, Sparkles, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { toStudioError, type Creation, type StudioApi } from './api'
import { errorText, type MessageKey, type T } from './i18n'
import { C } from './theme'
import { Lightbox } from './lightbox'
import { Notice, section, Spinner } from './ui'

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
  const [all, setAll] = useState<Creation[] | null>(null)
  const [remoteError, setRemoteError] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [open, setOpen] = useState<{ id: string; from: HTMLElement | null } | null>(null)
  // Words change with the language; reloading the gallery must not (R14.10).
  const tRef = useRef(t)
  tRef.current = t
  // One list, filtered here: the filter chips show counts and switching is instant.
  const load = useCallback(async () => {
    try {
      const d = await studio.creations('all')
      setAll(d.items)
      setRemoteError(d.remoteError)
    } catch (e) {
      const err = toStudioError(e)
      setMsg(errorText(tRef.current, err.code, err.message))
      setAll([])
    }
  }, [studio])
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
  const counts = useMemo(() => {
    const c = { all: 0, photos: 0, videos: 0, episodes: 0 }
    for (const it of all ?? []) {
      c.all++
      if (it.kind === 'photo') c.photos++
      else if (it.kind === 'video') c.videos++
      else c.episodes++
    }
    return c
  }, [all])
  const items = useMemo(
    () => (all ?? []).filter((it) => filter === 'all' || (filter === 'photos' ? it.kind === 'photo' : filter === 'videos' ? it.kind === 'video' : it.kind === 'episode')),
    [all, filter],
  )
  const openIndex = open ? items.findIndex((x) => x.id === open.id) : -1
  const filterKeys: Record<string, MessageKey> = { all: 'filter.all', photos: 'filter.photos', videos: 'filter.videos', episodes: 'filter.episodes' }
  return (
    <section aria-labelledby="ps-gallery-h" style={section()} data-testid="gallery">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginBottom: 14 }}>
        <div style={{ flex: '1 1 220px', minWidth: 0 }}>
          <h2 id="ps-gallery-h" style={{ margin: 0, fontSize: 18 }}>{t('gallery.title')}</h2>
          {all && all.length > 0 && <div style={{ color: C.muted, fontSize: 13 }}>{t('gallery.byKind', { p: counts.photos, v: counts.videos, e: counts.episodes })}</div>}
        </div>
        <div role="radiogroup" aria-label={t('gallery.filter')} className="ps-seg">
          {FILTERS.map((f) => (
            <button key={f} type="button" role="radio" aria-checked={filter === f} aria-selected={filter === f} onClick={() => setFilter(f)}>
              {t(filterKeys[f]!)} <span style={{ opacity: 0.75, fontWeight: 500 }}>{counts[f]}</span>
            </button>
          ))}
        </div>
      </div>
      {msg && <div style={{ marginBottom: 10 }}><Notice tone="info">{msg}</Notice></div>}
      {remoteError && <div style={{ marginBottom: 10 }}><Notice tone="warn">{t('gallery.remoteError', { why: errorText(t, remoteError, '') })}</Notice></div>}
      {all === null ? (
        <Spinner label={t('loading')} />
      ) : items.length === 0 ? (
        <div data-testid="gallery-empty" style={{ textAlign: 'center', padding: '28px 12px', color: C.muted }}>
          <Sparkles size={28} color={C.yellow} aria-hidden />
          <p style={{ color: C.text, fontWeight: 600, margin: '8px 0 4px' }}>{t('gallery.emptyTitle')}</p>
          <p style={{ margin: 0 }}>{t('gallery.empty')}</p>
        </div>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fill, minmax(min(190px, 100%), 1fr))' }}>
          {items.map((it) => (
            <Tile key={it.id} t={t} studio={studio} item={it} act={act} onOpen={(from) => setOpen({ id: it.id, from })} retryMs={retryMs} />
          ))}
        </ul>
      )}
      {open && openIndex >= 0 && (
        <Preview
          t={t}
          studio={studio}
          item={items[openIndex]!}
          position={items.length > 1 ? `${openIndex + 1} / ${items.length}` : undefined}
          onPrev={items.length > 1 ? () => setOpen({ id: items[(openIndex - 1 + items.length) % items.length]!.id, from: open.from }) : undefined}
          onNext={items.length > 1 ? () => setOpen({ id: items[(openIndex + 1) % items.length]!.id, from: open.from }) : undefined}
          retryMs={retryMs}
          act={act}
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
const KindIcon = ({ item }: { item: Creation }) => (item.kind === 'photo' ? <ImageIcon size={12} aria-hidden /> : item.kind === 'video' ? <Film size={12} aria-hidden /> : <Clapperboard size={12} aria-hidden />)
const originOf = (t: T, item: Creation) =>
  item.origin === 'petiht'
    ? { icon: <Cloud size={12} aria-hidden />, text: t('gallery.petiht') }
    : item.source === 'mcp'
      ? { icon: <Bot size={12} aria-hidden />, text: t('gallery.byAgent') }
      : { icon: <HardDrive size={12} aria-hidden />, text: t('gallery.local') }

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
  const origin = originOf(t, item)
  const media: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }
  let picture: ReactNode
  if (thumb.state === 'ready' && thumb.url) picture = <img src={thumb.url} alt="" style={media} data-testid="tile-img" />
  else if (thumb.state === 'none' || thumb.state === 'error')
    picture = (
      <div style={{ ...media, background: `radial-gradient(circle at 50% 40%, ${C.panel2}, ${C.page})`, color: C.muted, textAlign: 'center' }}>
        {/* Videos: the play mark sits at 42 %, so the words go under it; photos: icon and words in the middle. */}
        <div style={{ position: 'absolute', left: 10, right: 10, top: isVideo ? '56%' : '30%', fontSize: 12 }}>
          {!isVideo && <ImageIcon size={28} color={C.yellow} aria-hidden />}
          <div>{thumb.state === 'none' ? t('gallery.noPoster') : t('gallery.previewError')}</div>
        </div>
      </div>
    )
  else picture = <div style={{ ...media, display: 'grid', placeItems: 'center', color: C.muted }}><Spinner label={t('loading')} /></div>
  return (
    <li ref={ref} className="ps-tile" data-testid="tile" data-kind={item.kind} data-origin={item.origin}>
      <div style={{ position: 'relative', aspectRatio: '4 / 5', background: C.page }}>
        <button
          type="button"
          className="ps-tile-media"
          aria-label={isVideo ? t('gallery.playOf', { title: name }) : t('gallery.openOf', { title: name })}
          onClick={(e) => onOpen(e.currentTarget)}
          style={{ position: 'absolute', inset: 0, display: 'block', width: '100%', padding: 0, border: 'none', background: 'none', cursor: 'zoom-in', overflow: 'hidden' }}
        >
          {picture}
          {isVideo && (
            <span data-testid="play-mark" aria-hidden style={{ position: 'absolute', left: '50%', top: '42%', transform: 'translate(-50%, -50%)', width: 52, height: 52, borderRadius: 999, background: 'rgba(15,18,22,.78)', border: `2px solid ${C.yellow}`, display: 'grid', placeItems: 'center' }}>
              <Play size={22} color={C.yellow} fill={C.yellow} aria-hidden style={{ marginLeft: 3 }} />
            </span>
          )}
          {/* Title and source on the picture, over a dark fade, so the card is all picture. */}
          <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '34px 10px 10px', textAlign: 'left', background: 'linear-gradient(to top, rgba(8,10,12,.94) 10%, rgba(8,10,12,0))', color: C.text }}>
            <span style={{ display: 'block', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.title}>{name}</span>
            <span style={{ display: 'flex', gap: 6, alignItems: 'center', color: C.muted, fontSize: 12 }}>
              {origin.icon} {origin.text} · {item.createdAt.slice(0, 10)}
            </span>
          </span>
        </button>
        <span className="ps-badge" style={{ position: 'absolute', left: 8, top: 8, pointerEvents: 'none' }}>
          <KindIcon item={item} /> {t(kindKey(item))}
        </span>
        <div className="ps-actions" style={{ position: 'absolute', right: 8, top: 8, display: 'flex', gap: 6 }}>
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
      {(thumb.state === 'error' || confirmDelete) && (
        <div style={{ padding: '8px 10px', display: 'grid', gap: 6 }}>
          {thumb.state === 'error' && (
            <button type="button" className="ps-act" onClick={thumb.retry} aria-label={t('gallery.retryOf', { title: name })}>
              <RotateCw size={14} aria-hidden /> {t('gallery.retry')}
            </button>
          )}
          {confirmDelete && (
            <div role="group" aria-label={t('act.deleteAsk')} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12 }}>{t('act.deleteAsk')}</span>
              <button type="button" className="ps-act" autoFocus onClick={() => void act(() => studio.deleteLocal(item.id), t('act.deleted'))}>{t('yes')}</button>
              <button type="button" className="ps-act" onClick={() => setConfirmDelete(false)}>{t('no')}</button>
            </div>
          )}
        </div>
      )}
    </li>
  )
}

/** The large preview: the full photo, or the video playing, with Previous / Next through the gallery (R15). */
function Preview({ t, studio, item, position, onPrev, onNext, onClose, act, retryMs }: { t: T; studio: StudioApi; item: Creation; position?: string; onPrev?: () => void; onNext?: () => void; onClose: () => void; act: (f: () => Promise<unknown>, ok?: string) => Promise<void>; retryMs?: number }) {
  const full = useMedia(studio, item.id, 'full', true, retryMs)
  const isVideo = item.kind !== 'photo'
  const name = item.title || t(kindKey(item))
  return (
    <div data-testid="preview">
      <Lightbox
        t={t}
        title={name}
        position={position}
        src={full.state === 'ready' ? full.url : null}
        video={isVideo}
        loading={full.state === 'loading' || full.state === 'idle'}
        error={
          full.state === 'error' || full.state === 'none' ? (
            <Notice tone="warn">
              {t('gallery.previewError')}{' '}
              <button type="button" className="ps-link" onClick={full.retry}>{t('gallery.retry')}</button>
            </Notice>
          ) : undefined
        }
        actions={
          <>
            <button type="button" className="ps-btn" disabled={!full.url} onClick={() => full.url && saveBlob(full.url, item, isVideo)}>
              <Download size={16} aria-hidden /> <span className="ps-hide-sm">{t('act.download')}</span>
            </button>
            <button type="button" className="ps-btn" onClick={() => void act(() => studio.openFolder(item.hasLocal ? item.id : undefined))}>
              <FolderOpen size={16} color={C.yellow} aria-hidden /> <span className="ps-hide-sm">{t('act.folder')}</span>
            </button>
          </>
        }
        footer={item.prompt || undefined}
        onPrev={onPrev}
        onNext={onNext}
        onClose={onClose}
      />
    </div>
  )
}
