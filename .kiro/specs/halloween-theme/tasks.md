# Tasks: Halloween look

Design: `ui/src/halloween.tsx` holds the icon set (24 px line icons, `currentColor`, the same stroke as the rest of the page), the particle layer and the decorations; `theme.ts` holds their CSS (transform and opacity animations only, `container-type: size` so the ghosts rise the full height without layout work, `prefers-reduced-motion` turns them off).

- [x] 1. Icon set, particles, decorations, the switch; wired into the header, command bar and chips _(HW1, HW3, HW4, HW6)_
- [x] 2. Browser checks: particles present, aria-hidden, no pointer events, not shown with reduced motion; every chip has its Halloween icon at 3:1; no purple; contrast; clicks and hover still reach the page _(HW1-HW5, HW7)_
- [x] 3. Rebuild, full test run, screenshots, README and journal
- [x] 4. v2 from the owner's mockup: scene, warm palette, header, command bar, icons, section titles; checks that change on purpose (credits badge, drafts title, icon names, the scene instead of the cobweb, red only in `.ps-make` rules) _(HW8-HW11)_
- [x] 5. v3: Petiht's own look as the default (the `0fbc8dd` palette, header, tagline, plain titles, icons); `theme.ts` gets `setLook()` and a style sheet in two parts (Petiht's own, and the Halloween rules only while the switch is on); `section()` and the page style read the palette at render time _(HW12, HW14)_
- [x] 6. Settings → Appearance → "Halloween look" switch (en, fr, ht), saved in `settings.json` (`halloween`, off unless `true`), in `status()` _(HW13)_
- [x] 7. Tests: the default look in the browser (no Halloween part, word or rule; the palette; contrast), the switch on (the v2 checks, the whole-page audit again), off, and kept after a restart; pytest for the setting and for the source (`HALLOWEEN` gone, Halloween parts only behind the switch) _(HW15, HW16)_
- [x] 8. README screenshots in Petiht's own look, the switch screenshot, Latest work row, journal step 37
