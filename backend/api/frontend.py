"""Zbudowany frontend React (frontend/dist). Ścieżki widoków (np. /offers/active, /cv) -> index.html,
bo routingiem zajmuje się React Router w przeglądarce."""
from pathlib import Path

from flask import Blueprint, abort, current_app, send_from_directory

bp = Blueprint("frontend", __name__)


@bp.get("/", defaults={"path": ""})
@bp.get("/<path:path>")
def spa(path: str):
    if path == "api" or path.startswith("api/"):
        abort(404)  # nieznany endpoint API – nie podsuwamy index.html
    dist: Path = current_app.config["FRONTEND_DIST"]
    if not (dist / "index.html").exists():
        return ("<h2>Brak zbudowanego frontendu</h2><p>Uruchom <code>npm install</code> i <code>npm run build</code> "
                "w folderze <code>frontend</code> (start.bat robi to sam, jeśli masz Node.js).</p>", 503)
    if path and (dist / path).is_file():
        return send_from_directory(dist, path)
    return send_from_directory(dist, "index.html")
