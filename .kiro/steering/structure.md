---
inclusion: always
---
# Structure

```
app.json                 Kiro Crew manifest
assets/icon.png          app icon (Haiti blue and yellow), made by tools/make_icon.py
backend/server.py        HTTP server: gateway check, route table, JSON in and out
backend/mcp_server.py    stdio MCP server for Kiro Crew agents
backend/studio/          the app logic, independent of HTTP
  petiht.py              Petiht API client: signing, errors, multipart upload
  store.py               data folder: settings, credentials (masked), atomic writes
  account.py             sign in, two-factor, sign out, status
  portal.py              one-time links to the Petiht portal (buy credits, Pro, wallet money), Pro status
  router.py              command-bar keyword routing (Kreyòl, French, English)
  pricing.py             quotes from Petiht's config endpoints, price confirmation
  jobs.py                background jobs: upload, generate, poll, download, batch
  creations.py           local creations and the Petiht gallery
  brandkit.py            local brand kit
  telenovela.py          series, cast and episode helpers
  service.py             Studio: wires the pieces for server.py and mcp_server.py
ui/                      the dashboard page (React + Kiro Crew SDK) -> ui/dist/index.mjs
  src/                   page, API client, i18n catalogs (en, ht, fr); profile.tsx is the header's profile menu
  test/                  stub host and the real-browser layout test
tests/                   pytest suite, fake Petiht server in tests/fake_petiht.py
tools/                   smoke run on Kiro Crew's Python, icon generator
docs/                    kiro-journal.md (build log), img/ (screenshots)
data/                    runtime data, never committed (credentials/ is masked)
```

## Conventions
- Routes are declared once in `server.py`'s route table; the signature test walks that table.
- Error codes are UPPER_SNAKE (`NOT_SIGNED_IN`, `NOT_ENOUGH_CREDITS`, `PETIHT_UNREACHABLE`, `PRICE_CHANGED`, `CONFIRM_PRICE_REQUIRED`, ...). The page maps codes to plain-language text in each language.
- Every task in `.kiro/specs/petiht-studio/tasks.md` is ticked only after its tests pass; `docs/kiro-journal.md` records what was run and the counts.
- Every change made with Kiro adds one row at the top of the README's **"Latest work (built with Kiro), newest first"** table (date, what, links to its spec and journal step). That section stays right under the README's title, above everything else.
- The README never mentions the fake or demo Petiht. After building any feature, remove such text from the README before finishing; the app is presented working live on petiht.com.
