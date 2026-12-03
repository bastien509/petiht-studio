/**
 * Layout harness: renders StudioPage inside a fixed-height app shell, like a Kiro Crew
 * dashboard page, with a fake studio API: signed in, Restore open, two jobs, a gallery
 * of eight items. The fake router knows a few words only; the real routing is tested
 * in pytest (tests/test_router.py).
 */
import { createRoot } from 'react-dom/client'
import { StudioError, type Creation, type Job, type StudioApi } from '../src/api'
import StudioPage from '../src/StudioPage'

// Stand-in pictures (sky, sun, hills) for media in the harness; each item gets its own sky.
const SKIES = [['#7EC8E3', '#FCE9B2'], ['#F7B267', '#FCE9B2'], ['#6FB1FC', '#E8F1FF'], ['#9AD1D4', '#FFF4D6'], ['#FFD6A5', '#FFF1E0'], ['#A0E7E5', '#FBE7C6'], ['#B5EAD7', '#FFFFD1'], ['#FFC09F', '#FFEE93']]
const picture = (i: number, w = 100, h = 100) =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${SKIES[i % 8]![0]}"/><stop offset="1" stop-color="${SKIES[i % 8]![1]}"/></linearGradient></defs><rect width="100" height="100" fill="url(#s)"/><circle cx="${30 + (i * 9) % 50}" cy="30" r="12" fill="#F5C518"/><path d="M0 75 Q25 ${52 + i} 50 72 T100 66 V100 H0Z" fill="#2E7D4F"/><path d="M0 88 Q30 74 60 86 T100 82 V100 H0Z" fill="#1F5C3A"/></svg>`,
  )
const status = { configured: true, signedIn: true, username: 'manmanjo', baseUrl: 'https://petiht.com/apis/php', language: 'en' as const, twoFactorPending: null }
// 0 photo · 1 video (no poster) · 2 episode · 3 photo (still downloading twice) · 4 photo by an agent
// 5 video · 6 Petiht video · 7 Petiht skill picture
const KINDS: Creation['kind'][] = ['photo', 'video', 'episode', 'photo', 'photo', 'video', 'video', 'photo']
const items: Creation[] = KINDS.map((kind, i) => ({
  id: i < 6 ? `cr-${String(i).padStart(16, '0')}` : i === 6 ? 'pp-41' : 'sk-9-0',
  kind,
  tool: 'restore',
  title: ['Grann ak Granpè', 'Boutik Lakay', 'Episode 1 · Lakay Grann', 'Old school photo', 'Studio portrait', 'Market video', 'Petiht video', 'Suit photoshoot'][i]!,
  prompt: i === 5 ? 'The market in Jacmel in the morning' : '',
  createdAt: `2026-12-0${(i % 3) + 1}T10:00:00Z`,
  remoteUrl: 'https://petiht.com/content/uploads/x.png',
  hasLocal: i < 6,
  size: 100,
  mediaType: kind === 'photo' ? 'jpg' : 'mp4',
  source: i === 4 ? 'mcp' : i >= 6 ? 'petiht' : 'studio',
  origin: i >= 6 ? 'petiht' : 'local',
}))
const calls = ((window as unknown as { __media: Record<string, number> }).__media = {} as Record<string, number>)
const thumbUrl = async (id: string) => {
  calls[`thumb:${id}`] = (calls[`thumb:${id}`] ?? 0) + 1
  const i = items.findIndex((x) => x.id === id)
  if (i === 1) throw new StudioError('NO_POSTER', 'No picture for this video yet.')
  if (i === 3 && calls[`thumb:${id}`]! <= 2) throw new StudioError('MEDIA_PREPARING', 'still fetching')
  return picture(i)
}
const fullUrl = async (id: string) => {
  calls[`full:${id}`] = (calls[`full:${id}`] ?? 0) + 1
  const i = items.findIndex((x) => x.id === id)
  return items[i]!.kind === 'photo' ? picture(i, 1200, 900) : 'data:video/mp4;base64,AAAAGGZ0eXBtcDQy'
}
const job = (over: Partial<Job>): Job => ({
  id: 'job-1', tool: 'restore', state: 'polling', step: 'making', createdAt: '', updatedAt: '', price: { credits: 21, usd: 0.21 },
  charged: null, error: null, creationIds: [], result: null, batch: null, warnings: null, owner: 'server', spec: {}, active: true, ...over,
})
const jobs = [
  job({}),
  job({ id: 'job-2', tool: 'batch_restore', state: 'partly-done', active: false, price: { credits: 21, usd: 0.21, count: 3 },
    batch: { total: 3, done: 2, failed: 1, items: [{ photoId: 'a', name: 'grann.jpg', state: 'failed', error: { code: 'GENERATION_FAILED', message: '' } }] } }),
]
const never = () => new Promise<never>(() => {})
const route = async (text: string) => {
  const s = text.toLowerCase()
  const tool = /vid(e|é)o|videyo/.test(s) ? 'video' : /restor|repare/.test(s) ? 'restore' : null
  const m = s.match(/\b(5|8|10|15) ?(s|second|seconds|secondes|segonn)\b/)
  return { tool, hints: m ? { duration: Number(m[1]) } : {}, matched: [] } as Awaited<ReturnType<StudioApi['route']>>
}

const fake = {
  status: async () => status,
  credits: async () => ({ videoCredits: 479, username: 'manmanjo' }),
  jobs: async () => ({ jobs }),
  brandkit: async () => ({ brandkit: { name: 'Boutik Lakay', slogan: 'Bèl kalite', style: 'bright', colors: ['#00209F', '#F5C518'], hasLogo: false }, suffix: 'Brand: Boutik Lakay.' }),
  route,
  quote: async (tool: string, _o: unknown, count = 1) => ({ tool, credits: tool === 'restore' ? 21 : 57, usd: tool === 'restore' ? 0.21 : null, count, source: 'fake' }),
  creations: async () => {
    calls.creations = (calls.creations ?? 0) + 1
    return { items, remoteError: null }
  },
  thumbUrl,
  fullUrl,
  openFolder: async () => {
    calls.openFolder = (calls.openFolder ?? 0) + 1
    return { opened: true }
  },
  skills: async () => ({ skills: [], balance: 479 }),
  tnSeries: async () => ({ series: [] }),
  startJob: never, job: never, saveSettings: never, forgetKeys: never, signIn: never, twoFactor: never, signOut: never,
  addPhoto: never, keepCopy: never, deleteLocal: never, saveBrandkit: never, logoUrl: never,
  tnConfig: never, tnSeriesGet: never, tnSeriesSave: never, tnCharacterSave: never, tnEpisodeNew: never, tnEpisodeSave: never,
} as unknown as StudioApi

// pollMs 900: the active job makes the page poll; the test checks the gallery does not reload with it.
createRoot(document.getElementById('app')!).render(<StudioPage studio={fake} initialTool="restore" pollMs={900} mediaRetryMs={150} />)
