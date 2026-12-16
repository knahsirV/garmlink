"""The plan in Firestore: versions, frozen past days, and writes that land together.

Runs standalone (`python tests/test_plan_store.py`) or under pytest. Offline:
`MemoryStore` stands in for Firestore, and Garmin is the stateful fake from
test_changes, so the same session-change scenarios run on both backends.
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from fastmcp import Client  # noqa: E402
from test_changes import LOG, MOVE, PLAN, World, _says  # noqa: E402
from test_schedule import OLD_PLAN  # noqa: E402

import garmlink.deps as deps  # noqa: E402
import garmlink.tools.plan as plan_tool  # noqa: E402
import garmlink.tools.today as today_tool  # noqa: E402
from garmlink import plan_store  # noqa: E402
from garmlink.plan_store import (  # noqa: E402
    STATE,
    MemoryStore,
    PlanStoreError,
    StaleWrite,
    day_doc,
    import_plan,
    part_doc,
    planned_as_of,
    write_parts,
)
from garmlink.schedule import planned_session  # noqa: E402

PATHS = ["content/plan.md", "content/log.md"]


def _d(text: str) -> date:
    return date.fromisoformat(text)


def _run(coro):
    return asyncio.run(coro)


def _seeded(plan: str = PLAN, frozen_through: str = "2027-01-03", days=None) -> MemoryStore:
    store = MemoryStore()
    _run(import_plan(
        store,
        [{"path": "content/plan.md", "markdown": plan},
         {"path": "content/log.md", "markdown": LOG}],
        days or {},
        _d(frozen_through),
        "imported",
    ))
    return store


# --- Versions -----------------------------------------------------------------

def test_an_import_reads_back_as_version_one():
    parts = _run(plan_store.load_parts(_seeded(), PATHS))
    assert [(p["path"], p["sha"]) for p in parts] == [
        ("content/plan.md", "v1"), ("content/log.md", "v1")], parts
    assert parts[0]["markdown"] == PLAN


def test_a_second_import_is_refused():
    store = _seeded()
    try:
        _run(import_plan(store, [{"path": "content/plan.md", "markdown": "# x"}],
                         {}, _d("2027-01-03"), "again"))
    except PlanStoreError as exc:
        assert "already" in str(exc)
    else:
        raise AssertionError("a second import overwrote the plan")
    assert _run(plan_store.load_parts(store, PATHS))[0]["markdown"] == PLAN


def test_a_write_bumps_the_version_and_keeps_the_old_one():
    store = _seeded()
    out = _run(write_parts(store, PATHS, [
        {"path": "content/plan.md", "markdown": PLAN + "\nmore\n", "base_sha": "v1"}],
        "edit", _d("2027-01-05")))
    assert out == [{"path": "content/plan.md", "sha": "v2"}], out
    assert store.docs[part_doc("content/plan.md") + "/versions/000001"]["markdown"] == PLAN
    assert store.docs[part_doc("content/plan.md") + "/versions/000002"]["message"] == "edit"


def test_a_stale_base_writes_nothing_at_all():
    """The plan is current but the log is not: neither may land."""
    store = _seeded()
    before = dict(store.docs)
    try:
        _run(write_parts(store, PATHS, [
            {"path": "content/plan.md", "markdown": "# new", "base_sha": "v1"},
            {"path": "content/log.md", "markdown": "## new log", "base_sha": "v7"},
        ], "both", _d("2027-01-05")))
    except StaleWrite as exc:
        assert "content/log.md" in str(exc), exc
    else:
        raise AssertionError("a stale base was written")
    assert store.docs == before


def test_a_missing_plan_says_how_to_import_it():
    try:
        _run(plan_store.load_parts(MemoryStore(), PATHS))
    except PlanStoreError as exc:
        assert "migrate_plan.py" in str(exc), exc
    else:
        raise AssertionError("an empty store read as a plan")


# --- Past days ----------------------------------------------------------------

def test_a_write_freezes_the_days_before_it_with_the_old_text():
    """OLD_PLAN stood until Jan 5's write. Jan 4 must stay what OLD_PLAN said."""
    store = _seeded(plan=OLD_PLAN, frozen_through="2027-01-02")
    _run(write_parts(store, PATHS, [
        {"path": "content/plan.md", "markdown": PLAN, "base_sha": "v1"}],
        "new plan", _d("2027-01-05")))
    assert store.docs[STATE]["frozen_through"] == "2027-01-04"
    jan4 = _d("2027-01-04")
    got = _run(planned_as_of(store, [jan4, _d("2027-01-05")], PLAN))
    assert got[jan4] == planned_session(OLD_PLAN, jan4), got[jan4]
    assert got[jan4] != planned_session(PLAN, jan4), "the new text leaked into the past"
    assert got[_d("2027-01-05")] == planned_session(PLAN, _d("2027-01-05"))


def test_days_since_the_last_write_are_read_from_the_current_text():
    store = _seeded(frozen_through="2027-01-02")
    day = _d("2027-01-04")
    assert _run(planned_as_of(store, [day], PLAN))[day] == planned_session(PLAN, day)


def test_a_frozen_day_with_no_record_had_no_plan():
    store = _seeded(frozen_through="2027-01-03")
    day = _d("2026-11-01")
    assert _run(planned_as_of(store, [day], PLAN)) == {day: None}


def test_imported_history_is_what_past_days_read():
    day = _d("2027-01-02")
    store = _seeded(frozen_through="2027-01-03",
                    days={day: {"session": "Run: Easy 9mi", "source": "dated", "parts": []}})
    assert _run(planned_as_of(store, [day], PLAN))[day]["session"] == "Run: Easy 9mi"


def test_a_second_write_on_the_same_day_freezes_nothing_new():
    store = _seeded(frozen_through="2027-01-04")
    for base in ("v1", "v2"):
        _run(write_parts(store, PATHS, [
            {"path": "content/plan.md", "markdown": PLAN + base, "base_sha": base}],
            "edit", _d("2027-01-05")))
    assert store.docs[STATE]["frozen_through"] == "2027-01-04"
    assert day_doc(_d("2027-01-05")) not in store.docs


# --- Through the tools --------------------------------------------------------

class FirestoreWorld(World):
    """The test_changes world, with the plan in a MemoryStore instead of GitHub."""

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.store = _seeded(frozen_through="2027-01-04")

    def run(self, tool, **args):
        import garmlink.server as server

        saved = server.GarminClient, today_tool._today, os.environ.get("PLAN_BACKEND")
        os.environ["PLAN_BACKEND"] = "firestore"
        today_tool._today = lambda: _d("2027-01-05")
        server.GarminClient = lambda **_kw: self
        plan_tool.set_plan_store(self.store)
        fail_log = "content/log.md" in self.fail
        if fail_log:
            # A store that refuses the whole transaction, as Firestore would.
            async def refuse(paths, decide):
                raise RuntimeError("unavailable")
            self.store.transact = refuse

        async def go():
            async with Client(server.mcp) as c:
                return json.loads((await c.call_tool(tool, args)).content[0].text)

        try:
            return asyncio.run(go())
        finally:
            server.GarminClient, today_tool._today = saved[0], saved[1]
            if saved[2] is None:
                os.environ.pop("PLAN_BACKEND", None)
            else:
                os.environ["PLAN_BACKEND"] = saved[2]
            plan_tool.set_plan_store(None)
            if fail_log:
                del self.store.transact
            deps.set_client(None)
            for path in PATHS:
                doc = self.store.docs.get(part_doc(path))
                if doc:
                    self.files[path] = doc["markdown"]


def test_a_move_writes_the_plan_and_its_log_as_one_version_each():
    w = FirestoreWorld()
    out = w.change(**MOVE, reason="late meeting")
    assert out["status"] == "done", out
    assert w.days() == ["2027-01-06"], w.calendar
    assert _says(w.files["content/plan.md"], "2027-01-05") == "Rest"
    assert "Run: Quality moved from Tue Jan 5 to Wed Jan 6" in w.files["content/log.md"]
    assert w.store.docs[part_doc("content/plan.md")]["version"] == 2
    assert w.store.docs[part_doc("content/log.md")]["version"] == 2
    assert "commit_url" not in out, out


def test_a_failed_write_changes_neither_the_plan_nor_the_log():
    w = FirestoreWorld(fail=["content/log.md"])
    out = w.change(**MOVE)
    assert "not changed" in out["error"], out
    assert w.store.docs[part_doc("content/plan.md")]["version"] == 1
    assert w.store.docs[part_doc("content/log.md")]["version"] == 1
    # The calendar entry added first was taken back off.
    assert w.days() == ["2027-01-05"], w.calendar


def test_the_plan_tool_reads_from_firestore():
    w = FirestoreWorld()
    out = w.run("get_training_plan")
    assert out["store"] == "firestore" and out["sha"] == "v1", out
    assert [p["sha"] for p in out["parts"]] == ["v1", "v1"], out


def test_a_plan_edit_without_a_github_token_is_written():
    w = FirestoreWorld()
    saved = os.environ.pop("TRAINING_PLAN_GITHUB_TOKEN", None)
    try:
        out = w.run("update_training_plan", markdown=PLAN + "\n- one more line\n",
                    base_sha="v1", message="note", path="content/plan.md")
    finally:
        if saved is not None:
            os.environ["TRAINING_PLAN_GITHUB_TOKEN"] = saved
    assert out["status"] == "written" and out["sha"] == "v2", out


def test_past_days_are_judged_by_the_frozen_record():
    w = FirestoreWorld()
    jan4 = _d("2027-01-04")
    w.store.docs[day_doc(jan4)] = {"planned": planned_session(OLD_PLAN, jan4)}
    out = w.run("get_plan_vs_actual", days=2, end_date="2027-01-05")
    monday = out["sessions"][0]
    assert monday["planned"] == planned_session(OLD_PLAN, jan4)["session"], out
    assert "warning" not in out, out


def test_an_unknown_backend_is_an_error_not_a_guess():
    saved = os.environ.get("PLAN_BACKEND")
    os.environ["PLAN_BACKEND"] = "s3"
    try:
        out = _run(plan_tool.update_training_plan(PLAN, "x", "m"))
        assert "PLAN_BACKEND" in out["error"], out
        assert plan_tool.has_write_token() is False
    finally:
        if saved is None:
            os.environ.pop("PLAN_BACKEND")
        else:
            os.environ["PLAN_BACKEND"] = saved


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
