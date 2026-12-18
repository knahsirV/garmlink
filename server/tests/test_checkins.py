"""Pain check-ins: one save per check-in, read back by date, and folded into get_today.

Runs standalone (`python tests/test_checkins.py`) or under pytest. Offline:
`MemoryCheckinStore` stands in for Firestore, set before any tool runs, so no test
can reach the live collection. The reports are invented: this is a public
repository.
"""

from __future__ import annotations

import asyncio
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from fastmcp import Client  # noqa: E402

import garmlink.tools.checkins as checkins  # noqa: E402
import garmlink.tools.today as today_tool  # noqa: E402
from garmlink.logs import _redact_args  # noqa: E402
from test_schedule import _call as call_server  # noqa: E402

DAY = date(2027, 1, 5)


def _fresh() -> checkins.MemoryCheckinStore:
    store = checkins.MemoryCheckinStore()
    checkins.set_checkin_store(store)
    return store


def _call(tool: str, args: dict) -> dict:
    async def run():
        async with Client(checkins.mcp) as c:
            return (await c.call_tool(tool, args)).data
    return asyncio.run(run())


def _save(**over) -> dict:
    args = {"checkin_date": "2027-01-04", "moment": "after", "pain": True,
            "where": "knee", "side": "left", "level": 3, "activity_id": 101}
    args.update(over)
    return _call("save_pain_checkin", args)


def _report(day: str, level: int, where: str = "knee", side: str | None = "left") -> dict:
    return {"checkin_date": day, "moment": "after", "pain": True,
            "where": where, "side": side, "level": level}


def test_save_keeps_the_report_and_nothing_else():
    store = _fresh()
    saved = _save(note="  Sore on the downhills  ")
    record = store.docs[saved["id"]]
    assert (record["where"], record["side"], record["level"]) == ("knee", "left", 3)
    assert record["note"] == "Sore on the downhills"
    assert set(record) == {"checkin_date", "moment", "pain", "where", "side", "level",
                           "activity_id", "note", "created"}
    assert "next_call" not in saved, "a 3 changes nothing"


def test_no_pain_is_a_record_with_no_details():
    store = _fresh()
    saved = _call("save_pain_checkin", {"checkin_date": "2027-01-05", "moment": "morning", "pain": False})
    record = store.docs[saved["id"]]
    assert record["pain"] is False and record["where"] is None and record["level"] is None


def test_bad_input_saves_nothing():
    store = _fresh()
    for bad in ({"checkin_date": "Jan 4"}, {"moment": "noon"}, {"where": "elbow"},
                {"side": "middle"}, {"level": 0}, {"level": 11}, {"level": None},
                {"pain": False}, {"note": "x" * 301}):
        result = _save(**bad)
        assert "Nothing was saved" in result.get("error", ""), (bad, result)
    assert not store.docs


def test_a_bad_report_says_what_tomorrow_becomes():
    _fresh()
    assert _save(level=5)["next_call"] == "easy"
    assert _save(level=8)["next_call"] == "rest"


def test_read_back_newest_first_within_the_window():
    store = _fresh()
    original = today_tool._today
    today_tool._today = lambda: DAY
    try:
        store.docs["old"] = {**_report("2026-12-01", 6), "created": "2026-12-01T08:00:00+00:00"}
        store.docs["a"] = {**_report("2027-01-03", 2), "created": "2027-01-03T08:00:00+00:00"}
        store.docs["b"] = {**_report("2027-01-04", 3), "created": "2027-01-04T08:00:00+00:00"}
        out = _call("get_pain_checkins", {"days": 14})
    finally:
        today_tool._today = original
    assert [c["checkin_date"] for c in out["checkins"]] == ["2027-01-04", "2027-01-03"], out
    assert "created" not in out["checkins"][0]


def test_the_rule():
    call = checkins.pain_call
    assert call([], DAY) is None
    assert call([_report("2027-01-04", 3)], DAY) is None
    assert call([_report("2027-01-04", 4)], DAY)["recommendation"] == "easy"
    assert call([_report("2027-01-05", 7)], DAY)["recommendation"] == "rest"
    assert call([_report("2027-01-03", 9)], DAY) is None, "two days back is past the window"
    two_days = [_report("2027-01-04", 2), _report("2027-01-03", 1)]
    assert "two days running" in call(two_days, DAY)["reasons"][0]
    assert call([_report("2027-01-04", 2), _report("2027-01-03", 1, side="right")], DAY) is None
    assert call([_report("2027-01-04", 2), _report("2027-01-03", 1, side="both")], DAY)
    assert call([_report("2027-01-04", 2), _report("2027-01-02", 1)], DAY) is None, "not running days"


def test_get_today_turns_easy_on_a_pain_report():
    out = call_server("get_today", {"date_str": "2027-01-05"}, checkins=[_report("2027-01-04", 5)])
    assert out["recovery"]["recommendation"] == "easy", out
    assert out["recovery"]["reasons"][0] == "Pain check-in yesterday: knee (left) at 5 out of 10.", out
    assert not any(r.startswith("No sustained") for r in out["recovery"]["reasons"]), out
    assert any("Recovery says easy" in c for c in out["conflicts"]), out
    assert out["checkins"][0]["level"] == 5, out


def test_get_today_without_check_ins_is_unchanged():
    out = call_server("get_today", {"date_str": "2027-01-05"})
    assert out["recovery"]["recommendation"] == "normal", out
    assert out["checkins"] == [], out


def test_report_details_stay_out_of_the_log():
    args = {"checkin_date": "2027-01-04", "moment": "after", "pain": True, "where": "knee",
            "side": "left", "level": 5, "note": "Sore"}
    logged = _redact_args("save_pain_checkin", args)
    assert logged["checkin_date"] == "2027-01-04" and logged["moment"] == "after"
    for key in ("pain", "where", "side", "level", "note"):
        assert logged[key].startswith("<"), (key, logged)


if __name__ == "__main__":
    tests = [v for k, v in sorted(globals().items()) if k.startswith("test_")]
    for t in tests:
        t()
        print("ok", t.__name__)
    print(f"{len(tests)}/{len(tests)} passed")
