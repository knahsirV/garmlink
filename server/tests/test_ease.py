"""Easing one run: the fixed rule, and the plan, log and watch changed together.

Runs standalone (`python tests/test_ease.py`) or under pytest. Offline: the same
faked GitHub and Garmin as test_changes.py.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

os.environ["PLAN_BACKEND"] = "github"
sys.path.insert(0, str(Path(__file__).resolve().parent))

from test_changes import PLAN, World, _d, _refuses, _says  # noqa: E402

from garmlink.plan_edit import ease  # noqa: E402
from garmlink.schedule import planned_session  # noqa: E402

# Tue Jan 5 is "Run: Quality" from the template; the block row gives its distance.
DAY = "2027-01-05"


def _part(markdown, day):
    return planned_session(markdown, _d(day))["parts"][0]


# --- The rule ---------------------------------------------------------------

def test_a_run_becomes_easy_and_shorter():
    was = _part(PLAN, DAY)
    new, part, days, eased = ease(PLAN, _d(DAY))
    now = _part(new, DAY)
    assert part["session"] == was["session"] and was["kind"] != "easy"
    assert now["kind"] == "easy" and now["distance_mi"] == eased["distance_mi"] < was["distance_mi"]
    assert eased["distance_mi"] == max(1.5, round(was["distance_mi"] * 0.8 * 2) / 2)
    assert days == [{"date": DAY, "was": was["session"], "now": eased["session"]}]
    # Only that day changed.
    for other in ("2027-01-04", "2027-01-06", "2027-01-07", "2027-01-08"):
        assert _says(new, other) == _says(PLAN, other), other


def test_the_other_session_that_day_stays():
    text = PLAN.replace("| Jan 3 | Run: Easy 2mi (optional) |",
                        "| Jan 3 | Run: Easy 2mi (optional) |\n| Jan 6 | Run: Easy 4mi → Strength: Upper Body |")
    new, _, _, eased = ease(text, _d("2027-01-06"))
    assert _says(new, "2027-01-06") == f"{eased['session']} → Strength: Upper Body"
    assert eased["distance_mi"] == 3.0


def test_what_is_not_eased_says_why():
    once, *_ = ease(PLAN, _d(DAY))
    assert "already eased" in _refuses(ease, once, _d(DAY))
    lift = PLAN.replace("| Jan 3 | Run: Easy 2mi (optional) |",
                        "| Jan 3 | Run: Easy 2mi (optional) |\n| Jan 6 | Strength: Upper Body |")
    assert "Only a run" in _refuses(ease, lift, _d("2027-01-06"))
    short = PLAN.replace("| Jan 3 | Run: Easy 2mi (optional) |",
                         "| Jan 3 | Run: Easy 2mi (optional) |\n| Jan 6 | Run: Easy 1.5mi |")
    assert "Skip it instead" in _refuses(ease, short, _d("2027-01-06"))
    race = PLAN.replace("| Jan 3 | Run: Easy 2mi (optional) |",
                        "| Jan 3 | Run: Easy 2mi (optional) |\n| Jan 6 | Run: Race 10k |")
    assert "race" in _refuses(ease, race, _d("2027-01-06")).lower()


# --- Both systems -----------------------------------------------------------

class Garmin(World):
    """World, plus saving a workout."""

    def __init__(self, **kw):
        super().__init__(**kw)
        self.saved = []

    async def call(self, method, *args, **kw):
        if method == "upload_workout":
            if method in self.fail:
                raise RuntimeError("garmin said no")
            self.writes.append(method)
            self.saved.append(args[0])
            return {"workoutId": 77}
        if method == "schedule_workout" and args[0] == 77:
            if method in self.fail:
                raise RuntimeError("garmin said no")
            self.writes.append(method)
            self.calendar.append([args[1], self.saved[-1]["workoutName"], 77, 902])
            return None
        return await super().call(method, *args, **kw)

    def ease(self, **args):
        preview = self.run("preview_eased_run", date_str=DAY, **args)
        assert "token" in preview and not self.writes, (preview, self.writes)
        return preview, self.run("apply_eased_run", date_str=DAY, token=preview["token"], **args)


def test_an_eased_run_lands_everywhere():
    w = Garmin()
    preview, out = w.ease(reason="HRV low")
    assert out["status"] == "done", out
    assert [c[1] for c in w.calendar] == [w.saved[0]["workoutName"]], w.calendar
    assert "(eased)" in w.saved[0]["workoutName"]
    step = w.saved[0]["workoutSegments"][0]["workoutSteps"][0]
    assert step["targetValueTwo"] == preview["hr_cap"] == 140, step
    assert _part(w.files["content/plan.md"], DAY)["kind"] == "easy"
    rows = [l for l in w.files["content/log.md"].splitlines() if l.startswith("| ")]
    assert "eased to Run: Easy" in rows[1] and "HRV low" in rows[1], rows
    assert preview["had_on_watch"] == "Quality Run"


def test_nothing_is_written_without_the_right_token():
    w = Garmin()
    out = w.run("apply_eased_run", date_str=DAY, token="guess")
    assert "Nothing was changed" in out["error"] and out["preview"]["token"], out
    assert not w.writes


def test_garmin_refusing_the_workout_changes_nothing():
    w = Garmin(fail=["upload_workout"])
    _, out = w.ease()
    assert "Nothing was changed" in out["error"], out
    assert w.files["content/plan.md"] == PLAN and w.days() == [DAY]


def test_a_failed_plan_write_takes_the_eased_run_back_off():
    w = Garmin(fail=["content/plan.md"])
    _, out = w.ease()
    assert "not changed" in out["error"] and "unfinished" not in out, out
    assert [c[1] for c in w.calendar] == ["Quality Run"], w.calendar


def test_an_old_workout_left_on_is_reported():
    w = Garmin(fail=["unschedule_workout"])
    _, out = w.ease()
    assert out["status"] == "partly done" and "beside the eased run" in out["unfinished"][0], out
    assert len(w.calendar) == 2


def test_with_nothing_on_the_watch_it_is_added():
    w = Garmin(calendar=())
    preview, out = w.ease()
    assert out["status"] == "done" and preview["had_on_watch"] is None, out
    assert w.days() == [DAY]


if __name__ == "__main__":
    tests = [(n, f) for n, f in sorted(globals().items()) if n.startswith("test_")]
    for name, fn in tests:
        fn()
        print("ok", name)
    print(f"{len(tests)} passed")
