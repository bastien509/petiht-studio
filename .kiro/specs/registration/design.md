# Design: Create a Petiht account

## Flow
```
page Settings, signed out
  Sign in form ── "Create a Petiht account" ──► Create account form ── "Already have an account? Sign in" ──┐
                                                  │ submit (button disabled until the answer; 2 s after an error) │
                                                  ▼                                                               │
  POST /api/signup {username, email, password, passwordConfirm, firstName, lastName, terms}  ◄──────────────────┘
     account.sign_up(): validate (RG2.2) → client(signed=False).post("auth/signup", body, auth=False)
        finally: body["password"] = body["password_confirm"] = "", local names deleted
     answer {token, user}
        user.user_activated == "0" → credentials.pendingToken/pendingUser/pendingUserId; answer {…status, activation:{needed:true}}
        otherwise                  → _accept(): token, username, userId; answer {…status, welcome:true}
  Activation step (status.activationPending)
     POST /api/signup/activate {code} → client(token=pendingToken).post("auth/activation", {code}) → token = pendingToken
     POST /api/signup/resend          → client(token=pendingToken).post("auth/activation_resend", {})
     "Back to sign in"                → POST /api/signout (ends the pending session on Petiht, forgets it)
```

## Petiht's refusals → the page
`account.sign_up` catches `PetihtError` and rewrites it (message is Petiht's, scrubbed of the two passwords):

| Petiht | App code | HTTP | `extra` |
|---|---|---|---|
| `error_code` in the field table (requirements RG3.1) | `SIGNUP_REFUSED` | 422 | `{field, reason}` |
| `max_accounts`, `RATE_LIMITED`, HTTP 429 | `RATE_LIMITED` | 429 | `{field: "form", reason}` |
| bridge `NOT_FOUND` (404), or 401 / `NOT_SIGNED_IN` on sign-up | `SIGNUP_UNAVAILABLE` | 409 | `{field: "form"}` |
| activation: "Invalid verification code" (400, no code) | `ACTIVATION_REFUSED` | 422 | `{field: "code"}` |
| local validation | `BAD_REQUEST` | 400 | `{field}` |

The page shows `SIGNUP_REFUSED`, `RATE_LIMITED` and `ACTIVATION_REFUSED` with the backend's message (Petiht's words) under the field in `extra.field`; `BAD_REQUEST` and `SIGNUP_UNAVAILABLE` with its own text in the page language.

## Data
`data/credentials/petiht.json` (masked): `token`, `username`, `userId` as before; while an activation is pending, `pendingToken`, `pendingUser`, `pendingUserId` instead (never sent to the page). `status()` gains `activationPending: bool` and `demo: bool`.

## Demo mode
`demo` = the API address is loopback (`check_base_url` already allows only petiht.com over https, or loopback). The header shows a DEMO pill. `tools/demo_petiht.py` runs the test suite's fake Petiht on 127.0.0.1 with demo data (sign-up and activation included) for trying the app without petiht.com.

## Modules
- `studio/account.py`: `sign_up`, `activate`, `resend_activation`, `_signup_error`, `FIELD_FOR` table; `sign_out` also ends a pending session.
- `studio/service.py`: `client(signed, token=None)`.
- `server.py`: three routes; codes `SIGNUP_REFUSED` 422, `ACTIVATION_REFUSED` 422, `RATE_LIMITED` 429, `SIGNUP_UNAVAILABLE` 409.
- `ui/src/signup.tsx`: `SignUpForm`, `ActivationForm`, `useCooldown`; `StudioPage.tsx` Settings switches between them; DEMO pill.
- `tests/fake_petiht.py`: `auth/signup`, `auth/activation`, `auth/activation_resend` with Petiht's checks and codes; `bridge_signup_closed` answers like today's bridge.
