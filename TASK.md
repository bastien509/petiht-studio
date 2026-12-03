# TASK: build "Petiht Studio", a Kiro Crew app

You are building a complete, installable **Kiro Crew app** in this folder. It brings the creative AI tools of **Petiht** (a Haitian social and AI-creation platform, petiht.com, with a Flutter mobile app) into the Kiro Crew dashboard. It is entered for Kiroween 2026: **Best Startup** and **Best Kiro Crew App** (judged on value/usefulness and technical innovation). Build it to production quality.

Keep a short build log in `docs/kiro-crew-journal.md`: one entry per step, what you did, what failed, test results. Be honest; never claim something you did not run.

## 1. Who it is for and why

Small creators, shops and families in Haiti and the diaspora already use Petiht on their phones to restore old family photos, turn a photo into a video, and make short Kreyòl telenovela episodes. Petiht Studio lets them do the same from their computer, inside Kiro Crew, with their existing Petiht account and credits, and lets their Kiro Crew agents make content for them.

## 2. Hard rules (security and safety)

1. **Never edit anything outside this folder.** The Petiht source at `C:\Users\admin\ai2pro\community2` is **read-only reference**. Do not change Petiht in any way.
2. **No secrets in the repo.** The Petiht API needs a system API key and secret. The user types them once in the app's Settings screen. The backend stores them in `data/credentials/petiht.json` inside the app's data folder, declared in the manifest's `credentialMasks` (`"credentials/"`), so Kiro Crew hides them from other sandboxed processes. Never log them, never send them to the page, never put them in error text. The page only learns "configured: true/false".
3. **The user's Petiht password is never stored.** Sign-in sends it once to Petiht's `auth/signin`; only the returned auth token is stored (same masked folder). Provide Sign out (deletes the token).
4. **All Petiht calls go through the app's Python backend**, which signs them. The page never calls petiht.com directly.
5. **Credits are Petiht's.** Petiht's server prices and charges every generation. Show the price the Petiht API returns (config endpoints) before the user confirms. Never compute a price locally, never retry a paid call automatically.
6. **Tests never call the live Petiht API** (it costs real credits). Use a fake Petiht server in tests.
7. Every backend route except `/health` must check Kiro Crew's gateway signature, exactly as the example app does (see section 5).
8. No purple anywhere in the design.

## 3. Petiht API facts (verified from the Petiht source)

- Base URL: `https://petiht.com/apis/php` (configurable in Settings). Endpoint paths below are appended, e.g. `https://petiht.com/apis/php/auth/signin`.
- Every request carries headers: `x-api-key: <system api key>`, `x-timestamp: <unix seconds>`, `x-signature: hex(HMAC-SHA256(key = <system api secret>, message = <the timestamp string>))`, and after sign-in `x-auth-token: <token>`. The server rejects timestamps more than 300 s off. See `includes/functions.php` (`valid_api_request`) and the Flutter helper `flutterversion/Source/lib/utilities/functions.dart` (`sendAPIRequest`, around line 750) for the exact behaviour.
- Sign-in: `POST auth/signin` with `username_email`, `password`, `device_name`, `device_type`, `device_os_version`, as in `flutterversion/Source/lib/screens/sign_in/components/sign_in_form.dart`. Read `apis/php` to see which `device_type` values are accepted and how the token comes back; handle the two-factor case with a clear message ("Sign in with the Petiht app to finish two-factor sign-in") if you cannot support it.
- Read these Flutter screens for the exact request fields, the upload flow (multipart), the polling (`status`) and the response shapes. Mirror them; do not invent fields:
  - **Restore photo**: `screens/feed/components/quick_post_screen.dart` → `ai/quick-post/config` (GET, prices), `ai/goat/upload` (multipart), `ai/quick-post/generate`, `ai/goat/status`. Server side: `apis/php/modules/ai/quick_post.php`.
  - **Video studio** (photo + prompt → short video, "Video kreyol"): `screens/feed/components/video_kreyol_screen.dart` → `ai/petiht-pro/upload`, `ai/petiht-pro/generate`, `ai/petiht-pro/status`, gallery `ai/petiht-pro/gallery`. Server side: `apis/php/modules/ai/petiht_pro.php`.
  - **Telenovela Kreyòl** (series with a saved cast): `screens/feed/components/telenovela_screens.dart` → `ai/telenovela/<action>`. Server side: `apis/php/modules/ai/telenovela.php`.
  - **Skills** (saved one-tap recipes): `screens/feed/components/ai_skills_screen.dart` → `ai/skills/catalog|run|status|gallery`. Server side: `apis/php/modules/ai/skills.php`.
  - Credits balance: find the endpoint the app uses to show video credits (search the Flutter `screens/settings` and wallet screens) and show it in the header.
- Downloading a result: the status/gallery responses contain the media URL; the backend downloads it into `data/creations/` so the user keeps a local copy.

## 4. Product

Design **"B · Gallery with one command bar"** (chosen by the founder), in Kiro Crew's dark dashboard:

- **Top: one command bar** "What do you want to make?" with a yellow sparkle icon and a red **Make** button (Haiti red `#D21034`). Typing "restore grandma's photo" or "a 10 second video of my shop" picks the right tool (simple keyword routing in Kreyòl, French and English, no AI needed; show which tool was picked and let the user change it).
- **Tool chips** under the bar: Restore · Video · Telenovela · Skills · Brand kit. Each opens a clean panel: dashed drop zone for the photo, prompt box with a character counter, choice cards, the price from Petiht, and the red Make button.
- **Gallery** below: the user's creations (local copies plus Petiht gallery), newest first, with filters (All, Photos, Videos, Episodes), hover actions: Download, Open folder, Copy link, Delete local copy.
- **Header**: credits balance badge in yellow `#F5C518` with dark text, the signed-in Petiht username, Settings.
- **Settings**: API base URL, API key and secret (write-only fields), sign in / sign out, language (English default, Kreyòl, French).
- **States**: empty gallery invitation, job progress with live status (polling), clear errors in plain words (not enough credits, signed out, Petiht unreachable).
- Accessible: labels on every control, keyboard usable, focus visible, contrast at least 4.5:1.
- Haiti blue `#00209F` for accents on light parts, yellow for icons and chips on dark, red only for Make. No purple.

**Our own ideas that make it better than the phone app:**
1. **Brand kit**: save a shop's name, logo, colours, slogan and preferred style once (local only). One toggle adds it to any prompt, so every video and photo stays on brand.
2. **Batch restore**: drop a whole folder of old family photos; the app restores them one by one, shows the total Petiht price first, asks once, and keeps going if one fails.
3. **Kiro Crew agent tools (MCP)**: expose the backend as MCP tools so the user's Kiro Crew agents can work with Petiht: `petiht_credits`, `petiht_restore_photo`, `petiht_make_video`, `petiht_job_status`, `petiht_list_creations`. Paid tools must require an explicit `confirm_price` argument equal to the price Petiht returned, so an agent can never spend credits by accident. Read how Kiro Crew apps declare MCP servers (`kirocrew app mcp --help`, and the built-in apps under `C:\Program Files\KiroCrew\resources\backend-dist\kirocrew-backend\Lib\site-packages\kiro_crew\apps\builtins\`).
4. **Weekly content plan** (if time allows): a Kiro Crew schedule/cron idea documented in the README, e.g. "every Monday, make one shop video from the Brand kit", always asking before spending.

## 5. How to build a Kiro Crew app here

Use the working, installed example app **Dokiman Desk** as your reference for structure and patterns:
`C:\Users\admin\ai2pro\project build with kiro\dokiman-desk` (read-only): `app.json` (manifest, `credentialMasks`, backend with auto port and `/health`, one UI page), `backend/server.py` (stdlib HTTP server and the gateway-signature check with Kiro Crew's `verify_proxy_request`), `ui/` (React page built to `ui/dist/index.mjs` with the Kiro Crew SDK, host modules external), `tests/` (pytest, including a real-browser layout test), `tools/smoke_run.py`.

- App id `petiht-studio`, display name **Petiht Studio**, author `Petit Sebastien`, license MIT, `defaultEnabled: false`, `permissions.network: true` (only to petiht.com), an icon in `assets/icon.png` (simple, Haiti blue and yellow).
- Backend: Python 3.12, standard library plus at most `requests` if Kiro Crew's bundled Python has it (check; otherwise `urllib`).
- Page: React + the Kiro Crew SDK, the same build setup as the example, committed `ui/dist/index.mjs`.
- Scaffold with `kirocrew app init` if it helps, then shape it like the example.

## 6. Tests (must pass before you finish)

- pytest with a **fake Petiht server** (local HTTP) that checks the headers: correct `x-api-key`, a fresh `x-timestamp`, a valid `x-signature`, the auth token after sign-in. Cover: sign-in success and failure, two-factor message, secret never returned to the page or logged, price shown equals the fake server's price, paid call refused without confirmation, job polling to done, download to `data/creations/`, batch restore with one failure, MCP paid tool refused without `confirm_price`, gateway signature required on every route except `/health`, keyword routing for the command bar (Kreyòl, French, English).
- A real-browser layout test of the page inside a stub host, like the example's `ui/test/layout.test.mjs`.
- Run them and record the counts in the journal.

## 7. Finish

1. `README.md`: what it is, who it is for, features, screenshots placeholders in `docs/img/`, install (`kirocrew app install ./petiht`, then trust and enable), setup (Settings: key, secret, sign in), MCP tools, security notes, test results, and an honest "How it was built" (built with Kiro Crew; anything done outside Kiro Crew is listed as "outside Kiro Crew").
2. `LICENSE` (MIT, Copyright (c) 2026 Petit Sebastien), `.gitignore` (`data/`, `node_modules/`, `.venv/`, `__pycache__/`).
3. Install it with `kirocrew app install` and confirm `kirocrew app info petiht-studio` shows it. Do not enable or trust it: the owner does that in the dashboard.
4. Final journal entry: what works, what was not verified, test counts.
