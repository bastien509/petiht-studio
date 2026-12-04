---
inclusion: always
---
# Product: Petiht Studio

Petiht Studio is a Kiro Crew app that brings Petiht's creative AI tools (petiht.com, a Haitian social and AI-creation platform) into the Kiro Crew dashboard.

## Who it is for
Small creators, shops and families in Haiti and the diaspora who already use the Petiht phone app to restore old family photos, turn a photo into a short video, and make short Kreyòl telenovela episodes. They use their existing Petiht account and credits.

## What it does
- One command bar, "What do you want to make?". Keyword routing in Kreyòl, French and English picks a tool (no AI). The user sees which tool was picked and can change it.
- Tools: Restore (photo restoration), Video (photo + prompt to a short "Video kreyol"), Telenovela (series with a saved cast), Skills (Petiht's saved one-tap recipes), Brand kit (local only).
- Gallery: local copies plus the Petiht gallery, newest first, filters All / Photos / Videos / Episodes.
- Batch restore of a folder of photos: total Petiht price first, one confirmation, keeps going when one photo fails.
- MCP tools so Kiro Crew agents can work with Petiht. Paid tools need `confirm_price` equal to the price Petiht returned.
- Languages: English (default), Kreyòl, French.

## Product rules
- Credits belong to Petiht. Petiht prices and charges every generation. The app shows the price Petiht returned before the user confirms, never computes a price, never retries a paid call by itself.
- Errors are in plain words: not enough credits, signed out, Petiht unreachable, price changed.
- Design "B · Gallery with one command bar" in Kiro Crew's dark dashboard. Haiti red `#D21034` only for the Make button (including its Halloween blood drip), yellow `#F5C518` for icons and chips, Haiti blue `#00209F` for accents on light parts. No purple anywhere.
- Credits badge: yellow with dark text on Petiht's own look; on the Halloween look, gold `#F5C518` text and border on a dark pill (the owner's mockup, 4 Dec 2026).
- **Petiht's own look is the default** (Petiht Studio is Petiht's desktop app; its users see Petiht's look first). The Halloween look is an option, Settings → Appearance → "Halloween look", off by default and saved with the settings (spec `halloween-theme` HW12-HW16). When on: a haunted night scene drawn in the app behind the content, warm near-black panels with ember-orange frames, parchment light cards, serif titles, ghost particles. Decorative parts are hidden from assistive technology, never take a click, and stop with reduced motion.
- Accessible: a label on every control, keyboard usable, visible focus, contrast at least 4.5:1.

## Out of scope
- Changing Petiht itself (its source is read-only reference).
- Taking payment. "Buy AI credits", "Get Pro" and "Add money" open the Petiht portal on petiht.com in the browser, already signed in (spec `petiht-portal`); payment happens there, and what the user buys shows up in the app because it is the same Petiht account.
- Posting to the Petiht feed, Petiht social features.
