# Tasks: Buy credits, Pro and wallet money on petiht.com

- [x] 1. Fake Petiht: `studio/portal_link` (one-time code, 20 per 10 minutes, 429) and `packages/status`; `ai_gen_credits` in `wallet/balance` _(PT5.1)_
- [x] 2. `studio/portal.py`: targets, one Petiht call per click, `check_link`, opener, demo mode, error mapping; `credits` from `ai_gen_credits`; `account_plan`; tests (the link in no file, log, answer or error) _(PT2)_
- [x] 3. Routes `/api/portal`, `/api/account/plan` + signature coverage; `PRO_REQUIRED` message without "Upgrade in the Petiht app" _(PT2.1, PT2.5)_
- [x] 4. Page: `portal.tsx` (provider, buttons, error text with buttons, notes, watch), top bar, Settings, every place that shows an error; en/fr/ht texts _(PT1, PT3, PT4)_
- [x] 5. Browser checks: buttons and names, contrast, no purple, the error messages' buttons, opening, "+N credits added", "You're Pro now", Pro badge, focus refresh, cooldown after an error _(PT5.2)_
- [x] 6. Steering rules, README Latest work row, journal step _(PT5.3)_
