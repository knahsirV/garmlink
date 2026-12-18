"""Ease one run: the plan, its log, and the workout on the watch.

For a day recovery says to keep easy. The rule is `plan_edit.ease`, fixed and
tested, so nothing written here comes from a model. Like `changes.py`, a preview
writes nothing and returns a token over everything it read, and the writes go in
an order where a failure leaves the run on the watch twice at worst, never not
at all.
"""

from __future__ import annotations

import hashlib
import json
import re

import httpx
from fastmcp import Context, FastMCP

from ..deps import get_garmin
from ..logs import safe_error
from ..plan_edit import EditError, add_log_row, ease
from ..schedule import calendar_entry, compare, easy_hr_cap, planned_session
from ..workout_builder import WorkoutBuildError, build_workout
from . import today as clock
from .changes import MAX_REASON, _calendar, _day
from .plan import PlanError, has_write_token, load_plan, write_plan_parts

mcp = FastMCP("ease")

METRES_PER_MILE = 1609.34
# The bottom of the heart rate range. Low enough that the watch never asks for
# more effort, so the range works as a ceiling only.
HR_FLOOR = 90


def _workout(eased: dict, cap: int | None) -> dict:
    step = {"type": "interval", "distance_meters": round(eased["distance_mi"] * METRES_PER_MILE)}
    if cap:
        step |= {"target_type": "heart_rate_zone", "target_value": [HR_FLOOR, cap]}
    return build_workout("running", f"Easy {eased['distance_mi']:g}mi (eased)", [step])


async def _prepare(client, date_str: str, session: str, reason: str) -> dict:
    """Everything easing would do. Reads only."""
    if not has_write_token():
        raise EditError("The plan is readable but not writable on this server, so nothing can be changed.")
    today = clock._today()
    day = _day(date_str, "date_str")
    if day < today:
        raise EditError("Only today and later can be changed. Past days are a record.")
    reason = re.sub(r"[\s|]+", " ", reason).strip()
    if len(reason) > MAX_REASON:
        raise EditError(f"Keep the reason under {MAX_REASON} characters.")

    plan = await load_plan(fresh=True)
    block = plan["parts"][0]
    old = block["markdown"]
    new, part, days, eased = ease(old, day, session)

    if day == today:
        done = compare({day: planned_session(old, day)},
                       await clock._activities(client, day, day), today=today, cap=None)
        if any(s["planned"] == part["session"] and s["status"] == "done" for s in done["sessions"]):
            raise EditError(f"{part['session']} is already done today.")

    cap = easy_hr_cap(plan["markdown"])
    try:
        workout = _workout(eased, cap)
    except WorkoutBuildError as exc:
        raise EditError(f"The eased workout could not be built: {exc}") from None
    here = await _calendar(client, day)
    entry = calendar_entry(part, here)
    when = f"{day:%a %b} {day.day}"
    watch = f"Easy {eased['distance_mi']:g} mi" + (f", heart rate alert above {cap}" if cap else "")
    garmin = (f"\"{entry['title']}\" comes off {when} and {watch} goes on. The old workout stays saved."
              if entry else f"{watch} goes on the Garmin calendar on {when}.")

    change = f"{part['session']} on {when} eased to {eased['session']}"
    log = next((p for p in plan["parts"][1:] if add_log_row(p["markdown"], today, change, reason)), None)
    warnings = [] if cap else ["The plan has no easy-running heart rate cap, so the watch will not alert on heart rate."]
    if log is None:
        warnings.append("The plan has no change log, so this will not be logged.")
    others = [c for c in here if c is not entry and c["sport"] == "running"]
    if others:
        warnings.append("Garmin also has " + ", ".join(f"\"{c['title']}\"" for c in others)
                        + f" on {when}. It stays there.")

    seen = ["ease", date_str, session, reason, today.isoformat(),
            [p["sha"] for p in plan["parts"]], here]
    return {
        "view": {
            "change": change,
            "was": part["session"],
            "now": eased["session"],
            "distance_mi": eased["distance_mi"],
            "was_mi": eased["was_mi"],
            "hr_cap": cap,
            "watch": watch,
            "had_on_watch": entry["title"] if entry else None,
            "plan": days,
            "garmin": garmin,
            "log": {"change": change, "reason": reason or "Not given"} if log else None,
            "warnings": warnings,
            "token": hashlib.sha256(json.dumps(seen).encode()).hexdigest()[:12],
        },
        "block": block, "new": new, "log": log, "today": today, "reason": reason,
        "day": day, "entry": entry, "workout": workout,
    }


@mcp.tool(annotations={"readOnlyHint": True})
async def preview_eased_run(ctx: Context, date_str: str, session: str = "", reason: str = "") -> dict:
    """
    What easing one planned run would change, in the plan and on the watch.
    Writes nothing. Use when recovery says to keep it easy and the athlete wants
    the run made easier rather than moved or skipped.

    The rule is fixed: an easy run at 80% of the planned distance, to the half
    mile and at least 1.5 miles, with a heart rate alert above the plan's easy
    cap. Races are not eased.

    Args:
        date_str: The day of the run, YYYY-MM-DD. Today or later.
        session: Which session, when the day has more than one.
        reason: Why, in a few words. It goes in the plan's log.

    Report every item in `warnings`. `token` is what apply_eased_run needs.
    """
    try:
        return (await _prepare(get_garmin(ctx), date_str, session, reason))["view"]
    except (EditError, PlanError) as exc:
        return {"error": str(exc)}
    except httpx.HTTPError as exc:
        return {"error": f"Could not read the plan: {exc}"}


@mcp.tool(annotations={"destructiveHint": True, "idempotentHint": False})
async def apply_eased_run(ctx: Context, date_str: str, token: str, session: str = "", reason: str = "") -> dict:
    """
    Ease one planned run: writes the plan, its log and the Garmin calendar. Only
    after the athlete has seen preview_eased_run and said yes.

    Takes the same arguments as the preview, plus its `token`. If the plan or the
    calendar changed since, nothing is written and the new preview comes back.

    `status` is 'done', or 'partly done' with `unfinished` saying what is left.
    """
    client = get_garmin(ctx)
    try:
        p = await _prepare(client, date_str, session, reason)
    except (EditError, PlanError) as exc:
        return {"error": str(exc)}
    except httpx.HTTPError as exc:
        return {"error": f"Could not read the plan: {exc}"}
    view, entry, day = p["view"], p["entry"], p["day"]
    if token != view["token"]:
        return {"error": "This is not what was previewed: the request, the plan or the "
                "calendar is different now. Nothing was changed.", "preview": view}

    # 1. The eased workout, saved and on the calendar, before anything comes off.
    try:
        saved = await client.call("upload_workout", p["workout"], cache=False)
        workout_id = saved["workoutId"]
    except Exception as exc:  # noqa: BLE001
        return {"error": f"Garmin did not save the eased workout ({safe_error(exc)}). Nothing was changed."}
    finally:
        client.invalidate("get_workouts")
    try:
        await client.call("schedule_workout", workout_id, day.isoformat(), cache=False)
    except Exception as exc:  # noqa: BLE001
        return {"error": f"Garmin did not put the eased workout on {day.isoformat()} "
                f"({safe_error(exc)}). The plan was not changed; the eased workout is saved in your Garmin workouts."}
    finally:
        client.invalidate("get_scheduled_workouts")

    # 2. The plan and its log line, refused if either moved since the preview.
    writes = [{"path": p["block"]["path"], "markdown": p["new"], "base_sha": p["block"]["sha"]}]
    if p["log"]:
        writes.append({
            "path": p["log"]["path"], "base_sha": p["log"]["sha"],
            "markdown": add_log_row(p["log"]["markdown"], p["today"], view["change"], p["reason"]),
        })
    written = await write_plan_parts(writes, f"plan: {view['change']}")
    if "error" in written:
        out = {"error": f"The plan was not changed: {written['error']}"}
        if not await _undo(client, workout_id, day):
            out["unfinished"] = [f"The eased workout was added to Garmin on {day.isoformat()} and could not be taken off again."]
        return out

    # 3. The old workout comes off. If it fails, both are on the watch: say so.
    unfinished = []
    if entry:
        try:
            await client.call("unschedule_workout", entry["scheduled_workout_id"], cache=False)
        except Exception as exc:  # noqa: BLE001
            unfinished.append(f"\"{entry['title']}\" is still on Garmin on {day.isoformat()} "
                              f"beside the eased run: {safe_error(exc)}")
        finally:
            client.invalidate("get_scheduled_workouts")
    unfinished += [f"The change was not logged: {u}" for u in written.get("unfinished", [])]

    out = {"status": "partly done" if unfinished else "done", "change": view["change"],
           "now": view["now"], "watch": view["watch"], "plan": view["plan"], "garmin": view["garmin"]}
    if unfinished:
        out["unfinished"] = unfinished
    return out


async def _undo(client, workout_id, day) -> bool:
    """Take the eased workout back off the calendar. The saved workout stays."""
    try:
        new = next(c for c in await _calendar(client, day) if c["workout_id"] == workout_id)
        await client.call("unschedule_workout", new["scheduled_workout_id"], cache=False)
        return True
    except Exception:  # noqa: BLE001
        return False
    finally:
        client.invalidate("get_scheduled_workouts")
