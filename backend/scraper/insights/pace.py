"""Pace of the job search, per account: what came in and what was done per day / week / month, and today's goal.

Today's goal is the daily goal from the settings, capped by supply: on a day with fewer new offers than the goal,
the goal is that number (there is nothing more to apply to). Days, weeks (from Monday) and months are local time.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from scraper.storage import db
from scraper.storage.db_conditions import REMOTE_PL

PERIODS = ("day", "week", "month")
DEFAULT_GOAL = 10
MAX_GOAL = 200
#: the counters of every bucket
COUNTERS = ("new", "remote", "interesting", "starred", "applied")


def is_period(value: str | None) -> bool:
    return value in PERIODS


def goal_of(cfg: dict) -> int:
    try:
        return min(MAX_GOAL, max(1, int(cfg.get("daily_goal", DEFAULT_GOAL))))
    except (TypeError, ValueError):
        return DEFAULT_GOAL


def bucket_start(day: date, period: str) -> date:
    if period == "week":
        return day - timedelta(days=day.weekday())
    if period == "month":
        return day.replace(day=1)
    return day


def _previous(start: date, period: str) -> date:
    if period == "week":
        return start - timedelta(days=7)
    if period == "month":
        return (start - timedelta(days=1)).replace(day=1)
    return start - timedelta(days=1)


def bucket_starts(today: date, period: str, count: int) -> list[date]:
    """The last `count` buckets, oldest first, the current one last."""
    starts = [bucket_start(today, period)]
    while len(starts) < count:
        starts.append(_previous(starts[-1], period))
    return starts[::-1]


def local_day(ts: str) -> date:
    """Local calendar day of a stored UTC timestamp."""
    return datetime.fromisoformat(ts).astimezone().date()


def _since(first: date) -> str:
    """UTC timestamp of the local midnight starting `first` (stored timestamps compare as text)."""
    midnight = datetime.combine(first, datetime.min.time()).astimezone()
    return midnight.astimezone(timezone.utc).isoformat(timespec="seconds")


def _activity(user_id: int, since: str) -> list[tuple[str, str]]:
    """(counter, timestamp) of everything after `since`."""
    src = db.offers_of(user_id)
    with db.connect() as con:
        new = con.execute(f"SELECT first_seen, {REMOTE_PL} AS is_remote FROM {src} WHERE dup_of IS NULL "
                          "AND status NOT IN ('rejected','hidden','expired') AND first_seen >= ?", (since,)).fetchall()
        events = con.execute("SELECT event, MIN(at) AS at FROM offer_events WHERE user_id = ? AND at >= ? "
                             "AND event IN ('interesting','applied') GROUP BY uid, event", (user_id, since)).fetchall()
        stars = con.execute("SELECT starred_at FROM offer_state WHERE user_id = ? AND starred = 1 "
                            "AND starred_at >= ?", (user_id, since)).fetchall()
    return ([("new", r["first_seen"]) for r in new] + [("remote", r["first_seen"]) for r in new if r["is_remote"]]
            + [(r["event"], r["at"]) for r in events] + [("starred", r["starred_at"]) for r in stars])


def backlog(user_id: int) -> dict:
    """Offers waiting for an application: marked interesting, or starred and not yet applied / rejected."""
    with db.connect() as con:
        row = con.execute(
            f"SELECT SUM(status = 'interesting') AS interesting, "
            "SUM(starred = 1 AND status NOT IN ('applied','interview','rejected','hidden','expired')) AS starred "
            f"FROM {db.offers_of(user_id)} WHERE dup_of IS NULL").fetchone()
    return {"interesting": row["interesting"] or 0, "starred": row["starred"] or 0}


def _tally(user_id: int, starts: list[date], period: str, today: date) -> tuple[dict, dict]:
    """(counts per bucket, today's counts) of the user's activity."""
    buckets = {s: dict.fromkeys(COUNTERS, 0) for s in starts}
    daily = dict.fromkeys(COUNTERS, 0)
    for counter, ts in _activity(user_id, _since(min(starts[0], today))):
        day = local_day(ts)
        start = bucket_start(day, period)
        if start in buckets:
            buckets[start][counter] += 1
        if day == today:
            daily[counter] += 1
    return buckets, daily


def report(user_id: int, cfg: dict, period: str, count: int, today: date | None = None) -> dict:
    today = today or date.today()
    starts = bucket_starts(today, period, count)
    buckets, daily = _tally(user_id, starts, period, today)
    goal = goal_of(cfg)
    target = min(goal, daily["new"])
    return {
        "period": period,
        "buckets": [{"start": s.isoformat(), **buckets[s]} for s in starts],
        "today": {"goal": goal, "new": daily["new"], "target": target, "applied": daily["applied"],
                  "left": max(0, target - daily["applied"])},
        "backlog": backlog(user_id),
    }
