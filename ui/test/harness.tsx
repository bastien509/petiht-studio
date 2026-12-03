/**
 * Layout harness: renders StudioPage inside a fixed-height app shell, like a Kiro Crew
 * dashboard page, with a fake studio API: signed in, Restore open, two jobs, a gallery
 * of eight items. The fake router knows a few words only; the real routing is tested
 * in pytest (tests/test_router.py).
 */
import { createRoot } from 'react-dom/client'
import type { Creation, Job, StudioApi } from '../src/api'
import StudioPage from '../src/StudioPage'

// A stand-in picture (sky, sun, hills) for local media in the harness.
const PNG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7EC8E3"/><stop offset="1" stop-color="#FCE9B2"/></linearGradient></defs><rect width="100" height="100" fill="url(#s)"/><circle cx="72" cy="30" r="12" fill="#F5C518"/><path d="M0 75 Q25 55 50 72 T100 66 V100 H0Z" fill="#2E7D4F"/><path d="M0 88 Q30 74 60 86 T100 82 V100 H0Z" fill="#1F5C3A"/></svg>',
  )
const status = { configured: true, signedIn: true, username: 'manmanjo', baseUrl: 'https://petiht.com/apis/php', language: 'en' as const, twoFactorPending: null }
const items: Creation[] = Array.from({ length: 8 }, (_, i) => ({
  id: `cr-${String(i).padStart(16, '0')}`,
  kind: i % 3 === 0 ? 'video' : i % 3 === 1 ? 'photo' : 'episode',
  tool: 'restore',
  title: `Creation ${i + 1}`,
  prompt: '',
  createdAt: `2026-12-0${(i % 3) + 1}T10:00:00Z`,
  remoteUrl: 'https://petiht.com/content/uploads/x.png',
  hasLocal: i % 3 === 1,
  size: 100,
  mediaType: 'png',
  source: i === 4 ? 'mcp' : 'studio',
  origin: i === 7 ? 'petiht' : 'local',
}))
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
  creations: async () => ({ items, remoteError: null }),
  mediaUrl: async () => PNG,
  skills: async () => ({ skills: [], balance: 479 }),
  tnSeries: async () => ({ series: [] }),
  startJob: never, job: never, saveSettings: never, forgetKeys: never, signIn: never, twoFactor: never, signOut: never,
  addPhoto: never, keepCopy: never, deleteLocal: never, openFolder: never, saveBrandkit: never, logoUrl: never,
  tnConfig: never, tnSeriesGet: never, tnSeriesSave: never, tnCharacterSave: never, tnEpisodeNew: never, tnEpisodeSave: never,
} as unknown as StudioApi

createRoot(document.getElementById('app')!).render(<StudioPage studio={fake} initialTool="restore" pollMs={60000} />)
