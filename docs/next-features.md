# Petiht Studio: four features for Kiro to build

Why: Petiht has 10,000+ mobile users who asked for a desktop app. Petiht Studio already gives them the phone's tools on their laptop, synced with their Petiht account. These four features use what Kiro Crew has and a phone does not (agents and Bots, Schedule, Artifacts, memory, the phone link), so people open Petiht Studio every day.

Build them **in this order**, each **spec-first** as its own spec in `.kiro/specs/<name>/` (EARS requirements, design, tasks), with tests, ticking a task only when its tests pass, and an entry in `docs/kiro-journal.md` for each step (what you did, what failed, test counts). Update `.kiro/steering/` if a rule below is new. Rebuild `ui/dist/index.mjs`, take stub-host screenshots for `docs/img/`, update the README.

## Rules for all four (add them to `.kiro/steering/security.md`)

1. **No credit is spent without a price the user confirmed.** Agents, Bots and schedules use the existing price-and-confirm flow and the MCP `confirm_price` rule. A plan of several items shows **one total** (the sum of Petiht's prices, labelled as such) and needs one explicit "yes" for that total.
2. **Nothing is posted to the Petiht feed without the user seeing it first.** Posting shows a preview (media, caption, privacy) and needs an explicit "Post" from the user. Agents and schedules prepare posts as drafts; they never post on their own unless the user turned on auto-post for that schedule, with a per-run price cap.
3. Schedules have a **price cap per run and per week**; a run that would pass the cap stops and asks. Every schedule can be paused or deleted from the page.
4. The Petiht source (`C:\Users\admin\ai2pro\community2`) stays **read-only**; no secrets in the repo; tests use the fake Petiht server, never the live API.
5. Kiro Crew features (Bots, cron, Artifacts, phone notifications, memory): read how they work with `kirocrew --help`, `kirocrew cron --help`, `kirocrew artifact --help`, `kirocrew agent --help`, and the built-in apps under `C:\Program Files\KiroCrew\resources\backend-dist\kirocrew-backend\Lib\site-packages\kiro_crew\apps\builtins\` (e.g. `workflows`, `meetings`, `ops_mission_control`). Use only documented interfaces; if one is missing, say so in the journal and choose the closest supported way.

## Feature 1: Content Crew (spec `content-crew`)

A Kiro Crew Bot / agent that plans and makes a week of content for a shop or a creator.

- The user writes in Kiro Crew chat or in Petiht Studio: "Plan my shop's week: 3 photos and 2 short videos for Boutik Lakay."
- The agent builds a **plan**: items (tool, prompt, length, shape), captions in Kreyòl (and the user's language), suggested days. It uses the Brand kit.
- The page shows the plan as editable cards, Petiht's price per item and the **total**; one "Make all" confirmation starts the jobs (existing job queue).
- Finished items become **post drafts**: media + caption. The user previews each and presses **Post to Petiht** (rule 2).
- Posting uses Petiht's existing endpoint `ai/post-to-feed` (server: `apis/php/index.php` line ~594 → `postAiToFeed` in `apis/php/modules/ai/controller.php`; mirror the fields the Flutter app sends in `screens/feed/components/story_studio_screen.dart` and `cartoon_studio_screen.dart`). Add it to the fake Petiht server.
- New MCP tools: `petiht_plan_content` (no cost), `petiht_make_plan` (needs `confirm_total`), `petiht_post_draft` (needs `confirm_post: true`, only for a draft the user previewed in the page or approved in chat).
- Ship a Kiro Crew agent definition for the Bot ("Petiht Content Crew") with a prompt that follows rules 1 and 2.

## Feature 2: Scheduled drops (spec `scheduled-drops`)

Petiht works while the user sleeps.

- In the page: "Every Monday at 8:00, make a promo video from my Brand kit" (tool, prompt template, day/time, price cap per run and per week, auto-post on or off).
- Run with **Kiro Crew's scheduler** (`kirocrew cron`), calling the app's backend or MCP tools; if the app cannot register a cron itself, show the exact command and register it through the documented way.
- Each run: fresh Petiht price → within the cap → make it → save a post draft (or post if auto-post is on) → **notify the user's phone** through Kiro Crew's phone link if available.
- A "Schedules" panel: next run, last result, credits spent this week, Pause, Run now (asks for the price), Delete.
- Tests: cap stops a run, paused schedule does nothing, a failed run is reported, nothing posts when auto-post is off.

## Feature 3: Family Archive (spec `family-archive`)

Restore a whole family album at once and share it.

- Drop a folder (or many photos) of old family pictures. Show the count and Petiht's **total price**; one confirmation.
- Restore them in the background queue (existing batch restore), resumable after a restart, with progress, retry of failed ones, no double charge.
- Group results into **albums** (by folder name or date); compare before / after with a slider in the large viewer.
- Optional: make a "family memory" Story video from chosen photos (existing Story video flow, its own price confirmation).
- Make a **shareable album page** with Kiro Crew Artifacts (restored photos, titles, captions), so relatives abroad can see it. Only the user's chosen photos go into it.

## Feature 4: Telenovela Writers' Room (spec `writers-room`)

Plan a whole season, not one episode.

- A small crew of agents: **writer** (season plan), **director** (scenes, shots, length per episode), **Kreyòl coach** (natural dialogue, word budget per length from `ai/telenovela/config`).
- Output: a **series bible** (characters with their @Tags, voices, personalities, setting, rules of the world) and **10 episode outlines** with arcs. Keep it in Kiro Crew memory so later episodes stay consistent (names, relationships, events).
- The user edits the outlines in the page; then "Write episodes" fills each episode through Petiht's free `episode-write`, and a **continuity check** flags conflicts (a character who left comes back, a name changed).
- "Make the season" queues the paid episode videos with **one total price** and one confirmation (rule 1).
- A **season page** (Kiro Crew Artifact) with the episodes in order and the bible.

## Finish

- README: the four features with screenshots, how they use Kiro Crew, the safety rules.
- Journal: an honest entry per feature, what works, what was not verified (especially anything only checkable inside the real Kiro Crew dashboard).
- All tests green: `pytest tests -q` and `node ui/test/layout.test.mjs`.
