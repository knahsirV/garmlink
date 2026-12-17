"""Saved run analyses: one save per analysis, a response set later, newest first.

Runs standalone (`python tests/test_analyses.py`) or under pytest. Offline:
`MemoryAnalysisStore` stands in for Firestore, set before any tool runs, so no
test can reach the live collection. The wording is invented: this is a public
repository.
"""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from fastmcp import Client  # noqa: E402

import garmlink.tools.analyses as analyses  # noqa: E402
from garmlink.logs import _redact_args  # noqa: E402

FINDINGS = ["Even effort from the first mile to the last", "Heart rate drifted late"]


def _fresh() -> analyses.MemoryAnalysisStore:
    store = analyses.MemoryAnalysisStore()
    analyses.set_analysis_store(store)
    return store


def _call(tool: str, args: dict) -> dict:
    async def run():
        async with Client(analyses.mcp) as c:
            return (await c.call_tool(tool, args)).data
    return asyncio.run(run())


def _save(**over) -> dict:
    args = {"activity_id": 101, "activity_date": "2026-12-19", "findings": FINDINGS,
            "interpretation": "Fuelling, more than fitness", "suggestion": "Lighter strength Monday"}
    args.update(over)
    return _call("save_run_analysis", args)


def test_save_keeps_only_the_wording_and_the_activity():
    store = _fresh()
    saved = _save()
    record = store.docs[saved["id"]]
    assert record["activity_id"] == 101 and record["activity_date"] == "2026-12-19"
    assert record["findings"] == FINDINGS
    assert record["response"] is None
    assert set(record) == {"activity_id", "activity_date", "findings", "interpretation",
                           "suggestion", "response", "responded", "created"}


def test_two_saves_are_two_records():
    store = _fresh()
    first, second = _save(), _save()
    assert first["id"] != second["id"] and len(store.docs) == 2


def test_bad_input_saves_nothing():
    store = _fresh()
    for bad in ({"findings": []}, {"findings": ["x"] * 7}, {"findings": ["  "]},
                {"activity_date": "Dec 19"}, {"interpretation": ""},
                {"suggestion": "x" * 201}):
        result = _save(**bad)
        assert "Nothing was saved" in result.get("error", ""), (bad, result)
    assert not store.docs


def test_response_is_recorded_and_checked():
    store = _fresh()
    saved = _save()
    done = _call("set_run_analysis_response", {"analysis_id": saved["id"], "response": "accepted"})
    assert done["response"] == "accepted"
    assert store.docs[saved["id"]]["response"] == "accepted"
    assert store.docs[saved["id"]]["responded"]

    wrong = _call("set_run_analysis_response", {"analysis_id": saved["id"], "response": "maybe"})
    assert "error" in wrong
    missing = _call("set_run_analysis_response", {"analysis_id": "nope", "response": "ignored"})
    assert "No saved analysis" in missing["error"]


def test_list_is_newest_first_and_bounded():
    store = _fresh()
    for n in range(3):
        doc_id = _save(activity_id=n)["id"]
        store.docs[doc_id]["created"] = f"2026-12-1{n}T08:00:00+00:00"
    listed = _call("get_run_analyses", {"limit": 2})["analyses"]
    assert [a["activity_id"] for a in listed] == [2, 1]
    assert "response" not in listed[0], "an unanswered suggestion has no response field"
    assert len(_call("get_run_analyses", {"limit": 500})["analyses"]) == 3


def test_a_store_failure_is_a_sentence():
    class Broken(analyses.MemoryAnalysisStore):
        async def create(self, doc_id, data):
            raise ConnectionError("down")

    analyses.set_analysis_store(Broken())
    assert "ConnectionError" in _save()["error"]


def test_analysis_text_never_reaches_the_log():
    logged = _redact_args("save_run_analysis", {
        "activity_id": 101, "findings": FINDINGS,
        "interpretation": "Fuelling, more than fitness", "suggestion": "Lighter strength Monday"})
    assert logged["activity_id"] == "101" or logged["activity_id"] == 101
    for field in ("findings", "interpretation", "suggestion"):
        assert logged[field].endswith("chars>"), field


def _run_all() -> bool:
    passed = failed = 0
    for name in sorted(n for n in globals() if n.startswith("test_")):
        try:
            globals()[name]()
        except Exception as exc:  # noqa: BLE001
            print(f"  FAIL  {name}: {exc}")
            failed += 1
        else:
            print(f"  PASS  {name}")
            passed += 1
    analyses.set_analysis_store(None)
    print(f"\n{passed}/{passed + failed} passed")
    return failed == 0


if __name__ == "__main__":
    raise SystemExit(0 if _run_all() else 1)
