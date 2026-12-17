"""Moving and skipping a session, in the plan's text and across both systems.

Runs standalone (`python tests/test_changes.py`) or under pytest. Offline: GitHub
and Garmin are both faked and stateful, so a test can look at what was left behind.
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
sys.path.insert(0, str(Path(__file__).resolve().parent))

from fastmcp import Client  # noqa: E402
from test_schedule import PLAN as BASE  # noqa: E402

import garmlink.deps as deps  # noqa: E402
import garmlink.tools.plan as plan_tool  # noqa: E402
import garmlink.tools.today as today_tool  # noqa: E402
from garmlink.plan_edit import EditError, move, rule_warnings, set_day, skip  # noqa: E402
from garmlink.schedule import planned_session  # noqa: E402

PLAN = BASE.replace("- Three runs a week", "- At most 3 runs a week, never on consecutive days")
LOG = """## Adjustment Log

| Date | Change | Trigger | Recovery context | Source |
|---|---|---|---|---|
| Dec 14, 2026 | Earlier change | Travel | unchanged | Athlete decision |
"""


def _d(text):
    return date.fromisoformat(text)


def _says(markdown, day):
    return planned_session(markdown, _d(day))["session"]


def _refuses(fn, *args):
    try:
        fn(*args)
    except EditError as exc:
        return str(exc)
    raise AssertionError("was allowed")


# --- The text ---------------------------------------------------------------

def test_moving_changes_two_days_and_nothing_else():
    new, part, days = move(PLAN, _d("2027-01-05"), _d("2027-01-06"))
    assert part["session"] == "Run: Quality"
    assert _says(new, "2027-01-05") == "Rest"
    assert _says(new, "2027-01-06") == "Run: Quality → Strength: Anterior Chain"
    assert [d["date"] for d in days] == ["2027-01-05", "2027-01-06"], days
    gone = set(PLAN.splitlines()) - set(new.splitlines())
    assert not gone, gone
    assert _says(new, "2027-01-12") == "Run: Quality"  # the template is untouched


def test_rows_stay_in_date_order():
    new, *_ = move(PLAN, _d("2027-01-05"), _d("2027-01-09"))
    rows = [l.split("|")[1].strip() for l in new.split("### Weekly")[0].splitlines() if l.startswith("| ")]
    assert rows == ["Date", "Dec 15", "Dec 20 – Jan 2", "Jan 3", "Jan 5", "Jan 9"], rows


def test_a_day_inside_a_range_splits_it():
    new = set_day(PLAN, _d("2026-12-26"), "Run: Easy 2mi")
    assert "| Dec 20 – Dec 25 | Off |" in new and "| Dec 27 – Jan 2 | Off |" in new, new
    assert _says(new, "2026-12-26") == "Run: Easy 2mi"
    assert _says(new, "2027-01-01") == "Off"
    # The last day leaves one shorter range, not an empty one.
    new = set_day(PLAN, _d("2027-01-02"), "Run: Easy 2mi")
    assert "| Dec 20 – Jan 1 | Off |" in new and _says(new, "2027-01-02") == "Run: Easy 2mi", new


def test_a_run_keeps_its_distance():
    """Saturday is in the same block week, so 5mi must not become anything else."""
    new, part, _ = move(PLAN, _d("2027-01-10"), _d("2027-01-09"))
    landed = planned_session(new, _d("2027-01-09"))["parts"][0]
    assert part["distance_mi"] == landed["distance_mi"] == 5


def test_a_distance_is_written_down_when_the_week_changes():
    new, _, days = move(PLAN, _d("2027-01-07"), _d("2027-01-11"))
    assert days[-1]["now"] == "Run: Easy 2mi", days
    assert planned_session(new, _d("2027-01-11"))["parts"][0]["distance_mi"] == 2


def test_a_workout_that_would_turn_into_another_is_refused():
    assert "different workout" in _refuses(move, PLAN, _d("2027-01-05"), _d("2027-01-11"))


def test_skipping_one_of_two_keeps_the_other():
    friday = _d("2027-01-08")
    assert "more than one" in _refuses(skip, PLAN, friday)
    new, *_ = skip(PLAN, friday, "upper")
    assert _says(new, "2027-01-08") == "Run: Easy"
    assert _says(skip(PLAN, _d("2027-01-05"))[0], "2027-01-05") == "Rest"


def test_what_cannot_be_changed_says_why():
    assert "Nothing is planned" in _refuses(skip, PLAN, _d("2027-01-04"))
    assert "nothing written" in _refuses(skip, PLAN, _d("2026-12-18"))
    assert "already has" in _refuses(move, PLAN, _d("2027-01-05"), _d("2027-01-07"))
    race = set_day(PLAN, _d("2027-01-09"), "Run: City 5K, race effort")
    assert "race" in _refuses(move, race, _d("2027-01-09"), _d("2027-01-06")).lower()


def test_broken_rules_are_named():
    new, part, _ = move(PLAN, _d("2027-01-05"), _d("2027-01-06"))
    out = rule_warnings(PLAN, new, _d("2027-01-06"), part)
    assert len(out) == 2 and "consecutive" in out[0] and "4 runs" in out[1], out
    new, part, _ = move(PLAN, _d("2027-01-03"), _d("2026-12-28"))
    assert "marked Off" in rule_warnings(PLAN, new, _d("2026-12-28"), part)[0]


# --- Both systems -----------------------------------------------------------

class _Response:
    def __init__(self, payload, status=200):
        self.status_code, self._payload = status, payload

    def json(self):
        return self._payload


class World:
    """A plan repo and a Garmin calendar that remember what was done to them."""

    def __init__(self, fail=(), calendar=(("2027-01-05", "Quality Run", 50, 900),), activities=()):
        self.files = {"content/plan.md": PLAN, "content/log.md": LOG}
        self.calendar = [list(c) for c in calendar]
        self.fail, self.activities, self.writes = set(fail), list(activities), []

    # GitHub
    def sha(self, path):
        return str(hash(self.files[path]))

    def client(self, **_kw):
        world = self

        class Http:
            async def __aenter__(self):
                return self

            async def __aexit__(self, *_exc):
                return False

            async def get(self, url, params=None, headers=None):
                path = url.split("/contents/")[1]
                if path not in world.files:
                    return _Response({}, 404)
                return _Response({"sha": world.sha(path),
                                  "content": base64.b64encode(world.files[path].encode()).decode()})

            async def put(self, url, json=None, headers=None):
                path = url.split("/contents/")[1]
                world.writes.append(path)
                if path in world.fail:
                    return _Response({}, 500)
                assert json["sha"] == world.sha(path)
                world.files[path] = base64.b64decode(json["content"]).decode()
                return _Response({"commit": {"sha": "c", "html_url": "https://example.invalid/c"}})

        return Http()

    # Garmin
    async def call(self, method, *args, ttl=None, cache=True, **_kw):
        if method in self.fail:
            raise RuntimeError("garmin said no")
        if method == "get_scheduled_workouts":
            return {"calendarItems": [
                {"itemType": "workout", "date": d, "title": t, "workoutId": w, "id": i}
                for d, t, w, i in self.calendar]}
        if method == "get_activities_by_date":
            return self.activities
        self.writes.append(method)
        if method == "schedule_workout":
            title = next(c[1] for c in self.calendar if c[2] == args[0])
            self.calendar.append([args[1], title, args[0], 901])
        elif method == "unschedule_workout":
            self.calendar = [c for c in self.calendar if c[3] != args[0]]
        else:
            raise AssertionError(method)

    def invalidate(self, method):
        pass

    def close(self):
        pass

    def run(self, tool, **args):
        import garmlink.server as server

        saved = server.GarminClient, plan_tool.httpx.AsyncClient, today_tool._today
        env = os.environ.get("TRAINING_PLAN_GITHUB_TOKEN")
        os.environ["TRAINING_PLAN_GITHUB_TOKEN"] = "t"
        today_tool._today = lambda: _d("2027-01-05")
        server.GarminClient = lambda **_kw: self
        plan_tool.httpx.AsyncClient = self.client
        plan_tool._cache.clear()

        async def go():
            async with Client(server.mcp) as c:
                return json.loads((await c.call_tool(tool, args)).content[0].text)

        try:
            return asyncio.run(go())
        finally:
            server.GarminClient, plan_tool.httpx.AsyncClient, today_tool._today = saved
            os.environ.pop("TRAINING_PLAN_GITHUB_TOKEN")
            if env is not None:
                os.environ["TRAINING_PLAN_GITHUB_TOKEN"] = env
            plan_tool._cache.clear()
            deps.set_client(None)

    def change(self, **args):
        preview = self.run("preview_session_change", **args)
        assert "token" in preview and not self.writes, (preview, self.writes)
        return self.run("apply_session_change", token=preview["token"], **args)

    def days(self):
        return sorted(c[0] for c in self.calendar)


MOVE = {"action": "move", "date_str": "2027-01-05", "to_date": "2027-01-06"}


def test_a_move_lands_everywhere():
    w = World()
    out = w.change(**MOVE, reason="late | meeting\nat work")
    assert out["status"] == "done", out
    assert w.days() == ["2027-01-06"], w.calendar
    assert _says(w.files["content/plan.md"], "2027-01-05") == "Rest"
    rows = [l for l in w.files["content/log.md"].splitlines() if l.startswith("| ")]
    assert rows[1].startswith("| Jan 5, 2027 | Run: Quality moved from Tue Jan 5 to Wed Jan 6 | late meeting at work |"), rows
    assert len(rows) == 3


def test_a_skip_takes_it_off_the_watch():
    w = World()
    assert w.change(action="skip", date_str="2027-01-05")["status"] == "done"
    assert w.days() == [] and _says(w.files["content/plan.md"], "2027-01-05") == "Rest"


def test_a_session_garmin_does_not_have_changes_only_the_plan():
    w = World(calendar=())
    out = w.change(**MOVE)
    assert out["status"] == "done" and "only the plan" in out["garmin"], out
    assert set(w.writes) == {"content/plan.md", "content/log.md"}, w.writes


def test_a_workout_under_another_name_is_pointed_out():
    w = World(calendar=(("2027-01-05", "3x5min Z4", 50, 900),))
    out = w.run("preview_session_change", **MOVE)
    assert any("3x5min Z4" in x and "stays there" in x for x in out["warnings"]), out


def test_nothing_is_written_without_the_right_token():
    w = World()
    out = w.run("apply_session_change", token="guess", **MOVE)
    assert "Nothing was changed" in out["error"] and out["preview"]["token"], out
    token = out["preview"]["token"]
    # The same token for a different request, and after the plan moved on.
    assert "error" in w.run("apply_session_change", token=token, action="skip", date_str="2027-01-05")
    w.files["content/plan.md"] += "\nedited\n"
    assert "error" in w.run("apply_session_change", token=token, **MOVE)
    assert not w.writes, w.writes


def test_a_failed_plan_write_puts_garmin_back():
    w = World(fail=["content/plan.md"])
    out = w.change(**MOVE)
    assert "not changed" in out["error"] and "unfinished" not in out, out
    assert w.days() == ["2027-01-05"], w.calendar
    assert w.files["content/plan.md"] == PLAN


def test_garmin_refusing_the_new_day_changes_nothing():
    w = World(fail=["schedule_workout"])
    assert "not changed" in w.change(**MOVE)["error"]
    assert w.days() == ["2027-01-05"] and not w.writes, w.writes


def test_a_leftover_is_reported_not_hidden():
    w = World(fail=["unschedule_workout", "content/log.md"])
    out = w.change(**MOVE)
    assert out["status"] == "partly done" and len(out["unfinished"]) == 2, out
    assert "900" in out["unfinished"][0], out


def test_a_past_or_finished_session_is_left_alone():
    w = World(activities=[{
        "activityId": 7, "activityName": "City Running", "activityType": {"typeKey": "running"},
        "distance": 4828, "duration": 1800, "averageHR": 150, "startTimeLocal": "2027-01-05 07:00:00"}])
    assert "already done" in w.run("preview_session_change", **MOVE)["error"]
    assert "Past days" in w.run("preview_session_change", action="skip", date_str="2027-01-04")["error"]
    assert "must be a date" in w.run("preview_session_change", action="move", date_str="2027-01-06")["error"]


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
