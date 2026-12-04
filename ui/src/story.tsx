/**
 * Video: "Story video" (the mobile app's Story Studio, Petiht Pro) and "Quick video"
 * (Video kreyol). Story video: one photo, Petiht describes it (scene, place, up to four
 * people), the user says what each person says or marks them silent, writes the actions
 * with @Person tags, picks length, shape and quality, sees Petiht's price, confirms.
 * Same fields and limits as flutterversion/.../story_studio_screen.dart.
 * Built outside Kiro (see docs/kiro-journal.md).
 */
import { Crown, Plus, RefreshCw, Trash2, UserRound, Zap } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { toStudioError, waitJob } from './api'
import { errorNode } from './portal'
import { MakeFlow, QuickVideoPanel, type Ctx } from './panels'
import { C } from './theme'
import { ChoiceCards, DropZone, Field, Notice, Spinner, Toggle } from './ui'

const MAX_CAST = 4
const ACTIONS_MAX = 1000
const TAG = /@person\s*(\d+)/gi

interface Person {
  description: string
  silent: boolean
  speech: string
}

export function VideoPanel({ ctx, initialPrompt, hints }: { ctx: Ctx; initialPrompt: string; hints: { duration?: number; resolution?: string; aspect?: string } }) {
  const { t } = ctx
  const [mode, setMode] = useState<'story' | 'quick'>('story')
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div role="tablist" aria-label={t('video.mode')} className="ps-seg" data-testid="video-mode">
        <button type="button" role="tab" aria-selected={mode === 'story'} onClick={() => setMode('story')} data-testid="mode-story">
          <Crown size={16} aria-hidden /> {t('story.tab')}
        </button>
        <button type="button" role="tab" aria-selected={mode === 'quick'} onClick={() => setMode('quick')} data-testid="mode-quick">
          <Zap size={16} aria-hidden /> {t('video.quickTab')}
        </button>
      </div>
      {mode === 'story' ? <StoryPanel ctx={ctx} initialPrompt={initialPrompt} hints={hints} /> : <QuickVideoPanel ctx={ctx} initialPrompt={initialPrompt} hints={hints} />}
    </div>
  )
}

export function StoryPanel({ ctx, initialPrompt, hints }: { ctx: Ctx; initialPrompt: string; hints: { duration?: number; resolution?: string; aspect?: string } }) {
  const { t, studio } = ctx
  const [files, setFiles] = useState<File[]>([])
  const [imageUrl, setImageUrl] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [analyzeError, setAnalyzeError] = useState<ReactNode>(null)
  const [scene, setScene] = useState('')
  const [environment, setEnvironment] = useState('')
  const [cast, setCast] = useState<Person[]>([])
  const [actions, setActions] = useState(initialPrompt)
  const [duration, setDuration] = useState<number>(hints.duration ?? 8)
  const [aspect, setAspect] = useState<string>(hints.aspect ?? '9:16')
  const [resolution, setResolution] = useState<string>(hints.resolution ?? '360p')
  const actionsRef = useRef<HTMLTextAreaElement>(null)
  const run = useRef(0)

  // A new photo: upload it to Petiht and let Petiht describe it (free), like the app does.
  const analyze = async (file: File) => {
    const mine = ++run.current
    setAnalyzing(true)
    setAnalyzeError(null)
    setImageUrl('')
    try {
      const p = await studio.addPhoto(file)
      const { job } = await studio.startJob('story_analyze', { photoId: p.photoId }, null)
      const done = await waitJob(studio, job.id)
      if (mine !== run.current) return
      if (done.state !== 'done') {
        setAnalyzeError(errorNode(t, done.error?.code ?? 'ERROR', done.error?.message ?? ''))
        return
      }
      const r = done.result ?? {}
      setImageUrl(String(r.imageUrl ?? ''))
      setScene(String(r.scene ?? ''))
      setEnvironment(String(r.environment ?? ''))
      const people = Array.isArray(r.people) ? (r.people as unknown[]).map(String).slice(0, MAX_CAST) : []
      setCast((people.length ? people : ['']).map((d) => ({ description: d, silent: false, speech: '' })))
    } catch (e) {
      if (mine !== run.current) return
      const err = toStudioError(e)
      setAnalyzeError(errorNode(t, err.code, err.message))
    } finally {
      if (mine === run.current) setAnalyzing(false)
    }
  }
  useEffect(() => {
    if (files[0]) void analyze(files[0])
    else {
      run.current++
      setImageUrl('')
      setCast([])
      setAnalyzing(false)
      setAnalyzeError(null)
    }
  }, [files]) // eslint-disable-line react-hooks/exhaustive-deps

  const setPerson = (i: number, p: Partial<Person>) => setCast((c) => c.map((x, j) => (j === i ? { ...x, ...p } : x)))
  const insertTag = (n: number) => {
    const el = actionsRef.current
    const tag = `@Person${n} `
    const at = el ? el.selectionStart : actions.length
    const next = (actions.slice(0, at) + (at > 0 && !/\s$/.test(actions.slice(0, at)) ? ' ' : '') + tag + actions.slice(at)).slice(0, ACTIONS_MAX)
    setActions(next)
    setTimeout(() => el?.focus(), 0)
  }

  // Same checks as the app, so the Make button explains what is missing.
  const badTag = [...actions.matchAll(TAG)].map((m) => Number(m[1])).find((n) => n < 1 || n > cast.length)
  const missing = cast.findIndex((p) => !p.description.trim())
  const mute = cast.findIndex((p) => !p.silent && !p.speech.trim())
  const blocked = !files[0]
    ? t('story.needPhoto')
    : analyzing
      ? t('story.analyzing')
      : !imageUrl
        ? t('story.needAnalysis')
        : cast.length === 0
          ? t('story.needPerson')
          : missing >= 0
            ? t('story.needDescription', { n: missing + 1 })
            : mute >= 0
              ? t('story.needSpeech', { n: mute + 1 })
              : !actions.trim()
                ? t('story.needActions')
                : badTag
                  ? t('story.badTag', { tag: `@Person${badTag}` })
                  : null

  return (
    <div style={{ display: 'grid', gap: 18 }} data-testid="story-panel">
      <p style={{ color: C.muted, margin: 0 }}>
        {t('story.intro')} <span className="ps-badge" style={{ color: C.yellow, borderColor: C.yellow }}><Crown size={12} aria-hidden /> {t('story.pro')}</span>
      </p>

      <div className="ps-grid2">
        <div className="ps-card">
          <h3 className="ps-step"><b>1</b>{t('story.step1')}</h3>
          <DropZone t={t} label={t('story.drop')} files={files} onFiles={setFiles} />
          {analyzing && <Notice tone="info"><Spinner label={t('story.analyzing')} /></Notice>}
          {analyzeError && (
            <Notice tone="warn">
              {analyzeError}{' '}
              {files[0] && (
                <button type="button" className="ps-link" onClick={() => void analyze(files[0]!)}>
                  <RefreshCw size={13} aria-hidden /> {t('story.retry')}
                </button>
              )}
            </Notice>
          )}
          {imageUrl && !analyzing && <Notice tone="ok">{t('story.analyzed', { n: cast.length })}</Notice>}
        </div>

        <div className="ps-card">
          <h3 className="ps-step"><b>2</b>{t('story.step2')}</h3>
          <Field label={t('story.scene')} hint={t('story.sceneHint')}>
            {(id, h) => <textarea id={id} aria-describedby={h} className="ps-input" rows={3} maxLength={1200} value={scene} onChange={(e) => setScene(e.target.value)} />}
          </Field>
          <Field label={t('story.environment')}>
            {(id) => <textarea id={id} className="ps-input" rows={2} maxLength={600} value={environment} onChange={(e) => setEnvironment(e.target.value)} />}
          </Field>
        </div>
      </div>

      <div className="ps-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h3 className="ps-step" style={{ flex: '1 1 auto', margin: 0 }}><b>3</b>{t('story.step3', { n: cast.length, max: MAX_CAST })}</h3>
          <button type="button" className="ps-btn" disabled={cast.length >= MAX_CAST || !imageUrl} onClick={() => setCast((c) => [...c, { description: '', silent: false, speech: '' }])}>
            <Plus size={16} aria-hidden /> {t('story.addPerson')}
          </button>
        </div>
        {cast.length === 0 ? (
          <p style={{ color: C.muted, margin: '10px 0 0' }}>{t('story.castEmpty')}</p>
        ) : (
          <ol style={{ listStyle: 'none', margin: '12px 0 0', padding: 0, display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))' }} data-testid="story-cast">
            {cast.map((p, i) => (
              <li key={i} className="ps-card" style={{ background: C.page }} data-testid="story-person">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <span className="ps-pill-ico" style={{ background: C.blue, color: '#fff' }} aria-hidden><UserRound size={16} /></span>
                  <strong style={{ flex: 1, color: C.yellow }}>@Person{i + 1}</strong>
                  <button type="button" className="ps-act" onClick={() => setCast((c) => c.filter((_, j) => j !== i))} aria-label={t('story.removePerson', { n: i + 1 })}>
                    <Trash2 size={14} aria-hidden />
                  </button>
                </div>
                <Field label={t('story.who')}>
                  {(id) => <textarea id={id} className="ps-input" rows={2} maxLength={400} value={p.description} onChange={(e) => setPerson(i, { description: e.target.value })} />}
                </Field>
                <Toggle label={t('story.silent')} checked={p.silent} onChange={(v) => setPerson(i, { silent: v })} />
                {!p.silent && (
                  <Field label={t('story.says')} hint={t('story.saysHint')}>
                    {(id, h) => <textarea id={id} aria-describedby={h} className="ps-input" rows={2} maxLength={400} value={p.speech} onChange={(e) => setPerson(i, { speech: e.target.value })} />}
                  </Field>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="ps-card">
        <h3 className="ps-step"><b>4</b>{t('story.step4')}</h3>
        {cast.length > 0 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }} aria-label={t('story.insertTag')} role="group">
            {cast.map((_, i) => (
              <button key={i} type="button" className="ps-tag" onClick={() => insertTag(i + 1)}>@Person{i + 1}</button>
            ))}
          </div>
        )}
        <label htmlFor="ps-story-actions" className="ps-sr">{t('story.step4')}</label>
        <textarea
          id="ps-story-actions"
          ref={actionsRef}
          className="ps-input"
          rows={4}
          maxLength={ACTIONS_MAX}
          value={actions}
          placeholder={t('story.actionsHint')}
          onChange={(e) => setActions(e.target.value)}
          data-testid="story-actions"
        />
        <div style={{ textAlign: 'right', color: actions.length > ACTIONS_MAX * 0.9 ? C.yellow : C.muted, fontSize: 12, marginTop: 4 }}>
          {t('counter.chars', { n: actions.length, max: ACTIONS_MAX })}
        </div>
      </div>

      <div className="ps-card">
        <h3 className="ps-step"><b>5</b>{t('story.step5')}</h3>
        <ChoiceCards label={t('video.duration')} value={duration} onChange={setDuration} options={[5, 8, 10, 15].map((d) => ({ value: d, label: t('seconds', { n: d }) }))} />
        <ChoiceCards
          label={t('video.aspect')}
          value={aspect}
          onChange={setAspect}
          options={[
            { value: '9:16', label: t('aspect.portrait') },
            { value: '16:9', label: t('aspect.landscape') },
            { value: '1:1', label: t('aspect.square') },
          ]}
        />
        <ChoiceCards label={t('video.quality')} value={resolution} onChange={setResolution} options={['360p', '720p', '1080p'].map((r) => ({ value: r, label: r }))} />
        <MakeFlow
          ctx={ctx}
          tool="story"
          priceTool="video"
          options={{ duration, resolution }}
          blocked={blocked}
          buildSpec={async () => ({ imageUrl, scene, environment, characters: cast, actions, duration, resolution, aspect })}
        />
      </div>
    </div>
  )
}
