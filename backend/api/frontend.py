"""Built React frontend (frontend/dist). View paths (e.g. /offers/active, /cv) -> index.html,
because routing is handled by React Router in the browser."""
from pathlib import Path

from flask import Blueprint, abort, current_app, send_from_directory

from scraper.common.predicates import is_present

bp = Blueprint("frontend", __name__)


def is_api_root(path: str) -> bool:
    return path == "api"


def is_api_path(path: str) -> bool:
    return path.startswith("api/")


def is_built(dist: Path) -> bool:
    return (dist / "index.html").exists()


def is_asset(dist: Path, path: str) -> bool:
    return (dist / path).is_file()


@bp.get("/", defaults={"path": ""})
@bp.get("/<path:path>")
def spa(path: str):
    if is_api_root(path) or is_api_path(path):
        abort(404)  # unknown API endpoint – do not serve index.html
    dist: Path = current_app.config["FRONTEND_DIST"]
    if not is_built(dist):
        return ("<h2>The frontend is not built</h2><p>Run <code>npm install</code> and <code>npm run build</code> "
                "in the <code>frontend</code> folder, or run the app with <code>docker compose up -d --build</code>.</p>", 503)
    if is_present(path) and is_asset(dist, path):
        return send_from_directory(dist, path)
    return send_from_directory(dist, "index.html")
