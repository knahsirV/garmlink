"""What the plan says to do on a given day, and whether it was done.

The one place garmlink reads the plan's structure; `tools/plan.py` stays blind to
it on purpose. The shapes are the ones the artifact already depends on (see
CLAUDE.md and `web/plan-lib/plan.js`): tables are bound by their
column names, never by heading, and anything that cannot be read comes back as
None rather than as a guess.

Pure functions: no client, no I/O, no clock.
"""

from __future__ import annotations

import re
from datetime import date, timedelta

__all__ = [
    "block_info",
    "calendar_entry",
    "calendar_sessions",
    "cells",
    "compare",
    "conflicts",
    "easy_hr_cap",
    "find_table",
    "hr_flag",
    "parse_day",
    "planned_session",
    "read_tables",
]

_MONTHS = ("jan", "feb", "mar", "apr", "may", "jun",
           "jul", "aug", "sep", "oct", "nov", "dec")

# Strength first: "Strength: Posterior Chain (no run)" is a lift.
_SPORTS = (
    ("strength", ("strength", "lift", "anterior chain", "posterior chain")),
    ("swimming", ("swim",)),
    ("cycling", ("bike", "spin", "cycling", "ride")),
    ("running", ("run", "shakeout")),
)
_KINDS = {
    "strength": ("upper", "anterior", "posterior", "full body"),
    "running": ("quality", "long", "easy", "recovery", "tempo", "threshold", "race"),
    "cycling": ("easy", "long", "interval", "sweet spot", "vo2max"),
    "swimming": ("technique",),
}
EASY_KINDS = {"easy", "long", "recovery"}

# A run counts as over plan past both of these, so GPS drift on a short run does
# not trip it.
OVER_RATIO, OVER_MILES = 1.10, 0.25
SHORT_RATIO = 0.75
# An easy run was not easy if its average broke the cap or a third of it was
# spent above it. One hill is not a third of a run.
ABOVE_EASY_SHARE = 1 / 3
# Further apart than this it is a different session, not the same one moved.
MOVED_WITHIN_DAYS = 3


# ---------------------------------------------------------------------------
# Reading the document
# ---------------------------------------------------------------------------

def _plain(text: str) -> str:
    return re.sub(r"[*_`]", "", text).strip()


def cells(line: str) -> list[str]:
    return [_plain(c) for c in line.strip().strip("|").split("|")]


def read_tables(markdown: str) -> list[dict]:
    """Every pipe table, with the heading it sits under."""
    lines = markdown.splitlines()
    heading, out, i = "", [], 0
    while i < len(lines):
        line = lines[i]
        if line.startswith("#"):
            heading = _plain(line.lstrip("#"))
        is_table = (
            line.lstrip().startswith("|")
            and i + 1 < len(lines)
            and re.fullmatch(r"\s*\|[\s:|-]+\|\s*", lines[i + 1])
        )
        if not is_table:
            i += 1
            continue
        headers = [h.lower() for h in cells(line)]
        i += 2
        rows, first_line = [], i
        while i < len(lines) and lines[i].lstrip().startswith("|"):
            rows.append(dict(zip(headers, cells(lines[i]))))
            i += 1
        out.append({"heading": heading, "headers": headers, "rows": rows,
                    "first_line": first_line})
    return out


def find_table(tables: list[dict], *names: str) -> dict | None:
    """The first table carrying these columns, the same rule the app uses."""
    return next((t for t in tables if all(n in t["headers"] for n in names)), None)


def parse_day(text: str, near: date) -> date | None:
    """"Dec 8" or "Tue Dec 8" as the occurrence closest to `near`.

    The plan writes no years, and no table in it spans half of one.
    """
    m = re.fullmatch(r"(?:[A-Za-z]{3,9}\.?\s+)?([A-Za-z]{3,9})\.?\s+(\d{1,2})", text.strip())
    if not m or m[1][:3].lower() not in _MONTHS:
        return None
    month = _MONTHS.index(m[1][:3].lower()) + 1
    found = []
    for year in (near.year - 1, near.year, near.year + 1):
        try:
            found.append(date(year, month, int(m[2])))
        except ValueError:
            continue
    return min(found, key=lambda d: abs(d - near)) if found else None


def _covers(text: str, day: date) -> bool:
    """Whether "Dec 16" or "Dec 19 – Jan 1" includes the day."""
    ends = [parse_day(part, day) for part in re.split(r"\s*[–—]\s*|\s+-\s+", text)]
    if not ends or len(ends) > 2 or None in ends:
        return False
    if len(ends) == 1:
        return ends[0] == day
    start, end = ends
    if end < start:
        # The two ends landed in different years around `day`.
        return day >= start or day <= end
    return start <= day <= end


def _progression_row(tables: list[dict], day: date) -> dict | None:
    """The row whose week holds the day. Each row is dated by its long run."""
    table = find_table(tables, "week", "date", "distance")
    for row in table["rows"] if table else []:
        ends = parse_day(row.get("date", ""), day)
        if ends and ends - timedelta(days=6) <= day <= ends:
            return row
    return None


def _number(text: str | None) -> float | None:
    m = re.search(r"\d+(?:\.\d+)?", text or "")
    return float(m[0]) if m else None


def _stated_miles(text: str) -> float | None:
    miles = re.search(r"(\d+(?:\.\d+)?)\s*mi\b", text)
    if miles:
        return float(miles[1])
    km = re.search(r"(\d+(?:\.\d+)?)\s*k\b", text, re.IGNORECASE)
    return round(float(km[1]) * 0.621371, 1) if km else None


def _classify(text: str) -> tuple[str | None, str | None]:
    low = text.lower()
    for sport, words in _SPORTS:
        if any(re.search(r"\b" + w, low) for w in words):
            kind = next((k for k in _KINDS[sport] if re.search(r"\b" + k, low)), None)
            return sport, kind
    return None, None


def _library(markdown: str) -> dict[str, dict]:
    """Session descriptions: a bold "Run: Easy" paragraph and the list under it."""
    out: dict[str, dict] = {}
    lines = markdown.splitlines()
    for i, line in enumerate(lines):
        m = re.match(r"\*\*(\w+: [^*]+)\*\*\s*(?:[—–-]\s*)?(.*)", line)
        if not m:
            continue
        steps = []
        for following in lines[i + 1:]:
            if not following.startswith("- "):
                break
            steps.append(_plain(following[2:]))
        if steps:
            out.setdefault(m[1].strip().lower(), {"summary": _plain(m[2]), "steps": steps})
    return out


def _for_week(steps: list[str], week: float | None) -> list[str]:
    """Drop steps written for other weeks ("Week 3: ...", "Weeks 1–5, base: ...")."""
    kept = []
    for step in steps:
        m = re.match(r"Weeks?\s+(\d+)\s*(?:[–—-]\s*(\d+))?\s*[,:]", step)
        if not m or (week is not None and int(m[1]) <= week <= int(m[2] or m[1])):
            kept.append(step)
    return kept


def planned_session(markdown: str, day: date) -> dict | None:
    """The plan's session for one day, or None if the plan does not cover it.

    A "Date / Session" row wins over the "Day / Session" weekly template. A
    template headed "(from Jan 4)" says nothing about the days before that.
    """
    tables = read_tables(markdown)
    text, source = None, None
    dated = find_table(tables, "date", "session")
    for row in dated["rows"] if dated else []:
        if _covers(row["date"], day):
            text, source = row["session"], "dated"
            break
    if text is None:
        template = find_table(tables, "day", "session")
        if template is None:
            return None
        start = re.search(r"\(from ([A-Za-z]+ \d+)\)", template["heading"])
        begins = parse_day(start[1], day) if start else None
        if begins and day < begins:
            return None
        weekday = day.strftime("%A").lower()
        row = next((r for r in template["rows"] if r["day"].lower() == weekday), None)
        if row is None:
            return None
        text, source = row["session"], "weekly template"

    # Older plans appended the result to the row: "Easy run 3mi — done: 4.24mi".
    text = re.split(r"\s*[—–-]\s*done\b", text)[0].strip()
    row = _progression_row(tables, day)
    week = _number(row.get("week")) if row else None
    library = _library(markdown)

    parts = []
    resting = re.match(r"(rest|off)\b", text, re.IGNORECASE)
    for piece in [] if resting else text.split("→"):
        sport, kind = _classify(piece)
        if sport is None:
            continue
        part: dict = {"session": piece.strip(), "sport": sport, "kind": kind}
        if "optional" in piece.lower():
            part["optional"] = True
        if sport == "running":
            distance = _stated_miles(piece)
            if distance is None and row:
                column = "distance" if kind == "long" else kind
                distance = _number(row.get(column)) if column else None
            if distance:
                part["distance_mi"] = distance
        title = next(
            (t for t in library if piece.strip().lower().startswith(t)), None
        )
        if title:
            entry = library[title]
            part["summary"] = entry["summary"]
            part["steps"] = _for_week(entry["steps"], week)
        parts.append(part)

    session: dict = {"session": text, "source": source, "parts": parts}
    if row:
        session["block_week"] = row.get("week")
    return session


def block_info(markdown: str) -> dict:
    """The current block's title and its rules, word for word."""
    title, rules, in_block, in_rules = None, [], False, False
    for line in markdown.splitlines():
        if line.startswith("## "):
            in_block, in_rules = "current block" in line.lower(), False
            if in_block and title is None:
                title = re.sub(r"^current block:\s*", "", _plain(line[3:]), flags=re.I)
        elif line.startswith("### "):
            in_rules = in_block and _plain(line[4:]).lower() == "rules"
        elif in_rules and line.startswith("- "):
            rules.append(_plain(line[2:]))
    return {"title": title, "rules": rules}


def easy_hr_cap(markdown: str) -> int | None:
    """Top of the zone the plan uses for easy running."""
    table = find_table(read_tables(markdown), "zone", "range", "use")
    for row in table["rows"] if table else []:
        if "easy running" in row["use"].lower():
            numbers = re.findall(r"\d+", row["range"])
            return int(numbers[-1]) if numbers else None
    return None


def milestones(markdown: str) -> list[dict]:
    """The Milestones table: one row per milestone, with its phase and the
    reading that proves it. Read only here; the app gets it from get_game."""
    table = find_table(read_tables(markdown), "phase", "milestone", "measure")
    return [
        {"phase": r["phase"], "milestone": r["milestone"], "measure": r["measure"]}
        for r in (table["rows"] if table else []) if r.get("milestone")
    ]


def current_phase(markdown: str) -> str | None:
    """The roadmap's first phase, which the app marks as now."""
    table = find_table(read_tables(markdown), "phase", "target", "timing")
    return table["rows"][0]["phase"] if table and table["rows"] else None


# ---------------------------------------------------------------------------
# Planned against done
# ---------------------------------------------------------------------------

def hr_flag(activity: dict, cap: int | None) -> str | None:
    """Why an easy run was not easy, or None if it was."""
    if cap is None:
        return None
    zones = activity.get("hr_zone_min") or {}
    total = sum(zones.values())
    above = sum(zones.get(z, 0) for z in ("z3", "z4", "z5"))
    if total and above / total > ABOVE_EASY_SHARE:
        return (
            f"{round(above)} of {round(total)} min above the easy zone "
            f"(average {round(activity['avg_hr'])}bpm, cap {cap})"
            if activity.get("avg_hr") else
            f"{round(above)} of {round(total)} min above the easy zone"
        )
    if activity.get("avg_hr") and activity["avg_hr"] > cap:
        return f"average {round(activity['avg_hr'])}bpm against a cap of {cap}"
    return None


def _matches(part: dict, activity: dict) -> bool:
    """Same sport, and not a different lift. Runs carry no kind on the watch."""
    if part["sport"] != activity["sport"]:
        return False
    if part["sport"] != "strength" or not part["kind"]:
        return True
    _, done = _classify("strength " + (activity.get("name") or ""))
    return done is None or done == part["kind"]


def _brief(activity: dict) -> dict:
    keys = ("activity_id", "sport", "name", "distance_mi", "duration_min",
            "avg_pace_per_mile", "avg_hr", "feel", "effort", "effort_label")
    out = {k: activity[k] for k in keys if k in activity}
    out["date"] = (activity.get("start") or "")[:10]
    if activity["sport"] == "running":
        # Without it the watch gave no distance or heart rate alerts.
        out["followed_workout"] = "workout_id" in activity
    return out


def _judge(part: dict, activity: dict, cap: int | None) -> list[str]:
    flags = []
    planned, done = part.get("distance_mi"), activity.get("distance_mi")
    if planned and done:
        if done > planned * OVER_RATIO and done - planned > OVER_MILES:
            flags.append(f"{done}mi against {planned:g}mi planned")
        elif done < planned * SHORT_RATIO:
            flags.append(f"only {done}mi of {planned:g}mi planned")
    if part["sport"] == "running" and part["kind"] in EASY_KINDS:
        hard = hr_flag(activity, cap)
        if hard:
            flags.append(f"not easy: {hard}")
    return flags


def compare(
    plans: dict[date, dict | None],
    activities: list[dict],
    *,
    today: date,
    cap: int | None,
) -> dict:
    """Match each planned session to what Garmin recorded.

    The same day first, then the nearest day within three, because a session done
    on Wednesday instead of Tuesday was moved, not missed. An optional session
    that did not happen is not a miss.
    """
    left = [a for a in activities if a["sport"] in _KINDS]
    sessions = [
        {"day": day, "part": part, "activity": None}
        for day, plan in sorted(plans.items()) if plan
        for part in plan["parts"]
    ]
    for reach in range(MOVED_WITHIN_DAYS + 1):
        for entry in sessions:
            if entry["activity"] or (reach and entry["day"] > today):
                continue
            hit = next(
                (a for a in left if _matches(entry["part"], a)
                 and abs(date.fromisoformat(a["start"][:10]) - entry["day"]).days
                 == reach),
                None,
            )
            if hit:
                entry["activity"] = hit
                left.remove(hit)

    rows = []
    for entry in sessions:
        day, part, activity = entry["day"], entry["part"], entry["activity"]
        row = {"date": day.isoformat(), "planned": part["session"]}
        if part.get("distance_mi"):
            row["planned_mi"] = part["distance_mi"]
        if activity:
            moved = activity["start"][:10] != day.isoformat()
            row["status"] = "moved" if moved else "done"
            row["actual"] = _brief(activity)
            flags = _judge(part, activity, cap)
            if flags:
                row["flags"] = flags
        elif day >= today:
            row["status"] = "to do"
        else:
            row["status"] = "skipped (optional)" if part.get("optional") else "missed"
        rows.append(row)

    core = [(e, r) for e, r in zip(sessions, rows) if not e["part"].get("optional")]
    due = [r for _, r in core if r["status"] != "to do"]
    return {
        "sessions": rows,
        "unplanned": [_brief(a) for a in left],
        "core_done": sum(1 for r in due if r["status"] in ("done", "moved")),
        "core_due": len(due),
        "days_without_a_plan": [
            d.isoformat() for d, p in sorted(plans.items()) if p is None
        ],
    }


# ---------------------------------------------------------------------------
# Today
# ---------------------------------------------------------------------------

def calendar_sessions(payload, day: date) -> list[dict]:
    """Workouts on the Garmin calendar for one day."""
    items = payload.get("calendarItems") if isinstance(payload, dict) else None
    out = []
    for item in items or []:
        if item.get("itemType") != "workout" or item.get("date") != day.isoformat():
            continue
        title = item.get("title") or ""
        sport, kind = _classify(title)
        out.append({
            "title": title, "sport": sport, "kind": kind,
            "distance_mi": _stated_miles(title) if sport == "running" else None,
            "workout_id": item.get("workoutId"),
            "scheduled_workout_id": item.get("id"),
        })
    return out


def calendar_entry(part: dict, calendar: list[dict]) -> dict | None:
    """The Garmin workout standing for one planned session."""
    return next(
        (c for c in calendar if c["sport"] == part["sport"]
         and (not c["kind"] or not part["kind"] or c["kind"] == part["kind"])),
        None,
    )


def conflicts(
    planned: dict | None,
    calendar: list[dict] | None,
    recovery: dict,
    *,
    done: list[str] = (),
) -> list[str]:
    """Where the plan, the Garmin calendar and recovery disagree.

    `calendar` is None when it could not be read, which is not an empty calendar.
    """
    out = []
    parts = [p for p in (planned["parts"] if planned else [])
             if p["session"] not in done]
    if calendar is not None and planned is not None:
        spare = list(calendar)
        for part in planned["parts"]:
            hit = calendar_entry(part, spare)
            if hit is None:
                if part["session"] not in done:
                    out.append(
                        f"{part['session']} is not on the Garmin calendar, so the "
                        "watch will not guide it."
                    )
                continue
            spare.remove(hit)
            want, have = part.get("distance_mi"), hit["distance_mi"]
            if want and have and abs(want - have) > OVER_MILES:
                out.append(
                    f"The plan says {want:g}mi; the Garmin workout is {have:g}mi."
                )
        for extra in spare:
            out.append(
                f"Garmin has \"{extra['title']}\" today, which is not in the plan."
            )
    if recovery.get("recommendation") in ("easy", "rest") and parts:
        hard = [p["session"] for p in parts if p["kind"] not in EASY_KINDS]
        if hard or recovery["recommendation"] == "rest":
            names = " and ".join(hard or [p["session"] for p in parts])
            out.append(f"Recovery says {recovery['recommendation']}; the plan has {names}.")
    if recovery.get("progression") == "HOLD" and any(p["kind"] == "long" for p in parts):
        out.append(
            "Short sleep this week: hold the long run at last week's distance."
        )
    return out
