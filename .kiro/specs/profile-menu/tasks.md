# Tasks: One profile menu in the header

Design: `ui/src/profile.tsx` holds `ProfileMenu` (the credit chip, the profile button and the drop-down, one `open` state, roving focus, the outside-click listener, the left/right placement measured after opening) and `SignInButton`. `StudioPage.tsx` keeps `openSettings()` and `signOut()` for the menu; the DEMO banner moves to the top of the scroll area. The portal (`portal.tsx`) is unchanged except that the Pro badge is now a crown on the avatar.

- [x] 1. `profile.tsx`: credit chip, profile button (avatar, crown while Pro, @username, arrow), the menu (summary, 5 items, separator), keyboard and outside click, placement in a narrow window _(PM1.1-PM1.3, PM2, PM3)_
- [x] 2. Header: only the logo block, the chip and the profile button; signed out, "Sign in" to Settings; the DEMO banner under the header; the header's Register, buy, crown, wallet and Settings buttons removed _(PM1.4, PM1.5)_
- [x] 3. Texts in en, fr, ht; styles for both looks _(PM2.4, PM3.5)_
- [x] 4. Browser test: part 23 (header, click, chip, keyboard, Esc / Tab / outside click, focus, Settings item, narrow window, both looks), parts 20-22 through the menu (Sign out, Sign in, Manage Pro, Settings) _(PM4.1)_
- [x] 5. Full suite, screenshots (header and the open menu), README Latest work row, journal step 38
