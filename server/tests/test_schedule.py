"""What the plan says for a day, and whether it was done.

Runs standalone (`python tests/test_schedule.py`) or under pytest. Offline: the
plan's GitHub calls and Garmin are both faked. Fixtures carry invented numbers.
"""

from __future__ import annotations

import asyncio
import base64
import json
import os
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

# These tests drive the GitHub backend through mocked HTTP. Firestore is the
# default backend, so without this they would reach the live database with
# whatever Google credentials this machine holds.
os.environ["PLAN_BACKEND"] = "github"

from fastmcp import Client  # noqa: E402

import garmlink.deps as deps  # noqa: E402
import garmlink.tools.plan as plan_tool  # noqa: E402
import garmlink.tools.today as today_tool  # noqa: E402
import garmlink.tools.checkins as checkins_tool  # noqa: E402
from garmlink.schedule import (  # noqa: E402
    block_info,
    calendar_sessions,
    compare,
    conflicts,
    easy_hr_cap,
    planned_session,
)

PLAN = """# Plan

## Current Block: Build (Dec 15 – Feb 14)

### Rules

- Three runs a week

### Dated Sessions

| Date | Session |
|---|---|
| Dec 15 | Strength: Posterior Chain (no run) |
| Dec 20 – Jan 2 | Off |
| Jan 3 | Run: Easy 2mi (optional) |

### Weekly Template (from Jan 4)

| Day | Session |
|---|---|
| Monday | Rest |
| Tuesday | Run: Quality |
| Wednesday | Strength: Anterior Chain |
| Thursday | Run: Easy |
| Friday | Run: Easy → Strength: Upper Body (optional) |
| Sunday | Run: Long |

### Run Progression

| Week | Date | Distance | Quality | Easy | Note |
|---|---|---|---|---|---|
| 1 | Jan 10 | 5 | 3 | 2 | |
| 2 | Jan 17 | 6 | 3.5 | 2.5 | |

**Run: Quality** — warm up first
- Week 1: ONE
- Weeks 2–3, build: TWO
- Always

## Training Zones

| Zone | Range | Garmin name | Use |
|---|---|---|---|
| Z1 | up to 120bpm | Warm Up | Recovery jogs |
| Z2 | 121–140bpm | Easy | All easy running |
"""


def _run(day, miles, hr=130, zones=(5, 20, 5, 0, 0), **extra):
    return {"activity_id": 1, "start": f"{day} 07:00:00", "sport": "running",
            "name": "City Running", "distance_mi": miles, "avg_hr": hr,
            "hr_zone_min": dict(zip(("z1", "z2", "z3", "z4", "z5"), zones)), **extra}


def _lift(day, name):
    return {"activity_id": 2, "start": f"{day} 18:00:00", "sport": "strength",
            "name": name, "workout_id": 9}


def _review(days, activities, today):
    return compare({d: planned_session(PLAN, d) for d in days}, activities,
                   today=today, cap=140)


# --- Reading the plan ---------------------------------------------------------

def test_a_dated_row_wins_and_a_range_crosses_the_new_year():
    for day in (date(2026, 12, 20), date(2026, 12, 29), date(2027, 1, 2)):
        assert planned_session(PLAN, day) == {
            "session": "Off", "source": "dated", "parts": []}, day


def test_a_template_with_a_start_date_is_silent_before_it():
    """Dec 16 is a Wednesday, but the template does not start until Jan 4."""
    assert planned_session(PLAN, date(2026, 12, 16)) is None
    assert planned_session(PLAN, date(2027, 1, 6))["source"] == "weekly template"


def test_no_run_in_the_text_does_not_make_a_lift_a_run():
    part = planned_session(PLAN, date(2026, 12, 15))["parts"][0]
    assert (part["sport"], part["kind"]) == ("strength", "posterior")


def test_distance_comes_from_the_right_progression_column():
    miles = [planned_session(PLAN, date(2027, 1, d))["parts"][0]["distance_mi"]
             for d in (5, 7, 10, 12, 17)]
    assert miles == [3, 2, 5, 3.5, 6], miles


def test_steps_are_narrowed_to_the_current_week():
    steps = [planned_session(PLAN, date(2027, 1, d))["parts"][0]["steps"]
             for d in (5, 12)]
    assert steps == [["Week 1: ONE", "Always"], ["Weeks 2–3, build: TWO", "Always"]]


def test_older_plan_wording_still_reads():
    old = ("| Date | Session |\n|---|---|\n"
           "| Tue Jan 5 | Easy run 2mi — done: 4.5mi, 10:00/mi |\n")
    part = planned_session(old, date(2027, 1, 5))["parts"][0]
    assert (part["kind"], part["distance_mi"]) == ("easy", 2.0), part


def test_a_plan_with_no_schedule_is_none_not_rest():
    assert planned_session("# Plan\n\nSome prose.\n", date(2027, 1, 5)) is None
    assert easy_hr_cap("# Plan") is None


def test_rules_and_easy_cap_are_read():
    assert block_info(PLAN) == {"title": "Build (Dec 15 – Feb 14)",
                                "rules": ["Three runs a week"]}
    assert easy_hr_cap(PLAN) == 140


# --- Planned against done -----------------------------------------------------

def test_over_distance_and_too_hard_are_both_flagged():
    out = _review([date(2027, 1, 7)],
                  [_run("2027-01-07", 4.0, hr=141, zones=(2, 18, 20, 0, 0))],
                  date(2027, 1, 8))
    flags = out["sessions"][0]["flags"]
    assert "4.0mi against 2mi planned" in flags[0] and "not easy" in flags[1], flags


def test_a_hard_session_is_not_flagged_for_being_hard():
    out = _review([date(2027, 1, 5)],
                  [_run("2027-01-05", 3.0, hr=160, zones=(5, 5, 20, 0, 0))],
                  date(2027, 1, 8))
    assert "flags" not in out["sessions"][0], out


def test_small_overshoot_and_a_brief_climb_are_fine():
    out = _review([date(2027, 1, 7)], [_run("2027-01-07", 2.2)], date(2027, 1, 8))
    assert "flags" not in out["sessions"][0], out


def test_a_session_done_the_next_day_was_moved_not_missed():
    out = _review([date(2027, 1, 6)], [_lift("2027-01-07", "Anterior Chain Strength")],
                  date(2027, 1, 9))
    assert out["sessions"][0]["status"] == "moved", out
    assert (out["core_done"], out["core_due"]) == (1, 1), out


def test_a_different_lift_does_not_stand_in():
    out = _review([date(2027, 1, 6)], [_lift("2027-01-06", "Upper Body Strength")],
                  date(2027, 1, 9))
    assert out["sessions"][0]["status"] == "missed", out
    assert out["unplanned"][0]["name"] == "Upper Body Strength", out


def test_one_run_cannot_count_twice():
    out = _review([date(2027, 1, 5), date(2027, 1, 7)], [_run("2027-01-07", 2.0)],
                  date(2027, 1, 9))
    assert [s["status"] for s in out["sessions"]] == ["missed", "done"], out


def test_skipping_an_optional_session_is_not_a_miss():
    out = _review([date(2027, 1, 8)], [_run("2027-01-08", 2.0)], date(2027, 1, 9))
    assert [s["status"] for s in out["sessions"]] == ["done", "skipped (optional)"]
    assert (out["core_done"], out["core_due"]) == (1, 1), out


def test_today_is_still_to_do():
    out = _review([date(2027, 1, 5)], [], date(2027, 1, 5))
    assert out["sessions"][0]["status"] == "to do" and out["core_due"] == 0, out


# --- Conflicts ----------------------------------------------------------------

def _calendar(title, day="2027-01-05"):
    return {"calendarItems": [
        {"itemType": "workout", "date": day, "title": title, "workoutId": 1, "id": 2},
        {"itemType": "activity", "date": day, "title": "City Running"}]}


def _conflicts(title, recovery=None, day=date(2027, 1, 5)):
    calendar = calendar_sessions(_calendar(title, day.isoformat()), day)
    return conflicts(planned_session(PLAN, day), calendar, recovery or {})


def test_matching_calendar_has_no_conflict():
    assert _conflicts("Quality Run - 3mi") == []


def test_an_easy_run_on_the_watch_for_a_hard_day_is_caught():
    out = _conflicts("Easy Run - 3mi")
    assert len(out) == 2 and "not on the Garmin calendar" in out[0], out


def test_a_different_distance_is_caught():
    assert "5mi" in _conflicts("Quality Run - 5mi")[0]


def test_an_unread_calendar_is_not_an_empty_one():
    assert conflicts(planned_session(PLAN, date(2027, 1, 5)), None, {}) == []


def test_recovery_conflicts():
    out = _conflicts("Quality Run", {"recommendation": "easy"})
    assert "Recovery says easy" in out[0], out
    long_day = date(2027, 1, 10)
    out = _conflicts("Long Run", {"recommendation": "normal", "progression": "HOLD"},
                     long_day)
    assert "hold the long run" in out[0], out


# --- Through the server -------------------------------------------------------

OLD_PLAN = "| Day | Session |\n|---|---|\n| Monday | Run: Easy 3mi |\n"


class _Response:
    def __init__(self, payload, status=200):
        self.status_code, self._payload = status, payload

    def json(self):
        return self._payload


class _GitHub:
    """The plan changed on Jan 5; on Monday Jan 4 it said something else."""
    history = True

    def __init__(self, **_kw):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_exc):
        return False

    async def get(self, url, params=None, headers=None):
        if url.endswith("/commits"):
            if not _GitHub.history:
                return _Response({}, 403)
            return _Response([
                {"sha": "new", "commit": {"committer": {"date": "2027-01-05T15:00:00Z"}}},
                # 8pm on Jan 4 in New York, already Jan 5 in UTC.
                {"sha": "old", "commit": {"committer": {"date": "2027-01-05T01:00:00Z"}}},
            ])
        if not url.endswith("plan.md"):
            return _Response({}, 404)
        text = OLD_PLAN if params["ref"] == "old" else PLAN
        return _Response({"sha": "x",
                          "content": base64.b64encode(text.encode()).decode()})


class _Garmin:
    async def call(self, method, *args, ttl=None, cache=True, **kwargs):
        return {
            "get_activities_by_date": [{
                "activityId": 7, "activityName": "City Running",
                "activityType": {"typeKey": "running"}, "distance": 4828,
                "duration": 1800, "averageHR": 130,
                "startTimeLocal": "2027-01-04 07:00:00"}],
            "get_scheduled_workouts": _calendar("Easy Run - 3mi"),
            "get_sleep_data": {"dailySleepDTO": {"sleepTimeSeconds": 8 * 3600}},
            "get_hrv_data": {"hrvSummary": {"status": "BALANCED"}},
            "get_body_battery": [],
            "get_training_readiness": [{"score": 80, "level": "HIGH"}],
            "get_activity": {"activityId": 7, "summaryDTO": {
                "directWorkoutFeel": 75, "directWorkoutRpe": 30}},
        }[method]

    def invalidate(self, method):
        pass

    def close(self):
        pass


def _call(tool, args, history=True, checkins=None):
    import garmlink.server as server

    # Never the live collection: an in-memory store, holding only what a test gives.
    store = checkins_tool.MemoryCheckinStore()
    for i, record in enumerate(checkins or []):
        store.docs[f"c{i}"] = {"created": f"2027-01-0{i}T00:00:00+00:00", **record}
    checkins_tool.set_checkin_store(store)

    originals = server.GarminClient, plan_tool.httpx.AsyncClient, today_tool._today
    today_tool._today = lambda: date(2027, 1, 5)
    server.GarminClient = lambda **kwargs: _Garmin()
    plan_tool.httpx.AsyncClient = _GitHub
    _GitHub.history = history
    plan_tool._cache.clear()

    async def run():
        async with Client(server.mcp) as c:
            return json.loads((await c.call_tool(tool, args)).content[0].text)

    try:
        return asyncio.run(run())
    finally:
        server.GarminClient, plan_tool.httpx.AsyncClient, today_tool._today = originals
        plan_tool._cache.clear()
        deps.set_client(None)


def test_past_days_use_the_plan_of_that_day():
    """The new plan calls Monday a rest day. It was a 3mi run when it was run."""
    out = _call("get_plan_vs_actual", {"days": 2, "end_date": "2027-01-05"})
    monday = out["sessions"][0]
    assert (monday["planned"], monday["status"]) == ("Run: Easy 3mi", "done"), out


def test_missing_history_is_said_out_loud():
    out = _call("get_plan_vs_actual", {"days": 2, "end_date": "2027-01-05"}, history=False)
    assert "history was unavailable" in out["warning"], out


def test_looking_ahead_does_not_call_the_days_between_missed():
    out = _call("get_today", {"date_str": "2027-01-07"})
    status = {s["date"]: s["status"] for s in out["last_3_days"]["sessions"]}
    assert status == {"2027-01-04": "done", "2027-01-05": "to do",
                      "2027-01-06": "to do"}, out


def test_get_today_joins_everything_and_stays_small():
    out = _call("get_today", {"date_str": "2027-01-05"})
    assert out["planned"]["session"] == "Run: Quality", out
    assert out["tomorrow"] == "Strength: Anterior Chain", out
    assert out["recovery"]["recommendation"] == "normal", out
    assert out["last_3_days"]["sessions"][0]["status"] == "done", out
    assert any("not on the Garmin calendar" in c for c in out["conflicts"]), out
    assert "failed" not in out, out
    assert len(json.dumps(out)) < 5000, len(json.dumps(out))


def test_get_today_carries_the_watch_answers_for_the_day():
    """The list has no feel or effort; get_today reads them from the day's details."""
    out = _call("get_today", {"date_str": "2027-01-04"})
    actual = out["done_today"][0]["actual"]
    assert (actual["feel"], actual["effort"], actual["effort_label"]) == (
        "strong", 3, "light"), out
    earlier = _call("get_today", {"date_str": "2027-01-05"})
    assert "feel" not in earlier["last_3_days"]["sessions"][0]["actual"], (
        "only the day asked about costs details calls")


def _run_all() -> bool:
    ok = True
    tests = [(k, v) for k, v in sorted(globals().items()) if k.startswith("test_")]
    for name, test in tests:
        try:
            test()
            print(f"  PASS  {name}")
        except Exception as exc:  # noqa: BLE001
            ok = False
            print(f"  FAIL  {name}: {exc!r}")
    print("all passed" if ok else "FAILED", len(tests))
    return ok


if __name__ == "__main__":
    raise SystemExit(0 if _run_all() else 1)
