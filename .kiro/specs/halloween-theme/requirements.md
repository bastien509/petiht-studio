# Requirements: Halloween look
Source: the owner's request "update the design a bit, make it look Halloween, ghost particles, Halloween icon style". Rules: `.kiro/steering/product.md` (palette, accessibility) and security rule 8 (no purple). EARS notation.

- HW1 The page shall show slow ghost particles (white ghosts and a few candle-yellow embers drifting up) over the page at low opacity, decorative only: hidden from assistive technology and never catching the mouse.
- HW2 Where the user's system asks for reduced motion, the system shall not show the particles or any other Halloween animation.
- HW3 The tool chips and the command bar shall use one Halloween icon set drawn in the app (not taken from the host's icon library, whose version the app does not control): potion (Restore), ghost (Video), bat (Telenovela), cauldron (Skills), witch hat (Brand kit), jack-o'-lantern (Plan), moon and star (Schedules), memorial candle (Family Archive), spell book (Writers' Room), wand (command bar). Icons keep their colour rules (yellow, dark on the selected yellow chip) and a contrast of at least 3:1.
- HW4 The header and the command bar shall have small decorative touches: a candle glow, two bats, a cobweb corner. They shall not cover controls or change the layout.
- HW5 The palette stays the Haiti palette: no purple, violet or magenta (the usual Halloween colour); Haiti red only for Make; every text keeps 4.5:1.
- HW6 ~~One switch in the code (`HALLOWEEN` in `ui/src/halloween.tsx`) shall turn the whole look off after the season.~~ Replaced by HW12 (4 Dec 2026): the switch is in Settings, and off by default.
- HW7 The browser test shall check HW1-HW5.

## v2: the owner's mockup (4 Dec 2026)
- HW8 The page shall look like the owner's mockup: a haunted night scene behind the content (moon and haunted house behind the header, bats, a bare tree, a cobweb, a bubbling cauldron, a lantern, jack-o'-lanterns, a big ghost, an iron fence, a tombstone "Create beyond the ordinary", fog), all drawn in the app as SVG; the side pieces only when the page is at least 980 px wide, with the content in the middle.
- HW9 Warm near-black panels with ember-orange glowing frames; parchment for the light cards; serif italic section titles; a large serif title with a glow; a witch hat on the logo; the credits badge gold on dark.
- HW10 The mockup's words in en, fr, ht: the tagline "Summon your creativity. Bring your wildest ideas to life.", the command bar "What would you like to summon tonight?", "The Summoning Chamber" (jobs), "Haunted Content Vault" (drafts, with View all past 4).
- HW11 The mockup's icons: potion, camera, bat, spell book, cauldron, crystal ball (gold: no purple), moon, chest, quill; a wand and a blood drip on the red Make button.

## v3: Petiht's own look first, Halloween as an option (owner, 4 Dec 2026)
Why: Petiht Studio is presented as Petiht's real desktop app, for Petiht's 10,000+ users, so they see Petiht's own look first. The Halloween look stays, as an option.
- HW12 The default look shall be Petiht's own look as it was at commit `0fbc8dd` ("B · Gallery with one command bar"): page `#0F1216`, panel `#171B21`, panel2 `#1E232B`, border `#2C333D`, text `#F2F4F7`, muted `#B9C0CA`, yellow `#F5C518`, red `#D21034` (Make and the other main buttons), light `#F4F6FB`, blue `#00209F`, ok `#8FE3A1`; the header with the Petiht logo, the tagline "Turn your wildest ideas into creative magic." (en, fr, ht) and the credit balance; plain section titles in the normal font; the normal icon set. Every feature built since then stays as it is; only the look changes.
- HW13 Settings → Appearance shall have a switch "Halloween look" (en) / "Look Halloween" (fr) / "Stil Halloween" (ht), off by default, saved with the app's other settings (`settings.json` `halloween`), so the choice is the same at the next start.
- HW14 While the switch is on, the page shall show everything from `halloween.tsx` and `haunted.tsx` exactly as in v2 (HW1-HW5, HW8-HW11). While it is off, none of it shall be drawn or put in the page: no particles, no scene, no Halloween icons, no Halloween style rules, and no Halloween words ("Summon your creativity…", "What would you like to summon tonight?", "The Summoning Chamber", "Haunted Content Vault"); the normal titles instead.
- HW15 Reduced motion shall still turn the moving parts off while the switch is on. No purple in either look; every text at least 4.5:1 in both.
- HW16 The browser test shall check both looks: the default (no Halloween element, the palette above, contrast), the switch on (the v2 checks), off again, and off after a restart. The README's top screenshot shows Petiht's own look, with a small screenshot of the switch.
