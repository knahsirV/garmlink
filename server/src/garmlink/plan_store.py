"""The training plan in Firestore: its text, every version, and a frozen record of past days.

Replaces the GitHub repository as the plan's home when PLAN_BACKEND=firestore.
Three things are kept:

- **The parts** (`plan_parts/<id>`): the same three markdown files the repo held,
  each with a `version` that stands in for git's blob sha. A write names the
  version it was based on and is refused if that is no longer current, exactly as
  a stale sha was.
- **Every version** (`plan_parts/<id>/versions/<n>`): a full copy per write, so
  nothing is lost and any earlier text can be read back.
- **Past days** (`plan_days/<YYYY-MM-DD>`): what the plan said for each day, as
  `schedule.planned_session` reads it. This replaces reading old commits. The rule
  that makes it correct is **freeze on write**: before any write changes the
  text, every day since the last freeze is recorded from the text that stood on
  it. A day after the last freeze has had the current text all along, so it is
  read from that. `state.frozen_through` is the last recorded day.

Every write is one Firestore transaction: the version checks, the frozen days,
the new text and its version copies commit together or not at all. That is what
lets a session change write the plan and its log as one step.

Storage goes through `DocStore`, so tests run against `MemoryStore` and nothing
here needs a network.
"""

from __future__ import annotations

import os
from datetime import date, datetime, timedelta, timezone
from typing import Callable, Protocol

from .schedule import planned_session

__all__ = [
    "DocStore",
    "FirestoreStore",
    "MemoryStore",
    "PlanStoreError",
    "StaleWrite",
    "frozen_days",
    "import_plan",
    "load_parts",
    "planned_as_of",
    "write_parts",
]

PARTS = "plan_parts"
DAYS = "plan_days"
STATE = "plan_meta/state"

# One transaction holds at most 500 writes. A gap this long between writes means
# the freeze has not run for over a year, which is a bug, not a quiet backlog.
MAX_FREEZE_DAYS = 400


class PlanStoreError(Exception):
    """A plan read or write that failed, as a sentence."""


class StaleWrite(PlanStoreError):
    """The base version is no longer current: someone else wrote in between."""


# ---------------------------------------------------------------------------
# Storage
# ---------------------------------------------------------------------------

Snapshot = dict[str, dict | None]
Writes = dict[str, dict]


class DocStore(Protocol):
    async def get(self, paths: list[str]) -> Snapshot:
        """Each document by path, or None where it does not exist."""

    async def transact(
        self, paths: list[str], decide: Callable[[Snapshot], Writes]
    ) -> Writes:
        """Read `paths`, call `decide` with them, write what it returns, atomically.

        `decide` raises to abort. A concurrent change to any path read makes the
        store retry `decide` with the new values.
        """


class MemoryStore:
    """A dict standing in for Firestore. Single-process, so trivially atomic."""

    def __init__(self, docs: dict[str, dict] | None = None) -> None:
        self.docs: dict[str, dict] = dict(docs or {})

    async def get(self, paths: list[str]) -> Snapshot:
        return {p: dict(self.docs[p]) if p in self.docs else None for p in paths}

    async def transact(self, paths, decide):
        writes = decide(await self.get(paths))
        self.docs.update({p: dict(v) for p, v in writes.items()})
        return writes


class FirestoreStore:
    """The production store, on the service's own Firestore database.

    Credentials are Application Default Credentials, which on Cloud Run is the
    runtime service account that already holds the Garmin tokens and OAuth state.
    """

    def __init__(self, client=None) -> None:
        if client is None:
            from google.cloud import firestore

            client = firestore.AsyncClient(project=os.getenv("GCP_PROJECT") or None)
        self._client = client

    async def get(self, paths: list[str]) -> Snapshot:
        refs = [self._client.document(p) for p in paths]
        found = {}
        async for snap in self._client.get_all(refs):
            found[snap.reference.path] = snap.to_dict() if snap.exists else None
        return {p: found.get(p) for p in paths}

    async def transact(self, paths, decide):
        from google.cloud import firestore

        refs = [self._client.document(p) for p in paths]

        @firestore.async_transactional
        async def run(tx):
            snaps = {}
            async for snap in self._client.get_all(refs, transaction=tx):
                snaps[snap.reference.path] = snap.to_dict() if snap.exists else None
            writes = decide({p: snaps.get(p) for p in paths})
            for path, data in writes.items():
                tx.set(self._client.document(path), data)
            return writes

        return await run(self._client.transaction())


# ---------------------------------------------------------------------------
# Paths and versions
# ---------------------------------------------------------------------------

def part_doc(path: str) -> str:
    """A Firestore document ID cannot contain '/', so 'content/plan.md' is escaped."""
    return f"{PARTS}/{path.replace('/', '__')}"


def day_doc(day: date) -> str:
    return f"{DAYS}/{day.isoformat()}"


def sha_of(part: dict | None) -> str:
    """The version as the tools see it. Same role as git's blob sha."""
    return f"v{part['version']}" if part else ""


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


# ---------------------------------------------------------------------------
# Reads
# ---------------------------------------------------------------------------

async def load_parts(store: DocStore, paths: list[str]) -> list[dict]:
    """The current parts in configured order, in the shape the GitHub backend used.

    Raises PlanStoreError if the primary part (the first path) is missing.
    """
    docs = await store.get([part_doc(p) for p in paths])
    parts = [
        {"path": p, "markdown": doc["markdown"], "sha": sha_of(doc)}
        for p in paths if (doc := docs[part_doc(p)])
    ]
    if not parts or parts[0]["path"] != paths[0]:
        raise PlanStoreError(
            f"No plan in Firestore at {paths[0]}. Run scripts/migrate_plan.py to "
            "import it, or set PLAN_BACKEND=github."
        )
    return parts


async def planned_as_of(
    store: DocStore, days: list[date], current: str
) -> dict[date, dict | None]:
    """What the plan said for each day, as it stood at the end of that day.

    A frozen day comes from its record; a day after the last freeze from
    `current`, the primary part's text, which has stood since then.
    """
    if not days:
        return {}
    state = (await store.get([STATE]))[STATE] or {}
    through = state.get("frozen_through")
    through = date.fromisoformat(through) if through else None
    frozen = [d for d in days if through and d <= through]
    records = await store.get([day_doc(d) for d in frozen])
    out: dict[date, dict | None] = {}
    for d in days:
        if d in frozen:
            record = records[day_doc(d)]
            # No record inside the frozen range: the plan did not exist yet.
            out[d] = record.get("planned") if record else None
        else:
            out[d] = planned_session(current, d)
    return out


# ---------------------------------------------------------------------------
# Writes
# ---------------------------------------------------------------------------

def frozen_days(text: str | None, start: date, end: date) -> Writes:
    """Day records for start..end inclusive, all read from one text."""
    out: Writes = {}
    day = start
    while day <= end:
        out[day_doc(day)] = {"planned": planned_session(text, day) if text else None}
        day += timedelta(days=1)
    return out


async def write_parts(
    store: DocStore,
    paths: list[str],
    writes: list[dict],
    message: str,
    today: date,
) -> list[dict]:
    """Write one or more parts as one transaction, freezing past days first.

    `writes` items are {path, markdown, base_sha}; base_sha "" creates a part.
    Returns [{path, sha}] for what was written. Raises StaleWrite if any base is
    no longer current, in which case nothing is written.
    """
    primary = paths[0]
    targets = [w["path"] for w in writes]
    read = [STATE] + [part_doc(p) for p in dict.fromkeys([primary, *targets])]

    def decide(snap: Snapshot) -> Writes:
        out: Writes = {}
        for w in writes:
            current = snap[part_doc(w["path"])]
            if sha_of(current) != w["base_sha"]:
                raise StaleWrite(
                    f"{w['path']} changed since it was read "
                    f"(now {sha_of(current) or 'missing'}, expected "
                    f"{w['base_sha'] or 'missing'})."
                )

        # Freeze every day since the last freeze from the text that stood on it.
        state = dict(snap[STATE] or {})
        yesterday = today - timedelta(days=1)
        through = state.get("frozen_through")
        start = date.fromisoformat(through) + timedelta(days=1) if through else None
        if start and start <= yesterday:
            if (yesterday - start).days > MAX_FREEZE_DAYS:
                raise PlanStoreError(
                    f"{(yesterday - start).days} days are waiting to be frozen; "
                    "refusing to guess at them in one write."
                )
            old = snap[part_doc(primary)]
            out.update(frozen_days(old["markdown"] if old else None, start, yesterday))
        if start is None or start <= yesterday:
            state["frozen_through"] = yesterday.isoformat()

        at = _now()
        for w in writes:
            current = snap[part_doc(w["path"])]
            version = (current["version"] if current else 0) + 1
            record = {"path": w["path"], "markdown": w["markdown"],
                      "version": version, "message": message, "updated_at": at}
            out[part_doc(w["path"])] = record
            out[f"{part_doc(w['path'])}/versions/{version:06d}"] = record
        state["updated_at"] = at
        out[STATE] = state
        return out

    done = await store.transact(read, decide)
    return [{"path": w["path"], "sha": sha_of(done[part_doc(w["path"])])} for w in writes]


async def import_plan(
    store: DocStore,
    parts: list[dict],
    days: dict[date, dict | None],
    frozen_through: date,
    message: str,
) -> int:
    """Seed an empty store: the parts as version 1, and the given past days.

    Refuses if a plan is already there, so a second run cannot overwrite edits
    made since the first. Returns the number of documents written.
    """
    at = _now()
    seeded: Writes = {}
    for part in parts:
        record = {"path": part["path"], "markdown": part["markdown"], "version": 1,
                  "message": message, "updated_at": at}
        seeded[part_doc(part["path"])] = record
        seeded[f"{part_doc(part['path'])}/versions/{1:06d}"] = record
    for day, planned in days.items():
        seeded[day_doc(day)] = {"planned": planned}
    seeded[STATE] = {"frozen_through": frozen_through.isoformat(),
                     "imported_at": at, "updated_at": at}

    # Firestore caps a transaction at 500 writes and the import is several
    # hundred day records, so the bulk goes in chunks and the state document,
    # which is what marks the import as done, goes last. A run that dies halfway
    # leaves no state, so it can simply be run again.
    if (await store.get([STATE]))[STATE] is not None:
        raise PlanStoreError("A plan is already in Firestore; nothing was imported.")
    items = [(k, v) for k, v in seeded.items() if k != STATE]
    for i in range(0, len(items), 400):
        chunk = dict(items[i:i + 400])
        await store.transact([], lambda _snap, c=chunk: c)

    def finish(snap: Snapshot) -> Writes:
        if snap[STATE] is not None:
            raise PlanStoreError("A plan is already in Firestore; nothing was imported.")
        return {STATE: seeded[STATE]}

    await store.transact([STATE], finish)
    return len(seeded)
