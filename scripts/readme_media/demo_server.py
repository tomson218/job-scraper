"""The panel on made-up data: a temporary data folder with the demo account (scraper.demo.seed), served by Flask
together with the built frontend. Your own data/ folder is never read or written."""
from __future__ import annotations

import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"
REAL_DATA = ROOT / "data"


def build_frontend() -> None:
    npm = shutil.which("npm") or "npm"
    subprocess.run([npm, "run", "build"], cwd=FRONTEND, check=True)


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _demo_env(data_dir: Path) -> dict[str, str]:
    env = {k: v for k, v in os.environ.items() if k != "REDIS_URL"}  # no shared cache with a running app
    env.update(JOBS_DATA_DIR=str(data_dir), JOBS_CONFIG_PATH=str(data_dir / "config.json"),
               PYTHONIOENCODING="utf-8", JOBS_FORCE_HEADLESS="1")
    return env


def is_real_data(folder: Path) -> bool:
    return folder.resolve() == REAL_DATA.resolve()


def _wait_until_up(url: str, seconds: float = 30) -> None:
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(f"{url}/api/health", timeout=2):
                return
        except OSError:
            time.sleep(0.3)
    raise RuntimeError(f"the demo backend did not start at {url}")


@contextmanager
def demo_panel() -> Iterator[str]:
    """Seeds a fresh temporary data folder, starts the panel on a free local port and yields its address."""
    data_dir = Path(tempfile.mkdtemp(prefix="job-offers-demo-"))
    if is_real_data(data_dir):
        raise RuntimeError("refusing to use the real data folder")
    env = _demo_env(data_dir)
    subprocess.run([sys.executable, "-m", "scraper.demo.seed"], cwd=BACKEND, env=env, check=True)
    port = _free_port()
    server = subprocess.Popen(
        [sys.executable, "-c", f"from app import app; app.run(host='127.0.0.1', port={port}, threaded=True)"],
        cwd=BACKEND, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    url = f"http://127.0.0.1:{port}"
    try:
        _wait_until_up(url)
        yield url
    finally:
        server.terminate()
        server.wait(timeout=10)
        shutil.rmtree(data_dir, ignore_errors=True)
