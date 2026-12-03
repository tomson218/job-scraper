"""Shared condition predicates."""
from __future__ import annotations

import pytest

from scraper.common import predicates


@pytest.mark.parametrize("value, expected", [("a", True), (1, True), ("", False), (0, False), (None, False), ([], False)])
def test_is_present(value, expected):
    result = predicates.is_present(value)

    assert result == expected


@pytest.mark.parametrize("value, expected", [(None, True), (0, False), ("", False)])
def test_is_none(value, expected):
    result = predicates.is_none(value)

    assert result == expected


@pytest.mark.parametrize("check, value", [
    (predicates.is_dict, {}), (predicates.is_list, []), (predicates.is_string, ""),
])
def test_type_predicates_accept_their_type_only(check, value):
    result = (check(value), check(5))

    expected = (True, False)
    assert result == expected
