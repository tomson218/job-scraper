"""API documentation: OpenAPI spec (api/openapi.yaml) + Swagger UI from local files (no CDN)."""
from pathlib import Path

from flask import Blueprint, Response, send_from_directory

from scraper.common.predicates import is_none

bp = Blueprint("docs", __name__)

SPEC = Path(__file__).with_name("openapi.yaml")

PAGE = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Job offers – API docs</title>
  <link rel="stylesheet" href="docs/static/swagger-ui.css">
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="docs/static/swagger-ui-bundle.js"></script>
  <script>
    window.ui = SwaggerUIBundle({ url: "openapi.yaml", dom_id: "#swagger-ui", deepLinking: true,
                                  tryItOutEnabled: false, displayRequestDuration: true });
  </script>
</body>
</html>
"""


def _swagger_dir() -> Path | None:
    try:
        from swagger_ui_bundle import swagger_ui_path
    except ImportError:  # optional package – the spec itself works without it
        return None
    return Path(swagger_ui_path)


@bp.get("/openapi.yaml")
def spec():
    return Response(SPEC.read_text(encoding="utf-8"), mimetype="application/yaml")


@bp.get("/docs")
def docs():
    if is_none(_swagger_dir()):
        return ("Swagger UI is not installed (pip install swagger-ui-bundle). "
                "The specification is available at /api/openapi.yaml.", 503)
    return Response(PAGE, mimetype="text/html")


@bp.get("/docs/static/<path:filename>")
def docs_static(filename: str):
    d = _swagger_dir()
    if is_none(d):
        return ("not installed", 404)
    return send_from_directory(d, filename)
