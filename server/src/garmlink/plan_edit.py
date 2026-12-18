"""Moving or skipping one planned session, as an edit to the plan's text.

The weekly template is never touched. A change to one day is a row in the
"Date / Session" table, which already overrides the template in both readers
(`schedule.py` here, `web/plan-lib/plan.ts` for the artifact).

Pure functions: no client, no I/O, no clock.
"""

from __future__ import annotations

import re
from datetime import date, timedelta

from .schedule import (
    EASY_KINDS,
    block_info,
    cells,
    find_table,
    parse_day,
    planned_session,
    read_tables,
)

__all__ = ["EditError", "add_log_row", "ease", "move", "rule_warnings", "skip"]

# An eased run keeps this share of its distance, rounded to the half mile, and
# never drops under the floor: shorter than that is a rest day, which is a skip.
EASE_SHARE, EASE_FLOOR_MI = 0.8, 1.5


class EditError(Exception):
    """A change that cannot be made, as a sentence for the athlete."""


def _label(day: date) -> str:
    """"Jan 5", the only date format the plan's readers accept."""
    return f"{day:%b} {day.day}"


def _full(day: date) -> str:
    return f"{day:%a} {_label(day)}"


def _row(*values: str) -> str:
    return "| " + " | ".join(values) + " |"


def set_day(markdown: str, day: date, session: str) -> str:
    """Make the dated table say `session` on `day`, splitting a range if needed."""
    table = find_table(read_tables(markdown), "date", "session")
    if table is None:
        raise EditError("The plan has no table of dated sessions to write to.")
    lines = markdown.splitlines()
    headers = table["headers"]
    first, count = table["first_line"], len(table["rows"])
    raw = lines[first:first + count]

    def entry(text: str, like: str | None = None, when: str = "") -> str:
        values = cells_of(like) if like else [""] * len(headers)
        values[headers.index("date")] = when
        values[headers.index("session")] = text
        return _row(*values)

    def cells_of(line: str) -> list[str]:
        found = cells(line)
        return (found + [""] * len(headers))[:len(headers)]

    def span(a: date, b: date) -> str:
        return _label(a) if a == b else f"{_label(a)} – {_label(b)}"

    out, placed = [], False
    for line, row in zip(raw, table["rows"]):
        ends = [parse_day(p, day) for p in re.split(r"\s*[–—]\s*|\s+-\s+", row["date"])]
        if placed or not ends or len(ends) > 2 or None in ends:
            out.append(line)
            continue
        start, end = ends[0], ends[-1]
        if end < start:  # the range crosses a new year, on one side of `day`
            if day >= start:
                end = end.replace(year=end.year + 1)
            else:
                start = start.replace(year=start.year - 1)
        if start <= day <= end:
            was = row["session"]
            if start < day:
                out.append(entry(was, line, span(start, day - timedelta(days=1))))
            out.append(entry(session, None, _label(day)))
            if day < end:
                out.append(entry(was, line, span(day + timedelta(days=1), end)))
            placed = True
        elif start > day:
            out += [entry(session, None, _label(day)), line]
            placed = True
        else:
            out.append(line)
    if not placed:
        out.append(entry(session, None, _label(day)))

    lines[first:first + count] = out
    return "\n".join(lines) + ("\n" if markdown.endswith("\n") else "")


def _pick(markdown: str, day: date, session: str) -> tuple[dict, dict]:
    plan = planned_session(markdown, day)
    if plan is None:
        raise EditError(f"The plan has nothing written for {_full(day)}.")
    parts = plan["parts"]
    if not parts:
        raise EditError(f"Nothing is planned on {_full(day)}: the plan says {plan['session']}.")
    names = ", ".join(p["session"] for p in parts)
    if session:
        hits = [p for p in parts if p["session"].lower() == session.strip().lower()] or [
            p for p in parts if session.strip().lower() in p["session"].lower()]
        if len(hits) != 1:
            raise EditError(f"{session!r} does not name one session on {_full(day)}. Planned: {names}.")
        return plan, hits[0]
    if len(parts) > 1:
        raise EditError(f"{_full(day)} has more than one session, so say which: {names}.")
    return plan, parts[0]


def _without(plan: dict, part: dict) -> str:
    """The day's text with one session taken out."""
    left = [piece.strip() for piece in plan["session"].split("→")]
    left.remove(part["session"])
    return " → ".join(left) or "Rest"


def _same_work(a: dict, b: dict) -> bool:
    return a.get("steps") == b.get("steps")


def skip(markdown: str, day: date, session: str = "") -> tuple[str, dict, list[dict]]:
    """Returns the new text, the session taken out, and the days that changed."""
    plan, part = _pick(markdown, day, session)
    text = _without(plan, part)
    return set_day(markdown, day, text), part, [
        {"date": day.isoformat(), "was": plan["session"], "now": text}]


def move(markdown: str, day: date, to: date, session: str = "") -> tuple[str, dict, list[dict]]:
    """Returns the new text, the session moved, and the days that changed."""
    if day == to:
        raise EditError("That is the day it is already on.")
    plan, part = _pick(markdown, day, session)
    if part["kind"] == "race" or re.search(r"\brace\b", part["session"], re.IGNORECASE):
        raise EditError("A race happens on its own date, so it cannot be moved.")
    target = planned_session(markdown, to)
    busy = target["parts"] if target else []
    if any(p["sport"] == part["sport"] for p in busy):
        raise EditError(f"{_full(to)} already has {target['session']}.")

    def write(text: str) -> tuple[str, dict, list[dict]]:
        if not busy:
            day_text = text
        # The first session decides how the day reads, so a run leads.
        elif part["sport"] == "running":
            day_text = f"{text} → {target['session']}"
        else:
            day_text = f"{target['session']} → {text}"
        left = _without(plan, part)
        new = set_day(set_day(markdown, day, left), to, day_text)
        landed = next((p for p in planned_session(new, to)["parts"] if p["session"] == text), None)
        if landed is None:
            raise EditError("The plan could not be edited safely, so nothing was changed.")
        return new, landed, [
            {"date": day.isoformat(), "was": plan["session"], "now": left},
            {"date": to.isoformat(), "was": target["session"] if target else "nothing written", "now": day_text},
        ]

    new, landed, days = write(part["session"])
    # Distances and steps come from the week a run sits in. Crossing into another
    # week would quietly change the run being moved.
    if not _same_work(part, landed):
        raise EditError(
            f"{_full(to)} is in a different week of the block, where {part['session']} "
            "is a different workout. Move it within its own week, or skip it.")
    want = part.get("distance_mi")
    if want and landed.get("distance_mi") != want:
        text = re.sub(r"(\s*\(|$)", rf" {want:g}mi\1", part["session"], count=1)
        new, landed, days = write(text)
        if landed.get("distance_mi") != want:
            raise EditError("The plan could not be edited safely, so nothing was changed.")
    return new, part, sorted(days, key=lambda d: d["date"])


def ease(markdown: str, day: date, session: str = "") -> tuple[str, dict, list[dict], dict]:
    """One run made easy and shorter, for a day recovery says to keep it easy.

    Returns the new text, the run eased, the day that changed, and the eased run:
    its distance and the text the day now carries. The rule is fixed so the same
    call always eases the same way: an easy run at 80% of the distance, to the
    half mile, with nothing faster than easy left in it.
    """
    if not session:
        # Only runs are eased, so a day with one run needs nothing named.
        runs = _runs(markdown, day)
        session = runs[0]["session"] if len(runs) == 1 else ""
    plan, part = _pick(markdown, day, session)
    if part["sport"] != "running":
        raise EditError(f"Only a run is eased. {part['session']} can be moved or skipped.")
    if part["kind"] == "race" or re.search(r"\brace\b", part["session"], re.IGNORECASE):
        raise EditError("A race is run as planned or not at all, so it is not eased.")
    if re.search(r"\(eased\)", part["session"], re.IGNORECASE):
        raise EditError(f"{part['session']} is already eased.")
    was = part.get("distance_mi")
    if not was:
        raise EditError(f"{part['session']} has no distance in the plan to ease from.")
    miles = max(EASE_FLOOR_MI, round(was * EASE_SHARE * 2) / 2)
    if miles >= was:
        raise EditError(f"{part['session']} is already as short as an eased run gets. Skip it instead.")
    text = f"Run: Easy {miles:g}mi (eased)"
    pieces = [p.strip() for p in plan["session"].split("→")]
    pieces[pieces.index(part["session"])] = text
    day_text = " → ".join(pieces)
    new = set_day(markdown, day, day_text)
    landed = next((p for p in planned_session(new, day)["parts"] if p["session"] == text), None)
    if landed is None or landed["kind"] != "easy" or landed.get("distance_mi") != miles:
        raise EditError("The plan could not be edited safely, so nothing was changed.")
    return new, part, [{"date": day.isoformat(), "was": plan["session"], "now": day_text}], {
        "session": text, "distance_mi": miles, "was_mi": was}


def _runs(markdown: str, day: date) -> list[dict]:
    plan = planned_session(markdown, day)
    return [p for p in (plan["parts"] if plan else []) if p["sport"] == "running"]


def rule_warnings(old: str, new: str, to: date, part: dict) -> list[str]:
    """What the new day breaks. Read from the block's own rules where it has them."""
    out = []
    before = planned_session(old, to)
    if before and re.match(r"off\b", before["session"], re.IGNORECASE):
        out.append(f"{_full(to)} is marked Off in the plan.")
    if part["sport"] != "running":
        return out
    rules = " ".join(block_info(new)["rules"]).lower()
    neighbours = [d for d in (to - timedelta(days=1), to + timedelta(days=1)) if _runs(new, d)]
    if neighbours and "consecutive" in rules:
        names = " and ".join(_full(d) for d in neighbours)
        out.append(f"This puts runs on consecutive days, next to {names}. The block's rules say not to.")
    elif neighbours and part["kind"] not in EASY_KINDS:
        out.append(f"This hard run sits next to another run on {_full(neighbours[0])}.")
    limit = re.search(r"at most (\d+) runs a week", rules)
    monday = to - timedelta(days=to.weekday())
    count = sum(len(_runs(new, monday + timedelta(days=i))) for i in range(7))
    if limit and count > int(limit[1]):
        out.append(f"That week would have {count} runs. The block's rules say at most {limit[1]}.")
    return out


def add_log_row(markdown: str, today: date, change: str, reason: str) -> str | None:
    """The log with one row added at the top, or None if it has no table for it."""
    table = find_table(read_tables(markdown), "date", "change")
    if table is None:
        return None
    values = {
        "date": f"{_label(today)}, {today.year}", "change": change,
        "trigger": reason or "Not given", "recovery context": "Not checked",
        "source": "Athlete decision",
    }
    lines = markdown.splitlines()
    lines.insert(table["first_line"], _row(*(values.get(h, "") for h in table["headers"])))
    return "\n".join(lines) + ("\n" if markdown.endswith("\n") else "")
