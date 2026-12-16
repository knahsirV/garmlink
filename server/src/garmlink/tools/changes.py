"""Move or skip one planned session: the plan, its log and the Garmin calendar.

Two systems and three writes, with no transaction across them. What stands in for
one is a preview that writes nothing and returns a token over everything it read,
and an order of writes where any failure leaves a session listed twice at worst,
never nowhere.
"""

from __future__ import annotations

import hashlib
import json
import re
from datetime import date

import httpx
from fastmcp import Context, FastMCP

from ..deps import get_garmin
from ..logs import safe_error
from ..plan_edit import EditError, add_log_row, move, rule_warnings, skip
from ..schedule import calendar_entry, calendar_sessions, compare, planned_session
from . import today as clock
from .plan import PlanError, has_write_token, load_plan, write_plan_parts

mcp = FastMCP("changes")

MAX_REASON = 200


async def _calendar(client, day: date) -> list[dict]:
    """Read live: a stale calendar here would unschedule the wrong entry."""
    payload = await client.call("get_scheduled_workouts", day.year, day.month, cache=False)
    return calendar_sessions(payload, day)


def _day(text: str, name: str) -> date:
    try:
        return date.fromisoformat(text)
    except ValueError:
        raise EditError(f"{name} must be a date like 2027-01-05, not {text!r}.") from None


async def _prepare(client, action: str, date_str: str, to_date: str,
                   session: str, reason: str) -> dict:
    """Everything the change would do. Reads only."""
    if action not in ("move", "skip"):
        raise EditError("action must be 'move' or 'skip'.")
    if not has_write_token():
        raise EditError("The plan is readable but not writable on this server, so nothing can be changed.")
    today = clock._today()
    day = _day(date_str, "date_str")
    to = _day(to_date, "to_date") if action == "move" else None
    if day < today or (to and to < today):
        raise EditError("Only today and later can be changed. Past days are a record.")
    # One line, and nothing that could break out of a table cell.
    reason = re.sub(r"[\s|]+", " ", reason).strip()
    if len(reason) > MAX_REASON:
        raise EditError(f"Keep the reason under {MAX_REASON} characters.")

    plan = await load_plan(fresh=True)
    block = plan["parts"][0]
    old = block["markdown"]
    if to:
        new, part, days = move(old, day, to, session)
    else:
        new, part, days = skip(old, day, session)

    if day == today:
        done = compare({day: planned_session(old, day)},
                       await clock._activities(client, day, day), today=today, cap=None)
        if any(s["planned"] == part["session"] and s["status"] == "done" for s in done["sessions"]):
            raise EditError(f"{part['session']} is already done today.")

    here = await _calendar(client, day)
    entry = calendar_entry(part, here)
    there = await _calendar(client, to) if to else []
    # Left by an earlier attempt that stopped halfway: do not add it twice.
    placed = bool(entry) and any(c["workout_id"] == entry["workout_id"] for c in there)
    if not entry:
        garmin = (f"{part['session']} is not on the Garmin calendar on {day:%b} {day.day}, "
                  "so only the plan changes.")
    elif to:
        garmin = f"\"{entry['title']}\" moves to {to:%a %b} {to.day}."
    else:
        garmin = f"\"{entry['title']}\" comes off {day:%a %b} {day.day}. The saved workout is kept."

    change = (f"{part['session']} moved from {day:%a %b} {day.day} to {to:%a %b} {to.day}"
              if to else f"{part['session']} on {day:%a %b} {day.day} skipped")
    log = next((p for p in plan["parts"][1:] if add_log_row(p["markdown"], today, change, reason)), None)

    warnings = rule_warnings(old, new, to, part) if to else []
    if to and there and not placed:
        warnings.append("Garmin already has " + ", ".join(f"\"{c['title']}\"" for c in there) + " that day.")
    # Titles are free text, so a miss may be the right workout under another name.
    others = [] if entry else [c for c in here if not any(
        calendar_entry(p, [c]) for p in planned_session(old, day)["parts"])]
    if others:
        warnings.append("Garmin has " + ", ".join(f"\"{c['title']}\"" for c in others)
                        + f" on {day:%b} {day.day}, which does not match {part['session']} by name. It stays there.")
    if log is None:
        warnings.append("The plan has no change log, so this will not be logged.")

    seen = [action, date_str, to_date, session, reason, today.isoformat(),
            [p["sha"] for p in plan["parts"]], here, there]
    return {
        "view": {
            "change": change,
            "plan": days,
            "garmin": garmin,
            "log": {"change": change, "reason": reason or "Not given"} if log else None,
            "warnings": warnings,
            "token": hashlib.sha256(json.dumps(seen).encode()).hexdigest()[:12],
        },
        "block": block, "new": new, "log": log, "today": today, "reason": reason,
        "day": day, "to": to, "entry": entry, "placed": placed,
    }


@mcp.tool(annotations={"readOnlyHint": True})
async def preview_session_change(
    ctx: Context, action: str, date_str: str, to_date: str = "",
    session: str = "", reason: str = "",
) -> dict:
    """
    What moving or skipping one planned session would change, in the plan and on
    the Garmin calendar. Writes nothing. Use when the user wants to move, swap the
    day of, postpone or skip a session, then show the result and wait for a yes.

    Args:
        action: 'move' or 'skip'.
        date_str: The day the session is planned for, YYYY-MM-DD. Today or later.
        to_date: The new day, YYYY-MM-DD. Only for 'move'.
        session: Which session, when the day has more than one.
        reason: Why, in a few words. It goes in the plan's log, which may be shared, so never
                include health details the user has not asked to publish.

    Report every item in `warnings`. `token` is what apply_session_change needs.
    """
    try:
        return (await _prepare(get_garmin(ctx), action, date_str, to_date, session, reason))["view"]
    except (EditError, PlanError) as exc:
        return {"error": str(exc)}
    except httpx.HTTPError as exc:
        return {"error": f"Could not read the plan: {exc}"}


@mcp.tool(annotations={"destructiveHint": True, "idempotentHint": False})
async def apply_session_change(
    ctx: Context, action: str, date_str: str, token: str, to_date: str = "",
    session: str = "", reason: str = "",
) -> dict:
    """
    Move or skip one planned session: writes the plan, its log and the Garmin
    calendar. Only after the user has seen preview_session_change and said yes.

    Takes the same arguments as the preview, plus its `token`. If the plan or the
    calendar changed since, nothing is written and the new preview comes back.

    `status` is 'done', or 'partly done' with `unfinished` saying what is left.
    """
    client = get_garmin(ctx)
    try:
        p = await _prepare(client, action, date_str, to_date, session, reason)
    except (EditError, PlanError) as exc:
        return {"error": str(exc)}
    except httpx.HTTPError as exc:
        return {"error": f"Could not read the plan: {exc}"}
    view, entry, to = p["view"], p["entry"], p["to"]
    if token != view["token"]:
        return {"error": "This is not what was previewed: the request, the plan or the "
                "calendar is different now. Nothing was changed.", "preview": view}

    # 1. The new calendar entry, before anything is taken away.
    added = False
    if entry and to and not p["placed"]:
        try:
            await client.call("schedule_workout", entry["workout_id"], to.isoformat(), cache=False)
        except Exception as exc:  # noqa: BLE001
            return {"error": f"Garmin did not accept the new date ({safe_error(exc)}). The plan was not changed."}
        finally:
            client.invalidate("get_scheduled_workouts")
        added = True

    # 2. The plan and its log line, refused if either moved since the preview.
    #    On Firestore the two are one transaction; on GitHub, two commits.
    writes = [{"path": p["block"]["path"], "markdown": p["new"], "base_sha": p["block"]["sha"]}]
    if p["log"]:
        writes.append({
            "path": p["log"]["path"], "base_sha": p["log"]["sha"],
            "markdown": add_log_row(p["log"]["markdown"], p["today"], view["change"], p["reason"]),
        })
    written = await write_plan_parts(writes, f"plan: {view['change']}")
    if "error" in written:
        out = {"error": f"The plan was not changed: {written['error']}"}
        if added and not await _undo(client, entry, to):
            out["unfinished"] = [f"\"{entry['title']}\" was added to Garmin on {to.isoformat()} and could not be taken off again."]
        return out

    # 3. The rest leaves the plan right even if it fails, so report and go on.
    unfinished = []
    if entry:
        try:
            await client.call("unschedule_workout", entry["scheduled_workout_id"], cache=False)
        except Exception as exc:  # noqa: BLE001
            unfinished.append(f"\"{entry['title']}\" is still on Garmin on {p['day'].isoformat()} "
                              f"(calendar entry {entry['scheduled_workout_id']}): {safe_error(exc)}")
        finally:
            client.invalidate("get_scheduled_workouts")
    unfinished += [f"The change was not logged: {u}" for u in written.get("unfinished", [])]

    out = {"status": "partly done" if unfinished else "done", "change": view["change"],
           "plan": view["plan"], "garmin": view["garmin"]}
    if written.get("commit_url"):
        out["commit_url"] = written["commit_url"]
    if unfinished:
        out["unfinished"] = unfinished
    return out


async def _undo(client, entry: dict, to: date) -> bool:
    """Take back the calendar entry step 1 added. It did not exist in the preview."""
    try:
        new = next(c for c in await _calendar(client, to) if c["workout_id"] == entry["workout_id"])
        await client.call("unschedule_workout", new["scheduled_workout_id"], cache=False)
        return True
    except Exception:  # noqa: BLE001
        return False
    finally:
        client.invalidate("get_scheduled_workouts")
