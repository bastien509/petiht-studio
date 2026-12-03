"""Scheduled drops (scheduled-drops SD1-SD3; rules 9, 10, 11).

A schedule repeats one photo or video on some weekdays at a time of day, in the user's
time zone. Kiro Crew's scheduler fires the app's cron every 15 minutes
(`backend/cron_drops.py`), which calls the MCP tool `petiht_run_due_schedules`; that runs
`run_due()` here. Each run reads Petiht's fresh price, stops (spending nothing) if the
price is above the cap per run or would take this week's spending above the cap per week,
and otherwise starts a normal job with that price. A finished run becomes a draft, or is
posted when the user turned auto-post on for that schedule. Every finished run leaves a
note that the cron script sends as a bell note (Kiro Crew pushes it to the phone).

A slot runs at most once: `lastSlot` is saved under the schedule's file lock before the
job starts. The backend and the cron's MCP server share the data folder.
"""
from __future__ import annotations

import re
from datetime import date, datetime, timedelta, timezone, tzinfo
from typing import Any
from zoneinfo import ZoneInfo

from . import pricing
from .brandkit import BrandKit
from .creations import now_iso
from .drafts import Drafts, join_captions
from .jobs import JobManager
from .petiht import PetihtError
from .planner import DAYS
from .store import ID_RE, DataStore, new_id

TOOLS = {"photo": "image", "video": "video"}
MAX_SCHEDULES = 20
MAX_RUNS = 30
GRACE = timedelta(hours=3)
CAP_MAX = 100000.0
TITLE = "Petiht Studio"
SPENT_LABEL = "Sum of Petiht's prices of this week's runs"
TZ_RE = re.compile(r"^(UTC|[A-Za-z]+(?:/[A-Za-z0-9_+\-]+){1,2})$")
TIME_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")

NOTES = {
    "en": {
        "drafted": "{name}: your {kind} is ready. Open Petiht Studio to preview it and post it.",
        "posted": "{name}: posted on Petiht ({price} credits, Petiht's price). {url}",
        "capRun": "{name}: not made. Petiht's price is {price} credits, above your cap of {cap} per run. Nothing was spent.",
        "capWeek": "{name}: not made. This week's runs already used {spent} of your {cap} credits a week, and this one costs {price}. Nothing was spent.",
        "missed": "{name}: the {time} run was missed (the computer or Kiro Crew was off). Nothing was spent.",
        "failed": "{name}: not made. {reason}",
        "unknown": "{name}: Petiht did not answer after the request was sent, so it may have charged. Check your Petiht gallery before running it again.",
        "postFailed": "{name}: made, but Petiht did not post it: {reason} The draft is in Petiht Studio.",
        "photo": "photo", "video": "video",
    },
    "fr": {
        "drafted": "{name} : votre {kind} est prête. Ouvrez Petiht Studio pour la voir et la publier.",
        "posted": "{name} : publié sur Petiht ({price} crédits, prix de Petiht). {url}",
        "capRun": "{name} : pas fait. Le prix de Petiht est de {price} crédits, au-dessus de votre plafond de {cap} par passage. Rien n'a été dépensé.",
        "capWeek": "{name} : pas fait. Cette semaine, les passages ont déjà utilisé {spent} de vos {cap} crédits par semaine, et celui-ci coûte {price}. Rien n'a été dépensé.",
        "missed": "{name} : le passage de {time} a été manqué (l'ordinateur ou Kiro Crew était éteint). Rien n'a été dépensé.",
        "failed": "{name} : pas fait. {reason}",
        "unknown": "{name} : Petiht n'a pas répondu après l'envoi de la demande ; il a peut-être facturé. Vérifiez votre galerie Petiht avant de relancer.",
        "postFailed": "{name} : fait, mais Petiht ne l'a pas publié : {reason} Le brouillon est dans Petiht Studio.",
        "photo": "photo", "video": "vidéo",
    },
    "ht": {
        "drafted": "{name}: {kind} ou a pare. Louvri Petiht Studio pou w gade l epi poste l.",
        "posted": "{name}: li poste sou Petiht ({price} kredi, pri Petiht). {url}",
        "capRun": "{name}: li pa fèt. Pri Petiht la se {price} kredi, li depase limit ou a ki se {cap} pa fwa. Ou pa depanse anyen.",
        "capWeek": "{name}: li pa fèt. Semèn sa a, ou deja itilize {spent} sou {cap} kredi pa semèn ou yo, epi sa a koute {price}. Ou pa depanse anyen.",
        "missed": "{name}: sa ki te pou fèt a {time} la pa t fèt (òdinatè a oswa Kiro Crew te fèmen). Ou pa depanse anyen.",
        "failed": "{name}: li pa fèt. {reason}",
        "unknown": "{name}: Petiht pa t reponn apre demann lan te pati, kidonk li ka te koute kredi. Gade galri Petiht ou anvan ou relanse l.",
        "postFailed": "{name}: li fèt, men Petiht pa t poste l: {reason} Bouyon an nan Petiht Studio.",
        "photo": "foto", "video": "videyo",
    },
}


def _text(v: Any, n: int) -> str:
    return re.sub(r"\s+", " ", v if isinstance(v, str) else "").strip()[:n]


def _num(v: Any) -> float | None:
    if isinstance(v, bool):
        return None
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return f if f == f else None


def _fmt(n: Any) -> str:
    return f"{float(n):g}" if _num(n) is not None else "?"


def _iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _parse(iso: Any) -> datetime | None:
    if not isinstance(iso, str):
        return None
    try:
        return datetime.strptime(iso, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def zone(tz: str) -> tzinfo:
    """The schedule's time zone; the computer's own zone when Python does not know it."""
    try:
        return ZoneInfo(tz)
    except Exception:  # noqa: BLE001 - unknown key or no tz database
        return datetime.now().astimezone().tzinfo or timezone.utc


def _slot_on(day: date, hhmm: str, z: tzinfo) -> datetime:
    h, m = (int(x) for x in hhmm.split(":"))
    return datetime(day.year, day.month, day.day, h, m, tzinfo=z)


def latest_slot(s: dict[str, Any], now: datetime) -> datetime | None:
    z = zone(s["tz"])
    local = now.astimezone(z)
    for back in range(8):
        d = (local - timedelta(days=back)).date()
        if DAYS[d.weekday()] in s["days"]:
            slot = _slot_on(d, s["time"], z)
            if slot <= local:
                return slot
    return None


def next_slot(s: dict[str, Any], now: datetime) -> datetime | None:
    z = zone(s["tz"])
    local = now.astimezone(z)
    for ahead in range(8):
        d = (local + timedelta(days=ahead)).date()
        if DAYS[d.weekday()] in s["days"]:
            slot = _slot_on(d, s["time"], z)
            if slot > local:
                return slot
    return None


def week_of(dt: datetime, tz: str) -> str:
    y, w, _ = dt.astimezone(zone(tz)).isocalendar()
    return f"{y}-W{w:02d}"


class Schedules:
    def __init__(self, store: DataStore, client, jobs: JobManager, drafts: Drafts, brandkit: BrandKit) -> None:
        self.store = store
        self._client = client
        self.jobs = jobs
        self.drafts = drafts
        self.brandkit = brandkit
        self.dir = store.root / "schedules"
        self.dir.mkdir(parents=True, exist_ok=True)
        self.tick_path = self.dir / "tick.json"

    # -- storage ----------------------------------------------------------------
    def _path(self, sid: Any):
        if not isinstance(sid, str) or not ID_RE.match(sid) or not sid.startswith("sc-"):
            raise PetihtError("NOT_FOUND", "That schedule is not here.")
        return self.dir / f"{sid}.json"

    def _read(self, sid: str) -> dict[str, Any]:
        s = self.store.read_json(self._path(sid), None)
        if not isinstance(s, dict):
            raise PetihtError("NOT_FOUND", "That schedule is not here.")
        return s

    def _write(self, s: dict[str, Any]) -> None:
        s["updatedAt"] = now_iso()
        s["runs"] = s["runs"][-MAX_RUNS:]
        self.store.write_json(self._path(s["id"]), s)

    def _ids(self) -> list[str]:
        return sorted(p.stem for p in self.dir.glob("sc-*.json") if ID_RE.match(p.stem))

    # -- validation ---------------------------------------------------------------
    @staticmethod
    def _options(raw: dict[str, Any], tool: str) -> dict[str, Any]:
        if tool == "video":
            d, r = pricing.video_options({"duration": raw.get("duration", 10), "resolution": raw.get("resolution", "360p")})
            a = raw.get("aspect", "9:16")
            if a not in pricing.ASPECTS_VIDEO:
                raise PetihtError("BAD_REQUEST", "A video is 9:16, 16:9 or 1:1.")
            return {"duration": d, "resolution": r, "aspect": a}
        a = raw.get("aspect", "1:1")
        tier = raw.get("tier", "standard")
        if a not in pricing.ASPECTS_IMAGE or tier not in pricing.IMAGE_TIERS:
            raise PetihtError("BAD_REQUEST", "A photo is 1:1, 3:4, 4:3, 9:16 or 16:9, standard or high quality.")
        return {"aspect": a, "tier": tier}

    @staticmethod
    def _price_args(s: dict[str, Any]) -> tuple[str, dict[str, Any]]:
        if s["tool"] == "video":
            return "video", {"duration": s["duration"], "resolution": s["resolution"]}
        return "image", {"tier": s["tier"]}

    def _clean(self, raw: Any) -> dict[str, Any]:
        if not isinstance(raw, dict):
            raise PetihtError("BAD_REQUEST", "Send the schedule as an object.")
        tool = raw.get("tool")
        if tool not in TOOLS:
            raise PetihtError("BAD_REQUEST", "A schedule makes a photo or a video.")
        name = _text(raw.get("name"), 80)
        prompt = _text(raw.get("prompt"), 1500)
        if not name or not prompt:
            raise PetihtError("BAD_REQUEST", "Give the schedule a name and say what Petiht should make.")
        days = raw.get("days")
        if not isinstance(days, list) or not days or any(d not in DAYS for d in days):
            raise PetihtError("BAD_REQUEST", "Choose one or more days.")
        tm = raw.get("time")
        if not isinstance(tm, str) or not TIME_RE.match(tm):
            raise PetihtError("BAD_REQUEST", "Choose a time like 08:00.")
        tz = raw.get("tz") or "UTC"
        if not isinstance(tz, str) or len(tz) > 64 or not TZ_RE.match(tz):
            raise PetihtError("BAD_REQUEST", "Unknown time zone.")
        return {"name": name, "tool": tool, "prompt": prompt, "captionHt": _text(raw.get("captionHt"), 400),
                "caption": _text(raw.get("caption"), 400), "useBrandKit": raw.get("useBrandKit") is True,
                "days": [d for d in DAYS if d in days], "time": tm, "tz": tz, **self._options(raw, tool),
                "autoPost": raw.get("autoPost") is True}

    @staticmethod
    def _caps(raw: dict[str, Any], price: float) -> tuple[float, float]:
        run, week = _num(raw.get("capRun")), _num(raw.get("capWeek"))
        if run is None or week is None or not 0 < run <= CAP_MAX or not 0 < week <= CAP_MAX:
            raise PetihtError("BAD_REQUEST", "Set a price cap per run and per week, in credits.")
        if run + pricing.TOLERANCE < price:
            raise PetihtError("CAP_TOO_LOW", f"Petiht's price is {price:g} credits a run, so a cap of {run:g} per run would stop every run.",
                              extra={"which": "run", "price": price})
        if week + pricing.TOLERANCE < run:
            raise PetihtError("CAP_TOO_LOW", f"The cap per week ({week:g}) is below the cap per run ({run:g}).",
                              extra={"which": "week", "price": price})
        return run, week

    # -- create / change ------------------------------------------------------------
    def quote(self, raw: Any) -> dict[str, Any]:
        """Petiht's price for one run of a schedule (saved, or being made in the page)."""
        s = self._read(raw) if isinstance(raw, str) else self._clean({**(raw or {}), "name": (raw or {}).get("name") or "x",
                                                                       "prompt": (raw or {}).get("prompt") or "x"})
        tool, opts = self._price_args(s)
        q = pricing.quote(self._client(), tool, opts)
        return {"credits": q["credits"], "usd": q.get("usd"), "source": q["source"]}

    def create(self, raw: Any, confirm_price: Any) -> dict[str, Any]:
        s = self._clean(raw)
        if len(self._ids()) >= MAX_SCHEDULES:
            raise PetihtError("SCHEDULE_LIMIT", f"Petiht Studio keeps up to {MAX_SCHEDULES} schedules. Delete one first.")
        tool, opts = self._price_args(s)
        q = pricing.confirm(self._client(), tool, opts, confirm_price)  # the user saw this price
        cap_run, cap_week = self._caps(raw, q["credits"])
        s.update(id=new_id("sc"), capRun=cap_run, capWeek=cap_week, paused=False, confirmedPrice=q["credits"],
                 createdAt=now_iso(), lastSlot=None, runs=[])
        self._write(s)
        return self.public(s)

    def update(self, sid: str, fields: Any, confirm_price: Any = None) -> dict[str, Any]:
        if not isinstance(fields, dict):
            raise PetihtError("BAD_REQUEST", "Send the changes as an object.")
        with self.store.lock(self._path(sid)):
            s = self._read(sid)
            if "paused" in fields:
                s["paused"] = fields["paused"] is True
            if "autoPost" in fields:
                s["autoPost"] = fields["autoPost"] is True
            if "capRun" in fields or "capWeek" in fields:
                tool, opts = self._price_args(s)
                q = pricing.confirm(self._client(), tool, opts, confirm_price)
                s["capRun"], s["capWeek"] = self._caps({"capRun": fields.get("capRun", s["capRun"]),
                                                        "capWeek": fields.get("capWeek", s["capWeek"])}, q["credits"])
                s["confirmedPrice"] = q["credits"]
            self._write(s)
            return self.public(s)

    def delete(self, sid: str) -> dict[str, Any]:
        with self.store.lock(self._path(sid)):
            self._read(sid)
            self._path(sid).unlink(missing_ok=True)
        return {"id": sid, "deleted": True}

    # -- reading --------------------------------------------------------------------
    def spent_week(self, s: dict[str, Any], now: datetime | None = None) -> float:
        wk = week_of(now or datetime.now(timezone.utc), s["tz"])
        return round(sum(float(r.get("price") or 0) for r in s["runs"]
                         if r.get("counted") and week_of(_parse(r["at"]) or datetime.now(timezone.utc), s["tz"]) == wk), 2)

    def public(self, s: dict[str, Any], now: datetime | None = None) -> dict[str, Any]:
        now = now or datetime.now(timezone.utc)
        nxt = next_slot(s, now)
        out = {k: v for k, v in s.items() if k != "runs"}
        out["nextRun"] = nxt.isoformat() if nxt and not s["paused"] else None
        out["spentWeek"] = self.spent_week(s, now)
        out["spentLabel"] = SPENT_LABEL
        out["runs"] = [self._run_public(r) for r in reversed(s["runs"][-10:])]
        out["lastRun"] = out["runs"][0] if out["runs"] else None
        return out

    @staticmethod
    def _run_public(r: dict[str, Any]) -> dict[str, Any]:
        return {k: r.get(k) for k in ("id", "slot", "at", "trigger", "state", "price", "counted", "jobId",
                                      "creationId", "draftId", "postUrl", "error", "note", "notified")}

    def list(self) -> dict[str, Any]:
        out = []
        for sid in self._ids():
            try:
                self.sync(sid)
                out.append(self.public(self._read(sid)))
            except PetihtError:
                continue
        out.sort(key=lambda s: s.get("createdAt", ""))
        tick = self.store.read_json(self.tick_path, {})
        return {"schedules": out, "lastCheck": tick.get("at") if isinstance(tick, dict) else None,
                "spentLabel": SPENT_LABEL}

    def get(self, sid: str) -> dict[str, Any]:
        self.sync(sid)
        return self.public(self._read(sid))

    # -- notes ------------------------------------------------------------------------
    def _note(self, s: dict[str, Any], run: dict[str, Any], key: str, **kw: Any) -> None:
        lang = self.store.settings().get("language", "en")
        t = NOTES.get(lang, NOTES["en"])
        text = t[key].format(name=s["name"], kind=t[s["tool"]], time=s["time"], **{k: v for k, v in kw.items()})
        run["note"] = {"title": TITLE, "text": re.sub(r"\s+", " ", text).strip()}
        run["notified"] = False

    def notes(self) -> list[dict[str, Any]]:
        out = []
        for sid in self._ids():
            try:
                s = self._read(sid)
            except PetihtError:
                continue
            for r in s["runs"]:
                if r.get("note") and not r.get("notified"):
                    out.append({"runId": r["id"], "scheduleId": sid, **r["note"]})
        return out

    def notes_sent(self, run_ids: Any) -> dict[str, Any]:
        ids = {i for i in run_ids if isinstance(i, str)} if isinstance(run_ids, list) else set()
        marked = 0
        for sid in self._ids():
            with self.store.lock(self._path(sid)):
                try:
                    s = self._read(sid)
                except PetihtError:
                    continue
                hit = [r for r in s["runs"] if r["id"] in ids and not r.get("notified")]
                for r in hit:
                    r["notified"] = True
                if hit:
                    marked += len(hit)
                    self._write(s)
        return {"marked": marked}

    # -- runs -------------------------------------------------------------------------
    def _new_run(self, trigger: str, slot: str | None) -> dict[str, Any]:
        return {"id": new_id("rn"), "slot": slot, "at": now_iso(), "trigger": trigger, "state": "starting", "price": None,
                "counted": False, "jobId": None, "creationId": None, "draftId": None, "postUrl": None, "error": None,
                "note": None, "notified": True}

    def _fill(self, s: dict[str, Any], text: str, day: date) -> str:
        brand = self.brandkit.get().get("name") or ""
        return text.replace("{brand}", brand).replace("{date}", day.isoformat()).strip()

    def _launch(self, s: dict[str, Any], run: dict[str, Any], price: float, day: date) -> None:
        spec: dict[str, Any] = {"prompt": self._fill(s, s["prompt"], day), "useBrandKit": s["useBrandKit"],
                                "title": f"{s['name']} · {day.isoformat()}", "scheduleId": s["id"], "runId": run["id"]}
        if s["tool"] == "video":
            spec.update(duration=s["duration"], resolution=s["resolution"], aspect=s["aspect"])
        else:
            spec.update(aspect=s["aspect"], tier=s["tier"])
        try:
            job = self.jobs.start(TOOLS[s["tool"]], spec, price)
        except PetihtError as e:
            run.update(state="failed", error=e.to_dict())
            self._note(s, run, "failed", reason=e.message)
            return
        run.update(state="making", jobId=job["id"], price=price, counted=True)

    def _cap_stop(self, s: dict[str, Any], run: dict[str, Any], price: float, now: datetime) -> bool:
        spent = self.spent_week(s, now)
        if price > s["capRun"] + pricing.TOLERANCE:
            run.update(state="capped", price=price, error={"code": "OVER_CAP", "message": "Above the cap per run."})
            self._note(s, run, "capRun", price=_fmt(price), cap=_fmt(s["capRun"]))
            return True
        if spent + price > s["capWeek"] + pricing.TOLERANCE:
            run.update(state="capped", price=price, error={"code": "OVER_CAP", "message": "Above the cap per week."})
            self._note(s, run, "capWeek", price=_fmt(price), cap=_fmt(s["capWeek"]), spent=_fmt(spent))
            return True
        return False

    def _due(self, sid: str, now: datetime) -> dict[str, Any] | None:
        with self.store.lock(self._path(sid)):
            s = self._read(sid)
            if s["paused"]:
                return None  # SD2.3: no price read, nothing recorded
            slot = latest_slot(s, now)
            created = _parse(s["createdAt"])
            last = _parse(s.get("lastSlot"))
            if slot is None or (created and slot < created) or (last and slot <= last):
                return None
            s["lastSlot"] = _iso(slot)  # saved before anything else: this slot runs at most once
            run = self._new_run("cron", _iso(slot))
            if now - slot > GRACE:
                run["state"] = "missed"
                self._note(s, run, "missed")
                s["runs"].append(run)
                self._write(s)
                return run
            self._write(s)
            try:
                price = pricing.quote(self._client(), *self._price_args(s))["credits"]
            except PetihtError as e:
                run.update(state="failed", error=e.to_dict())
                self._note(s, run, "failed", reason=e.message)
            else:
                if not self._cap_stop(s, run, price, now):
                    self._launch(s, run, price, slot.date())
            s["runs"].append(run)
            self._write(s)
            return run

    def run_due(self, now: datetime | None = None, *, start: bool = True, tick: bool = False) -> dict[str, Any]:
        """The cron's work: finish what is being made, start what is due, return notes to send."""
        now = now or datetime.now(timezone.utc)
        if tick:
            self.store.write_json(self.tick_path, {"at": now_iso()})
        started = []
        for sid in self._ids():
            try:
                self.sync(sid)
                if start:
                    run = self._due(sid, now)
                    if run:
                        started.append({"scheduleId": sid, "runId": run["id"], "state": run["state"]})
            except PetihtError as e:  # BUSY: the other process has it; next tick
                started.append({"scheduleId": sid, "state": "skipped", "error": e.code})
        waiting = 0
        for sid in self._ids():
            try:
                waiting += sum(1 for r in self._read(sid)["runs"] if r["state"] in ("making", "posting"))
            except PetihtError:
                continue
        return {"started": started, "waiting": waiting, "notes": self.notes()}

    def run_now(self, sid: str, confirm_price: Any) -> dict[str, Any]:
        """The user's Run now: their yes for Petiht's fresh price; the caps still apply (SD3.2)."""
        client = self._client()
        now = datetime.now(timezone.utc)
        with self.store.lock(self._path(sid)):
            s = self._read(sid)
            tool, opts = self._price_args(s)
            q = pricing.confirm(client, tool, opts, confirm_price)
            price = q["credits"]
            spent = self.spent_week(s, now)
            if price > s["capRun"] + pricing.TOLERANCE or spent + price > s["capWeek"] + pricing.TOLERANCE:
                which = "run" if price > s["capRun"] + pricing.TOLERANCE else "week"
                raise PetihtError("OVER_CAP", f"Petiht's price ({price:g} credits) is above this schedule's cap per {which}. Raise the cap to run it.",
                                  extra={"which": which, "price": price, "spentWeek": spent})
            run = self._new_run("now", None)
            self._launch(s, run, price, now.astimezone(zone(s["tz"])).date())
            if run["state"] == "failed":
                s["runs"].append(run)
                self._write(s)
                raise PetihtError(run["error"]["code"], run["error"]["message"])
            s["runs"].append(run)
            self._write(s)
            return self.public(s)

    # -- finishing --------------------------------------------------------------------
    def sync(self, sid: str) -> None:
        s = self._read(sid)
        if not any(r["state"] in ("making", "posting") for r in s["runs"]):
            return
        to_post: list[tuple[str, str]] = []
        with self.store.lock(self._path(sid)):
            s = self._read(sid)
            changed = False
            for r in s["runs"]:
                if r["state"] == "posting":
                    changed |= self._mirror_post(s, r)
                    continue
                if r["state"] != "making":
                    continue
                try:
                    job = self.jobs.get(r["jobId"])
                except PetihtError:
                    r.update(state="failed", error={"code": "NOT_FOUND", "message": "The job is gone."})
                    self._note(s, r, "failed", reason="The job is gone.")
                    changed = True
                    continue
                if job["active"]:
                    continue
                changed = True
                if job["state"] == "done" and job.get("creationIds"):
                    day = (_parse(r.get("slot") or r["at"]) or datetime.now(timezone.utc)).astimezone(zone(s["tz"])).date()
                    caption = join_captions(self._fill(s, s["captionHt"], day), self._fill(s, s["caption"], day))
                    d = self.drafts.create(job["creationIds"][0], caption, {"type": "schedule", "id": s["id"], "run": r["id"]})
                    r.update(creationId=job["creationIds"][0], draftId=d["id"])
                    if s["autoPost"]:
                        r["state"] = "posting"
                        to_post.append((r["id"], d["id"]))
                    else:
                        r["state"] = "drafted"  # SD2.7: never posted without the user
                        self._note(s, r, "drafted")
                elif job["state"] == "unknown":
                    r.update(state="unknown", error=job.get("error"))
                    self._note(s, r, "unknown")
                else:
                    if not job.get("paidSent"):
                        r["counted"] = False  # stopped before Petiht's paid call
                    err = job.get("error") or {"code": "ERROR", "message": "Not made."}
                    r.update(state="failed", error=err)
                    self._note(s, r, "failed", reason=err.get("message", ""))
            if changed:
                self._write(s)
        for rid, did in to_post:
            self._auto_post(sid, rid, did)

    def _auto_post(self, sid: str, rid: str, did: str) -> None:
        """SD2.8: the user turned auto-post on for this schedule; the run was within its caps."""
        try:
            self.drafts.post(did, confirm=True, via="auto")
        except PetihtError:
            pass  # the draft keeps the outcome (failed or check); mirrored below
        with self.store.lock(self._path(sid)):
            try:
                s = self._read(sid)
            except PetihtError:
                return
            r = next((x for x in s["runs"] if x["id"] == rid), None)
            if r and self._mirror_post(s, r):
                self._write(s)

    def _mirror_post(self, s: dict[str, Any], r: dict[str, Any]) -> bool:
        try:
            d = self.drafts.get(r["draftId"])
        except PetihtError:
            r.update(state="drafted")
            return True
        if d["status"] == "posted":
            r.update(state="posted", postUrl=d.get("postUrl"))
            self._note(s, r, "posted", price=_fmt(r.get("price")), url=d.get("postUrl") or "")
            return True
        if d["status"] in ("failed", "check"):
            err = d.get("error") or {"code": "ERROR", "message": "Not posted."}
            r.update(state="post-failed", error=err)
            self._note(s, r, "postFailed", reason=err.get("message", ""))
            return True
        return False
