"""Petiht Studio's Kiro Crew cron script (scheduled-drops SD2).

Kiro Crew runs `run(ctx)` every 15 minutes (`app.json` `crons`). The app decides which of
the user's schedules are due: this script only calls the app's own MCP tools and sends
the notes they return as bell notes (Kiro Crew pushes bell notes to the user's phone).

1. `petiht_run_due_schedules` starts every due schedule (fresh Petiht price, within the
   user's caps per run and per week; a run above a cap spends nothing).
2. While runs are still being made, ask again every 20 s with `start: false` (finish only),
   up to 23 minutes; a run that takes longer is finished by the next check.
3. Each note is sent once with `ctx.notify`, then marked with `petiht_schedule_notes_sent`.

The script returns normally when there is nothing to do, so Kiro Crew does not count
quiet checks as failures. It imports nothing from the app.
"""
from __future__ import annotations

import json
import time
from typing import Any, Callable

SERVER = "petiht-studio:petiht-studio"
WAIT_SECONDS = 23 * 60
POLL_SECONDS = 20


def _answer(text: str) -> dict[str, Any]:
    """The tool's JSON. Kiro Crew joins the result's text blocks; ours is one JSON line."""
    for line in reversed((text or "").splitlines()):
        line = line.strip()
        if line.startswith("{"):
            try:
                value = json.loads(line)
            except ValueError:
                continue
            if isinstance(value, dict):
                return value
    return {}


def _send_notes(ctx: Any, answer: dict[str, Any]) -> None:
    sent: list[str] = []
    try:
        for note in answer.get("notes") or []:
            if not isinstance(note, dict) or not note.get("text") or not note.get("run_id"):
                continue
            ctx.notify(str(note["text"]), title=str(note.get("title") or "Petiht Studio"))
            sent.append(str(note["run_id"]))
    finally:
        if sent:  # marked only after Kiro Crew took them (SD2.9)
            ctx.call_tool(SERVER, "petiht_schedule_notes_sent", {"run_ids": sent})


def run(ctx: Any, *, sleep: Callable[[float], None] = time.sleep, clock: Callable[[], float] = time.monotonic,
        wait_seconds: float = WAIT_SECONDS, poll_seconds: float = POLL_SECONDS) -> None:
    end = clock() + wait_seconds
    answer = _answer(ctx.call_tool(SERVER, "petiht_run_due_schedules", {}))
    _send_notes(ctx, answer)
    while answer.get("waiting") and clock() < end:
        sleep(poll_seconds)
        answer = _answer(ctx.call_tool(SERVER, "petiht_run_due_schedules", {"start": False}))
        _send_notes(ctx, answer)
