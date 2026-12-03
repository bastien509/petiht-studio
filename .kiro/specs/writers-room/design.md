# Design: Telenovela Writers' Room

## Flow
```
page: choose a Petiht series → POST /api/rooms {seriesId}        agent: petiht_room_save_bible / _outlines
   room (data/rooms/rm-<id>.json): bible from series-get + 10 outlines (no AI)
   edit outlines (page or agents) → continuity check (no AI, both)
   Write: job tn_write on the series' open episode (episode-new reuses it) → copy {title, scene, lines} into the outline
   Make the season: total = n written × Petiht's price (ai/telenovela/config, duration, resolution), one yes
      driver, one episode at a time: episode-new → episode-save {title, idea} → job "telenovela" {episodeId, scene, lines}
      wait until the paid call is answered (Petiht marks the episode generating, so the next episode-new makes a new one)
   season page: share.build_season(...) → data/exports/<room>.html + Kiro Crew Artifact (gateway.py)
```

## Petiht calls (read in `apis/php/modules/ai/telenovela.php`)
- `episode-new {series_id}`: returns the series' newest episode in `draft|written|failed`, else a new one (`TN_MAX_EPISODES` 200).
- `episode-save {id, idea, title, scene, lines}`; `episode-write {id, idea, duration}` (free; idea ≤ 600 chars; every @Tag must be in the cast; 1-4 tagged characters, `TN_MAX_CAST_PER_EPISODE`); `episode-generate {id, scene, lines, duration, aspect_ratio, resolution}` (paid; scene and lines from the body override the saved ones); `episode-status {id}`.
- `config`: `max_speech_words_by_duration`, `costs_by_duration`.

## Data
`data/rooms/rm-<16 hex>.json`:
```
{id, seriesId, title, createdAt, duration, resolution, aspect,
 bible: {logline, setting, rules: [str], characters: [{name, tag, description, voice, personality, leavesAfter}]},
 outlines: [{n (1-10), title, arc, idea, duration, status: outline|writing|written|queued|making|done|failed|unknown,
             scene, lines: [{tag, line}], jobId, episodeId, creationId, error}],
 season: {status: idle|running|stopped|price-changed|done|partly-done, unit, confirmedTotal, reason} }
```

## Modules
- `studio/room.py` `Rooms`: create(seriesId) (series-get → bible; `draft_outlines`), get, save_bible, save_outlines, update_outline, check (continuity), write(n | all) (sequential tn_write jobs in a thread), quote_season, make_season(confirm_total), stop, resume_all, season_page(parts).
- Season arc for `draft_outlines` (10 beats): 1 the world and the people, 2 the trouble arrives, 3 first choices, 4 a secret, 5 the turn (midpoint), 6 consequences, 7 alliances change, 8 the crisis, 9 the big choice, 10 the ending. Each idea tags 1-3 characters, rotating through the cast so every character appears.
- `studio/share.py` `build_season(title, sections)`: text-only, escaped, inline CSS.
- `backend/mcp_server.py`: `petiht_room_list`, `petiht_room_get`, `petiht_room_save_bible`, `petiht_room_save_outlines`, `petiht_room_check`, `petiht_room_write` (free).
- `agents/petiht-writer.json`, `agents/petiht-director.json`, `agents/petiht-kreyol-coach.json`: tools `@petiht-studio:petiht-studio`, `@kirocrew-core/memory_recall`.

## Kiro Crew memory
Missing interface: an app cannot add records to Kiro Crew's memory (the dashboard's `/api/memory/*` routes are owner routes that replace whole documents, not an app interface). Closest supported way: the room is kept in the app's data and read by the agents through MCP; the page opens the writer's chat with the room (`openChat`), and Kiro Crew forms memories from that conversation as it does for any chat; the agents use `memory_recall`.

## Routes
`GET/POST /api/rooms`, `GET /api/rooms/<id>`, `POST …/bible`, `…/outlines`, `…/outlines/<n>`, `…/check`, `…/write`, `…/season/quote`, `…/season/make`, `…/season/stop`, `…/page`, `GET …/page/file`, `…/delete`.
