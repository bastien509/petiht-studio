/**
 * Client for the Petiht Studio backend, over the host's permission-scoped client
 * (`useAppApi()`), confined to `/apps/petiht-studio/api` (app.json permissions).
 * The gateway forwards those calls to the backend as `/api/*` and signs each one.
 * The page never calls Petiht itself: media comes from the backend as bytes.
 */
import type { AppApi } from '@kirocrew/app-sdk'

export const API_BASE = '/apps/petiht-studio/api'

export type Tool = 'restore' | 'video' | 'telenovela' | 'skills' | 'brandkit' | 'plan' | 'schedules' | 'archive' | 'room'
export type Lang = 'en' | 'ht' | 'fr'

export interface Status {
  configured: boolean
  /** 'account': the Petiht Studio bridge, no key (default); 'key': the direct API with a key. */
  mode?: 'account' | 'key'
  signedIn: boolean
  username: string | null
  baseUrl: string
  language: Lang
  /** The Halloween look, from Settings → Appearance (off by default: Petiht's own look). */
  halloween?: boolean
  twoFactorPending: { method: string } | null
  twoFactor?: { method: string; message: string }
  /** A local demo Petiht (loopback address): the page shows the DEMO banner. */
  demo?: boolean
  /** A new account waits for the code Petiht emailed. */
  activationPending?: boolean
  /** Answers of sign-up and activation. */
  activation?: { needed: boolean }
  welcome?: boolean
  resent?: boolean
}

/** What the Create account form sends (spec registration). */
export interface SignUpForm {
  username: string
  email: string
  password: string
  passwordConfirm: string
  firstName: string
  lastName: string
  terms: boolean
}

export interface RouteResult {
  tool: Tool | null
  hints: { duration?: number; resolution?: string; aspect?: string; days?: string[]; time?: string }
  matched: string[]
}

export interface Photo {
  photoId: string
  name: string
  size: number
  type: string
}

export interface Quote {
  tool: string
  credits: number
  usd: number | null
  count: number
  source: string
  maxWords?: number
  balance?: number | null
}

export interface BatchItem {
  photoId: string
  name: string
  state: string
  error?: { code: string; message: string }
}

export interface Job {
  id: string
  tool: string
  state: string
  step: string
  createdAt: string
  updatedAt: string
  price: { credits: number; usd: number | null; count?: number } | null
  charged: number | null
  error: { code: string; message: string; extra?: Record<string, unknown> } | null
  creationIds: string[]
  result: Record<string, unknown> | null
  batch: { total: number; done: number; failed: number; items: BatchItem[] } | null
  warnings: string[] | null
  owner: string
  spec: Record<string, unknown>
  active: boolean
}

export interface Creation {
  id: string
  kind: 'photo' | 'video' | 'episode'
  tool: string | null
  title: string
  prompt: string
  createdAt: string
  remoteUrl: string | null
  hasLocal: boolean
  size: number | null
  mediaType: string | null
  source: string
  origin: 'local' | 'petiht'
}

export interface BrandKit {
  name: string
  slogan: string
  style: string
  colors: string[]
  hasLogo: boolean
}

export interface SkillInput {
  key: string
  type: 'image' | 'text' | 'choice' | 'date'
  required: boolean
  max?: number
  options?: string[]
  option_labels?: Record<string, string>
  label?: string
  default?: string
}

export interface Skill {
  slug: string
  title: string
  subtitle: string
  cost_credits: number
  inputs: SkillInput[]
}

export interface Series {
  id: number
  title: string
  setting: string
  episode_count?: number
  character_count?: number
}

export interface Character {
  id: number
  name: string
  tag: string
  photo_url: string
  description: string
  voice: string
  personality: string
}

export interface Episode {
  id: number
  series_id: number
  number: number
  status: string
  idea: string
  title: string
  scene: string
  lines: { tag: string; line: string }[]
  video_url: string
  error_message: string
}

export interface PlanItem {
  n: number
  tool: 'photo' | 'video'
  prompt: string
  captionHt: string
  caption: string
  day: string
  duration?: number
  aspect: string
  resolution?: string
  tier?: string
  status: 'planned' | 'making' | 'done' | 'failed'
  jobId: string | null
  draftId: string | null
  error: { code: string; message: string } | null
}

export interface Plan {
  id: string
  title: string
  request: string
  status: string
  createdAt: string
  confirmedTotal: number | null
  items: PlanItem[]
}

export interface PlanQuote {
  planId: string
  items: { n: number; tool: string; credits: number; usd: number | null }[]
  count: number
  total: number
  label: string
}

export interface Draft {
  id: string
  creationId: string
  kind: 'photo' | 'video' | 'episode'
  title: string
  caption: string
  privacy: string
  status: 'draft' | 'posting' | 'posted' | 'failed' | 'check'
  previewed: boolean
  postable: boolean
  postUrl: string | null
  createdAt: string
  source: { type?: string; id?: string }
  error: { code: string; message: string } | null
}

/** Scheduled drops: what the page sends to make a schedule. */
export interface ScheduleInput {
  name: string
  tool: 'photo' | 'video'
  prompt: string
  captionHt: string
  caption: string
  useBrandKit: boolean
  days: string[]
  time: string
  tz: string
  duration?: number
  aspect: string
  capRun: number
  capWeek: number
  autoPost: boolean
}

export interface ScheduleRun {
  id: string
  slot: string | null
  at: string
  trigger: 'cron' | 'now'
  state: 'starting' | 'capped' | 'missed' | 'failed' | 'making' | 'drafted' | 'posting' | 'posted' | 'post-failed' | 'unknown'
  price: number | null
  counted: boolean
  draftId: string | null
  postUrl: string | null
  error: { code: string; message: string } | null
  note: { title: string; text: string } | null
}

export interface Schedule extends ScheduleInput {
  id: string
  paused: boolean
  confirmedPrice: number
  createdAt: string
  nextRun: string | null
  spentWeek: number
  spentLabel: string
  runs: ScheduleRun[]
  lastRun: ScheduleRun | null
}

/** Family Archive */
export interface ArchiveItem {
  n: number
  name: string
  relPath: string
  folder: string
  year: number | null
  aspect: string
  state: 'waiting' | 'working' | 'done' | 'failed' | 'unknown'
  creationId: string | null
  error: { code: string; message: string } | null
}

export interface Archive {
  id: string
  name: string
  groupBy: 'folder' | 'date'
  status: 'new' | 'running' | 'stopping' | 'stopped' | 'price-changed' | 'done' | 'partly-done'
  unit: number | null
  confirmedTotal: number | null
  reason: { code: string; message: string } | null
  createdAt: string
  items: ArchiveItem[]
  counts: { waiting: number; working: number; done: number; failed: number; unknown: number; total: number }
  albums: { name: string; items: number[] }[]
  memory: { jobId: string; items: number[] } | null
  share: { savedAt: string; count: number; title: string; artifact: { slug: string; name: string } | null; artifactError: { code: string; message: string } | null } | null
}

export interface ArchiveQuote {
  count: number
  unit: number
  total: number
  label: string
}

/** Writers' Room */
export interface RoomCharacter {
  name: string
  tag: string
  description: string
  voice: string
  personality: string
  leavesAfter: number | null
}

export interface RoomOutline {
  n: number
  title: string
  arc: string
  idea: string
  status: 'outline' | 'writing' | 'written' | 'queued' | 'making' | 'done' | 'failed' | 'unknown'
  scene: string
  lines: { tag: string; line: string }[]
  creationId: string | null
  error: { code: string; message: string } | null
}

export interface Room {
  id: string
  seriesId: number
  title: string
  duration: number
  resolution: string
  aspect: string
  bible: { logline: string; setting: string; rules: string[]; characters: RoomCharacter[] }
  outlines: RoomOutline[]
  season: { status: 'idle' | 'running' | 'stopped' | 'price-changed' | 'done' | 'partly-done'; unit: number | null; confirmedTotal: number | null; reason: { code: string; message: string } | null }
}

export interface RoomIssue {
  code: string
  n: number | null
  tag?: string
  words?: number
  max?: number
  text: string
}

export class StudioError extends Error {
  readonly code: string
  readonly extra: Record<string, unknown>
  constructor(code: string, message: string, extra: Record<string, unknown> = {}) {
    super(message)
    this.code = code
    this.extra = extra
  }
}

/** The backend's `{error, code, extra}` from a refusal, whatever shape the host gives it in. */
export function toStudioError(e: unknown): StudioError {
  if (e instanceof StudioError) return e
  const body = (e as { body?: unknown })?.body
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body) as { error?: string; code?: string; extra?: Record<string, unknown> }
      return new StudioError(parsed.code ?? 'ERROR', parsed.error ?? body.slice(0, 200), parsed.extra ?? {})
    } catch {
      return new StudioError('ERROR', body.slice(0, 200))
    }
  }
  if (e instanceof TypeError) return new StudioError('BACKEND_UNREACHABLE', e.message)
  return new StudioError('ERROR', e instanceof Error ? e.message : String(e))
}

function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',', 2)[1] ?? '')
    r.onerror = () => reject(r.error)
    r.readAsDataURL(file)
  })
}

export type PortalTarget = 'credits' | 'pro' | 'topup' | 'dashboard'

export function studioApi(api: AppApi) {
  const post = async <T,>(path: string, body: unknown): Promise<T> => {
    try {
      return await api.request<T>(`${API_BASE}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
    } catch (e) {
      throw toStudioError(e)
    }
  }
  const get = async <T,>(path: string): Promise<T> => {
    try {
      return await api.get<T>(`${API_BASE}${path}`)
    } catch (e) {
      throw toStudioError(e)
    }
  }
  /**
   * Media bytes through the SDK's signed `raw()` (published AppApi; HTTP errors throw
   * AppApiError with the body). A 202 counts as success for fetch, so it is checked
   * here: the backend is still fetching the file from Petiht (MEDIA_PREPARING).
   */
  const blobUrl = async (path: string, signal?: AbortSignal): Promise<string> => {
    try {
      const res = api.raw ? await api.raw(`${API_BASE}${path}`, { signal }) : await fetch(`${API_BASE}${path}`, { credentials: 'same-origin', signal })
      if (res.status === 202) {
        await res.body?.cancel()
        throw new StudioError('MEDIA_PREPARING', 'still fetching from Petiht')
      }
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { body: await res.text() })
      return URL.createObjectURL(await res.blob())
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') throw e
      throw toStudioError(e)
    }
  }
  return {
    status: () => get<Status>('/status'),
    saveSettings: (s: { baseUrl?: string; apiKey?: string; apiSecret?: string; language?: Lang; useAccount?: boolean; halloween?: boolean }) => post<Status>('/settings', s),
    forgetKeys: () => post<Status>('/settings/forget-keys', {}),
    signIn: (usernameEmail: string, password: string) => post<Status>('/signin', { usernameEmail, password }),
    twoFactor: (code: string) => post<Status>('/signin/two-factor', { code }),
    signOut: () => post<Status>('/signout', {}),
    signUp: (f: SignUpForm) => post<Status>('/signup', f),
    activate: (code: string) => post<Status>('/signup/activate', { code }),
    resendActivation: () => post<Status>('/signup/resend', {}),
    credits: () => get<{ credits?: number | null; videoCredits: number | null; username: string | null }>('/credits'),
    // Buy on Petiht's site (spec petiht-portal): the backend opens a one-time link in the browser and never returns it.
    portal: (to: PortalTarget) => post<{ opened: boolean; demo?: boolean; target: PortalTarget }>('/portal', { to }),
    accountPlan: () => get<{ isPro: boolean; packageName: string | null }>('/account/plan'),
    route: (text: string) => post<RouteResult>('/route', { text }),
    addPhoto: async (file: File) => post<Photo>('/photos', { name: file.name, dataBase64: await fileToBase64(file) }),
    quote: (tool: string, options: Record<string, unknown> = {}, count = 1) => post<Quote>('/quote', { tool, options, count }),
    startJob: (tool: string, spec: Record<string, unknown>, confirmPrice: number | null) =>
      post<{ job: Job }>('/jobs', { tool, spec, confirmPrice }),
    job: (id: string) => get<{ job: Job }>(`/jobs/${encodeURIComponent(id)}`),
    jobs: () => get<{ jobs: Job[] }>('/jobs'),
    creations: (filter: string) => get<{ items: Creation[]; remoteError: string | null }>(`/creations?filter=${encodeURIComponent(filter)}`),
    /** A small preview (JPEG thumbnail, or a video's poster) of a local or Petiht gallery item. */
    thumbUrl: (id: string, signal?: AbortSignal) => blobUrl(`/media/${encodeURIComponent(id)}/thumb`, signal),
    /** The full photo or video, local or cached from Petiht by the backend. */
    fullUrl: (id: string, signal?: AbortSignal) => blobUrl(`/media/${encodeURIComponent(id)}/full`, signal),
    keepCopy: (id: string) => post<{ item: Creation }>(`/creations/${encodeURIComponent(id)}/download`, {}),
    deleteLocal: (id: string) => post<{ item: Creation }>(`/creations/${encodeURIComponent(id)}/delete-local`, {}),
    openFolder: (id?: string) => post<{ opened: boolean }>('/creations/open-folder', id ? { id } : {}),
    brandkit: () => get<{ brandkit: BrandKit; suffix: string }>('/brandkit'),
    saveBrandkit: (b: Partial<BrandKit> & { logoPhotoId?: string; removeLogo?: boolean }) =>
      post<{ brandkit: BrandKit; suffix: string }>('/brandkit', b),
    logoUrl: () => blobUrl('/brandkit/logo'),
    /** A cast photo or episode video Petiht returned, fetched and cached by the backend (never loaded directly). */
    urlMedia: (url: string, which: 'thumb' | 'full', signal?: AbortSignal) =>
      blobUrl(`/media-url/${which}?u=${encodeURIComponent(url)}`, signal),
    skills: () => get<{ skills: Skill[]; balance: number | null }>('/skills'),
    // Content Crew
    createPlan: (b: { request?: string; items?: unknown[]; title?: string }) => post<{ plan: Plan }>('/plans', b),
    plans: () => get<{ plans: { id: string; title: string; status: string; count: number; createdAt: string }[] }>('/plans'),
    plan: (id: string) => get<{ plan: Plan }>(`/plans/${encodeURIComponent(id)}`),
    updatePlanItem: (id: string, n: number, fields: Partial<PlanItem>) => post<{ plan: Plan }>(`/plans/${encodeURIComponent(id)}/items/${n}`, fields),
    removePlanItem: (id: string, n: number) => post<{ plan: Plan }>(`/plans/${encodeURIComponent(id)}/items/${n}/remove`, {}),
    quotePlan: (id: string) => post<PlanQuote>(`/plans/${encodeURIComponent(id)}/quote`, {}),
    makePlan: (id: string, confirmTotal: number) => post<{ plan: Plan }>(`/plans/${encodeURIComponent(id)}/make`, { confirmTotal }),
    drafts: () => get<{ drafts: Draft[] }>('/drafts'),
    editDraft: (id: string, caption: string) => post<{ draft: Draft }>(`/drafts/${encodeURIComponent(id)}`, { caption }),
    previewDraft: (id: string) => post<{ draft: Draft }>(`/drafts/${encodeURIComponent(id)}/preview`, {}),
    postDraft: (id: string) => post<{ draft: Draft }>(`/drafts/${encodeURIComponent(id)}/post`, { confirm: true }),
    deleteDraft: (id: string) => post<{ id: string; deleted: boolean }>(`/drafts/${encodeURIComponent(id)}/delete`, {}),
    // Family Archive
    archives: () => get<{ archives: { id: string; name: string; status: string; createdAt: string; counts: Archive['counts'] }[] }>('/archives'),
    archive: (id: string) => get<{ archive: Archive }>(`/archives/${encodeURIComponent(id)}`),
    createArchive: (b: { name: string; groupBy: 'folder' | 'date'; items: { photoId: string; relPath: string; lastModified: number; aspect?: string }[] }) =>
      post<{ archive: Archive }>('/archives', b),
    groupArchive: (id: string, groupBy: 'folder' | 'date') => post<{ archive: Archive }>(`/archives/${encodeURIComponent(id)}/group`, { groupBy }),
    quoteArchive: (id: string) => post<ArchiveQuote>(`/archives/${encodeURIComponent(id)}/quote`, {}),
    startArchive: (id: string, confirmTotal: number) => post<{ archive: Archive }>(`/archives/${encodeURIComponent(id)}/start`, { confirmTotal }),
    stopArchive: (id: string) => post<{ archive: Archive }>(`/archives/${encodeURIComponent(id)}/stop`, {}),
    retryQuoteArchive: (id: string) => post<ArchiveQuote>(`/archives/${encodeURIComponent(id)}/retry/quote`, {}),
    retryArchive: (id: string, confirmTotal: number) => post<{ archive: Archive }>(`/archives/${encodeURIComponent(id)}/retry`, { confirmTotal }),
    deleteArchive: (id: string) => post<{ id: string; deleted: boolean }>(`/archives/${encodeURIComponent(id)}/delete`, {}),
    beforeUrl: (id: string, n: number, signal?: AbortSignal) => blobUrl(`/archives/${encodeURIComponent(id)}/items/${n}/before`, signal),
    memoryQuote: (id: string, items: number[]) => post<{ credits: number; usd: number | null; source: string }>(`/archives/${encodeURIComponent(id)}/memory/quote`, { items }),
    makeMemory: (id: string, items: number[], confirmPrice: number) => post<{ job: Job }>(`/archives/${encodeURIComponent(id)}/memory`, { items, confirmPrice }),
    shareArchive: (id: string, b: { title: string; intro: string; items: { n: number; caption: string }[] }) =>
      post<{ share: NonNullable<Archive['share']> }>(`/archives/${encodeURIComponent(id)}/share`, b),
    shareFileUrl: (id: string) => blobUrl(`/archives/${encodeURIComponent(id)}/share/file`),
    // Writers' Room
    rooms: () => get<{ rooms: { id: string; title: string; seriesId: number; written: number; season: string }[] }>('/rooms'),
    room: (id: string) => get<{ room: Room }>(`/rooms/${encodeURIComponent(id)}`),
    createRoom: (seriesId: number, duration: number, resolution: string) => post<{ room: Room }>('/rooms', { seriesId, duration, resolution }),
    saveBible: (id: string, b: Partial<Room['bible']> & { title?: string }) => post<{ room: Room }>(`/rooms/${encodeURIComponent(id)}/bible`, b),
    saveOutline: (id: string, n: number, f: Partial<Pick<RoomOutline, 'title' | 'arc' | 'idea' | 'scene' | 'lines'>>) =>
      post<{ room: Room }>(`/rooms/${encodeURIComponent(id)}/outlines/${n}`, f),
    checkRoom: (id: string) => post<{ issues: RoomIssue[]; skipped: string[]; wordBudget: number | null }>(`/rooms/${encodeURIComponent(id)}/check`, {}),
    writeRoom: (id: string, episodes?: number[]) => post<{ room: Room }>(`/rooms/${encodeURIComponent(id)}/write`, episodes ? { episodes } : {}),
    quoteSeason: (id: string) => post<ArchiveQuote>(`/rooms/${encodeURIComponent(id)}/season/quote`, {}),
    makeSeason: (id: string, confirmTotal: number) => post<{ room: Room }>(`/rooms/${encodeURIComponent(id)}/season/make`, { confirmTotal }),
    stopSeason: (id: string) => post<{ room: Room }>(`/rooms/${encodeURIComponent(id)}/season/stop`, {}),
    seasonPage: (id: string, b: { title: string; parts: string[] }) =>
      post<{ page: { title: string; parts: string[]; artifact: { slug: string; name: string } | null; artifactError: { code: string; message: string } | null } }>(
        `/rooms/${encodeURIComponent(id)}/page`, b),
    seasonPageUrl: (id: string) => blobUrl(`/rooms/${encodeURIComponent(id)}/page/file`),
    // Scheduled drops
    schedules: () => get<{ schedules: Schedule[]; lastCheck: string | null; spentLabel: string }>('/schedules'),
    quoteSchedule: (schedule: Partial<ScheduleInput>) => post<{ credits: number; usd: number | null; source: string }>('/schedules/quote', { schedule }),
    createSchedule: (schedule: ScheduleInput, confirmPrice: number) => post<{ schedule: Schedule }>('/schedules', { schedule, confirmPrice }),
    updateSchedule: (id: string, changes: { paused?: boolean; autoPost?: boolean }) =>
      post<{ schedule: Schedule }>(`/schedules/${encodeURIComponent(id)}`, { changes }),
    quoteSavedSchedule: (id: string) => post<{ credits: number; usd: number | null; source: string }>(`/schedules/${encodeURIComponent(id)}/quote`, {}),
    runSchedule: (id: string, confirmPrice: number) => post<{ schedule: Schedule }>(`/schedules/${encodeURIComponent(id)}/run`, { confirmPrice }),
    deleteSchedule: (id: string) => post<{ id: string; deleted: boolean }>(`/schedules/${encodeURIComponent(id)}/delete`, {}),
    tnConfig: () => get<{ durations: number[]; default_duration: number; max_speech_words_by_duration: Record<string, number> }>(
      '/telenovela/config',
    ),
    tnSeries: () => get<{ series: Series[] }>('/telenovela/series'),
    tnSeriesGet: (id: number) => post<{ series: Series; characters: Character[]; episodes: Episode[] }>('/telenovela/series-get', { id }),
    tnSeriesSave: (title: string, setting: string, id?: number) => post<{ series: Series }>('/telenovela/series-save', id ? { id, title, setting } : { title, setting }),
    tnSeriesDelete: (id: number) => post<{ deleted: boolean }>('/telenovela/series-delete', { id }),
    tnCharacterDelete: (id: number) => post<{ deleted: boolean }>('/telenovela/character-delete', { id }),
    tnCharacterSave: (c: { id?: number; seriesId: number; name: string; photoUrl: string; description: string; voice: string; personality: string }) =>
      post<{ character: Character }>('/telenovela/character-save', c),
    tnEpisodeNew: (seriesId: number) => post<{ episode: Episode }>('/telenovela/episode-new', { seriesId }),
    tnEpisodeSave: (e: { id: number; idea?: string; scene?: string; lines?: Episode['lines'] }) =>
      post<{ episode: Episode }>('/telenovela/episode-save', e),
  }
}

export type StudioApi = ReturnType<typeof studioApi>

/** Wait for a job to finish, calling onUpdate on each poll. */
export async function waitJob(studio: StudioApi, id: string, onUpdate?: (j: Job) => void, everyMs = 1500): Promise<Job> {
  for (;;) {
    const { job } = await studio.job(id)
    onUpdate?.(job)
    if (!job.active) return job
    await new Promise((r) => setTimeout(r, everyMs))
  }
}
