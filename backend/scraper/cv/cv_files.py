"""CV files (PDF / DOCX / TXT) attached to CV profiles – stored locally in data/users/<account id>/cv/<profile id>/.

One file per profile (uploading a new one replaces the previous one). We extract text from the content
to fill in the profile's skills and compute the match with offers.
"""
from __future__ import annotations

import io
import re
import shutil
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from xml.etree import ElementTree

from scraper.settings import config

ALLOWED = {".pdf", ".docx", ".txt", ".md"}
MAX_BYTES = 10 * 1024 * 1024
_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


class CvFileError(ValueError):
    """Error with a message for the user (wrong type, file too large, unreadable PDF...)."""


#: the account that owned data/cv/ before accounts existed
LEGACY_OWNER_ID = 1


def legacy_dir() -> Path:
    """data/cv/ – the CV files from before accounts existed (they belong to user 1)."""
    return config.DATA_DIR / "cv"


def cv_dir(user_id: int) -> Path:
    return config.DATA_DIR / "users" / str(int(user_id)) / "cv"


def is_legacy_left(user_id: int) -> bool:
    return user_id == LEGACY_OWNER_ID and legacy_dir().is_dir() and not cv_dir(user_id).exists()


def claim_legacy_files(user_id: int) -> None:
    """Moves data/cv/ to user 1's folder once (nothing is copied twice, nothing is deleted)."""
    if is_legacy_left(user_id):
        cv_dir(user_id).parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(legacy_dir()), str(cv_dir(user_id)))


def _profile_dir(user_id: int, profile_id: str) -> Path:
    if not _ID.match(profile_id or ""):
        raise CvFileError("invalid profile id")
    claim_legacy_files(user_id)
    return cv_dir(user_id) / profile_id


def safe_name(filename: str) -> str:
    """File name without paths and odd characters (Polish letters stay)."""
    name = Path(filename or "cv").name
    name = re.sub(r"[^\w.\- ()]+", "_", name, flags=re.UNICODE).strip(" .") or "cv"
    return name[-120:]


def get(user_id: int, profile_id: str) -> Path | None:
    try:
        d = _profile_dir(user_id, profile_id)
    except CvFileError:
        return None
    files = sorted(p for p in d.glob("*") if p.is_file()) if d.is_dir() else []
    return files[0] if files else None


def info(user_id: int, profile_id: str) -> dict | None:
    p = get(user_id, profile_id)
    if not p:
        return None
    st = p.stat()
    return {"name": p.name, "size": st.st_size,
            "uploaded": datetime.fromtimestamp(st.st_mtime, timezone.utc).isoformat(timespec="seconds")}


def save(user_id: int, profile_id: str, filename: str, data: bytes) -> tuple[dict, str]:
    """Saves the profile's CV file (replaces the previous one). Returns (info, extracted text)."""
    name = safe_name(filename)
    ext = Path(name).suffix.lower()
    if ext not in ALLOWED:
        raise CvFileError(f"unsupported file type {ext or '(none)'} – allowed: PDF, DOCX, TXT")
    if not data:
        raise CvFileError("the file is empty")
    if len(data) > MAX_BYTES:
        raise CvFileError("the file is larger than 10 MB")
    text = extract_text(ext, data)
    d = _profile_dir(user_id, profile_id)
    if d.exists():
        shutil.rmtree(d)
    d.mkdir(parents=True)
    (d / name).write_bytes(data)
    return info(user_id, profile_id), text


def delete(user_id: int, profile_id: str) -> bool:
    d = _profile_dir(user_id, profile_id)
    if not d.exists():
        return False
    shutil.rmtree(d)
    return True


def cleanup(user_id: int, keep_ids: set[str]) -> list[str]:
    """Removes the account's files of profiles no longer in its settings (e.g. a deleted profile)."""
    removed = []
    claim_legacy_files(user_id)
    if cv_dir(user_id).is_dir():
        for d in cv_dir(user_id).iterdir():
            if d.is_dir() and d.name not in keep_ids:
                shutil.rmtree(d)
                removed.append(d.name)
    return removed


# ----------------------------------------------------------------- text from file
def extract_text(ext: str, data: bytes) -> str:
    try:
        if ext == ".pdf":
            return _pdf_text(data)
        if ext == ".docx":
            return _docx_text(data)
        return _plain_text(data)
    except CvFileError:
        raise
    except Exception as e:  # corrupted file etc.
        raise CvFileError(f"could not read the file ({type(e).__name__})") from e


def _pdf_text(data: bytes) -> str:
    from pypdf import PdfReader
    reader = PdfReader(io.BytesIO(data))
    if reader.is_encrypted:
        raise CvFileError("the PDF is password-protected")
    return "\n".join((page.extract_text() or "") for page in reader.pages[:20]).strip()


_W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def _docx_text(data: bytes) -> str:
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        xml = z.read("word/document.xml")
    root = ElementTree.fromstring(xml)
    paragraphs = ["".join(t.text or "" for t in p.iter(f"{_W}t")) for p in root.iter(f"{_W}p")]
    return "\n".join(p for p in paragraphs if p.strip())


def _plain_text(data: bytes) -> str:
    for enc in ("utf-8-sig", "cp1250", "latin-1"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    return ""
