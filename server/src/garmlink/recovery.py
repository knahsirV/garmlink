"""Compact recovery readings, and the rule that turns them into a recommendation.

Garmin answers a one-day sleep request with minute-by-minute movement, heart
rate, respiration and stress. Passing that through made `suggest_recovery` about
110,000 characters long with no recommendation in it. Pure functions: no client,
no I/O.
"""

from __future__ import annotations

from datetime import date, timedelta

from .tools.coaching import SLEEP_THRESHOLD_SECONDS, progression_gate

__all__ = [
    "morning_readiness",
    "recommend",
    "summarize_battery",
    "summarize_hrv",
    "summarize_sleep",
    "summarize_stress",
    "wakeup_entry",
]

# One night this short is a reason to ease off by itself. Between this and 7
# hours it is the run of nights that matters, not any single one.
VERY_SHORT_NIGHT_HOURS = 5.0
LOW_READINESS = {"LOW", "POOR"}
# Garmin's HRV status compares a weekly average with the athlete's own baseline,
# so unlike a single night's number it is already a trend.
HRV_OFF_BASELINE = {"UNBALANCED", "LOW", "POOR"}


def _present(values: dict) -> dict | None:
    return {k: v for k, v in values.items() if v is not None} or None


def _level(value):
    """Garmin uses negative numbers for "not worn" and "no data"."""
    return value if isinstance(value, (int, float)) and value >= 0 else None


def summarize_sleep(payload) -> dict | None:
    if not isinstance(payload, dict):
        return None
    dto = payload.get("dailySleepDTO") or {}
    seconds = dto.get("sleepTimeSeconds")
    if not seconds:
        return None

    def minutes(key):
        value = dto.get(key)
        return None if value is None else round(value / 60)

    return _present({
        # Unrounded comparison: 6h58 rounds to 7.0 and is still under 7 hours.
        "hours": round(seconds / 3600, 1),
        "under_7h": seconds < SLEEP_THRESHOLD_SECONDS,
        "score": ((dto.get("sleepScores") or {}).get("overall") or {}).get("value"),
        "deep_min": minutes("deepSleepSeconds"),
        "rem_min": minutes("remSleepSeconds"),
        "awake_min": minutes("awakeSleepSeconds"),
        "resting_hr": payload.get("restingHeartRate"),
    })


def summarize_hrv(payload) -> dict | None:
    if not isinstance(payload, dict):
        return None
    summary = payload.get("hrvSummary") or {}
    baseline = summary.get("baseline") or {}
    low, high = baseline.get("balancedLow"), baseline.get("balancedUpper")
    return _present({
        "status": summary.get("status"),
        "last_night_avg": summary.get("lastNightAvg"),
        "weekly_avg": summary.get("weeklyAvg"),
        "balanced_range": [low, high] if low and high else None,
    })


def summarize_battery(payload) -> dict | None:
    day = payload[0] if isinstance(payload, list) and payload else payload
    if not isinstance(day, dict):
        return None
    levels = [
        point[1] for point in day.get("bodyBatteryValuesArray") or []
        if len(point) > 1 and _level(point[1]) is not None
    ]
    return _present({
        "charged": day.get("charged"),
        "drained": day.get("drained"),
        "high": max(levels) if levels else None,
        "low": min(levels) if levels else None,
        "latest": levels[-1] if levels else None,
    })


def summarize_stress(payload) -> dict | None:
    if not isinstance(payload, dict):
        return None
    return _present({
        "avg": _level(payload.get("avgStressLevel")),
        "max": _level(payload.get("maxStressLevel")),
    })


def wakeup_entry(payload) -> dict | None:
    """The wake-up readiness entry, or the latest one if there is none.

    Garmin returns several entries a day, newest first, and drops the score after
    a workout. Reading the first entry calls a completed session poor recovery.
    """
    entries = payload if isinstance(payload, list) else [payload]
    entries = [
        e for e in entries if isinstance(e, dict) and e.get("score") is not None
    ]
    for entry in entries:
        if entry.get("inputContext") == "AFTER_WAKEUP_RESET":
            return entry
    return entries[0] if entries else None


def morning_readiness(payload) -> dict | None:
    entry = wakeup_entry(payload)
    if entry is None:
        return None
    waking = entry.get("inputContext") == "AFTER_WAKEUP_RESET"
    return {
        "score": entry["score"],
        "level": entry.get("level"),
        "reading": "wake-up" if waking else "latest",
    }


def recommend(day: str, *, nights: dict, mornings: dict, hrv: dict | None) -> dict:
    """Combine the signals the coaching policy accepts, and name each one.

    Readiness counts only when low three mornings running. Short sleep over the
    week holds progression without softening the session. Two separate reasons to
    ease off make a rest day; there is no "push", because nothing here is evidence
    for doing more than the plan says.
    """
    reasons: list[str] = []

    last_night = nights.get(day)
    if last_night and last_night["hours"] < VERY_SHORT_NIGHT_HOURS:
        reasons.append(f"Last night was {last_night['hours']}h of sleep.")

    status = (hrv or {}).get("status")
    if status in HRV_OFF_BASELINE:
        reasons.append(f"HRV status is {status.lower()} against your baseline.")

    last = date.fromisoformat(day)
    three = [mornings.get((last - timedelta(days=i)).isoformat()) for i in range(3)]
    if all(m and m["level"] in LOW_READINESS for m in three):
        reasons.append("Readiness has been low three mornings in a row.")

    short = sum(1 for n in nights.values() if n["under_7h"])
    if not nights and not mornings and not status:
        recommendation = "unknown"
        reasons.append("No sleep, HRV or readiness data for this date.")
    elif len(reasons) >= 2:
        recommendation = "rest"
    elif reasons:
        recommendation = "easy"
    else:
        recommendation = "normal"
        reasons.append("No sustained recovery signal against the planned session.")

    return {
        "recommendation": recommendation,
        "reasons": reasons,
        "progression": progression_gate(short) if nights else "unknown",
        "sleep": {
            "last_night": last_night,
            "nights_recorded_last_7": len(nights),
            "nights_under_7h_last_7": short,
        },
        "hrv": hrv,
        "readiness_this_morning": mornings.get(day),
    }
