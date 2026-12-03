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

## Also
- Validate input at the trust boundary (body size caps, types, enums for durations, ratios and resolutions, image type by magic bytes, path containment for files served from `data/`).
- MCP paid tools (`petiht_restore_photo`, `petiht_make_video`) refuse to start without `confirm_price` equal to the price Petiht just returned.
- Media downloads: https only (loopback http in tests), host must be petiht.com, a subdomain, the configured base host, or a host Petiht returned for this user's own uploads; size capped.
- No destructive actions on user files outside `data/`. "Delete local copy" removes only the file in `data/creations/`.
