"""get_game: the level, XP, records, bonuses, fouls and milestones, worked out
from history.

Each week is judged by the rules in `garmlink.game`, from the plan as it stood
each day (`planned_as_of`), what Garmin recorded, that morning's recovery call
and the pain check-ins. A week is settled once its last bonus window and the key
session after it are past; a settled week never changes, so its summary is kept
in Firestore (`game_weeks`) and read back instead of being judged again. The
summaries are a cache, not a ledger: change RULES_VERSION and every week is
judged again. Milestones earned stay in the week that earned them, so a
milestone the plan later drops stays earned.

Garmin recovery costs several calls a day, so it is fetched only for days where
it changes the answer: days with training or a missed session, and the mornings
after a bonus. A week that cannot be judged in full is not kept, and the next
call judges it again. Catching up on a long history takes a few calls:
`caught_up` false says the totals are not ready yet.
"""

from __future__ import annotations

import asyncio
import os
from datetime import date, timedelta
from typing import Protocol

import httpx
from fastmcp import Context, FastMCP

from .. import game
from ..deps import get_garmin
from ..schedule import compare, current_phase, easy_hr_cap, milestones, planned_session
from .checkins import checkin_store
from .insights import recovery_for
from .plan import PlanError, load_plan, planned_as_of
from .today import _activities, _today, _zone

mcp = FastMCP("game")

COLLECTION = "game_weeks"
# Garmin holds nothing before the watch arrived in early August 2026.
GAME_START = date.fromisoformat(os.getenv("GAME_START", "2026-08-03"))
SETTLE_DAYS = game.WINDOW_DAYS + 2  # the window, then the key session after it
CATCH_UP_WEEKS = 3
RECENT_DAYS = 14


class GameStore(Protocol):
    async def all(self) -> dict[str, dict]:
        """Every kept week summary, by its Monday."""

    async def put(self, monday: str, summary: dict) -> None:
        """Keep a settled week's summary, replacing any older one."""


class MemoryGameStore:
    def __init__(self) -> None:
        self.docs: dict[str, dict] = {}

    async def all(self):
        return {k: dict(v) for k, v in self.docs.items()}

    async def put(self, monday, summary):
        self.docs[monday] = dict(summary)


class FirestoreGameStore:
    """The production store. Same credentials as the plan: the runtime service account."""

    def __init__(self, client=None) -> None:
        if client is None:
            from google.cloud import firestore

            client = firestore.AsyncClient(project=os.getenv("GCP_PROJECT") or None)
        self._client = client

    async def all(self):
        return {snap.id: snap.to_dict() async for snap in self._client.collection(COLLECTION).stream()}

    async def put(self, monday, summary):
        await self._client.collection(COLLECTION).document(monday).set(summary)


_store: GameStore | None = None


def set_game_store(store: GameStore | None) -> None:
    """Tests inject a MemoryGameStore here; production builds the Firestore one lazily."""
    global _store
    _store = store


def _game_store() -> GameStore:
    global _store
    if _store is None:
        _store = FirestoreGameStore()
    return _store


def _monday(d: date) -> date:
    return d - timedelta(days=d.weekday())


def _settled(monday: date, today: date) -> bool:
    return today >= monday + timedelta(days=6 + SETTLE_DAYS)


async def _plans(days: list[date], today: date, plan: dict) -> dict[date, dict | None]:
    current = plan["parts"][0]["markdown"]
    past = [d for d in days if d < today]
    before = await planned_as_of(past, _zone(), current)
    return {d: before[d] if d in before else planned_session(current, d) for d in days}


async def _calls(client, days: set[date]) -> tuple[dict[str, str | None], bool]:
    """Each morning's recovery call. False when any could not be read."""
    ordered = sorted(days)
    found = await asyncio.gather(*(recovery_for(client, d.isoformat()) for d in ordered),
                                 return_exceptions=True)
    calls, whole = {}, True
    for d, r in zip(ordered, found):
        if isinstance(r, BaseException):
            calls[d.isoformat()], whole = None, False
        else:
            rec = r.get("recommendation")
            calls[d.isoformat()] = None if rec == "unknown" else rec
    return calls, whole


async def week_summary(client, monday: date, today: date, plan: dict, standing: dict,
                       table: list[dict]) -> dict:
    """Judge one week. `standing` holds the bests, the full weeks' run miles and
    the milestones earned before it, and is updated in place."""
    sunday = monday + timedelta(days=6)
    reach = sunday + timedelta(days=SETTLE_DAYS)
    days = [monday + timedelta(days=i) for i in range((reach - monday).days + 1)]
    plans = await _plans(days, today, plan)
    activities = await _activities(client, monday, min(reach, today))
    review = compare(plans, activities, today=today, cap=easy_hr_cap(plan["markdown"]))
    checkins = await checkin_store().between(monday.isoformat(), reach.isoformat())

    parts_by = {(d.isoformat(), p["session"]): p for d, pl in plans.items() if pl for p in pl["parts"]}
    rows = []
    for r in review["sessions"]:
        part = parts_by.get((r["date"], r["planned"]), {})
        rows.append({**r, "kind": part.get("kind"), "sport": part.get("sport")})

    # Today counts once something was recorded on it; until then it is still to do.
    trained_today = any(a["date"] == today.isoformat() for a in review["unplanned"]) or any(
        r["date"] == today.isoformat() and r["status"] in ("done", "moved") for r in rows)
    week_days = [d for d in days if d <= sunday and (d < today or (d == today and trained_today))]
    busy = {d for d in week_days
            if any(r["date"] == d.isoformat() and r["status"] in ("done", "moved", "missed") for r in rows)
            or any(a["date"] == d.isoformat() for a in review["unplanned"])}
    calls, whole = await _calls(client, busy)

    events: list[dict] = []
    for d in week_days:
        iso = d.isoformat()
        events += game.judge_day({
            "date": iso, "call": calls.get(iso), "parts": plans[d]["parts"] if plans[d] else None,
            "rows": [r for r in rows if r["date"] == iso],
            "unplanned": [a for a in review["unplanned"] if a["date"] == iso],
            "checkins": [c for c in checkins if c["checkin_date"] == iso],
        })

    after = {d + timedelta(days=i) for e in events if e["kind"] == "bonus"
             for d in [date.fromisoformat(e["date"])] for i in range(1, game.WINDOW_DAYS + 1)}
    more, whole_after = await _calls(client, {d for d in after if d <= today} - busy)
    calls.update(more)
    whole = whole and whole_after

    settled: list[dict] = []
    for e in events:
        if e["kind"] != "bonus":
            settled.append(e)
            continue
        start = date.fromisoformat(e["date"])
        window = {(start + timedelta(days=i)).isoformat(): calls[(start + timedelta(days=i)).isoformat()]
                  for i in range(1, game.WINDOW_DAYS + 1) if (start + timedelta(days=i)) <= today
                  and (start + timedelta(days=i)).isoformat() in calls}
        settled += game.settle(e, calls=window, rows=[r for r in rows if r["date"] > e["date"]],
                               checkins=checkins, today=today)

    in_week = [a for a in activities if (a.get("start") or "")[:10] <= sunday.isoformat()]
    counting_from = (GAME_START + timedelta(days=game.RECORD_BASELINE_DAYS)).isoformat()
    early = [a for a in in_week if a["start"][:10] < counting_from]
    late = [a for a in in_week if a["start"][:10] >= counting_from]
    _, bests = game.records(early, standing["bests"], counting=False)
    found, bests = game.records(late, bests, counting=True)
    bonus_on = {e["date"]: e for e in settled if e["kind"] == "bonus"}
    for r in found:
        b = bonus_on.get(r["date"])
        if b and b["status"] != "cleared":
            # A record set beyond the call stands or falls with its bonus.
            r = {**r, "status": b["status"], **({"voided": r["xp"], "xp": 0} if b["status"] == "foul" else {})}
            if b["status"] == "pending":
                r["clears"] = b.get("clears")
        settled.append(r)
    standing["bests"] = bests
    # Milestones read only bests that stood: a record that fouled, or is still
    # pending, cannot earn one, or overreach would pay through the milestone.
    held = {e["date"] for e in settled if e["kind"] == "bonus" and e["status"] != "cleared"}
    _, standing["clean"] = game.records([a for a in in_week if a["start"][:10] not in held],
                                        standing.get("clean", {}), counting=False)

    run_mi = round(sum(a.get("distance_mi") or 0 for a in in_week
                       if a["sport"] == "running" and a["start"][:10] >= monday.isoformat()), 1)
    if sunday < today:
        standing["run_weeks"] = standing["run_weeks"] + [run_mi]
    for m in table:
        if m["milestone"] not in standing["earned"] and sunday < today and game.met(
                m["measure"], {"bests": standing["clean"], "run_weeks": standing["run_weeks"]}):
            standing["earned"][m["milestone"]] = {**m, "date": sunday.isoformat()}
            settled.append({"date": sunday.isoformat(), "kind": "milestone", "xp": game.XP_MILESTONE,
                            "text": f"Milestone: {m['milestone']}", "milestone": m["milestone"]})

    settled.sort(key=lambda e: e["date"])
    return {
        "rules": game.RULES_VERSION, "monday": monday.isoformat(), "events": settled,
        "bests": bests, "clean": standing["clean"], "run_mi": run_mi, "earned": dict(standing["earned"]), "whole": whole,
        "run_weeks": list(standing["run_weeks"]),
    }


def _milestones(table: list[dict], earned: dict, phase: str | None, standing: dict) -> list[dict]:
    out, nexted = [], False
    for m in table:
        row = dict(m)
        if m["milestone"] in earned:
            row.update(status="earned", date=earned[m["milestone"]]["date"])
        elif not nexted and (phase is None or m["phase"] == phase) and game.measurable(m["measure"]):
            row["status"], nexted = "next", True
        else:
            row["status"] = "locked"
        if row["status"] != "earned" and not game.measurable(m["measure"]):
            row["by_hand"] = True
        out.append(row)
    names = {m["milestone"] for m in table}
    out += [{**e, "status": "earned", "dropped": True} for n, e in earned.items() if n not in names]
    return out


@mcp.tool()
async def get_game(ctx: Context) -> dict:
    """
    The training game, worked out from history: the level, XP, this week's XP
    by source, recent earnings (records, bonuses, fouls, milestones), pending
    bonuses, personal records and the plan's milestones. Following the call
    earns the same whether it says train, easy or rest; going beyond it earns a
    pending bonus that clears if recovery holds and turns into a foul if it does
    not. Quote `since`: Garmin holds nothing earlier.

    When `caught_up` is false the history is still being counted, a few weeks a
    call: call again, and do not quote the totals until it is true.
    """
    client = get_garmin(ctx)
    today = _today()
    try:
        plan = await load_plan()
    except (PlanError, httpx.HTTPError) as exc:
        return {"error": f"Could not read the plan: {exc}"}
    markdown = plan["markdown"]
    table, phase = milestones(markdown), current_phase(markdown)
    store = _game_store()
    try:
        kept = {k: v for k, v in (await store.all()).items() if v.get("rules") == game.RULES_VERSION}
    except Exception:  # noqa: BLE001 - judged afresh, just slower
        kept = {}

    standing = {"bests": {}, "clean": {}, "run_weeks": [], "earned": {}}
    events: list[dict] = []
    monday, this_monday, judged = _monday(GAME_START), _monday(today), 0
    weeks_total = (this_monday - monday).days // 7 + 1
    weeks_done, caught_up = 0, True
    while monday <= this_monday:
        key, settled = monday.isoformat(), _settled(monday, today)
        if settled and key in kept:
            summary = kept[key]
        else:
            if settled and judged >= CATCH_UP_WEEKS:
                caught_up = False
                break
            try:
                summary = await week_summary(client, monday, today, plan, standing, table)
            except (PlanError, httpx.HTTPError) as exc:
                return {"error": f"Could not judge the week of {key}: {exc}"}
            judged += settled
            if settled and summary["whole"]:
                try:
                    await store.put(key, summary)
                except Exception:  # noqa: BLE001 - kept next time instead
                    pass
        standing = {"bests": summary["bests"], "clean": summary.get("clean", {}),
                    "run_weeks": summary["run_weeks"], "earned": dict(summary["earned"])}
        events += summary["events"]
        weeks_done += 1
        monday += timedelta(days=7)

    total = sum(game.banked(e) for e in events)
    level = game.level_for(total)
    out: dict = {"since": GAME_START.isoformat(), "caught_up": caught_up,
                 "weeks_counted": weeks_done, "weeks_total": weeks_total, **level}
    if not caught_up:
        out["note"] = "Still counting the history. Call again; these totals are partial."
        return out

    week_key = this_monday.isoformat()
    this_week = [e for e in events if e["date"] >= week_key]
    by_source: dict[str, int] = {}
    for e in this_week:
        if game.banked(e):
            by_source[e["kind"]] = by_source.get(e["kind"], 0) + game.banked(e)
    recent_from = (today - timedelta(days=RECENT_DAYS)).isoformat()
    out.update({
        "this_week": {"xp": sum(by_source.values()), "by_source": by_source},
        "today": [e for e in events if e["date"] == today.isoformat()
                  or (e["date"] == (today - timedelta(days=1)).isoformat() and e["kind"] == "followed")],
        "recent": [e for e in reversed(events) if e["date"] >= recent_from
                   and e["kind"] in ("record", "bonus", "foul", "milestone")],
        "pending": [e for e in events if e.get("status") == "pending"],
        "records": standing["bests"],
        "milestones": _milestones(table, standing["earned"], phase, standing),
        "rules": {"followed": game.XP_FOLLOWED, "checkin": game.XP_CHECKIN, "record": game.XP_RECORD,
                  "milestone": game.XP_MILESTONE, "foul": game.XP_FOUL,
                  "bonus": f"{game.XP_BONUS_PER_MILE} a mile past the call, at most {game.BONUS_CAP}"},
    })
    return out
