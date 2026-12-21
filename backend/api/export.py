"""GET /api/export.xlsx and /api/export.csv – the filtered offer list (same filters as /api/offers, all pages).

Both have the same columns. The CSV is UTF-8 with a BOM (Excel then shows Polish letters correctly), comma-separated,
and every cell that a spreadsheet would read as a formula (starting with = + - @) gets a leading apostrophe: titles and
notes come from job boards, and a crafted one must not run as a formula when the file is opened.
"""
import csv
import io

from flask import Blueprint, send_file

from api.common import ALL_ROWS, cv_profiles
from api.offer_page import query_offers
from scraper.cv import fit
from scraper.parsing import geo
from scraper.parsing.detect import CONTRACT_LABELS
from scraper.common.predicates import is_present

bp = Blueprint("export", __name__)

COLUMNS = [("Job title", "title", 45), ("Company", "company", 28), ("Location", "location", 24),
           ("Remote", "remote", 8), ("Level", "level", 9), ("Salary", "salary_text", 24),
           ("Min / month", "salary_month_min", 11), ("Max / month", "salary_month_max", 11),
           ("Contract", "contracts", 14), ("Region", "voivodeships", 20), ("CV match", "fit", 13),
           ("Online", "alive", 16), ("Best CV", "best_cv", 20), ("CV sent", "applied_cv_name", 16),
           ("Job board", "source", 12), ("Phrases", "keywords", 22), ("Technologies", "tags", 30),
           ("Status", "status", 11), ("Note", "note", 30), ("Published", "published_at", 19),
           ("Found", "first_seen", 19), ("Link", "url", 50)]
STATUS_LABEL = {"new": "new", "interesting": "interesting", "applied": "applied", "interview": "interview",
                "rejected": "rejected", "hidden": "hidden"}
ALIVE_LABEL = {"ok": "online", "dead": "expired?", "unknown": "not checked"}
#: what a spreadsheet treats as the start of a formula (also tab and carriage return)
FORMULA_STARTS = ("=", "+", "-", "@", "\t", "\r")


def is_formula_like(text: str) -> bool:
    return text[:1] in FORMULA_STARTS


def _csv_cell(value) -> str:
    """Plain text of a cell, with formula-like text made inert."""
    text = "" if value is None else str(value)
    return "'" + text if is_formula_like(text) else text


def _yes(v) -> str:
    return "yes" if is_present(v) else ""


def _status(v):
    return STATUS_LABEL.get(v, v)


def _date(v):
    return v[:16].replace("T", " ") if is_present(v) else v


def _contracts(v) -> str:
    return ", ".join(CONTRACT_LABELS.get(c, c) for c in v or [])


def _regions(v) -> str:
    return ", ".join(geo.label(x) for x in v or [])


def _fit(v) -> str:
    return f"{v['score']}% ({v['profile_name']})" if is_present(v) else ""


def _alive(v) -> str:
    return ALIVE_LABEL.get(v or "", "")


def _as_is(v):
    return v


#: column -> how its value is shown (the rest as they are)
_FORMATS = {"remote": _yes, "status": _status, "published_at": _date, "first_seen": _date,
            "contracts": _contracts, "voivodeships": _regions, "fit": _fit, "alive": _alive}


def _cell(key: str, v):
    return _FORMATS.get(key, _as_is)(v)


def _best_cv(r: dict, profiles: list[dict]) -> str:
    best = fit.best(r, profiles) if is_present(profiles) else None
    return f"{best['profile_name']} ({best['score']}%)" if is_present(best) else ""


def _applied_cv_name(r: dict, names: dict) -> str:
    sent = r.get("applied_cv") or ""
    return names.get(sent, sent)


def _export_rows() -> list[dict]:
    """All offers matching the request's filters, with the best CV and the name of the CV sent."""
    rows, _ = query_offers(ALL_ROWS, 0)
    profiles = cv_profiles()
    names = {p["id"]: p["name"] for p in profiles}
    for r in rows:
        r["best_cv"] = _best_cv(r, profiles)
        r["applied_cv_name"] = _applied_cv_name(r, names)
    return rows


@bp.get("/export.csv")
def export_csv():
    out = io.StringIO()
    writer = csv.writer(out, lineterminator="\r\n")
    writer.writerow([c[0] for c in COLUMNS])
    writer.writerows([_csv_cell(_cell(key, r.get(key))) for _, key, _w in COLUMNS] for r in _export_rows())
    body = io.BytesIO(out.getvalue().encode("utf-8-sig"))
    return send_file(body, as_attachment=True, download_name="job_offers.csv", mimetype="text/csv")


@bp.get("/export.xlsx")
def export_xlsx():
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill
    from openpyxl.utils import get_column_letter

    rows = _export_rows()

    wb = Workbook()
    ws = wb.active
    ws.title = "Offers"
    ws.append([c[0] for c in COLUMNS])
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="1F4E78")
    for r in rows:
        ws.append([_cell(key, r.get(key)) for _, key, _w in COLUMNS])
        link = ws.cell(row=ws.max_row, column=len(COLUMNS))
        link.hyperlink = r["url"]
        link.font = Font(color="0563C1", underline="single")
    for i, (_, _k, w) in enumerate(COLUMNS, 1):
        ws.column_dimensions[get_column_letter(i)].width = w
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return send_file(buf, as_attachment=True, download_name="job_offers.xlsx",
                     mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
