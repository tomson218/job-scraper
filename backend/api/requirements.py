"""My job requirements as Markdown – for AI agents (e.g. Claude Code) helping with job applications."""
from __future__ import annotations

from flask import Blueprint, Response

from api.common import user_cfg
from scraper.offers import requirements

bp = Blueprint("requirements", __name__)


@bp.get("/requirements.md")
def requirements_markdown():
    """Always generated from the current account's settings (the same text as data/requirements.md for user 1)."""
    req = requirements.normalize(user_cfg().get("requirements"))
    return Response(requirements.to_markdown(req), mimetype="text/markdown")
