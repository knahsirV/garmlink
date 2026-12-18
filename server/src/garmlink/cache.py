"""Pure-Python TTL cache for Garmin MCP server."""

from __future__ import annotations

import threading
import time
from datetime import date, datetime, timedelta, timezone
from typing import Any

HEALTH_TTL: float = 300
ACTIVITY_TTL: float = 60
STATIC_TTL: float = 3600
# A health reading for a day that ended a while ago (sleep, HRV, stress) does
# not change any more, but it was cached for HEALTH_TTL like today's. Range tools
# re-fetch dozens of such days every five minutes (get_recovery_trend asks for
# 28, get_game up to 134), so a settled day keeps this long instead.
SETTLED_TTL: float = 12 * 3600
# A date is settled once it is MORE than this many days before today in UTC,
# so three days back at the least. UTC runs up to a day ahead of the athlete's
# local date, and a watch can sync last night's data the next morning, so this
# keeps the athlete's yesterday on the short TTL in every case.
SETTLED_AFTER_DAYS: int = 2

# Key type: (method_name, args_tuple, kwargs_frozenset)
CacheKey = tuple[str, tuple, frozenset]


def settled_ttl(ttl: float, args: tuple, today: date | None = None) -> float:
    """The TTL to use for a call, longer when it only reads settled days.

    Applies only to HEALTH_TTL reads whose positional arguments are all ISO
    dates (one day, or a start and end), every one of them more than
    SETTLED_AFTER_DAYS before today. Anything else keeps the TTL it asked for:
    activity lists can still gain a manual entry or a rename for an old day, and
    a call with no date reads "now". Writes that change a method's data still
    drop it through invalidate(), whatever its TTL.
    """
    if ttl != HEALTH_TTL or not args:
        return ttl
    if today is None:
        today = datetime.now(timezone.utc).date()
    cutoff = today - timedelta(days=SETTLED_AFTER_DAYS)
    for arg in args:
        if not isinstance(arg, str):
            return ttl
        try:
            day = date.fromisoformat(arg)
        except ValueError:
            return ttl
        if day >= cutoff:
            return ttl
    return SETTLED_TTL


class TTLCache:
    """Thread-safe, dict-backed TTL cache using monotonic time."""

    def __init__(self) -> None:
        self._store: dict[CacheKey, tuple[Any, float]] = {}
        self._lock = threading.Lock()

    def get(self, key: CacheKey, default: Any = None) -> Any:
        """Return the cached value if present and unexpired, else `default`.

        Callers that need to distinguish "cached None" from "no entry" should
        pass a unique sentinel as `default`. Lookup and expiry happen under a
        single lock acquisition, so an entry cannot expire between the check
        and the read.
        """
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                return default
            value, expires_at = entry
            if time.monotonic() >= expires_at:
                del self._store[key]
                return default
            return value

    def set(self, key: CacheKey, value: Any, ttl: float) -> None:
        """Store value with TTL (seconds)."""
        expires_at = time.monotonic() + ttl
        with self._lock:
            self._store[key] = (value, expires_at)

    def contains(self, key: CacheKey) -> bool:
        """Return True if key exists in cache and has not expired."""
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                return False
            _, expires_at = entry
            if time.monotonic() >= expires_at:
                del self._store[key]
                return False
            return True

    def invalidate(self, method_name: str) -> None:
        """Remove all entries whose key starts with the given method name."""
        with self._lock:
            keys_to_delete = [k for k in self._store if k[0] == method_name]
            for k in keys_to_delete:
                del self._store[k]

    def clear(self) -> None:
        """Clear all cached entries."""
        with self._lock:
            self._store.clear()
