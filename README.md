# Petiht Studio · a Kiro Crew app

## Latest work (built with Kiro), newest first

| Date | What | Details |
|---|---|---|
| 4 Dec 2026 | **Live in Petiht Studio: create your Petiht account, then buy AI credits or a Pro plan, without leaving Kiro Crew.** A new user signs up in the app ("Join Petiht") and lands signed in. From the profile menu or Settings, Buy AI credits, Get Pro and Add money open Petiht's own secure page in the browser, already signed in; payment happens on petiht.com, and the new credits and Pro plan show up in the app. Real screenshots below. | [registration](.kiro/specs/registration/) · [petiht-portal](.kiro/specs/petiht-portal/) · [profile-menu](.kiro/specs/profile-menu/) · [journal step 39](docs/kiro-journal.md) |
| 4 Dec 2026 | **A simpler header with one profile menu**: the header has only the Petiht logo and tagline, the credit balance and your profile button (avatar with a crown when you are Pro, @username, a small arrow). The profile menu shows your credits and plan, then Buy AI credits, Wallet · Add money, Get Pro (Manage Pro when you are Pro), Settings and Sign out. Keyboard: Enter, Space or Arrow Down opens it, the arrows, Home and End move, Esc closes it. Signed out, the button is "Sign in". | [spec](.kiro/specs/profile-menu/) · [journal step 38](docs/kiro-journal.md) · `ui/src/profile.tsx` |
| 4 Dec 2026 | **Petiht's own look is back as the default; the Halloween look is an option in Settings (off by default)**. Petiht Studio is Petiht's desktop app, so its users see Petiht's look first: the Petiht palette, the logo and the tagline "Turn your wildest ideas into creative magic.", plain titles and the usual icons. Settings → Appearance → **Halloween look** turns the haunted night design on; the choice is saved for the next start. | [spec](.kiro/specs/halloween-theme/) · [journal step 37](docs/kiro-journal.md) · `ui/src/theme.ts`, `ui/src/StudioPage.tsx` |
| 4 Dec 2026 | **Buy AI credits, Get Pro, Add money on petiht.com**: buttons by the credit balance, in Settings → Petiht account, and inside the "Not enough Petiht credits" and "Pro members" messages. Each click opens the Petiht portal in your browser, already signed in: press "Continue as @username" and pay there. Payment stays on petiht.com. When you come back, the app shows "+N credits added" or "You're Pro now" with your plan, and a Pro badge by your name. | [spec](.kiro/specs/petiht-portal/) · [journal step 36](docs/kiro-journal.md) · `backend/studio/portal.py`, `ui/src/portal.tsx` |
| 4 Dec 2026 | **Preview above the header**: the large photo and video preview is no longer covered by the app header, so its Close, Download and Open folder buttons can be clicked. | [journal step 35](docs/kiro-journal.md) · `ui/src/theme.ts` |
| 4 Dec 2026 | **Register button and register page**: a gold Register button next to Settings replaces Sign in while you are signed out. It opens a register page with a welcome side ("Join Petiht" and what an account gives you) and the sign-up form, or the emailed-code step. "Already have an account? Sign in" opens Settings. The signed-out notice offers both. | [spec](.kiro/specs/registration/) · [journal step 34](docs/kiro-journal.md) · `ui/src/signup.tsx` |
| 4 Dec 2026 | **Sign-up live on petiht.com**: "Create a Petiht account" now creates the account through the Petiht Studio bridge and signs the user in at once. The bridge's answers each have their place on the form: Petiht's checks under their field, its per-network limit and other refusals on the form. Checked live without creating an account: username "a" shows Petiht's message under Username; a wrong password shows "The password you entered is incorrect". | [spec](.kiro/specs/registration/) · [journal step 33](docs/kiro-journal.md) |
| 4 Dec 2026 | **Create a Petiht account from the app**: "Create a Petiht account" under Sign in, a form with the Terms and Privacy links, Petiht's own message next to the right field, a step for the emailed code with Resend, a 2-second cooldown. | [spec](.kiro/specs/registration/) · [journal steps 30-32](docs/kiro-journal.md) · `backend/studio/account.py`, `ui/src/signup.tsx` |
| 4 Dec 2026 | **New demo video link**: https://www.youtube.com/watch?v=vJ-Pf7G1BoQ | README demo row and thumbnail link |
| 4 Dec 2026 | **Honest screenshot check**: the no-purple pixel test now checks only the app's area of the real Kiro Crew screenshots (Kiro Crew's own top bar and sidebar cropped out); new real screenshots of Skills and Video. 3 screenshots still fail, on purple-ish pixels inside users' photos. | [journal step 28](docs/kiro-journal.md) · `tests/test_ui_source.py` |
| 4 Dec 2026 | **Haunted night design** from the founder's mockup: a moon and haunted house behind the header, bats, a cauldron, lantern, jack-o'-lanterns, a big ghost, a fence and a tombstone around the page, fog, ember-orange glowing frames, serif titles, a witch hat on the logo, a red Make button with a blood drip, the mockup's icons and words ("Summon your creativity. Bring your wildest ideas to life.", "The Summoning Chamber", "Haunted Content Vault"). Drawn in the app, no image files; still no purple. | [spec](.kiro/specs/halloween-theme/) · [journal step 27](docs/kiro-journal.md) · `ui/src/haunted.tsx` |
| 3 Dec 2026 | **New header tagline**: "Turn your wildest ideas into creative magic." (French: "Transformez vos idées les plus folles en magie créative.", Kreyòl: "Fè ide ki pi fou ou yo tounen maji kreyatif.") | [journal step 26](docs/kiro-journal.md) · `ui/src/i18n/*.json` `app.subtitle` |
| 3 Dec 2026 | **Halloween look**: ghosts and candle embers drifting over the page, a Halloween icon set drawn in the app (potion, ghost, bat, cauldron, witch hat, jack-o'-lantern, moon, candle, spell book, wand), bats in the header, a cobweb on the command bar. Decorative only, off with reduced motion, Haiti palette (no purple). | [spec](.kiro/specs/halloween-theme/) · [journal step 24](docs/kiro-journal.md) · `ui/src/halloween.tsx` |
| 3 Dec 2026 | **Telenovela Writers' Room**: series bible, 10 outlines, continuity check, free writing, one total for the season, three agents (writer, director, Kreyòl coach), season page. | [spec](.kiro/specs/writers-room/) · journal steps 22-23 |
| 3 Dec 2026 | **Family Archive**: a whole folder with one total, a resumable batch that never pays twice, albums, before/after slider, family memory video, share page. | [spec](.kiro/specs/family-archive/) · journal steps 20-21 |
| 3 Dec 2026 | **Scheduled drops**: schedules with Petiht's price and caps per run and per week, on Kiro Crew's scheduler, bell notes to the phone. | [spec](.kiro/specs/scheduled-drops/) · journal steps 18-19 |
| 3 Dec 2026 | **Content Crew**: a week plan with one confirmed total, post drafts posted only after your preview, the Content Crew agent. | [spec](.kiro/specs/content-crew/) · journal steps 13-17 |

## New: join Petiht and buy credits or Pro, right inside Petiht Studio

Anyone with Kiro Crew can now start with Petiht from the desktop, no phone needed:

1. **Create a Petiht account in the app.** Open Petiht Studio and press *create an account* (or **Sign in → Create a Petiht account**). Username, email, password, the Terms box, and **Create my account**: the account is made on petiht.com and you are signed in at once. The same account works in the Petiht phone app.
2. **Buy AI credits or a Pro plan.** Click the credit balance or your name at the top right, then **Buy AI credits**, **Wallet · Add money** or **Get Pro** (the same buttons are in **Settings → Petiht account**). Petiht's own page opens in your browser, already signed in: press *Continue as @username* and pay there. Petiht Studio never takes payment or card details.
3. **Use them in the app.** Back in Petiht Studio, the new balance appears by itself ("+N credits added"), Pro shows as a crown on your avatar, and every tool (Restore, Video, Telenovela, Skills, Plan, Schedules, Family Archive, Writers' Room) can use them. Petiht shows its price before anything is spent.

| Create a Petiht account in the app | Buy credits or Pro from Settings | Petiht opened in the browser; the credits update when you come back |
|---|---|---|
| ![Join Petiht: the Create a Petiht account form in Petiht Studio, in Kiro Crew](docs/img/app-create-account.png) | ![Settings: signed in, Buy AI credits, Get Pro and Add money, the Halloween look switch off](docs/img/app-buy-settings.png) | ![The note "Petiht opened in your browser. Press Continue as @demon5, then finish there", with the jobs and the gallery](docs/img/app-buy-opened.png) |

*Real screenshots of Petiht Studio in Kiro Crew with a new Petiht account, 4 Dec 2026. The purple around the page is Kiro Crew's own window, not the app.*

![Petiht Studio: the Petiht logo and tagline, the credit balance and the profile button, the command bar and the Telenovela panel](docs/img/stub-host-video-panel.png)

Your account is in one menu: click your name (or the credit balance) at the top right.

<img src="docs/img/stub-host-profile-menu.png" alt="The profile menu open under @manmanjo: 479 credits, Free plan, then Buy AI credits, Wallet · Add money, Get Pro, Settings and Sign out" width="420">

The Halloween look is optional: **Settings → Appearance → Halloween look**, off by default.

<img src="docs/img/stub-host-settings-look.png" alt="Settings: the Petiht account, Language, and Appearance with the Halloween look switch, off" width="560">


## From the founder

The project itself is new: it is a Kiro Crew app built with Kiro that I named **Petiht Studio**.

I built it to enter the **Best Startup Project** category. I used Kiro to build something my existing customers were asking for: *a way to use Petiht's features on a laptop*. I used my existing mobile app's backend to make that possible, so existing users keep the same balance and the same paid plan, and they can access the content they created in the mobile app from the Kiro Crew app too. I also added new features where they can use Kiro Crew to automate tasks and create faster, better and more.

It saved me months and the cost of building a separate desktop app, and customers are satisfied.

> **My users asked me for a desktop app. Building one from scratch would have cost me months and money I don't have. Kiro Crew gave it to them.**

I am a solo founder. Ten months ago I launched my startup in generative AI for images and video, and I built **Petiht**, a mobile app.

Petiht solves a big problem for content creators in my country, Haiti. International apps like ChatGPT and Gemini can only be paid with a debit card, and a huge number of people here don't have one. So they were locked out of the best AI. Petiht has **local payment** that every creator can use. They pay monthly and get the best AI models for text, image and video, inside one app, in Kreyòl. Today more than **10,000 people** use it.

Then they started asking me the same thing: *"Where is the desktop version?"* With Kiro, I built **Petiht Studio**, a Kiro Crew app that brings Petiht to the laptop. Same account, same credits, same gallery as the phone. And Kiro Crew does what a phone can't: agents that plan your posts, schedules that post for you, a whole family archive restored at once.

I saved the time and the cost of a desktop app, and my users got the app they asked for.

— Petit Sebastien, founder of Petiht

---

**Petiht is a creative platform for people who sell.** Creators, TikTok Shop owners and small businesses use it to make the product photos and short videos that bring them more sales, and to learn how to create for their business, not just to press a generate button. Ready-made Skills show what works, the Brand kit keeps every picture in the shop's own style, and Kreyòl is built in.

**Petiht Studio brings that platform to the computer, inside Kiro Crew.** Same account, same credits, same gallery as the phone. Restore old photos, turn a product photo into a video, make Telenovela Kreyòl episodes with a saved cast. Then let Kiro Crew do what a phone can't: an agent plans a week of posts, a schedule posts a new video every Monday, Wednesday and Friday, and a whole photo archive is restored at once. Nothing spends a credit without a price you confirmed, and nothing is posted without you seeing it first.

| | |
|---|---|
| 🎬 **Demo video** (3 min) | https://www.youtube.com/watch?v=vJ-Pf7G1BoQ |
| 💻 **Source code** | https://github.com/bastien509/petiht-studio |
| 🧪 **For judges** | [How to test it](#for-judges-how-to-test-it) · [What is new](#what-is-new-and-what-existed-before) |
| 📦 **Install in Kiro Crew** | `kirocrew app install https://github.com/bastien509/petiht-studio` |
| 🧭 **Kiro spec, steering, hooks** | [`.kiro/`](.kiro) |
| 📓 **Build journal** (every step, what failed) | [`docs/kiro-journal.md`](docs/kiro-journal.md) |

Kiroween 2026 · Category **Frankenstein** · Bonus prizes **Best Startup** and **Best Kiro Crew App** · Built with **Kiro** (IDE) for **Kiro Crew** · MIT license · Author: Petit Sebastien

[![Petiht Studio demo video](docs/img/demo-video.jpg)](https://www.youtube.com/watch?v=vJ-Pf7G1BoQ)

## How it fits together

```mermaid
flowchart LR
  U["Petiht user<br/>laptop"] --> K["Kiro Crew"]
  K --> P["Petiht Studio app<br/>page + Python backend"]
  K --> A["Kiro Crew agents<br/>Content Crew, Writers' Room"]
  K --> S["Kiro Crew schedule<br/>petiht-drops"]
  A -->|"MCP tools<br/>confirm_price"| P
  S --> P
  P -->|"user's own Petiht login<br/>no API key"| B["petiht.com/apis/studio<br/>bridge: allow-list, signs on the server"]
  B --> API["Petiht API<br/>same account, credits, gallery<br/>as the mobile app"]
  M["Petiht mobile app"] --> API
```

### The real app, in Kiro Crew (with the optional Halloween look on)

![Story video in Kiro Crew: the haunted night header with the moon and haunted house, the photo with the people, scene and place written by Petiht](docs/img/app-video.png)

| Restore: Petiht's price before anything is spent | Telenovela Kreyòl: a series with a saved cast |
|---|---|
| ![Restore: drop a photo, the optional note, Brand kit and Petiht's price](docs/img/app-restore.png) | ![Creating a new Telenovela series](docs/img/app-telenovela.png) |

| Plan a week of posts (or ask the Content Crew agent) | Schedules: Monday, Wednesday, Friday at 8:00 |
|---|---|
| ![The Plan tool with Plan it and Plan with the Content Crew agent](docs/img/app-plan.png) | ![An active schedule that posts by itself, with caps per run and per week, and the scheduler's last check](docs/img/app-schedules.png) |

| Family Archive: a whole folder at once | Skills: Petiht's one-tap recipes, price first |
|---|---|
| ![Family Archive: drop a folder of old photos](docs/img/app-family-archive.png) | ![Skills with a photo and Petiht's price of 63 credits](docs/img/app-skills.png) |

*Real screenshots of Petiht Studio running in Kiro Crew with a Petiht account, 4 Dec 2026, taken with the Halloween look switched on in Settings. The app opens with Petiht's own look (the screenshot at the top). The purple around the page is Kiro Crew's own sidebar, not the app.*

## Who it is for

Small creators, shops and families in Haiti and the diaspora already use **Petiht** (petiht.com, a Haitian social and AI-creation platform) on their phones. Petiht Studio gives them the same tools on their computer: a shop owner makes a 10-second video of the shop, a family restores a whole folder of grandparents' photos, a creator writes the next season of a Kreyòl telenovela. Same account, same credits, same Petiht gallery.

## What it does

| | |
|---|---|
| **One command bar** | "What do you want to make?" Type *restore grandma's photo*, *une vidéo de 10 secondes pour ma boutique*, *Plan my shop's week: 3 photos and 2 short videos*, *Every Monday at 8:00, make a promo video*, *Ranje tout vye foto nan dosye grann mwen* or *Plan the season of my telenovela*: keyword routing in Kreyòl, French and English (no AI) picks the tool and reads hints (length, shape, quality, days and time). The picked tool is shown; the chips change it. |
| **Restore** | A photo goes to Petiht's restoration (`ai/quick-post/*`): scratches, fading and blur repaired, the face kept. Several photos at once show **N × Petiht's price** and one question. |
| **Video** | **Story video** (Petiht Pro, `ai/story-studio/*`): one photo, Petiht describes the scene and up to four people, you say what each says and what happens with @Person tags. **Quick video** (Video kreyol, `ai/petiht-pro/*`): words and an optional photo. 5 to 15 s, three shapes, 360p to 1080p. |
| **Telenovela** | The mobile app's flow (`ai/telenovela/*`): series, cast with photos, characters, episodes written for free by Petiht, then made. |
| **Skills** · **Brand kit** | Petiht's one-tap recipes; a shop's name, logo, colours, slogan and style on this computer, added to prompts with one toggle. |
| **Content Crew** (round 3) | A week of photos and short videos for a shop. The plan (prompt, Kreyòl caption and one in your language, day) is made without AI in the page, or by the **Petiht Content Crew** agent in Kiro Crew chat. Editable cards with Petiht's price each and **one total**; one yes makes them all. Finished items become **post drafts**: you open the preview (media, caption, "public on Petiht") and press **Post to Petiht**. |
| **Scheduled drops** (round 3) | "Every Monday at 8:00, make a promo video from my Brand kit": tool, prompt (`{brand}`, `{date}`), days and time in your time zone, a **price cap per run and per week**, auto-post off unless you turn it on. Kiro Crew's scheduler checks every 15 minutes; each run reads Petiht's fresh price, stops (spending nothing) above a cap, makes a draft (or posts, if you turned auto-post on) and sends you a bell note, which Kiro Crew pushes to your phone. Pause, Run now (its own price question) and Delete in the page. |
| **Family Archive** (round 3) | Drop a whole folder: the count and the **total** (count × Petiht's price), one yes. The backend restores one photo after the other, keeps going when one fails, stops before the next photo if the price changes or credits run out, and goes on after a restart **without paying twice**. Albums by folder or by year (the photo's own date when it has one), a **before/after slider**, Retry failed (its own total), an optional **family memory video** from up to 5 restored photos (its own price), and a **share page** with only the photos you chose: a Kiro Crew Artifact and a file to send. |
| **Telenovela Writers' Room** (round 3) | A season for one of your series: a **series bible** (logline, setting, rules, characters with @Tags, voices, personalities) and **10 episode outlines** with an arc. Three Kiro Crew agents work on it with you in chat: the **writer** (season plan), the **director** (scenes, shots, length) and the **Kreyòl coach** (dialogue inside Petiht's word budget). A **continuity check** flags conflicts; **Write** uses Petiht's free `episode-write`; **Make the season** shows one total and asks once; a **season page** with only the parts you pick. |
| **Gallery** | Local copies plus your Petiht gallery, newest first, filters, previews, a large viewer, download, open folder. |
| **Agents (MCP)** | 17 tools for Kiro Crew agents (below). Paid tools need `confirm_price` or `confirm_total` equal to what Petiht returned. |
| **Three languages** | English (default), Kreyòl, French. |
| **Halloween look (optional)** | Off by default: the app opens with Petiht's own look. **Settings → Appearance → Halloween look** turns on a haunted night scene, slow ghosts and candle embers drifting over the page, a Halloween icon set drawn in the app (potion, ghost, bat, cauldron, witch hat, jack-o'-lantern, moon, memorial candle, spell book, wand), bats in the header, a cobweb on the command bar. Decorative only: hidden from screen readers, never in the way of a click, off when the system asks for reduced motion, and still the Haiti palette. The choice is saved with the app's settings. |

## Credits belong to Petiht

- **Petiht prices and charges every generation.** The app shows the price Petiht's own config endpoint returns (Restore: `ai/quick-post/config`; photos: `ai/goat/config`; Video, Telenovela and the memory video: `ai/telenovela/config`; Skills: `ai/skills/catalog`). It never computes a price; a plan, a batch or a season shows **one total, labelled as the sum (or the count times) of Petiht's prices**.
- **Nothing is spent before you confirm**, and the confirmation must equal Petiht's fresh price or total. Right before each paid call the backend asks Petiht again; if the price moved, it stops with the new price and nothing is charged.
- **A paid request is never sent twice.** If Petiht does not answer after a paid request left, the item ends as "check your Petiht gallery", never as a retry, also after a restart.

## The safety rules of round 3

From `docs/next-features.md`, kept in [`.kiro/steering/security.md`](.kiro/steering/security.md) (rules 9-14) and tested:

| Rule | How |
|---|---|
| One confirmed total for several items | Plans, batches and seasons: the page shows one total and asks once; the backend re-reads every price and starts nothing if the total moved (`CONFIRM_TOTAL_REQUIRED`, `PRICE_CHANGED`). Each item's job still re-checks its own price. MCP paid tools need `confirm_price` / `confirm_total`. |
| Nothing posted without your preview | A draft is posted only after the page showed it (media, caption, privacy) and you pressed Post; an edited caption needs a new preview. From an agent: `confirm_post: true` plus the exact caption, which Kiro Crew's per-call approval shows you. A schedule posts by itself only when you turned auto-post on for it, and only within its cap per run. A lost answer is never posted again. |
| Schedules have caps and can be paused | Every run reads Petiht's fresh price; above the cap per run or the week's cap it spends nothing and tells you. A paused schedule does nothing, not even a price read. Pause, Run now and Delete are in the page. |
| Read-only Petiht source, no secrets | Unchanged from the first rounds. |
| Documented Kiro Crew interfaces only | `app.json` `crons`, `agents`, `mcpServers`, `permissions`; the published SDK's `openChat`; `ctx.call_tool` / `ctx.notify` in a cron script; the app token and `/api/artifacts`. The app secret goes only to the gateway origin Kiro Crew injected, after checking `KIROCREW_GATEWAY_ORIGIN_PROOF`, and only on loopback. |
| Shared pages hold only what you picked | Share and season pages: the chosen photos (re-encoded, no EXIF), titles and captions, or the chosen parts of the bible and scripts. No prompts, no Petiht links, no account data, no paths. |

## How the four features use Kiro Crew

| Kiro Crew part | Used for |
|---|---|
| **Agents** (`app.json` `agents`) | `petiht-content-crew`, `petiht-writer`, `petiht-director`, `petiht-kreyol-coach`. Their only tools are the app's MCP server and `memory_recall`. Kiro Crew's own validator: 0 problems. |
| **Chat** (`useChatLauncher().openChat` from the app SDK) | "Plan with the Content Crew agent" and the three Writers' Room buttons open a chat with that agent and the request or the room id. |
| **MCP** (`mcpServers`) | The agents' tools and the cron's tools; one server, the same data folder as the backend. |
| **Scheduler** (`app.json` `crons`, `permissions.cron`) | `petiht-drops`, every 900 s, runs `backend/cron_drops.py:run`; it calls `petiht_run_due_schedules` through `ctx.call_tool` and sends the notes with `ctx.notify`. Kiro Crew's cron script scanner accepts the script. `kirocrew cron list` shows the job, `kirocrew cron history <id>` its runs. |
| **Bell notes and phone** | `ctx.notify(text, title="Petiht Studio")` makes a dashboard bell note, which Kiro Crew sends by Web Push to the phones subscribed to your dashboard. |
| **Artifacts** (`permissions.api: /api/artifacts`) | Share pages and season pages are saved as HTML artifacts with an app token (`POST /api/apps/petiht-studio/token`, then `POST /api/artifacts`, `PATCH` to update). |
| **Memory** | Agents recall with `memory_recall`; Kiro Crew forms memories from the chats the page opens. |

**In Kiro Crew (real recordings, sped up):**

| The Content Crew agent waits for my yes | A drop every Monday, Wednesday and Friday |
|---|---|
| ![Content Crew agent in the Kiro Crew chat](docs/img/5-crew-agent-yes.gif) | ![Scheduling drops in Petiht Studio](docs/img/6-crew-schedule.gif) |

![Petiht Studio in Petiht's own look and in the optional Halloween look](docs/img/7-two-looks.gif)

Petiht Studio opens in Petiht's own look. The Halloween look is one switch in Settings → Appearance, off by default.

![A product photo becoming a TikTok video in Petiht Studio](docs/img/8-tiktok-video.gif)

A seller's product photo becomes a short video for TikTok: Story video, Petiht's price shown before anything is spent, then the finished video in the gallery.

![Scheduling a week of product posts to the Petiht feed with the Content Crew agent](docs/img/9-scheduled-posts.gif)

A week of product posts with the Content Crew agent: it writes the captions, asks before spending (21 credits for 3 photos), and Monday's photo goes on the Petiht mobile feed.

**What Kiro Crew does not offer an app here** (written in the journal with the closest supported way):
- **Bots**: an app ships agents but cannot create a Bot (the proposal path is switched off in 0.14.1). To keep the Content Crew as a Bot, open Kiro Crew's **Bots** page and make one from the `petiht-content-crew` agent.
- **A cron per schedule**: an app cannot register crons at run time, so one fixed 15-minute cron decides which schedules are due.
- **A public link**: artifacts stay on this computer (publishing needs a provider this edition does not have), so every share page is also a file you can send.
- **Writing to memory**: an app cannot add memory records; the room lives in the app and the agents read it through MCP.

## What is new, and what existed before

The rules ask to say what existed before the hackathon, so here it is plainly.

| Built during Kiroween 2026 (3 Dec 2026, all in this repo) | Existed before (my startup, not part of this entry's code) |
|---|---|
| Petiht Studio: the Kiro Crew app, its Python backend, MCP server, React page, the four Kiro Crew agents, the `petiht-drops` cron, tests | The **Petiht mobile app** (Flutter) that 10,000+ people use |
| The `.kiro/` folder: steering, five specs, the save hook | The **Petiht API** on petiht.com (accounts, credits, AI generation, gallery) |
| The no-key sign-in bridge `petiht.com/apis/studio` (new files only, nothing existing changed) | The AI models Petiht calls behind its API |

Every commit in this repo is from the Submission Period. Petiht Studio *uses* the Petiht API the same way the mobile app does; none of the API's code is in this repo.

## For judges: how to test it

1. Install Kiro Crew 0.14.1 or later, then install the app:
   ```bash
   kirocrew app install https://github.com/bastien509/petiht-studio
   ```
   **On Windows, if PowerShell says `kirocrew` is not recognized** (the Kiro Crew installer does not add it to PATH), use the full path:
   ```powershell
   & "C:\Program Files\KiroCrew\resources\backend-dist\kirocrew-backend\bin\kirocrew.cmd" app install https://github.com/bastien509/petiht-studio
   ```
2. In the Kiro Crew dashboard, **trust** and **enable** Petiht Studio.
3. Open **Settings** in the app and sign in with the **test Petiht account** given in the private testing field of the Devpost submission (it has credits). No API key is needed.
4. Try **Restore** (see the price, confirm), **Plan** (or "Plan with the Content Crew agent" in the Kiro Crew chat), and **Schedules**.

Nothing spends a credit without a price you confirm, so you can look around freely.

## Install in Kiro Crew

Requires Kiro Crew 0.14.1 or later. The UI bundle `ui/dist/index.mjs` is committed, so no build is needed.

```bash
kirocrew app install https://github.com/bastien509/petiht-studio
```

(or `kirocrew app install ./petiht-studio` from a clone)

On Windows the `kirocrew` command is not on PATH after installing Kiro Crew. Use the full path, or add its folder to PATH for the current PowerShell window:

```powershell
& "C:\Program Files\KiroCrew\resources\backend-dist\kirocrew-backend\bin\kirocrew.cmd" app install https://github.com/bastien509/petiht-studio
# or
$env:Path += ";C:\Program Files\KiroCrew\resources\backend-dist\kirocrew-backend\bin"
kirocrew app install https://github.com/bastien509/petiht-studio
```

Then open the Kiro Crew dashboard, **trust** and **enable** "Petiht Studio". After an update of this folder, use **Sync** on the app's card (or run the install again; `data/` is kept). This version asks for two new permissions: **cron** (the `petiht-drops` schedule check) and the **`/api/artifacts`** API (share pages); approve them when Kiro Crew asks. The four agents appear in Kiro Crew's agent list.

Optional helpers, detected at run time: **Pillow** (bundled with Kiro Crew's Python) makes previews, re-encodes share-page photos and reads photo dates; **`ffmpeg`** on PATH gives videos a poster frame.

**No Petiht account yet?** Any Kiro Crew user can join from inside the app: **Sign in (top right) → Create a Petiht account**. Choose a username, give your email and a password, tick "I agree to the Petiht Terms and Privacy Policy", and press **Create my account**. The account is made on petiht.com and you land signed in, with your credit balance at the top right. If Petiht's username, email or password check says no, its message shows under that field. The password is sent once to Petiht and never stored by Petiht Studio.

## Set up

1. **Settings → Petiht account**: sign in with the **same username (or email) and password as in the Petiht app**, or **create a Petiht account** there. No API key is needed: the app talks to `petiht.com/apis/studio`, a small bridge on petiht.com that forwards only the endpoints this app uses and signs them on the server, so the system key never leaves petiht.com. Two-factor is supported. Your password is sent once to Petiht and never stored; only the login token is kept, in the app's masked `data/credentials/` folder.
2. *(Petiht developers only)* **Settings → Advanced**: the direct API (`https://petiht.com/apis/php`) with an API key and secret, write-only fields.
3. The top right shows your credits and your profile menu (Buy AI credits, Wallet · Add money, Get Pro, Settings, Sign out). Type what you want to make.

## MCP tools for Kiro Crew agents

| Tool | Paid | What it does |
|---|---|---|
| `petiht_credits` | no | Video credits balance and username |
| `petiht_restore_photo` | **yes** | `photo_path`, `prompt?`, `aspect_ratio?`, `use_brand_kit?`, `confirm_price?` |
| `petiht_make_video` | **yes** | `prompt`, `photo_path?`, `duration?`, `aspect_ratio?`, `resolution?`, `use_brand_kit?`, `confirm_price?` |
| `petiht_job_status`, `petiht_list_creations` | no | A job's state and files; creations, newest first |
| `petiht_plan_content` | no | A week plan from a request or the agent's own items, with Petiht's price per item and the total |
| `petiht_make_plan` | **yes** | Makes every item; needs `confirm_total` equal to Petiht's current total |
| `petiht_list_drafts` | no | Post drafts with their files and captions |
| `petiht_post_draft` | no credits | Without `confirm_post` it returns the preview; with `confirm_post: true` and the exact caption it posts once (public) |
| `petiht_run_due_schedules`, `petiht_schedule_notes_sent` | within your caps | The cron's two tools: run the due schedules (fresh price, caps) and mark the notes sent |
| `petiht_room_list`, `petiht_room_get`, `petiht_room_save_bible`, `petiht_room_save_outlines`, `petiht_room_check`, `petiht_room_write` | no | The Writers' Room: read, change the bible and outlines, the continuity check, free writing. No paid video. |

A paid tool called without its confirmation spends nothing and returns Petiht's price or total with "ask the user, then call again". The MCP server reads the same data folder as the backend; where Kiro Crew's sandbox hides the masked `credentials/` folder from agent processes, the tools say so and point to the dashboard.

## Security

| Rule | How |
|---|---|
| No secrets in the repo | The API key, secret and sign-in token live only in `data/credentials/petiht.json` (`credentialMasks: ["credentials/"]`). `data/` is git-ignored. |
| Secrets never reach the page, the logs or error text | The page only learns `configured` and `signedIn`. Tested over HTTP and in the smoke run. The app secret (`KIROCREW_PROXY_SECRET`) is sent only as `X-App-Secret` to the proven loopback gateway's token route, never in a body, query or log. |
| The password is never stored | Sent once to `auth/signin` and dropped. |
| All Petiht calls go through the backend | The page talks only to `/apps/petiht-studio/api/*`; media comes as blob URLs. |
| Gateway signature | Every route except `/health` checks `X-KiroCrew-Proxy` with Kiro Crew's own `verify_proxy_request`. Tested on each of the 81 signed routes. |
| Payment stays on petiht.com | Buy AI credits, Get Pro and Add money ask Petiht for a new one-time link on every click and open it in your browser, only if it is `https://petiht.com/portal/studio-login`. The link is never logged, stored or sent to the page. The app takes no payment and shows no prices of its own. |
| Only Petiht | https on `petiht.com` or a subdomain (loopback for tests). Media only from Petiht hosts, size-capped. |
| Input checks | Body caps, photo type by magic bytes, enums, @Tags as Petiht makes them, files served only from `data/`. |

## Tests

| Suite | Result (4 Dec 2026, this machine) |
|---|---|
| `pytest tests -q` (Python 3.12.10 venv, Pillow 13.0.0, tzdata 2026.6, includes the real-browser test; run in five groups) | **463 passed, 3 failed**. The 3 are the no-purple pixel check on the real dashboard screenshots `app-home-drafts.png`, `app-skills.png` and `app-video.png`: after cropping out Kiro Crew's own top bar and sidebar, the pixels left are in users' photos shown in the app (6, 9 and 57 pixels of skin and clothing tones), not in the app's colours. |
| `pytest tests -q -m "not browser"` (the save hook's command) | the same, without the browser test |
| `ui`: `npm run typecheck`, `npm run build` | clean; `dist/index.mjs` 456 kB, host modules only |
| `ui`: `node test/layout.test.mjs` (headless Chrome) | passed, **194 checks**, in both looks (Petiht's own look by default; the Halloween look switched on in Settings, then off, and kept after a restart), including the profile menu (only the logo, credit chip and profile button in the header; the menu by click, by the credit chip and by keyboard; its 5 items in order; Esc, Tab and a click outside; focus back; Manage Pro while Pro; Sign in when signed out; a 360 px window): layout, colours, contrast ≥ 4.5:1, no purple, names, focus, the earlier pages, and for round 3: plan cards and one total, post preview (Post only after the preview), schedules (price, caps, Pause, Run now, Delete), the archive (a real folder, one total, retry, albums, before/after slider with the keyboard, memory video, share page), the Writers' Room (agents' chat, continuity, write all, one total for the season, season page), and the Halloween look (particles hidden from screen readers, never taking a click, gone with reduced motion; the icon set; no purple), and creating an account (the link, the form and its Terms/Privacy links, field messages, Petiht's message under the username, passwords cleared, the cooldown, the code step, welcome and credits; the Register button next to Settings and the register page), and buying on petiht.com (the buttons in the top bar, Settings and the not-enough-credits message, one opening per click, "+100 credits added" on focus, "You're Pro now" and the Pro badge from the 15-second re-read, "Too many tries" with a 2-second wait) |
| `tools/smoke_run.py` on Kiro Crew's bundled Python 3.12.16 | passed |
| The petiht.com bridge (`community2/tests_local/studio_bridge_test.php`, two local PHP servers) | **30 checks passed**; live: allow-list (404), sign-in required (401), signature accepted by Petiht, sign-up open (username "a" → `username_invalid`), wrong password → `wrong_password` |
| Kiro Crew's own checks | `AppManifest.validate`: no errors; `kirocrew agent validate`: 0 problems for 4 agents; cron script scanner: accepted |

```bash
python -m venv .venv && .venv/Scripts/python -m pip install pytest Pillow==13.0.0 tzdata==2026.6
cd ui && npm ci && cd ..                                              # only for the browser test
.venv/Scripts/python -m pytest tests -q
"C:\Program Files\KiroCrew\resources\backend-dist\kirocrew-backend\python.exe" tools/smoke_run.py
```

**Verified live by the founder in Kiro Crew (3 Dec 2026), with a real Petiht account:**
- sign-in through the bridge (no key), credits, the gallery with real photos and videos
- Restore with Petiht's price first, Story video, and a failed generation giving the credits back
- the **Content Crew agent in a real Kiro Crew chat**: it wrote the plan, waited for the yes, and the jobs show "started by an agent"
- a **real post on Petiht** from the post drafts ("Posted on Petiht")
- the **`petiht-drops` cron running**: the Schedules page shows "Kiro Crew's scheduler last checked your schedules: Thu, Dec 3, 09:34 PM"; that time is only written when the cron reaches the app's MCP server through `ctx.call_tool`
- an active schedule (Monday, Wednesday, Friday at 8:00, posts by itself, caps per run and per week)

**Checked live on petiht.com (4 Dec 2026), creating nothing:** the bridge answers (`ping`); sign-up with username "a" comes back as Petiht's "Please enter a valid username (a-z0-9_.) with minimum 3 characters long" (`username_invalid`), which the app puts under Username; sign-in with a wrong password shows "The password you entered is incorrect".

## Layout

```
app.json                Kiro Crew manifest (backend, page, masks, MCP, agents, cron, permissions)
agents/                 the four Kiro Crew agent specs
backend/server.py       HTTP server: gateway check, route table, media
backend/mcp_server.py   MCP server for agents and the cron (stdio)
backend/cron_drops.py   the Kiro Crew cron script for scheduled drops
backend/studio/         Petiht client, data folder, account, routing, prices, jobs, gallery, brand kit, telenovela,
                        planner + content + drafts (Content Crew), schedules, archive + share + gateway, room
ui/                     the dashboard page (React + Kiro Crew SDK) -> ui/dist/index.mjs; ui/test: the browser test
tests/                  pytest suite
tools/                  smoke run on Kiro Crew's Python, icon generator
.kiro/                  steering, specs (petiht-studio, content-crew, scheduled-drops, family-archive, writers-room, halloween-theme, registration, petiht-portal), the save hook
docs/                   build journal, screenshots, next-features.md
```

## How it was built

- **Round 1 and 2, with Kiro**: steering files, the `petiht-studio` spec, the save hook, the tasks one by one; then the gallery media fixes after the owner's live test.
- **Outside Kiro, with other AI tools (3 Dec 2026)**: the logo, header, Story video, Telenovela pages, large viewer and gallery redesign; `docs/next-features.md`; and the no-key sign-in: the bridge on petiht.com (`apis/studio`, new files only, its own end-to-end test with 30 checks) and the app's account mode. Each is recorded in the journal as outside Kiro.
- **Round 3, with Kiro**: the four features of `docs/next-features.md`, in order, each spec-first in `.kiro/specs/<name>/` (EARS requirements, design, tasks), the new rules added to the security steering, then task by task with tests, each task ticked only when its tests passed, and a journal entry per step with what failed and what was not verified ([`docs/kiro-journal.md`](docs/kiro-journal.md), steps 13-23). Kiro Crew 0.14.1's installed code and CLI help were read (read-only) to use only its documented interfaces.
- The Kreyòl and French texts were written during this build and need a native speaker's review.

### Kiro at work (real recordings of the Kiro IDE, sped up)

| Steering first: Kiro creates `.kiro/steering` | The spec, then the save hook |
|---|---|
| ![Kiro writes the steering files](docs/img/1-kiro-steering.gif) | ![Kiro writes the spec and creates the backend-tests-on-save hook](docs/img/2-kiro-spec-hook.gif) |
| **Tests run on every save, tasks ticked when they pass** | **Live test in Kiro Crew → Kiro fixes the empty gallery** |
| ![The hook runs the tests](docs/img/3-kiro-tests.gif) | ![Kiro fixes the gallery after the live test](docs/img/4-kiro-gallery-fix.gif) |
