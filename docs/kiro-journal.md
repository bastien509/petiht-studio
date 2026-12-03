# Petiht Studio · build journal

One entry per step: what was done, what failed, test results. Only things that were actually run are reported as run.
(TASK.md names this file `docs/kiro-crew-journal.md`; the owner's instructions for this build name it `docs/kiro-journal.md`, which is the one kept.)

## Step 0 · Reading (Kiro IDE, Kiro agent)
- Read TASK.md, the Dokiman Desk reference app (manifest, server, UI build, tests, smoke run), and the Petiht source (read-only): `includes/functions.php` `valid_api_request`, Flutter `sendAPIRequest`/`getSecureHeaders`, `apis/php/modules/auth`, `class-user.php` `sign_in` / `two_factor_authentication`, `quick_post.php`, `goat_studio.php` (upload, status, charge), `petiht_pro.php`, `telenovela.php`, `skills.php`, `wallet/controller.php`, and the matching Flutter screens.
- Findings that shaped the design:
  - Petiht has no `ai/petiht-pro/config`. Video kreyol prices are computed on the server by `video_credits_omni_flash_i2v_cost_vc(duration, resolution)`, and `ai/telenovela/config` returns that same function's table (`costs_by_duration`). The Flutter Video kreyol screen computes the price locally; this app takes it from Petiht instead.
  - `ai/quick-post/generate` accepts `price_seen` and refuses a raised price (`price_changed`). Video and Skills have no such check, so the backend re-reads the price right before the paid call.
  - `ai/skills/catalog` is empty without an `x-app-build` header.
  - Sign-in accepts `device_type: D` (Desktop). Two-factor answers `data: {2FA: true, user_id, method}`; `auth/two_factor_authentication` takes `two_factor_key` and `user_id` and answers like sign-in (`token`, `user`).
  - Kiro Crew 0.14.1: `agentTools` are first-party only, so the app ships an `mcpServers` stdio entry. The gateway proxy cuts a request after 30 s, so long work runs as background jobs.
- Checked tools: Kiro Crew's bundled Python is 3.12.16 (has `requests`, no pytest); Node 22.13.1; Chrome and Edge present.

## Step 1 · Steering, spec, hook
- Wrote `.kiro/steering/` product.md, tech.md, structure.md, security.md (the eight hard rules).
- Wrote `.kiro/specs/petiht-studio/` requirements.md (EARS, R1-R13), design.md, tasks.md.
- Added the agent hook `.kiro/hooks/backend-tests-on-save.json` (PostFileSave on `backend/**.py`: run the backend tests).
- Scaffolded once with `kirocrew app init --backend --ui` into a temporary folder inside this app to compare with Dokiman Desk; nothing new, removed it.

## Step 2 · Skeleton and Petiht client
- `app.json`, LICENSE, .gitignore, `tools/make_icon.py` → `assets/icon.png` (256 px, Haiti blue, yellow sparkles, red dot; viewed, correct). Manifest validated with Kiro Crew's own `AppManifest.from_dict(...).validate()`: no errors.
- `.venv` (Python 3.12.10) with pytest 9.2.0.
- Wrote `backend/studio/petiht.py`.
- **Failed:** the save hook ran `pytest tests -q -m "not browser"` right after `petiht.py` was saved: ImportError, `tests/conftest.py` imports `fake_petiht`, which did not exist yet. Expected at this point; the fake server is the next task.

## Step 3 · Fake Petiht, store, account, router, pricing, jobs, gallery (tasks 2-6)
- `tests/fake_petiht.py`: a local HTTP Petiht that checks `x-api-key`, `x-timestamp` (±300 s), `x-signature` and `x-auth-token` exactly like `valid_api_request` / `isUserAuthenticated`, records every request, and mirrors the response shapes of the modules read in step 0. Knobs: prices, balance, polls until done, failing generations, two-factor, dropped answers.
- `backend/studio/`: store.py, account.py, router.py, pricing.py, creations.py, brandkit.py, telenovela.py, jobs.py, service.py.
- The save hook ran after every backend save. Until `server.py`, `mcp_server.py` and the UI bundle exist, three manifest tests fail by design (`test_mcp_server_entry`, `test_referenced_files_exist`, `test_bundle_imports_only_host_modules`); every hook run up to jobs.py: 26 passed, 3 failed (those three).
- **Failed, fixed (real bug found by a test):** `test_skill_run` showed that `data/upload` was sent without the `type=photos, handle=publisher, multiple, name, guid` fields the Flutter `uploadImage` sends; the fake refuses that, as Petiht would. Added the fields.
- **Failed, fixed (Windows):** `test_price_change_after_confirmation_stops_before_the_paid_call` hung: `os.replace` of a job file raised `PermissionError [WinError 5]` while the test thread was reading the same file, and the crash handler's own save failed the same way, so the job stayed "uploading". Fix: `write_json` tries the replace again for up to ~1 s on PermissionError (local file only), and the crash handler no longer lets a failed save escape.
- **Failed, fixed (test data):** `test_restore_word_limit_counts_the_brand_kit` did not raise: the slogan is capped at 120 characters, so the 45-word slogan became 40 words and the total stayed under 50. Rewrote the test so 9 + 40 words pass without the Brand kit and fail with it.
- Result: `pytest tests -q -m "not browser"`: **84 passed, 3 failed** (the three waiting manifest tests); then `tests/test_creations.py`: **7 passed**. Tasks 2-6 ticked.

## Step 4 · HTTP server (task 7)
- `backend/server.py`: one route table (27 routes), the Dokiman Desk gateway check (host `verify_proxy_request` + v2 replay cache, documented v1 fallback), body caps (64 KiB JSON, 16 MiB for photos), binary media answers. 401 is reserved for the gateway signature; app refusals use 409/402/422/502/504, because the dashboard SDK treats some 401s as its own session ending.
- **Failed:** the hook run after saving `server.py` timed out at 240 s. A verbose run under `timeout 150` showed every test finished in 36 s (4 failed, 90 passed) but the process never exited. Two causes:
  1. `ThreadPoolExecutor` worker threads are joined at interpreter exit; a job still waiting on a stopped fake Petiht kept pytest alive. Replaced the pool by daemon threads behind a semaphore (job state is on disk; `resume_all()` picks polling back up).
  2. Two job tests failed with "That job is not here": on Windows, reading a job file while another thread replaces it raises PermissionError, which `read_json` treated as "missing". `read_json` now tries again briefly on PermissionError.
- After the fix: `pytest tests -q -m "not browser"`: **92 passed, 2 failed** (waiting for `mcp_server.py` and the UI bundle), exits normally in 36 s.
- `tests/test_server.py`: **31 passed**: `/health` is the only unsigned route; each of the other 26 routes answers 401 without a signature, with a wrong secret and with a stale one, and Petiht receives nothing; the signature covers the body; the full flow over HTTP (settings, failed and good sign-in, credits, routing, photo, quote, refused unconfirmed job, confirmed job to done, gallery, media bytes, open folder, delete local copy, brand kit, skills, telenovela, sign-out) never puts the key, secret, password or token in a page answer, a log record or a job file. Task 7 ticked.

## Step 5 · MCP server (task 8)
- `backend/mcp_server.py`: stdio JSON-RPC 2.0, five tools. It shares `studio` and the data folder with the backend instead of calling the backend's routes, because those accept only gateway-signed requests and this process has no gateway secret. Jobs record an owner (`server` or `mcp`); a job the other process left mid-poll for more than 5 minutes is taken over, polling only.
- `tests/test_mcp.py` runs the server as a subprocess like Kiro Crew does: tools listed; credits; both paid tools without `confirm_price` return Petiht's price and Petiht receives no upload and no generate; a wrong `confirm_price` returns `PRICE_CHANGED` with Petiht's price and spends nothing; the confirmed restore runs to `done`, the file is in `data/creations/`, `petiht_list_creations` lists it and the dashboard side sees it (`source: mcp`); not set up → a message pointing to the dashboard; bad paths, non-images, unknown tools and methods refused; the key, secret and password never appear on its stderr.
- `pytest tests -q -m "not browser"`: **131 passed, 1 failed** (`test_bundle_imports_only_host_modules`, the UI is task 9), 72 s. Task 8 ticked.

## Step 6 · Page (task 9)
- `ui/`: same toolchain as Dokiman Desk (React 18.3.1, Vite 8.3.4, TypeScript 5.9.3, lucide-react 1.7.0), host modules external. Files: `api.ts` (client over `useAppApi()`, media through `api.raw()` as blob URLs), `theme.ts` (Haiti palette and one scoped stylesheet for hover and `:focus-visible`), `ui.tsx` (drop zone, prompt box with counter, choice cards, price card, notices), `panels.tsx` (Restore with batch, Video, Telenovela, Skills, Brand kit; one shared "Petiht price → Make → Confirm and make" flow), `StudioPage.tsx` (header with credits badge, Settings, command bar, chips, jobs, gallery), catalogs `en`, `ht`, `fr` (202 keys each).
- The page does not use `@kirocrew/app-sdk/ui`: its buttons carry the host's accent color. Checked that the host's `/vendor/lucide-react.mjs` exports every icon the bundle imports (19 of 19).
- `npm run typecheck`: clean. `npm run build`: `dist/index.mjs` 113 kB, imports only `@kirocrew/app-sdk`, `react`, `react/jsx-runtime`, `lucide-react`.
- `ui/test/layout.test.mjs` (headless Chrome, 600 px shell): sections not clipped, scrolls, no horizontal overflow, last gallery tile reachable; Make is `#D21034` with white text (5.43:1); credits badge `#F5C518` (11.33:1); every visible text ≥ 4.5:1; no purple in any computed color; every control named; Tab shows a 3 px focus ring; typing "a 10 second video of my shop" shows "Tool picked: Video · 10 s", Enter opens Video with 10 s chosen and the price from the API.
- **Failed, fixed (test):** the first run failed "Enter in the command bar opens the Video panel": a DevTools `keyDown` without `text: "\r"` does not submit a form. The page was right; the test now sends Enter like a real key press.
- **Found by looking at the screenshot, fixed:** the selected chip's icon was yellow on the yellow chip (invisible), because the inline `color` prop beat the stylesheet. The chip icon color now comes from the stylesheet, and the browser test checks every chip icon is ≥ 3:1 against its chip. Also a yellow focus outline showed around the whole panel after the page moved focus to it by script; removed for programmatic-focus targets (`tabindex=-1`), Tab focus rings unchanged.
- **Failed, fixed:** the new `tests/test_ui_source.py` found purple pixels: 8 in the icon, where the red dot's anti-aliased edge blended with Haiti blue (red + blue = purple), and 129 in the screenshot (sub-pixel text anti-aliasing fringes). The icon's red dot now has a yellow ring; the browser runs with `--disable-lcd-text`. The source checks also flagged the word "purple" in two comments (reworded).
- `docs/img/stub-host-video-panel.png`: a screenshot of the page in the **stub host** (fake data), not in Kiro Crew.
- Result: `pytest tests -q` (browser test included): **145 passed** in 76 s. Tasks 1.2 and 9 ticked.

## Step 7 · Smoke run on Kiro Crew's Python (task 10.1)
- `tools/smoke_run.py` starts the fake Petiht, the real `backend/server.py` and `backend/mcp_server.py` as child processes on Kiro Crew's bundled Python (3.12.16), and signs requests like the gateway.
- **Failed, fixed (tool):** the first run timed out polling the job. The smoke script piped the backend's log output and never read it; once the pipe filled, the backend blocked on logging. The script now writes the log to a file.
- **Failed, fixed (real bug):** the MCP server answered `tools/list` with bytes that were not UTF-8 ("Kreyòl" in cp1252). On Windows a piped stdout uses the locale code page; the pytest MCP tests had passed only because they set `PYTHONIOENCODING=utf-8`. The server now sets UTF-8 on stdin/stdout itself; the tests no longer set the variable and check that "Kreyòl" arrives intact.
- Smoke result: **passed**. `hostGaps: []` (the backend used Kiro Crew's own `verify_proxy_request`), unsigned `/api/status` → 401, sign-in, credits 500, Kreyòl routing → video, quote 21 credits ($0.21), unconfirmed job → 409 `CONFIRM_PRICE_REQUIRED`, confirmed restore → done, 1 photo in the gallery, media bytes served, 1 generate call at the fake Petiht, no header failures; MCP lists the 5 tools and the unconfirmed restore returns the price without a generate call; no password in the data folder, the secret only in `credentials/`, no key, secret or password in either log.
- `pytest tests -q -m "not browser"` (the hook's command) after the fix: **144 passed, 1 deselected** (the browser test).

## Step 8 · README, install (tasks 10.2, 10.3)
- README.md (what, who, features, credits rules, install, setup, MCP tools, weekly content plan as a `kirocrew cron add` example that only asks, security, tests, how it was built), `docs/img/README.md` (one real stub-host screenshot, four placeholders for Kiro Crew screenshots).
- **Caught before it shipped:** the README first said the browser test makes 24 checks; counted the PASS lines: 21. Corrected.
- Manifest validated with Kiro Crew's `AppManifest.validate(app_root)`: no errors, nothing unchecked.
- `kirocrew app install ./petiht` (Kiro Crew 0.14.1): `✅ installed petiht-studio v0.1.0`. `kirocrew app info petiht-studio`: `enabled: false`, origin local, `credentialMasks: ["credentials/"]`, `mcpServers` entry present. Installed copy: `C:\Users\admin\.kiro\crew\apps\petiht-studio`, 1.2 MB (the installer skips `.venv`, `node_modules`, `.git`). Not enabled, not trusted: that is the owner's step in the dashboard.

## Final entry
**Works (run and verified here):**
- Backend on Kiro Crew's own Python with Kiro Crew's own gateway check; every signed route refuses unsigned, wrong and stale requests.
- Settings, sign-in, two-factor, sign-out against a fake Petiht that checks the real headers; password never stored; secrets never in page answers, logs, job files or MCP output.
- Prices from Petiht's endpoints; nothing paid without a matching confirmation; price changes stop before the paid call; a paid request is never sent twice.
- Restore, batch restore, Video, Telenovela (series, cast, free write, paid video), Skills, Brand kit, gallery (local + Petiht, filters, keep, delete, open folder), live jobs, resume after restart.
- MCP server with five tools; paid tools refuse without `confirm_price`.
- Page: typecheck, build, real-browser test (layout, contrast, no purple, labels, focus ring, command bar flow) in a stub host.

**Not verified:**
- Anything against the live Petiht API (by rule; field names and shapes come from reading the Petiht PHP and Flutter source).
- The page inside the Kiro Crew dashboard, and the MCP tools from a real Kiro Crew agent session: the app is installed but not trusted or enabled.
- The MCP server under a Linux sandbox that masks `credentials/` from agent processes (the tools then say so; that message is tested, the masking is not).
- Kreyòl and French texts by a native speaker.
- The weekly cron example was not registered or run.

**Test counts (last runs):** `pytest tests -q`: **145 passed** (includes the real-browser test); `pytest tests -q -m "not browser"`: **144 passed, 1 deselected**; `node ui/test/layout.test.mjs`: **passed, 21 checks**; `tools/smoke_run.py` on Kiro Crew's Python 3.12.16: **passed**.

## Step 9 · After the owner's live test: investigation (task 11)
The owner tested the installed app in Kiro Crew with a real Petiht account: sign-in, prices and generation work; gallery media did not display (Petiht items never, a restored 3.2 MB PNG neither), and the selected Video chip showed an empty spot. Spec first: R14-R17 and tasks 11-14 added; `tech.md` now allows Pillow and ffmpeg as optional, feature-detected helpers.

What was checked (read-only):
- **Gateway proxy** (`kiro_crew/apps/routes_proxy.py`): relays status, headers (only hop-by-hop dropped) and body chunk by chunk, `auto_decompress=False`, no response size cap, no content-type change. The 30 s total timeout covers relaying the body too (only `text/event-stream` is exempt).
- **SDK**: `raw(path, init): Promise<Response>` is part of the published `AppApi` (`/vendor/kirocrew-app-sdk.d.ts`); it throws on HTTP errors but a 202 counts as success.
- **CSP** of the dashboard document: `img-src 'self' data: blob: https:`, `media-src 'self' blob:`. Pages run in the dashboard document (the `media-src 'none'` in `app_frame.py` is for `contributes` frames).
- **The app's own backend log** (`~/.kiro/crew/apps/petiht-studio/data/logs/backend.log`): `GET /api/creations` every 2 s while a job ran (the gallery reloaded on every render, because the translation function was a new object each render), and one `GET /api/creations/<id>/file`, no error after it.
- **Live gateway**, with a 5-minute dashboard token from `kirocrew token --ttl 5m`: the file route answered 200, `image/png`, `Content-Length: 3226437`, byte-identical to the file on disk, 48 ms.
- **Live page** in headless Chrome (same token, page loaded and inspected, nothing saved or generated): the local photo card **did display** (blob URL, natural width 1536); all Petiht gallery cards showed "On Petiht. Press Keep a copy to see it here." (no media path, as reported). Selecting the Video chip drew its icon dark on yellow (installed bundle = repo bundle, same SHA-256). So neither the local-photo failure nor the empty chip spot reproduced on this build; the chip spot matches the yellow-on-yellow bug fixed in step 6, which a cached bundle would still show.
- Side effects of this check, to be clear: three short-lived (5 min) dashboard tokens and sessions were created; the page made its normal read-only Petiht calls (status, credits, gallery; one free price quote when the Video panel opened). No paid call, no file or setting changed. Probe scripts and screenshots stayed in `.probe/` (git-ignored, not shipped), and the temporary Chrome profiles were deleted.
- Kiro Crew's bundled Python has Pillow 13.0.0 (JPEG and WebP); `ffmpeg` 9.1 is on this machine's PATH, not bundled.

Fix plan (design §11): a media backend with previews and a cache for Petiht items; thumbnails instead of 3 MB PNGs in cards; retry and error state instead of "Loading…" forever; no gallery reload loop; a preview dialog; upload previews; chip icon color from state.

## Step 10 · Media backend (task 12)
- `backend/studio/media.py`: `full` and `thumb` for local creations (`cr-…`), Petiht videos (`pp-…`) and skill pictures (`sk-…`). Petiht media is downloaded once into `data/cache/media/` with the existing `PetihtClient.download` (allowed hosts, no Petiht headers), capped at 300 MB per file, cache budget 2 GiB oldest-first. Previews in `data/cache/thumbs/` (JPEG ≤ 480 px via Pillow, alpha flattened on the card color; the original when Pillow is missing or the image is broken). Videos: Petiht's `image_url` as poster, else an ffmpeg frame when ffmpeg is on PATH, else `NO_POSTER`. Downloads not done after 20 s answer 202 `MEDIA_PREPARING` and continue in the background; a failed download is remembered for 30 s. "Delete local copy" also deletes the preview.
- Routes `GET /api/media/<mid>/thumb|full` (signed like every route); keep-a-copy now accepts short Petiht ids such as `pp-1`, which the old id pattern refused. The route-signature test now fails if a route pattern is not made concrete, so new patterns cannot slip past it.
- `.venv`: Pillow 13.0.0 (the version Kiro Crew bundles).
- **Failed, fixed (test data):** `test_local_photo_thumb_is_a_small_jpeg_and_full_is_the_original`: the synthetic PNG compressed to 11.7 KB, so "the preview is 5× smaller" did not hold (3.5 KB JPEG). The test now uses a photo-like 3+ MB PNG, like the restored photo in Kiro Crew.
- `tests/test_media.py` + the new server test: **49 passed** (media and server files). Hook run (`-m "not browser"`) after wiring the routes: 146 passed.

## Step 11 · Page: gallery pictures, preview, upload previews, chip icon (task 13)
- `ui/src/gallery.tsx` (new): `useMedia` loads `thumb` or `full` through the SDK's signed `raw()` as a blob URL, aborts on unmount, revokes old URLs, asks again on 202 (up to 20 times), and shows "Preview not available" + Retry or "No picture yet" instead of "Loading…" forever. Cards: the picture is a button (Open … large / Play …), videos and episodes get a play mark, actions sit on the picture and appear on hover and keyboard focus. `Preview` dialog: full photo or the video playing (`controls autoPlay`), Download, Open folder, Close; Escape and backdrop close it; focus moves to Close, stays inside, and returns to the card.
- `ui/src/ui.tsx` `DropZone`: one photo → thumbnail (contain, rounded, dark), name, size, Replace, Remove (Add more in Restore); several → count, grid with a named Remove on each, Add more, Remove all; object URLs revoked when the files change. Used by Restore, Video, Telenovela cast photos and Skills.
- `StudioPage.tsx`: `t` memoised per language and the gallery's load no longer depends on it (the reload loop); chip icon color from state.
- `api.ts`: `thumbUrl`/`fullUrl` replace `mediaUrl`; a 202 is turned into `MEDIA_PREPARING`. Catalogs: 216 keys in each of en, ht, fr. All 21 icons in the bundle checked against the host's `/vendor/lucide-react.mjs`.
- Browser test, now 49 checks, new: upload previews with real PNG files set through DevTools (single: thumbnail contain + rounded + dark, the file itself at full sharpness, name and size, Replace/Remove, Remove empties; batch: count, 3 thumbnails, a named Remove each, "3 × 21 credits", removing one leaves 2); gallery: every tile has its picture (7) or a "No picture yet" placeholder (1), Petiht items included, play marks on videos only, every picture a named button, a "still fetching" picture asked again until ready (3 tries), cards load only previews, **no gallery reload while a job polls**; card actions hidden at rest and shown on hover and focus; large preview opens with the full photo, Download/Open folder/Close, focus on Close, Open folder reaches the backend, Escape closes and focus returns, a video opens playing with controls; the selected Video chip draws its icon (8 shapes, contrast 11.33:1).
- **Checked that the reload check catches the old bug:** with the old code put back for one run (a new `t` each render, `t` in the gallery's load dependencies), the check failed: "3 reloads in 2.5 s". Restored the fix: passes.
- **Failed, fixed (test):** "batch: count and a grid of 3 thumbnails" and "removing one leaves 2": the test expected "3 photos", the existing catalog text is "3 photos chosen". Test aligned with the catalog.
- **Found by looking at the screenshot, fixed:** cards had a tall empty area under the title (the action row, invisible at rest, still took its space), and on the video without a poster the film icon sat under the play mark with the text running across it. Actions now overlay the bottom of the picture (icon buttons with names and tooltips), and the placeholder text sits under the play mark. A new browser check covers the actions on hover and focus.
- `typecheck` clean, `dist/index.mjs` rebuilt: 131 kB, imports only `@kirocrew/app-sdk`, `react`, `react/jsx-runtime`, `lucide-react`.

## Step 12 · Screenshots, docs, results (task 14)
- `docs/img/`: stub-host screenshots made by the browser test (`PS_SHOT_DIR`): `stub-host-video-panel.png` (retaken), new `stub-host-gallery.png`, `stub-host-preview.png`, `stub-host-upload-single.png`, `stub-host-upload-batch.png`. Viewed each. All pass the no-purple pixel test. No screenshot was taken from the owner's real gallery (personal photos).
- README: gallery previews, large preview, upload previews, optional Pillow/ffmpeg, the media cache in the security table, updated test results, Sync to update the installed copy.
- `tools/smoke_run.py` on Kiro Crew's Python 3.12.16: **passed**, now including `/api/media/<id>/thumb` → 200 `image/jpeg` (its Pillow 13.0.0) and `/full` → 200 `image/png`.
- Final runs: `pytest tests -q` (browser test included): **167 passed**; `pytest tests -q -m "not browser"` (the hook's command): **166 passed, 1 deselected**; `node ui/test/layout.test.mjs`: **passed, 49 checks**.
- Not verified: the new build inside Kiro Crew (not re-installed, since this round must not touch anything outside this folder; it needs a Sync), Petiht's real `image_url` values as posters (shape read from `petiht_pro.php`, values not seen), ffmpeg on the owner's PATH as the gateway sees it, real Petiht videos through the 202 path.

## 2026-12-03 · Live test feedback round (outside Kiro)

**Tooling:** done outside Kiro, at the founder's request, after the founder tested the app live in Kiro Crew with a real Petiht account (sign-in, prices and generation worked).

- **Logo:** `assets/icon.png` and the header logo now come from the founder's Petiht logo (`assets/brand/petiht-logo-128.png`, made by `tools/make_icon.py`). No purple pixels (checked).
- **Header:** logo, title and subtitle on the left; credits pill (yellow, dark text), user chip and Settings on the right; wraps on narrow windows.
- **Story video** (`ui/src/story.tsx`, jobs `story_analyze` and `story`): the mobile app's Story Studio. Photo → `ai/petiht-pro/upload` → `ai/story-studio/analyze` (scene, place, up to 4 people) → the user edits people (description, speech or silent), actions with @Person tags (checked against the cast), length/shape/quality → Petiht's video price → `ai/story-studio/generate` → `ai/petiht-pro/status`. Pro only: Petiht's `pro_required` answer becomes a plain `PRO_REQUIRED` message. Quick video (Video kreyol) is the second tab.
- **Telenovela** (`ui/src/telenovela.tsx`): series list, series page (cast with photos, episodes, watch, edit, delete), character page (photo + describe, name, voice, personality, edit, delete), episode page (idea + tags, write, scene, line-by-line dialogue with speaker, word budget from `ai/telenovela/config`, shape, quality, price, make). New backend actions `series-delete`, `character-delete`.
- **Media by URL:** `GET /api/media-url/thumb|full?u=` for cast photos and episode videos; the URL must pass `media_allowed` (same host rule as every download), cached under `data/cache/`.
- **Large viewer** (`ui/src/lightbox.tsx`) for uploads, gallery, episodes: Previous/Next, arrow keys, Esc, focus kept inside.
- **Gallery redesign:** picture-first 4:5 cards, title and source on the picture, type badge, filter counts from one list, Previous/Next in the preview. Fixed: the "No picture yet" text overlapped the play mark on videos without a poster.
- **Tests added:** `tests/test_story.py` (analyze, generate fields, price, cast and tag checks, Pro-only, deletes, media-by-URL host rule): 10 passed. Browser test: header and logo, the chosen photo opens large, Story video (photo, Petiht's people, tag buttons, Make explains what is missing), Telenovela (series list, cast photos, episodes, watch, written episode lines and word budget).
- **Found while testing:** the browser test reused a photo whose temporary folder had been deleted, so its blob could not be read; the Story check now has its own folder. Haiti red was used for a series icon (a source test caught it; red stays for Make only).
- **Results:** `pytest tests -q -m "not browser"`: **181 passed, 1 deselected**; `node ui/test/layout.test.mjs`: **passed, 61 checks**.
- **Not verified yet:** the new build inside Kiro Crew (needs Sync), Story video against the live Petiht with a Pro account.
