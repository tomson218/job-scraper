"""Sprawdzanie, czy oferta nadal wisi na portalu (po stronie Pythona – bez CORS i blokad przeglądarki).

Dla każdego adresu: zwykłe GET z podążaniem za przekierowaniami.
  404 / 410                                  -> dead  ("usunięta z portalu")
  przekierowanie na listę ofert / stronę główną -> dead  ("przekierowanie na listę")
  200 + tekst typu "oferta wygasła"          -> dead
  200                                        -> ok    (+ przy okazji: wymagane lata i technologie z treści)
  403 / 429 / ekran weryfikacji / brak sieci -> unknown (spróbujemy następnym razem)

Każdy portal sprawdzany jest w osobnym wątku, ale wewnątrz portalu zapytania idą po kolei
z przerwą – żeby nie obciążać serwisów i nie dostać blokady.
"""
from __future__ import annotations

import random
import re
import threading
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from typing import Callable
from urllib.parse import urlparse

import requests

from . import db, skills
from .models import canonical_url
from .net import BASE_HEADERS, looks_like_challenge

#: jak wygląda adres POJEDYNCZEJ oferty na danym portalu (przekierowanie gdzie indziej = oferta zdjęta)
OFFER_URL = {
    "justjoin": r"/job-offer/",
    "nofluffjobs": r"/job/",
    "pracuj": r",oferta,\d+",
    "theprotocol": r"/szczegoly/praca/",
    "olx": r"/oferta/",
    "linkedin": r"/jobs/view/",
    "remotive": r"/remote-jobs/",
    "solidjobs": r"/offer/",
}

EXPIRED_MARKERS = [
    "oferta wygasła", "ogłoszenie wygasło", "oferta jest nieaktualna", "oferta nieaktualna",
    "ogłoszenie nieaktualne", "ogłoszenie jest nieaktualne", "ogłoszenie archiwalne", "oferta archiwalna",
    "rekrutacja została zakończona", "rekrutacja jest zakończona", "rekrutacja zakończona",
    "ta oferta nie jest już aktywna", "oferta nie jest już dostępna", "to ogłoszenie nie jest już dostępne",
    "ogłoszenie zostało zakończone", "ogłoszenie nie jest już aktywne", "nie przyjmuje już aplikacji",
    "nie przyjmujemy już aplikacji", "this offer has expired", "this offer is no longer available",
    "this job offer has expired", "this job offer is no longer active", "this job is no longer available",
    "this job has expired", "no longer accepting applications", "job offer expired", "offer expired",
    '"expired":true', '"isexpired":true', '"offerexpired":true',
]

# wolniejsze tempo dla portali, które szybko limitują
HOST_DELAY = {"www.linkedin.com": (4.0, 7.0), "pl.linkedin.com": (4.0, 7.0), "linkedin.com": (4.0, 7.0)}


def check_one(session: requests.Session, source: str, url: str, extra_markers: list[str] | None = None) -> dict:
    """Zwraca {'state': ok|dead|unknown, 'note': str, 'req_years': float|None, 'skills': [...]}"""
    try:
        r = session.get(url, timeout=20, allow_redirects=True)
    except requests.exceptions.Timeout:
        return {"state": "unknown", "note": "przekroczony czas odpowiedzi"}
    except requests.exceptions.RequestException as e:
        return {"state": "unknown", "note": f"brak połączenia ({type(e).__name__})"}

    code = r.status_code
    if code in (404, 410):
        return {"state": "dead", "note": f"HTTP {code} – oferta usunięta z portalu"}
    if code in (401, 403, 429) or code >= 500:
        return {"state": "unknown", "note": f"HTTP {code} – portal nie wpuścił, spróbuję później"}
    if code >= 400:
        return {"state": "unknown", "note": f"HTTP {code}"}

    final = r.url or url
    if r.history and _redirected_away(source, url, final):
        return {"state": "dead", "note": f"przekierowanie na {urlparse(final).path or '/'} – oferta zdjęta"}

    ctype = r.headers.get("content-type", "")
    text = r.text[:600_000] if ("html" in ctype or "json" in ctype or not ctype) else ""
    if text and looks_like_challenge(text):
        return {"state": "unknown", "note": "ekran weryfikacji antybotowej"}
    # Teksty szukamy tylko w WIDOCZNEJ treści (bez skryptów) – aplikacje Next.js mają w kodzie
    # tłumaczenia typu "Oferta wygasła" na każdej stronie. Znaczniki JSON ("expired":true) – w surowym kodzie.
    visible = _plain_text(text, keep_json=False).lower()
    raw = re.sub(r"\s+", "", text.lower())
    for m in [*EXPIRED_MARKERS, *(x.lower() for x in extra_markers or [])]:
        hit = (m in raw) if m.startswith('"') else (m and m in visible)
        if hit:
            return {"state": "dead", "note": f"strona mówi: „{m.strip(chr(34))}”"}

    plain = _plain_text(text, keep_json=True)
    return {"state": "ok", "note": "", "req_years": skills.required_years(plain),
            "skills": skills.extract(plain)[:40]}


def _redirected_away(source: str, start: str, final: str) -> bool:
    if canonical_url(start) == canonical_url(final):
        return False
    a, b = urlparse(start), urlparse(final)
    if b.netloc and a.netloc and b.netloc.split(".")[-2:] != a.netloc.split(".")[-2:]:
        return True                       # zupełnie inna domena
    pat = OFFER_URL.get(source)
    if pat:
        return not re.search(pat, final)  # wylądowaliśmy poza adresem oferty (lista, wyszukiwarka, główna)
    return b.path.strip("/").count("/") < a.path.strip("/").count("/")   # "płytszy" adres = lista


def _plain_text(html: str, keep_json: bool = True) -> str:
    if not html:
        return ""
    try:
        from bs4 import BeautifulSoup
        soup = BeautifulSoup(html, "html.parser")
        for t in soup(["script", "style", "noscript", "svg"]):
            # __NEXT_DATA__ itp. zawiera często pełny opis oferty – do analizy treści go zostawiamy
            if keep_json and t.name == "script" and ("json" in (t.get("type") or "") or t.get("id") == "__NEXT_DATA__"):
                continue
            t.decompose()
        txt = soup.get_text(" ")
    except Exception:
        txt = re.sub(r"<[^>]+>", " ", html)
    txt = txt.replace("\\n", " ").replace("\\u0026", "&")
    return re.sub(r"\s+", " ", txt)[:300_000]


def run_check(cfg: dict, log: Callable[[str], None], should_stop: Callable[[], bool],
              uids: list[str] | None = None, progress: Callable[[int, int], None] | None = None) -> dict:
    """Sprawdza oferty, których dawno nie sprawdzano (albo konkretne uids). Zwraca statystyki."""
    ac = cfg.get("alive_check") or {}
    offers = db.offers_to_check(float(ac.get("hours", 24)), int(ac.get("max_per_run", 400)), uids)
    stats = {"checked": 0, "ok": 0, "dead": 0, "unknown": 0}
    if not offers:
        log("Aktualność: nie ma nic do sprawdzenia (wszystko sprawdzone niedawno)")
        return stats
    by_host: dict[str, list[dict]] = defaultdict(list)
    for o in offers:
        by_host[urlparse(o["url"]).netloc].append(o)
    delay = tuple(ac.get("delay_seconds", (1.0, 2.5)))
    markers = ac.get("expired_markers") or []
    total = len(offers)
    lock = threading.Lock()
    log(f"Aktualność: sprawdzam {total} ofert na {len(by_host)} serwisach…")
    if progress:
        progress(0, total)

    def worker(host: str, items: list[dict]):
        s = requests.Session()
        s.headers.update(BASE_HEADERS)
        lo, hi = HOST_DELAY.get(host, delay)
        blocked_in_row = 0
        for i, o in enumerate(items):
            if should_stop():
                return
            if i:
                time.sleep(random.uniform(lo, hi))
            res = check_one(s, o["source"], o["url"], markers)
            db.save_alive(o["uid"], res["state"], res.get("note", ""), res.get("req_years"), res.get("skills"))
            with lock:
                stats["checked"] += 1
                stats[res["state"]] += 1
                if progress:
                    progress(stats["checked"], total)
            if res["state"] == "dead":
                log(f"  ✕ {o['title'][:60]} – {res['note']}")
            blocked_in_row = blocked_in_row + 1 if res["state"] == "unknown" and "HTTP 4" in res.get("note", "") else 0
            if blocked_in_row >= 5:
                log(f"  {host}: 5× z rzędu blokada – resztę sprawdzę następnym razem")
                return

    with ThreadPoolExecutor(max_workers=min(8, len(by_host))) as ex:
        for f in [ex.submit(worker, h, items) for h, items in by_host.items()]:
            try:
                f.result()
            except Exception as e:   # błąd w jednym serwisie nie przerywa reszty
                log(f"  błąd sprawdzania: {e}")
    log(f"Aktualność: sprawdzono {stats['checked']}, nieaktualnych {stats['dead']}, "
        f"nie dało się sprawdzić {stats['unknown']}")
    return stats
