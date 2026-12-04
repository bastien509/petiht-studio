---
inclusion: always
---
# Tech

## Platform
- Kiro Crew app (App Kit), installed with `kirocrew app install`. Reference app: Dokiman Desk (`../dokiman-desk`, read-only).
- Manifest `app.json`: id `petiht-studio`, backend `backend/server.py` on `port: "auto"` with `/health`, one UI page `/apps/petiht-studio`, `credentialMasks: ["credentials/"]`, `permissions.network: true`, `defaultEnabled: false`, one stdio MCP server.

## Backend
- Python 3.12, standard library only (`http.server`, `urllib.request`, `hmac`, `json`, `threading`). Kiro Crew's bundled Python has `requests`, but `urllib` is enough and keeps tests dependency-free.
- Optional, feature-detected, only for gallery previews: Pillow (bundled with Kiro Crew's Python, 13.0.0; the test venv pins the same) for JPEG thumbnails, and an `ffmpeg` on PATH for video poster frames. Without them the app still works: photos are served full size, videos show a play placeholder.
- `ThreadingHTTPServer` on 127.0.0.1. The gateway signs every proxied request; the backend checks it with Kiro Crew's `verify_proxy_request` (and v2 with replay cache when present), with the same documented v1 fallback as Dokiman Desk when the host module is absent.
- The gateway proxy has a 30 s total timeout, so anything that can take longer (uploads to Petiht, paid generations, AI script writing, polling, downloads) runs as a background job; the page polls the job.
- Petiht API: base URL `https://petiht.com/apis/php`. Headers `x-api-key`, `x-timestamp` (unix seconds), `x-signature` = hex HMAC-SHA256(key = API secret, message = timestamp), and `x-auth-token` after sign-in. Responses are `{status: "success", data, message?}` or `{status: "error", message, ...}`.
- Petiht portal (spec `petiht-portal`): `POST studio/portal_link {to: credits|pro|topup|dashboard}` gives a one-use, 120-second link `https://petiht.com/portal/studio-login?c=…&to=…` (20 per 10 minutes, then 429); the backend opens it with the standard library's `webbrowser`. `GET packages/status` gives `is_pro` and `package_name`; `GET wallet/balance` gives `ai_gen_credits`.
- MCP server: `backend/mcp_server.py`, newline-delimited JSON-RPC 2.0 on stdio, standard library only, sharing the `studio` package and the app data folder with the backend.

## Page
- React 18 + the Kiro Crew SDK (`@kirocrew/app-sdk`, `@kirocrew/app-sdk/ui`), built by Vite in library mode to `ui/dist/index.mjs` (committed, unminified). Host modules stay external: `react`, `react-dom`, `react/jsx-runtime`, `lucide-react`, `@kirocrew/app-sdk`, `@kirocrew/app-sdk/ui`.
- Inline styles for layout and colors (the dashboard CSS does not have every Tailwind utility; no arbitrary-value classes). The scroll area is a content-sized grid (`gridAutoRows: 'max-content'`), the fix Dokiman Desk found for squeezed cards.
- All calls go through `useAppApi()` to `/apps/petiht-studio/api/*`. Media is fetched with `api.raw()` and shown from blob URLs.

## Tests
- pytest in a local `.venv` (Python 3.12). A fake Petiht server (local HTTP) checks every header and records every request. Tests never call petiht.com.
- Real-browser layout test (`ui/test/layout.test.mjs`): headless Chrome or Edge over the DevTools protocol, page rendered in a stub host.
- Commands:
  - `.venv/Scripts/python -m pytest tests -q`
  - `cd ui && npm run build && npm run typecheck && npm run test:layout`
  - `"C:\Program Files\KiroCrew\resources\backend-dist\kirocrew-backend\python.exe" tools/smoke_run.py` (real backend on Kiro Crew's Python, against the fake Petiht)
