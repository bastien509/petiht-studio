# Requirements: Create a Petiht account from Petiht Studio
Source: the owner's request of 4 Dec 2026. Rules: `.kiro/steering/security.md` 2, 3, 6, 15-19. EARS notation.
Read in the Petiht source (read-only): `apis/php/modules/auth/router.php` and `controller.php` (`signUp`, `accountActivation`, `accountActivationResend`), `includes/class-user.php` `sign_up()` (checks, messages and `error_code`s), `includes/exceptions.php` (`AuthException`), `apis/php/index.php` (errors are `{status: "error", message, error_code, ...extra}`), `apis/studio/bridge_lib.php` (the bridge's allow-list).

## RG1 Screens
- RG1.1 The sign-in form shall have a "Create a Petiht account" link that opens the Create account form; the Create account form shall have "Already have an account? Sign in" back to the sign-in form.
- RG1.2 The Create account form shall have: username, email, password, confirm password, optional first name and last name, and a required checkbox "I agree to the Petiht Terms and Privacy Policy" with links to https://petiht.com/static/terms and https://petiht.com/static/privacy that open in the browser.
- RG1.3 When the account is made and active, the user shall be signed in and shall see a welcome message and their credit balance.
- RG1.4 While a submit is waiting for its answer, the submit button shall be disabled; after an error it shall stay disabled for 2 seconds.
- RG1.5 (owner, 4 Dec 2026; the header part is replaced by profile-menu PM1.4: signed out, the header has only "Sign in", and the register page opens from the signed-out notice's "create an account") While the user is signed out, the header shall show a **Register** button where Sign in was (next to Settings), gold like the credits badge (red stays on Make only). It opens a register page: a welcome side (what a Petiht account gives, in plain words) and the Create account form, with the code step in the same place when needed, a Close button, and "Already have an account? Sign in" that opens the sign-in form in Settings. The signed-out notice offers both Sign in and Create an account.

## RG2 Backend
- RG2.1 `POST /api/signup` (gateway-signed, `MAX_JSON`) shall call `account.sign_up()`, which posts `auth/signup` with `auth=False` and the body `{username, email, password, password_confirm, first_name, last_name, privacy_agree: "on", device_name, device_type, device_os_version}`.
- RG2.2 Before calling Petiht, the backend shall refuse with `BAD_REQUEST` and the field name when: the username does not match `^[a-z0-9_.]{3,32}$`; the email is empty, longer than 200 characters or has no `@`; the password is shorter than 6 or longer than 256 characters (the bridge's limit for every field); the passwords differ; the terms are not `true`; a name is longer than 60 characters.
- RG2.3 Petiht's answer has the sign-in shape `{token, user}` and shall be accepted by the same code as sign-in (`_accept`).
- RG2.4 If the answer's user has `user_activated` false (`"0"`), then the account needs activation: the backend shall keep the token as pending (not signed in) and answer `activation: {needed: true}`.
- RG2.5 `POST /api/signup/activate {code}` shall post `{code}` to `auth/activation` with the pending token; on success the user is signed in. `POST /api/signup/resend` shall post `auth/activation_resend` with the pending token.
- RG2.6 Signing out, or "Back to sign in" from the activation step, shall forget the pending token (and end that session on Petiht).

## RG3 Errors
- RG3.1 A refusal from Petiht shall be shown with Petiht's own message next to the field its `error_code` belongs to: `username_invalid`, `username_reserved`, `username_taken` → username; `email_required`, `email_invalid`, `email_taken` → email; `password_too_short`, `password_too_long`, `password_needs_*` → password; `password_mismatch` → confirm password; `too_young`, `max_accounts`, `registration_closed`, `invitation_invalid` and any other → the form.
- RG3.2 Too many tries (`max_accounts`, the bridge's `RATE_LIMITED`, HTTP 429) shall be `RATE_LIMITED` with Petiht's message.
- RG3.3 If the bridge answers sign-up with 404 or 401, without JSON, or with its own `PETIHT_ERROR`, then the backend shall answer `TRY_AGAIN` and the page shall say "Try again in a moment." on the form (a silent fallback: no mention of the bridge). (Before 4 Dec 2026 the bridge did not offer sign-up and the page said so; that text is gone.)
- RG3.4 A wrong activation code shall be shown next to the code field with Petiht's message.
- RG3.5 The page shall never show a raw exception: unexpected failures are the existing `INTERNAL` "Something went wrong" answer.

## RG4 Demo mode
- RG4.1 While the API address is on this computer (loopback: a local demo Petiht, such as `tools/demo_petiht.py`), the page shall show a DEMO banner, and sign-up, activation and every other call shall go only to that address.

## RG5 Tests
- RG5.1 sign-up success (signed in; the password in no file, log or answer); every Petiht `error_code` to its field; activation needed → activation → signed in; backend validation without a call to Petiht; the gateway signature on `/api/signup`, `/api/signup/activate` and `/api/signup/resend`; demo mode never resolves or calls petiht.com; the bridge not offering sign-up; the page's forms, links, field messages and cooldown in the browser test.

## RG6 Live on petiht.com (4 Dec 2026)
- RG6.1 Sign-up goes to `https://petiht.com/apis/studio/auth/signup` without a token; `auth/activation` and `auth/activation_resend` with the new account's token. The app sends only fields the bridge forwards (username, email, password, password_confirm, first_name, last_name, privacy_agree, device_type, device_os_version, device_name), each at most 256 characters.
- RG6.2 The bridge's answers: Petiht's 400 refusals with `error_code` → under their field (RG3.1); 429 `RATE_LIMITED` ("Too many new accounts from this network. Try again later.", per network 3 accounts an hour, 10 a day, 12 tries an hour) → on the form with that message; 400 `BAD_REQUEST` (a field not plain text) → on the form with its message; `PETIHT_ERROR` or no JSON → "Try again in a moment."; activation 401 `NOT_SIGNED_IN` → the pending account is forgotten and the page goes back to Sign in.
- RG6.3 Live activation is off: sign-up returns a token and the user is signed in at once; the activation step stays in the code for when Petiht turns activation on.
- RG6.4 Live checks create nothing on petiht.com: username "a" (Petiht stops at its username check), and a wrong password on sign-in. Test accounts are never made on petiht.com.

## Assumptions (not verified on petiht.com)
- A1 Activation is needed when the new user's `user_activated` is `"0"`. The Flutter app also checks `$system['activation_enabled']`, which the bridge does not expose; if petiht.com has activation off and still stores new users with `user_activated = 0`, the app would ask for a code that never comes. To check on the live server.
- A2 If petiht.com turns on its age restriction, `sign_up` needs a birth date, which the form does not ask for (not requested); Petiht's message would show on the form.
- A3 The bridge (`/apis/studio`) must allow `auth/signup` (public), `auth/activation` and `auth/activation_resend`; that is done separately, outside this app (RG3.3 covers the time before).
