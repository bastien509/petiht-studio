/**
 * Layout harness: renders StudioPage inside a fixed-height app shell, like a Kiro Crew
 * dashboard page, with a fake studio API: signed in, Restore open, two jobs, a gallery
 * of eight items. The fake router knows a few words only; the real routing is tested
 * in pytest (tests/test_router.py).
 */
import { createRoot } from 'react-dom/client'
import { StudioError, type Archive, type SignUpForm, type Status, type ArchiveItem, type Creation, type Draft, type Room, type RoomOutline, type Job, type Plan, type PlanItem, type PlanQuote, type Schedule, type ScheduleInput, type ScheduleRun, type StudioApi } from '../src/api'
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
  // Spec petiht-portal: a video that Petiht refused for lack of credits shows the buy buttons in its message.
  job({ id: 'job-3', tool: 'video', state: 'failed', active: false, price: { credits: 57, usd: null }, error: { code: 'NOT_ENOUGH_CREDITS', message: 'Not enough video credits' } }),
]
// Buy on Petiht's site (spec petiht-portal): window.__portal records the opened targets; the test sets
// credits / pro as if the user bought them in the browser, and fail to make the next opening fail.
const prec = ((window as unknown as { __portal: { opened: string[]; credits: number; pro: boolean; fail: string | null } }).__portal =
  { opened: [], credits: 479, pro: false, fail: null })
const portalApi = {
  portal: async (to: string) => {
    await new Promise((r) => setTimeout(r, 200))
    if (prec.fail) { const code = prec.fail; prec.fail = null; throw new StudioError(code, 'Too many tries. Wait a few minutes.') }
    prec.opened.push(to)
    return { opened: true, target: to }
  },
  accountPlan: async () => ({ isPro: prec.pro, packageName: prec.pro ? 'Pro Monthly' : null }),
}
const never = () => new Promise<never>(() => {})
const SERIES = { id: 3, title: 'Lakay Grann', setting: 'A family lakou in Jacmel, today', character_count: 2, episode_count: 2 }
const CAST = [
  { id: 11, name: 'Grann', tag: '@Grann', photo_url: 'https://petiht.com/content/uploads/petiht_pro/grann.png', description: 'A woman in her sixties, short grey hair, blue dress', voice: 'warm, slow', personality: 'strict but loving' },
  { id: 12, name: 'Ti Jan', tag: '@TiJan', photo_url: 'https://petiht.com/content/uploads/petiht_pro/tijan.png', description: 'A boy of ten in a school uniform', voice: 'quick', personality: 'cheeky' },
]
const EPISODES = [
  { id: 21, series_id: 3, number: 1, status: 'done', idea: '', title: 'Ti Jan an reta', scene: 'The lakou at noon.', lines: [], video_url: 'https://petiht.com/content/uploads/petiht_pro/ep1.mp4', error_message: '' },
  { id: 22, series_id: 3, number: 2, status: 'draft', idea: '', title: '', scene: '', lines: [], video_url: '', error_message: '' },
]
// Content Crew: a plan of 3 photos (8 credits each) and 2 videos (57 each), and two drafts.
// window.__plan records what the page sent: the total it confirmed, previews and posts.
const record = ((window as unknown as { __plan: Record<string, unknown[]> }).__plan = { make: [], preview: [], post: [], edit: [] } as Record<string, unknown[]>)
const planItem = (n: number, tool: 'photo' | 'video', day: string): PlanItem => ({
  n, tool, day, prompt: tool === 'photo' ? `Bright product photo for Boutik Lakay, item ${n + 1}` : `A short promo video of Boutik Lakay, part ${n - 2}`,
  captionHt: 'Vin wè nou nan Boutik Lakay!', caption: 'Come see us at Boutik Lakay!', duration: tool === 'video' ? 10 : undefined,
  aspect: tool === 'photo' ? '1:1' : '9:16', status: 'planned', jobId: null, draftId: null, error: null,
})
let thePlan: Plan = {
  id: 'pl-0000000000000001', title: 'Boutik Lakay · week', request: '', status: 'planned', createdAt: '', confirmedTotal: null,
  items: [planItem(0, 'photo', 'mon'), planItem(1, 'photo', 'wed'), planItem(2, 'photo', 'fri'), planItem(3, 'video', 'tue'), planItem(4, 'video', 'sat')],
}
const quotePlan = async () => {
  const items = thePlan.items.filter((i) => i.status === 'planned').map((i) => ({ n: i.n, tool: i.tool, credits: i.tool === 'photo' ? 8 : 57, usd: null }))
  return { planId: thePlan.id, items, count: items.length, total: items.reduce((s, i) => s + i.credits, 0), label: "Sum of Petiht's prices" } as PlanQuote
}
let drafts: Draft[] = [
  { id: 'dr-0000000000000001', creationId: 'cr-0000000000000000', kind: 'photo', title: 'Boutik Lakay · Monday', caption: 'Vin wè nou nan Boutik Lakay!\nCome see us at Boutik Lakay!', privacy: 'public', status: 'draft', previewed: false, postable: true, postUrl: null, createdAt: '', source: {}, error: null },
  { id: 'dr-0000000000000002', creationId: 'cr-0000000000000005', kind: 'video', title: 'Market video', caption: 'Mache Jakmel', privacy: 'public', status: 'posted', previewed: true, postable: true, postUrl: 'https://petiht.com/posts/77', createdAt: '', source: {}, error: null },
]
const setDraft = (id: string, over: Partial<Draft>) => {
  drafts = drafts.map((d) => (d.id === id ? { ...d, ...over } : d))
  return { draft: drafts.find((d) => d.id === id)! }
}
const contentCrew = {
  createPlan: async (b: { request?: string }) => ((thePlan = { ...thePlan, request: b.request ?? '' }), { plan: thePlan }),
  plans: async () => ({ plans: [] }),
  plan: async () => ({ plan: thePlan }),
  updatePlanItem: async (_id: string, n: number, f: Partial<PlanItem>) => ((thePlan = { ...thePlan, items: thePlan.items.map((i) => (i.n === n ? { ...i, ...f } : i)) }), { plan: thePlan }),
  removePlanItem: async (_id: string, n: number) => ((thePlan = { ...thePlan, items: thePlan.items.filter((i) => i.n !== n) }), { plan: thePlan }),
  quotePlan,
  makePlan: async (_id: string, confirmTotal: number) => {
    record.make!.push(confirmTotal)
    thePlan = { ...thePlan, status: 'making', confirmedTotal: confirmTotal, items: thePlan.items.map((i) => ({ ...i, status: 'making' as const })) }
    return { plan: thePlan }
  },
  drafts: async () => ({ drafts }),
  // The preview answer takes a moment, so the test can see Post disabled until it is recorded.
  previewDraft: async (id: string) => (record.preview!.push(id), await new Promise((r) => setTimeout(r, 700)), setDraft(id, { previewed: true })),
  editDraft: async (id: string, caption: string) => (record.edit!.push(caption), setDraft(id, { caption, previewed: false })),
  postDraft: async (id: string) => (record.post!.push(id), setDraft(id, { status: 'posted', postUrl: 'https://petiht.com/posts/78' })),
  deleteDraft: never,
}

// Scheduled drops: one saved schedule whose last run a cap stopped; window.__sched records
// every create (with its confirmed price), pause, Run now and delete.
const srec = ((window as unknown as { __sched: Record<string, unknown[]> }).__sched = { create: [], update: [], quote: [], run: [], del: [] } as Record<string, unknown[]>)
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString().replace(/\.\d+Z$/, 'Z')
/** The next time this weekday (0 = Sunday) and hour come, in the browser's time zone, as the backend computes it. */
const nextAt = (weekday: number, hour: number) => {
  const d = new Date()
  d.setHours(hour, 0, 0, 0)
  while (d.getDay() !== weekday || d.getTime() <= Date.now()) d.setDate(d.getDate() + 1)
  return d.toISOString()
}
let schedules: Schedule[] = [
  {
    id: 'sc-0000000000000001', name: 'Friday photo', tool: 'photo', prompt: "Today's special at {brand}", captionHt: '', caption: '', useBrandKit: true,
    days: ['fri'], time: '17:00', tz: 'America/Port-au-Prince', aspect: '1:1', capRun: 8, capWeek: 16, autoPost: false, paused: false,
    confirmedPrice: 8, createdAt: '2026-11-01T10:00:00Z', nextRun: nextAt(5, 17), spentWeek: 8, spentLabel: "Sum of Petiht's prices of this week's runs",
    runs: [], lastRun: {
      id: 'rn-0000000000000001', slot: minutesAgo(60), at: minutesAgo(60), trigger: 'cron', state: 'capped', price: 9, counted: false, draftId: null, postUrl: null,
      error: { code: 'OVER_CAP', message: '' }, note: { title: 'Petiht Studio', text: "Friday photo: not made. Petiht's price is 9 credits, above your cap of 8 per run. Nothing was spent." },
    },
  },
]
const putSchedule = (id: string, over: Partial<Schedule>) => {
  schedules = schedules.map((s) => (s.id === id ? { ...s, ...over } : s))
  return { schedule: schedules.find((s) => s.id === id)! }
}
const scheduleApi = {
  schedules: async () => ({ schedules, lastCheck: minutesAgo(10), spentLabel: "Sum of Petiht's prices of this week's runs" }),
  quoteSchedule: async (s: Partial<ScheduleInput>) => ({ credits: s.tool === 'photo' ? 8 : 57, usd: null, source: 'fake' }),
  quoteSavedSchedule: async (id: string) => (srec.quote!.push(id), { credits: schedules.find((s) => s.id === id)!.tool === 'photo' ? 8 : 57, usd: null, source: 'fake' }),
  createSchedule: async (input: ScheduleInput, confirmPrice: number) => {
    srec.create!.push({ input, confirmPrice })
    const s: Schedule = { ...input, id: 'sc-0000000000000002', paused: false, confirmedPrice: confirmPrice, createdAt: minutesAgo(0), nextRun: nextAt(1, 8),
      spentWeek: 0, spentLabel: "Sum of Petiht's prices of this week's runs", runs: [], lastRun: null }
    schedules = [...schedules, s]
    return { schedule: s }
  },
  updateSchedule: async (id: string, changes: { paused?: boolean }) => (srec.update!.push({ id, changes }), putSchedule(id, { ...changes, nextRun: changes.paused ? null : nextAt(1, 8) })),
  runSchedule: async (id: string, confirmPrice: number) => {
    srec.run!.push({ id, confirmPrice })
    const run: ScheduleRun = { id: 'rn-0000000000000002', slot: null, at: minutesAgo(0), trigger: 'now', state: 'drafted', price: confirmPrice, counted: true,
      draftId: null, postUrl: null, error: null, note: null }
    return putSchedule(id, { lastRun: run, spentWeek: confirmPrice })
  },
  deleteSchedule: async (id: string) => (srec.del!.push(id), (schedules = schedules.filter((s) => s.id !== id)), { id, deleted: true }),
}

// Family Archive: the page uploads the chosen files, makes an archive, confirms ONE total;
// window.__arch records every call. After the start, the next poll shows 2 restored and 1 failed.
const arec = ((window as unknown as { __arch: Record<string, unknown[]> }).__arch = { add: [], create: [], start: [], group: [], retry: [], memory: [], share: [] } as Record<string, unknown[]>)
const counts = (items: ArchiveItem[]) => ({
  waiting: items.filter((i) => i.state === 'waiting').length, working: items.filter((i) => i.state === 'working').length,
  done: items.filter((i) => i.state === 'done').length, failed: items.filter((i) => i.state === 'failed').length,
  unknown: items.filter((i) => i.state === 'unknown').length, total: items.length,
})
const withAlbums = (a: Archive): Archive => ({
  ...a, counts: counts(a.items),
  albums: a.groupBy === 'folder' ? [{ name: a.name, items: a.items.map((i) => i.n) }]
    : [{ name: '1962', items: [0, 1] }, { name: '', items: a.items.slice(2).map((i) => i.n) }],
})
let arch: Archive | null = null
let polls = 0
const archiveApi = {
  archives: async () => ({ archives: arch ? [{ id: arch.id, name: arch.name, status: arch.status, createdAt: '', counts: arch.counts }] : [] }),
  addPhoto: async (file: File) => (arec.add!.push(file.name), { photoId: `ph-${String(arec.add!.length).padStart(16, '0')}`, name: file.name, size: file.size, type: 'png' }),
  createArchive: async (b: { name: string; groupBy: 'folder' | 'date'; items: { photoId: string; relPath: string }[] }) => {
    arec.create!.push(b)
    arch = withAlbums({
      id: 'ar-0000000000000001', name: b.name, groupBy: b.groupBy, status: 'new', unit: null, confirmedTotal: null, reason: null, createdAt: '', memory: null, share: null,
      items: b.items.map((it, n) => ({ n, name: it.relPath.split('/').pop()!, relPath: it.relPath, folder: b.name, year: n < 2 ? 1962 : null, aspect: '4:3', state: 'waiting', creationId: null, error: null })),
      counts: { waiting: 0, working: 0, done: 0, failed: 0, unknown: 0, total: 0 }, albums: [],
    })
    return { archive: arch }
  },
  archive: async () => {
    if (arch && arch.status === 'running' && ++polls >= 1) {
      arch = withAlbums({ ...arch, status: 'partly-done', items: arch.items.map((i, n) => (n === 0 ? { ...i, state: 'done', creationId: 'cr-0000000000000000' }
        : n === 1 ? { ...i, state: 'done', creationId: 'cr-0000000000000004' } : { ...i, state: 'failed', error: { code: 'GENERATION_FAILED', message: '' } })) })
    }
    return { archive: arch! }
  },
  groupArchive: async (_id: string, groupBy: 'folder' | 'date') => (arec.group!.push(groupBy), (arch = withAlbums({ ...arch!, groupBy })), { archive: arch }),
  quoteArchive: async () => ({ count: arch!.counts.waiting, unit: 21, total: 21 * arch!.counts.waiting, label: '' }),
  startArchive: async (id: string, confirmTotal: number) => (arec.start!.push({ id, confirmTotal }), (arch = withAlbums({ ...arch!, status: 'running', confirmedTotal: confirmTotal })), { archive: arch }),
  stopArchive: never,
  retryQuoteArchive: async () => ({ count: arch!.counts.failed, unit: 21, total: 21 * arch!.counts.failed, label: '' }),
  retryArchive: async (id: string, confirmTotal: number) => (arec.retry!.push({ id, confirmTotal }), { archive: arch! }),
  deleteArchive: never,
  beforeUrl: async (_id: string, n: number) => picture(n + 3, 900, 675),
  memoryQuote: async () => ({ credits: 57, usd: null, source: 'fake' }),
  makeMemory: async (id: string, items: number[], confirmPrice: number) => (arec.memory!.push({ id, items, confirmPrice }), { job: job({ id: 'job-memory', tool: 'memory', state: 'polling', price: { credits: 57, usd: null } }) }),
  shareArchive: async (id: string, b: { title: string; items: { n: number; caption: string }[] }) => {
    arec.share!.push({ id, ...b })
    return { share: { savedAt: '', count: b.items.length, title: b.title, artifact: { slug: 'petiht-album-0000000000000001', name: b.title }, artifactError: null } }
  },
  shareFileUrl: async () => 'data:text/html,<p>album</p>',
}

// Writers' Room: a room for SERIES with 10 outlines; window.__room records creates, checks, writes, the
// season's confirmed total and the season page. Writing and making finish on the next poll.
const rrec = ((window as unknown as { __room: Record<string, unknown[]> }).__room = { create: [], check: [], write: [], make: [], page: [], outline: [] } as Record<string, unknown[]>)
const ARC = ['The world and the people', 'Trouble arrives', 'First choices', 'A secret', 'The turn', 'Consequences', 'New alliances', 'The crisis', 'The big choice', 'The ending']
let theRoom: Room | null = null
const putRoom = (r: Room) => ((theRoom = r), { room: r })
const roomApi = {
  rooms: async () => ({ rooms: theRoom ? [{ id: theRoom.id, title: theRoom.title, seriesId: 3, written: theRoom.outlines.filter((o) => o.status === 'written').length, season: theRoom.season.status }] : [] }),
  createRoom: async (seriesId: number, duration: number, resolution: string) => {
    rrec.create!.push({ seriesId, duration, resolution })
    return putRoom({
      id: 'rm-0000000000000001', seriesId, title: SERIES.title, duration, resolution, aspect: '9:16',
      bible: { logline: '', setting: SERIES.setting, rules: [], characters: CAST.map((c) => ({ name: c.name, tag: c.tag, description: c.description, voice: c.voice, personality: c.personality, leavesAfter: null })) },
      outlines: ARC.map((title, i) => ({ n: i + 1, title, arc: 'Setup: who they are and what they want.', idea: `${i % 2 ? '@TiJan' : '@Grann'} ak ${i % 2 ? '@Grann' : '@TiJan'} nan lakou a.`,
        status: 'outline', scene: '', lines: [], creationId: null, error: null })),
      season: { status: 'idle', unit: null, confirmedTotal: null, reason: null },
    })
  },
  room: async () => {
    const r = theRoom!
    if (r.outlines.some((o) => o.status === 'writing'))
      return putRoom({ ...r, outlines: r.outlines.map((o) => (o.status === 'writing' ? { ...o, status: 'written', scene: `Lakou a nan Jakmel. ${o.idea}`, lines: [{ tag: '@Grann', line: 'Ou an reta ankò!' }, { tag: '@TiJan', line: 'Padon Grann.' }] } : o)) })
    if (r.season.status === 'running')
      return putRoom({ ...r, season: { ...r.season, status: 'done' }, outlines: r.outlines.map((o) => (o.status === 'queued' ? { ...o, status: 'done' } : o)) })
    return { room: r }
  },
  saveBible: async (_id: string, b: Partial<Room['bible']>) => putRoom({ ...theRoom!, bible: { ...theRoom!.bible, ...b } }),
  saveOutline: async (_id: string, n: number, f: Partial<RoomOutline>) => (rrec.outline!.push({ n, ...f }), putRoom({ ...theRoom!, outlines: theRoom!.outlines.map((o) => (o.n === n ? { ...o, ...f } : o)) })),
  checkRoom: async () => (rrec.check!.push(1), { issues: [
    { code: 'UNKNOWN_TAG', n: 3, tag: '@Lili', text: 'Episode 3: @Lili is not in the bible.' },
    { code: 'OVER_WORD_BUDGET', n: 1, words: 30, max: 25, text: 'Episode 1: 30 spoken words; a 10 s episode takes up to 25.' },
  ], skipped: [], wordBudget: 25 }),
  writeRoom: async (_id: string, eps?: number[]) => (rrec.write!.push(eps ?? 'all'), putRoom({ ...theRoom!, outlines: theRoom!.outlines.map((o) => (!eps || eps.includes(o.n) ? { ...o, status: 'writing' } : o)) })),
  quoteSeason: async () => { const n = theRoom!.outlines.filter((o) => o.status === 'written').length; return { count: n, unit: 124, total: 124 * n, label: '' } },
  makeSeason: async (id: string, confirmTotal: number) => (rrec.make!.push({ id, confirmTotal }), putRoom({ ...theRoom!, season: { status: 'running', unit: 124, confirmedTotal: confirmTotal, reason: null },
    outlines: theRoom!.outlines.map((o) => (o.status === 'written' ? { ...o, status: 'queued' } : o)) })),
  stopSeason: never,
  seasonPage: async (id: string, b: { title: string; parts: string[] }) => (rrec.page!.push({ id, ...b }), { page: { title: b.title, parts: b.parts, artifact: { slug: 'petiht-season-1', name: b.title }, artifactError: null } }),
  seasonPageUrl: async () => 'data:text/html,<p>season</p>',
}

// Create a Petiht account (spec registration): Sign out lands on a local demo Petiht; "manmanjo" is taken;
// the new account needs the emailed code 482910. window.__signup records what the page sent (passwords as "set").
const surec = ((window as unknown as { __signup: Record<string, unknown[]> }).__signup = { signup: [], activate: [], resend: [] } as Record<string, unknown[]>)
// Settings → Appearance: the Halloween switch is saved like the backend's settings.json, here in
// localStorage, so a page reload is a restart that keeps the choice (spec halloween-theme HW12).
const HW_KEY = 'ps-harness-halloween'
const savedLook = () => localStorage.getItem(HW_KEY) === 'on'
let current: Status = { ...(status as Status), halloween: savedLook() }
const settingsApi = {
  saveSettings: async (s: { halloween?: boolean }) => {
    await new Promise((r) => setTimeout(r, 120))
    if (typeof s.halloween === 'boolean') localStorage.setItem(HW_KEY, s.halloween ? 'on' : 'off')
    current = { ...current, halloween: savedLook() }
    return current
  },
}
const signupApi = {
  signOut: async () => (current = { ...(status as Status), halloween: savedLook(), signedIn: false, username: null, demo: true, activationPending: false }),
  signUp: async (f: SignUpForm) => {
    surec.signup!.push({ ...f, password: f.password ? 'set' : '', passwordConfirm: f.passwordConfirm ? 'set' : '' })
    await new Promise((r) => setTimeout(r, 300))
    if (f.username === 'manmanjo') throw new StudioError('SIGNUP_REFUSED', 'Sorry, it looks like manmanjo belongs to an existing account', { field: 'username', reason: 'username_taken' })
    current = { ...current, activationPending: true }
    return { ...current, activation: { needed: true } }
  },
  activate: async (code: string) => {
    surec.activate!.push(code)
    if (code !== '482910') throw new StudioError('ACTIVATION_REFUSED', 'Invalid verification code', { field: 'code' })
    current = { ...(status as Status), halloween: savedLook(), signedIn: true, username: 'tijan.lakay', demo: true, activationPending: false }
    return { ...current, welcome: true }
  },
  resendActivation: async () => (surec.resend!.push(1), { ...current, resent: true }),
}

const route = async (text: string) => {
  const s = text.toLowerCase()
  if (/^every monday/.test(s)) return { tool: 'schedules', hints: { days: ['mon'], time: '08:00' }, matched: [] } as Awaited<ReturnType<StudioApi['route']>>
  const tool = /\bplan\b/.test(s) ? 'plan' : /vid(e|é)o|videyo/.test(s) ? 'video' : /restor|repare/.test(s) ? 'restore' : null
  const m = s.match(/\b(5|8|10|15) ?(s|second|seconds|secondes|segonn)\b/)
  return { tool, hints: m ? { duration: Number(m[1]) } : {}, matched: [] } as Awaited<ReturnType<StudioApi['route']>>
}

const fake = {
  status: async () => current,
  ...signupApi,
  ...settingsApi,
  credits: async () => ({ credits: prec.credits, videoCredits: prec.credits, username: 'manmanjo' }),
  ...portalApi,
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
  // Story video and Telenovela: free AI steps answer at once; paid jobs never start here.
  addPhoto: async () => ({ photoId: 'ph-1', name: 'x.png', size: 3, type: 'png' }),
  startJob: async (tool: string) => {
    if (!['story_analyze', 'tn_describe', 'tn_write'].includes(tool)) return never()
    return { job: job({ id: `job-${tool}`, tool, state: 'queued', active: true }) }
  },
  job: async (id: string) => {
    const result =
      id === 'job-story_analyze'
        ? { imageUrl: 'https://petiht.com/content/uploads/petiht_pro/street.png', scene: 'Two people talk in front of a small shop.', environment: 'A sunny street in Jacmel.', people: ['A woman in a yellow dress (left)', 'A man with a straw hat (right)'] }
        : id === 'job-tn_describe'
          ? { photoUrl: 'https://petiht.com/content/uploads/petiht_pro/grann.png', description: 'A woman in her sixties with short grey hair.' }
          : { episode: { ...EPISODES[1], scene: 'Grann waits for Ti Jan in the lakou.', lines: [{ tag: '@Grann', line: 'Ou an reta ankò!' }, { tag: '@TiJan', line: 'Padon Grann.' }] } }
    return { job: job({ id, state: 'done', active: false, result }) }
  },
  urlMedia: async (url: string, which: string) => (url.endsWith('.mp4') ? 'data:video/mp4;base64,AAAAGGZ0eXBtcDQy' : picture(url.length % 8, which === 'full' ? 900 : 200, which === 'full' ? 900 : 200)),
  tnConfig: async () => ({ durations: [5, 8, 10, 15], default_duration: 10, max_speech_words_by_duration: { '5': 12, '8': 20, '10': 25, '15': 38 } }),
  tnSeries: async () => ({ series: [SERIES] }),
  tnSeriesGet: async () => ({ series: SERIES, characters: CAST, episodes: EPISODES }),
  tnEpisodeNew: async () => ({ episode: EPISODES[1] }),
  tnEpisodeSave: async () => ({ episode: EPISODES[1] }),
  forgetKeys: never, signIn: never, twoFactor: never,
  keepCopy: never, deleteLocal: never, saveBrandkit: never, logoUrl: never,
  tnSeriesSave: never, tnSeriesDelete: never, tnCharacterSave: never, tnCharacterDelete: never,
  ...contentCrew,
  ...scheduleApi,
  ...archiveApi,
  ...roomApi,
} as unknown as StudioApi

// pollMs 900: the active job makes the page poll; the test checks the gallery does not reload with it.
createRoot(document.getElementById('app')!).render(<StudioPage studio={fake} initialTool="restore" pollMs={900} mediaRetryMs={150} portalEveryMs={4000} />)
