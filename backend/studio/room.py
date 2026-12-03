"""Telenovela Writers' Room (writers-room WR2-WR5; rules 5, 9, 14).

A room is one season for one Petiht telenovela series: a bible (logline, setting, rules,
characters with @Tags) and 10 episode outlines. Outlines are made without AI and edited by
the user or by the Kiro Crew agents (writer, director, Kreyòl coach) through MCP. Writing
uses Petiht's free `episode-write`; Petiht keeps one open episode per series, so each
outline is written in that open episode and the result is copied into the room. Making
the season is paid: one total (count × Petiht's price), one yes, then one episode at a
time as normal telenovela jobs, resumable after a restart without a second paid call.
"""
from __future__ import annotations

import logging
import re
import threading
import time
from pathlib import Path
from typing import Any

from . import pricing, telenovela
from .creations import now_iso
from .jobs import JobManager
from .petiht import PetihtError
from .store import ID_RE, DataStore, new_id

log = logging.getLogger("petiht-studio.room")

EPISODES = 10
MAX_CAST_PER_EPISODE = 4  # TN_MAX_CAST_PER_EPISODE (telenovela.php)
IDEA_MAX = 600  # episode-write's idea limit
STOP_CODES = ("NOT_SIGNED_IN", "NOT_CONFIGURED", "NOT_ENOUGH_CREDITS", "PETIHT_UNREACHABLE", "PETIHT_TIMEOUT", "VERIFIED_ONLY")
TAG_RE = re.compile(r"@[^\W_]+")  # telenovela.php: @[\p{L}\p{N}]+

# The season arc (WR2.2): title and arc line in the user's language; the idea in Kreyòl, the series' language.
ARC = {
    "en": [("The world and the people", "Setup: who they are and what they want."), ("Trouble arrives", "Something threatens the plan."),
           ("First choices", "A first choice and a first conflict."), ("A secret", "Someone hides something."),
           ("The turn", "Midpoint: the truth comes out."), ("Consequences", "The choices cost something."),
           ("New alliances", "Friends and rivals change sides."), ("The crisis", "Everything breaks at once."),
           ("The big choice", "The hardest decision of the season."), ("The ending", "What changed, and what comes next.")],
    "fr": [("Le monde et les gens", "Mise en place : qui ils sont, ce qu'ils veulent."), ("Les ennuis arrivent", "Quelque chose menace le plan."),
           ("Premiers choix", "Un premier choix, un premier conflit."), ("Un secret", "Quelqu'un cache quelque chose."),
           ("Le tournant", "Milieu : la vérité éclate."), ("Conséquences", "Les choix ont un prix."),
           ("Nouvelles alliances", "Amis et rivaux changent de camp."), ("La crise", "Tout casse en même temps."),
           ("Le grand choix", "La décision la plus dure de la saison."), ("La fin", "Ce qui a changé, et la suite.")],
    "ht": [("Lavi a ak moun yo", "Kòmansman: kiyès yo ye, kisa yo vle."), ("Pwoblèm rive", "Yon bagay menase plan an."),
           ("Premye chwa", "Yon premye chwa, yon premye konfli."), ("Yon sekrè", "Yon moun kache yon bagay."),
           ("Vire a", "Mitan sezon an: verite a parèt."), ("Konsekans", "Chwa yo koute chè."),
           ("Nouvo alyans", "Zanmi ak rival chanje bò."), ("Kriz la", "Tout bagay kraze an menm tan."),
           ("Gwo chwa a", "Desizyon ki pi difisil nan sezon an."), ("Fen an", "Sa ki chanje, ak sa k ap vini.")],
}
IDEAS = [
    "{a} ak {b} nan {place}. Nou wè lavi chak jou yo ak sa yo vle.",
    "Yon nouvèl rive ki chanje plan {a}. {b} remake sa anvan tout moun.",
    "{a} pran yon premye desizyon. {c} pa dakò epi li di l sa.",
    "{b} kache yon sekrè. {a} jwenn yon ti tras.",
    "Tout bagay vire: {a} aprann verite a sou {b}.",
    "Desizyon {a} gen konsekans. {c} vin fache.",
    "{b} ak {c} fè yon antant. {a} santi l pou kont li.",
    "Kriz la eklate: {a} ak {b} fè yon gwo diskisyon.",
    "{a} dwe fè gwo chwa li. {c} ede l wè klè.",
    "Fen sezon an: {a}, {b} ak {c} reyini, epi yon nouvo pòt louvri.",
]


def _text(v: Any, n: int) -> str:
    return re.sub(r"\s+", " ", v if isinstance(v, str) else "").strip()[:n]


def _tags(text: str) -> list[str]:
    return list(dict.fromkeys(t.lower() for t in TAG_RE.findall(text or "")))


def _words(s: str) -> int:
    return len(re.findall(r"\S+", s or ""))


def _clean_character(c: Any) -> dict[str, Any] | None:
    if not isinstance(c, dict):
        return None
    name = _text(c.get("name"), 40)
    # _tnTagFromName: letters and numbers of the name, at most 24.
    tag = _text(c.get("tag"), 25) or ("@" + re.sub(r"[\W_]+", "", name)[:24]) if name else ""
    if not name or not re.fullmatch(r"@[^\W_]{1,24}", tag or ""):
        return None
    la = c.get("leavesAfter")
    return {"name": name, "tag": tag, "description": _text(c.get("description"), 400), "voice": _text(c.get("voice"), 120),
            "personality": _text(c.get("personality"), 200),
            "leavesAfter": la if isinstance(la, int) and not isinstance(la, bool) and 1 <= la <= EPISODES else None}


class Rooms:
    def __init__(self, store: DataStore, client, jobs: JobManager) -> None:
        self.store = store
        self._client = client
        self.jobs = jobs
        self.dir = store.root / "rooms"
        self.dir.mkdir(parents=True, exist_ok=True)
        self._drivers: set[str] = set()
        self._guard = threading.Lock()
        self.wait = max(0.01, 1.0 * jobs.poll_scale)

    # -- storage ----------------------------------------------------------------
    def _path(self, rid: Any):
        if not isinstance(rid, str) or not ID_RE.match(rid) or not rid.startswith("rm-"):
            raise PetihtError("NOT_FOUND", "That writers' room is not here.")
        return self.dir / f"{rid}.json"

    def _read(self, rid: str) -> dict[str, Any]:
        r = self.store.read_json(self._path(rid), None)
        if not isinstance(r, dict):
            raise PetihtError("NOT_FOUND", "That writers' room is not here.")
        return r

    def _write(self, r: dict[str, Any]) -> None:
        r["updatedAt"] = now_iso()
        self.store.write_json(self._path(r["id"]), r)

    def _ids(self) -> list[str]:
        return sorted(p.stem for p in self.dir.glob("rm-*.json") if ID_RE.match(p.stem))

    # -- create / read ------------------------------------------------------------
    def create(self, series_id: Any, *, duration: Any = 10, resolution: Any = "720p", aspect: Any = "9:16") -> dict[str, Any]:
        d, res = pricing.video_options({"duration": duration, "resolution": resolution})
        if aspect not in pricing.ASPECTS_VIDEO:
            raise PetihtError("BAD_REQUEST", "Choose 9:16, 16:9 or 1:1.")
        got = telenovela.series_get(self._client(), series_id)
        s = got.get("series") or {}
        chars = [c for c in (_clean_character({"name": x.get("name"), "tag": x.get("tag"), "description": x.get("description"),
                                               "voice": x.get("voice"), "personality": x.get("personality")})
                             for x in got.get("characters") or []) if c]
        bible = {"logline": "", "setting": _text(s.get("setting"), 400), "rules": [], "characters": chars}
        r = {"id": new_id("rm"), "seriesId": int(s.get("id") or series_id), "title": _text(s.get("title"), 120) or "Telenovela",
             "createdAt": now_iso(), "duration": d, "resolution": res, "aspect": aspect, "bible": bible,
             "outlines": self.draft_outlines(bible), "season": {"status": "idle", "unit": None, "confirmedTotal": None, "reason": None}}
        self._write(r)
        return r

    def draft_outlines(self, bible: dict[str, Any]) -> list[dict[str, Any]]:
        lang = self.store.settings().get("language", "en")
        arc = ARC.get(lang, ARC["en"])
        tags = [c["tag"] for c in bible["characters"]] or ["@Grann"]
        place = _text(bible.get("setting"), 60) or "lakou a"
        out = []
        for i in range(EPISODES):
            a, b, c = (tags[(i + k) % len(tags)] for k in range(3))
            out.append(self._outline(i + 1, arc[i][0], arc[i][1], IDEAS[i].format(a=a, b=b, c=c, place=place)))
        return out

    @staticmethod
    def _outline(n: int, title: str, arc: str, idea: str) -> dict[str, Any]:
        return {"n": n, "title": title, "arc": arc, "idea": idea, "status": "outline", "scene": "", "lines": [],
                "jobId": None, "episodeId": None, "creationId": None, "error": None}

    def list(self) -> list[dict[str, Any]]:
        out = []
        for rid in self._ids():
            try:
                r = self._read(rid)
            except PetihtError:
                continue
            out.append({"id": r["id"], "title": r["title"], "seriesId": r["seriesId"], "createdAt": r["createdAt"],
                        "written": sum(1 for o in r["outlines"] if o["status"] in ("written", "done")), "season": r["season"]["status"]})
        out.sort(key=lambda x: x["createdAt"], reverse=True)
        return out

    def get(self, rid: str) -> dict[str, Any]:
        r = self._read(rid)
        if r["season"]["status"] == "running" or any(o["status"] == "writing" for o in r["outlines"]):
            self._kick(rid)
        return r

    # -- edits (page and agents) ---------------------------------------------------------
    def save_bible(self, rid: str, body: Any) -> dict[str, Any]:
        body = body if isinstance(body, dict) else {}
        with self.store.lock(self._path(rid)):
            r = self._read(rid)
            b = r["bible"]
            if "logline" in body:
                b["logline"] = _text(body.get("logline"), 400)
            if "setting" in body:
                b["setting"] = _text(body.get("setting"), 400)
            if "rules" in body:
                rules = body.get("rules") if isinstance(body.get("rules"), list) else []
                b["rules"] = [x for x in (_text(v, 200) for v in rules[:20]) if x]
            if "characters" in body:
                raw = body.get("characters") if isinstance(body.get("characters"), list) else []
                chars = [c for c in (_clean_character(x) for x in raw[:8]) if c]
                if not chars:
                    raise PetihtError("BAD_REQUEST", "The bible needs at least one character with a name and an @Tag.")
                b["characters"] = chars
            if "title" in body and _text(body.get("title"), 120):
                r["title"] = _text(body.get("title"), 120)
            self._write(r)
            return r

    def save_outlines(self, rid: str, outlines: Any) -> dict[str, Any]:
        if not isinstance(outlines, list) or not 1 <= len(outlines) <= EPISODES:
            raise PetihtError("BAD_REQUEST", f"Send 1 to {EPISODES} outlines.")
        with self.store.lock(self._path(rid)):
            r = self._read(rid)
            by_n = {o["n"]: o for o in r["outlines"]}
            for raw in outlines:
                n = raw.get("n") if isinstance(raw, dict) else None
                if not isinstance(n, int) or isinstance(n, bool) or n not in by_n:
                    raise PetihtError("BAD_REQUEST", f"Each outline needs its episode number, 1 to {EPISODES}.")
                self._edit(by_n[n], raw)
            self._write(r)
            return r

    def update_outline(self, rid: str, n: Any, fields: Any) -> dict[str, Any]:
        with self.store.lock(self._path(rid)):
            r = self._read(rid)
            o = next((x for x in r["outlines"] if str(x["n"]) == str(n)), None)
            if o is None:
                raise PetihtError("NOT_FOUND", "That episode is not in the room.")
            self._edit(o, fields if isinstance(fields, dict) else {})
            self._write(r)
            return r

    @staticmethod
    def _edit(o: dict[str, Any], f: dict[str, Any]) -> None:
        if o["status"] in ("queued", "making", "done", "writing"):
            raise PetihtError("BAD_REQUEST", f"Episode {o['n']} is being written or made.")
        for k, n in (("title", 120), ("arc", 300), ("idea", IDEA_MAX), ("scene", 1200)):
            if k in f:
                o[k] = _text(f.get(k), n)
        if "lines" in f:
            o["lines"] = telenovela.clean_lines(f.get("lines"))
        if "idea" in f and "scene" not in f and o["status"] == "written":
            o.update(status="outline", scene="", lines=[])  # a new idea needs a new script
        elif "scene" in f or "lines" in f:
            o["status"] = "written" if o["scene"] else "outline"
        o["error"] = None

    # -- continuity (WR3.3) ---------------------------------------------------------------
    def check(self, rid: str) -> dict[str, Any]:
        r = self._read(rid)
        issues: list[dict[str, Any]] = []
        skipped: list[str] = []
        bible_tags = {c["tag"].lower(): c for c in r["bible"]["characters"]}
        budget = None
        petiht_tags: set[str] | None = None
        try:
            c = self._client()
            cfg = telenovela.config(c)
            budget = (cfg.get("max_speech_words_by_duration") or {}).get(str(r["duration"]))
            petiht_tags = {str(x.get("tag", "")).lower() for x in telenovela.series_get(c, r["seriesId"]).get("characters") or []}
        except PetihtError as e:
            skipped.append(e.code)
        if petiht_tags is not None:
            for tag, ch in bible_tags.items():
                if tag not in petiht_tags:
                    issues.append({"code": "NOT_IN_PETIHT_CAST", "n": None, "tag": ch["tag"],
                                   "text": f"{ch['tag']} is in the bible but not in the Petiht cast. Add the character in Telenovela first."})
        seen: set[str] = set()
        titles: dict[str, int] = {}
        for o in r["outlines"]:
            n = o["n"]
            used = _tags(o["idea"] + " " + o["scene"])
            seen.update(used)
            if not _tags(o["idea"]):
                issues.append({"code": "NO_TAG", "n": n, "text": f"Episode {n}: tag at least one character, like @Name."})
            for t in used:
                if t not in bible_tags:
                    issues.append({"code": "UNKNOWN_TAG", "n": n, "tag": t, "text": f"Episode {n}: {t} is not in the bible."})
                elif (la := bible_tags[t].get("leavesAfter")) and n > la:
                    issues.append({"code": "AFTER_LAST_EPISODE", "n": n, "tag": bible_tags[t]["tag"],
                                   "text": f"Episode {n}: {bible_tags[t]['tag']} left the story after episode {la}."})
            if len(used) > MAX_CAST_PER_EPISODE:
                issues.append({"code": "TOO_MANY_CAST", "n": n, "text": f"Episode {n}: {len(used)} characters; Petiht takes up to {MAX_CAST_PER_EPISODE}."})
            for line in o["lines"]:
                if line["tag"].lower() not in used:
                    issues.append({"code": "SPEAKER_NOT_IN_EPISODE", "n": n, "tag": line["tag"],
                                   "text": f"Episode {n}: {line['tag']} speaks but is not in this episode."})
            words = sum(_words(x["line"]) for x in o["lines"])
            if budget is not None and words > int(budget):
                issues.append({"code": "OVER_WORD_BUDGET", "n": n, "words": words, "max": int(budget),
                               "text": f"Episode {n}: {words} spoken words; a {r['duration']} s episode takes up to {int(budget)}."})
            key = o["title"].strip().lower()
            if key:
                if key in titles:
                    issues.append({"code": "SAME_TITLE", "n": n, "text": f"Episode {n} has the same title as episode {titles[key]}."})
                titles.setdefault(key, n)
        for tag, ch in bible_tags.items():
            if tag not in seen:
                issues.append({"code": "NEVER_APPEARS", "n": None, "tag": ch["tag"], "text": f"{ch['tag']} never appears this season."})
        return {"issues": issues, "skipped": skipped, "wordBudget": budget}

    # -- writing (free) -------------------------------------------------------------------
    def write(self, rid: str, ns: Any = None) -> dict[str, Any]:
        with self.store.lock(self._path(rid)):
            r = self._read(rid)
            if r["season"]["status"] == "running":
                raise PetihtError("BUSY", "The season is being made. Write again when it is done.")
            pick = {o["n"] for o in r["outlines"]} if ns is None else {n for n in ns if isinstance(n, int)} if isinstance(ns, list) else set()
            todo = [o for o in r["outlines"] if o["n"] in pick and o["status"] in ("outline", "written", "failed")]
            if not todo:
                raise PetihtError("BAD_REQUEST", "Choose episodes that are not being made.")
            for o in todo:
                if not _tags(o["idea"]):
                    raise PetihtError("BAD_REQUEST", f"Episode {o['n']}: tag at least one character, like @Name.")
                o.update(status="writing", error=None)
            self._write(r)
        self._kick(rid)
        return self._read(rid)

    def _write_one(self, rid: str, o: dict[str, Any]) -> None:
        r = self._read(rid)
        try:
            ep = telenovela.episode_new(self._client(), r["seriesId"])  # the series' open episode, reused as the draft
            job = self.jobs.start("tn_write", {"episodeId": ep["id"], "idea": o["idea"], "duration": r["duration"]})
            job = self._wait(job["id"])
            if job["state"] != "done":
                raise PetihtError((job.get("error") or {}).get("code", "ERROR"), (job.get("error") or {}).get("message", "Not written."))
            got = (job.get("result") or {}).get("episode") or {}
            fields = {"scene": _text(got.get("scene"), 1200), "lines": telenovela.clean_lines(got.get("lines")), "status": "written", "error": None}
        except PetihtError as e:
            fields = {"status": "outline" if not o.get("scene") else "written", "error": e.to_dict()}
        with self.store.lock(self._path(rid)):
            r = self._read(rid)
            cur = next(x for x in r["outlines"] if x["n"] == o["n"])
            cur.update(fields)
            if fields["status"] == "written" and not cur["title"]:
                cur["title"] = _text(((job.get("result") or {}).get("episode") or {}).get("title"), 120)
            self._write(r)

    # -- making the season (paid, WR4) -------------------------------------------------------
    def _unit(self, r: dict[str, Any]) -> float:
        return pricing.quote(self._client(), "telenovela", {"duration": r["duration"], "resolution": r["resolution"]})["credits"]

    def quote_season(self, rid: str) -> dict[str, Any]:
        r = self._read(rid)
        n = sum(1 for o in r["outlines"] if o["status"] == "written")
        unit = self._unit(r)
        return {"count": n, "unit": unit, "total": round(n * unit, 2),
                "label": f"{n} × Petiht's price for one {r['duration']} s {r['resolution']} episode"}

    def make_season(self, rid: str, confirm_total: Any) -> dict[str, Any]:
        with self.store.lock(self._path(rid)):
            r = self._read(rid)
            if r["season"]["status"] == "running" or any(o["status"] == "writing" for o in r["outlines"]):
                raise PetihtError("BUSY", "The room is busy. Try again when the writing or the season is done.")
            n = sum(1 for o in r["outlines"] if o["status"] == "written")
            if n == 0:
                raise PetihtError("BAD_REQUEST", "Write the episodes first.")
            unit = self._unit(r)
            total = round(n * unit, 2)
            try:
                confirmed = float(confirm_total) if confirm_total is not None and not isinstance(confirm_total, bool) else None
            except (TypeError, ValueError):
                confirmed = None
            if confirmed is None:
                raise PetihtError("CONFIRM_TOTAL_REQUIRED", f"Making {n} episodes costs {total:g} credits. Confirm this total to start.",
                                  extra={"total": total, "count": n, "unit": unit})
            if not pricing.same_price(total, confirmed):
                raise PetihtError("PRICE_CHANGED", f"Petiht's price now makes {total:g} credits (you confirmed {confirmed:g}). Nothing was started.",
                                  extra={"total": total, "count": n, "unit": unit})
            for o in r["outlines"]:
                if o["status"] == "written":
                    o.update(status="queued", error=None)
            r["season"] = {"status": "running", "unit": unit, "confirmedTotal": total, "reason": None}
            self._write(r)
        self._kick(rid)
        return self._read(rid)

    def stop(self, rid: str) -> dict[str, Any]:
        with self.store.lock(self._path(rid)):
            r = self._read(rid)
            if r["season"]["status"] == "running":
                r["season"].update(status="stopped", reason={"code": "STOPPED", "message": "You stopped the season. The episodes left were not charged."})
                for o in r["outlines"]:
                    if o["status"] == "queued":
                        o["status"] = "written"
                self._write(r)
            return r

    def delete(self, rid: str) -> dict[str, Any]:
        with self.store.lock(self._path(rid)):
            r = self._read(rid)
            if r["season"]["status"] == "running" or any(o["status"] in ("writing", "making") for o in r["outlines"]):
                raise PetihtError("BAD_REQUEST", "Stop the season first.")
            self._path(rid).unlink(missing_ok=True)
        return {"id": rid, "deleted": True}

    # -- the driver ---------------------------------------------------------------------
    def resume_all(self) -> None:
        for rid in self._ids():
            try:
                r = self._read(rid)
            except PetihtError:
                continue
            if r["season"]["status"] == "running" or any(o["status"] in ("writing", "making") for o in r["outlines"]):
                self._kick(rid)

    def _kick(self, rid: str) -> None:
        with self._guard:
            if rid in self._drivers:
                return
            self._drivers.add(rid)
        threading.Thread(target=self._drive, args=(rid,), name=f"petiht-room-{rid}", daemon=True).start()

    def _drive(self, rid: str) -> None:
        try:
            while self._step(rid):
                pass
        except Exception:  # noqa: BLE001
            log.exception("room %s: stopped", rid)
            try:
                with self.store.lock(self._path(rid)):
                    r = self._read(rid)
                    if r["season"]["status"] == "running":
                        r["season"].update(status="stopped", reason={"code": "INTERNAL", "message": "Petiht Studio had a problem. The episodes left were not charged."})
                    for o in r["outlines"]:
                        if o["status"] == "writing":
                            o["status"] = "written" if o.get("scene") else "outline"
                    self._write(r)
            except PetihtError:
                pass
        finally:
            with self._guard:
                self._drivers.discard(rid)

    def _wait(self, jid: str) -> dict[str, Any]:
        while True:
            job = self.jobs.get(jid, resume=True)
            if not job["active"]:
                return job
            time.sleep(self.wait)

    def _step(self, rid: str) -> bool:
        r = self._read(rid)
        writing = next((o for o in r["outlines"] if o["status"] == "writing"), None)
        if writing:
            self._write_one(rid, writing)
            return True
        making = next((o for o in r["outlines"] if o["status"] == "making"), None)
        if making:
            job = self._wait(making["jobId"])
            with self.store.lock(self._path(rid)):
                r = self._read(rid)
                o = next(x for x in r["outlines"] if x["n"] == making["n"])
                self._finish(r, o, job)
                self._write(r)
            return True
        if r["season"]["status"] != "running":
            return False
        nxt = next((o for o in r["outlines"] if o["status"] == "queued"), None)
        with self.store.lock(self._path(rid)):
            r = self._read(rid)
            if nxt is None:
                bad = any(o["status"] in ("failed", "unknown") for o in r["outlines"])
                r["season"]["status"] = "partly-done" if bad else "done"
                self._write(r)
                return False
            o = next(x for x in r["outlines"] if x["n"] == nxt["n"])
            try:
                c = self._client()
                ep = telenovela.episode_new(c, r["seriesId"])
                telenovela.episode_save(c, {"id": ep["id"], "title": o["title"], "idea": o["idea"]})
                job = self.jobs.start("telenovela", {"episodeId": ep["id"], "scene": o["scene"], "lines": o["lines"],
                                                     "duration": r["duration"], "resolution": r["resolution"], "aspect": r["aspect"],
                                                     "title": o["title"]}, r["season"]["unit"])
            except PetihtError as e:
                if e.code == "PRICE_CHANGED":
                    r["season"].update(status="price-changed", reason={"code": e.code, "message": e.message})
                    o["status"] = "written"
                    self._requeue_off(r)
                elif e.code in STOP_CODES:
                    r["season"].update(status="stopped", reason=e.to_dict())
                    o["status"] = "written"
                    self._requeue_off(r)
                else:
                    o.update(status="failed", error=e.to_dict())
                self._write(r)
                return r["season"]["status"] == "running"
            o.update(status="making", jobId=job["id"], episodeId=ep["id"])
            self._write(r)
        return True

    @staticmethod
    def _requeue_off(r: dict[str, Any]) -> None:
        for o in r["outlines"]:
            if o["status"] == "queued":
                o["status"] = "written"

    def _finish(self, r: dict[str, Any], o: dict[str, Any], job: dict[str, Any]) -> None:
        if job["state"] == "done" and job.get("creationIds"):
            o.update(status="done", creationId=job["creationIds"][0], error=None)
            return
        err = job.get("error") or {"code": "ERROR", "message": "Not made."}
        if job["state"] == "unknown":
            o.update(status="unknown", error=err)  # Petiht may have charged: never sent again by itself
            return
        code = err.get("code")
        if code == "INTERRUPTED" and not job.get("paidSent"):
            # The process stopped before the paid call: nothing charged, send it now.
            o.update(status="queued" if r["season"]["status"] == "running" else "written", jobId=None, error=None)
            return
        if code == "PRICE_CHANGED" and not job.get("paidSent"):
            o.update(status="written", jobId=None, error=None)
            r["season"].update(status="price-changed", reason=err)
            self._requeue_off(r)
            return
        if code in STOP_CODES:
            # Petiht or the account refused before charging: the episode stays written, the season stops.
            o.update(status="written", jobId=None, error=None)
            r["season"].update(status="stopped", reason=err)
            self._requeue_off(r)
            return
        o.update(status="failed", error=err)

    # -- season page (WR5, rule 14) -------------------------------------------------------------
    def _export_path(self, rid: str) -> Path:
        d = self.store.root / "exports"
        d.mkdir(parents=True, exist_ok=True)
        return self.store.contained(d / f"{rid}.html", d)

    def season_page(self, rid: str, body: Any, gateway) -> dict[str, Any]:
        from .share import build_season

        body = body if isinstance(body, dict) else {}
        parts = [p for p in body.get("parts") or [] if p in ("bible", "outlines", "scripts")] if isinstance(body.get("parts"), list) else []
        if not parts:
            raise PetihtError("BAD_REQUEST", "Choose what the season page shows: the bible, the outlines, the scripts.")
        r = self._read(rid)
        title = _text(body.get("title"), 120) or r["title"]
        page = build_season(title, r, parts)
        path = self._export_path(rid)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(page, encoding="utf-8")
        tmp.replace(path)
        out: dict[str, Any] = {"savedAt": now_iso(), "parts": parts, "title": title, "artifact": None, "artifactError": None}
        if body.get("artifact") is not False:
            try:
                out["artifact"] = gateway.save_artifact(slug=f"petiht-season-{rid[3:]}", name=title, html=page,
                                                        tags=["petiht-studio", "writers-room"], description="Telenovela season")
            except PetihtError as e:
                out["artifactError"] = {"code": e.code, "message": e.message}
        return {"page": out}

    def page_file(self, rid: str) -> Path:
        self._read(rid)
        p = self._export_path(rid)
        if not p.is_file():
            raise PetihtError("NOT_FOUND", "Make the season page first.")
        return p
