"""GET /api/health – lekki test dla healthchecka Dockera."""
from flask import Blueprint, jsonify

bp = Blueprint("health", __name__)


@bp.get("/health")
def health():
    return jsonify({"ok": True})
