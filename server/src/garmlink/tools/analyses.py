"""Saved run analyses: what Claude said about a session, and what the athlete did with it.

The Training today artifact asks Claude to analyse a finished activity. Everything
that analysis reads can be fetched again: the plan, the activity, its splits,
sleep, HRV and recovery. What cannot be fetched again is the analysis itself and
the athlete's answer to it. Those are kept here, so the next analysis (or a chat)
can see a pattern across runs and not contradict an earlier call without saying
why.

A record holds the activity it analysed (ID and date), the findings and one-line
interpretation as written, the suggestion if there was one, and the athlete's
response. It copies no Garmin readings beyond what the wording contains.

The collection is `run_analyses`, in the service's own Firestore, separate from
the plan document and its adjustment log: an analysis is a comment on the
training, not a change to the plan. Storage goes through `AnalysisStore`, so tests
run against `MemoryAnalysisStore` and never reach Firestore.
"""

from __future__ import annotations

import os
import uuid
from datetime import date, datetime, timezone
from typing import Protocol

from fastmcp import FastMCP

mcp = FastMCP("analyses")

COLLECTION = "run_analyses"
RESPONSES = ("accepted", "dismissed", "ignored")

MAX_FINDINGS = 6
MAX_FINDING_CHARS = 300
MAX_INTERPRETATION_CHARS = 400
MAX_SUGGESTION_CHARS = 200
MAX_LIST = 20


class AnalysisStore(Protocol):
    async def create(self, doc_id: str, data: dict) -> None:
        """Write a new record. Never overwrites."""

    async def update(self, doc_id: str, fields: dict) -> bool:
        """Merge fields into a record. False if there is no such record."""

    async def recent(self, limit: int) -> list[dict]:
        """The newest records first, each with its `id`."""


class MemoryAnalysisStore:
    """A dict standing in for Firestore."""

    def __init__(self) -> None:
        self.docs: dict[str, dict] = {}

    async def create(self, doc_id, data):
        if doc_id in self.docs:
            raise ValueError(f"{doc_id} already exists")
        self.docs[doc_id] = dict(data)

    async def update(self, doc_id, fields):
        if doc_id not in self.docs:
            return False
        self.docs[doc_id].update(fields)
        return True

    async def recent(self, limit):
        newest = sorted(self.docs.items(), key=lambda kv: kv[1]["created"], reverse=True)
        return [{"id": k, **v} for k, v in newest[:limit]]


class FirestoreAnalysisStore:
    """The production store. Same credentials as the plan: the runtime service account."""

    def __init__(self, client=None) -> None:
        if client is None:
            from google.cloud import firestore

            client = firestore.AsyncClient(project=os.getenv("GCP_PROJECT") or None)
        self._client = client

    async def create(self, doc_id, data):
        await self._client.collection(COLLECTION).document(doc_id).create(data)

    async def update(self, doc_id, fields):
        from google.api_core.exceptions import NotFound

        try:
            await self._client.collection(COLLECTION).document(doc_id).update(fields)
        except NotFound:
            return False
        return True

    async def recent(self, limit):
        from google.cloud import firestore

        query = (
            self._client.collection(COLLECTION)
            .order_by("created", direction=firestore.Query.DESCENDING)
            .limit(limit)
        )
        return [{"id": snap.id, **snap.to_dict()} async for snap in query.stream()]


_store: AnalysisStore | None = None


def set_analysis_store(store: AnalysisStore | None) -> None:
    """Tests inject a MemoryAnalysisStore here; production builds the Firestore one lazily."""
    global _store
    _store = store


def _analysis_store() -> AnalysisStore:
    global _store
    if _store is None:
        _store = FirestoreAnalysisStore()
    return _store


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _text(value: str | None, limit: int, name: str) -> str | None:
    if value is None:
        return None
    value = value.strip()
    if not value:
        return None
    if len(value) > limit:
        raise ValueError(f"{name} is {len(value)} characters; keep it under {limit}.")
    return value


@mcp.tool()
async def save_run_analysis(
    activity_id: int,
    activity_date: str,
    findings: list[str],
    interpretation: str,
    suggestion: str | None = None,
) -> dict:
    """
    Save one analysis of a finished activity, as it was shown to the athlete.
    Call once per analysis, after it is shown; never retry a failed save. Returns
    the record's `id`, which set_run_analysis_response needs. Store only Claude's
    own words: the activity's data stays in Garmin and is fetched again.

    Args:
        activity_id: The Garmin activity ID that was analysed.
        activity_date: The activity's local date, YYYY-MM-DD.
        findings: The findings as shown, 1 to 6 short sentences.
        interpretation: The one-line reading of what the findings mean.
        suggestion: The one change suggested to the plan, if any.
    """
    try:
        date.fromisoformat(activity_date)
        if not findings or len(findings) > MAX_FINDINGS:
            raise ValueError(f"Give 1 to {MAX_FINDINGS} findings, not {len(findings)}.")
        kept = [_text(f, MAX_FINDING_CHARS, "A finding") for f in findings]
        if any(f is None for f in kept):
            raise ValueError("A finding is empty.")
        record = {
            "activity_id": int(activity_id),
            "activity_date": activity_date,
            "findings": kept,
            "interpretation": _text(interpretation, MAX_INTERPRETATION_CHARS, "The interpretation"),
            "suggestion": _text(suggestion, MAX_SUGGESTION_CHARS, "The suggestion"),
            "response": None,
            "responded": None,
            "created": _now(),
        }
        if record["interpretation"] is None:
            raise ValueError("The interpretation is empty.")
    except ValueError as exc:
        return {"error": f"{exc} Nothing was saved."}

    doc_id = uuid.uuid4().hex
    try:
        await _analysis_store().create(doc_id, record)
    except Exception as exc:  # noqa: BLE001 - reported, not raised, like the plan tools
        return {"error": f"Could not save the analysis: {type(exc).__name__}. Nothing was saved."}
    return {"id": doc_id, "saved": record["created"]}


@mcp.tool()
async def set_run_analysis_response(analysis_id: str, response: str) -> dict:
    """
    Record what the athlete did with a saved analysis's suggestion. Call once,
    when they act on it; never retry a failed call. A later call replaces the
    earlier response.

    Args:
        analysis_id: The `id` save_run_analysis returned.
        response: "accepted", "dismissed" or "ignored".
    """
    if response not in RESPONSES:
        return {"error": f"response must be one of {', '.join(RESPONSES)}, not {response!r}."}
    responded = _now()
    try:
        found = await _analysis_store().update(
            analysis_id, {"response": response, "responded": responded}
        )
    except Exception as exc:  # noqa: BLE001
        return {"error": f"Could not save the response: {type(exc).__name__}."}
    if not found:
        return {"error": f"No saved analysis has the id {analysis_id!r}."}
    return {"id": analysis_id, "response": response, "responded": responded}


@mcp.tool()
async def get_run_analyses(limit: int = 8) -> dict:
    """
    The most recent saved run analyses, newest first: what was found, the
    interpretation, the suggestion, and whether the athlete accepted, dismissed
    or ignored it. Read these before a new analysis so it builds on the earlier
    ones and says so when it disagrees with one. Fetch the activities themselves
    with get_activity; the records hold only the wording.

    Args:
        limit: How many to return, 1 to 20 (default 8).
    """
    limit = max(1, min(MAX_LIST, int(limit)))
    try:
        records = await _analysis_store().recent(limit)
    except Exception as exc:  # noqa: BLE001
        return {"error": f"Could not read saved analyses: {type(exc).__name__}."}
    return {
        "analyses": [{k: v for k, v in r.items() if v is not None} for r in records],
        "note": (
            "Each record is Claude's earlier wording about one activity, and the "
            "athlete's response to its suggestion. A missing response means none "
            "was recorded."
        ),
    }
