# Design: Scheduled drops

## Flow
```
page: POST /api/schedules {…, confirmPrice}   ──►  data/schedules/sc-<id>.json
                                                     ▲
Kiro Crew scheduler (app.json crons, every 900 s)    │ same data folder
  └─ backend/cron_drops.py:run(ctx)                  │
       ctx.call_tool("petiht-studio:petiht-studio", "petiht_run_due_schedules", {})
         MCP server (studio package) ── for each due, unpaused schedule:
            fresh price ─► above a cap? → run "capped" (nothing spent), note
                        └► job (JobManager, confirm_price = fresh price) → run "making"
       every 20 s: petiht_run_due_schedules {start:false}  (sync only) until no run is making or 23 min
         sync: job done → draft (auto-post off) | draft + post via "auto" (auto-post on); failed → "failed"
       for each note: ctx.notify(text, title="Petiht Studio")  (bell note → Web Push to the phone)
       petiht_schedule_notes_sent {run_ids}
```
A run still making after 23 min is finished by the next tick (same MCP owner, polling resumes) or by the backend when the page lists schedules (it takes over a job left for 5 minutes, polling only).

## Kiro Crew interfaces (documented / published, read in 0.14.1)
- `app.json` `crons[]`: `{name, every, script: "backend/cron_drops.py:run", timeout: 1500, timeout_secs: 1560, silent: true, enabled: true, persistent_session: false}`, and `permissions.cron: true`. `timeout_secs` must be at least `timeout + 5` (`cron_service.fields.validate_create_timeouts`).
- `ScriptContext.call_tool(server, tool, args)` starts the app's MCP server for the run; `ScriptContext.notify(text, title=…)` posts to `/api/send-message` (a bell note; Kiro Crew sends bell notes to subscribed phones by Web Push). A script that returns normally is `ok`; an exception counts as a failure (5 in a row pause the cron), so the script returns normally when there is nothing to do or Petiht is not set up.
- Kiro Crew scans a cron script's text for secret names, credential paths and exfiltration URLs (`mcp_cron_vet._vet_script_contents`); `cron_drops.py` only names tools.
- Missing interface: an app cannot register or change a cron at run time with a schedule's own time. Closest supported way: one fixed 15-minute cron in the manifest; the app decides which schedules are due. `kirocrew cron list` shows it.

## Data
`data/schedules/sc-<16 hex>.json`:
```
{id, name, tool: photo|video, prompt, captionHt, caption, useBrandKit, days: [mon..sun], time: "HH:MM", tz,
 duration, resolution, aspect | aspect, tier, capRun, capWeek, autoPost, paused, confirmedPrice,
 createdAt, updatedAt, lastSlot, runs: [{id: rn-…, slot, at, trigger: cron|now, state, price, counted,
 jobId, creationId, draftId, postUrl, error, note: {title, text}, notified}]}   (last 30 runs)
```
`data/schedules/tick.json`: `{at}` of the last cron check.

Run states: `capped`, `missed`, `failed`, `making`, `drafted`, `posted`, `post-failed` (auto-post refused; the draft stays), `unknown` (Petiht may have charged; check the gallery). `counted` = the price counts in this week's spending: true from the start of the job, false again only when the job ended before its paid call.

Week = Monday to Sunday in the schedule's time zone. Spending this week = sum of `price` of the week's counted runs (Petiht's prices, labelled as such; Petiht's own charge is in the job).

## Due slots
`latest_slot(now)` = the most recent `time` on one of `days` at or before `now` (in `tz`; `zoneinfo`, tzdata is bundled with Kiro Crew's Python; an unknown zone falls back to the computer's local time). Due when `latest_slot > lastSlot` and `latest_slot >= createdAt`. Late by more than 3 hours: run `missed`. `lastSlot` is written under the schedule's file lock before the job starts, so a slot runs at most once across the backend and the MCP server.

## Modules
- `studio/schedules.py` `Schedules`: create (validated; fresh price; caps), list (synced, with `nextRun`, `lastRun`, `spentWeek`), update (pause/resume, auto-post, caps, text), delete, run_now(confirm_price), run_due(now, start), sync, notes, notes_sent. Notes text in en/fr/ht by the app language.
- `studio/jobs.py`: `public()` also returns `paidSent`.
- `backend/cron_drops.py`: the cron script (no import of the app; only `ctx`).
- `backend/mcp_server.py`: `petiht_run_due_schedules`, `petiht_schedule_notes_sent`.
- `backend/server.py`: `GET/POST /api/schedules`, `GET /api/schedules/<id>`, `POST /api/schedules/<id>` (update), `/quote`, `/run`, `/delete`.
- Page: `ui/src/schedules.tsx` (form, price confirm, list with Pause, Run now, Delete); Schedules chip.

## Error codes
`CAP_TOO_LOW` (422), `SCHEDULE_LIMIT` (422), `OVER_CAP` (409, Run now above a cap), and the existing `CONFIRM_PRICE_REQUIRED`, `PRICE_CHANGED`.
