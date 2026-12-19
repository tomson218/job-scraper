"""Loading and saving the configuration (data/config.json – together with the database and CV files)."""
import copy
import json
import os
import threading
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[2]      # backend/
ROOT = BACKEND_DIR.parent                                   # project root folder
DEFAULT_PATH = BACKEND_DIR / "config.default.json"
# All user data lives in one folder (data/ by default): database, config.json, CV files.
# Environment variables can point to another folder (e.g. /data in Docker).
DATA_DIR = Path(os.environ.get("JOBS_DATA_DIR") or ROOT / "data")
DATA_DIR.mkdir(parents=True, exist_ok=True)
USER_PATH = Path(os.environ.get("JOBS_CONFIG_PATH") or DATA_DIR / "config.json")
#: config.json before v3 lived in the project root – moved automatically on read
LEGACY_USER_PATH = ROOT / "config.json"
#: a container has no screen – the browser is always windowless, regardless of the "headless" setting
FORCE_HEADLESS = os.environ.get("JOBS_FORCE_HEADLESS", "").lower() in ("1", "true", "yes")

_lock = threading.Lock()


def _merge(base: dict, override: dict) -> dict:
    out = copy.deepcopy(base)
    for k, v in (override or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _merge(out[k], v)
        else:
            out[k] = v
    return out


def _move_legacy_config() -> None:
    """config.json from the root folder -> data/config.json (only when the new one does not exist yet)."""
    if USER_PATH.exists() or not LEGACY_USER_PATH.exists() or LEGACY_USER_PATH.resolve() == USER_PATH.resolve():
        return
    try:
        USER_PATH.parent.mkdir(parents=True, exist_ok=True)
        LEGACY_USER_PATH.replace(USER_PATH)
    except OSError as e:
        print(f"Could not move {LEGACY_USER_PATH} to {USER_PATH} ({e}).", flush=True)


def default_config() -> dict:
    """The shipped defaults, with all config migrations marked as done (fresh-install semantics of load())."""
    default = json.loads(DEFAULT_PATH.read_text(encoding="utf-8"))
    default["_migrations"] = sorted(MIGRATIONS)
    return default


def merge_with_defaults(user: dict) -> dict:
    """A stored user dict (e.g. a user_settings row) merged over the shipped defaults."""
    return _merge(json.loads(DEFAULT_PATH.read_text(encoding="utf-8")), user)


def load() -> dict:
    with _lock:
        _move_legacy_config()
        default = json.loads(DEFAULT_PATH.read_text(encoding="utf-8"))
        if USER_PATH.exists():
            try:
                user = json.loads(USER_PATH.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                user = {}
            if _migrate_user(user, default):
                USER_PATH.write_text(json.dumps(user, ensure_ascii=False, indent=2), encoding="utf-8")
            return _merge(default, user)
        # fresh install: the default config is already current, so migrations are marked as done –
        # otherwise, after the first save, a migration would add back phrases the user removed
        return default_config()


# One-off fixes of the saved config.json (the phrase list in config.json replaces the default one,
# so new phrases have to be appended to it – your own phrases stay untouched).
DATA_KEYWORDS = [
    "Data Engineer|Data Engineering|Inżynier danych|Big Data Engineer",
    "Data Analyst|Analityk danych|Data Analytics",
    "Data Science|Data Scientist",
    "Data Architect|Architekt danych|Data Architecture",
    "ETL Developer|ETL|ELT|Data Integration",
    "BI Developer|Business Intelligence|Power BI|BI Analyst|Analityk BI",
    "Analytics Engineer|Data Platform|Data Warehouse|Hurtownia danych|DWH",
    "Machine Learning|ML Engineer|AI Engineer",
    "Big Data|Databricks|Spark|PySpark",
]


#: all known config.json migrations (names from _migrate_user)
MIGRATIONS = {"2026-11-data-keywords"}


def _migrate_user(user: dict, default: dict) -> bool:
    done = set(user.get("_migrations", []))
    changed = False
    if "2026-11-data-keywords" not in done:
        if isinstance(user.get("keywords"), list):
            user["keywords"] = merge_keywords(user["keywords"], DATA_KEYWORDS)
        done.add("2026-11-data-keywords")
        changed = True
    if changed:
        user["_migrations"] = sorted(done)
    return changed


def _lower_variants(entries: list[str]) -> set[str]:
    return {v.lower() for e in entries for v in keyword_variants(e)}


def _merged_entry(existing: str, entry: str) -> str:
    """`existing` with the variants of `entry` it does not have yet."""
    have = keyword_variants(existing)
    known = {h.lower() for h in have}
    extra = [v for v in keyword_variants(entry) if v.lower() not in known]
    return "|".join(have + extra) if extra else existing


def merge_keywords(current: list[str], additions: list[str]) -> list[str]:
    """Appends new phrases; if a phrase with the same label already exists, merges the variants."""
    out = list(current)
    labels = {keyword_label(e).lower(): i for i, e in enumerate(out)}
    for entry in additions:
        lab = keyword_label(entry).lower()
        if lab in labels:
            out[labels[lab]] = _merged_entry(out[labels[lab]], entry)
        elif lab not in _lower_variants(out):   # do not duplicate a phrase that exists as a variant of another
            labels[lab] = len(out)
            out.append(entry)
    return out


def save(cfg: dict) -> None:
    with _lock:
        USER_PATH.write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")


def keyword_variants(entry: str) -> list[str]:
    """'Node.js|NodeJS|Node' -> ['Node.js', 'NodeJS', 'Node']"""
    return [p.strip() for p in entry.split("|") if p.strip()]


def keyword_label(entry: str) -> str:
    return keyword_variants(entry)[0] if keyword_variants(entry) else entry
