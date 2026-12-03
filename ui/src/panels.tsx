/** The tool panels. Every paid panel uses MakeFlow: Petiht's price, then Confirm, then the job. */
import { Plus, Save, Wand2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toStudioError, waitJob, type BrandKit, type Character, type Episode, type Job, type Quote, type Series, type Skill, type StudioApi } from './api'
import { errorText, type T } from './i18n'
import { C } from './theme'
import { ChoiceCards, credits, DropZone, Field, Notice, PriceCard, PromptBox, Spinner, Toggle } from './ui'

export interface Ctx {
  t: T
  studio: StudioApi
  signedIn: boolean
  brandSuffix: string
  onJob: (job: Job) => void
}

const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0)
const withBrand = (prompt: string, use: boolean, suffix: string) => (use && suffix ? `${prompt.trim()} ${suffix}`.trim() : prompt.trim())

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

/** Price from Petiht, Make, Confirm, start. Nothing is spent before Confirm. */
function MakeFlow({
  ctx,
  tool,
  priceTool,
  options,
  count = 1,
  blocked,
  buildSpec,
}: {
  ctx: Ctx
  tool: string
  priceTool: string
  options: Record<string, unknown>
  count?: number
  blocked: string | null
  buildSpec: () => Promise<Record<string, unknown>>
}) {
  const { t, studio } = ctx
  const [quote, setQuote] = useState<Quote | null>(null)
  const [loading, setLoading] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const optKey = JSON.stringify(options)

  const load = useCallback(async () => {
    if (!ctx.signedIn) return null
    setLoading(true)
    try {
      const q = await studio.quote(priceTool, JSON.parse(optKey) as Record<string, unknown>, count)
      setQuote(q)
      return q
    } catch (e) {
      const err = toStudioError(e)
      setError(errorText(t, err.code, err.message))
      setQuote(null)
      return null
    } finally {
      setLoading(false)
    }
  }, [ctx.signedIn, studio, priceTool, optKey, count, t])

  useEffect(() => {
    setConfirming(false)
    setError(null)
    void load()
  }, [load])

  const confirm = async () => {
    if (!quote) return
    setBusy(true)
    setError(null)
    try {
      const spec = await buildSpec()
      const { job } = await studio.startJob(tool, spec, quote.credits)
      setConfirming(false)
      ctx.onJob(job)
    } catch (e) {
      const err = toStudioError(e)
      if ((err.code === 'PRICE_CHANGED' || err.code === 'CONFIRM_PRICE_REQUIRED') && typeof err.extra.price === 'number') {
        setQuote({ ...(quote as Quote), credits: err.extra.price, usd: (err.extra.usd as number | null) ?? quote.usd })
      }
      setError(errorText(t, err.code, err.message))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PriceCard t={t} quote={quote} loading={loading} count={count} />
      {error && <Notice tone="warn">{error}</Notice>}
      {!ctx.signedIn && <Notice tone="warn">{t('err.NOT_SIGNED_IN')}</Notice>}
      {blocked && ctx.signedIn && (
        <p style={{ color: C.muted, margin: '8px 0' }} id={`${tool}-blocked`}>
          {blocked}
        </p>
      )}
      {!confirming ? (
        <button
          type="button"
          className="ps-btn ps-make"
          data-testid="panel-make"
          disabled={!ctx.signedIn || !!blocked || !quote || loading}
          aria-describedby={blocked ? `${tool}-blocked` : undefined}
          onClick={async () => {
            setError(null)
            const q = await load() // fresh price right before asking
            if (q) setConfirming(true)
          }}
          style={{ marginTop: 8 }}
        >
          {t('make')}
        </button>
      ) : (
        <div role="group" aria-label={t('confirm.title')} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
          <span style={{ fontWeight: 600 }}>
            {count > 1
              ? t('confirm.askBatch', { n: count, price: credits(quote!.credits) })
              : t('confirm.ask', { price: credits(quote!.credits) })}
          </span>
          <button type="button" className="ps-btn ps-make" disabled={busy} onClick={() => void confirm()} autoFocus>
            {busy ? <Spinner label={t('confirm.starting')} /> : t('confirm.yes')}
          </button>
          <button type="button" className="ps-btn" disabled={busy} onClick={() => setConfirming(false)}>
            {t('cancel')}
          </button>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Restore
export function RestorePanel({ ctx, initialPrompt }: { ctx: Ctx; initialPrompt: string }) {
  const { t, studio } = ctx
  const [files, setFiles] = useState<File[]>([])
  const [prompt, setPrompt] = useState(initialPrompt)
  const [brand, setBrand] = useState(false)
  useEffect(() => setPrompt(initialPrompt), [initialPrompt])
  const total = words(withBrand(prompt, brand, ctx.brandSuffix))
  const over = total > 50
  const batch = files.length > 1
  return (
    <div>
      <p style={{ color: C.muted, marginTop: 0 }}>{t('restore.intro')}</p>
      <DropZone t={t} label={t('restore.drop')} multiple folder files={files} onFiles={setFiles} />
      <PromptBox
        label={t('restore.prompt')}
        value={prompt}
        onChange={setPrompt}
        over={over}
        counter={t('counter.words', { n: total, max: 50 })}
        placeholder={t('restore.placeholder')}
      />
      <Toggle label={t('brand.use')} hint={ctx.brandSuffix || t('brand.empty')} checked={brand} onChange={setBrand} />
      {batch && <Notice tone="info">{t('restore.batchNote', { n: files.length })}</Notice>}
      <MakeFlow
        ctx={ctx}
        tool={batch ? 'batch_restore' : 'restore'}
        priceTool="restore"
        options={{}}
        count={Math.max(1, files.length)}
        blocked={files.length === 0 ? t('restore.needPhoto') : over ? t('restore.tooManyWords') : null}
        buildSpec={async () => {
          const photos = []
          const aspects: Record<string, string> = {}
          for (const f of files) {
            const p = await studio.addPhoto(f)
            photos.push(p.photoId)
            aspects[p.photoId] = await aspectOf(f)
          }
          return batch
            ? { photoIds: photos, aspects, prompt, useBrandKit: brand }
            : { photoId: photos[0], aspect: aspects[photos[0]!], prompt, useBrandKit: brand }
        }}
      />
    </div>
  )
}

// ---------------------------------------------------------------- Video
export function VideoPanel({ ctx, initialPrompt, hints }: { ctx: Ctx; initialPrompt: string; hints: { duration?: number; resolution?: string; aspect?: string } }) {
  const { t, studio } = ctx
  const [files, setFiles] = useState<File[]>([])
  const [prompt, setPrompt] = useState(initialPrompt)
  const [duration, setDuration] = useState<number>(hints.duration ?? 10)
  const [aspect, setAspect] = useState<string>(hints.aspect ?? '9:16')
  const [resolution, setResolution] = useState<string>(hints.resolution ?? '360p')
  const [brand, setBrand] = useState(false)
  useEffect(() => {
    setPrompt(initialPrompt)
    if (hints.duration) setDuration(hints.duration)
    if (hints.aspect) setAspect(hints.aspect)
    if (hints.resolution) setResolution(hints.resolution)
  }, [initialPrompt, hints.duration, hints.aspect, hints.resolution])
  const full = withBrand(prompt, brand, ctx.brandSuffix)
  const over = full.length > 1500
  return (
    <div>
      <p style={{ color: C.muted, marginTop: 0 }}>{t('video.intro')}</p>
      <DropZone t={t} label={t('video.drop')} files={files} onFiles={setFiles} />
      <PromptBox
        label={t('video.prompt')}
        value={prompt}
        onChange={setPrompt}
        over={over}
        counter={t('counter.chars', { n: full.length, max: 1500 })}
        placeholder={t('video.placeholder')}
      />
      <Toggle label={t('brand.use')} hint={ctx.brandSuffix || t('brand.empty')} checked={brand} onChange={setBrand} />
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
        tool="video"
        priceTool="video"
        options={{ duration, resolution }}
        blocked={!prompt.trim() ? t('video.needPrompt') : over ? t('video.tooLong') : null}
        buildSpec={async () => {
          const photoId = files[0] ? (await studio.addPhoto(files[0])).photoId : null
          return { photoId, prompt, duration, resolution, aspect, useBrandKit: brand }
        }}
      />
    </div>
  )
}

// ---------------------------------------------------------------- Telenovela
export function TelenovelaPanel({ ctx, initialPrompt }: { ctx: Ctx; initialPrompt: string }) {
  const { t, studio } = ctx
  const [series, setSeries] = useState<Series[]>([])
  const [sid, setSid] = useState<number | null>(null)
  const [detail, setDetail] = useState<{ characters: Character[]; episodes: Episode[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [setting, setSetting] = useState('')
  const [episode, setEpisode] = useState<Episode | null>(null)
  const [idea, setIdea] = useState(initialPrompt)
  const [duration, setDuration] = useState(10)
  const [aspect, setAspect] = useState('9:16')
  const [resolution, setResolution] = useState('720p')
  const [busy, setBusy] = useState<string | null>(null)
  // new character
  const [cFiles, setCFiles] = useState<File[]>([])
  const [cName, setCName] = useState('')
  const [cDesc, setCDesc] = useState('')
  const [cVoice, setCVoice] = useState('')
  const [cPers, setCPers] = useState('')
  const [cPhotoUrl, setCPhotoUrl] = useState('')

  const fail = (e: unknown) => {
    const err = toStudioError(e)
    setError(errorText(t, err.code, err.message))
  }
  const loadList = useCallback(async () => {
    if (!ctx.signedIn) return
    try {
      const { series } = await studio.tnSeries()
      setSeries(series)
      setSid((cur) => cur ?? series[0]?.id ?? null)
    } catch (e) {
      fail(e)
    }
  }, [ctx.signedIn, studio]) // eslint-disable-line react-hooks/exhaustive-deps
  const loadSeries = useCallback(async () => {
    if (!sid) return setDetail(null)
    try {
      const d = await studio.tnSeriesGet(sid)
      setDetail({ characters: d.characters, episodes: d.episodes })
      const open = [...d.episodes].reverse().find((e) => ['draft', 'written', 'failed'].includes(e.status))
      setEpisode(open ?? null)
      if (open?.idea) setIdea(open.idea)
    } catch (e) {
      fail(e)
    }
  }, [sid, studio]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => void loadList(), [loadList])
  useEffect(() => void loadSeries(), [loadSeries])

  const run = async (label: string, f: () => Promise<void>) => {
    setBusy(label)
    setError(null)
    try {
      await f()
    } catch (e) {
      fail(e)
    } finally {
      setBusy(null)
    }
  }
  const tags = detail?.characters.map((c) => c.tag).join(' ') ?? ''

  if (!ctx.signedIn) return <Notice tone="warn">{t('err.NOT_SIGNED_IN')}</Notice>
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <p style={{ color: C.muted, margin: 0 }}>{t('tn.intro')}</p>
      {error && <Notice tone="warn">{error}</Notice>}
      <div>
        <Field label={t('tn.series')}>
          {(id) => (
            <select id={id} className="ps-input" value={sid ?? ''} onChange={(e) => setSid(Number(e.target.value) || null)}>
              {series.length === 0 && <option value="">{t('tn.noSeries')}</option>}
              {series.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          )}
        </Field>
        <details>
          <summary style={{ cursor: 'pointer', color: C.yellow }}>{t('tn.newSeries')}</summary>
          <div style={{ marginTop: 10 }}>
            <Field label={t('tn.title')}>{(id) => <input id={id} className="ps-input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />}</Field>
            <Field label={t('tn.setting')}>{(id) => <input id={id} className="ps-input" value={setting} maxLength={600} onChange={(e) => setSetting(e.target.value)} />}</Field>
            <button
              type="button"
              className="ps-btn"
              disabled={!title.trim() || !!busy}
              onClick={() =>
                void run('series', async () => {
                  const { series: s } = await studio.tnSeriesSave(title, setting)
                  setTitle('')
                  setSetting('')
                  await loadList()
                  setSid(s.id)
                })
              }
            >
              <Plus size={16} aria-hidden /> {t('tn.createSeries')}
            </button>
          </div>
        </details>
      </div>

      {sid && detail && (
        <>
          <div>
            <h3 style={{ margin: '0 0 8px', fontSize: 15 }}>{t('tn.cast')}</h3>
            {detail.characters.length === 0 ? (
              <p style={{ color: C.muted }}>{t('tn.noCast')}</p>
            ) : (
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {detail.characters.map((c) => (
                  <li key={c.id}>
                    <strong style={{ color: C.yellow }}>{c.tag}</strong> · {c.name} · <span style={{ color: C.muted }}>{c.description}</span>
                  </li>
                ))}
              </ul>
            )}
            <details style={{ marginTop: 8 }}>
              <summary style={{ cursor: 'pointer', color: C.yellow }}>{t('tn.addCharacter')}</summary>
              <div style={{ marginTop: 10 }}>
                <DropZone t={t} label={t('tn.characterPhoto')} files={cFiles} onFiles={setCFiles} />
                <button
                  type="button"
                  className="ps-btn"
                  disabled={!cFiles[0] || !!busy}
                  onClick={() =>
                    void run('describe', async () => {
                      const p = await studio.addPhoto(cFiles[0]!)
                      const { job } = await studio.startJob('tn_describe', { seriesId: sid, photoId: p.photoId }, null)
                      const done = await waitJob(studio, job.id)
                      if (done.state !== 'done') throw toStudioError({ body: JSON.stringify({ code: done.error?.code, error: done.error?.message }) })
                      setCPhotoUrl(String(done.result?.photoUrl ?? ''))
                      setCDesc(String(done.result?.description ?? ''))
                    })
                  }
                >
                  {busy === 'describe' ? <Spinner label={t('tn.describing')} /> : <><Wand2 size={16} color={C.yellow} aria-hidden /> {t('tn.describe')}</>}
                </button>
                <div style={{ height: 10 }} />
                <Field label={t('tn.name')} hint={t('tn.nameHint')}>{(id, h) => <input id={id} aria-describedby={h} className="ps-input" value={cName} maxLength={40} onChange={(e) => setCName(e.target.value)} />}</Field>
                <Field label={t('tn.description')}>{(id) => <textarea id={id} className="ps-input" rows={2} value={cDesc} maxLength={600} onChange={(e) => setCDesc(e.target.value)} />}</Field>
                <Field label={t('tn.voice')}>{(id) => <input id={id} className="ps-input" value={cVoice} maxLength={160} onChange={(e) => setCVoice(e.target.value)} />}</Field>
                <Field label={t('tn.personality')}>{(id) => <input id={id} className="ps-input" value={cPers} maxLength={300} onChange={(e) => setCPers(e.target.value)} />}</Field>
                <button
                  type="button"
                  className="ps-btn"
                  disabled={!cPhotoUrl || !cName.trim() || !cDesc.trim() || !!busy}
                  onClick={() =>
                    void run('char', async () => {
                      await studio.tnCharacterSave({ seriesId: sid, name: cName, photoUrl: cPhotoUrl, description: cDesc, voice: cVoice, personality: cPers })
                      setCFiles([])
                      setCName('')
                      setCDesc('')
                      setCVoice('')
                      setCPers('')
                      setCPhotoUrl('')
                      await loadSeries()
                    })
                  }
                >
                  <Save size={16} aria-hidden /> {t('tn.saveCharacter')}
                </button>
              </div>
            </details>
          </div>

          <div>
            <h3 style={{ margin: '0 0 8px', fontSize: 15 }}>
              {episode ? t('tn.episodeN', { n: episode.number }) : t('tn.episodes', { n: detail.episodes.length })}
            </h3>
            {!episode ? (
              <button type="button" className="ps-btn" disabled={!!busy || detail.characters.length === 0} onClick={() => void run('new', async () => setEpisode((await studio.tnEpisodeNew(sid)).episode))}>
                <Plus size={16} aria-hidden /> {t('tn.newEpisode')}
              </button>
            ) : (
              <>
                <PromptBox label={t('tn.idea')} value={idea} onChange={setIdea} over={idea.length > 600} counter={t('counter.chars', { n: idea.length, max: 600 })} placeholder={t('tn.ideaHint', { tags: tags || '@Name' })} />
                <ChoiceCards label={t('video.duration')} value={duration} onChange={setDuration} options={[5, 8, 10, 15].map((d) => ({ value: d, label: t('seconds', { n: d }) }))} />
                <button
                  type="button"
                  className="ps-btn"
                  disabled={!idea.trim() || !!busy}
                  onClick={() =>
                    void run('write', async () => {
                      const { job } = await studio.startJob('tn_write', { episodeId: episode.id, idea, duration }, null)
                      const done = await waitJob(studio, job.id)
                      if (done.state !== 'done') throw toStudioError({ body: JSON.stringify({ code: done.error?.code, error: done.error?.message }) })
                      setEpisode(done.result?.episode as Episode)
                    })
                  }
                >
                  {busy === 'write' ? <Spinner label={t('tn.writing')} /> : <><Wand2 size={16} color={C.yellow} aria-hidden /> {t('tn.write')}</>}
                </button>
                {episode.scene && (
                  <div style={{ marginTop: 12 }}>
                    <Field label={t('tn.scene')}>
                      {(id) => <textarea id={id} className="ps-input" rows={3} value={episode.scene} maxLength={1200} onChange={(e) => setEpisode({ ...episode, scene: e.target.value })} />}
                    </Field>
                    {episode.lines.length > 0 && (
                      <ul style={{ margin: '0 0 12px', paddingLeft: 18 }} aria-label={t('tn.lines')}>
                        {episode.lines.map((l, i) => (
                          <li key={i}>
                            <strong style={{ color: C.yellow }}>{l.tag}</strong> {l.line}
                          </li>
                        ))}
                      </ul>
                    )}
                    <ChoiceCards label={t('video.aspect')} value={aspect} onChange={setAspect} options={[{ value: '9:16', label: t('aspect.portrait') }, { value: '16:9', label: t('aspect.landscape') }, { value: '1:1', label: t('aspect.square') }]} />
                    <ChoiceCards label={t('video.quality')} value={resolution} onChange={setResolution} options={['360p', '720p', '1080p'].map((r) => ({ value: r, label: r }))} />
                    <MakeFlow
                      ctx={{ ...ctx, onJob: (j) => { ctx.onJob(j); setEpisode(null) } }}
                      tool="telenovela"
                      priceTool="telenovela"
                      options={{ duration, resolution }}
                      blocked={null}
                      buildSpec={async () => ({ episodeId: episode.id, scene: episode.scene, lines: episode.lines, duration, resolution, aspect, title: episode.title })}
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Skills
export function SkillsPanel({ ctx }: { ctx: Ctx }) {
  const { t, studio } = ctx
  const [skills, setSkills] = useState<Skill[] | null>(null)
  const [slug, setSlug] = useState<string | null>(null)
  const [values, setValues] = useState<Record<string, string>>({})
  const [photos, setPhotos] = useState<Record<string, File[]>>({})
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!ctx.signedIn) return
    studio
      .skills()
      .then((d) => setSkills(d.skills))
      .catch((e) => {
        const err = toStudioError(e)
        setError(errorText(t, err.code, err.message))
      })
  }, [ctx.signedIn, studio, t])
  const skill = useMemo(() => skills?.find((s) => s.slug === slug) ?? null, [skills, slug])
  if (!ctx.signedIn) return <Notice tone="warn">{t('err.NOT_SIGNED_IN')}</Notice>
  const missing = skill?.inputs.find((i) => i.required && (i.type === 'image' ? !photos[i.key]?.[0] : !values[i.key]))
  return (
    <div>
      <p style={{ color: C.muted, marginTop: 0 }}>{t('skills.intro')}</p>
      {error && <Notice tone="warn">{error}</Notice>}
      {skills === null && !error && <Spinner label={t('loading')} />}
      {skills && skills.length === 0 && <p>{t('skills.none')}</p>}
      {skills && skills.length > 0 && (
        <ChoiceCards label={t('skills.pick')} value={slug ?? ''} onChange={(v) => { setSlug(v); setValues({}); setPhotos({}) }} options={skills.map((s) => ({ value: s.slug, label: `${s.title} · ${t('price.credits', { price: credits(s.cost_credits) })}` }))} />
      )}
      {skill && (
        <div>
          {skill.subtitle && <p style={{ color: C.muted }}>{skill.subtitle}</p>}
          {skill.inputs.map((i) => {
            const label = i.label || i.key.replace(/_/g, ' ')
            if (i.type === 'image') return <DropZone key={i.key} t={t} label={`${label}${i.required ? ' *' : ''}`} files={photos[i.key] ?? []} onFiles={(f) => setPhotos({ ...photos, [i.key]: f })} />
            if (i.type === 'choice')
              return (
                <ChoiceCards key={i.key} label={`${label}${i.required ? ' *' : ''}`} value={values[i.key] ?? ''} onChange={(v) => setValues({ ...values, [i.key]: v })} options={(i.options ?? []).map((o) => ({ value: o, label: i.option_labels?.[o] ?? o }))} />
              )
            return (
              <Field key={i.key} label={`${label}${i.required ? ' *' : ''}`}>
                {(id) => <input id={id} className="ps-input" type={i.type === 'date' ? 'date' : 'text'} maxLength={i.max ?? 60} value={values[i.key] ?? ''} onChange={(e) => setValues({ ...values, [i.key]: e.target.value })} />}
              </Field>
            )
          })}
          <MakeFlow
            ctx={ctx}
            tool="skill"
            priceTool="skill"
            options={{ slug: skill.slug }}
            blocked={missing ? t('skills.missing', { field: missing.label || missing.key }) : null}
            buildSpec={async () => {
              const inputs: Record<string, string> = { ...values }
              for (const [k, f] of Object.entries(photos)) if (f[0]) inputs[k] = (await studio.addPhoto(f[0])).photoId
              return { slug: skill.slug, inputs, title: skill.title }
            }}
          />
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Brand kit
export function BrandKitPanel({ ctx, onSaved }: { ctx: Ctx; onSaved: (suffix: string) => void }) {
  const { t, studio } = ctx
  const [kit, setKit] = useState<BrandKit>({ name: '', slogan: '', style: '', colors: [], hasLogo: false })
  const [logo, setLogo] = useState<File[]>([])
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null)
  const [suffix, setSuffix] = useState('')
  useEffect(() => {
    studio.brandkit().then((d) => { setKit(d.brandkit); setSuffix(d.suffix) }).catch(() => undefined)
  }, [studio])
  useEffect(() => {
    if (!kit.hasLogo) return setLogoUrl(null)
    let url: string | null = null
    studio.logoUrl().then((u) => { url = u; setLogoUrl(u) }).catch(() => setLogoUrl(null))
    return () => { if (url) URL.revokeObjectURL(url) }
  }, [kit.hasLogo, studio])
  const setColor = (i: number, v: string) => {
    const colors = [...kit.colors]
    colors[i] = v.toUpperCase()
    setKit({ ...kit, colors })
  }
  const save = async () => {
    setMsg(null)
    try {
      const logoPhotoId = logo[0] ? (await studio.addPhoto(logo[0])).photoId : undefined
      const d = await studio.saveBrandkit({ ...kit, colors: kit.colors.filter((c) => /^#[0-9A-F]{6}$/i.test(c)), logoPhotoId })
      setKit(d.brandkit)
      setSuffix(d.suffix)
      setLogo([])
      onSaved(d.suffix)
      setMsg({ tone: 'ok', text: t('brand.saved') })
    } catch (e) {
      const err = toStudioError(e)
      setMsg({ tone: 'warn', text: errorText(t, err.code, err.message) })
    }
  }
  return (
    <div>
      <p style={{ color: C.muted, marginTop: 0 }}>{t('brand.intro')}</p>
      <Field label={t('brand.name')}>{(id) => <input id={id} className="ps-input" maxLength={60} value={kit.name} onChange={(e) => setKit({ ...kit, name: e.target.value })} />}</Field>
      <Field label={t('brand.slogan')}>{(id) => <input id={id} className="ps-input" maxLength={120} value={kit.slogan} onChange={(e) => setKit({ ...kit, slogan: e.target.value })} />}</Field>
      <Field label={t('brand.style')} hint={t('brand.styleHint')}>{(id, h) => <input id={id} aria-describedby={h} className="ps-input" maxLength={120} value={kit.style} onChange={(e) => setKit({ ...kit, style: e.target.value })} />}</Field>
      <fieldset style={{ border: 'none', padding: 0, margin: '0 0 12px' }}>
        <legend style={{ fontWeight: 600, marginBottom: 6 }}>{t('brand.colors')}</legend>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <label key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span className="ps-sr">{t('brand.colorN', { n: i + 1 })}</span>
              <input type="color" value={kit.colors[i] ?? '#000000'} onChange={(e) => setColor(i, e.target.value)} style={{ width: 40, height: 40, border: `1px solid ${C.border}`, background: C.page }} aria-label={t('brand.colorN', { n: i + 1 })} />
            </label>
          ))}
        </div>
        <div style={{ color: C.muted, fontSize: 13, marginTop: 4 }}>{kit.colors.join(', ') || t('brand.noColors')}</div>
      </fieldset>
      <DropZone t={t} label={t('brand.logo')} files={logo} onFiles={setLogo} />
      {logoUrl && <img src={logoUrl} alt={t('brand.logoAlt')} style={{ maxHeight: 64, marginBottom: 12, background: C.light, padding: 6, borderRadius: 8 }} />}
      {suffix && (
        <div className="ps-on-light" style={{ background: C.light, color: C.onLight, padding: '8px 12px', borderRadius: 8, marginBottom: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: C.blue, textTransform: 'uppercase' }}>{t('brand.preview')}</div>
          {suffix}
        </div>
      )}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <button type="button" className="ps-btn" style={{ marginTop: 8 }} onClick={() => void save()}>
        <Save size={16} aria-hidden /> {t('brand.save')}
      </button>
    </div>
  )
}
