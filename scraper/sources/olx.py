"""OLX praca – publiczne REST API olx.pl/api/v1/offers (kategoria 4 = Praca)."""
from ..models import Offer, iso, to_float
from .base import Source

API = "https://www.olx.pl/api/v1/offers/"
LIMIT = 40


class Olx(Source):
    key = "olx"
    name = "OLX praca"

    def search(self, term: str) -> list[Offer]:
        out = []
        for page in range(self.max_pages):
            params = {"offset": page * LIMIT, "limit": LIMIT, "category_id": 4, "query": term,
                      "sort_by": "created_at:desc", "filter_refiners": "spell_checker"}
            data = self.ctx.http.get(API, params=params, headers={"Accept": "application/json"}).json()
            rows = data.get("data") or []
            out += [o for o in (self.parse(x) for x in rows) if o]
            if len(rows) < LIMIT or not ((data.get("links") or {}).get("next")):
                break
        return out

    @staticmethod
    def parse(x: dict):
        if not x.get("url") or not x.get("title"):
            return None
        user = x.get("user") or {}
        o = Offer(source="olx", title=x["title"], url=x["url"],
                  company=user.get("company_name") or user.get("name") or "")
        loc = x.get("location") or {}
        o.location = ", ".join(filter(None, [(loc.get("city") or {}).get("name"), (loc.get("region") or {}).get("name")]))
        for p in x.get("params") or []:
            key, val = p.get("key", ""), p.get("value") or {}
            if key == "salary" and isinstance(val, dict):
                o.salary_min, o.salary_max = to_float(val.get("from")), to_float(val.get("to"))
                o.salary_currency = (val.get("currency") or "PLN").upper()
                typ = str(val.get("type") or "").lower()
                o.salary_period = "hour" if "hour" in typ else "month"
            elif isinstance(val, dict) and val.get("label"):
                label = str(val["label"])
                if "zdal" in label.lower():
                    o.remote = True
                if key in ("type", "agreement", "contract", "workplace"):
                    o.tags.append(label)
        o.published_at = iso(x.get("last_refresh_time") or x.get("created_time"))
        return o.finalize()
