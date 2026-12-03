"""GET /api/export.xlsx – filtered offer list as an Excel sheet (same filters as /api/offers)."""
import io

from flask import Blueprint, send_file

from api.common import ALL_ROWS, cv_profiles, query_offers
from scraper import fit, geo
from scraper.models import CONTRACT_LABELS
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


def is_remote_column(key: str) -> bool:
    return key == "remote"


def is_status_column(key: str) -> bool:
    return key == "status"


def is_date_column(key: str) -> bool:
    return key in ("published_at", "first_seen")


def is_contracts_column(key: str) -> bool:
    return key == "contracts"


def is_region_column(key: str) -> bool:
    return key == "voivodeships"


def is_fit_column(key: str) -> bool:
    return key == "fit"


def is_alive_column(key: str) -> bool:
    return key == "alive"


def _cell(key: str, v):
    if is_remote_column(key):
        return "yes" if is_present(v) else ""
    if is_status_column(key):
        return STATUS_LABEL.get(v, v)
    if is_date_column(key) and is_present(v):
        return v[:16].replace("T", " ")
    if is_contracts_column(key):
        return ", ".join(CONTRACT_LABELS.get(c, c) for c in v or [])
    if is_region_column(key):
        return ", ".join(geo.label(x) for x in v or [])
    if is_fit_column(key):
        return f"{v['score']}% ({v['profile_name']})" if is_present(v) else ""
    if is_alive_column(key):
        return ALIVE_LABEL.get(v or "", "")
    return v


@bp.get("/export.xlsx")
def export_xlsx():
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill
    from openpyxl.utils import get_column_letter

    rows, _ = query_offers(ALL_ROWS, 0)
    profiles = cv_profiles()
    names = {p["id"]: p["name"] for p in profiles}
    for r in rows:
        best = fit.best(r, profiles) if is_present(profiles) else None
        r["best_cv"] = f"{best['profile_name']} ({best['score']}%)" if is_present(best) else ""
        r["applied_cv_name"] = names.get(r.get("applied_cv") or "", r.get("applied_cv") or "")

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
