"""Panel ofert pracy – API (Flask) + serwowanie zbudowanego frontendu React (frontend/dist).

Uruchom start.bat albo: python backend/app.py
Podczas pracy nad frontendem: `npm run dev` w folderze frontend (Vite przekierowuje /api na ten serwer).
"""
from __future__ import annotations

import io
import threading
import webbrowser
from pathlib import Path

from flask import Flask, abort, jsonify, request, send_file, send_from_directory

from scraper import config, cv_files, db, fit, geo, models
from scraper.config import keyword_label
from scraper.models import CONTRACT_LABELS, unpack
from scraper.runner import RUNNER
from scraper.sources import ALL

FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"

app = Flask(__name__, static_folder=None)
app.json.ensure_ascii = False
models.EXTRA_CITIES = config.load().get("extra_cities") or {}
db.init()

STATUSES = ("new", "interesting", "applied", "rejected", "hidden")


def _int(v, default=0) -> int:
    try:
        return int(v)
    except (TypeError, ValueError):
        return default


def _filters() -> dict:
    a = request.args
    split = lambda k: [x for x in a.get(k, "").split(",") if x]
    sort = a.get("sort", "newest")
    return dict(q=a.get("q", "").strip(), sources=split("sources"), status=a.get("status", "active"),
                levels=split("levels"), remote=a.get("remote") == "1", salary_only=a.get("salary") == "1",
                keyword=a.get("keyword", ""), since=db.get_meta("last_seen_at", "") or "",
                days=_int(a.get("days")), sort="newest" if sort == "fit" else sort,
                contracts=split("contracts"), hide_b2b_only=a.get("nob2b") == "1",
                voivodeships=split("voi"), with_remote=a.get("voi_remote") == "1",
                max_level=_int(a.get("max_level")), level_unknown=a.get("level_unknown", "1") == "1",
                hide_dead=a.get("hide_dead") == "1")


def _profiles() -> list[dict]:
    return fit.normalize_profiles(config.load().get("cv_profiles"))


def _cv_ranking(r: dict, profiles: list[dict], with_file: set[str]) -> list[dict]:
    return [{"profile": s["profile"], "profile_name": s["profile_name"], "score": s["score"],
             "has_file": s["profile"] in with_file} for s in fit.ranked(r, profiles)]


def _with_fit(rows: list[dict], *, ranking: bool = False) -> list[dict]:
    """Dopisuje do ofert wynik dopasowania do CV (parametr cv=best|<id profilu>|pusty).

    ranking=True: także `cv_ranking` – wszystkie profile CV od najlepiej pasującego
    (tylko dla zwracanej strony, nie dla całej bazy).
    """
    which = request.args.get("cv", "")
    profiles = _profiles()
    with_file = {p["id"] for p in profiles if cv_files.get(p["id"])} if ranking else set()
    for r in rows:
        r["fit"] = fit.best(r, profiles, which) if which and profiles else None
        if ranking:
            r["cv_ranking"] = _cv_ranking(r, profiles, with_file)
        r["contracts"] = unpack(r.get("contract"))
        r["voivodeships"] = unpack(r.get("voivodeship"))
    return rows


def _query(limit: int, offset: int, *, ranking: bool = False) -> tuple[list[dict], int]:
    """Zwykłe stronicowanie w SQL; przy sortowaniu/filtrze po dopasowaniu liczymy dla wszystkich."""
    min_fit = _int(request.args.get("min_fit"))
    by_fit = request.args.get("sort") == "fit"
    if (by_fit or min_fit) and request.args.get("cv"):
        rows, _ = db.query_offers(**_filters(), limit=100000, offset=0)
        rows = _with_fit(rows)
        if min_fit:
            rows = [r for r in rows if r["fit"] and r["fit"]["score"] >= min_fit]
        if by_fit:
            rows.sort(key=lambda r: -(r["fit"]["score"] if r["fit"] else -1))
        page = rows[offset:offset + limit]
        if ranking:
            _with_fit(page, ranking=True)
        return page, len(rows)
    rows, total = db.query_offers(**_filters(), limit=limit, offset=offset)
    return _with_fit(rows, ranking=ranking), total


@app.get("/", defaults={"path": ""})
@app.get("/<path:path>")
def frontend(path: str):
    """Zbudowany frontend React; nieznane ścieżki (poza /api) -> index.html."""
    if path.startswith("api/"):
        abort(404)
    if not (FRONTEND_DIST / "index.html").exists():
        return ("<h2>Brak zbudowanego frontendu</h2><p>Uruchom <code>npm install</code> i <code>npm run build</code> "
                "w folderze <code>frontend</code> (start.bat robi to sam, jeśli masz Node.js).</p>", 503)
    if path and (FRONTEND_DIST / path).is_file():
        return send_from_directory(FRONTEND_DIST, path)
    return send_from_directory(FRONTEND_DIST, "index.html")


@app.get("/api/health")
def health():
    """Lekki test dla healthchecka Dockera."""
    return jsonify({"ok": True})


@app.get("/api/meta")
def meta():
    cfg = config.load()
    return jsonify({
        "sources": [{"key": c.key, "name": cfg["sources"].get(c.key, {}).get("name", c.name),
                     "enabled": cfg["sources"].get(c.key, {}).get("enabled", True)} for c in ALL],
        "keywords": [keyword_label(k) for k in cfg.get("keywords", [])],
        "voivodeships": list(geo.VOIVODESHIPS.items()),      # lista par – zachowuje kolejność
        "my_voivodeships": cfg.get("my_voivodeships", []),
        "contracts": list(CONTRACT_LABELS.items()),
        "cv_profiles": [{"id": p["id"], "name": p["name"], "file": cv_files.info(p["id"])}
                        for p in fit.normalize_profiles(cfg.get("cv_profiles"))],
        "stats": db.stats(),
        "last_seen_at": db.get_meta("last_seen_at", ""),
        "runs": db.last_runs(5),
    })


@app.get("/api/offers")
def offers():
    limit = min(_int(request.args.get("limit"), 200), 1000)
    offset = _int(request.args.get("offset"))
    rows, total = _query(limit, offset, ranking=True)
    return jsonify({"offers": rows, "total": total})


@app.get("/api/offers/uids")
def offer_uids():
    """Identyfikatory WSZYSTKICH ofert pasujących do filtrów (do „zaznacz wszystkie pasujące”)."""
    rows, total = _query(100000, 0)
    return jsonify({"uids": [r["uid"] for r in rows], "total": total})


@app.patch("/api/offers/<uid>")
def patch_offer(uid):
    body = request.get_json(force=True) or {}
    if "status" in body and body["status"] not in STATUSES:
        return jsonify({"error": "zły status"}), 400
    if "applied_cv" in body and not (body["applied_cv"] is None or (isinstance(body["applied_cv"], str)
                                                                    and len(body["applied_cv"]) <= 64)):
        return jsonify({"error": "zły profil CV"}), 400
    ok = db.update_offer(uid, **{k: body[k] for k in ("status", "starred", "note", "applied_cv") if k in body})
    return jsonify({"ok": ok})


@app.post("/api/offers/bulk")
def bulk():
    """{"uids": [...], "status": "rejected"}  albo  {"uids": [...], "starred": 1}"""
    body = request.get_json(force=True) or {}
    fields = {}
    if "status" in body:
        if body["status"] not in STATUSES:
            return jsonify({"error": "zły status"}), 400
        fields["status"] = body["status"]
    if "starred" in body:
        fields["starred"] = 1 if body["starred"] else 0
    if not fields:
        return jsonify({"error": "podaj status albo starred"}), 400
    uids = [str(u) for u in body.get("uids", []) if u][:100000]  # także „wszystkie pasujące do filtrów”
    return jsonify({"updated": db.update_many(uids, **fields)})


@app.post("/api/seen")
def mark_seen():
    db.set_meta("last_seen_at", db.now())
    return jsonify({"last_seen_at": db.get_meta("last_seen_at")})


@app.post("/api/scrape")
def scrape():
    only = (request.get_json(silent=True) or {}).get("only")
    started = RUNNER.start(only)
    # "started" na końcu: status() ma własne pole "started" (znacznik czasu), które nadpisywałoby wynik
    return jsonify({**RUNNER.status(), "started": started})


@app.post("/api/alive")
def alive_check():
    """Sprawdź aktualność: wszystkich "do sprawdzenia" albo podanych uids (np. zaznaczonych)."""
    uids = [str(u) for u in ((request.get_json(silent=True) or {}).get("uids") or [])][:2000] or None
    started = RUNNER.start_alive(uids)
    return jsonify({**RUNNER.status(), "started": started})


@app.post("/api/cv/extract")
def cv_extract():
    return jsonify(fit.extract_from_cv_text((request.get_json(force=True) or {}).get("text", "")))


@app.post("/api/scrape/stop")
def scrape_stop():
    RUNNER.stop()
    return jsonify({"stopping": True})


@app.get("/api/scrape/status")
def scrape_status():
    return jsonify(RUNNER.status())


def _config_with_files(cfg: dict) -> dict:
    """Do profili CV dopisuje informację o wgranym pliku (nie zapisujemy jej w config.json)."""
    out = dict(cfg)
    out["cv_profiles"] = [{**p, "file": cv_files.info(p["id"])} for p in fit.normalize_profiles(cfg.get("cv_profiles"))]
    return out


@app.get("/api/config")
def get_config():
    return jsonify(_config_with_files(config.load()))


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
    if isinstance(new.get("cv_profiles"), list):
        cfg["cv_profiles"] = fit.normalize_profiles(new["cv_profiles"])
    if isinstance(new.get("my_voivodeships"), list):
        cfg["my_voivodeships"] = [v for v in new["my_voivodeships"] if v in geo.VOIVODESHIPS]
    if isinstance(new.get("alive_check"), dict):
        ac = cfg.setdefault("alive_check", {})
        if "after_scrape" in new["alive_check"]:
            ac["after_scrape"] = bool(new["alive_check"]["after_scrape"])
        if "hours" in new["alive_check"]:
            ac["hours"] = max(1, _int(new["alive_check"]["hours"], 24))
    for k, v in (new.get("sources") or {}).items():
        if k in cfg["sources"] and isinstance(v, dict):
            cfg["sources"][k].update({kk: vv for kk, vv in v.items() if kk in ("enabled", "list_urls", "link_pattern")})
    config.save(cfg)
    if isinstance(new.get("cv_profiles"), list):  # pliki usuniętych profili
        cv_files.cleanup({p["id"] for p in cfg["cv_profiles"]})
    return jsonify(_config_with_files(cfg))


# ----------------------------------------------------------------- pliki CV
@app.post("/api/cv/<profile_id>/file")
def cv_upload(profile_id):
    """Wgranie pliku CV (multipart, pole "file") do profilu – zastępuje poprzedni plik.

    Zwraca info o pliku i umiejętności rozpoznane w treści (frontend dopisuje je do profilu).
    Profil nie musi być jeszcze zapisany w ustawieniach (np. „Dodaj CV z pliku”).
    """
    f = request.files.get("file")
    if f is None:
        return jsonify({"error": "brak pliku (pole 'file')"}), 400
    try:
        info, text = cv_files.save(profile_id, f.filename or "cv", f.read(cv_files.MAX_BYTES + 1))
    except cv_files.CvFileError as e:
        return jsonify({"error": str(e)}), 400
    found = fit.extract_from_cv_text(text)
    return jsonify({"file": info, "skills": found["skills"], "text_chars": len(text)})


@app.get("/api/cv/<profile_id>/file")
def cv_download(profile_id):
    path = cv_files.get(profile_id)
    if not path:
        return jsonify({"error": "ten profil nie ma wgranego pliku CV"}), 404
    return send_file(path, as_attachment=True, download_name=path.name)


@app.delete("/api/cv/<profile_id>/file")
def cv_delete(profile_id):
    try:
        return jsonify({"deleted": cv_files.delete(profile_id)})
    except cv_files.CvFileError as e:
        return jsonify({"error": str(e)}), 400


@app.get("/api/export.xlsx")
def export_xlsx():
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill
    from openpyxl.utils import get_column_letter

    rows, _ = _query(100000, 0)
    profiles = _profiles()
    names = {p["id"]: p["name"] for p in profiles}
    for r in rows:
        best = fit.best(r, profiles) if profiles else None
        r["best_cv"] = f"{best['profile_name']} ({best['score']}%)" if best else ""
        r["applied_cv_name"] = names.get(r.get("applied_cv") or "", r.get("applied_cv") or "")
    wb = Workbook()
    ws = wb.active
    ws.title = "Oferty"
    cols = [("Stanowisko", "title", 45), ("Firma", "company", 28), ("Lokalizacja", "location", 24),
            ("Zdalnie", "remote", 8), ("Poziom", "level", 9), ("Wynagrodzenie", "salary_text", 24),
            ("Min / mies.", "salary_month_min", 11), ("Max / mies.", "salary_month_max", 11),
            ("Umowa", "contracts", 14), ("Województwo", "voivodeships", 20), ("Dopasowanie", "fit", 13),
            ("Aktualność", "alive", 16), ("Najlepsze CV", "best_cv", 20), ("Wysłane CV", "applied_cv_name", 16),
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
            elif key == "contracts":
                v = ", ".join(CONTRACT_LABELS.get(c, c) for c in v or [])
            elif key == "voivodeships":
                v = ", ".join(geo.label(x) for x in v or [])
            elif key == "fit":
                v = f"{v['score']}% ({v['profile_name']})" if v else ""
            elif key == "alive":
                v = {"ok": "aktualna", "dead": "nieaktualna?", "unknown": "nie sprawdzono"}.get(v or "", "")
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
    return send_file(buf, as_attachment=True, download_name="job_offers.xlsx",
                     mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")


if __name__ == "__main__":
    import sys
    port = int(config.load().get("port", 5055))
    if "--no-browser" not in sys.argv:
        threading.Timer(1.2, lambda: webbrowser.open(f"http://127.0.0.1:{port}")).start()
    print(f"\n  Job offers panel: http://127.0.0.1:{port}\n  (close this window to stop it)\n")
    app.run(host="127.0.0.1", port=port, debug=False, threaded=True)
