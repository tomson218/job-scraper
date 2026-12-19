"""My job requirements: what the user expects from a job (salary, contract, work mode, commute, preferences).

Stored in config.json under "requirements". Used in two ways:
* check(offer, req) – which hard requirements an offer clearly breaks (only marked with a badge, never auto-rejected;
  missing offer data is never treated as a broken requirement),
* to_markdown(req) – the same requirements as Markdown (data/requirements.md, GET /api/requirements.md),
  so an AI agent (e.g. Claude Code) helping with job applications knows what the user wants.
"""
from __future__ import annotations

from pathlib import Path
from typing import Callable

from scraper.parsing.detect import CONTRACT_LABELS, CONTRACT_ORDER
from scraper.parsing.textutil import unpack

WORK_MODES = ("remote", "hybrid", "office")
WORK_MODE_LABELS = {"remote": "remote", "hybrid": "hybrid", "office": "on-site"}
FILE_NAME = "requirements.md"

_INT_KEYS = ("min_salary_uop", "min_salary_b2b", "desired_salary", "max_km", "max_minutes")
_LIST_KEYS = ("avoid_skills", "want_skills", "benefits")
_TEXT_KEYS = ("start", "languages", "notes")
_MAX_TEXT = 4000
_MAX_ITEMS = 50


def _positive_int(v) -> int | None:
    try:
        n = int(float(v))
    except (TypeError, ValueError):
        return None
    return n if n > 0 else None


def _str_list(v) -> list[str]:
    items = [str(x).strip()[:80] for x in (v if isinstance(v, list) else [])]
    return list(dict.fromkeys(x for x in items if x))[:_MAX_ITEMS]


def _allowed(v, allowed: tuple[str, ...] | list[str]) -> list[str]:
    chosen = set(v if isinstance(v, list) else [])
    return [x for x in allowed if x in chosen]


def normalize(raw) -> dict:
    """Any input -> a complete requirements dict (unknown keys dropped, numbers > 0 or None)."""
    r = raw if isinstance(raw, dict) else {}
    out: dict = {k: _positive_int(r.get(k)) for k in _INT_KEYS}
    out["contracts"] = _allowed(r.get("contracts"), CONTRACT_ORDER)
    out["work_modes"] = _allowed(r.get("work_modes"), WORK_MODES)
    out.update({k: _str_list(r.get(k)) for k in _LIST_KEYS})
    out.update({k: str(r.get(k) or "").strip()[:_MAX_TEXT] for k in _TEXT_KEYS})
    return out


# ----------------------------------------------------------------- checking an offer
# New check = new function appended to CHECKS (offer, requirements) -> message or None.

def _pln(n: float) -> str:
    return f"{round(n):,} PLN"


def _offer_salary(o: dict) -> float:
    return float(o.get("salary_month_max") or o.get("salary_month_min") or 0)


def has_salary(o: dict) -> bool:
    return _offer_salary(o) > 0


def is_pln(o: dict) -> bool:
    return (o.get("salary_currency") or "PLN").upper() == "PLN"


def _contracts(o: dict) -> list[str]:
    return unpack(o.get("contract"))


def _salary_minimums(o: dict, req: dict) -> list[int]:
    """Minimums for the offer's contracts; contract unknown -> every minimum the user set."""
    per_contract = {"uop": req["min_salary_uop"], "b2b": req["min_salary_b2b"]}
    contracts = [c for c in _contracts(o) if c in per_contract] or list(per_contract)
    return [per_contract[c] for c in contracts if per_contract[c]]


def has_salary_requirement(minimums: list[int]) -> bool:
    return bool(minimums)


def is_below(o: dict, minimum: int) -> bool:
    return _offer_salary(o) < minimum


def check_salary(o: dict, req: dict) -> str | None:
    minimums = _salary_minimums(o, req)
    if not has_salary_requirement(minimums) or not has_salary(o) or not is_pln(o):
        return None
    lowest = min(minimums)
    if not is_below(o, lowest):
        return None
    return f"salary up to {_pln(_offer_salary(o))} – below your minimum {_pln(lowest)}"


def has_contract_requirement(req: dict) -> bool:
    return bool(req["contracts"])


def has_known_contract(o: dict) -> bool:
    return bool(_contracts(o))


def has_accepted_contract(o: dict, accepted: list[str]) -> bool:
    return bool(set(_contracts(o)) & set(accepted))


def check_contract(o: dict, req: dict) -> str | None:
    if not has_contract_requirement(req) or not has_known_contract(o) or has_accepted_contract(o, req["contracts"]):
        return None
    labels = ", ".join(CONTRACT_LABELS.get(c, c) for c in _contracts(o))
    return f"contract: {labels} – not accepted"


def is_remote(o: dict) -> bool:
    return bool(o.get("remote")) and not o.get("abroad")


def _work_mode(o: dict) -> str:
    return "remote" if is_remote(o) else (o.get("work_mode") or "")


def has_work_mode_requirement(req: dict) -> bool:
    return bool(req["work_modes"])


def is_mode_known(mode: str) -> bool:
    return bool(mode)


def is_mode_accepted(mode: str, req: dict) -> bool:
    return mode in req["work_modes"]


def check_work_mode(o: dict, req: dict) -> str | None:
    mode = _work_mode(o)
    if not has_work_mode_requirement(req) or not is_mode_known(mode) or is_mode_accepted(mode, req):
        return None
    return f"work mode: {WORK_MODE_LABELS.get(mode, mode)} – not accepted"


def has_travel(o: dict) -> bool:
    return o.get("travel_km") is not None


def is_over_limit(value: float, limit: int | None) -> bool:
    """limit None = no requirement."""
    return limit is not None and value > limit


def _commute_excess(o: dict, req: dict) -> list[str]:
    measured = ((float(o["travel_km"]), req["max_km"], "km"),
                (float(o.get("travel_min") or 0), req["max_minutes"], "min"))
    return [f"{round(value)} {unit} > {limit} {unit}" for value, limit, unit in measured
            if is_over_limit(value, limit)]


def check_commute(o: dict, req: dict) -> str | None:
    """Commute matters only for offers that are not fully remote."""
    if is_remote(o) or not has_travel(o):
        return None
    excess = _commute_excess(o, req)
    return f"dojazd: {', '.join(excess)}" if excess else None


def _offer_skills(o: dict) -> set[str]:
    text = f"{o.get('tags') or ''},{o.get('page_skills') or ''}"
    return {s.strip().lower() for s in text.split(",") if s.strip()}


def check_avoid_skills(o: dict, req: dict) -> str | None:
    have = _offer_skills(o)
    found = [s for s in req["avoid_skills"] if s.lower() in have]
    return f"technologies you avoid: {', '.join(found)}" if found else None


CHECKS: tuple[Callable[[dict, dict], str | None], ...] = (
    check_salary, check_contract, check_work_mode, check_commute, check_avoid_skills)


def check(o: dict, req: dict) -> list[str]:
    """Messages (in Polish) for every requirement the offer clearly breaks; [] = nothing wrong (or unknown)."""
    return [msg for chk in CHECKS if (msg := chk(o, req))]


# ----------------------------------------------------------------- Markdown for AI agents
def _line(label: str, value) -> list[str]:
    return [f"- **{label}:** {value}"] if value not in (None, "", []) else []


def _join(values: list[str]) -> str:
    return ", ".join(values)


def _money(n: int | None) -> str | None:
    return _pln(n) if n else None


def _commute(req: dict) -> str:
    return " / ".join(f"{limit} {unit}" for limit, unit in ((req["max_km"], "km"), (req["max_minutes"], "min"))
                      if limit)


def _hard(req: dict) -> list[str]:
    return [
        *_line("Minimum salary – UoP (gross / month)", _money(req["min_salary_uop"])),
        *_line("Minimum salary – B2B (net / month, invoice)", _money(req["min_salary_b2b"])),
        *_line("Accepted contracts", _join([CONTRACT_LABELS.get(c, c) for c in req["contracts"]])),
        *_line("Accepted work modes", _join([WORK_MODE_LABELS.get(m, m) for m in req["work_modes"]])),
        *_line("Maximum commute by car", _commute(req)),
        *_line("Technologies to avoid", _join(req["avoid_skills"])),
    ]


def _soft(req: dict) -> list[str]:
    return [
        *_line("Desired salary (gross / month)", _money(req["desired_salary"])),
        *_line("Technologies I want to work with", _join(req["want_skills"])),
        *_line("Important benefits", _join(req["benefits"])),
        *_line("Availability / notice period", req["start"]),
        *_line("Languages", req["languages"]),
    ]


def _or_none(lines: list[str]) -> list[str]:
    return lines or ["- (none set)"]


def to_markdown(req: dict) -> str:
    """Requirements as Markdown – written for an AI agent helping the user find and apply for jobs."""
    parts = [
        "# My job requirements",
        "",
        "Written by the user in the job offers panel (Requirements). Use them when judging offers, writing cover "
        "letters or preparing for interviews. Hard requirements are deal-breakers; when an offer does not state "
        "something, treat it as unknown and suggest asking, not as a mismatch.",
        "",
        "## Hard requirements",
        *_or_none(_hard(req)),
        "",
        "## Preferences",
        *_or_none(_soft(req)),
    ]
    if req["notes"]:
        parts += ["", "## Notes (in the user's own words)", "", req["notes"]]
    return "\n".join(parts) + "\n"


def write_markdown(req: dict, data_dir: Path) -> Path:
    """Saves data/requirements.md (next to config.json) – the file AI agents read."""
    path = Path(data_dir) / FILE_NAME
    path.write_text(to_markdown(req), encoding="utf-8")
    return path
