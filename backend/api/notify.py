"""Email notifications: sending a test message with the saved SMTP settings."""
from __future__ import annotations

from flask import Blueprint, jsonify

from api.session import user_cfg
from scraper.jobs import notify

bp = Blueprint("notify", __name__)


@bp.post("/notify/test")
def send_test():
    """Sends a test email with the SAVED settings (save first) – {"sent": true} or {"error"} with 400."""
    settings = notify.normalize(user_cfg().get("notify"))
    try:
        notify.send(notify.test_message(settings), settings)
    except notify.NotifyError as e:
        return jsonify({"error": str(e)}), 400
    return jsonify({"sent": True, "to": settings["to"]})
