# Requirements: Content Crew

Source: `docs/next-features.md`, feature 1. Rules: `.kiro/steering/security.md` 9-14. EARS notation.
"Plan" = a list of items to make (tool, prompt, length, shape, captions, day). "Draft" = finished media plus a caption, not yet posted.

## CC1 Planning
- CC1.1 When the user asks for a week of content (in the page or in Kiro Crew chat), the system shall build a plan of items: tool (photo or video), prompt, length and shape, a Kreyòl caption, a caption in the user's language, and a suggested day.
- CC1.2 Where the Brand kit is filled in, the plan's prompts and captions shall use it (name, slogan, colours, style).
- CC1.3 The page shall build a plan without AI from a request such as "3 photos and 2 short videos for Boutik Lakay" (counts, kind, shop name in Kreyòl, French or English). The Kiro Crew agent "Petiht Content Crew" may write the items itself and save them with the MCP tool `petiht_plan_content`.
- CC1.4 Planning shall cost nothing and call no paid Petiht endpoint.
- CC1.5 A plan shall have at most 14 items.

## CC2 Prices and making
- CC2.1 The page shall show each item as an editable card (prompt, captions, day, length, shape; remove) with Petiht's price, and the plan's **total**, labelled as the sum of Petiht's prices.
- CC2.2 Photos shall be made with Petiht's text-to-image (`ai/goat/generate-image`, price from `ai/goat/config` `image_tiers`), videos with Video kreyol (`ai/petiht-pro/generate`, price from `ai/telenovela/config`).
- CC2.3 When the user presses Make all, the page shall ask once: "Spend <total> credits for <n> items?" and start the jobs only after that yes.
- CC2.4 When making starts, the backend shall re-read every item's price; if the sum is not the confirmed total, then it shall refuse with `PRICE_CHANGED` and the new total, and start nothing.
- CC2.5 If there is no `confirm_total`, then the backend shall refuse with `CONFIRM_TOTAL_REQUIRED` and start nothing.
- CC2.6 Each item's job shall still re-check its own price before its paid call (existing job rules), and is never retried by itself.

## CC3 Drafts and posting
- CC3.1 When an item's job is done, the system shall make a post draft: the media and the caption (Kreyòl, then the user's language).
- CC3.2 The page shall list drafts; each opens a preview with the media, the caption (editable) and the privacy ("Public on Petiht", the only setting `ai/post-to-feed` has).
- CC3.3 When the user presses Post in the preview, the backend shall post with `ai/post-to-feed` `{type, url, prompt}` (the fields the Flutter app sends) and keep the post id and link `https://petiht.com/posts/<id>`.
- CC3.4 If a draft was not previewed in the page since its last edit, then posting from the page shall be refused (`NOT_PREVIEWED`).
- CC3.5 If the caption is edited, then the draft shall need a new preview.
- CC3.6 A draft shall be posted at most once; if Petiht's answer is lost, then the draft shall become "check your Petiht profile", never posted again by itself.
- CC3.7 If the media has no Petiht URL (local only), then posting shall be refused (`NOT_POSTABLE`).

## CC4 Agents (MCP)
- CC4.1 `petiht_plan_content` (free): from a request or from items the agent wrote; returns the plan with Petiht's prices and the total.
- CC4.2 `petiht_make_plan`: needs `confirm_total` equal to Petiht's fresh total; otherwise starts nothing and returns the total.
- CC4.3 `petiht_post_draft`: needs `confirm_post: true` and the draft's exact `caption`; without them it returns the preview (file, caption, privacy) and posts nothing. Kiro Crew's per-call tool approval shows the user these arguments (approval in chat). A draft previewed in the page may be posted with `confirm_post: true` alone.
- CC4.4 `petiht_list_drafts` (free).
- CC4.5 The app shall ship a Kiro Crew agent spec "Petiht Content Crew" whose prompt follows rules 9 and 10, using only the app's MCP tools and Kiro Crew memory recall.

## CC5 Tests
- CC5.1 Fake Petiht: `ai/post-to-feed`, `ai/goat/config`, `ai/goat/generate-image`. Tests cover: plan from a request in three languages, brand kit in prompts and captions, prices and total equal the fake's, Make all refused without and with a wrong total, price change between quote and make, drafts made when jobs end, post refused without preview, after an edit, without confirm, twice; post fields equal the Flutter app's; lost answer → check; MCP tools; the agent spec validates.
