# Requirements: Buy credits, Pro and wallet money on petiht.com

Source: the owner's request of 4 Dec 2026. Rules: `.kiro/steering/security.md` 2, 4-6, 19, 20-23. EARS notation.

Read in the Petiht source (read-only): `apis/php/modules/studio/controller.php` (`studioPortalLink`), `includes/studio_portal_link.php` (one use, 120 s, 48 hex characters, targets `credits`, `pro`, `topup`, `dashboard`, 20 links per user in 10 minutes, 429 after), `apis/php/modules/packages/controller.php` `getProStatus` (`is_pro`, `package_name`, `wallet_balance`), `apis/php/modules/wallet/controller.php` (`ai_gen_credits`, the same number as `video_credits`), `apis/studio/bridge_lib.php` (the bridge allows `GET packages/status` and `POST studio/portal_link`).

## PT1 Buttons
- PT1.1 (replaced by profile-menu PM2.3: the three are items of the profile menu, the header keeps only the credit chip and the profile button) While the user is signed in, the top bar shall show, by the credit balance: **Buy AI credits** (`to=credits`), **Get Pro** (`to=pro`, hidden while the user is Pro) and **Add money** (`to=topup`).
- PT1.2 Settings → Petiht account shall show the same three buttons under "Signed in as @username", with one line saying payment happens on petiht.com.
- PT1.3 The `NOT_ENOUGH_CREDITS` message shall say "Not enough Petiht credits for this." followed by **Buy AI credits** and **Add money**; the `PRO_REQUIRED` message shall say "Story video is for Petiht Pro members." followed by **Get Pro**. They replace "Top up in the Petiht app" and "Upgrade in the Petiht app", everywhere the page shows these errors (job list, panels, plan items, archive, Writers' Room, schedules).
- PT1.4 While a link is being asked for, every portal button shall be disabled; after an error they shall stay disabled for 2 seconds.
- PT1.5 Each button shall have a visible label, an accessible name, keyboard focus and contrast at least 4.5:1; no red (Make only), no purple.

## PT2 Backend
- PT2.1 `POST /api/portal {to}` (gateway-signed, `MAX_JSON`) shall accept `to` in `credits`, `pro`, `topup`, `dashboard` only (else `BAD_REQUEST`, Petiht not called), ask Petiht `POST studio/portal_link {to}` with the user's token on every call (never reused, never cached), and open the link at once in the user's default browser.
- PT2.2 The backend shall open the link only if it starts with `https://petiht.com/portal/studio-login`: scheme `https`, host exactly `petiht.com` (no user, port or other host), path exactly `/portal/studio-login`, printable characters only, at most 1000 characters. Otherwise `PORTAL_LINK_REFUSED`, nothing opened.
- PT2.3 The link holds a one-time sign-in code: it shall never be logged, stored (memory past the request, files, job records), returned to the page, put in an error message or in a committed test fixture. The answer is `{opened: true, target}` only.
- PT2.4 Petiht's 429 shall be `TOO_MANY_LINKS` "Too many tries. Wait a few minutes." (HTTP 429). A 401 is `NOT_SIGNED_IN`. No JSON, Petiht's own error or a 404 shall be `TRY_AGAIN`. If the browser cannot be opened: `BROWSER_FAILED`. No call is retried.
- PT2.5 `GET /api/account/plan` shall read `packages/status` and answer `{isPro, packageName}` (no wallet amounts, no prices). `GET /api/credits` shall also answer `credits` from `wallet/balance` `ai_gen_credits` (falling back to `video_credits`).
- PT2.6 While the API address is on this computer (loopback, demo mode), the backend shall ask that address for the link but shall not open anything, answering `{opened: false, demo: true, target}` (rule 19: nothing goes to petiht.com).

## PT3 After opening
- PT3.1 After a link was opened, the page shall re-read the credits and the Pro status when its window gets focus again, and every 15 seconds, for 5 minutes from the last opening.
- PT3.2 When the credits go up, the page shall show "+N credits added" (N = the new balance minus the last one read) and update the balance in the top bar.
- PT3.3 (the badge is now a crown on the avatar and "Petiht Pro · <package>" in the profile menu, profile-menu PM1.2, PM2.2) When `isPro` turns true, the page shall show "You're Pro now" with Petiht's `package_name`, and a **Pro** badge by the username (shown whenever the account is Pro).
- PT3.4 The page shall say the link opened in the browser, that the user presses "Continue as @username" there, and that payment stays on petiht.com. These notes are polite live regions, with a Close button, never covering the header's controls.

## PT4 Texts
- PT4.1 Every new text in English, Kreyòl and French.

## PT5 Tests
- PT5.1 Fake Petiht answers `studio/portal_link` (one-time code, 20 per 10 minutes, then 429) and `packages/status`; tests record what was opened through an injected opener and never open a browser or call petiht.com.
- PT5.2 Tests: each target; a bad `to`; the link check (other host, http, look-alike hosts, other path, user info, port, spaces); the link in no file, log, answer or error; a new link on every call; 429, 401, no JSON; demo mode opens nothing; the gateway signature on both routes; the page's buttons, the error messages' buttons, the watch ("+N credits added", "You're Pro now", Pro badge) in the browser test.
- PT5.3 Nothing is bought and no account is made on petiht.com by tests or checks. The founder presses each button live.
