# Requirements: Petiht Studio

Source: `TASK.md`. Notation: EARS (Ubiquitous, Event-driven "When", State-driven "While", Unwanted "If ... then", Optional "Where").
"Petiht" is the Petiht API at the configured base URL; "the backend" is the app's Python code (HTTP server and MCP server); "the page" is the dashboard page.

## R1 App packaging
- R1.1 The app shall ship a Kiro Crew manifest with id `petiht-studio`, display name "Petiht Studio", author "Petit Sebastien", license MIT, `defaultEnabled: false`, `permissions.network: true`, `credentialMasks: ["credentials/"]`, a Python backend on an automatic port with a `/health` check, one page `/apps/petiht-studio`, and an icon `assets/icon.png` in Haiti blue and yellow.
- R1.2 The app shall commit the built page bundle `ui/dist/index.mjs`, which imports only the host modules the dashboard provides.
- R1.3 The backend shall use only the Python 3.12 standard library.
- R1.4 The app shall declare one stdio MCP server in the manifest.

## R2 Gateway signature
- R2.1 When a request reaches any backend route other than `/health`, the backend shall verify Kiro Crew's gateway signature before doing any work.
- R2.2 If the signature is missing, wrong, stale or covers another body, then the backend shall answer 401 `UNAUTHORIZED` and do nothing else.
- R2.3 Where the host provides the v2 signature and replay cache, the backend shall also verify v2 and refuse a replayed nonce.

## R3 Settings and credentials
- R3.1 The Settings screen shall let the user set the API base URL, the API key and the API secret, sign in, sign out, and choose the language (English default, Kreyòl, French).
- R3.2 When the user saves an API key or secret, the backend shall store it only in `data/credentials/petiht.json`.
- R3.3 The backend shall never return the API key, the API secret or the auth token to the page, never write them to logs, and never include them in error text. The page shall only learn `configured: true/false` and `signedIn: true/false`.
- R3.4 The API key and secret fields shall be write-only: the page never shows a stored value.
- R3.5 If the user sets a base URL that is not https on petiht.com (or a subdomain) and not a loopback address, then the backend shall refuse it with `BAD_BASE_URL`.

## R4 Sign-in
- R4.1 When the user signs in, the backend shall send `username_email`, `password`, `device_name`, `device_type` (`D`, Desktop, accepted by Petiht) and `device_os_version` once to `auth/signin`, and store only the returned token and the username.
- R4.2 The backend shall never store, log or return the password.
- R4.3 If Petiht answers that two-factor sign-in is needed (`data.2FA`), then the backend shall keep nothing but the pending user id in memory and tell the page "Enter the code Petiht sent you" with the method; when the user enters the code, the backend shall call `auth/two_factor_authentication` with `two_factor_key` and `user_id`. If that is not possible, the message shall be "Sign in with the Petiht app to finish two-factor sign-in".
- R4.4 If Petiht refuses the sign-in, then the backend shall show Petiht's message in plain words and store nothing.
- R4.5 When the user signs out, the backend shall delete the stored token.
- R4.6 While the user is signed in, every Petiht call shall carry `x-auth-token`.

## R5 Petiht requests
- R5.1 Every Petiht request shall carry `x-api-key`, `x-timestamp` (current unix seconds) and `x-signature` = hex HMAC-SHA256(secret, timestamp).
- R5.2 The page shall never call petiht.com; all Petiht calls go through the backend.
- R5.3 If Petiht cannot be reached, then the backend shall answer `PETIHT_UNREACHABLE` ("Petiht can't be reached. Check your internet and try again.").
- R5.4 If Petiht answers 401 "You are not logged in", then the backend shall answer `NOT_SIGNED_IN`; if it answers "The API key is invalid", `BAD_API_KEY`.
- R5.5 If Petiht answers 402 or an insufficient-balance message, then the backend shall answer `NOT_ENOUGH_CREDITS` with Petiht's message.

## R6 Prices and credits
- R6.1 The header shall show the video credits balance from `wallet/balance` (`data.video_credits`) in a yellow badge with dark text, and the signed-in username.
- R6.2 Before any paid generation, the page shall show the price Petiht returned: Restore from `ai/quick-post/config` (`cost_agc` credits and `cost` USD); Video and Telenovela from `ai/telenovela/config` `costs_by_duration[duration][resolution]` (the same server function `ai/petiht-pro/generate` charges with); Skills from the skill's `cost_credits` in `ai/skills/catalog`.
- R6.3 The backend shall never compute a price. A batch total shall be shown as "N × Petiht price".
- R6.4 When a paid job starts, the backend shall fetch the price from Petiht again; if it is not equal to the confirmed price, then it shall refuse with `PRICE_CHANGED` and the new price, and call no paid endpoint.
- R6.5 If a paid request has no confirmed price, then the backend shall refuse with `CONFIRM_PRICE_REQUIRED` and call no paid endpoint.
- R6.6 The backend shall never retry a paid call automatically, also after a timeout or a lost answer; such a job ends as `unknown` with "Check your Petiht gallery before trying again".
- R6.7 For Restore, the backend shall send the confirmed USD price as `price_seen`, so Petiht itself refuses a raised price.

## R7 Command bar
- R7.1 The page shall show one command bar "What do you want to make?" with a yellow sparkle icon and a red Make button (`#D21034`).
- R7.2 When the user types, the backend shall pick a tool by keyword routing in Kreyòl, French and English (no AI), e.g. "restore grandma's photo" → Restore, "a 10 second video of my shop" → Video (duration hint 10).
- R7.3 The page shall show which tool was picked and let the user change it with the tool chips.
- R7.4 If no keyword matches, then the page shall ask the user to choose a tool.

## R8 Tools
- R8.1 Tool chips: Restore · Video · Telenovela · Skills · Brand kit. Each opens a panel with, as the tool needs: a dashed drop zone for the photo, a prompt box with a counter, choice cards, the Petiht price, and the red Make button.
- R8.2 Restore: upload with `ai/goat/upload` (multipart `file`), generate with `ai/quick-post/generate` (`image_url`, `prompt` ≤ 50 words, `aspect_ratio` `3:4`/`4:3`, `price_seen`), poll `ai/goat/status` (`generation_id`) until `completed` (`output_url`) or `failed` (`error_message`).
- R8.3 Video: optional photo with `ai/petiht-pro/upload`, generate with `ai/petiht-pro/generate` (`feature: kreyol`, `prompt`, `image_url`?, `duration` 5/8/10/15, `aspect_ratio` 9:16/16:9/1:1, `resolution` 360p/720p/1080p), poll `ai/petiht-pro/status`.
- R8.4 Telenovela: list and create series, add characters (photo via `ai/petiht-pro/upload`, AI description via `character-describe`), start an episode, write it (`episode-write`, free), make the video (`episode-generate`, paid), poll `episode-status` until `done` (`video_url`) or `failed`.
- R8.5 Skills: list `ai/skills/catalog`, fill the skill's inputs (image via `data/upload`, text, choice, date), run with `ai/skills/run` (`slug`, `client_request_id`, `inputs`), poll `ai/skills/status` (`run_id`) until not queued/running.
- R8.6 Brand kit: save a shop's name, logo, colours, slogan and preferred style locally. Where the Brand kit toggle is on, the backend shall append the brand text to the prompt, and the counter shall count it.
- R8.7 While a job runs, the page shall show its live status from polling.

## R9 Batch restore
- R9.1 When the user drops several photos (or a folder) on Restore, the page shall show the count and the total as "N × Petiht price" and ask once.
- R9.2 The backend shall restore the photos one by one; if one fails, then it shall record the failure and continue with the next.
- R9.3 When the batch ends, the page shall show how many succeeded and failed.

## R10 Gallery
- R10.1 The page shall show the user's creations: local copies plus the Petiht gallery (`ai/petiht-pro/gallery`, `ai/skills/gallery`), newest first.
- R10.2 Filters: All, Photos, Videos, Episodes.
- R10.3 Each item shall offer Download (keep a local copy, or save the local copy), Open folder, Copy link, Delete local copy, reachable by hover and by keyboard focus.
- R10.4 When a job completes, the backend shall download the media into `data/creations/`.
- R10.5 If a media URL is not https or its host is not petiht.com, a subdomain, the base URL host, or a host Petiht returned for the user's uploads, then the backend shall not download it and say why.
- R10.6 While the gallery is empty, the page shall show an invitation to make something.

## R11 MCP tools
- R11.1 The MCP server shall expose `petiht_credits`, `petiht_restore_photo`, `petiht_make_video`, `petiht_job_status`, `petiht_list_creations`.
- R11.2 If a paid tool is called without `confirm_price`, then it shall start nothing and return the Petiht price with how to confirm.
- R11.3 If `confirm_price` is not equal to the fresh Petiht price, then the paid tool shall start nothing and return the new price.
- R11.4 Jobs started from MCP shall appear in the page's gallery (shared data folder).

## R12 Page quality
- R12.1 Every control shall have a label, be keyboard usable, and show a visible focus ring.
- R12.2 Text contrast shall be at least 4.5:1.
- R12.3 No purple anywhere. Red only for Make; yellow for icons, chips, badge on dark; Haiti blue for accents on light parts.
- R12.4 The page shall scroll inside the dashboard without squeezing any section (Dokiman Desk's layout bug).
- R12.5 Errors shall be in plain words in the chosen language.

## R13 Tests and docs
- R13.1 Tests shall never call the live Petiht API; a fake Petiht server checks the headers.
- R13.2 Tests shall cover: sign-in success and failure, two-factor message, secret never returned or logged, price shown equals the fake price, paid call refused without confirmation, job polling to done, download to `data/creations/`, batch restore with one failure, MCP paid tool refused without `confirm_price`, gateway signature on every route except `/health`, keyword routing in three languages, and a real-browser layout test.
- R13.3 The repo shall have README.md, LICENSE (MIT, 2026 Petit Sebastien), `.gitignore` (`data/`, `node_modules/`, `.venv/`, `__pycache__/`), and the build journal.

## R14 Gallery media (added after the live test in Kiro Crew, 3 Dec 2026)
Findings that shape these requirements (journal, step 9): the gateway proxy relays binary answers unchanged (status, `Content-Type`, `Content-Length`, bytes; measured byte-identical for the 3.2 MB PNG), the SDK's `raw()` is part of the published `AppApi`, the dashboard CSP allows `blob:` for `img-src` and `media-src`, and the proxy's 30 s total timeout also covers relaying the body.
- R14.1 The backend shall serve every gallery item's media, local or from the Petiht gallery, through two signed routes: a small preview (`thumb`) and the full file (`full`).
- R14.2 When the page shows a Petiht gallery item, the backend shall download its media into a cache under `data/cache/`, only from https on petiht.com, a subdomain, the API host, or a host Petiht returned for this user's uploads, without Petiht headers, size-capped, and serve it from there.
- R14.3 Where Petiht gives a picture for a video (`image_url` in `ai/petiht-pro/gallery`), the backend shall use it as the video's poster.
- R14.4 For a photo, the `thumb` route shall answer a JPEG no larger than 480 px on its longest side. Where Pillow is not available, it shall answer the original photo.
- R14.5 For a local video, where `ffmpeg` is available, the `thumb` route shall answer a JPEG frame from the video; otherwise it shall answer `NO_POSTER` and the card shows a play placeholder.
- R14.6 If a download cannot finish within 20 s, then the route shall answer 202 `MEDIA_PREPARING`, keep downloading, and the page shall ask again; the gateway's 30 s limit is never reached.
- R14.7 The media cache shall stay under 2 GiB (oldest files removed first); deleting a local copy shall also delete its preview.
- R14.8 The page shall load all media through the signed blob loader (`api.raw()`) and never load a Petiht URL itself.
- R14.9 If a preview fails to load, then the card shall say so and offer Retry, instead of "Loading…" forever.
- R14.10 The gallery shall reload when a job ends, the filter changes or the sign-in changes, not on every page render (the live log showed `GET /api/creations` every 2 s).

## R15 Gallery preview
- R15.1 When the user clicks a card's picture (or presses Enter or Space on it), the page shall open a large preview: the full photo, or the video playing.
- R15.2 The preview shall offer Download, Open folder and Close; Escape closes it, and focus goes back to the card.
- R15.3 A video card shall show its poster with a play mark; the video plays in the preview.

## R16 Upload preview
- R16.1 When the user adds one photo in Restore, Video, Telenovela (cast photo) or Skills, the drop zone shall show a sharp thumbnail (object-fit contain, rounded, on the dark card), the file name and size, and Replace and Remove buttons.
- R16.2 When the user adds several photos in Restore, the drop zone shall show the count and a grid of small thumbnails, each with a Remove button named after its file, plus Add more and Remove all.
- R16.3 The thumbnails shall come from the chosen files on this computer (object URLs), revoked when no longer shown.

## R17 Tool chips
- R17.1 Every tool chip shall show its icon, selected or not, with at least 3:1 contrast against the chip.
