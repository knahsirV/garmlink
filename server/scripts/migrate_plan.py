"""Import the training plan from a training-plan git checkout into Firestore.

    python scripts/migrate_plan.py --repo ../../training-plan            # dry run
    python scripts/migrate_plan.py --repo ../../training-plan --write    # import

Reads two things from the checkout, never from the GitHub API:

- **The current parts** (`content/plan.md`, `reference.md`, `log.md`, or
  whatever TRAINING_PLAN_PATHS names) at `--ref`. They become version 1.
- **Every past day**, from the first commit of the primary part through
  yesterday, as the plan stood at the end of that day: the newest commit to the
  primary part before midnight in ATHLETE_TIMEZONE, read with the same
  `planned_session` the server uses. That is exactly what `get_plan_vs_actual`
  answers today from GitHub's commit history, written down once so that the
  history is no longer needed.

A dry run prints what it would import and writes nothing. `--write` imports
into the Firestore project from Application Default Credentials (or
`--project`), and refuses if a plan is already there. Then set
PLAN_BACKEND=firestore on the service.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import subprocess
import sys
from datetime import date, datetime, time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from garmlink import plan_store  # noqa: E402
from garmlink.schedule import planned_session  # noqa: E402
from garmlink.tools.plan import _config  # noqa: E402


def git(repo: Path, *args: str) -> str:
    return subprocess.run(
        ["git", "-C", str(repo), *args], check=True, capture_output=True, text=True
    ).stdout


def show(repo: Path, ref: str, path: str) -> str | None:
    try:
        return git(repo, "show", f"{ref}:{path}")
    except subprocess.CalledProcessError:
        return None


def history(repo: Path, ref: str, path: str) -> list[tuple[datetime, str]]:
    """Commits touching `path`, newest first, with their committer dates."""
    out = git(repo, "log", "--format=%H %cI", ref, "--", path)
    return [
        (datetime.fromisoformat(when), sha)
        for sha, when in (line.split() for line in out.splitlines() if line.strip())
    ]


def past_days(
    repo: Path, ref: str, path: str, zone: ZoneInfo, yesterday: date
) -> tuple[dict[date, dict | None], dict]:
    """What the plan said for each past day, and a summary of how it was read."""
    commits = history(repo, ref, path)
    if not commits:
        raise SystemExit(f"{path} has no history at {ref}.")
    first = commits[-1][0].astimezone(zone).date()
    texts: dict[str, str | None] = {}
    days: dict[date, dict | None] = {}
    day = first
    while day <= yesterday:
        cutoff = datetime.combine(day + timedelta(days=1), time(), tzinfo=zone)
        sha = next((sha for when, sha in commits if when < cutoff), None)
        if sha and sha not in texts:
            texts[sha] = show(repo, sha, path)
        text = texts.get(sha) if sha else None
        days[day] = planned_session(text, day) if text else None
        day += timedelta(days=1)
    planned = sum(1 for p in days.values() if p)
    return days, {
        "first_day": first.isoformat(), "last_day": yesterday.isoformat(),
        "days": len(days), "days_with_a_plan": planned,
        "versions_read": len(texts),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--repo", required=True, type=Path,
                        help="a local clone of knahsirV/training-plan, full history")
    parser.add_argument("--ref", default="origin/main", help="branch or commit to read")
    parser.add_argument("--write", action="store_true", help="import into Firestore")
    parser.add_argument("--project", default=os.getenv("GCP_PROJECT"),
                        help="Firestore project (default: GCP_PROJECT or ADC)")
    parser.add_argument("--today", type=date.fromisoformat,
                        help="override today's date (YYYY-MM-DD), for checking")
    parser.add_argument("--dump", type=Path,
                        help="also write what would be imported to this JSON file")
    args = parser.parse_args()

    if git(args.repo, "rev-parse", "--is-shallow-repository").strip() == "true":
        raise SystemExit("The clone is shallow, so its history is incomplete. "
                         "Run `git fetch --unshallow` in it first.")

    zone = ZoneInfo(os.getenv("ATHLETE_TIMEZONE", "America/New_York"))
    today = args.today or datetime.now(zone).date()
    yesterday = today - timedelta(days=1)
    paths = _config()["paths"]
    sha = git(args.repo, "rev-parse", args.ref).strip()

    parts = []
    for path in paths:
        text = show(args.repo, args.ref, path)
        if text is None:
            if path == paths[0]:
                raise SystemExit(f"No {path} at {args.ref}.")
            print(f"  (no {path} at {args.ref}; skipped)")
            continue
        parts.append({"path": path, "markdown": text})

    days, summary = past_days(args.repo, args.ref, paths[0], zone, yesterday)
    summary.update({
        "ref": f"{args.ref} ({sha[:7]})",
        "parts": {p["path"]: len(p["markdown"]) for p in parts},
        "frozen_through": yesterday.isoformat(),
    })
    print(json.dumps(summary, indent=2))
    for day in sorted(days)[-7:]:
        planned = days[day]
        print(f"  {day:%a %Y-%m-%d}  {planned['session'] if planned else '(no plan)'}")

    if args.dump:
        args.dump.write_text(json.dumps({
            "summary": summary, "parts": parts,
            "days": {d.isoformat(): p for d, p in sorted(days.items())},
        }, indent=1))
        print(f"wrote {args.dump}")

    if not args.write:
        print("Dry run: nothing was written. Add --write to import.")
        return 0

    from google.cloud import firestore

    store = plan_store.FirestoreStore(firestore.AsyncClient(project=args.project))
    try:
        written = asyncio.run(plan_store.import_plan(
            store, parts, days, yesterday,
            f"imported from training-plan {sha[:7]}"))
    except plan_store.PlanStoreError as exc:
        print(exc)
        return 1
    print(f"Imported {written} documents. Set PLAN_BACKEND=firestore on the service.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
