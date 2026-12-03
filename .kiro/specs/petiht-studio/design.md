# Design: Petiht Studio

## 1. Overview

```
 Kiro Crew dashboard                        this computer                               petiht.com
 ┌──────────────────────┐  gateway-signed   ┌───────────────────────────────┐  HMAC-signed  ┌──────────────┐
 │ Petiht Studio page   │ ───────────────▶ │ backend/server.py             │ ────────────▶ │ apis/php     │
 │ (React, ui/dist)     │  /apps/petiht-   │  route table → studio.Studio  │  x-api-key    │ auth/signin  │
 │ command bar, chips,  │  studio/api/*    │  jobs (threads), creations    │  x-timestamp  │ ai/...       │
 │ panels, gallery      │ ◀─────────────── │  data/ (credentials/ masked)  │  x-signature  │ wallet/...   │
 └──────────────────────┘  JSON, media     └───────────────▲───────────────┘  x-auth-token └──────────────┘
                                                           │ same studio package, same data/
 Kiro Crew agent ── stdio JSON-RPC ──▶ backend/mcp_server.py ─────────────────────────────▶ (same client)
```

- The page talks only to the backend through `useAppApi()`. The gateway signs each proxied request; the backend checks it.
- The backend is the only code that talks to Petiht. It signs each request with the system API key and secret, adds the user's token, and maps Petiht's answers to stable error codes.
- Long work runs in background jobs, because the gateway proxy stops a request after 30 s. The page polls jobs.

## 2. Key decisions

| Decision | Choice | Why / alternatives |
|---|---|---|
| HTTP client | `urllib.request` | Kiro Crew's Python has `requests`, but stdlib keeps the backend and tests dependency-free. Multipart is ~25 lines. |
| Long calls | Background jobs (thread pool, 2 workers; a batch is one job running photos in order) | Gateway proxy total timeout is 30 s (`routes_proxy._PROXY_TIMEOUT`). Petiht's Flutter app allows 60-320 s on generate/run/write calls. |
| No paid retry | A paid request is sent at most once per job. A timeout or lost answer on a paid call ends the job as `unknown` | Petiht charges before it answers (quick-post, petiht-pro, skills debit first). A retry could charge twice. Polling (`status`) is free and may repeat. |
| Price source | Restore: `ai/quick-post/config` (`cost` USD, `cost_agc` credits). Video and Telenovela: `ai/telenovela/config` `costs_by_duration` (Petiht has no `ai/petiht-pro/config`; both endpoints use `video_credits_omni_flash_i2v_cost_vc(duration, resolution)` on the server). Skills: `cost_credits` in `ai/skills/catalog` | Rule 5: show Petiht's price; never compute one. |
| Confirmed price | One number in credits (`cost_agc` / `costs_by_duration` / `cost_credits`). A paid job re-fetches the price and refuses `PRICE_CHANGED` when it differs by more than 0.005. Restore also sends `price_seen` (USD) so Petiht refuses a raise itself | Petiht checks `price_seen` only for image pricing; for video we check ourselves just before the paid call. |
| MCP server | Separate stdio process (`backend/mcp_server.py`) that imports the same `studio` package and uses the same data folder | Third-party apps cannot declare `agentTools` (first-party only in `app_agent_tools.py`), so the app ships an `mcpServers` entry. The MCP process cannot sign gateway requests (it has no `KIROCREW_PROXY_SECRET`), and an unsigned backend route would break rule 7. Where Kiro Crew's sandbox hides `credentials/` from the agent's processes, the MCP tools say Petiht Studio is not reachable from the agent and point to the dashboard. |
| MCP command | `"command": "python", "args": ["backend/mcp_server.py"]` | Kiro Crew rewrites a bare `python` to the gateway interpreter and anchors a relative `.py` to the app root (`bridges_mcp.resolve_stdio_command`). |
| Skills app build | Send `x-app-build: 42` on Petiht calls | `ai/skills/catalog` returns nothing without a build number (`_skAppBuild`). 42 is the Flutter build (pubspec `1.2.37+42`); Petiht Studio supports the same input types (image, text, choice, date) and filters out any other. |
| Device type | `D` (Desktop) | Accepted by `_api_device_info_from_body`. |
| Media in the page | Backend serves files from `data/creations/`; page loads them with `api.raw()` into blob URLs | Rule 4: the page never loads petiht.com URLs. |
| Shared state between server and MCP | One JSON file per job (`data/jobs/<id>.json`) and per creation (`data/creations/meta/<id>.json`), written atomically (temp + rename in the same folder) | No shared index file, so two processes never race on one file. |
| Base URL | https on `petiht.com` or a subdomain; http/https on loopback (tests, local dev) | Rule 6 and `permissions.network` only to petiht.com. |
| Language | `en` default, `ht`, `fr`; stored in `data/settings.json`; sent to Petiht as `x-lang` (`en_us`, `ht_HT`, `fr_FR`) | Petiht reads the first two letters of `x-lang` for skills labels. |

## 3. Data folder (`data/`, never committed)

```
data/settings.json                  {baseUrl, language, mediaHosts[]}            not secret
data/credentials/petiht.json        {apiKey, apiSecret, token, username, userId} masked (credentialMasks "credentials/")
data/brandkit.json                  {name, slogan, colors[], style, logo}        local only
data/brandkit/logo.<ext>
data/inbox/<photoId>.<ext>          photos the page sent, before upload to Petiht
data/jobs/<jobId>.json              job state (see 5)
data/creations/<id>.<ext>           downloaded media
data/creations/meta/<id>.json       {id, kind, tool, title, prompt, createdAt, remoteUrl, file, jobId, source}
```

## 4. Backend modules

- `studio/petiht.py` — `PetihtClient(base_url, api_key, api_secret, token, lang)`: `get(path, query)`, `post(path, body)`, `upload(path, fields, file_field, filename, data, content_type)`, `download(url, dest, max_bytes)`. Builds headers (`x-api-key`, `x-timestamp`, `x-signature`, `x-auth-token`, `x-app-build`, `x-lang`). Never retries. Maps answers: `PetihtError(code, message, status, extra)`; codes `PETIHT_UNREACHABLE`, `PETIHT_TIMEOUT`, `BAD_API_KEY`, `NOT_SIGNED_IN`, `NOT_ENOUGH_CREDITS`, `PRICE_CHANGED`, `VERIFIED_ONLY`, `PETIHT_ERROR`. `scrub()` removes any known secret from text before it leaves the client.
- `studio/store.py` — `DataStore(root)`: atomic JSON read/write, settings, credentials (write-only accessors), inbox, path containment.
- `studio/account.py` — `status()`, `save_settings()`, `sign_in(username_email, password)`, `two_factor(code)`, `sign_out()`.
- `studio/router.py` — `route(text) → {tool, scores, hints}`; accent-folded keyword tables for en/fr/ht; hints: duration (`10 second`, `10 secondes`, `10 segonn`, `10s`), aspect words.
- `studio/pricing.py` — `quote(tool, options) → {tool, credits, usd?, unit, raw}` from Petiht; `check(tool, options, confirm) → quote` or `CONFIRM_PRICE_REQUIRED` / `PRICE_CHANGED`.
- `studio/jobs.py` — `JobManager`: `start(spec)`, `get(id)`, `list()`; runners per tool; batch runner; resume of `polling` jobs after a restart (polls only, never re-generates).
- `studio/creations.py` — local list, Petiht gallery merge (cached 60 s), download, delete local copy, open folder, file path for serving.
- `studio/brandkit.py` — load/save, `prompt_suffix()`.
- `studio/telenovela.py` — thin wrappers for series/character/episode calls.
- `studio/service.py` — `Studio`: owns store, client factory, jobs, creations; the single object both servers use.

## 5. Jobs

```
job = {id, tool, state, step, createdAt, updatedAt, price: {credits, usd?}, spec, generationId?, runId?,
       episodeId?, outputUrls[], creationIds[], error?: {code, message}, batch?: {total, done, failed, items[]}}
state: queued → uploading → generating → polling → downloading → done
                         ↘ failed (refunded by Petiht per its rules)    ↘ unknown (paid call answer lost)
```

- `restore`: upload inbox photo (`ai/goat/upload`) → re-check price → `ai/quick-post/generate` (once) → poll `ai/goat/status` every 3 s (max 120) → download `output_url`.
- `video`: optional upload (`ai/petiht-pro/upload`) → re-check price → `ai/petiht-pro/generate` (once) → poll `ai/petiht-pro/status` every 5 s (max 120) → download.
- `telenovela`: re-check price → `ai/telenovela/episode-generate` (once) → poll `episode-status` every 6 s (max 120) → download `video_url`.
- `skill`: upload each image input (`data/upload`) → re-check price → `ai/skills/run` (once, `client_request_id` from the job id, so Petiht's idempotency also guards it) → poll `ai/skills/status` every 3 s while queued/running → download each output.
- `tn_write`, `tn_describe`: free Petiht AI calls that may exceed 30 s; no price.
- `batch_restore`: one job, items in order; each item runs the `restore` steps; a failed item is recorded and the next starts. The price is checked once before the first item and again before each item (a change stops the batch with `PRICE_CHANGED`, already-made items kept).
- Poll interval and max tries are constructor arguments so tests run fast.

## 6. HTTP routes (backend sees `/api/...`; the page calls `/apps/petiht-studio/api/...`)

| Method | Route | Body / query | Answer |
|---|---|---|---|
| GET | `/health` (unsigned) | | `{status, app, version, hostGaps}` |
| GET | `/api/health` | | same |
| GET | `/api/status` | | `{configured, signedIn, username, baseUrl, language, twoFactorPending}` |
| POST | `/api/settings` | `{baseUrl?, apiKey?, apiSecret?, language?}` | status |
| POST | `/api/settings/forget-keys` | `{}` | status |
| POST | `/api/signin` | `{usernameEmail, password}` | status, or `{twoFactor: {method}}` |
| POST | `/api/signin/two-factor` | `{code}` | status |
| POST | `/api/signout` | `{}` | status |
| GET | `/api/credits` | | `{videoCredits}` |
| POST | `/api/route` | `{text}` | `{tool, hints, scores}` |
| POST | `/api/photos` | `{name, dataBase64}` | `{photoId, name, size, type}` |
| POST | `/api/quote` | `{tool, options, count?}` | `{tool, credits, usd?, count, raw}` |
| POST | `/api/jobs` | `{tool, ...spec, confirmPrice}` | `{job}` |
| GET | `/api/jobs` | | `{jobs}` |
| GET | `/api/jobs/<id>` | | `{job}` |
| GET | `/api/creations` | `?filter=all|photos|videos|episodes` | `{items, remoteError?}` |
| GET | `/api/creations/<id>/file` | | media bytes |
| POST | `/api/creations/<id>/download` | `{}` | `{item}` |
| POST | `/api/creations/<id>/delete-local` | `{}` | `{item}` |
| POST | `/api/creations/open-folder` | `{id?}` | `{opened}` |
| GET | `/api/brandkit` | | `{brandkit, suffix}` |
| POST | `/api/brandkit` | `{name, slogan, colors, style, logoPhotoId?}` | `{brandkit, suffix}` |
| GET | `/api/brandkit/logo` | | image bytes |
| GET | `/api/skills` | | `{skills, balance}` |
| GET | `/api/telenovela/series` | | `{series}` |
| POST | `/api/telenovela/series-get` | `{id}` | `{series, characters, episodes}` |
| POST | `/api/telenovela/series-save` | `{id?, title, setting}` | `{series}` |
| POST | `/api/telenovela/character-save` | `{seriesId, id?, name, photoUrl, description, voice, personality}` | `{character}` |
| POST | `/api/telenovela/episode-new` | `{seriesId}` | `{episode}` |
| POST | `/api/telenovela/episode-save` | `{id, idea, title, scene, lines}` | `{episode}` |
| GET | `/api/telenovela/config` | | Petiht's config (prices, durations) |

Free long calls (`tn_write`, `tn_describe`, character photo upload) go through `/api/jobs`.

Body caps: 64 KiB for JSON routes, 16 MiB for `/api/photos` (a 10 MiB photo in base64 is ~13.4 MiB).

## 7. Errors (code → plain words, translated in the page)

`UNAUTHORIZED`, `BAD_REQUEST`, `TOO_LARGE`, `NOT_FOUND`, `NOT_CONFIGURED` (add the API key and secret in Settings), `NOT_SIGNED_IN` (sign in to Petiht), `BAD_API_KEY`, `BAD_BASE_URL`, `PETIHT_UNREACHABLE`, `PETIHT_TIMEOUT`, `NOT_ENOUGH_CREDITS`, `PRICE_CHANGED`, `CONFIRM_PRICE_REQUIRED`, `VERIFIED_ONLY`, `TWO_FACTOR_REQUIRED`, `MEDIA_HOST_NOT_ALLOWED`, `BAD_IMAGE`, `PETIHT_ERROR` (Petiht's own message, scrubbed), `INTERNAL`.

## 8. MCP server

- Protocol: JSON-RPC 2.0, one message per line on stdin/stdout; `initialize` (protocol `2024-11-05`), `notifications/initialized`, `ping`, `tools/list`, `tools/call`. Logs go to stderr only.
- Tools:
  - `petiht_credits {}` → balance and username.
  - `petiht_restore_photo {photo_path, prompt?, use_brand_kit?, confirm_price?}`.
  - `petiht_make_video {prompt, photo_path?, duration?, aspect_ratio?, resolution?, use_brand_kit?, confirm_price?}`.
  - `petiht_job_status {job_id}` → job; while polling, makes one status call when no worker owns it.
  - `petiht_list_creations {filter?, limit?}`.
- Paid tools without `confirm_price`: return `{started: false, price, how_to_confirm}`. Wrong `confirm_price`: `isError: true`, `PRICE_CHANGED`/mismatch with the fresh price. Nothing paid is called in either case.
- MCP jobs run in the MCP process's threads and write the same job and creation files, so the page sees them.

## 9. Page

- `PetihtStudioPage` (state: status, credits, route result, active tool, jobs, gallery, settings open, language).
- Header: title, credits badge (`#F5C518`, text `#1A1300`), username, Settings button.
- Command bar: label "What do you want to make?", input, yellow `Sparkles` icon, red Make button. Typing calls `/api/route` (debounced 250 ms). "Picked: Video · change" line. Make opens the picked tool's panel with the text as prompt and the hints applied.
- Chips (radiogroup semantics, arrow keys): Restore, Video, Telenovela, Skills, Brand kit.
- Panels: `RestorePanel` (single or many photos → batch), `VideoPanel`, `TelenovelaPanel`, `SkillsPanel`, `BrandKitPanel`. Shared pieces: `DropZone` (dashed, keyboard: Enter/Space opens the file picker; accepts a folder with `webkitdirectory`), `PromptBox` (counter: words for Restore, characters otherwise), `ChoiceCards` (radiogroup), `PriceCard` (light card, Haiti blue text: "Petiht price: 21 credits ($0.21)"), `MakeButton`.
- Confirm step: Make shows the price and a "Confirm and make" button; the job is started only after that.
- Jobs strip: live status per job (polling every 2 s while any job is active).
- Gallery: filter tabs, grid of cards; actions visible on hover and on focus-within.
- Settings drawer: base URL, API key and secret (`type=password`, empty after save, "saved" indicator only), sign in form, two-factor code field, sign out, language.
- Colors: page `#0F1216`, panels `#171B21`, borders `#2C333D`, text `#F2F4F7`, muted `#B9C0CA`, yellow `#F5C518`, red `#D21034` (white text, 5.6:1), light cards `#F4F6FB` with blue `#00209F` (11.9:1) and text `#121826`. Focus ring 3 px `#F5C518` on dark, `#00209F` on light. No purple.

## 10. Testing strategy

- `tests/fake_petiht.py`: ThreadingHTTPServer implementing every endpoint above. It checks `x-api-key`, `abs(now - x-timestamp) ≤ 300`, `x-signature`, and `x-auth-token` on every route except `auth/*`; records every request; has knobs (price, balance, polls until done, failing photo names, two-factor user, unreachable).
- pytest units: client signing and errors, store, account, router, pricing, jobs (fast polling), batch, creations, brandkit, telenovela, MCP over a real subprocess, HTTP server over a real loopback socket with gateway-style signatures (walks the route table).
- Secrets: a test signs in, uses every route, and asserts the key, secret, token and password never appear in any answer, any log record (caplog) or the job/creation files; the credentials file holds no password.
- UI: source checks (no purple hex, no Tailwind arbitrary values, labels), bundle imports only host modules, real-browser layout test (sections not clipped, page scrolls, Make visible, command bar routes, contrast of key text ≥ 4.5).
- Smoke: `tools/smoke_run.py` starts the real backend on Kiro Crew's bundled Python against the fake Petiht.
