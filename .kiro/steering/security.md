---
inclusion: always
---
# Security rules (hard rules, TASK.md section 2)

These are not trade-offs. A change that breaks one of them is wrong even if every test passes.

1. **Petiht source is read-only.** `C:\Users\admin\ai2pro\community2` is reference only. Never edit, create or delete anything there, or anywhere outside this app folder. Read it to mirror request fields and response shapes; never invent fields.
2. **No secrets in the repo.** The Petiht system API key and secret are typed once in Settings and stored only in `data/credentials/petiht.json` (the `credentials/` folder is in `credentialMasks`). Never log them, never return them to the page, never put them in error text, never write them to tests' fixtures that are committed. The page only learns `configured: true/false`. Settings fields for them are write-only.
3. **The Petiht password is never stored.** Sign-in sends it once to `auth/signin`; only the returned auth token is stored (same masked folder). Sign out deletes the token. The password is never logged, never kept in memory past the request, never echoed.
4. **All Petiht calls go through the app's Python code**, which signs them. The page never calls petiht.com directly, and never loads Petiht media URLs directly; the backend downloads media into `data/creations/` and serves it.
5. **Credits are priced and charged only by Petiht.** Show the price Petiht's config endpoint returned before the user confirms. Never compute a price locally (a batch total is the count times Petiht's unit price, labelled as such). A paid call needs a confirmation that equals the fresh Petiht price; if Petiht's price changed, refuse and show the new price. Never retry a paid call automatically, including after a timeout.
6. **Tests never call the live Petiht API.** Every test points the client at the fake Petiht server on 127.0.0.1. The client refuses a base URL that is not petiht.com (or a subdomain) over https, or loopback.
7. **Every backend route except `/health` checks Kiro Crew's gateway signature** (`X-KiroCrew-Proxy`, and v2 with a replay cache when the host provides it), exactly as Dokiman Desk does. Missing or bad signature: 401 before any work.
8. **No purple anywhere in the design.** No purple, violet or magenta colors in the page, the icon or the docs images; do not use host components whose default accent might be purple.

## Rules for Content Crew, Scheduled drops, Family Archive, Writers' Room (docs/next-features.md)
9. **No credit is spent without a price the user confirmed**, also by agents, schedules and the cron. A plan of several items shows **one total**, labelled as the sum of Petiht's prices, and needs one explicit yes for that exact total (`confirm_total`); the backend re-reads every price before starting and refuses if the sum changed. Each item's job still re-checks its own price.
10. **Nothing is posted to the Petiht feed without the user seeing it first.** Posting shows a preview (media, caption, privacy) and needs an explicit Post. The backend refuses to post a draft that was not previewed in the page, except through the MCP tool with `confirm_post: true` and the exact caption (which Kiro Crew's per-call tool approval shows the user). Agents and schedules prepare drafts; they post on their own only when the user turned on auto-post for that schedule, and only within its per-run price cap.
11. **Schedules have a price cap per run and per week.** A run whose fresh Petiht price passes either cap stops, spends nothing and asks (bell note / phone). Every schedule can be paused or deleted from the page; a paused schedule does nothing.
12. The Petiht source stays read-only; no secrets in the repo; tests use the fake Petiht server (and a fake Kiro Crew gateway for artifacts), never the live API.
13. **Kiro Crew interfaces:** only documented or published ones (CLI help, `app.json` fields, the app SDK types, the gateway routes apps are given tokens for). The app secret (`KIROCREW_PROXY_SECRET`) is only ever sent to the gateway origin Kiro Crew injected, after checking `KIROCREW_GATEWAY_ORIGIN_PROOF`, and only on loopback. Missing interfaces are written in the journal with the closest supported way.
14. **Shared pages (Artifacts, exported HTML) contain only what the user picked**: chosen photos, titles, captions. No prompts the user did not choose to include, no Petiht URLs that need a sign-in, no account data.

## Rules for creating a Petiht account (spec `.kiro/specs/registration/`)
15. **The sign-up password and its confirmation follow the sign-in rule**: local variables of `sign_up` only, blanked in the request body after the call and deleted, never stored, logged, echoed or put in error text (Petiht's messages are scrubbed of both before they reach the page). The page clears both fields as it sends.
16. **Validate on the backend before calling Petiht**: username `^[a-z0-9_.]{3,32}$`, email at most 200 characters with an `@`, password 6 to 256 characters (the bridge's limit for every field), the two passwords equal, names at most 60 characters, terms exactly `true`; otherwise `BAD_REQUEST` with the field, and Petiht is not called.
17. **Only the token, username and user id are kept**, in the masked `data/credentials/`, as for sign-in. While an account waits for its activation code, that token is kept as `pendingToken` (with the username and id), is never sent to the page, and is forgotten (and its Petiht session ended) on sign-out or "Back to sign in".
18. **Client-side cooldown**: the submit button is disabled until the answer comes back, and for 2 seconds after an error (sign-up, activation and resend).
19. **Demo mode** is a loopback API address only (a local demo Petiht): the page shows a DEMO banner and nothing goes to petiht.com.

## Rules for buying on petiht.com (spec `.kiro/specs/petiht-portal/`)
20. **Payment stays on petiht.com.** The app never takes payment, never asks for card or MonCash details, and never shows a price of its own for credits, Pro or wallet money. Its buttons only open the Petiht portal in the user's browser; what the user buys there is read back from Petiht (`wallet/balance`, `packages/status`).
21. **The portal link is a one-time sign-in code.** Ask Petiht for a new link (`studio/portal_link`) on every click and open it at once; never reuse or cache one. Never log it, store it, return it to the page, put it in an error or in a committed test fixture. The backend answers only `{opened, target}`.
22. **Open only the Petiht portal**: a link that starts with `https://petiht.com/portal/studio-login` (scheme https, host exactly `petiht.com`, that exact path, printable characters only). Anything else is refused and nothing is opened. In demo mode (rule 19) nothing is opened.
23. **Tests never buy anything and never create accounts on petiht.com**, and never open a browser (the opener is injected). The founder presses each button live.

## Also
- Validate input at the trust boundary (body size caps, types, enums for durations, ratios and resolutions, image type by magic bytes, path containment for files served from `data/`).
- MCP paid tools (`petiht_restore_photo`, `petiht_make_video`) refuse to start without `confirm_price` equal to the price Petiht just returned.
- Media downloads: https only (loopback http in tests), host must be petiht.com, a subdomain, the configured base host, or a host Petiht returned for this user's own uploads; size capped.
- No destructive actions on user files outside `data/`. "Delete local copy" removes only the file in `data/creations/`.
