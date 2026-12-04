# Tasks: Create a Petiht account

- [x] 1. Fake Petiht: `auth/signup`, `auth/activation`, `auth/activation_resend` with Petiht's checks and `error_code`s; the bridge's "not offered" answer _(RG5)_
- [x] 2. `account.sign_up` (validation, body, password blanked, `_accept`), pending activation, `activate`, `resend_activation`, error mapping + tests _(RG2, RG3)_
- [x] 3. Routes `/api/signup`, `/api/signup/activate`, `/api/signup/resend` + signature coverage; demo mode in `status()` + test that petiht.com is never resolved _(RG2.1, RG4)_
- [x] 4. Page: links, Create account form, terms links, field messages, cooldown, activation step, welcome and credits, DEMO pill; browser checks _(RG1, RG3)_
- [x] 5. `tools/demo_petiht.py`, README "Install in Kiro Crew", journal _(RG4)_
- [x] 6. Live: the bridge's answers to the form, `TRY_AGAIN` instead of the "not open yet" text, password ≤ 256, live checks that create nothing, README without the fake or demo Petiht _(RG6)_
- [x] 7. Register button in the header (instead of Sign in) and a register page (welcome side, form, code step); the signed-out notice offers both; browser checks _(RG1.5)_
