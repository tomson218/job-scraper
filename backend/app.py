"""Job offers panel – entry point. The actual API lives in the `api/` package (one module per entity).

    python backend/app.py [--no-browser]     (or scripts\\start.bat)
    gunicorn app:app                         (Docker)

Endpoint documentation: http://127.0.0.1:5055/api/docs (source: api/openapi.yaml).
"""
from __future__ import annotations

import sys
import threading
import webbrowser

from api import create_app
from scraper.settings import config

app = create_app()

if __name__ == "__main__":
    port = int(config.load().get("port", 5055))
    if "--no-browser" not in sys.argv:
        threading.Timer(1.2, lambda: webbrowser.open(f"http://127.0.0.1:{port}")).start()
    print(f"\n  Job offers panel: http://127.0.0.1:{port}\n  API docs:         http://127.0.0.1:{port}/api/docs"
          f"\n  (close this window to stop it)\n")
    app.run(host="127.0.0.1", port=port, debug=False, threaded=True)
