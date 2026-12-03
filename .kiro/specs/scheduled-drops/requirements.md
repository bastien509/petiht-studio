# Requirements: Scheduled drops
Source: `docs/next-features.md`, feature 2. Rules: `.kiro/steering/security.md` 9-13 (11 above all). EARS notation.
"Schedule" = a repeating order such as "every Monday at 8:00, make a promo video from my Brand kit". "Run" = one time a schedule is carried out. "Cap" = the most credits the user allows, per run and per week.

## SD1 Making a schedule
- SD1.1 The page shall let the user make a schedule with: a name, the tool (photo or video), a prompt template, whether to use the Brand kit, captions (Kreyòl and the user's language), one or more weekdays, a time of day, the video length, a price cap per run, a price cap per week, and auto-post on or off (off by default).
- SD1.2 The prompt and the captions may contain `{brand}` (the Brand kit name) and `{date}` (the run's date); each run fills them in.
- SD1.3 Before the schedule is saved, the page shall show Petiht's current price for one run and the caps, and save only after the user confirms; the backend shall refuse a schedule whose `confirmPrice` is not Petiht's fresh price (`CONFIRM_PRICE_REQUIRED` / `PRICE_CHANGED`).
- SD1.4 If the cap per run is below Petiht's current price, or the cap per week is below the cap per run, then the backend shall refuse the schedule (`CAP_TOO_LOW`) and say which cap.
- SD1.5 The time is the user's own time zone (sent by the page); the next run time shall be shown in the page.
- SD1.6 At most 20 schedules.

## SD2 Running on Kiro Crew's scheduler
- SD2.1 The app shall declare a Kiro Crew cron (`app.json` `crons`, script `backend/cron_drops.py:run`, every 15 minutes) that Kiro Crew registers when the app is enabled; the app shall not register crons any other way.
- SD2.2 When the cron fires, the script shall call the app's MCP tool `petiht_run_due_schedules`, which runs every schedule whose time came since its last run (a run more than 3 hours late is recorded as missed, not made).
- SD2.3 While a paused schedule is paused, the system shall not run it, read its price, or charge anything for it.
- SD2.4 Each run shall: read Petiht's fresh price; stop if the price is above the cap per run, or if this week's spending plus the price is above the cap per week; otherwise start the job with that price; then make a draft, or post it when auto-post is on.
- SD2.5 If a cap stops a run, then the run shall spend nothing and the user shall be told (bell note, which Kiro Crew sends to the phone) with the price and the cap.
- SD2.6 If a run fails (Petiht unreachable, signed out, not enough credits, the job failed), then it shall be recorded as failed with the reason and the user told. A paid call is never retried by itself.
- SD2.7 While auto-post is off, a run shall never post; it makes a draft the user previews and posts (Content Crew rule 10).
- SD2.8 While auto-post is on, a finished run shall be posted once with `ai/post-to-feed` (`via: auto`); a lost answer becomes "check your Petiht profile", never a second post.
- SD2.9 When a run ends (made, posted, capped, missed or failed), the user shall be told once with a bell note; the note is marked sent only after Kiro Crew accepted it.
- SD2.10 The same slot shall run at most once, even when the backend and the cron's MCP server look at it at the same time.

## SD3 Schedules panel
- SD3.1 The page shall list schedules with: when the next run is, the last result, credits spent this week (the sum of Petiht's prices of this week's runs, labelled as such), and Pause/Resume, Run now and Delete.
- SD3.2 When the user presses Run now, the page shall show Petiht's fresh price and run only after the user confirms that price; the caps still apply.
- SD3.3 When the user presses Delete, the page shall ask first; a run already being made finishes into the gallery.
- SD3.4 The page shall show when Kiro Crew's scheduler last checked the schedules, and, if it has not checked for over an hour, say how to check it (`kirocrew cron list`) and that the app must be enabled.

## SD4 Tests
- SD4.1 Tests (fake Petiht) shall show: the cap per run and the cap per week stop a run and spend nothing; a paused schedule does nothing; a failed run is reported; nothing is posted when auto-post is off; auto-post posts once; a slot runs once; the cron script delivers notes and marks them sent.
- SD4.2 Kiro Crew's own manifest validator and its cron script scanner shall accept `app.json` and `backend/cron_drops.py`.
