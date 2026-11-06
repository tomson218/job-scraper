"""Panel ofert pracy – serwer lokalny (Flask). Uruchom start.bat albo: python app.py"""
from __future__ import annotations

import io
import threading
import webbrowser

from flask import Flask, jsonify, request, send_file, render_template

from scraper import config, db
from scraper.config import keyword_label
from scraper.runner import RUNNER
from scraper.sources import ALL

app = Flask(__name__, static_folder="static", template_folder="templates")
app.json.ensure_ascii = False
db.init()

STATUSES = ("new", "interesting", "applied", "rejected", "hidden")


def _filters() -> dict:
    a = request.args
    split = lambda k: [x for x in a.get(k, "").split(",") if x]
    return dict(q=a.get("q", "").strip(), sources=split("sources"), status=a.get("status", "active"),
                levels=split("levels"), remote=a.get("remote") == "1", salary_only=a.get("salary") == "1",
                keyword=a.get("keyword", ""), since=db.get_meta("last_seen_at", "") or "",
                days=int(a.get("days") or 0), sort=a.get("sort", "newest"))


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/api/meta")
def meta():
    cfg = config.load()
    return jsonify({
        "sources": [{"key": c.key, "name": cfg["sources"].get(c.key, {}).get("name", c.name),
                     "enabled": cfg["sources"].get(c.key, {}).get("enabled", True)} for c in ALL],
        "keywords": [keyword_label(k) for k in cfg.get("keywords", [])],
        "stats": db.stats(),
        "last_seen_at": db.get_meta("last_seen_at", ""),
        "runs": db.last_runs(5),
    })


@app.get("/api/offers")
def offers():
    limit = min(int(request.args.get("limit", 200)), 1000)
    offset = int(request.args.get("offset", 0))
    rows, total = db.query_offers(**_filters(), limit=limit, offset=offset)
    return jsonify({"offers": rows, "total": total})


@app.patch("/api/offers/<uid>")
def patch_offer(uid):
    body = request.get_json(force=True) or {}
    if "status" in body and body["status"] not in STATUSES:
        return jsonify({"error": "zły status"}), 400
    ok = db.update_offer(uid, **{k: body[k] for k in ("status", "starred", "note") if k in body})
    return jsonify({"ok": ok})


@app.post("/api/offers/bulk")
def bulk():
    body = request.get_json(force=True) or {}
    status = body.get("status")
    if status not in STATUSES:
        return jsonify({"error": "zły status"}), 400
    n = sum(db.update_offer(u, status=status) for u in body.get("uids", []))
    return jsonify({"updated": n})


@app.post("/api/seen")
def mark_seen():
    db.set_meta("last_seen_at", db.now())
    return jsonify({"last_seen_at": db.get_meta("last_seen_at")})


@app.post("/api/scrape")
def scrape():
    only = (request.get_json(silent=True) or {}).get("only")
    started = RUNNER.start(only)
    return jsonify({"started": started, **RUNNER.status()})


@app.post("/api/scrape/stop")
def scrape_stop():
    RUNNER.stop()
    return jsonify({"stopping": True})


@app.get("/api/scrape/status")
def scrape_status():
    return jsonify(RUNNER.status())


@app.get("/api/config")
def get_config():
    return jsonify(config.load())


@app.put("/api/config")
def put_config():
    new = request.get_json(force=True) or {}
    cfg = config.load()
    for key in ("keywords", "exclude_keywords"):
        if isinstance(new.get(key), list):
            cfg[key] = [str(x).strip() for x in new[key] if str(x).strip()]
    for key, typ in (("max_pages", int), ("headless", bool), ("location", str)):
        if key in new:
            cfg[key] = typ(new[key])
    for k, v in (new.get("sources") or {}).items():
        if k in cfg["sources"] and isinstance(v, dict):
            cfg["sources"][k].update({kk: vv for kk, vv in v.items() if kk in ("enabled", "list_urls", "link_pattern")})
    config.save(cfg)
    return jsonify(cfg)


@app.get("/api/export.xlsx")
def export_xlsx():
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill
    from openpyxl.utils import get_column_letter

    rows, _ = db.query_offers(**_filters(), limit=100000)
    wb = Workbook()
    ws = wb.active
    ws.title = "Oferty"
    cols = [("Stanowisko", "title", 45), ("Firma", "company", 28), ("Lokalizacja", "location", 24),
            ("Zdalnie", "remote", 8), ("Poziom", "level", 9), ("Wynagrodzenie", "salary_text", 24),
            ("Min / mies.", "salary_month_min", 11), ("Max / mies.", "salary_month_max", 11),
            ("Portal", "source", 12), ("Frazy", "keywords", 22), ("Technologie", "tags", 30),
            ("Status", "status", 11), ("Notatka", "note", 30), ("Opublikowano", "published_at", 19),
            ("Znaleziono", "first_seen", 19), ("Link", "url", 50)]
    ws.append([c[0] for c in cols])
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="1F4E78")
    status_pl = {"new": "nowa", "interesting": "ciekawa", "applied": "aplikowałem", "rejected": "odrzucona", "hidden": "ukryta"}
    for r in rows:
        vals = []
        for _, key, _w in cols:
            v = r.get(key)
            if key == "remote":
                v = "tak" if v else ""
            elif key == "status":
                v = status_pl.get(v, v)
            elif key in ("published_at", "first_seen") and v:
                v = v[:16].replace("T", " ")
            vals.append(v)
        ws.append(vals)
        link = ws.cell(row=ws.max_row, column=len(cols))
        link.hyperlink = r["url"]
        link.font = Font(color="0563C1", underline="single")
    for i, (_, _k, w) in enumerate(cols, 1):
        ws.column_dimensions[get_column_letter(i)].width = w
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return send_file(buf, as_attachment=True, download_name="oferty_pracy.xlsx",
                     mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")


if __name__ == "__main__":
    import sys
    port = int(config.load().get("port", 5055))
    if "--no-browser" not in sys.argv:
        threading.Timer(1.2, lambda: webbrowser.open(f"http://127.0.0.1:{port}")).start()
    print(f"\n  Panel ofert: http://127.0.0.1:{port}\n  (zamknij to okno, żeby wyłączyć)\n")
    app.run(host="127.0.0.1", port=port, debug=False, threaded=True)
