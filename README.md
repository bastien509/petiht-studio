# Petiht Studio · a Kiro Crew app

**Petiht's creative AI tools on your computer, inside Kiro Crew.** Restore old family photos, turn a photo into a short Kreyòl video, make Telenovela Kreyòl episodes with a saved cast, and run Petiht Skills, with your existing Petiht account and credits. Your Kiro Crew agents can make content too, and they can never spend a credit without a price you confirmed.

Kiroween 2026 · Built with **Kiro** (IDE) for **Kiro Crew** · MIT license · Author: Petit Sebastien

![The Petiht Studio page in the layout test's stub host: command bar, Video panel with Petiht's price, jobs, gallery](docs/img/stub-host-video-panel.png)

| Gallery with previews | Large preview |
|---|---|
| ![Gallery cards with picture previews, play marks on videos, one video without a poster](docs/img/stub-host-gallery.png) | ![The large preview of a photo with Download, Open folder and Close](docs/img/stub-host-preview.png) |

| One photo added | A batch of photos |
|---|---|
| ![Restore with one photo: thumbnail, file name, size, Replace, Remove](docs/img/stub-host-upload-single.png) | ![Restore with three photos: count, thumbnail grid with a Remove on each, N × Petiht price](docs/img/stub-host-upload-batch.png) |

| Story video (Petiht Pro) | Telenovela: a series |
|---|---|
| ![Story video: the photo, Petiht's scene and place, two people with what they say, actions with @Person tags, length, shape, quality, Petiht's price](docs/img/stub-host-story.png) | ![A Telenovela series: cast with photos, episodes with Watch and Open](docs/img/stub-host-telenovela.png) |

*Screenshots of the page in the **stub host** used by the browser test (fake data, drawn pictures), not in Kiro Crew; see [`docs/img/README.md`](docs/img/README.md).*

## Who it is for

Small creators, shops and families in Haiti and the diaspora already use **Petiht** (petiht.com, a Haitian social and AI-creation platform) on their phones. Petiht Studio gives them the same tools on their computer: a shop owner makes a 10-second video of the shop, a family restores a whole folder of grandparents' photos, a creator writes the next episode of a Kreyòl telenovela. Same account, same credits, same Petiht gallery.

## What it does

| | |
|---|---|
| **One command bar** | "What do you want to make?" Type *restore grandma's photo*, *une vidéo de 10 secondes pour ma boutique* or *fè yon videyo 10 segonn pou boutik mwen*: keyword routing in Kreyòl, French and English (no AI) picks the tool and reads hints like the length, the shape and the quality. The picked tool is shown; the chips change it. |
| **Restore** | A photo goes to Petiht's restoration (`ai/quick-post/*`): scratches, fading and blur repaired, the person's face kept. Optional extra request, 50 words. |
| **Batch restore** (new) | Drop several photos or a whole folder. The page shows **N × Petiht's price**, asks once, and Petiht restores them one by one. One failure does not stop the others; running out of credits or a price change stops the rest before anything more is spent. |
| **Video** | Two kinds. **Story video** (Petiht Pro, the mobile app's Story Studio, `ai/story-studio/*`): one photo, Petiht describes the scene, the place and up to four people; you say what each person says (or mark them silent), write what happens with @Person tags, pick length, shape and quality. **Quick video** (Video kreyol, `ai/petiht-pro/*`): words and an optional photo. 5, 8, 10 or 15 s, portrait, landscape or square, 360p to 1080p. |
| **Telenovela** | The mobile app's flow (`ai/telenovela/*`): a list of your series; a series page with its cast (photos) and episodes (watch the finished ones); a character page (photo, Petiht describes it, name, voice, personality; edit or delete); an episode page (idea with @Tags, Petiht writes it for free, edit the scene and each line with its speaker, the spoken-word budget for the length, shape, quality, Petiht's price, make it). |
| **Skills** | Petiht's one-tap recipes (`ai/skills/*`), with their image, text, choice and date inputs. |
| **Brand kit** (new) | A shop's name, logo, colours, slogan and preferred style, saved on this computer only. One toggle adds it to any prompt, so every video and photo stays on brand. The counters include it. |
| **Gallery** | Local copies plus your Petiht gallery, newest first, filters All / Photos / Videos / Episodes. Every card has a picture: a small JPEG preview for photos, a poster for videos (Petiht's own picture, or a frame when `ffmpeg` is installed) with a play mark. Click a card for a large viewer: the full photo, or the video playing, with Previous / Next through the gallery (arrow keys too), Download, Open folder and Close. A photo you add in any tool opens large too. On hover or keyboard focus: Download (or Keep a copy), Open folder, Copy link, Delete local copy. |
| **Upload previews** | The photo you add shows in the drop zone: a sharp thumbnail, its name and size, Replace and Remove. Several photos for a batch show as a grid with a Remove on each and the count. |
| **Live jobs** | Every generation runs as a job with a live status: sending the photo, checking Petiht's price, Petiht is making it, saving a copy, done. |
| **Agents (MCP)** (new) | Five tools for Kiro Crew agents. Paid tools need `confirm_price` equal to the price Petiht just returned. |
| **Three languages** | English (default), Kreyòl, French. |

Errors are in plain words: not enough credits, signed out, Petiht can't be reached, the price changed, check your gallery.

## Credits belong to Petiht

- **Petiht prices and charges every generation.** The app shows the price Petiht's own config endpoint returns (Restore: `ai/quick-post/config`; Video and Telenovela: `ai/telenovela/config`, whose `costs_by_duration` table the Petiht server builds with the same function `ai/petiht-pro/generate` charges with; Skills: `ai/skills/catalog`). It never computes a price; a batch shows the count times Petiht's unit price, labelled as such.
- **Nothing is spent before you confirm**, and the confirmation must equal Petiht's price. Right before the paid call the backend asks Petiht again; if the price moved, it stops with the new price and nothing is charged. Restore also sends `price_seen`, so Petiht itself refuses a raised price.
- **A paid request is never sent twice.** If Petiht does not answer after a paid request left, the job ends as "check your Petiht gallery", never as a retry. Status polling (free) may repeat.

## Install in Kiro Crew

Requires Kiro Crew 0.14.1 or later (the `credentials/` directory mask needs it). The UI bundle `ui/dist/index.mjs` is committed, so no build is needed.

```bash
kirocrew app install ./petiht
```

Then open the Kiro Crew dashboard, **trust** and **enable** "Petiht Studio" (third-party app backends stay off until you trust them). After an update of this folder, use **Sync** on the app's card in the Library (or run the install again; the app's `data/` is kept).

Optional helpers, detected at run time: **Pillow** makes the small JPEG previews (Kiro Crew's own Python includes it); an **`ffmpeg`** on PATH gives local videos a poster frame. Without them, photos are shown full size and videos show a play placeholder.

## Set up

1. **Settings → Petiht API**: the API address (`https://petiht.com/apis/php`), the system API key and secret. Typed once; the fields are write-only.
2. **Settings → Petiht account**: your username or email and password. If your account uses two-factor sign-in, enter the code Petiht sends you (or finish in the Petiht app).
3. The header shows your video credits and username. Type what you want to make.

## MCP tools for Kiro Crew agents

Declared in `app.json` as an `mcpServers` stdio entry (`python backend/mcp_server.py`; Kiro Crew runs it with its own interpreter from the install folder).

| Tool | Paid | What it does |
|---|---|---|
| `petiht_credits` | no | Video credits balance and username |
| `petiht_restore_photo` | **yes** | `photo_path`, `prompt?`, `aspect_ratio?`, `use_brand_kit?`, `confirm_price?` |
| `petiht_make_video` | **yes** | `prompt`, `photo_path?`, `duration?`, `aspect_ratio?`, `resolution?`, `use_brand_kit?`, `confirm_price?` |
| `petiht_job_status` | no | State of a job, and the local files when done |
| `petiht_list_creations` | no | Creations, newest first: local copies plus the Petiht gallery |

A paid tool called without `confirm_price` spends nothing and returns Petiht's price with "ask the user, then call again with `confirm_price=<price>`". A `confirm_price` that differs from Petiht's current price spends nothing and returns the new price. What agents make shows up in the page's gallery ("Made by an agent").

The MCP server reads the same data folder as the backend. Where Kiro Crew's sandbox hides the masked `credentials/` folder from agent processes, the tools answer that Petiht Studio is not reachable from the agent and point to the dashboard. This was tested on Windows, not under a Linux sandbox.

### Weekly content plan (an idea, with a Kiro Crew schedule)

A shop can ask an agent to prepare one video every Monday, and still decide about every credit:

```bash
kirocrew cron add 'petiht-weekly-shop-video' \
  'Use the petiht_make_video tool to plan this week'"'"'s shop video: a 10 second 360p portrait video of the shop with the Brand kit on (use_brand_kit true). Call it WITHOUT confirm_price, then send me the prompt you chose and Petiht'"'"'s price, and stop. Never pass confirm_price unless I answer yes with that exact price.' \
  --cron '0 9 * * MON' --timezone America/Port-au-Prince
```

The job only asks; the owner answers in chat, and only then does the agent call again with `confirm_price`. Not registered by the installer, and not run during this build.

## Security

| Rule | How |
|---|---|
| No secrets in the repo | The API key, secret and sign-in token live only in `data/credentials/petiht.json`. `credentialMasks: ["credentials/"]` (a directory mask) hides that folder from other sandboxed processes; atomic writes stage their temp file inside it. `data/` is git-ignored. |
| Secrets never reach the page, the logs or error text | The page only learns `configured` and `signedIn`. Key and secret fields are write-only. The Petiht client removes known secrets from every Petiht message. The backend logs method and path only. Tested over HTTP: no key, secret, token or password in any page answer, log record, job file or MCP stderr. |
| The password is never stored | Sent once to `auth/signin` with `device_type: D` (Desktop) and dropped; the page clears the field as it sends. Sign out ends the session on Petiht and deletes the local token. |
| All Petiht calls go through the backend | The page talks only to `/apps/petiht-studio/api/*`. Media comes from the backend as bytes (`api.raw()` → blob URLs); the page never loads a Petiht URL. |
| Gateway signature | Every route except `/health` checks `X-KiroCrew-Proxy` (and v2 with a replay cache when present) with Kiro Crew's own `verify_proxy_request`, as Dokiman Desk does. Tested on each of the 26 signed routes: missing, wrong and stale signatures get 401 and Petiht receives nothing. |
| Only Petiht | The API address must be https on `petiht.com` or a subdomain (loopback allowed for tests and local development). Redirects are followed only to the same origin, so the API key header never goes to another host. Media is downloaded only from Petiht, the API host, or a host Petiht returned for your own uploads, without Petiht headers, size-capped. |
| Gallery media | Petiht gallery media is downloaded by the backend into `data/cache/media/` (same host rules, no Petiht headers, 300 MB per file, 2 GiB in total, oldest removed first) and served through the signed routes `/api/media/<id>/thumb` and `/api/media/<id>/full`. A download that takes longer than 20 s answers "still fetching" (202) so the gateway's 30 s limit is never hit. |
| Input checks | Body caps (64 KiB JSON, 16 MiB for a photo), photo type by magic bytes, enums for durations, shapes and qualities, files served only from `data/creations/`. |
| Tests never call Petiht | A fake Petiht on 127.0.0.1 checks every header the real server checks. |

Two assumptions to know about:
- Skills: `ai/skills/catalog` is empty without an `x-app-build` header, so the app sends `42`, the Flutter app's build number (`1.2.37+42`). Petiht Studio supports the same skill input types and hides any skill that needs another one.
- Petiht's Video kreyol endpoint does not re-check the price; the backend re-reads Petiht's price just before the call, but a price change in the second between that check and Petiht's charge would not be caught.

## Tests

| Suite | Result (3 Dec 2026, this machine) |
|---|---|
| `pytest tests -q` (Python 3.12.10 venv with Pillow 13.0.0, includes the real-browser test) | **182 passed** |
| `pytest tests -q -m "not browser"` (the save hook's command) | **181 passed**, 1 deselected |
| `ui`: `npm run typecheck`, `npm run build` | clean; `dist/index.mjs` 131 kB, host modules only |
| `ui`: `node test/layout.test.mjs` (headless Chrome) | passed (61 checks: layout, colors, contrast ≥ 4.5:1, no purple, names, focus ring, header and logo, command bar, upload previews and the large photo, gallery pictures, large preview, Story video, Telenovela series / episode / watch, chip icon) |
| `tools/smoke_run.py` on Kiro Crew's bundled Python 3.12.16 (Pillow 13.0.0) | passed (including a JPEG preview from the media route) |

Covered: sign-in success and failure, two-factor (code and fallback message), password never stored, secrets never returned or logged, price shown equals the fake Petiht's price, paid call refused without or with a wrong confirmation, price change between quote and job, lost answer on a paid call never retried, polling to done, download to `data/creations/`, batch restore with one failure, batch stopping when credits run out, resume after restart (poll only), brand kit and word limits, gallery merge, filters, keep and delete local copies, foreign media host refused, gallery previews for local and Petiht items (JPEG ≤ 480 px, Petiht poster, ffmpeg poster frame, fallback without Pillow, download once and cache, "still fetching" then ready, size cap, cache budget, preview deleted with the local copy), MCP paid tools refused without `confirm_price`, gateway signature on every route except `/health`, keyword routing in Kreyòl, French and English, i18n catalogs complete, no purple in sources, icon and screenshots, layout in a real browser.

```bash
python -m venv .venv && .venv/Scripts/python -m pip install pytest   # macOS/Linux: .venv/bin/python
cd ui && npm ci && cd ..                                              # only for the browser test
.venv/Scripts/python -m pytest tests -q
"C:\Program Files\KiroCrew\resources\backend-dist\kirocrew-backend\python.exe" tools/smoke_run.py
```

## Layout

```
app.json                Kiro Crew manifest (backend, page, credentialMasks, mcpServers)
backend/server.py       HTTP server: gateway check, route table, media
backend/mcp_server.py   MCP server for agents (stdio)
backend/studio/         Petiht client, data folder, account, routing, prices, jobs, gallery, brand kit, telenovela
ui/                     the dashboard page (React + Kiro Crew SDK) -> ui/dist/index.mjs; ui/test: stub host + browser test
tests/                  pytest suite and the fake Petiht server
tools/                  smoke run on Kiro Crew's Python, icon generator
.kiro/                  steering, spec (requirements, design, tasks), the save hook
docs/                   build journal, screenshots (stub host)
```

## How it was built

- **Outside Kiro (3 Dec 2026)**: after the founder's live test in Kiro Crew, a pass done outside Kiro: the Petiht logo as icon and header, a new header, Story video (Story Studio), the Telenovela pages rebuilt like the mobile app, a large viewer for photos and videos, the gallery redesign, a URL media route for cast photos and episode videos, and their tests. Recorded in the journal as outside Kiro.
- **With Kiro (IDE agent), the Kiro way**: steering files first (`.kiro/steering/`: product, tech, structure, and security with the eight hard rules), then a spec (`.kiro/specs/petiht-studio/`: EARS requirements, design, tasks), then an agent hook that runs the backend tests whenever a backend file is saved, then the tasks one by one, each ticked only when its tests passed. The build log with every failure is in [`docs/kiro-journal.md`](docs/kiro-journal.md).
- **Kiro Crew** was used as the platform and reference: its CLI (`kirocrew app init` to compare with the scaffold, `kirocrew app install`, `kirocrew app info`), its bundled Python for the smoke run and manifest validation, and its installed code read (read-only) to learn how apps declare MCP servers, credential masks and the proxy signature.
- **Outside Kiro Crew**: the page was built with Node/Vite on this machine; tests ran in a local Python venv and headless Chrome; the Petiht source (`community2`) and Dokiman Desk were only read. Tests never call Petiht's live API.
- **Inside Kiro Crew**: the owner trusted and enabled the app and tested it with a real Petiht account: sign-in, prices and generation work. That test found the gallery media problems fixed in the second round (journal steps 9-12). For that round, the live dashboard was only inspected read-only (gateway headers and bytes, the page in headless Chrome); the fixed build has not been run inside Kiro Crew yet: it needs a Sync of the installed copy.
- The Kreyòl and French texts were written during this build and need a native speaker's review.
