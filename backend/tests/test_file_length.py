"""File length: no Python file of the backend, the tests included, may be longer than MAX_LINES.

A longer file is split by responsibility into smaller modules (see ai-docs/backend-conventions.md).
"""
from __future__ import annotations

from pathlib import Path

MAX_LINES = 250
BACKEND = Path(__file__).resolve().parent.parent
SKIPPED_FOLDERS = {"__pycache__", ".venv", "venv"}


def is_checked(path: Path) -> bool:
    return not SKIPPED_FOLDERS.intersection(path.relative_to(BACKEND).parts)


def line_count(path: Path) -> int:
    return len(path.read_text(encoding="utf-8").splitlines())


def test_no_file_is_longer_than_the_limit():
    files = sorted(p for p in BACKEND.rglob("*.py") if is_checked(p))

    result = [f"{p.relative_to(BACKEND).as_posix()} – {n} lines" for p in files if (n := line_count(p)) > MAX_LINES]
    expected = []
    assert result == expected, f"{len(result)} files longer than {MAX_LINES} lines"
