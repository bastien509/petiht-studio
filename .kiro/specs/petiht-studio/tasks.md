# Tasks: Petiht Studio

Tick a task only when its tests pass. Record each in `docs/kiro-journal.md`.

- [x] 1. Project skeleton
  - [x] 1.1 `app.json`, `.gitignore`, `LICENSE`, `assets/icon.png` (tools/make_icon.py), `.venv` with pytest, `tests/conftest.py`
  - [x] 1.2 Manifest test (fields, files exist, mask, MCP server entry) _(R1.1, R1.4)_
- [x] 2. Petiht client and fake Petiht server
  - [x] 2.1 `studio/petiht.py`: signed headers, JSON GET/POST, multipart upload, download with host allowlist and size cap, error mapping, scrub, base URL check _(R5, R3.5, R10.5)_
  - [x] 2.2 `tests/fake_petiht.py` that checks the headers and records requests _(R13.1)_
  - [x] 2.3 Tests: headers verified by the fake, errors mapped, no retry, base URL refused, scrub _(R5.1-R5.5)_
- [x] 3. Store and account
  - [x] 3.1 `studio/store.py`: atomic JSON, settings, credentials in `credentials/`, inbox, containment _(R3.2)_
  - [x] 3.2 `studio/account.py`: status, save settings, sign in, two-factor, sign out _(R3, R4)_
  - [x] 3.3 Tests: sign-in success and failure, two-factor message and code, password never stored, secret never returned _(R4, R3.3)_
- [x] 4. Command bar routing
  - [x] 4.1 `studio/router.py` with en/fr/ht keywords and hints _(R7.2)_
  - [x] 4.2 Tests in Kreyòl, French and English _(R7.2, R7.4)_
- [x] 5. Pricing
  - [x] 5.1 `studio/pricing.py`: quotes from Petiht config endpoints, confirm check _(R6.2-R6.5)_
  - [x] 5.2 Tests: price equals the fake's price, refused without confirmation, refused on change _(R6)_
- [x] 6. Jobs, creations, brand kit
  - [x] 6.1 `studio/creations.py`, `studio/brandkit.py`
  - [x] 6.2 `studio/jobs.py`: restore, video, telenovela, skill, free AI tasks, batch; no paid retry; resume polling _(R8, R9, R6.6, R10.4)_
  - [x] 6.3 Tests: polling to done, download to `data/creations/`, batch with one failure, unknown on lost paid answer, brand kit suffix, gallery merge and filters, delete local copy _(R8-R10)_
- [x] 7. HTTP server
  - [x] 7.1 `backend/server.py` + `studio/service.py`: route table, gateway check, body caps, file serving _(R2, section 6 of design)_
  - [x] 7.2 Tests: every route but `/health` needs the signature, full flow over HTTP, secrets never in answers or logs _(R2, R3.3)_
- [x] 8. MCP server
  - [x] 8.1 `backend/mcp_server.py` with the five tools _(R11)_
  - [x] 8.2 Tests over a subprocess: list tools, paid tool refused without and with a wrong `confirm_price`, job runs with the right one, creation listed _(R11)_
- [x] 9. Page
  - [x] 9.1 `ui/` setup like Dokiman Desk, SDK types, API client, i18n en/ht/fr _(R1.2, R12.5)_
  - [x] 9.2 Page: header, command bar, chips, panels, price confirm, jobs, gallery, settings _(R6.1, R7, R8, R9, R10, R12)_
  - [x] 9.3 Build `ui/dist/index.mjs`, typecheck
  - [x] 9.4 Tests: bundle imports, no purple, no arbitrary Tailwind values, i18n keys match, real-browser layout test _(R12, R13.2)_
- [x] 10. Finish
  - [x] 10.1 `tools/smoke_run.py` on Kiro Crew's Python against the fake Petiht
  - [x] 10.2 README (incl. MCP tools, security notes, weekly content plan, how it was built), `docs/img/` placeholders
  - [x] 10.3 `kirocrew app install`, `kirocrew app info petiht-studio` (not enabled, not trusted)
  - [x] 10.4 Final journal entry with test counts

## After the live test in Kiro Crew (3 Dec 2026)
- [x] 11. Investigate: gateway proxy and binary answers, `api.raw`, CSP, the live page (read-only) _(R14 findings)_
- [x] 12. Media backend
  - [x] 12.1 `studio/media.py`: full and thumb for local and Petiht items, cache under `data/cache/`, allowed hosts, size cap, Petiht poster, ffmpeg poster, Pillow thumbnails with fallback, preparing state, cache budget _(R14.1-R14.7)_
  - [x] 12.2 Routes `/api/media/<mid>/thumb|full`, short Petiht ids for keep-a-copy _(R14.1)_
  - [x] 12.3 Tests _(R14)_
- [x] 13. Page
  - [x] 13.1 Gallery tiles: thumb via `api.raw`, 202 retry, Retry on error, play mark, abort on unmount, no reload loop _(R14.8-R14.10, R15.3)_
  - [x] 13.2 Preview dialog _(R15)_
  - [x] 13.3 Upload previews in every drop zone, batch grid _(R16)_
  - [x] 13.4 Chip icon color from state _(R17)_
  - [x] 13.5 Browser test covers the new states; rebuild `ui/dist/index.mjs` _(R14-R17)_
- [x] 14. Screenshots, README, journal
