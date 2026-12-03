"""Generic condition operands, shared by modules (every `if` operand is a named, positive predicate)."""
from __future__ import annotations


def is_present(value: object) -> bool:
    """Truthy: not None, not empty, not zero."""
    return bool(value)


def is_none(value: object) -> bool:
    return value is None


def is_dict(value: object) -> bool:
    return isinstance(value, dict)


def is_list(value: object) -> bool:
    return isinstance(value, list)


def is_string(value: object) -> bool:
    return isinstance(value, str)
