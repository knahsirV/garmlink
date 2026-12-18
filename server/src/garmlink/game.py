"""The game layer's rules: XP for following the call, bonuses, fouls, records,
milestones and the level. Pure: no client, no store.

The game is derived, never a ledger. `tools/game.py` gathers each day's facts
(the plan as it stood, what Garmin recorded, that morning's recovery call, the
pain check-ins) and these functions turn them into events. A finished week's
events never change once its bonus windows have closed, so the tool keeps them.

The rules, and why:
- Following the call earns the same whether it says train, easy or rest, so the
  game never pays to override a rest or easy call. Doing less than an easy call
  asked is still following it.
- Going beyond the call (more distance, a harder session on an easy call, a
  session on a rest day or an unplanned one) earns a bonus held as pending for
  WINDOW_DAYS. It clears if recovery holds. It becomes a foul if recovery stays
  low on most of those mornings, the next key session falls short, or a pain
  check-in of PAIN_FOUL or more follows it. A foul voids the bonus and costs
  XP_FOUL on top, whatever triggered it.
- A bonus on a day the call was not followed is capped below XP_FOLLOWED, so
  following the call always pays more than overriding it.
- Records count only after RECORD_BASELINE_DAYS of history, or every early
  session would be one. A record set beyond the call is pending with its bonus.
"""

from __future__ import annotations

import math
import re
from datetime import date, timedelta

RULES_VERSION = 1

XP_FOLLOWED = 20
XP_CHECKIN = 5
CHECKINS_PER_DAY = 2
XP_BONUS_PER_MILE = 10
XP_BONUS_SESSION = 10
BONUS_CAP = 30
BONUS_CAP_UNFOLLOWED = 10  # under XP_FOLLOWED: overriding never pays more
XP_FOUL = 20
XP_RECORD = 40
XP_MILESTONE = 100
LEVEL_BASE, LEVEL_STEP = 100, 10

WINDOW_DAYS = 3
LOW_MORNINGS = 2  # of the WINDOW_DAYS mornings after
PAIN_FOUL = 4
RECORD_BASELINE_DAYS = 28
EASY_KINDS = {"easy", "long", "recovery"}

RECORDS = {
    "running": ("run_mi", "longest run", "mi"),
    "cycling": ("ride_mi", "longest ride", "mi"),
    "swimming": ("swim_m", "longest swim", "m"),
}
METRES_PER_MILE = 1609.34


def _d(iso: str) -> date:
    return date.fromisoformat(iso)


def _weekday(iso: str) -> str:
    return _d(iso).strftime("%A")


def _label(row_or_activity: dict) -> str:
    name = row_or_activity.get("planned") or row_or_activity.get("name") or "a session"
    return re.sub(r"^(strength|run|swim|bike|ride)\s*[:—-]\s*", "", name, flags=re.I)


def is_rest_day(parts: list[dict] | None) -> bool:
    return not parts or all(not p.get("sport") or re.match(r"rest\b", p["session"], re.I) for p in parts)


# ---------------------------------------------------------------------------
# One day
# ---------------------------------------------------------------------------

def judge_day(day: dict) -> list[dict]:
    """The events one past day earns, before any bonus is settled.

    `day` holds: date; call (normal, easy, rest, or None when unknown); parts
    (the plan's parts that day, or None when the plan had nothing written);
    rows (compare's rows for the day, each with the part's kind added); unplanned
    (activities on the day that matched no planned session); checkins.
    """
    iso, events = day["date"], []
    checkins = day.get("checkins") or []
    for c in checkins[:CHECKINS_PER_DAY]:
        events.append({"date": iso, "kind": "checkin", "xp": XP_CHECKIN, "text": "Pain check-in"})

    parts = day.get("parts")
    if parts is None:
        return events
    call = day.get("call") or "normal"
    rows = day.get("rows") or []
    done = [r for r in rows if r.get("status") in ("done", "moved")]
    missed = [r for r in rows if r.get("status") == "missed"]
    extra = list(day.get("unplanned") or [])
    beyond: list[tuple[str, float | None]] = []  # what, extra miles (None: a flat bonus)

    if call == "rest" or is_rest_day(parts):
        why = "a rest call" if call == "rest" and not is_rest_day(parts) else "a rest day"
        for item in done + extra:
            beyond.append((f"{_label(item)} on {why}", None))
        followed = not beyond
    else:
        for r in done:
            over = next((f for f in r.get("flags", []) if "planned" in f and not f.startswith("only")), None)
            if over and r.get("actual", {}).get("distance_mi") and r.get("planned_mi"):
                miles = r["actual"]["distance_mi"] - r["planned_mi"]
                beyond.append((f"{miles:.1f} mi past the planned {r['planned_mi']:g}", miles))
            if call == "easy" and (r.get("kind") not in EASY_KINDS and r.get("sport") == "running"
                                   or any(f.startswith("not easy") for f in r.get("flags", []))):
                beyond.append((f"{_label(r)} done hard on an easy call", None))
        for a in extra:
            beyond.append((f"Unplanned {_label(a)}", a.get("distance_mi") if a.get("sport") in ("running", "cycling") else None))
        # Doing less than an easy call asked still follows it.
        followed = call == "easy" or not missed

    if followed:
        events.append({"date": iso, "kind": "followed", "xp": XP_FOLLOWED,
                       "text": {"rest": "Rested on a rest call", "easy": "Kept it easy"}.get(call, "Followed the plan")
                       if not is_rest_day(parts) else "Rest day"})
    if beyond:
        miles = sum(m for _, m in beyond if m)
        flat = sum(1 for _, m in beyond if not m)
        xp = min(BONUS_CAP if followed else BONUS_CAP_UNFOLLOWED,
                 XP_BONUS_PER_MILE * max(1, math.ceil(miles)) * (miles > 0) + XP_BONUS_SESSION * flat)
        events.append({"date": iso, "kind": "bonus", "xp": xp, "text": "; ".join(w for w, _ in beyond),
                       "status": "pending"})
    return events


# ---------------------------------------------------------------------------
# Settling a bonus
# ---------------------------------------------------------------------------

def settle(bonus: dict, *, calls: dict[str, str | None], rows: list[dict],
           checkins: list[dict], today: date) -> list[dict]:
    """A pending bonus, settled by what followed it. Returns the bonus and any foul.

    `calls` maps the WINDOW_DAYS dates after it to that morning's recovery call
    (None when unknown). `rows` are compare's rows for the days after it, with
    kinds. `checkins` are the pain check-ins from its day on.
    """
    start = _d(bonus["date"])
    window = [(start + timedelta(days=i)).isoformat() for i in range(1, WINDOW_DAYS + 1)]
    evidence = []

    low = [d for d in window if calls.get(d) in ("easy", "rest")]
    if len(low) >= LOW_MORNINGS:
        evidence.append(f"Then {len(low)} mornings of low recovery")
    last = (start + timedelta(days=WINDOW_DAYS - 1)).isoformat()
    for c in checkins:
        if c.get("pain") and c.get("level", 0) >= PAIN_FOUL and bonus["date"] <= c["checkin_date"] <= last:
            evidence.append(f"Pain check-in: {c['where']} at {c['level']} out of 10")
            break
    key = next((r for r in rows if r["date"] in window + [(start + timedelta(days=WINDOW_DAYS + 1)).isoformat()]
                and r.get("kind") and r["kind"] not in EASY_KINDS and r.get("sport") == "running"
                and r.get("status") != "to do"), None)
    if key and (key["status"] == "missed" or any(f.startswith("only") for f in key.get("flags", []))):
        evidence.append(f"Then {_weekday(key['date'])}'s {_label(key)} fell short")

    out = dict(bonus)
    if evidence:
        out.update(status="foul", voided=out["xp"], xp=0, evidence=evidence)
        foul = {"date": bonus["date"], "kind": "foul", "xp": -XP_FOUL,
                "text": f"Foul: {bonus['text']}", "evidence": evidence}
        return [out, foul]
    clears = start + timedelta(days=WINDOW_DAYS + 1)
    if today >= clears and all(d in calls for d in window):
        out["status"] = "cleared"
    else:
        out["clears"] = clears.isoformat()
    return [out]


def banked(event: dict) -> int:
    """XP that counts now: a pending bonus counts nothing yet."""
    return 0 if event.get("status") == "pending" else event["xp"]


# ---------------------------------------------------------------------------
# Records and milestones
# ---------------------------------------------------------------------------

def records(activities: list[dict], bests: dict, *, counting: bool) -> tuple[list[dict], dict]:
    """New bests among `activities`, in date order. Each new best is an event
    once `counting` (past the baseline); before that it only sets the mark."""
    bests, events = dict(bests), []
    for a in sorted(activities, key=lambda a: a.get("start") or a.get("date") or ""):
        spec = RECORDS.get(a.get("sport"))
        if not spec or not a.get("distance_mi"):
            continue
        key, what, unit = spec
        value = round(a["distance_mi"] * (METRES_PER_MILE if unit == "m" else 1), 0 if unit == "m" else 1)
        if value > (bests.get(key) or {}).get("value", 0):
            iso = (a.get("start") or a.get("date"))[:10]
            bests[key] = {"value": value, "date": iso}
            if counting:
                events.append({"date": iso, "kind": "record", "xp": XP_RECORD,
                               "text": f"New {what}: {value:g} {unit}", "record": key})
    return events, bests


_MEASURES = [
    (re.compile(r"long(?:est)? run\D*?([\d.]+)\s*mi", re.I), lambda m, s: s["bests"].get("run_mi", {}).get("value", 0) >= float(m[1])),
    (re.compile(r"long(?:est)? ride\D*?([\d.]+)\s*mi", re.I), lambda m, s: s["bests"].get("ride_mi", {}).get("value", 0) >= float(m[1])),
    (re.compile(r"swim\D*?([\d.]+)\s*m\b", re.I), lambda m, s: s["bests"].get("swim_m", {}).get("value", 0) >= float(m[1])),
    (re.compile(r"(\d+)\s*weeks?\s*(?:over|of|at)\s*([\d.]+)\s*mi", re.I),
     lambda m, s: len(s["run_weeks"]) >= int(m[1]) and all(w >= float(m[2]) for w in s["run_weeks"][-int(m[1]):])),
]


def measurable(measure: str) -> bool:
    return any(p.search(measure or "") for p, _ in _MEASURES)


def met(measure: str, standing: dict) -> bool:
    """Whether `standing` ({bests, run_weeks}) meets a milestone's Measure.
    A measure this cannot read is never met here: it is earned by hand."""
    for pattern, test in _MEASURES:
        m = pattern.search(measure or "")
        if m:
            return test(m, standing)
    return False


# ---------------------------------------------------------------------------
# The level
# ---------------------------------------------------------------------------

def level_for(total: int) -> dict:
    """Level 1 at 0 XP; level n to n+1 takes LEVEL_BASE + LEVEL_STEP * n."""
    level, left = 1, max(0, total)
    while left >= LEVEL_BASE + LEVEL_STEP * level:
        left -= LEVEL_BASE + LEVEL_STEP * level
        level += 1
    need = LEVEL_BASE + LEVEL_STEP * level
    return {"level": level, "xp": max(0, total), "into_level": left, "to_next": need - left, "level_size": need}
