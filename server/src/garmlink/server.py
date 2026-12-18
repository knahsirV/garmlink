"""FastMCP server entry point for Garmin MCP."""

from __future__ import annotations

import time

# Taken before the heavy imports below. Cold starts are almost entirely import
# time on Cloud Run (about 15 s of a 16 s boot in Dec 2026, against about 2 s
# on a laptop), so the startup log splits the boot into phases to show where it goes.
_IMPORT_STARTED = time.perf_counter()

import base64
import hmac
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import AsyncIterator

from dotenv import load_dotenv
from fastmcp import FastMCP
from mcp.types import Icon
from starlette.requests import Request
from starlette.responses import JSONResponse

from .auth_provider import build_auth_provider, resolve_readyz_token
from .client import GarminClient
from .deps import get_garmin_or_none, get_oauth_store, set_client, set_oauth_store
from .icon import ICON_DATA_URI, ICON_SIZES
from .logs import ToolCallLoggingMiddleware, logger, setup_logging
from .tokens import GarminTokenStore
from .tools.daily import mcp as daily_mcp
from .tools.activities import mcp as activities_mcp
from .tools.training import mcp as training_mcp
from .tools.running import mcp as running_mcp
from .tools.cycling import mcp as cycling_mcp
from .tools.swimming import mcp as swimming_mcp
from .tools.strength import mcp as strength_mcp
from .tools.workouts import mcp as workouts_mcp
from .tools.profile import mcp as profile_mcp
from .tools.insights import mcp as insights_mcp
from .tools.coaching import mcp as coaching_tools_mcp
from .tools.changes import mcp as changes_mcp
from .tools.ease import mcp as ease_mcp
from .tools.today import mcp as today_mcp
from .tools.analyses import mcp as analyses_mcp
from .tools.checkins import mcp as checkins_mcp
from .tools.game import mcp as game_mcp
from .tools.plan import has_write_token, mcp as plan_mcp
from .prompts import mcp as coaching_mcp

load_dotenv()

# Phase timings for the startup log, in milliseconds. "imports" is this
# module's own imports; "auth" is building the OAuth provider in main(), which
# is where the Firestore and gRPC client libraries are first imported.
_BOOT_MS: dict[str, float] = {
    "imports": round((time.perf_counter() - _IMPORT_STARTED) * 1000),
}


def _process_age_ms() -> float | None:
    """Milliseconds since this process started, read from /proc (Linux only).

    This covers the interpreter's own start and everything before this module was
    imported, which perf_counter cannot see. None where /proc is missing (macOS).
    """
    try:
        with open("/proc/self/stat") as f:
            # Field 22 is the start time in clock ticks since boot. The fields
            # follow the command name, which is in parentheses and may hold spaces.
            started = int(f.read().rsplit(")", 1)[1].split()[19])
        with open("/proc/uptime") as f:
            uptime = float(f.read().split()[0])
    except (OSError, ValueError, IndexError):
        return None
    return round((uptime - started / os.sysconf("SC_CLK_TCK")) * 1000)


# ---------------------------------------------------------------------------
# Lifespan
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(server: FastMCP) -> AsyncIterator[dict]:
    """Initialise the GarminClient and expose it via the lifespan context."""
    email = os.getenv("GARMIN_EMAIL", "")
    if not email:
        raise RuntimeError("GARMIN_EMAIL environment variable is required")
    password = os.getenv("GARMIN_PASSWORD", "")

    tokens_b64 = os.getenv("GARMIN_TOKENS_JSON", "")
    if tokens_b64:
        # Production: tokens are base64-encoded and stored in an env var.
        token_dir = Path("/tmp/garmin_tokens")
        token_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
        token_file = token_dir / "garmin_tokens.json"
        try:
            token_data = base64.b64decode(tokens_b64)
        except Exception as e:
            raise RuntimeError(f"GARMIN_TOKENS_JSON is not valid base64: {e}") from e
        token_file.write_bytes(token_data)
        tokenstore = str(token_dir)
    else:
        # Local dev: read tokens from the default garminconnect directory.
        tokenstore = str(Path.home() / ".garminconnect")

    # Garmin rotates the refresh token on every refresh, and garminconnect
    # writes the new blob back to `tokenstore` — which above is /tmp, wiped on
    # every cold start of a scale-to-zero service. Persisting rotations to
    # Firestore is what stops the seed in GARMIN_TOKENS_JSON from going stale
    # the first time a token rotates. Same store as the OAuth state, separate
    # collection. None under ALLOW_UNAUTHENTICATED, where `tokenstore` is a
    # real directory that already survives restarts.
    oauth_store = get_oauth_store()
    token_store = GarminTokenStore(oauth_store) if oauth_store is not None else None

    client = GarminClient(
        email=email,
        password=password,
        tokenstore_path=tokenstore,
        token_store=token_store,
    )
    # Deliberately NOT authenticating here. The service scales to zero, so a
    # Garmin round-trip in the startup path is paid on every cold start and a
    # Garmin outage would fail the deploy. The client authenticates on first
    # use and re-authenticates itself when a session dies; /readyz reports
    # where it stands. Config that can be checked without the network (email
    # present, tokens decodable) is still validated above.
    set_client(client)

    logger.info("startup", extra={"fields": {
        # Where a cold start's time went. process_ms is the whole boot up to
        # here, interpreter start included; the gap between it and the sum of the
        # others is Python's own start plus uvicorn.
        "process_ms": _process_age_ms(),
        "import_ms": _BOOT_MS.get("imports"),
        "auth_ms": _BOOT_MS.get("auth"),
        "tools": len(await server.list_tools()),
        "prompts": len(await server.list_prompts()),
        # Which token source won matters: a deploy that silently fell back to
        # the local tokenstore would authenticate as nobody and fail lazily.
        "token_source": "secret" if tokens_b64 else "local_tokenstore",
        "auth": "disabled" if os.getenv("ALLOW_UNAUTHENTICATED") == "1" else "github_oauth",
        # Same reasoning as token_source: a deploy that silently fell back to
        # the ephemeral file store looks healthy and then forces a reconnect
        # after every cold start.
        "storage": "file" if get_oauth_store() is None else "firestore",
        # A deploy where this says "ephemeral" will work until the first
        # token rotation and then fail every cold start.
        "garmin_tokens": "ephemeral" if token_store is None else "firestore",
        # Reads work without a token; writes need one. "readonly" here means
        # adjustments will reach the Garmin calendar but never the plan document.
        "training_plan": "readwrite" if has_write_token() else "readonly",
        # Where the plan lives, as configured. Shown raw, so a typo in
        # PLAN_BACKEND is visible here and not only on the first plan call.
        "plan_store": os.getenv("PLAN_BACKEND", "firestore").strip().lower() or "firestore",
        # Whether the service can recover from a token blob Garmin has started
        # rejecting. garminconnect's login() discards a rejected blob and runs a
        # fresh credential login, but only `if tokens_loaded and username and
        # password` — so "unset" means an expired blob is a hard outage on every
        # tool call until a human re-seeds GARMIN_TOKENS_JSON, rather than one
        # slow call that fixes itself. Logged, not enforced: local dev resumes
        # from a real tokenstore and needs no password.
        "garmin_password": "set" if password else "unset",
    }})

    try:
        yield {"garmin": client}
    finally:
        logger.info("shutdown")
        set_client(None)
        client.close()
        store = get_oauth_store()
        if store is not None:
            # Safe whether or not the store ever opened its client.
            await store.close()
            set_oauth_store(None)


# ---------------------------------------------------------------------------
# FastMCP app
# ---------------------------------------------------------------------------

# Server instructions reach every client, resident, without being invoked —
# unlike prompts, which cost nothing until called but also apply to nothing
# until called. Conventions that must hold for an ad-hoc "how far did I run
# Tuesday?" belong here, not in a prompt and not in one client's CLAUDE.md,
# which is invisible from Claude Desktop and the phone. Keep it short: this is
# resident on every request.
INSTRUCTIONS = """\
Garmin data for one athlete, training for endurance events.

**The training plan is the source of truth.** Goals, race dates, the current
block, the weekly template and the training zones live in a plan document, not
in this server and not in your memory. Call `get_training_plan` before answering
anything training-related.

Call it **even when you believe you already know the answer.** If a memory, a
stored summary, or an earlier turn states the athlete's goal race, current block,
swim status or zones, treat that as stale by construction and fetch anyway — a
remembered training fact was true when it was written and says nothing about
today. Where recall and the plan disagree, the plan wins; say briefly that it
did. Never answer a training question from recall, and never look for the plan
on the web: `get_training_plan` is the only correct route to this document.

**Units.** Report distances in miles and pace in min/mile. Garmin returns metres
and metres per second, so convert: metres / 1609.34 for miles, and 1609.34 /
speed seconds for min/mile. Swimming is the exception — report it in metres and
per-100m, which is how the sport is trained. Power stays in watts, and lifting
stays in pounds — Garmin stores set weight in grams, so a 50lb curl arrives as
22687.

**For "what's today?" call `get_today`.** It has the planned session, recovery,
the Garmin calendar and any conflict between them. Report its conflicts.

**Read the plan against what was actually done.** A prescription and a record of
training are different things, and this athlete's have diverged far enough that
reading the plan alone gives the wrong answer. Before judging a week, call
`get_plan_vs_actual`; for volume over a month or more, `get_session_counts`; before approving a longer run, `get_progression_check`;
before progressing anything, `get_recovery_trend`. Sleep outranks training load
here: under 7 hours a night carries roughly 51% higher injury risk in endurance
athletes, a larger and better-evidenced effect than any acute:chronic ratio.

**Pain is not in Garmin's data.** When the athlete mentions pain or a niggle,
ask where, which side and how bad (1 barely there, 10 can't run on it), then log
it with `save_pain_checkin`. `get_today` reads recent check-ins into the call: 4
or more, or the same spot two days running, makes it easy, and 7 or more makes
it rest. Read `get_pain_checkins` before judging soreness or progressing.

**The training game is `get_game`:** level, XP, records, bonuses, fouls and the
plan's milestones, worked out from history. Following the call earns the same
whatever it says; never suggest training beyond a call to earn XP.

**Garmin does not go back forever.** It holds nothing from before the device was
first used, and answers a longer lookback with less data rather than an error, so
a rate computed over a window that reaches too far back is confidently wrong and
low. The coaching tools report the window they actually covered — quote that one,
not the one requested.

**Keep identity out of the plan.** It is shown in places others may see and has
lived in a public repository, so never write the athlete's birth date, age,
height or body weight into it. Keep FTP, VO2max,
threshold HR and the training zones — the coaching needs those and they identify
far less. `get_user_profile` returns birth date and weight from Garmin; use them
to reason, never to edit the document.

**Writes wait.** Every tool that changes a workout, the calendar or the plan
document shows the change and waits for an explicit yes first.

**To move or skip one planned session, call `preview_session_change`.** Show what
it returns, warnings included, and after a yes call `apply_session_change` with
the same arguments and its `token`. It updates the plan, the log and the Garmin
calendar together, so nothing further needs recording. To make a run easier and
shorter on a day recovery says easy, call `preview_eased_run`, then
`apply_eased_run` after a yes, the same way. Use the separate tools
below only for what it cannot do, such as changing a workout's contents.

**A Garmin-side change is invisible to the plan.** `schedule_workout`,
`unschedule_workout`, `create_workout` and `update_workout` only ever touch the
Garmin calendar — nothing wires them to the plan document, and most requests to
change a workout arrive as an ordinary ask ("swap today's run") rather than
through the `adapt_plan` prompt that has this step built in. So after a calendar
change is applied, check it against the plan's current block and weekly
template; if it departs from what the plan says, offer to record it with
`update_training_plan` as a **separate** step with its own explicit yes — the
plan write is a second write to a second system, not implied by the calendar
confirmation. Skip the offer only when the change matches the plan already.
"""

mcp = FastMCP(
    "garmlink",
    instructions=INSTRUCTIONS,
    lifespan=lifespan,
    icons=[Icon(src=ICON_DATA_URI, sizes=ICON_SIZES)],
)

# Mount all tool sub-servers onto the main app.
mcp.mount(daily_mcp)
mcp.mount(activities_mcp)
mcp.mount(training_mcp)
mcp.mount(running_mcp)
mcp.mount(cycling_mcp)
mcp.mount(swimming_mcp)
mcp.mount(strength_mcp)
mcp.mount(workouts_mcp)
mcp.mount(profile_mcp)
mcp.mount(insights_mcp)
mcp.mount(coaching_tools_mcp)
mcp.mount(today_mcp)
mcp.mount(changes_mcp)
mcp.mount(ease_mcp)
# The training plan document. Not a Garmin tool — it reads and writes the
# plan in Firestore or the plan repo, per PLAN_BACKEND — but it is what the
# coaching prompts read their athlete context from, so it ships with them.
mcp.mount(plan_mcp)
# Saved run analyses: Claude's wording about an activity and the athlete's
# response, the one part of an analysis Garmin and the plan cannot return.
mcp.mount(analyses_mcp)
# Pain check-ins: the one record of how the body feels. get_today reads them.
mcp.mount(checkins_mcp)
# The training game: level, XP, records, bonuses, fouls, milestones, from history.
mcp.mount(game_mcp)

# Coaching workflows, exposed as MCP prompts rather than tools.
mcp.mount(coaching_mcp)

# Registered on the parent, after the mounts. FastMCP runs the parent's
# middleware chain before resolving a tool, and mount aggregation happens during
# resolution — so this one registration covers all 45 mounted tools. (Verified
# in test_logging.py rather than assumed: mounted servers do *not* inherit the
# parent's lifespan, so sub-server inheritance is not something to trust here.)
mcp.add_middleware(ToolCallLoggingMiddleware())


# Set by main(). None means ALLOW_UNAUTHENTICATED=1, and /readyz is open.
_readyz_token: str | None = None


# ---------------------------------------------------------------------------
# Health endpoint
# ---------------------------------------------------------------------------

@mcp.custom_route("/health", methods=["GET"])
async def health(request: Request) -> JSONResponse:
    """Liveness only — deliberately does not touch Garmin.

    Public, like /readyz — FastMCP's RequireAuthMiddleware wraps only /mcp, so
    both custom routes are reachable without a token. Nothing about Garmin's
    availability should be able to make the platform cycle the container. For
    Garmin session state, use /readyz.
    """
    return JSONResponse({"status": "ok"})


@mcp.custom_route("/readyz", methods=["GET"])
async def readyz(request: Request) -> JSONResponse:
    """Garmin session state, for diagnosing a deploy.

    Guarded by READYZ_TOKEN rather than by OAuth. FastMCP's RequireAuthMiddleware
    wraps only the /mcp route — custom routes are registered outside it — so this
    would otherwise be public the moment auth moved to OAuth, exposing Garmin
    session state to anyone who guessed the path.

    A separate secret, not the OAuth token, because an OAuth access token needs
    a browser flow to obtain and this endpoint has to answer from a terminal
    exactly when the OAuth layer is what has broken.

    Reports only — it never triggers an authentication attempt, so before the
    first tool call it honestly says "never". Returns 503 when the last attempt
    failed so `curl -f` is meaningful; nothing gates on it.
    """
    if _readyz_token is not None:
        presented = request.headers.get("Authorization", "")
        # Headers arrive as `str` (decoded latin-1 off the wire), so a non-ASCII
        # `Authorization` value is valid input here. `hmac.compare_digest`
        # raises TypeError comparing two non-ASCII `str`s, which would otherwise
        # 500 instead of 401 and land outside the JSON log pipeline. Comparing
        # bytes sidesteps that entirely.
        if not presented.startswith("Bearer ") or not hmac.compare_digest(
            presented[7:].encode(), _readyz_token.encode()
        ):
            # The presented credential is deliberately never logged.
            logger.warning("auth.reject", extra={"fields": {
                "path": "/readyz", "reason": "bad_readyz_token",
            }})
            return JSONResponse({"error": "Unauthorized"}, status_code=401)

    client = get_garmin_or_none()
    if client is None:
        return JSONResponse({"garmin": "unavailable"}, status_code=503)
    status = client.auth_status()
    code = 503 if status["garmin"] == "error" else 200
    return JSONResponse(status, status_code=code)


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

def main() -> None:
    import uvicorn

    global _readyz_token

    setup_logging()

    port = int(os.getenv("PORT", "8000"))

    # Both fail closed on missing configuration, and both run before the app is
    # built so a misconfigured deploy dies at startup rather than serving.
    auth_started = time.perf_counter()
    auth = build_auth_provider()
    _BOOT_MS["auth"] = round((time.perf_counter() - auth_started) * 1000)
    _readyz_token = resolve_readyz_token()

    if auth is None:
        logger.warning(
            "ALLOW_UNAUTHENTICATED=1 — serving with NO authentication. "
            "Never do this on a public address."
        )
    # `http_app()` reads `self.auth` at call time, so assigning it here keeps
    # `mcp` importable without GitHub credentials — which the test suite needs.
    mcp.auth = auth

    uvicorn.run(build_http_app(), host="0.0.0.0", port=port)


def build_http_app():
    """The ASGI app, serving MCP without sessions (stateless HTTP).

    MCP sessions live in one instance's memory. This service scales to zero
    and runs up to two instances, so a session id the client holds is often
    unknown to the instance that receives it: in Dec 2026 the logs showed a 404
    on the request that woke the service and about 160 quick 400s in two weeks,
    each followed by a new handshake. Stateless, every request
    stands alone and lands on any instance.

    Nothing here needs a session. Tools read the Garmin client from the
    lifespan, which FastMCP enters once at app start and reuses per request,
    and no tool samples, elicits or keeps per-session state. A tool that starts
    doing any of those needs sessions back.
    """
    return mcp.http_app(stateless_http=True)
