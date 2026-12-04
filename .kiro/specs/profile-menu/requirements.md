# Requirements: One profile menu in the header

Source: the owner's request of 4 Dec 2026 ("The header has too many buttons. Make it simpler: one profile menu that opens as a drop-down"). Rules: `.kiro/steering/product.md` (accessibility, palette), security rules 8 (no purple), 19 (DEMO banner), 20-22 (buying on petiht.com). EARS notation. Pattern: the WAI-ARIA Authoring Practices "menu button".

This replaces the header parts of registration RG1.5 (the Register button) and petiht-portal PT1.1 (buy buttons in the top bar) and PT3.3 (the Pro badge by the username). Everything else in those specs stays.

## PM1 Header
- PM1.1 The header shall show, left to right: the Petiht logo, "Petiht Studio" and the tagline (unchanged); then, while signed in, the credit balance as a small chip ("479 credits") and the profile button; nothing else.
- PM1.2 The profile button shall show the avatar (the username's initial), @username and a small down arrow. While the account is Pro (`packages/status` `is_pro`), a small crown shall sit on the avatar, and the button's name shall say "Petiht Pro".
- PM1.3 Clicking the credit chip shall open the same profile menu.
- PM1.4 While signed out, there shall be no credit chip, and the profile button shall be "Sign in", which opens Settings → Petiht account. "Create a Petiht account" stays in the signed-out notice and in the sign-in form.
- PM1.5 In demo mode (security rule 19) the DEMO banner shall show at the top of the page, under the header.

## PM2 The menu
- PM2.1 The menu shall open under the profile button, aligned to its right edge.
- PM2.2 At the top: the avatar, @username, the credit balance and the plan: "Petiht Pro · <package_name>" (or "Petiht Pro" without a name) or "Free plan".
- PM2.3 Items, in this order: Buy AI credits (portal `to=credits`); Wallet · Add money (`to=topup`); Get Pro (`to=pro`), "Manage Pro" while the account is Pro (same link); Settings (opens the Settings page); a separator; Sign out.
- PM2.4 Each item shall have an icon from the app's icon set and words in en, fr and ht.
- PM2.5 After a portal item, the menu shall close (focus back on the profile button) and the one-time link opens as in petiht-portal PT2; the balance and Pro refresh keeps working (window focus, every 15 s for 5 minutes).

## PM3 Behaviour and accessibility
- PM3.1 The profile button and the credit chip shall have `aria-haspopup="menu"`, `aria-expanded` and `aria-controls`; the list shall be `role="menu"` with `role="menuitem"` items and a `role="separator"`.
- PM3.2 Enter, Space or Arrow Down on the button shall open the menu and focus the first item; Arrow Up shall open it on the last item. Arrow Up / Down shall move between items (wrapping), Home / End jump to the first / last, Enter or Space activates, Esc closes and returns focus to the button, Tab closes it.
- PM3.3 A click outside shall close it. There is only one menu, so only one is ever open.
- PM3.4 In a narrow window the menu shall stay inside the screen (from the button's left edge when right-aligned does not fit); items at least 40 px tall.
- PM3.5 Both looks (Petiht's own and the optional Halloween look): text contrast at least 4.5:1, a visible 3 px focus ring, no purple, every control named.

## PM4 Tests
- PM4.1 Browser test: the header has only the logo, the credit chip and the profile button; the menu opens by click, by the chip and by keyboard; the 5 items in order; Esc, Tab and an outside click close it and focus returns; "Get Pro" becomes "Manage Pro" with "Petiht Pro · <package>" while Pro; signed out shows "Sign in"; a narrow window; both looks.
- PM4.2 Backend tests unchanged (no backend change).
