"""Command-line entry points: `python -m scraper.jobs.run` (scheduler) and `python -m scraper.jobs.diagnose`."""
from __future__ import annotations

import sys

import pytest

from scraper.jobs import diagnose, run
from scraper.parsing.models import Offer
from scraper.storage import db


class FakeRunner:
    def __init__(self, stats: dict):
        self.stats = stats
        self.calls: list[tuple] = []

    def run(self, only, check_alive=None):
        self.calls.append(("run", only, check_alive))
        return self.stats

    def run_alive(self):
        self.calls.append(("alive",))
        return {"checked": 3}


def start(monkeypatch, args: list[str], stats: dict | None = None) -> tuple[FakeRunner, int]:
    runner = FakeRunner(stats if stats is not None else {"justjoin": {"found": 5, "new": 2, "error": ""}})
    monkeypatch.setattr(run, "RUNNER", runner)
    monkeypatch.setattr(sys, "argv", ["run", *args])
    with pytest.raises(SystemExit) as exit_info:
        run.main()
    return runner, exit_info.value.code


def test_run_fetches_the_chosen_boards_and_exits_with_success(monkeypatch, capsys):
    runner, code = start(monkeypatch, ["--only", "justjoin, pracuj", "--no-alive"])

    result = (runner.calls, code, "found    5  new    2" in capsys.readouterr().out)
    expected = ([("run", ["justjoin", "pracuj"], False)], 0, True)
    assert result == expected


def test_run_without_options_fetches_every_board_and_lets_the_settings_decide_the_online_check(monkeypatch):
    runner, _ = start(monkeypatch, [])

    result = runner.calls
    expected = [("run", None, None)]
    assert result == expected


def test_run_fails_only_when_every_board_failed(monkeypatch, capsys):
    all_failed = {"justjoin": {"found": 0, "new": 0, "error": "HTTP 403"},
                  "pracuj": {"found": 0, "new": 0, "error": "timeout"}}
    one_failed = {**all_failed, "pracuj": {"found": 4, "new": 1, "error": ""}}

    result = (start(monkeypatch, [], all_failed)[1], start(monkeypatch, [], one_failed)[1],
              "ERROR: HTTP 403" in capsys.readouterr().out)
    expected = (1, 0, True)
    assert result == expected


def test_run_alive_only_runs_just_the_online_check(monkeypatch, capsys):
    runner = FakeRunner({})
    monkeypatch.setattr(run, "RUNNER", runner)
    monkeypatch.setattr(sys, "argv", ["run", "--alive-only"])

    run.main()

    result = (runner.calls, capsys.readouterr().out.strip())
    expected = ([("alive",)], "{'checked': 3}")
    assert result == expected


# ---------------------------------------------------------------- diagnostics

class WorkingBoard:
    key, name = "working", "Working"
    seen_cfg: dict = {}

    def __init__(self, ctx):
        WorkingBoard.seen_cfg = ctx.cfg

    def fetch(self):
        return [Offer("working", f"Offer {i}", f"https://w/{i}", company="Firma") for i in range(5)]


class EmptyBoard:
    key, name = "remotive", "Remotive"

    def __init__(self, ctx):
        pass

    def fetch(self):
        return []


class BrokenBoard:
    key, name = "broken", "Broken"

    def __init__(self, ctx):
        pass

    def fetch(self):
        raise ValueError("Expecting value: line 1 column 1 (char 0) – not JSON")


def test_diagnose_reports_every_board_and_saves_the_report(monkeypatch, tmp_path):
    monkeypatch.setattr(diagnose, "ALL", [WorkingBoard, EmptyBoard, BrokenBoard])
    monkeypatch.setattr(diagnose, "DATA_DIR", tmp_path)
    db.set_meta("remotive_last_fetch", "2026-12-15T10:00:00+00:00")

    diagnose.main("SQL")

    report = (tmp_path / "diagnostics.txt").read_text(encoding="utf-8")
    result = {
        "phrase_only": (WorkingBoard.seen_cfg["keywords"], WorkingBoard.seen_cfg["max_pages"]),
        "working": "OK     Working            5 offers" in report,
        "three_examples": report.count("| Firma |") == 3,
        "empty": "EMPTY  Remotive" in report,
        "error": "ERROR  Broken          the answer is not JSON" in report,
        "remotive_limit_reset": db.get_meta("remotive_last_fetch"),
    }
    expected = {"phrase_only": (["SQL"], 1), "working": True, "three_examples": True, "empty": True,
                "error": True, "remotive_limit_reset": None}
    assert result == expected
