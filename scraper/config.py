"""Wczytywanie i zapisywanie konfiguracji (config.json obok aplikacji)."""
import copy
import json
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_PATH = ROOT / "config.default.json"
USER_PATH = ROOT / "config.json"
DATA_DIR = ROOT / "data"
DATA_DIR.mkdir(exist_ok=True)

_lock = threading.Lock()


def _merge(base: dict, override: dict) -> dict:
    out = copy.deepcopy(base)
    for k, v in (override or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _merge(out[k], v)
        else:
            out[k] = v
    return out


def load() -> dict:
    with _lock:
        default = json.loads(DEFAULT_PATH.read_text(encoding="utf-8"))
        if USER_PATH.exists():
            try:
                user = json.loads(USER_PATH.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                user = {}
            return _merge(default, user)
        return default


def save(cfg: dict) -> None:
    with _lock:
        USER_PATH.write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")


def keyword_variants(entry: str) -> list[str]:
    """'Node.js|NodeJS|Node' -> ['Node.js', 'NodeJS', 'Node']"""
    return [p.strip() for p in entry.split("|") if p.strip()]


def keyword_label(entry: str) -> str:
    return keyword_variants(entry)[0] if keyword_variants(entry) else entry
