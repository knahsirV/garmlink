"""Recovery summaries stay small, and suggest_recovery actually suggests.

Runs standalone (`python tests/test_recovery.py`) or under pytest. Fixtures carry
invented physiology: this is a public repository.
"""

from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from fastmcp import Client  # noqa: E402

import garmlink.deps as deps  # noqa: E402
from garmlink.recovery import (  # noqa: E402
    morning_readiness,
    recommend,
    summarize_battery,
    summarize_sleep,
)

DAYS = [f"2026-03-{d:02d}" for d in range(4, 11)]
TODAY = DAYS[-1]


def _sleep(hours):
    return {
        "dailySleepDTO": {"sleepTimeSeconds": round(hours * 3600),
                          "sleepScores": {"overall": {"value": 80}}},
        "sleepMovement": [{"activityLevel": i} for i in range(900)],
    }


def _nights(*hours):
    return {d: summarize_sleep(_sleep(h)) for d, h in zip(DAYS[-len(hours):], hours)}


def _mornings(*levels):
    return {d: {"score": 20, "level": level}
            for d, level in zip(DAYS[-len(levels):], levels)}


def _ask(nights=None, mornings=None, status="BALANCED"):
    return recommend(TODAY, nights=_nights(8, 8, 8) if nights is None else nights,
                     mornings=mornings or {}, hrv={"status": status} if status else None)


def test_one_low_morning_does_not_change_the_session():
    assert _ask(mornings=_mornings("HIGH", "MODERATE", "LOW"))["recommendation"] == "normal"


def test_three_low_mornings_do():
    assert _ask(mornings=_mornings("LOW", "POOR", "LOW"))["recommendation"] == "easy"


def test_three_low_mornings_must_be_consecutive_days():
    mornings = _mornings("LOW", "LOW", "LOW", "LOW")
    del mornings[DAYS[-2]]
    assert _ask(mornings=mornings)["recommendation"] == "normal"


def test_short_sleep_holds_progression_but_keeps_the_session():
    out = _ask(nights=_nights(6, 6.5, 6.9, 8))
    assert (out["recommendation"], out["progression"]) == ("normal", "HOLD"), out


def test_a_very_short_night_eases_the_day_and_two_signals_rest_it():
    assert _ask(nights=_nights(8, 4))["recommendation"] == "easy"
    assert _ask(nights=_nights(8, 4), status="LOW")["recommendation"] == "rest"


def test_no_data_is_unknown_not_fine():
    out = _ask(nights={}, status=None)
    assert (out["recommendation"], out["progression"]) == ("unknown", "unknown"), out


def test_just_under_seven_hours_still_counts_as_short():
    night = summarize_sleep(_sleep(6.97))
    assert night["hours"] == 7.0 and night["under_7h"], night


def test_morning_readiness_ignores_the_post_workout_drop():
    out = morning_readiness([
        {"score": 30, "level": "LOW", "inputContext": "AFTER_POST_EXERCISE_RESET"},
        {"score": 85, "level": "HIGH", "inputContext": "AFTER_WAKEUP_RESET"},
    ])
    assert out["score"] == 85, out


def test_battery_reads_levels_out_of_the_series():
    out = summarize_battery([{"charged": 20, "drained": 60,
                              "bodyBatteryValuesArray": [[1, 70], [2, 90], [3, None], [4, 35]]}])
    assert (out["high"], out["low"], out["latest"]) == (90, 35, 35), out


class _Fake:
    def __init__(self, fail=False):
        self.fail = fail

    async def call(self, method, *args, ttl=None, cache=True, **kwargs):
        if self.fail:
            raise RuntimeError("Garmin login failed")
        return {
            "get_sleep_data": _sleep(6.5),
            "get_hrv_data": {"hrvSummary": {"status": "BALANCED", "lastNightAvg": 50},
                             "hrvReadings": [{"hrvValue": i} for i in range(90)]},
            "get_body_battery": [{"charged": 20, "drained": 60,
                                  "bodyBatteryValuesArray": [[i, 50] for i in range(400)]}],
            "get_stress_data": {"avgStressLevel": 25, "maxStressLevel": 80,
                                "stressValuesArray": [[i, 20] for i in range(480)]},
            "get_steps_data": [{"steps": 100} for _ in range(96)],
            "get_training_readiness": [{"score": 60, "level": "MODERATE"}],
            "get_activities": [{"activityId": i, "distance": 5000, "duration": 1800,
                                "activityType": {"typeKey": "running"},
                                "averageHR": 160,
                                **{f"hrTimeInZone_{z}": 600.0 for z in range(1, 6)},
                                "userRoles": ["SCOPE"] * 80} for i in range(20)],
        }[method]

    def invalidate(self, method):
        pass

    def close(self):
        pass


def _call(tool, args, fake):
    import garmlink.server as server

    original = server.GarminClient
    server.GarminClient = lambda **kwargs: fake

    async def run():
        async with Client(server.mcp) as c:
            return (await c.call_tool(tool, args)).content[0].text

    try:
        return asyncio.run(run())
    finally:
        server.GarminClient = original
        deps.set_client(None)


def test_the_big_three_answers_stay_small():
    """These returned 110,000, 125,000 and 213,000 characters."""
    for tool, args, limit in [
        ("suggest_recovery", {"date_str": TODAY}, 2000),
        ("get_wellness_snapshot", {"date_str": TODAY}, 1500),
        ("get_activities", {"limit": 20}, 10000),
    ]:
        text = _call(tool, args, _Fake())
        json.loads(text)
        assert len(text) < limit, f"{tool} returned {len(text)} characters"


def test_a_dead_login_is_an_error_not_an_empty_day():
    for tool in ("suggest_recovery", "get_wellness_snapshot"):
        try:
            _call(tool, {"date_str": TODAY}, _Fake(fail=True))
        except Exception as exc:
            assert "login failed" in str(exc), exc
        else:
            raise AssertionError(f"{tool} hid a failed login")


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
