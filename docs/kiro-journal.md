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
