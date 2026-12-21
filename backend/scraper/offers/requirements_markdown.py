"""The user's job requirements as Markdown (data/requirements.md, GET /api/requirements.md) for AI agents."""
from __future__ import annotations

from pathlib import Path

from scraper.offers.requirements import WORK_MODE_LABELS, pln
from scraper.parsing.detect import CONTRACT_LABELS

FILE_NAME = "requirements.md"


# ----------------------------------------------------------------- Markdown for AI agents
def _line(label: str, value) -> list[str]:
    return [f"- **{label}:** {value}"] if value not in (None, "", []) else []


def _join(values: list[str]) -> str:
    return ", ".join(values)


def _money(n: int | None) -> str | None:
    return pln(n) if n else None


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
