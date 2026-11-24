"""GET /api/export.xlsx – filtered offer list as an Excel sheet (same filters as /api/offers)."""
import io

from flask import Blueprint, send_file

from api.common import ALL_ROWS, cv_profiles, query_offers
from scraper import fit, geo
from scraper.models import CONTRACT_LABELS

bp = Blueprint("export", __name__)

COLUMNS = [("Stanowisko", "title", 45), ("Firma", "company", 28), ("Lokalizacja", "location", 24),
           ("Zdalnie", "remote", 8), ("Poziom", "level", 9), ("Wynagrodzenie", "salary_text", 24),
           ("Min / mies.", "salary_month_min", 11), ("Max / mies.", "salary_month_max", 11),
           ("Umowa", "contracts", 14), ("Województwo", "voivodeships", 20), ("Dopasowanie", "fit", 13),
           ("Aktualność", "alive", 16), ("Najlepsze CV", "best_cv", 20), ("Wysłane CV", "applied_cv_name", 16),
           ("Portal", "source", 12), ("Frazy", "keywords", 22), ("Technologie", "tags", 30),
           ("Status", "status", 11), ("Notatka", "note", 30), ("Opublikowano", "published_at", 19),
           ("Znaleziono", "first_seen", 19), ("Link", "url", 50)]
STATUS_PL = {"new": "nowa", "interesting": "ciekawa", "applied": "aplikowałem", "interview": "rozmowa",
             "rejected": "odrzucona", "hidden": "ukryta"}
ALIVE_PL = {"ok": "aktualna", "dead": "nieaktualna?", "unknown": "nie sprawdzono"}


def _cell(key: str, v):
    if key == "remote":
        return "tak" if v else ""
    if key == "status":
        return STATUS_PL.get(v, v)
    if key in ("published_at", "first_seen") and v:
        return v[:16].replace("T", " ")
    if key == "contracts":
        return ", ".join(CONTRACT_LABELS.get(c, c) for c in v or [])
    if key == "voivodeships":
        return ", ".join(geo.label(x) for x in v or [])
    if key == "fit":
        return f"{v['score']}% ({v['profile_name']})" if v else ""
    if key == "alive":
        return ALIVE_PL.get(v or "", "")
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
        best = fit.best(r, profiles) if profiles else None
        r["best_cv"] = f"{best['profile_name']} ({best['score']}%)" if best else ""
        r["applied_cv_name"] = names.get(r.get("applied_cv") or "", r.get("applied_cv") or "")

    wb = Workbook()
    ws = wb.active
    ws.title = "Oferty"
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
