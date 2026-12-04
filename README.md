# Petiht Studio · a Kiro Crew app

## From the founder

> **My users asked me for a desktop app. Building one from scratch would have cost me months and money I don't have. Kiro Crew gave it to them.**

I am a solo founder. Ten months ago I launched my startup in generative AI for images and video, and I built **Petiht**, a mobile app on [Google Play](https://play.google.com/store/apps/details?id=com.petiht.app) and the [App Store](https://apps.apple.com/us/app/petiht/id6762574066).

Petiht solves a big problem for content creators in my country, Haiti. International apps like ChatGPT and Gemini can only be paid with a debit card, and a huge number of people here don't have one. So they were locked out of the best AI. Petiht has **local payment** that every creator can use. They pay monthly and get the best AI models for text, image and video, inside one app, in Kreyòl. Today more than **10,000 people** use it.

Then they started asking me the same thing: *"Where is the desktop version?"* With Kiro, I built **Petiht Studio**, a Kiro Crew app that brings Petiht to the laptop. Same account, same credits, same gallery as the phone. And Kiro Crew does what a phone can't: agents that plan your posts, schedules that post for you, a whole family archive restored at once.

I saved the time and the cost of a desktop app, and my users got the app they asked for.

— Petit Sebastien, founder of Petiht

---

**Petiht's creative AI tools on your computer, inside Kiro Crew.** Restore old family photos, turn a photo into a short Kreyòl video, make Telenovela Kreyòl episodes with a saved cast, and run Petiht Skills, with your existing Petiht account and credits. Plan a week of posts with a Kiro Crew agent, schedule a drop every Monday, restore a whole family archive, and write a telenovela season with a writers' room of agents. Nothing spends a credit without a price you confirmed, and nothing is posted to Petiht without you seeing it first.

| | |
|---|---|
| 🎬 **Demo video** (3 min) | https://www.youtube.com/watch?v=EF9eBWPZaW0 |
| 💻 **Source code** | https://github.com/bastien509/petiht-studio |
| 📱 **Petiht on Google Play** (10,000+ downloads) | https://play.google.com/store/apps/details?id=com.petiht.app |
| 🍎 **Petiht on the App Store** | https://apps.apple.com/us/app/petiht/id6762574066 |
| 📦 **Install in Kiro Crew** | `kirocrew app install https://github.com/bastien509/petiht-studio` |
| 🧭 **Kiro spec, steering, hooks** | [`.kiro/`](.kiro) |
| 📓 **Build journal** (every step, what failed) | [`docs/kiro-journal.md`](docs/kiro-journal.md) |

Kiroween 2026 · Category **Frankenstein** · Bonus prizes **Best Startup** and **Best Kiro Crew App** · Built with **Kiro** (IDE) for **Kiro Crew** · MIT license · Author: Petit Sebastien

[![Petiht Studio demo video](docs/img/demo-video.jpg)](https://www.youtube.com/watch?v=EF9eBWPZaW0)

## How it fits together

```mermaid
flowchart LR
  U["Petiht user<br/>laptop"] --> K["Kiro Crew"]
  K --> P["Petiht Studio app<br/>page + Python backend"]
  K --> A["Kiro Crew agents<br/>Content Crew, Writers' Room"]
  K --> S["Kiro Crew schedule<br/>petiht-drops"]
  A -->|"MCP tools<br/>confirm_price"| P
  S --> P
  P -->|"user's own Petiht login<br/>no API key"| B["petiht.com/apis/studio<br/>bridge: allow-list, signs on the server"]
  B --> API["Petiht API<br/>same account, credits, gallery<br/>as the mobile app"]
  M["Petiht mobile app"] --> API
```

![The whole Petiht Studio page in the layout test's stub host: header with credits, command bar, the tool chips, the Telenovela episode panel with Petiht's price](docs/img/stub-host-video-panel.png)

| Content Crew: a week plan, one total | Preview before posting |
|---|---|
| ![Five plan cards with Petiht's price each, the total card "138 credits, sum of Petiht's prices for 5 items", Make all](docs/img/stub-host-plan.png) | ![The post preview: the photo, the caption, "Privacy: public on Petiht", Post to Petiht](docs/img/stub-host-post.png) |

| Scheduled drops | A new schedule |
|---|---|
| ![Two schedules with next run, last result, credits this week and caps, Pause, Run now, Delete](docs/img/stub-host-schedules.png) | ![The schedule form: days, time in your time zone, Petiht's price, caps per run and per week, auto-post off, the one question before saving](docs/img/stub-host-schedule-form.png) |

| Family Archive: albums | Before / after |
|---|---|
| ![Albums by year with restored tiles and one not restored, Retry, progress](docs/img/stub-host-archive.png) | ![The large viewer with the original over the restored photo and a slider](docs/img/stub-host-before-after.png) |

| Telenovela Writers' Room | Gallery |
|---|---|
| ![The Writers' Room: agent buttons, the series bible, the continuity check, an episode with its script and word budget](docs/img/stub-host-writers-room.png) | ![Gallery cards with picture previews, play marks on videos, one video without a poster](docs/img/stub-host-gallery.png) |

*Screenshots of the page in the **stub host** used by the browser test (fake data, drawn pictures), not in Kiro Crew; see [`docs/img/README.md`](docs/img/README.md).*

## Who it is for

Small creators, shops and families in Haiti and the diaspora already use **Petiht** (petiht.com, a Haitian social and AI-creation platform) on their phones. Petiht Studio gives them the same tools on their computer: a shop owner makes a 10-second video of the shop, a family restores a whole folder of grandparents' photos, a creator writes the next season of a Kreyòl telenovela. Same account, same credits, same Petiht gallery.

## What it does

| | |
|---|---|
| **One command bar** | "What do you want to make?" Type *restore grandma's photo*, *une vidéo de 10 secondes pour ma boutique*, *Plan my shop's week: 3 photos and 2 short videos*, *Every Monday at 8:00, make a promo video*, *Ranje tout vye foto nan dosye grann mwen* or *Plan the season of my telenovela*: keyword routing in Kreyòl, French and English (no AI) picks the tool and reads hints (length, shape, quality, days and time). The picked tool is shown; the chips change it. |
| **Restore** | A photo goes to Petiht's restoration (`ai/quick-post/*`): scratches, fading and blur repaired, the face kept. Several photos at once show **N × Petiht's price** and one question. |
| **Video** | **Story video** (Petiht Pro, `ai/story-studio/*`): one photo, Petiht describes the scene and up to four people, you say what each says and what happens with @Person tags. **Quick video** (Video kreyol, `ai/petiht-pro/*`): words and an optional photo. 5 to 15 s, three shapes, 360p to 1080p. |
| **Telenovela** | The mobile app's flow (`ai/telenovela/*`): series, cast with photos, characters, episodes written for free by Petiht, then made. |
| **Skills** · **Brand kit** | Petiht's one-tap recipes; a shop's name, logo, colours, slogan and style on this computer, added to prompts with one toggle. |
| **Content Crew** (round 3) | A week of photos and short videos for a shop. The plan (prompt, Kreyòl caption and one in your language, day) is made without AI in the page, or by the **Petiht Content Crew** agent in Kiro Crew chat. Editable cards with Petiht's price each and **one total**; one yes makes them all. Finished items become **post drafts**: you open the preview (media, caption, "public on Petiht") and press **Post to Petiht**. |
| **Scheduled drops** (round 3) | "Every Monday at 8:00, make a promo video from my Brand kit": tool, prompt (`{brand}`, `{date}`), days and time in your time zone, a **price cap per run and per week**, auto-post off unless you turn it on. Kiro Crew's scheduler checks every 15 minutes; each run reads Petiht's fresh price, stops (spending nothing) above a cap, makes a draft (or posts, if you turned auto-post on) and sends you a bell note, which Kiro Crew pushes to your phone. Pause, Run now (its own price question) and Delete in the page. |
| **Family Archive** (round 3) | Drop a whole folder: the count and the **total** (count × Petiht's price), one yes. The backend restores one photo after the other, keeps going when one fails, stops before the next photo if the price changes or credits run out, and goes on after a restart **without paying twice**. Albums by folder or by year (the photo's own date when it has one), a **before/after slider**, Retry failed (its own total), an optional **family memory video** from up to 5 restored photos (its own price), and a **share page** with only the photos you chose: a Kiro Crew Artifact and a file to send. |
| **Telenovela Writers' Room** (round 3) | A season for one of your series: a **series bible** (logline, setting, rules, characters with @Tags, voices, personalities) and **10 episode outlines** with an arc. Three Kiro Crew agents work on it with you in chat: the **writer** (season plan), the **director** (scenes, shots, length) and the **Kreyòl coach** (dialogue inside Petiht's word budget). A **continuity check** flags conflicts; **Write** uses Petiht's free `episode-write`; **Make the season** shows one total and asks once; a **season page** with only the parts you pick. |
| **Gallery** | Local copies plus your Petiht gallery, newest first, filters, previews, a large viewer, download, open folder. |
| **Agents (MCP)** | 17 tools for Kiro Crew agents (below). Paid tools need `confirm_price` or `confirm_total` equal to what Petiht returned. |
| **Three languages** | English (default), Kreyòl, French. |

## Credits belong to Petiht

- **Petiht prices and charges every generation.** The app shows the price Petiht's own config endpoint returns (Restore: `ai/quick-post/config`; photos: `ai/goat/config`; Video, Telenovela and the memory video: `ai/telenovela/config`; Skills: `ai/skills/catalog`). It never computes a price; a plan, a batch or a season shows **one total, labelled as the sum (or the count times) of Petiht's prices**.
- **Nothing is spent before you confirm**, and the confirmation must equal Petiht's fresh price or total. Right before each paid call the backend asks Petiht again; if the price moved, it stops with the new price and nothing is charged.
- **A paid request is never sent twice.** If Petiht does not answer after a paid request left, the item ends as "check your Petiht gallery", never as a retry, also after a restart.

## The safety rules of round 3

From `docs/next-features.md`, kept in [`.kiro/steering/security.md`](.kiro/steering/security.md) (rules 9-14) and tested:

| Rule | How |
|---|---|
| One confirmed total for several items | Plans, batches and seasons: the page shows one total and asks once; the backend re-reads every price and starts nothing if the total moved (`CONFIRM_TOTAL_REQUIRED`, `PRICE_CHANGED`). Each item's job still re-checks its own price. MCP paid tools need `confirm_price` / `confirm_total`. |
| Nothing posted without your preview | A draft is posted only after the page showed it (media, caption, privacy) and you pressed Post; an edited caption needs a new preview. From an agent: `confirm_post: true` plus the exact caption, which Kiro Crew's per-call approval shows you. A schedule posts by itself only when you turned auto-post on for it, and only within its cap per run. A lost answer is never posted again. |
| Schedules have caps and can be paused | Every run reads Petiht's fresh price; above the cap per run or the week's cap it spends nothing and tells you. A paused schedule does nothing, not even a price read. Pause, Run now and Delete are in the page. |
| Read-only Petiht source, no secrets, fake Petiht in tests | Unchanged from the first rounds; tests use a fake Petiht and a fake Kiro Crew gateway. |
| Documented Kiro Crew interfaces only | `app.json` `crons`, `agents`, `mcpServers`, `permissions`; the published SDK's `openChat`; `ctx.call_tool` / `ctx.notify` in a cron script; the app token and `/api/artifacts`. The app secret goes only to the gateway origin Kiro Crew injected, after checking `KIROCREW_GATEWAY_ORIGIN_PROOF`, and only on loopback. |
| Shared pages hold only what you picked | Share and season pages: the chosen photos (re-encoded, no EXIF), titles and captions, or the chosen parts of the bible and scripts. No prompts, no Petiht links, no account data, no paths. |

## How the four features use Kiro Crew

| Kiro Crew part | Used for |
|---|---|
| **Agents** (`app.json` `agents`) | `petiht-content-crew`, `petiht-writer`, `petiht-director`, `petiht-kreyol-coach`. Their only tools are the app's MCP server and `memory_recall`. Kiro Crew's own validator: 0 problems. |
| **Chat** (`useChatLauncher().openChat` from the app SDK) | "Plan with the Content Crew agent" and the three Writers' Room buttons open a chat with that agent and the request or the room id. |
| **MCP** (`mcpServers`) | The agents' tools and the cron's tools; one server, the same data folder as the backend. |
| **Scheduler** (`app.json` `crons`, `permissions.cron`) | `petiht-drops`, every 900 s, runs `backend/cron_drops.py:run`; it calls `petiht_run_due_schedules` through `ctx.call_tool` and sends the notes with `ctx.notify`. Kiro Crew's cron script scanner accepts the script. `kirocrew cron list` shows the job, `kirocrew cron history <id>` its runs. |
| **Bell notes and phone** | `ctx.notify(text, title="Petiht Studio")` makes a dashboard bell note, which Kiro Crew sends by Web Push to the phones subscribed to your dashboard. |
| **Artifacts** (`permissions.api: /api/artifacts`) | Share pages and season pages are saved as HTML artifacts with an app token (`POST /api/apps/petiht-studio/token`, then `POST /api/artifacts`, `PATCH` to update). |
| **Memory** | Agents recall with `memory_recall`; Kiro Crew forms memories from the chats the page opens. |

**In Kiro Crew (real recordings, sped up):**

| The Content Crew agent waits for my yes | A drop every Monday, Wednesday and Friday |
|---|---|
| ![Content Crew agent in the Kiro Crew chat](docs/img/5-crew-agent-yes.gif) | ![Scheduling drops in Petiht Studio](docs/img/6-crew-schedule.gif) |

**What Kiro Crew does not offer an app here** (written in the journal with the closest supported way):
- **Bots**: an app ships agents but cannot create a Bot (the proposal path is switched off in 0.14.1). To keep the Content Crew as a Bot, open Kiro Crew's **Bots** page and make one from the `petiht-content-crew` agent.
- **A cron per schedule**: an app cannot register crons at run time, so one fixed 15-minute cron decides which schedules are due.
- **A public link**: artifacts stay on this computer (publishing needs a provider this edition does not have), so every share page is also a file you can send.
- **Writing to memory**: an app cannot add memory records; the room lives in the app and the agents read it through MCP.

## Install in Kiro Crew

Requires Kiro Crew 0.14.1 or later. The UI bundle `ui/dist/index.mjs` is committed, so no build is needed.

```bash
kirocrew app install https://github.com/bastien509/petiht-studio
```

(or `kirocrew app install ./petiht-studio` from a clone)

Then open the Kiro Crew dashboard, **trust** and **enable** "Petiht Studio". After an update of this folder, use **Sync** on the app's card (or run the install again; `data/` is kept). This version asks for two new permissions: **cron** (the `petiht-drops` schedule check) and the **`/api/artifacts`** API (share pages); approve them when Kiro Crew asks. The four agents appear in Kiro Crew's agent list.

Optional helpers, detected at run time: **Pillow** (bundled with Kiro Crew's Python) makes previews, re-encodes share-page photos and reads photo dates; **`ffmpeg`** on PATH gives videos a poster frame.

## Set up

1. **Settings → Petiht account**: sign in with the **same username (or email) and password as in the Petiht app**. No API key is needed: the app talks to `petiht.com/apis/studio`, a small bridge on petiht.com that forwards only the endpoints this app uses and signs them on the server, so the system key never leaves petiht.com. Two-factor is supported. Your password is sent once to Petiht and never stored; only the login token is kept, in the app's masked `data/credentials/` folder.
2. *(Petiht developers only)* **Settings → Advanced**: the direct API (`https://petiht.com/apis/php`) with an API key and secret, write-only fields.
3. The header shows your video credits. Type what you want to make.

## MCP tools for Kiro Crew agents

| Tool | Paid | What it does |
|---|---|---|
| `petiht_credits` | no | Video credits balance and username |
| `petiht_restore_photo` | **yes** | `photo_path`, `prompt?`, `aspect_ratio?`, `use_brand_kit?`, `confirm_price?` |
| `petiht_make_video` | **yes** | `prompt`, `photo_path?`, `duration?`, `aspect_ratio?`, `resolution?`, `use_brand_kit?`, `confirm_price?` |
| `petiht_job_status`, `petiht_list_creations` | no | A job's state and files; creations, newest first |
| `petiht_plan_content` | no | A week plan from a request or the agent's own items, with Petiht's price per item and the total |
| `petiht_make_plan` | **yes** | Makes every item; needs `confirm_total` equal to Petiht's current total |
| `petiht_list_drafts` | no | Post drafts with their files and captions |
| `petiht_post_draft` | no credits | Without `confirm_post` it returns the preview; with `confirm_post: true` and the exact caption it posts once (public) |
| `petiht_run_due_schedules`, `petiht_schedule_notes_sent` | within your caps | The cron's two tools: run the due schedules (fresh price, caps) and mark the notes sent |
| `petiht_room_list`, `petiht_room_get`, `petiht_room_save_bible`, `petiht_room_save_outlines`, `petiht_room_check`, `petiht_room_write` | no | The Writers' Room: read, change the bible and outlines, the continuity check, free writing. No paid video. |

A paid tool called without its confirmation spends nothing and returns Petiht's price or total with "ask the user, then call again". The MCP server reads the same data folder as the backend; where Kiro Crew's sandbox hides the masked `credentials/` folder from agent processes, the tools say so and point to the dashboard.

## Security

| Rule | How |
|---|---|
| No secrets in the repo | The API key, secret and sign-in token live only in `data/credentials/petiht.json` (`credentialMasks: ["credentials/"]`). `data/` is git-ignored. |
| Secrets never reach the page, the logs or error text | The page only learns `configured` and `signedIn`. Tested over HTTP and in the smoke run. The app secret (`KIROCREW_PROXY_SECRET`) is sent only as `X-App-Secret` to the proven loopback gateway's token route, never in a body, query or log (tested with a fake gateway). |
| The password is never stored | Sent once to `auth/signin` and dropped. |
| All Petiht calls go through the backend | The page talks only to `/apps/petiht-studio/api/*`; media comes as blob URLs. |
| Gateway signature | Every route except `/health` checks `X-KiroCrew-Proxy` with Kiro Crew's own `verify_proxy_request`. Tested on each of the 79 signed routes. |
| Only Petiht | https on `petiht.com` or a subdomain (loopback for tests). Media only from Petiht hosts, size-capped. |
| Input checks | Body caps, photo type by magic bytes, enums, @Tags as Petiht makes them, files served only from `data/`. |
| Tests never call Petiht | A fake Petiht on 127.0.0.1 checks every header the real server checks. |

## Tests

| Suite | Result (3 Dec 2026, this machine) |
|---|---|
| `pytest tests -q` (Python 3.12.10 venv, Pillow 13.0.0, tzdata 2026.6, includes the real-browser test) | **355 passed** |
| `pytest tests -q -m "not browser"` (the save hook's command) | **354 passed**, 1 deselected |
| `ui`: `npm run typecheck`, `npm run build` | clean; `dist/index.mjs` 356 kB, host modules only |
| `ui`: `node test/layout.test.mjs` (headless Chrome) | passed, **122 checks**: layout, colours, contrast ≥ 4.5:1, no purple, names, focus, the earlier pages, and for round 3: plan cards and one total, post preview (Post only after the preview), schedules (price, caps, Pause, Run now, Delete), the archive (a real folder, one total, retry, albums, before/after slider with the keyboard, memory video, share page), the Writers' Room (agents' chat, continuity, write all, one total for the season, season page) |
| `tools/smoke_run.py` on Kiro Crew's bundled Python 3.12.16 | passed |
| The petiht.com bridge (`community2/tests_local/studio_bridge_test.php`, two local PHP servers, a fake API that checks the signature) | **18 checks passed**; live smoke test: allow-list (404), sign-in required (401), signature accepted by Petiht |
| Kiro Crew's own checks | `AppManifest.validate`: no errors; `kirocrew agent validate`: 0 problems for 4 agents; cron script scanner: accepted |

```bash
python -m venv .venv && .venv/Scripts/python -m pip install pytest Pillow==13.0.0 tzdata==2026.6
cd ui && npm ci && cd ..                                              # only for the browser test
.venv/Scripts/python -m pytest tests -q
"C:\Program Files\KiroCrew\resources\backend-dist\kirocrew-backend\python.exe" tools/smoke_run.py
```

**Verified live by the founder in Kiro Crew (3 Dec 2026):** sign-in with a real Petiht account through the bridge (no key), credits, generation, the gallery with real photos and videos, and the redesigned pages.

**Not verified inside Kiro Crew yet** (tested only with fakes; see the journal): the `petiht-drops` cron firing after Sync, `ctx.call_tool` reaching the app's MCP server from the cron sandbox, the bell note reaching a phone, saving artifacts with the app token, the four agents in a real chat, and a real post, schedule run, archive batch, memory video or season on petiht.com.

## Layout

```
app.json                Kiro Crew manifest (backend, page, masks, MCP, agents, cron, permissions)
agents/                 the four Kiro Crew agent specs
backend/server.py       HTTP server: gateway check, route table, media
backend/mcp_server.py   MCP server for agents and the cron (stdio)
backend/cron_drops.py   the Kiro Crew cron script for scheduled drops
backend/studio/         Petiht client, data folder, account, routing, prices, jobs, gallery, brand kit, telenovela,
                        planner + content + drafts (Content Crew), schedules, archive + share + gateway, room
ui/                     the dashboard page (React + Kiro Crew SDK) -> ui/dist/index.mjs; ui/test: stub host + browser test
tests/                  pytest suite, the fake Petiht server, a fake Kiro Crew gateway (test_share.py)
tools/                  smoke run on Kiro Crew's Python, icon generator
.kiro/                  steering, specs (petiht-studio, content-crew, scheduled-drops, family-archive, writers-room), the save hook
docs/                   build journal, screenshots (stub host), next-features.md
```

## How it was built

- **Round 1 and 2, with Kiro**: steering files, the `petiht-studio` spec, the save hook, the tasks one by one; then the gallery media fixes after the owner's live test.
- **Outside Kiro, with other AI tools (3 Dec 2026)**: the logo, header, Story video, Telenovela pages, large viewer and gallery redesign; `docs/next-features.md`; and the no-key sign-in: the bridge on petiht.com (`apis/studio`, new files only, its own end-to-end test with 18 checks) and the app's account mode. Each is recorded in the journal as outside Kiro.
- **Round 3, with Kiro**: the four features of `docs/next-features.md`, in order, each spec-first in `.kiro/specs/<name>/` (EARS requirements, design, tasks), the new rules added to the security steering, then task by task with tests against the fake Petiht, each task ticked only when its tests passed, and a journal entry per step with what failed and what was not verified ([`docs/kiro-journal.md`](docs/kiro-journal.md), steps 13-23). Kiro Crew 0.14.1's installed code and CLI help were read (read-only) to use only its documented interfaces.
- The Kreyòl and French texts were written during this build and need a native speaker's review.

### Kiro at work (real recordings of the Kiro IDE, sped up)

| Steering first: Kiro creates `.kiro/steering` | The spec, then the save hook |
|---|---|
| ![Kiro writes the steering files](docs/img/1-kiro-steering.gif) | ![Kiro writes the spec and creates the backend-tests-on-save hook](docs/img/2-kiro-spec-hook.gif) |
| **Tests run on every save, tasks ticked when they pass** | **Live test in Kiro Crew → Kiro fixes the empty gallery** |
| ![The hook runs the tests](docs/img/3-kiro-tests.gif) | ![Kiro fixes the gallery after the live test](docs/img/4-kiro-gallery-fix.gif) |
