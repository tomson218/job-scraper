"""GET /api/health – lightweight check for the Docker healthcheck; also says whether the Redis cache is on."""
from flask import Blueprint, jsonify

from scraper.storage import cache

bp = Blueprint("health", __name__)


@bp.get("/health")
def health():
    return jsonify({"ok": True, "cache": "redis" if cache.get().is_on else "off"})
