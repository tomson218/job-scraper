"""CV: skills from pasted text and CV profile files (upload / download / delete)."""
from flask import Blueprint, jsonify, request, send_file

from scraper import cv_files, fit

bp = Blueprint("cv", __name__)


@bp.post("/cv/extract")
def extract_skills():
    return jsonify(fit.extract_from_cv_text((request.get_json(force=True) or {}).get("text", "")))


@bp.post("/cv/<profile_id>/file")
def upload_file(profile_id):
    """Uploads a CV file (multipart, field "file") to a profile – replaces the previous file.

    Returns file info and the skills recognised in the content (the frontend adds them to the profile).
    The profile does not have to be saved in the settings yet (e.g. "Dodaj CV z pliku").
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
