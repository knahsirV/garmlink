"""Today's session in one call, and planned against done.

Both join three sources that otherwise take five calls and a careful reader: the
plan document, the Garmin calendar, and what Garmin recorded. The reading and
matching live in `schedule.py`.
"""

from __future__ import annotations

import asyncio
import os
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import httpx
from fastmcp import Context, FastMCP

from ..cache import ACTIVITY_TTL
from ..deps import get_garmin
from ..schedule import (
    block_info,
    calendar_sessions,
    compare,
    conflicts,
    easy_hr_cap,
    planned_session,
)
from ..sports import self_report, summarize_activity
from .insights import recovery_for
from .checkins import compact, pain_call, recent_checkins
from .plan import PlanError, load_plan, planned_as_of

mcp = FastMCP("today")

MAX_REVIEW_DAYS = 28


def _zone() -> ZoneInfo:
    """Cloud Run's clock is UTC, where an evening in New York is tomorrow."""
    return ZoneInfo(os.getenv("ATHLETE_TIMEZONE", "America/New_York"))


def _today() -> date:
    return datetime.now(_zone()).date()


def _resolve(date_str: str) -> date:
    return date.fromisoformat(date_str) if date_str else _today()


async def _activities(client, start: date, end: date) -> list[dict]:
    raw = await client.call(
        "get_activities_by_date", start.isoformat(), end.isoformat(), ttl=ACTIVITY_TTL
    )
    found = [summarize_activity(a) for a in (raw or [])]
    return sorted((a for a in found if a.get("start")), key=lambda a: a["start"])


async def _with_self_report(client, activities: list[dict], day: date) -> list[dict]:
    """Add the watch's feel and effort answers to the day's activities.

    The activity list leaves them out, so each of the day's activities costs one
    details call (usually one or two). A failed call leaves that activity as it
    was: the answers are worth having, never worth failing get_today over.
    """
    key = day.isoformat()
    todays = [a for a in activities if (a.get("start") or "")[:10] == key and a.get("activity_id")]
    details = await asyncio.gather(
        *(client.call("get_activity", a["activity_id"], ttl=ACTIVITY_TTL) for a in todays),
        return_exceptions=True,
    )
    for activity, found in zip(todays, details):
        if isinstance(found, dict):
            activity.update(self_report(found))
    return activities


async def _review(
    start: date, end: date, today: date, plan: dict, activities: list[dict]
) -> dict:
    """Planned against done, each past day judged by the plan it had."""
    days = [start + timedelta(days=i) for i in range((end - start).days + 1)]
    past = [d for d in days if d < today]
    current = plan["parts"][0]["markdown"]
    note = None
    try:
        before = await planned_as_of(past, _zone(), current)
    except (PlanError, httpx.HTTPError) as exc:
        before = {d: planned_session(current, d) for d in past}
        note = (
            f"Plan history was unavailable ({exc}), so past days are judged by "
            "today's plan, which may not be what was planned at the time."
        )
    plans = {d: before[d] if d in before else planned_session(current, d) for d in days}
    result = compare(plans, activities, today=today, cap=easy_hr_cap(plan["markdown"]))
    if note:
        result["warning"] = note
    return result


SEVERITY = ("unknown", "normal", "easy", "rest")


def with_pain(recovery: dict, pain: dict | None) -> dict:
    """The recovery call, made no lighter than what the pain check-ins say."""
    if pain is None:
        return recovery
    out = dict(recovery)
    have = out.get("recommendation", "unknown")
    if SEVERITY.index(pain["recommendation"]) > SEVERITY.index(have):
        out["recommendation"] = pain["recommendation"]
    kept = [r for r in out.get("reasons", []) if not r.startswith("No sustained")]
    out["reasons"] = pain["reasons"] + kept
    return out


@mcp.tool()
async def get_today(ctx: Context, date_str: str = "") -> dict:
    """
    Today's planned session, recovery, the last few days, and anything that
    disagrees. Use first when the user asks what to do today, whether to train,
    or how the plan looks right now.

    Args:
        date_str: Date in YYYY-MM-DD format. Leave empty for today; pass it when
                  the user is in another time zone or asks about a different day.

    `conflicts` lists where the plan, the Garmin calendar and recovery disagree:
    report each one. `planned` is null when the plan does not cover the day,
    which is not a rest day. `checkins` are the athlete's pain check-ins from
    the last few days; a report of 4 or more out of 10, or the same spot two
    days running, has already turned `recovery` easy (7 or more, rest), with the
    reason first. Nothing here knows about illness.
    Today's finished activities carry `feel`, `effort` (1-10) and `effort_label`
    when the athlete answered the watch's questions; read effort against the
    session's intent (an easy run rated hard is a fatigue signal).
    """
    client = get_garmin(ctx)
    day = _resolve(date_str)
    try:
        plan = await load_plan()
    except (PlanError, httpx.HTTPError) as exc:
        return {"error": f"Could not read the plan: {exc}"}

    start = day - timedelta(days=3)
    recovery, activities, calendar, checkins = await asyncio.gather(
        recovery_for(client, day.isoformat()),
        _activities(client, start, day),
        client.call("get_scheduled_workouts", day.year, day.month, ttl=ACTIVITY_TTL),
        recent_checkins(day),
        return_exceptions=True,
    )
    failed = [
        name for name, value in
        (("recovery", recovery), ("activities", activities), ("calendar", calendar))
        if isinstance(value, BaseException)
    ]
    if len(failed) == 3:
        raise recovery

    markdown = plan["markdown"]
    planned = planned_session(markdown, day)
    tomorrow = planned_session(markdown, day + timedelta(days=1))
    if isinstance(recovery, BaseException):
        recovery = {"recommendation": "unknown"}
    if isinstance(checkins, BaseException):
        failed.append("checkins")
        checkins = None
    else:
        recovery = with_pain(recovery, pain_call(checkins, day))
    on_calendar = (
        None if isinstance(calendar, BaseException) else calendar_sessions(calendar, day)
    )

    out: dict = {
        "date": day.isoformat(),
        "weekday": day.strftime("%A"),
        "block": block_info(markdown),
        "planned": planned,
    }
    done: list[str] = []
    if isinstance(activities, BaseException):
        out["last_3_days"] = None
    else:
        # The real date, not `day`: looking ahead, the days between are still to
        # do, not missed.
        activities = await _with_self_report(client, activities, day)
        review = await _review(start, day, _today(), plan, activities)
        today_key = day.isoformat()
        todays = [s for s in review["sessions"] if s["date"] == today_key]
        done = [s["planned"] for s in todays if s["status"] in ("done", "moved")]
        out["done_today"] = [s for s in todays if s["planned"] in done] + [
            a for a in review["unplanned"] if a["date"] == today_key
        ]
        out["last_3_days"] = {
            "sessions": [s for s in review["sessions"] if s["date"] != today_key],
            "unplanned": [a for a in review["unplanned"] if a["date"] != today_key],
        }
        if "warning" in review:
            out["warning"] = review["warning"]
    out["recovery"] = {
        k: recovery[k]
        for k in ("recommendation", "reasons", "progression", "sleep",
                  "hrv", "readiness_this_morning")
        if k in recovery
    }
    out["checkins"] = None if checkins is None else [compact(c) for c in checkins]
    out["garmin_calendar"] = (
        None if on_calendar is None else [c["title"] for c in on_calendar]
    )
    out["conflicts"] = conflicts(planned, on_calendar, recovery, done=done)
    out["tomorrow"] = tomorrow["session"] if tomorrow else None
    if failed:
        out["failed"] = failed
    return out


@mcp.tool()
async def get_plan_vs_actual(ctx: Context, days: int = 7, end_date: str = "") -> dict:
    """
    Every planned session in a window against what Garmin recorded: done, moved,
    missed, or an optional one skipped. Use when the user asks how their week or
    a run went against the plan, and before changing the plan.

    Args:
        days: How many days to cover, ending at end_date. Default 7, at most 28.
        end_date: Last day in YYYY-MM-DD format. Leave empty for today.

    Each past day is judged by the plan as it stood that day, not as it reads now.
    `flags` marks a run that went over or under its distance, or an easy run that
    was not easy. `followed_workout` false means the run was started without the
    saved workout, so the watch gave no alerts. Only core sessions count toward
    `core_done` and `core_due`.
    """
    client = get_garmin(ctx)
    today = _today()
    end = _resolve(end_date)
    days = max(1, min(days, MAX_REVIEW_DAYS))
    start = end - timedelta(days=days - 1)
    try:
        plan = await load_plan()
    except (PlanError, httpx.HTTPError) as exc:
        return {"error": f"Could not read the plan: {exc}"}
    activities = await _activities(client, start, min(end, today))
    review = await _review(start, end, today, plan, activities)
    return {
        "window": {"start": start.isoformat(), "end": end.isoformat()},
        **review,
        "note": (
            "Missed sessions mean the week was too big or badly placed, not that "
            "the plan needs more. A day listed in days_without_a_plan had nothing "
            "written for it, so it is neither rest nor a miss."
        ),
    }
