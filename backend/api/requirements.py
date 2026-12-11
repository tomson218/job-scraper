"""My job requirements as Markdown – for AI agents (e.g. Claude Code) helping with job applications."""
from __future__ import annotations

from flask import Blueprint, Response

from scraper import config, requirements

bp = Blueprint("requirements", __name__)


@bp.get("/requirements.md")
def requirements_markdown():
    """Always generated from the current config.json (the same text as data/requirements.md)."""
    req = requirements.normalize(config.load().get("requirements"))
    return Response(requirements.to_markdown(req), mimetype="text/markdown")
