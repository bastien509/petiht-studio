# Design: Buy credits, Pro and wallet money on petiht.com

## Flow
```
page: Buy AI credits | Get Pro | Add money  (top bar, Settings, NOT_ENOUGH_CREDITS / PRO_REQUIRED messages)
  │ PortalProvider.open(to): buttons disabled; baseline = last credits and isPro read
  ▼
POST /api/portal {to}                      gateway-signed, MAX_JSON
  portal.open(to)
    to in TARGETS, else BAD_REQUEST (Petiht not called)
    client().post("studio/portal_link", {to}, timeout=15)     one call, never retried, never cached
      429 → TOO_MANY_LINKS · 401 → NOT_SIGNED_IN · no JSON / PETIHT_ERROR / 404 → TRY_AGAIN
    url = data.url → check_link(url), else PORTAL_LINK_REFUSED (message without the link)
    demo (loopback API address) → {opened: false, demo: true, target}
    open_url(url) (webbrowser, the default browser) → False/exception → BROWSER_FAILED
    url dropped; answer {opened: true, target}
  ▼
browser: petiht.com/portal/studio-login → "Continue as @username" → /portal/credits | pro | topup
  ▼
page watch (5 minutes from the last opening): on window focus and every 15 s
  GET /api/credits        → credits up → "+N credits added", top bar balance
  GET /api/account/plan   → isPro false → true → "You're Pro now · package_name", Pro badge
```

## Link check
`check_link(url)`: a string of at most 1000 printable ASCII characters without spaces, `urlsplit` gives scheme `https`, netloc exactly `petiht.com`, path exactly `/portal/studio-login`, no fragment. This refuses `http://`, `https://petiht.com.evil.example/...`, `https://evil@petiht.com/...`, `https://petiht.com:8443/...`, `https://www.petiht.com/...` and any other path.

## Errors
| Case | Code | HTTP |
|---|---|---|
| `to` not in `credits`, `pro`, `topup`, `dashboard` | `BAD_REQUEST` | 400 |
| Petiht 429 (20 links in 10 minutes) | `TOO_MANY_LINKS` | 429 |
| Petiht 401 | `NOT_SIGNED_IN` | 409 |
| no JSON, Petiht's error, 404 | `TRY_AGAIN` | 502 |
| link not on `https://petiht.com/portal/studio-login` | `PORTAL_LINK_REFUSED` | 502 |
| the browser did not open | `BROWSER_FAILED` | 500 |

## Page
- `ui/src/portal.tsx`: `PortalProvider` (one per page; `open(to)`, busy and cooldown, the watch, the notes), `BuyButtons` (any of the three targets), `ErrorText` (an error's words plus the buttons for `NOT_ENOUGH_CREDITS` and `PRO_REQUIRED`), `PortalNotes` (the notes, fixed at the bottom right of the app, above the scroll area, below nothing the header needs).
- The watch reads `credits()` and `accountPlan()` on `window` focus and every 15 s until 5 minutes after the last opening. A failed read keeps the last values.
- Pro badge: in the user pill, gold with dark text, "Pro", with the package name in its accessible name.
