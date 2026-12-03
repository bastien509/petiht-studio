# Design: Content Crew

## Flow
```
request ("3 photos and 2 short videos for Boutik Lakay")
   │  page: POST /api/plans {request}          agent: petiht_plan_content {request | items}
   ▼
plan (data/plans/<id>.json) ── quote each item (Petiht config endpoints) ── total = Σ prices
   │  Make all: POST /api/plans/<id>/make {confirmTotal}   agent: petiht_make_plan {plan_id, confirm_total}
   ▼  backend re-quotes; Σ == confirmTotal? → one job per item (existing JobManager, confirm_price = item price)
jobs → creations ── sync: item job done → draft (data/drafts/<id>.json)
   │  page: preview → POST /api/drafts/<id>/preview → Post → POST /api/drafts/<id>/post {confirm:true}
   ▼  agent: petiht_post_draft {draft_id, confirm_post:true, caption}
ai/post-to-feed {type, url, prompt} → post_id → https://petiht.com/posts/<id>
```

## Petiht calls (read in the Petiht source)
| Purpose | Endpoint | Fields |
|---|---|---|
| Photo price | `GET ai/goat/config` | `data.image_tiers[]` `{id, cost, cost_agc}`; tier `standard` |
| Photo | `POST ai/goat/generate-image` | `{prompt, tier, aspect_ratio, resolution: "2k"}` (Flutter `luxury_images_screen.dart`) → `data.generation_id`; poll `ai/goat/status` |
| Video price / video | as Video kreyol | `ai/telenovela/config`, `ai/petiht-pro/generate` |
| Post | `POST ai/post-to-feed` | `{type: "image"\|"video", url, prompt}` (every Flutter caller) → `data.post_id`; always public; no charge |

`ai/goat/generate-image` checks no `price_seen` for this tier, so the job re-reads the price right before the call (as for videos).

## Modules
- `studio/planner.py`: deterministic planner. Parses counts ("3 photos", "2 videyo", "deux vidéos", digits and number words in en/fr/ht), "short" (8 s) or a length hint, a shop name after "for/pou/pour", falls back to the Brand kit name. Themes rotate (shop front, product close-up, happy customer, today's offer, behind the scenes; a walk through the shop, the owner greets customers, today's special). Captions from Kreyòl templates plus en/fr templates; Brand kit slogan added. Days spread Monday→Sunday.
- `studio/content.py` `Plans`: create (from request or agent items, validated), update item, remove item, quote (per item + total), make (confirm_total → jobs), sync (job done → draft; failed → item failed). Cross-process file lock per plan (`data/plans/<id>.lock`, O_EXCL, stale after 120 s) because the backend and the MCP server both sync.
- `studio/drafts.py` `Drafts`: create, list, get, edit caption (clears `previewedAt`), preview (sets `previewedAt`), post (`via` page | mcp | auto). States: `draft` → `posting` (saved before the call) → `posted` | `failed` (Petiht refused, safe to try again) | `check` (answer lost). Lock per draft.
- `studio/jobs.py`: new tool `image` (goat text-to-image); pricing tool `image`.
- Captions: `caption` = Kreyòl caption, then a blank line and the caption in the user's language when it is not Kreyòl.

## Routes
`POST /api/plans`, `GET /api/plans`, `GET /api/plans/<id>`, `POST /api/plans/<id>/items/<n>` (edit), `POST /api/plans/<id>/items/<n>/remove`, `POST /api/plans/<id>/quote`, `POST /api/plans/<id>/make`, `GET /api/drafts`, `POST /api/drafts/<id>` (edit caption), `POST /api/drafts/<id>/preview`, `POST /api/drafts/<id>/post`, `POST /api/drafts/<id>/delete`.

## MCP
`petiht_plan_content`, `petiht_make_plan`, `petiht_post_draft`, `petiht_list_drafts` (rules in requirements CC4).

## Agent
`agents/petiht-content-crew.json` (Kiro agent JSON): `name`, `description`, `prompt` (plan with `petiht_plan_content`, show items and the total, ask one yes for the exact total, `petiht_make_plan`, show drafts, never post without the user's yes on the caption), `tools: ["@petiht-studio:petiht-studio", "@kirocrew-core/memory_recall"]`, `includeMcpJson: false`. Listed in `app.json` `agents`. Validated with `python -m kiro_crew agent validate`. A Bot cannot be created by the app in Kiro Crew 0.14.1 (crewmate proposals are off); the README says how the owner makes one from this agent.

## Page
Chip **Plan**: request box, "Plan it" (no AI, free), "Plan with the Content Crew agent" (`useChatLauncher().openChat({agent: 'petiht-content-crew', message})`), plan cards with price, total card ("Total: N credits · sum of Petiht's prices for M items"), Make all → one confirm. Section **Drafts** (above the gallery): media, caption, "Preview and post" → dialog (media, editable caption, privacy "Public on Petiht", Post); posted drafts show "Posted · Open on Petiht" (a plain link the user clicks; the page does not load Petiht content).
