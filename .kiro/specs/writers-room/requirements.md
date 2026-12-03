# Requirements: Telenovela Writers' Room
Source: `docs/next-features.md`, feature 4. Rules: `.kiro/steering/security.md` 9, 12, 13, 14. EARS notation.
"Room" = one season being written for one Petiht telenovela series. "Bible" = the series' fixed facts (logline, setting, rules, characters with @Tags, voices, personalities). "Outline" = one episode's plan (title, arc, what happens with @Tags, length).

## WR1 Agents
- WR1.1 The app shall ship three Kiro Crew agents: a writer (the season plan: bible and 10 outlines with arcs), a director (each episode's scene, shots and length) and a Kreyòl coach (natural Haitian Creole dialogue inside the word budget Petiht's `ai/telenovela/config` gives for the length).
- WR1.2 The agents shall work through the app's MCP tools only (read the room, save the bible, save outlines, run the continuity check, write an episode with the free `episode-write`) and recall earlier work with Kiro Crew's `memory_recall`. They shall never start a paid video; making the season stays in the page with one confirmed total.
- WR1.3 The page shall open a chat with the writer for the room (Kiro Crew's `openChat`), so the bible and outlines are discussed in Kiro Crew, where Kiro Crew's memory keeps them.

## WR2 Bible and outlines
- WR2.1 The user shall start a room from a Petiht series; the bible starts from the series (title, setting) and its cast (names, @Tags, descriptions, voices, personalities).
- WR2.2 The page shall make 10 outlines without AI from the bible (a season arc: setup, trouble, choices, turn, crisis, ending), each with a title, an arc line, an idea with @Tags (at most 4 characters, Petiht's limit) and a length; the user and the agents may edit every field.
- WR2.3 The bible may give a character a last episode (`leavesAfter`), and rules in plain words.

## WR3 Writing and continuity
- WR3.1 When the user presses Write (one outline or all), the system shall write each episode with Petiht's free `episode-write` (scene and dialogue lines in the idea's language) and keep the result in the room; nothing is charged.
- WR3.2 Because Petiht keeps one open episode per series, writing shall use that open episode as a draft and copy each result into the room.
- WR3.3 The continuity check shall flag: a @Tag not in the bible; a bible character missing from Petiht's cast; more than 4 characters in one episode; a line spoken by a character not in that episode; spoken words over the budget for the length; a character who appears after their last episode; a bible character who never appears; two episodes with the same title.

## WR4 Making the season
- WR4.1 When the user presses Make the season, the page shall show one total (the number of written episodes times Petiht's price for one episode of that length and resolution, labelled as such) and ask once; the backend shall re-read the price and start nothing if the total moved (`CONFIRM_TOTAL_REQUIRED` / `PRICE_CHANGED`).
- WR4.2 The episodes shall be made one after the other as normal telenovela jobs (own price check, never retried by itself); a failure does not stop the others; a price change, sign-out or missing credits stop it before the next episode; a restart goes on without a second paid call.

## WR5 Season page
- WR5.1 The user may save a season page as a Kiro Crew Artifact (and as a file) with only the parts they pick: the bible, the outlines, the written scripts. It holds no Petiht link, no photo URL, no account data.

## WR6 Tests
- WR6.1 Tests (fake Petiht, fake gateway) shall cover: the bible from a series, 10 outlines, edits, every continuity flag, writing through the one open episode, the season total and refusals, sequential making with one failure, a price change, a restart without a second charge, the season page's contents, the MCP tools, and Kiro Crew's validator for the three agents.
