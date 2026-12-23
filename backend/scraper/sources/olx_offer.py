"""One OLX ad (an API row or a row of the results page) -> Offer: company, place, salary, tags from its parameters."""
from scraper.parsing.models import Offer
from scraper.parsing.salary import to_float
from scraper.parsing.textutil import iso, clean

#: parameters whose labels become tags
TAG_KEYS = ("type", "agreement", "contract", "workplace", "remote")


def parse_offer(x: dict) -> Offer | None:
    if not has_url_and_title(x):
        return None
    o = Offer(source="olx", title=x["title"], url=x["url"], company=_company(x))
    _set_location(o, x.get("location") or {})
    for p in _param_dicts(x):
        _apply_param(o, p)
    # created_time = when the ad was created; last_refresh_time changes on every "bump"
    o.published_at = iso(_created(x))
    return o.finalize()


def is_scalar_label(lab) -> bool:
    return bool(lab) and not isinstance(lab, (dict, list))


def _dict_label(val: dict) -> list[str]:
    lab = val.get("label") or val.get("value")
    return [str(lab)] if is_scalar_label(lab) else []


def _list_labels(val: list) -> list[str]:
    return [label for v in val for label in _labels(v)]


def _str_label(val: str) -> list[str]:
    return [val] if val else []


#: (type of a parameter value, how to read its labels)
_LABEL_READERS = ((dict, _dict_label), (list, _list_labels), (str, _str_label))


def _labels(val) -> list[str]:
    for kind, read in _LABEL_READERS:
        if isinstance(val, kind):
            return read(val)
    return []


def has_url_and_title(x: dict) -> bool:
    return bool(x.get("url")) and bool(x.get("title"))


def _company(x: dict) -> str:
    user = x.get("user") or {}
    return clean(user.get("company_name") or user.get("name") or x.get("companyName") or "")


def _named(loc: dict, key: str, flat_key: str):
    """loc[key]["name"] when it is an object, else loc[flat_key]."""
    return (loc.get(key) or {}).get("name") if isinstance(loc.get(key), dict) else loc.get(flat_key)


def _set_location(o: Offer, loc) -> None:
    if isinstance(loc, dict):
        o.location = ", ".join(filter(None, [_named(loc, "city", "cityName"), _named(loc, "region", "regionName")]))


def _param_dicts(x: dict) -> list[dict]:
    return [p for p in (x.get("params") or []) if isinstance(p, dict)]


def is_salary_param(key: str, val) -> bool:
    return key == "salary" and isinstance(val, dict)


def _period(val: dict) -> str:
    typ = str(val.get("type") or "").lower()
    return "hour" if "hour" in typ else "month"


def _set_salary(o: Offer, val: dict) -> None:
    o.salary_min, o.salary_max = to_float(val.get("from")), to_float(val.get("to"))
    if o.salary_min or o.salary_max:
        o.salary_currency = (val.get("currency") or "PLN").upper()
        o.salary_period = _period(val)


def _apply_labels(o: Offer, key: str, labels: list[str]) -> None:
    for label in labels:
        if "zdal" in label.lower():
            o.remote = True
        if key in TAG_KEYS:
            o.tags.append(label)


def _apply_param(o: Offer, p: dict) -> None:
    key, val = str(p.get("key") or ""), p.get("value")
    if is_salary_param(key, val):
        _set_salary(o, val)
        return
    _apply_labels(o, key, _labels(val) or _labels(p.get("normalizedValue")))


def _created(x: dict):
    return x.get("created_time") or x.get("createdTime") or x.get("last_refresh_time")
