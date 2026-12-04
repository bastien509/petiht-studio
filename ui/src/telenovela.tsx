/**
 * Telenovela Kreyòl, the same flow as the mobile app (telenovela_screens.dart):
 * Series list -> a series (cast + episodes) -> a character (photo, Petiht describes it,
 * name, voice, personality) -> an episode (idea, Petiht writes it, edit the scene and the
 * dialogue line by line, length / shape / quality, Petiht's price, generate, watch).
 * Cast photos and episode videos are Petiht URLs: the backend fetches them (urlMedia).
 * Built outside Kiro (see docs/kiro-journal.md).
 */
import { ArrowLeft, Clapperboard, Pencil, Play, Plus, Save, Trash2, Users, Wand2, X } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { toStudioError, waitJob, type Character, type Episode, type Series, type StudioApi } from './api'
import { type MessageKey, type T } from './i18n'
import { errorNode } from './portal'
import { Lightbox } from './lightbox'
import { MakeFlow, type Ctx } from './panels'
import { C } from './theme'
import { ChoiceCards, DropZone, Field, Notice, Spinner } from './ui'

type View = { name: 'home' } | { name: 'series'; id: number } | { name: 'character'; seriesId: number; character: Character | null } | { name: 'episode'; seriesId: number; episodeId: number }

/** A Petiht URL fetched by the backend, as a blob URL. */
function useUrlMedia(studio: StudioApi, url: string, which: 'thumb' | 'full', enabled = true) {
  const [src, setSrc] = useState<string | null>(null)
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  useEffect(() => {
    if (!url || !enabled) return
    const ctrl = new AbortController()
    let made: string | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    setState('loading')
    const load = async (tries: number): Promise<void> => {
      try {
        const u = await studio.urlMedia(url, which, ctrl.signal)
        if (ctrl.signal.aborted) return URL.revokeObjectURL(u)
        made = u
        setSrc(u)
        setState('ready')
      } catch (e) {
        if (ctrl.signal.aborted) return
        if (toStudioError(e).code === 'MEDIA_PREPARING' && tries < 20) {
          timer = setTimeout(() => void load(tries + 1), 1500)
          return
        }
        setState('error')
      }
    }
    void load(1)
    return () => {
      ctrl.abort()
      if (timer) clearTimeout(timer)
      if (made) URL.revokeObjectURL(made)
      setSrc(null)
    }
  }, [studio, url, which, enabled])
  return { src, state }
}

function Avatar({ studio, c, size = 56 }: { studio: StudioApi; c: { name: string; photo_url: string }; size?: number }) {
  const m = useUrlMedia(studio, c.photo_url, 'thumb')
  return m.src ? (
    <img src={m.src} alt="" className="ps-avatar" style={{ width: size, height: size }} />
  ) : (
    <span className="ps-avatar" style={{ width: size, height: size }} aria-hidden>
      {c.name.slice(0, 1).toUpperCase() || '?'}
    </span>
  )
}

const STATUS_KEYS: Record<string, MessageKey> = {
  draft: 'tn.status.draft',
  written: 'tn.status.written',
  generating: 'tn.status.generating',
  done: 'tn.status.done',
  failed: 'tn.status.failed',
}
const statusKey = (s: string): MessageKey => STATUS_KEYS[s] ?? 'tn.status.draft'

export function TelenovelaPanel({ ctx, initialPrompt }: { ctx: Ctx; initialPrompt: string }) {
  const { t } = ctx
  const [view, setView] = useState<View>({ name: 'home' })
  if (!ctx.signedIn) return <Notice tone="warn">{t('err.NOT_SIGNED_IN')}</Notice>
  return (
    <div data-testid="tn-panel" style={{ display: 'grid', gap: 14 }}>
      {view.name === 'home' && <Home ctx={ctx} open={(id) => setView({ name: 'series', id })} />}
      {view.name === 'series' && (
        <SeriesView
          ctx={ctx}
          id={view.id}
          back={() => setView({ name: 'home' })}
          editCharacter={(c) => setView({ name: 'character', seriesId: view.id, character: c })}
          openEpisode={(eid) => setView({ name: 'episode', seriesId: view.id, episodeId: eid })}
        />
      )}
      {view.name === 'character' && <CharacterView ctx={ctx} seriesId={view.seriesId} character={view.character} back={() => setView({ name: 'series', id: view.seriesId })} />}
      {view.name === 'episode' && <EpisodeView ctx={ctx} seriesId={view.seriesId} episodeId={view.episodeId} initialIdea={initialPrompt} back={() => setView({ name: 'series', id: view.seriesId })} />}
    </div>
  )
}

function useRun(t: T) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<ReactNode>(null)
  const run = async (label: string, f: () => Promise<void>) => {
    setBusy(label)
    setError(null)
    try {
      await f()
    } catch (e) {
      const err = toStudioError(e)
      setError(errorNode(t, err.code, err.message))
    } finally {
      setBusy(null)
    }
  }
  return { busy, error, run, setError }
}

function BackBar({ t, back, title, children }: { t: T; back: () => void; title: string; children?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <button type="button" className="ps-btn" onClick={back} aria-label={t('tn.back')}>
        <ArrowLeft size={16} aria-hidden /> <span className="ps-hide-sm">{t('tn.back')}</span>
      </button>
      <h3 style={{ margin: 0, fontSize: 17, flex: '1 1 200px', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</h3>
      {children}
    </div>
  )
}

// ---------------------------------------------------------------- series list
function Home({ ctx, open }: { ctx: Ctx; open: (id: number) => void }) {
  const { t, studio } = ctx
  const [series, setSeries] = useState<Series[] | null>(null)
  const [creating, setCreating] = useState(false)
  const [title, setTitle] = useState('')
  const [setting, setSetting] = useState('')
  const { busy, error, run } = useRun(t)
  const load = useCallback(() => run('load', async () => setSeries((await studio.tnSeries()).series)), [studio]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => void load(), [load])
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <p style={{ color: C.muted, margin: 0, flex: '1 1 260px' }}>{t('tn.intro')}</p>
        <button type="button" className="ps-btn ps-make" onClick={() => setCreating((c) => !c)} aria-expanded={creating}>
          <Plus size={16} aria-hidden /> {t('tn.newSeries')}
        </button>
      </div>
      {error && <Notice tone="warn">{error}</Notice>}
      {creating && (
        <div className="ps-card">
          <Field label={t('tn.title')}>{(id) => <input id={id} className="ps-input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} autoFocus />}</Field>
          <Field label={t('tn.setting')} hint={t('tn.settingHint')}>
            {(id, h) => <textarea id={id} aria-describedby={h} className="ps-input" rows={2} value={setting} maxLength={600} onChange={(e) => setSetting(e.target.value)} />}
          </Field>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="ps-btn ps-make"
              disabled={!title.trim() || !!busy}
              onClick={() =>
                void run('create', async () => {
                  const { series: s } = await studio.tnSeriesSave(title, setting)
                  setTitle('')
                  setSetting('')
                  setCreating(false)
                  open(s.id)
                })
              }
            >
              {busy === 'create' ? <Spinner label={t('tn.saving')} /> : <><Save size={16} aria-hidden /> {t('tn.createSeries')}</>}
            </button>
            <button type="button" className="ps-btn" onClick={() => setCreating(false)}>{t('cancel')}</button>
          </div>
        </div>
      )}
      {series === null ? (
        <Spinner label={t('loading')} />
      ) : series.length === 0 ? (
        <div className="ps-card" style={{ textAlign: 'center', padding: 28 }}>
          <Clapperboard size={30} color={C.yellow} aria-hidden />
          <p style={{ fontWeight: 700, margin: '8px 0 4px' }}>{t('tn.noSeries')}</p>
          <p style={{ color: C.muted, margin: 0 }}>{t('tn.noSeriesHint')}</p>
        </div>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fill, minmax(min(260px, 100%), 1fr))' }} data-testid="tn-series-list">
          {series.map((s) => (
            <li key={s.id}>
              <button type="button" className="ps-row ps-row-btn" onClick={() => open(s.id)} style={{ minHeight: 84, alignItems: 'flex-start' }}>
                <span className="ps-pill-ico" style={{ background: C.blue, color: '#fff', width: 40, height: 40 }} aria-hidden><Clapperboard size={18} /></span>
                <span style={{ minWidth: 0, flex: 1 }}>
                  <strong style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.title}</strong>
                  <span style={{ color: C.muted, fontSize: 13, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{s.setting}</span>
                  <span style={{ color: C.muted, fontSize: 12 }}>
                    {t('tn.counts', { c: s.character_count ?? 0, e: s.episode_count ?? 0 })}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

// ---------------------------------------------------------------- one series
function SeriesView({ ctx, id, back, editCharacter, openEpisode }: { ctx: Ctx; id: number; back: () => void; editCharacter: (c: Character | null) => void; openEpisode: (id: number) => void }) {
  const { t, studio } = ctx
  const [data, setData] = useState<{ series: Series; characters: Character[]; episodes: Episode[] } | null>(null)
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState('')
  const [setting, setSetting] = useState('')
  const [askDelete, setAskDelete] = useState(false)
  const [watch, setWatch] = useState<Episode | null>(null)
  const { busy, error, run } = useRun(t)
  const load = useCallback(
    () =>
      run('load', async () => {
        const d = await studio.tnSeriesGet(id)
        setData(d)
        setTitle(d.series.title)
        setSetting(d.series.setting)
      }),
    [studio, id], // eslint-disable-line react-hooks/exhaustive-deps
  )
  useEffect(() => void load(), [load])
  if (!data) return <>{error ? <Notice tone="warn">{error}</Notice> : <Spinner label={t('loading')} />}</>
  const { series, characters, episodes } = data
  return (
    <>
      <BackBar t={t} back={back} title={series.title}>
        <button type="button" className="ps-btn" onClick={() => setEditing((e) => !e)} aria-expanded={editing}>
          <Pencil size={16} aria-hidden /> {t('tn.edit')}
        </button>
        <button type="button" className="ps-btn" onClick={() => setAskDelete(true)}>
          <Trash2 size={16} aria-hidden /> <span className="ps-hide-sm">{t('tn.delete')}</span>
        </button>
      </BackBar>
      {error && <Notice tone="warn">{error}</Notice>}
      {askDelete && (
        <Notice tone="warn">
          {t('tn.deleteSeriesAsk', { title: series.title })}{' '}
          <button type="button" className="ps-btn ps-make" autoFocus onClick={() => void run('delete', async () => { await studio.tnSeriesDelete(id); back() })}>{t('yes')}</button>{' '}
          <button type="button" className="ps-btn" onClick={() => setAskDelete(false)}>{t('no')}</button>
        </Notice>
      )}
      {editing ? (
        <div className="ps-card">
          <Field label={t('tn.title')}>{(fid) => <input id={fid} className="ps-input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />}</Field>
          <Field label={t('tn.setting')}>{(fid) => <textarea id={fid} className="ps-input" rows={2} value={setting} maxLength={600} onChange={(e) => setSetting(e.target.value)} />}</Field>
          <button type="button" className="ps-btn ps-make" disabled={!title.trim() || !!busy} onClick={() => void run('save', async () => { await studio.tnSeriesSave(title, setting, id); setEditing(false); await load() })}>
            <Save size={16} aria-hidden /> {t('tn.save')}
          </button>
        </div>
      ) : (
        series.setting && <p style={{ color: C.muted, margin: 0 }}>{series.setting}</p>
      )}

      <div className="ps-grid2">
        <div className="ps-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <Users size={18} color={C.yellow} aria-hidden />
            <h4 style={{ margin: 0, flex: 1, fontSize: 15 }}>{t('tn.castN', { n: characters.length })}</h4>
            <button type="button" className="ps-btn" onClick={() => editCharacter(null)}>
              <Plus size={16} aria-hidden /> {t('tn.addCharacter')}
            </button>
          </div>
          {characters.length === 0 ? (
            <p style={{ color: C.muted, margin: 0 }}>{t('tn.noCast')}</p>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }} data-testid="tn-cast">
              {characters.map((c) => (
                <li key={c.id}>
                  <button type="button" className="ps-row ps-row-btn" onClick={() => editCharacter(c)} aria-label={t('tn.editCharacterOf', { name: c.name })}>
                    <Avatar studio={studio} c={c} />
                    <span style={{ minWidth: 0, flex: 1 }}>
                      <strong>{c.name}</strong> <span style={{ color: C.yellow, fontWeight: 700 }}>{c.tag}</span>
                      <span style={{ display: 'block', color: C.muted, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.description}</span>
                    </span>
                    <Pencil size={14} color={C.muted} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="ps-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <Clapperboard size={18} color={C.yellow} aria-hidden />
            <h4 style={{ margin: 0, flex: 1, fontSize: 15 }}>{t('tn.episodes', { n: episodes.length })}</h4>
            <button
              type="button"
              className="ps-btn ps-make"
              disabled={characters.length === 0 || !!busy}
              title={characters.length === 0 ? t('tn.noCast') : undefined}
              onClick={() => void run('new', async () => openEpisode((await studio.tnEpisodeNew(id)).episode.id))}
            >
              {busy === 'new' ? <Spinner label={t('tn.saving')} /> : <><Plus size={16} aria-hidden /> {t('tn.newEpisode')}</>}
            </button>
          </div>
          {episodes.length === 0 ? (
            <p style={{ color: C.muted, margin: 0 }}>{t('tn.noEpisodes')}</p>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }} data-testid="tn-episodes">
              {[...episodes].reverse().map((e) => (
                <li key={e.id} className="ps-row">
                  <span className="ps-pill-ico" style={{ background: C.page, border: `1px solid ${C.border}`, width: 38, height: 38, fontWeight: 800 }} aria-hidden>{e.number}</span>
                  <span style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.title || t('tn.episodeN', { n: e.number })}</strong>
                    <span style={{ color: e.status === 'failed' ? C.yellow : C.muted, fontSize: 12 }}>{t(statusKey(e.status))}</span>
                  </span>
                  {e.video_url ? (
                    <button type="button" className="ps-btn" onClick={() => setWatch(e)} aria-label={t('tn.watchOf', { n: e.number })}>
                      <Play size={16} color={C.yellow} aria-hidden /> <span className="ps-hide-sm">{t('tn.watch')}</span>
                    </button>
                  ) : (
                    <button type="button" className="ps-btn" onClick={() => openEpisode(e.id)} aria-label={t('tn.openOf', { n: e.number })}>
                      <Pencil size={16} aria-hidden /> <span className="ps-hide-sm">{t('tn.open')}</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {watch && <EpisodeWatch t={t} studio={studio} episode={watch} onClose={() => setWatch(null)} />}
    </>
  )
}

function EpisodeWatch({ t, studio, episode, onClose }: { t: T; studio: StudioApi; episode: Episode; onClose: () => void }) {
  const m = useUrlMedia(studio, episode.video_url, 'full')
  return (
    <Lightbox
      t={t}
      title={episode.title || t('tn.episodeN', { n: episode.number })}
      src={m.src}
      video
      loading={m.state !== 'error'}
      error={m.state === 'error' ? <Notice tone="warn">{t('gallery.previewError')}</Notice> : undefined}
      footer={episode.scene}
      onClose={onClose}
    />
  )
}

// ---------------------------------------------------------------- character
function CharacterView({ ctx, seriesId, character, back }: { ctx: Ctx; seriesId: number; character: Character | null; back: () => void }) {
  const { t, studio } = ctx
  const [files, setFiles] = useState<File[]>([])
  const [photoUrl, setPhotoUrl] = useState(character?.photo_url ?? '')
  const [name, setName] = useState(character?.name ?? '')
  const [desc, setDesc] = useState(character?.description ?? '')
  const [voice, setVoice] = useState(character?.voice ?? '')
  const [pers, setPers] = useState(character?.personality ?? '')
  const [askDelete, setAskDelete] = useState(false)
  const { busy, error, run } = useRun(t)
  // A new photo: Petiht stores it and describes the person (free), as in the app.
  useEffect(() => {
    if (!files[0]) return
    void run('describe', async () => {
      const p = await studio.addPhoto(files[0]!)
      const { job } = await studio.startJob('tn_describe', { seriesId, photoId: p.photoId }, null)
      const done = await waitJob(studio, job.id)
      if (done.state !== 'done') throw toStudioError({ body: JSON.stringify({ code: done.error?.code, error: done.error?.message }) })
      setPhotoUrl(String(done.result?.photoUrl ?? ''))
      setDesc(String(done.result?.description ?? ''))
    })
  }, [files]) // eslint-disable-line react-hooks/exhaustive-deps
  const ready = !!photoUrl && !!name.trim() && !!desc.trim()
  return (
    <>
      <BackBar t={t} back={back} title={character ? character.name : t('tn.addCharacter')}>
        {character && (
          <button type="button" className="ps-btn" onClick={() => setAskDelete(true)}>
            <Trash2 size={16} aria-hidden /> <span className="ps-hide-sm">{t('tn.delete')}</span>
          </button>
        )}
      </BackBar>
      {error && <Notice tone="warn">{error}</Notice>}
      {askDelete && character && (
        <Notice tone="warn">
          {t('tn.deleteCharacterAsk', { name: character.name })}{' '}
          <button type="button" className="ps-btn ps-make" autoFocus onClick={() => void run('delete', async () => { await studio.tnCharacterDelete(character.id); back() })}>{t('yes')}</button>{' '}
          <button type="button" className="ps-btn" onClick={() => setAskDelete(false)}>{t('no')}</button>
        </Notice>
      )}
      <div className="ps-grid2">
        <div className="ps-card">
          <h3 className="ps-step"><b>1</b>{t('tn.characterPhoto')}</h3>
          {character && files.length === 0 && photoUrl && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
              <Avatar studio={studio} c={{ name, photo_url: photoUrl }} size={88} />
              <span style={{ color: C.muted, fontSize: 13 }}>{t('tn.photoKeep')}</span>
            </div>
          )}
          <DropZone t={t} label={character ? t('tn.photoReplace') : t('tn.characterPhoto')} files={files} onFiles={setFiles} />
          {busy === 'describe' && <Notice tone="info"><Spinner label={t('tn.describing')} /></Notice>}
        </div>
        <div className="ps-card">
          <h3 className="ps-step"><b>2</b>{t('tn.aboutCharacter')}</h3>
          <Field label={t('tn.name')} hint={t('tn.nameHint')}>{(id, h) => <input id={id} aria-describedby={h} className="ps-input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />}</Field>
          <Field label={t('tn.description')}>{(id) => <textarea id={id} className="ps-input" rows={3} value={desc} maxLength={600} onChange={(e) => setDesc(e.target.value)} />}</Field>
          <Field label={t('tn.voice')} hint={t('tn.voiceHint')}>{(id, h) => <input id={id} aria-describedby={h} className="ps-input" value={voice} maxLength={160} onChange={(e) => setVoice(e.target.value)} />}</Field>
          <Field label={t('tn.personality')}>{(id) => <input id={id} className="ps-input" value={pers} maxLength={300} onChange={(e) => setPers(e.target.value)} />}</Field>
          <button
            type="button"
            className="ps-btn ps-make"
            disabled={!ready || !!busy}
            onClick={() =>
              void run('save', async () => {
                await studio.tnCharacterSave({ id: character?.id, seriesId, name, photoUrl, description: desc, voice, personality: pers })
                back()
              })
            }
          >
            {busy === 'save' ? <Spinner label={t('tn.saving')} /> : <><Save size={16} aria-hidden /> {t('tn.saveCharacter')}</>}
          </button>
          {!ready && <p style={{ color: C.muted, fontSize: 13, margin: '8px 0 0' }}>{t('tn.characterNeeds')}</p>}
        </div>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- episode
function EpisodeView({ ctx, seriesId, episodeId, initialIdea, back }: { ctx: Ctx; seriesId: number; episodeId: number; initialIdea: string; back: () => void }) {
  const { t, studio } = ctx
  const [ep, setEp] = useState<Episode | null>(null)
  const [cast, setCast] = useState<Character[]>([])
  const [idea, setIdea] = useState('')
  const [duration, setDuration] = useState(10)
  const [aspect, setAspect] = useState('9:16')
  const [resolution, setResolution] = useState('720p')
  const [maxWords, setMaxWords] = useState<Record<string, number>>({})
  const { busy, error, run } = useRun(t)
  useEffect(() => {
    void run('load', async () => {
      const d = await studio.tnSeriesGet(seriesId)
      setCast(d.characters)
      const e = d.episodes.find((x) => x.id === episodeId) ?? null
      setEp(e)
      setIdea(e?.idea || initialIdea)
      try {
        const cfg = await studio.tnConfig()
        setMaxWords(cfg.max_speech_words_by_duration ?? {})
        if (cfg.default_duration) setDuration(cfg.default_duration)
      } catch {
        /* the defaults are fine */
      }
    })
  }, [studio, seriesId, episodeId]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!ep) return <>{error ? <Notice tone="warn">{error}</Notice> : <Spinner label={t('loading')} />}</>
  const tags = cast.map((c) => c.tag)
  const lines = ep.lines ?? []
  const setLine = (i: number, l: Partial<Episode['lines'][number]>) => setEp({ ...ep, lines: lines.map((x, j) => (j === i ? { ...x, ...l } : x)) })
  const limit = maxWords[String(duration)]
  const spoken = lines.reduce((n, l) => n + (l.line.trim() ? l.line.trim().split(/\s+/).length : 0), 0)
  const tooLong = !!limit && spoken > limit
  const badLine = lines.findIndex((l) => !l.line.trim() || !tags.includes(l.tag))
  return (
    <>
      <BackBar t={t} back={back} title={ep.title || t('tn.episodeN', { n: ep.number })} />
      {error && <Notice tone="warn">{error}</Notice>}
      <div className="ps-card">
        <h3 className="ps-step"><b>1</b>{t('tn.idea')}</h3>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }} role="group" aria-label={t('story.insertTag')}>
          {tags.map((tag) => (
            <button key={tag} type="button" className="ps-tag" onClick={() => setIdea((s) => `${s}${s && !/\s$/.test(s) ? ' ' : ''}${tag} `.slice(0, 600))}>{tag}</button>
          ))}
        </div>
        <label htmlFor="ps-tn-idea" className="ps-sr">{t('tn.idea')}</label>
        <textarea id="ps-tn-idea" className="ps-input" rows={3} maxLength={600} value={idea} placeholder={t('tn.ideaHint', { tags: tags.join(' ') || '@Name' })} onChange={(e) => setIdea(e.target.value)} />
        <ChoiceCards label={t('video.duration')} value={duration} onChange={setDuration} options={[5, 8, 10, 15].map((d) => ({ value: d, label: t('seconds', { n: d }) }))} />
        <button
          type="button"
          className="ps-btn"
          disabled={!idea.trim() || !!busy}
          onClick={() =>
            void run('write', async () => {
              const { job } = await studio.startJob('tn_write', { episodeId: ep.id, idea, duration }, null)
              const done = await waitJob(studio, job.id)
              if (done.state !== 'done') throw toStudioError({ body: JSON.stringify({ code: done.error?.code, error: done.error?.message }) })
              setEp({ ...ep, ...(done.result?.episode as Episode) })
            })
          }
        >
          {busy === 'write' ? <Spinner label={t('tn.writing')} /> : <><Wand2 size={16} color={C.yellow} aria-hidden /> {ep.scene ? t('tn.rewrite') : t('tn.write')}</>}
        </button>
      </div>

      {(ep.scene || lines.length > 0) && (
        <div className="ps-card">
          <h3 className="ps-step"><b>2</b>{t('tn.script')}</h3>
          <Field label={t('tn.scene')}>{(id) => <textarea id={id} className="ps-input" rows={3} value={ep.scene} maxLength={1200} onChange={(e) => setEp({ ...ep, scene: e.target.value })} />}</Field>
          <div style={{ fontWeight: 600, marginBottom: 6 }}>{t('tn.lines')}</div>
          <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }} data-testid="tn-lines">
            {lines.map((l, i) => (
              <li key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(110px, 150px) minmax(0, 1fr) auto', gap: 8, alignItems: 'start' }}>
                <label className="ps-sr" htmlFor={`ps-tn-tag-${i}`}>{t('tn.speaker', { n: i + 1 })}</label>
                <select id={`ps-tn-tag-${i}`} className="ps-input" value={l.tag} onChange={(e) => setLine(i, { tag: e.target.value })}>
                  {!tags.includes(l.tag) && <option value={l.tag}>{l.tag || '—'}</option>}
                  {tags.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
                </select>
                <label className="ps-sr" htmlFor={`ps-tn-line-${i}`}>{t('tn.lineN', { n: i + 1 })}</label>
                <textarea id={`ps-tn-line-${i}`} className="ps-input" rows={1} maxLength={300} value={l.line} onChange={(e) => setLine(i, { line: e.target.value })} />
                <button type="button" className="ps-btn ps-icon-btn" onClick={() => setEp({ ...ep, lines: lines.filter((_, j) => j !== i) })} aria-label={t('tn.removeLine', { n: i + 1 })}>
                  <X size={16} aria-hidden />
                </button>
              </li>
            ))}
          </ol>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 10 }}>
            <button type="button" className="ps-btn" disabled={lines.length >= 12 || tags.length === 0} onClick={() => setEp({ ...ep, lines: [...lines, { tag: tags[0] ?? '', line: '' }] })}>
              <Plus size={16} aria-hidden /> {t('tn.addLine')}
            </button>
            {limit ? <span style={{ color: tooLong ? C.yellow : C.muted, fontSize: 13 }}>{t('tn.wordsUsed', { n: spoken, max: limit, s: duration })}</span> : null}
          </div>
        </div>
      )}

      {(ep.scene || lines.length > 0) && (
        <div className="ps-card">
          <h3 className="ps-step"><b>3</b>{t('tn.makeIt')}</h3>
          <ChoiceCards label={t('video.aspect')} value={aspect} onChange={setAspect} options={[{ value: '9:16', label: t('aspect.portrait') }, { value: '16:9', label: t('aspect.landscape') }, { value: '1:1', label: t('aspect.square') }]} />
          <ChoiceCards label={t('video.quality')} value={resolution} onChange={setResolution} options={['360p', '720p', '1080p'].map((r) => ({ value: r, label: r }))} />
          <MakeFlow
            ctx={{ ...ctx, onJob: (j) => { ctx.onJob(j); back() } }}
            tool="telenovela"
            priceTool="telenovela"
            options={{ duration, resolution }}
            blocked={!ep.scene.trim() ? t('tn.needScene') : badLine >= 0 ? t('tn.badLine', { n: badLine + 1 }) : tooLong ? t('tn.tooManyWords', { max: limit ?? 0 }) : null}
            buildSpec={async () => {
              await studio.tnEpisodeSave({ id: ep.id, idea, scene: ep.scene, lines })
              return { episodeId: ep.id, scene: ep.scene, lines, duration, resolution, aspect, title: ep.title }
            }}
          />
        </div>
      )}
    </>
  )
}
