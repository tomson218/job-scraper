"""CV files (PDF / DOCX / TXT) attached to CV profiles – stored locally in data/cv/<profile id>/.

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

from . import config

ALLOWED = {".pdf", ".docx", ".txt", ".md"}
MAX_BYTES = 10 * 1024 * 1024
_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


class CvFileError(ValueError):
    """Error with a message for the user (wrong type, file too large, unreadable PDF...)."""


def cv_dir() -> Path:
    return config.DATA_DIR / "cv"


def _profile_dir(profile_id: str) -> Path:
    if not _ID.match(profile_id or ""):
        raise CvFileError("niepoprawny identyfikator profilu")
    return cv_dir() / profile_id


def safe_name(filename: str) -> str:
    """File name without paths and odd characters (Polish letters stay)."""
    name = Path(filename or "cv").name
    name = re.sub(r"[^\w.\- ()]+", "_", name, flags=re.UNICODE).strip(" .") or "cv"
    return name[-120:]


def get(profile_id: str) -> Path | None:
    try:
        d = _profile_dir(profile_id)
    except CvFileError:
        return None
    files = sorted(p for p in d.glob("*") if p.is_file()) if d.is_dir() else []
    return files[0] if files else None


def info(profile_id: str) -> dict | None:
    p = get(profile_id)
    if not p:
        return None
    st = p.stat()
    return {"name": p.name, "size": st.st_size,
            "uploaded": datetime.fromtimestamp(st.st_mtime, timezone.utc).isoformat(timespec="seconds")}


def save(profile_id: str, filename: str, data: bytes) -> tuple[dict, str]:
    """Saves the profile's CV file (replaces the previous one). Returns (info, extracted text)."""
    name = safe_name(filename)
    ext = Path(name).suffix.lower()
    if ext not in ALLOWED:
        raise CvFileError(f"nieobsługiwany typ pliku {ext or '(brak)'} – dozwolone: PDF, DOCX, TXT")
    if not data:
        raise CvFileError("plik jest pusty")
    if len(data) > MAX_BYTES:
        raise CvFileError("plik jest większy niż 10 MB")
    text = extract_text(ext, data)
    d = _profile_dir(profile_id)
    if d.exists():
        shutil.rmtree(d)
    d.mkdir(parents=True)
    (d / name).write_bytes(data)
    return info(profile_id), text


def delete(profile_id: str) -> bool:
    d = _profile_dir(profile_id)
    if not d.exists():
        return False
    shutil.rmtree(d)
    return True


def cleanup(keep_ids: set[str]) -> list[str]:
    """Removes files of profiles that are no longer in the settings (e.g. a deleted profile)."""
    removed = []
    if cv_dir().is_dir():
        for d in cv_dir().iterdir():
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
        raise CvFileError(f"nie udało się odczytać pliku ({type(e).__name__})") from e


def _pdf_text(data: bytes) -> str:
    from pypdf import PdfReader
    reader = PdfReader(io.BytesIO(data))
    if reader.is_encrypted:
        raise CvFileError("PDF jest zabezpieczony hasłem")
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
