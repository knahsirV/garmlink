"""Pain check-ins: where it hurts and how much, as the athlete reported it.

Pain is not in Garmin's data. The Training today artifact asks after a session
and again the next morning, and a chat can log one when the athlete mentions
pain. A check-in is the only record of how the body feels, so it is kept here,
and `get_today` reads the last few days of them into the call: see `pain_call`.

A record holds the date it is about, the moment (after a session, or the next
morning), whether there was pain, and if so where, which side and how bad on a
0-10 scale, plus an optional short note and the activity it follows. A "no pain"
check-in is a record too: it says the athlete looked.

The collection is `pain_checkins`, in the service's own Firestore, separate from
the plan and from the saved run analyses. Storage goes through `CheckinStore`, so
tests run against `MemoryCheckinStore` and never reach Firestore. Every argument
but the date and moment is opaque in the log (`logs._OPAQUE_ARGS`).
"""

from __future__ import annotations

import os
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Protocol

from fastmcp import FastMCP

mcp = FastMCP("checkins")

COLLECTION = "pain_checkins"
MOMENTS = ("after", "morning")
PLACES = ("foot", "ankle", "calf", "shin", "knee", "hip", "back", "other")
SIDES = ("left", "right", "both")
MAX_NOTE_CHARS = 300
MAX_DAYS = 60

# The rule's thresholds, on the 0-10 scale the artifact's worded slider sets.
PAIN_EASY = 4  # "Bothers me while running": the next call turns easy
PAIN_REST = 7  # past this, the next call is rest
LOOKBACK_DAYS = 2  # get_today reads check-ins from this many days back to today


class CheckinStore(Protocol):
    async def create(self, doc_id: str, data: dict) -> None:
        """Write a new record. Never overwrites."""

    async def between(self, first: str, last: str) -> list[dict]:
        """Records whose `checkin_date` falls in [first, last], newest first, each with its `id`."""


class MemoryCheckinStore:
    """A dict standing in for Firestore."""

    def __init__(self) -> None:
        self.docs: dict[str, dict] = {}

    async def create(self, doc_id, data):
        if doc_id in self.docs:
            raise ValueError(f"{doc_id} already exists")
        self.docs[doc_id] = dict(data)

    async def between(self, first, last):
        hits = [{"id": k, **v} for k, v in self.docs.items() if first <= v["checkin_date"] <= last]
        return sorted(hits, key=lambda r: (r["checkin_date"], r["created"]), reverse=True)


class FirestoreCheckinStore:
    """The production store. Same credentials as the plan: the runtime service account."""

    def __init__(self, client=None) -> None:
        if client is None:
            from google.cloud import firestore

            client = firestore.AsyncClient(project=os.getenv("GCP_PROJECT") or None)
        self._client = client

    async def create(self, doc_id, data):
        await self._client.collection(COLLECTION).document(doc_id).create(data)

    async def between(self, first, last):
        from google.cloud.firestore_v1.base_query import FieldFilter

        # One field filtered and ordered: Firestore needs no composite index.
        query = (
            self._client.collection(COLLECTION)
            .where(filter=FieldFilter("checkin_date", ">=", first))
            .where(filter=FieldFilter("checkin_date", "<=", last))
        )
        hits = [{"id": snap.id, **snap.to_dict()} async for snap in query.stream()]
        return sorted(hits, key=lambda r: (r["checkin_date"], r["created"]), reverse=True)


_store: CheckinStore | None = None


def set_checkin_store(store: CheckinStore | None) -> None:
    """Tests inject a MemoryCheckinStore here; production builds the Firestore one lazily."""
    global _store
    _store = store


def checkin_store() -> CheckinStore:
    global _store
    if _store is None:
        _store = FirestoreCheckinStore()
    return _store


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def compact(record: dict) -> dict:
    """A record without its storage fields or empty values."""
    return {k: v for k, v in record.items() if v is not None and k != "created"}


def _spot(r: dict) -> str:
    return r["where"] + (f" ({r['side']})" if r.get("side") else "")


def _same_spot(a: dict, b: dict) -> bool:
    if a["where"] != b["where"]:
        return False
    sides = {a.get("side"), b.get("side")}
    return len(sides) == 1 or "both" in sides or None in sides


def pain_call(checkins: list[dict], day: date) -> dict | None:
    """What the recent check-ins say about `day`'s call. Pure.

    A report of PAIN_EASY or more, dated the day before or the day itself, makes
    the call easy; PAIN_REST or more makes it rest. Pain in the same spot on two
    days running, the later of them yesterday or today, makes it easy at any
    level. Returns None when no check-in changes the call.
    """
    hurt = [c for c in checkins if c.get("pain") and c.get("where")]
    recent = {(day - timedelta(days=i)).isoformat() for i in (0, 1)}
    reasons: list[str] = []
    worst = None

    for c in hurt:
        if c["checkin_date"] in recent and c.get("level", 0) >= PAIN_EASY:
            when = "today" if c["checkin_date"] == day.isoformat() else "yesterday"
            reasons.append(f"Pain check-in {when}: {_spot(c)} at {c['level']} out of 10.")
            level = "rest" if c["level"] >= PAIN_REST else "easy"
            worst = "rest" if "rest" in (worst, level) else level

    for c in hurt:
        if c["checkin_date"] not in recent:
            continue
        before = (date.fromisoformat(c["checkin_date"]) - timedelta(days=1)).isoformat()
        if any(o["checkin_date"] == before and _same_spot(o, c) for o in hurt):
            reasons.append(f"Pain in the {_spot(c)} two days running.")
            worst = worst or "easy"
            break

    if worst is None:
        return None
    return {"recommendation": worst, "reasons": list(dict.fromkeys(reasons))}


async def recent_checkins(day: date) -> list[dict]:
    """The check-ins get_today reads: LOOKBACK_DAYS before `day` through `day`."""
    first = (day - timedelta(days=LOOKBACK_DAYS)).isoformat()
    return await checkin_store().between(first, day.isoformat())


@mcp.tool()
async def save_pain_checkin(
    checkin_date: str,
    moment: str,
    pain: bool,
    where: str | None = None,
    side: str | None = None,
    level: int | None = None,
    activity_id: int | None = None,
    note: str | None = None,
) -> dict:
    """
    Log one pain check-in, as the athlete reported it. Call once per check-in;
    never retry a failed save. Log one when the athlete mentions pain in a chat,
    after asking where and how bad: get_today reads the last few days of check-ins
    into the call, and a report of 4 or more out of 10, or the same spot two days
    running, turns it easy (7 or more, rest). "No pain" is worth logging too.

    Args:
        checkin_date: The local date the check-in is about, YYYY-MM-DD.
        moment: "after" (after a session) or "morning" (the next morning).
        pain: Whether there is any pain.
        where: With pain: foot, ankle, calf, shin, knee, hip, back or other.
        side: With pain, when it applies: left, right or both.
        level: With pain: how bad, 1 (barely there) to 10 (can't run on it).
        activity_id: The Garmin activity an "after" check-in follows, if known.
        note: An optional short note in the athlete's words.
    """
    try:
        date.fromisoformat(checkin_date)
        if moment not in MOMENTS:
            raise ValueError(f"moment must be one of {', '.join(MOMENTS)}, not {moment!r}.")
        if pain:
            if where not in PLACES:
                raise ValueError(f"where must be one of {', '.join(PLACES)}.")
            if side is not None and side not in SIDES:
                raise ValueError(f"side must be one of {', '.join(SIDES)}.")
            if level is None or not 1 <= int(level) <= 10:
                raise ValueError("level must be 1 to 10 when there is pain.")
        elif where or side or level:
            raise ValueError("A check-in with no pain has no where, side or level.")
        if note is not None:
            note = note.strip() or None
            if note and len(note) > MAX_NOTE_CHARS:
                raise ValueError(f"The note is {len(note)} characters; keep it under {MAX_NOTE_CHARS}.")
    except ValueError as exc:
        return {"error": f"{exc} Nothing was saved."}

    record = {
        "checkin_date": checkin_date,
        "moment": moment,
        "pain": bool(pain),
        "where": where if pain else None,
        "side": side if pain else None,
        "level": int(level) if pain else None,
        "activity_id": int(activity_id) if activity_id is not None else None,
        "note": note,
        "created": _now(),
    }
    doc_id = uuid.uuid4().hex
    try:
        await checkin_store().create(doc_id, record)
    except Exception as exc:  # noqa: BLE001 - reported, not raised, like the plan tools
        return {"error": f"Could not save the check-in: {type(exc).__name__}. Nothing was saved."}
    out = {"id": doc_id, "saved": record["created"]}
    call = pain_call([record], date.fromisoformat(checkin_date) + timedelta(days=1))
    if call:
        out["next_call"] = call["recommendation"]
    return out


@mcp.tool()
async def get_pain_checkins(days: int = 14) -> dict:
    """
    The athlete's pain check-ins over the last `days` days, newest first: the
    date, the moment, whether there was pain, where, which side, how bad (1-10)
    and any note. Read these before judging soreness, a niggle or whether to
    progress; Garmin's data holds nothing about pain.

    Args:
        days: How far back, 1 to 60 (default 14).
    """
    from .today import _today

    days = max(1, min(MAX_DAYS, int(days)))
    last = _today()
    first = last - timedelta(days=days - 1)
    try:
        records = await checkin_store().between(first.isoformat(), last.isoformat())
    except Exception as exc:  # noqa: BLE001
        return {"error": f"Could not read check-ins: {type(exc).__name__}."}
    return {
        "from": first.isoformat(),
        "to": last.isoformat(),
        "checkins": [compact(r) for r in records],
        "note": (
            "Each record is what the athlete reported. Days with no record had no "
            "check-in, which is not the same as no pain."
        ),
    }
