"""Wczytywanie i zapisywanie konfiguracji (data/config.json – razem z bazą i plikami CV)."""
import copy
import json
import os
import threading
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent      # backend/
ROOT = BACKEND_DIR.parent                                   # główny folder projektu
DEFAULT_PATH = BACKEND_DIR / "config.default.json"
# Wszystkie dane użytkownika są w jednym folderze (domyślnie data/): baza, config.json, pliki CV.
# Zmienne środowiskowe pozwalają wskazać inny folder (np. /data w Dockerze).
DATA_DIR = Path(os.environ.get("JOBS_DATA_DIR") or ROOT / "data")
DATA_DIR.mkdir(parents=True, exist_ok=True)
USER_PATH = Path(os.environ.get("JOBS_CONFIG_PATH") or DATA_DIR / "config.json")
#: config.json sprzed v3 leżał w głównym folderze projektu – przenoszony automatycznie przy odczycie
LEGACY_USER_PATH = ROOT / "config.json"
#: kontener nie ma ekranu – przeglądarka zawsze bez okna, niezależnie od ustawienia „headless”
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
    """config.json z głównego folderu -> data/config.json (tylko gdy nowego jeszcze nie ma)."""
    if USER_PATH.exists() or not LEGACY_USER_PATH.exists() or LEGACY_USER_PATH.resolve() == USER_PATH.resolve():
        return
    try:
        USER_PATH.parent.mkdir(parents=True, exist_ok=True)
        LEGACY_USER_PATH.replace(USER_PATH)
    except OSError as e:
        print(f"Could not move {LEGACY_USER_PATH} to {USER_PATH} ({e}).", flush=True)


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
        # świeża instalacja: domyślny config jest już aktualny, więc migracje oznaczamy jako wykonane –
        # inaczej po pierwszym zapisie migracja dopisałaby z powrotem frazy usunięte przez użytkownika
        default["_migrations"] = sorted(MIGRATIONS)
        return default


# Jednorazowe poprawki zapisanego config.json (lista fraz w config.json zastępuje domyślną,
# więc nowe frazy trzeba do niej dopisać – Twoje własne frazy zostają nietknięte).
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


#: wszystkie znane migracje config.json (nazwy z _migrate_user)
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


def merge_keywords(current: list[str], additions: list[str]) -> list[str]:
    """Dopisuje nowe frazy; jeśli fraza o tej samej etykiecie już jest, łączy warianty."""
    out = list(current)
    labels = {keyword_label(e).lower(): i for i, e in enumerate(out)}
    for entry in additions:
        lab = keyword_label(entry).lower()
        if lab in labels:
            i = labels[lab]
            have = keyword_variants(out[i])
            extra = [v for v in keyword_variants(entry) if v.lower() not in {h.lower() for h in have}]
            if extra:
                out[i] = "|".join(have + extra)
        else:
            # nie dubluj, jeśli któryś wariant już występuje jako osobna fraza
            all_variants = {v.lower() for e in out for v in keyword_variants(e)}
            if keyword_label(entry).lower() in all_variants:
                continue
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
