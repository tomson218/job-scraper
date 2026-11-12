"""CV: umiejętności z wklejonego tekstu oraz pliki CV profili (wgranie / pobranie / usunięcie)."""
from flask import Blueprint, jsonify, request, send_file

from scraper import cv_files, fit

bp = Blueprint("cv", __name__)


@bp.post("/cv/extract")
def extract_skills():
    return jsonify(fit.extract_from_cv_text((request.get_json(force=True) or {}).get("text", "")))


@bp.post("/cv/<profile_id>/file")
def upload_file(profile_id):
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


@bp.get("/cv/<profile_id>/file")
def download_file(profile_id):
    path = cv_files.get(profile_id)
    if not path:
        return jsonify({"error": "ten profil nie ma wgranego pliku CV"}), 404
    return send_file(path, as_attachment=True, download_name=path.name)


@bp.delete("/cv/<profile_id>/file")
def delete_file(profile_id):
    try:
        return jsonify({"deleted": cv_files.delete(profile_id)})
    except cv_files.CvFileError as e:
        return jsonify({"error": str(e)}), 400
