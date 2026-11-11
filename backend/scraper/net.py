"""HTTP: jedna sesja z nagłówkami przeglądarki, ponawianiem i grzecznymi przerwami."""
from __future__ import annotations

import json
import random
import re
import time
from typing import Optional

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36")

BASE_HEADERS = {
    "User-Agent": UA,
    "Accept-Language": "pl-PL,pl;q=0.9,en-US;q=0.7,en;q=0.6",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7",
}


class Blocked(Exception):
    """Strona odpowiedziała blokadą (403/429/challenge) – warto spróbować przeglądarką."""


class Http:
    def __init__(self, delay: tuple[float, float] = (1.5, 3.5)):
        self.delay = delay
        self.s = requests.Session()
        self.s.headers.update(BASE_HEADERS)
        retry = Retry(total=3, backoff_factor=1.5, status_forcelist=(500, 502, 503, 504),
                      allowed_methods=frozenset(["GET", "POST"]))
        self.s.mount("https://", HTTPAdapter(max_retries=retry))
        self.s.mount("http://", HTTPAdapter(max_retries=retry))
        self._last = 0.0

    def _wait(self):
        pause = random.uniform(*self.delay) - (time.time() - self._last)
        if pause > 0:
            time.sleep(pause)
        self._last = time.time()

    def get(self, url: str, *, params=None, headers=None, timeout: int = 25) -> requests.Response:
        self._wait()
        r = self.s.get(url, params=params, headers=headers, timeout=timeout)
        self._check(r)
        return r

    def post_json(self, url: str, body: dict, *, params=None, headers=None, timeout: int = 25) -> requests.Response:
        self._wait()
        h = {"Content-Type": "application/json", "Accept": "application/json, text/plain, */*", **(headers or {})}
        r = self.s.post(url, params=params, data=json.dumps(body), headers=h, timeout=timeout)
        self._check(r)
        return r

    @staticmethod
    def _check(r: requests.Response):
        if r.status_code in (401, 403, 429) or (r.status_code == 503 and "challenge" in r.text[:3000].lower()):
            raise Blocked(f"HTTP {r.status_code} z {r.url.split('?')[0]}")
        if "text/html" in r.headers.get("content-type", "") and looks_like_challenge(r.text):
            raise Blocked(f"Ochrona antybotowa na {r.url.split('?')[0]}")
        r.raise_for_status()


def looks_like_challenge(html: str) -> bool:
    head = html[:6000].lower()
    return any(m in head for m in ("cf-challenge", "challenge-platform", "just a moment...",
                                    "captcha-delivery", "px-captcha", "attention required"))


def next_data(html: str) -> Optional[dict]:
    """Wyciąga JSON z <script id="__NEXT_DATA__"> (strony Next.js)."""
    m = re.search(r'<script[^>]+id="__NEXT_DATA__"[^>]*>(.*?)</script>', html, re.S)
    if not m:
        return None
    try:
        return json.loads(m.group(1))
    except json.JSONDecodeError:
        return None
