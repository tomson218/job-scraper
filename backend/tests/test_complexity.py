"""Cyclomatic complexity: no function or method of the backend may be more complex than MAX_COMPLEXITY.

Measured with radon (https://radon.readthedocs.io) – 1 + one for every `if`, `elif`, loop, `except`, `and` / `or`,
comprehension `if`, conditional expression... A function above the limit is split into smaller, named ones (see
ai-docs/backend-conventions.md). The tests themselves are not measured.
"""
from __future__ import annotations

from pathlib import Path

from radon.complexity import cc_visit
from radon.visitors import Class, Function

MAX_COMPLEXITY = 6
BACKEND = Path(__file__).resolve().parent.parent
SKIPPED_FOLDERS = {"tests", "__pycache__", ".venv", "venv"}


def is_measured(path: Path) -> bool:
    return not SKIPPED_FOLDERS.intersection(path.relative_to(BACKEND).parts)


def _functions(blocks: list) -> list[Function]:
    """Every function and method, nested ones included (classes are only containers – their methods are measured)."""
    found: list[Function] = []
    for block in blocks:
        if isinstance(block, Class):
            found += _functions(block.methods) + _functions(block.inner_classes)
        else:
            found += [block, *_functions(block.closures)]
    return found


def too_complex(path: Path) -> list[str]:
    """radon lists a method both on its own and inside its class – each one is reported once."""
    where = path.relative_to(BACKEND).as_posix()
    found = {(f.lineno, f.fullname): f.complexity for f in _functions(cc_visit(path.read_text(encoding="utf-8")))}
    return [f"{where}:{line} {name} – {complexity}"
            for (line, name), complexity in sorted(found.items()) if complexity > MAX_COMPLEXITY]


def test_no_function_is_more_complex_than_the_limit():
    files = sorted(p for p in BACKEND.rglob("*.py") if is_measured(p))

    result = [line for path in files for line in too_complex(path)]
    expected = []
    assert result == expected, f"{len(result)} functions above complexity {MAX_COMPLEXITY}"
