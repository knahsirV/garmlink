"""The game layer: the rules in garmlink.game, and get_game over a short history.

Runs standalone (`python tests/test_game.py`) or under pytest. Offline: the plan's
GitHub calls, Garmin and the recovery call are faked, and in-memory stores stand
in for Firestore. Every number is invented: this is a public repository.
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

os.environ["PLAN_BACKEND"] = "github"  # never the live Firestore plan
os.environ["GAME_START"] = "2027-01-04"

from fastmcp import Client  # noqa: E402

import garmlink.deps as deps  # noqa: E402
import garmlink.game as game  # noqa: E402
import garmlink.tools.checkins as checkins_tool  # noqa: E402
import garmlink.tools.game as game_tool  # noqa: E402
import garmlink.tools.plan as plan_tool  # noqa: E402
import garmlink.tools.today as today_tool  # noqa: E402

D = "2027-01-05"


# --- The rules ----------------------------------------------------------------

RUN = [{"session": "Run: Easy 3mi", "sport": "running", "kind": "easy"}]


def _day(call="normal", parts=RUN, rows=(), unplanned=(), checkins=()):
    return {"date": D, "call": call, "parts": parts, "rows": list(rows),
            "unplanned": list(unplanned), "checkins": list(checkins)}


def _row(status="done", planned_mi=3, done_mi=3, kind="easy", flags=()):
    return {"date": D, "planned": "Run: Easy 3mi", "planned_mi": planned_mi, "status": status,
            "kind": kind, "sport": "running", "flags": list(flags),
            "actual": {"distance_mi": done_mi, "sport": "running"}}


def _kinds(events):
    return {e["kind"]: e for e in events}


def test_following_earns_the_same_on_every_call():
    done = _kinds(game.judge_day(_day(rows=[_row()])))
    rested = _kinds(game.judge_day(_day(call="rest", rows=[_row(status="missed")])))
    eased = _kinds(game.judge_day(_day(call="easy", rows=[_row(status="missed")])))
    assert done["followed"]["xp"] == rested["followed"]["xp"] == eased["followed"]["xp"] == game.XP_FOLLOWED
    assert "followed" not in _kinds(game.judge_day(_day(rows=[_row(status="missed")])))


def test_a_rest_day_earns_and_a_day_without_a_plan_does_not():
    assert _kinds(game.judge_day(_day(parts=[])))["followed"]["text"] == "Rest day"
    assert game.judge_day(_day(parts=None)) == []


def test_beyond_the_call_is_a_pending_bonus():
    over = _row(done_mi=5.2, flags=["5.2mi against 3mi planned"])
    bonus = _kinds(game.judge_day(_day(rows=[over])))["bonus"]
    assert bonus["status"] == "pending" and bonus["xp"] == 30, bonus  # 2.2 mi rounds up to 3
    hard = _row(kind="quality")
    assert _kinds(game.judge_day(_day(call="easy", rows=[hard])))["bonus"]["xp"] == game.XP_BONUS_SESSION


def test_overriding_a_rest_call_never_pays_more_than_resting():
    long = {**_row(done_mi=10), "flags": []}
    events = _kinds(game.judge_day(_day(call="rest", rows=[long])))
    assert "followed" not in events
    assert events["bonus"]["xp"] <= game.BONUS_CAP_UNFOLLOWED < game.XP_FOLLOWED


def test_check_ins_earn_twice_a_day_at_most():
    c = {"checkin_date": D, "moment": "after", "pain": False}
    events = game.judge_day(_day(parts=None, checkins=[c, c, c]))
    assert sum(e["xp"] for e in events) == 2 * game.XP_CHECKIN


def _bonus():
    return {"date": D, "kind": "bonus", "xp": 20, "text": "2.0 mi past the planned 3", "status": "pending"}


def test_a_bonus_clears_when_recovery_holds():
    calls = {"2027-01-06": "normal", "2027-01-07": "easy", "2027-01-08": "normal"}
    [out] = game.settle(_bonus(), calls=calls, rows=[], checkins=[], today=date(2027, 1, 9))
    assert out["status"] == "cleared" and game.banked(out) == 20


def test_a_bonus_waits_for_its_window():
    [out] = game.settle(_bonus(), calls={"2027-01-06": "normal"}, rows=[], checkins=[], today=date(2027, 1, 6))
    assert out["status"] == "pending" and out["clears"] == "2027-01-09" and game.banked(out) == 0


def test_low_recovery_after_it_is_a_foul():
    calls = {"2027-01-06": "easy", "2027-01-07": "rest", "2027-01-08": "normal"}
    bonus, foul = game.settle(_bonus(), calls=calls, rows=[], checkins=[], today=date(2027, 1, 9))
    assert bonus["status"] == "foul" and bonus["xp"] == 0 and bonus["voided"] == 20
    assert foul["xp"] == -game.XP_FOUL and foul["evidence"] == ["Then 2 mornings of low recovery"]


def test_pain_and_a_short_key_session_are_fouls_too():
    pain = [{"checkin_date": "2027-01-06", "pain": True, "where": "knee", "level": 4}]
    out = game.settle(_bonus(), calls={}, rows=[], checkins=pain, today=date(2027, 1, 9))
    assert out[0]["status"] == "foul" and "knee at 4" in out[1]["evidence"][0]
    short = [{"date": "2027-01-07", "planned": "Run: Quality", "kind": "quality", "sport": "running",
              "status": "missed"}]
    out = game.settle(_bonus(), calls={}, rows=short, checkins=[], today=date(2027, 1, 9))
    assert "Thursday's Quality fell short" in out[1]["evidence"][0], out


def test_records_wait_for_the_baseline():
    runs = [{"sport": "running", "distance_mi": 3, "start": "2027-01-05"},
            {"sport": "running", "distance_mi": 5, "start": "2027-01-09"}]
    events, bests = game.records(runs, {}, counting=False)
    assert events == [] and bests["run_mi"]["value"] == 5
    events, _ = game.records([{"sport": "running", "distance_mi": 6.2, "start": "2027-02-06"}], bests, counting=True)
    assert events[0]["text"] == "New longest run: 6.2 mi"


def test_measures():
    standing = {"bests": {"run_mi": {"value": 9.2}}, "run_weeks": [16, 15.5, 12, 15, 15.2, 16, 17]}
    assert not game.met("Long run 10 mi", standing) and game.met("Long run 9 mi", standing)
    assert game.met("4 weeks over 15 mi", standing) and not game.met("5 weeks over 15 mi", standing)
    assert not game.measurable("Finish the race") and not game.met("Finish the race", standing)


def test_levels():
    assert game.level_for(0)["level"] == 1
    assert game.level_for(109)["level"] == 1 and game.level_for(110)["level"] == 2
    assert game.level_for(-50)["xp"] == 0


# --- Through the server --------------------------------------------------------

PLAN = """# Plan

## Long-Term Roadmap

| Phase | Target | Timing |
|---|---|---|
| Base | Run 10 mi | Spring 2027 |
| Race | Half marathon | Fall 2027 |

## Current Block: Base (Jan 4 – Mar 1)

### Weekly Template

| Day | Session |
|---|---|
| Monday | Rest |
| Tuesday | Run: Easy 3mi |
| Wednesday | Rest |
| Thursday | Run: Easy 3mi |
| Friday | Rest |
| Saturday | Run: Long 5mi |
| Sunday | Rest |

## Milestones

| Phase | Milestone | Measure |
|---|---|---|
| Base | Long run 6 mi | Long run 6 mi |
| Base | Long run 8 mi | Long run 8 mi |
| Race | Finish a half | Finish the race |
"""

RUNS = [("2027-01-05", 3), ("2027-01-07", 3), ("2027-01-09", 7),   # the 7 is 2 mi over, then fouls
        ("2027-01-14", 3), ("2027-01-16", 6.2),                    # Tuesday the 12th is missed
        ("2027-01-19", 3)]
CALLS = {"2027-01-10": "easy", "2027-01-11": "rest"}
TODAY = date(2027, 1, 20)


class _Response:
    def __init__(self, payload, status=200):
        self.status_code, self._payload = status, payload

    def json(self):
        return self._payload


class _GitHub:
    def __init__(self, **_kw):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_exc):
        return False

    async def get(self, url, params=None, headers=None):
        if url.endswith("/commits"):
            return _Response([{"sha": "a", "commit": {"committer": {"date": "2026-12-01T12:00:00Z"}}}])
        if not url.endswith("plan.md"):
            return _Response({}, 404)
        return _Response({"sha": "x", "content": base64.b64encode(PLAN.encode()).decode()})


class _Garmin:
    async def call(self, method, *args, ttl=None, cache=True, **kwargs):
        assert method == "get_activities_by_date", method
        start, end = args
        return [{"activityId": i, "activityName": "City Running", "activityType": {"typeKey": "running"},
                 "distance": mi * 1609.34, "duration": mi * 600, "averageHR": 130,
                 "startTimeLocal": f"{d} 07:00:00"}
                for i, (d, mi) in enumerate(RUNS) if start <= d <= end]

    def invalidate(self, method):
        pass

    def close(self):
        pass


asked: list[str] = []


async def _recovery(client, iso):
    asked.append(iso)
    return {"recommendation": CALLS.get(iso, "normal")}


def _get_game(store):
    import garmlink.server as server

    originals = (server.GarminClient, plan_tool.httpx.AsyncClient, today_tool._today,
                 game_tool._today, game_tool.recovery_for, game.RECORD_BASELINE_DAYS)
    server.GarminClient = lambda **kwargs: _Garmin()
    plan_tool.httpx.AsyncClient = _GitHub
    today_tool._today = game_tool._today = lambda: TODAY
    game_tool.recovery_for = _recovery
    game.RECORD_BASELINE_DAYS = 7
    game_tool.set_game_store(store)
    checkins_tool.set_checkin_store(checkins_tool.MemoryCheckinStore())
    plan_tool._cache.clear()

    async def run():
        async with Client(server.mcp) as c:
            return json.loads((await c.call_tool("get_game", {})).content[0].text)

    try:
        return asyncio.run(run())
    finally:
        (server.GarminClient, plan_tool.httpx.AsyncClient, today_tool._today,
         game_tool._today, game_tool.recovery_for, game.RECORD_BASELINE_DAYS) = originals
        plan_tool._cache.clear()
        deps.set_client(None)


def test_get_game_over_three_weeks():
    store = game_tool.MemoryGameStore()
    asked.clear()
    out = _get_game(store)
    assert out["caught_up"] and out["weeks_counted"] == 3, out
    kinds = [(e["date"], e["kind"]) for e in out["recent"]]
    assert ("2027-01-09", "foul") in kinds and ("2027-01-16", "bonus") in kinds, kinds
    assert next(e for e in out["recent"] if e["date"] == "2027-01-16")["status"] == "cleared"
    assert ("2027-01-17", "milestone") in kinds, kinds
    foul = next(e for e in out["recent"] if e["kind"] == "foul")
    assert foul["evidence"] == ["Then 2 mornings of low recovery"], foul
    # The 7 mi run fouled, so it set the record but earned no milestone. The
    # 6.2 mi run beat no record, but its bonus cleared, so it earned "Long run 6 mi".
    status = {m["milestone"]: m["status"] for m in out["milestones"]}
    assert status == {"Long run 6 mi": "earned", "Long run 8 mi": "next", "Finish a half": "locked"}, status
    assert out["records"]["run_mi"]["value"] == 7
    assert out["this_week"]["by_source"]["followed"] == 40, out["this_week"]  # Mon rest, Tue run
    assert out["level"] >= 2 and out["to_next"] > 0, out
    assert list(store.docs) == ["2027-01-04"], "only the settled week is kept"

    asked.clear()
    again = _get_game(store)
    assert again["xp"] == out["xp"], (again["xp"], out["xp"])
    assert not any(d < "2027-01-11" for d in asked), "a kept week is not judged again"


def test_a_long_history_is_counted_a_few_weeks_a_call():
    original = game_tool.CATCH_UP_WEEKS
    game_tool.CATCH_UP_WEEKS = 0
    try:
        out = _get_game(game_tool.MemoryGameStore())
    finally:
        game_tool.CATCH_UP_WEEKS = original
    assert out["caught_up"] is False and "partial" in out["note"], out


if __name__ == "__main__":
    tests = [v for k, v in sorted(globals().items()) if k.startswith("test_")]
    for t in tests:
        t()
        print("ok", t.__name__)
    print(f"{len(tests)}/{len(tests)} passed")
