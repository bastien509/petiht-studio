# Requirements: Halloween look
Source: the owner's request "update the design a bit, make it look Halloween, ghost particles, Halloween icon style". Rules: `.kiro/steering/product.md` (palette, accessibility) and security rule 8 (no purple). EARS notation.

- HW1 The page shall show slow ghost particles (white ghosts and a few candle-yellow embers drifting up) over the page at low opacity, decorative only: hidden from assistive technology and never catching the mouse.
- HW2 Where the user's system asks for reduced motion, the system shall not show the particles or any other Halloween animation.
- HW3 The tool chips and the command bar shall use one Halloween icon set drawn in the app (not taken from the host's icon library, whose version the app does not control): potion (Restore), ghost (Video), bat (Telenovela), cauldron (Skills), witch hat (Brand kit), jack-o'-lantern (Plan), moon and star (Schedules), memorial candle (Family Archive), spell book (Writers' Room), wand (command bar). Icons keep their colour rules (yellow, dark on the selected yellow chip) and a contrast of at least 3:1.
- HW4 The header and the command bar shall have small decorative touches: a candle glow, two bats, a cobweb corner. They shall not cover controls or change the layout.
- HW5 The palette stays the Haiti palette: no purple, violet or magenta (the usual Halloween colour); Haiti red only for Make; every text keeps 4.5:1.
- HW6 One switch in the code (`HALLOWEEN` in `ui/src/halloween.tsx`) shall turn the whole look off after the season.
- HW7 The browser test shall check HW1-HW5.
