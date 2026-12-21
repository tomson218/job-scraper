"""CV: skills from pasted text, CV profile files (upload / download / delete) and a CV tailored to an offer."""
import io

from flask import Blueprint, jsonify, request, send_file

from api.common import cv_profiles
from api.session import current_user_id, user_cfg
from scraper.cv import cv_details, cv_docx, cv_files, cv_tailor, fit, roles
from scraper.storage import db
from scraper.settings import settings_store
from scraper.common.predicates import is_list, is_none, is_present

DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

bp = Blueprint("cv", __name__)


@bp.get("/cv/roles")
def role_options():
    """Job titles offered as checkboxes in the CV profiles: the search phrases and the titles already used."""
    cfg = user_cfg()
    return jsonify({"roles": roles.role_options(cfg.get("keywords") or [], cv_profiles()),
                    "max_roles": roles.MAX_ROLES, "max_length": roles.MAX_ROLE_LENGTH})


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
    if is_none(f):
        return jsonify({"error": "no file (field 'file')"}), 400
    try:
        info, text = cv_files.save(current_user_id(), profile_id, f.filename or "cv", f.read(cv_files.MAX_BYTES + 1))
    except cv_files.CvFileError as e:
        return jsonify({"error": str(e)}), 400
    found = fit.extract_from_cv_text(text)
    return jsonify({"file": info, "skills": found["skills"], "text_chars": len(text)})


@bp.get("/cv/<profile_id>/file")
def download_file(profile_id):
    file = cv_files.get(current_user_id(), profile_id)
    if not is_present(file):
        return jsonify({"error": "this profile has no uploaded CV file"}), 404
    return send_file(io.BytesIO(file.data), as_attachment=True, download_name=file.name)


@bp.delete("/cv/<profile_id>/file")
def delete_file(profile_id):
    try:
        return jsonify({"deleted": cv_files.delete(current_user_id(), profile_id)})
    except cv_files.CvFileError as e:
        return jsonify({"error": str(e)}), 400


# ------------------------------------------------------------------ a CV tailored to one offer

def is_switched_on(value: object) -> bool:
    return value is True


def _profile_for(offer: dict, profiles: list[dict], profile_id: str) -> dict | None:
    """The asked profile, or the best match for the offer when none is given."""
    wanted = profile_id or (fit.best(offer, profiles) or {}).get("profile", "")
    return next((p for p in profiles if p["id"] == wanted), None)


def _offer_and_profile(uid: str, profile_id: str):
    """(offer, profile, None) or (None, None, error response)."""
    offer = db.get_offer(current_user_id(), uid)
    if is_none(offer):
        return None, None, (jsonify({"error": "no such offer"}), 404)
    profile = _profile_for(offer, cv_profiles(), profile_id)
    if is_none(profile):
        return None, None, (jsonify({"error": "no such CV profile – add one in My CVs"}), 404)
    return offer, profile, None


@bp.get("/cv/tailor/<uid>")
def tailor_preview(uid):
    """What a CV for this offer would contain: skills you have, skills the offer wants that your profile lacks."""
    offer, profile, error = _offer_and_profile(uid, request.args.get("profile", ""))
    if is_present(error):
        return error
    details = cv_details.normalize(user_cfg().get("cv_details"))
    parts = cv_tailor.plan(offer, profile)
    return jsonify({"profile": profile["id"], "profile_name": profile["name"],
                    "headline": cv_tailor.headline(offer.get("title") or ""), **parts,
                    "language": details["language"], "missing_details": cv_details.missing_fields(details)})


def _ticked_skills(body: dict) -> list[str]:
    return [str(s) for s in body.get("skills") or []] if is_list(body.get("skills")) else []


def _save_ticked_skills(cfg: dict, offer: dict, profile: dict, ticked: list[str]) -> None:
    """The ticked missing skills join the CV profile (save_skills)."""
    added = cv_tailor.confirmed(cv_tailor.plan(offer, profile)["missing"], ticked)
    cfg["cv_profiles"] = cv_tailor.with_skills(cv_profiles(), profile["id"], added)
    settings_store.save(current_user_id(), cfg)


@bp.post("/cv/tailor/<uid>")
def tailor_docx(uid):
    """The tailored CV as a Word file. Body: {profile, skills: [ticked missing skills], save_skills: bool}."""
    body = request.get_json(silent=True) or {}
    offer, profile, error = _offer_and_profile(uid, str(body.get("profile") or ""))
    if is_present(error):
        return error
    cfg = user_cfg()
    details = cv_details.normalize(cfg.get("cv_details"))
    missing = cv_details.missing_fields(details)
    if is_present(missing):
        return jsonify({"error": "fill in your details in My CVs first: " + ", ".join(missing)}), 400
    ticked = _ticked_skills(body)
    if is_switched_on(body.get("save_skills")):
        _save_ticked_skills(cfg, offer, profile, ticked)
    document = cv_docx.render(cv_tailor.build(offer, profile, details, ticked))
    return send_file(io.BytesIO(document), mimetype=DOCX_MIME, as_attachment=True,
                     download_name=cv_tailor.file_name(details["full_name"], offer))
