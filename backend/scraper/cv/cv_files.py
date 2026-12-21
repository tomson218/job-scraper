"""CV files (PDF / DOCX / TXT) attached to CV profiles – stored as BLOBs in the database (table cv_files).

One file per profile (uploading a new one replaces the previous one). We extract text from the content
to fill in the profile's skills and compute the match with offers. Files kept on disk by older versions
(data/users/<account id>/cv/<profile id>/) are moved into the table by migration v14 (db_migrations_accounts).
"""
from __future__ import annotations

import io
import re
import zipfile
from dataclasses import dataclass
from pathlib import Path
from xml.etree import ElementTree

from scraper.storage import db

ALLOWED = {".pdf", ".docx", ".txt", ".md"}
MAX_BYTES = 10 * 1024 * 1024
_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


class CvFileError(ValueError):
    """Error with a message for the user (wrong type, file too large, unreadable PDF...)."""


@dataclass(frozen=True)
class CvFile:
    name: str
    data: bytes


def is_valid_id(profile_id: str) -> bool:
    return bool(_ID.match(profile_id or ""))


def _checked_id(profile_id: str) -> str:
    if not is_valid_id(profile_id):
        raise CvFileError("invalid profile id")
    return profile_id


def safe_name(filename: str) -> str:
    """File name without paths and odd characters (Polish letters stay)."""
    name = Path(filename or "cv").name
    name = re.sub(r"[^\w.\- ()]+", "_", name, flags=re.UNICODE).strip(" .") or "cv"
    return name[-120:]


def get(user_id: int, profile_id: str) -> CvFile | None:
    """The profile's file (name and content), or None."""
    with db.connect() as con:
        row = con.execute("SELECT name, data FROM cv_files WHERE user_id=? AND profile_id=?",
                          (user_id, profile_id)).fetchone()
    return CvFile(row["name"], bytes(row["data"])) if row else None


def info(user_id: int, profile_id: str) -> dict | None:
    """{name, size, uploaded} without reading the content, or None."""
    with db.connect() as con:
        row = con.execute("SELECT name, size, uploaded FROM cv_files WHERE user_id=? AND profile_id=?",
                          (user_id, profile_id)).fetchone()
    return dict(row) if row else None


def with_file(user_id: int) -> set[str]:
    """Ids of the account's profiles that have a file."""
    with db.connect() as con:
        return {r[0] for r in con.execute("SELECT profile_id FROM cv_files WHERE user_id=?", (user_id,))}


def _validated(filename: str, data: bytes) -> tuple[str, str]:
    """(safe file name, its extension) – raises CvFileError for a wrong type, an empty or too large file."""
    name = safe_name(filename)
    ext = Path(name).suffix.lower()
    if ext not in ALLOWED:
        raise CvFileError(f"unsupported file type {ext or '(none)'} – allowed: PDF, DOCX, TXT")
    if not data:
        raise CvFileError("the file is empty")
    if len(data) > MAX_BYTES:
        raise CvFileError("the file is larger than 10 MB")
    return name, ext


def store(con, user_id: int, profile_id: str, name: str, data: bytes, uploaded: str) -> None:
    """Writes (or replaces) the profile's file inside an open connection."""
    con.execute("INSERT INTO cv_files(user_id, profile_id, name, data, size, uploaded) VALUES (?,?,?,?,?,?) "
                "ON CONFLICT(user_id, profile_id) DO UPDATE SET name=excluded.name, data=excluded.data, "
                "size=excluded.size, uploaded=excluded.uploaded",
                (user_id, profile_id, name, data, len(data), uploaded))


def save(user_id: int, profile_id: str, filename: str, data: bytes) -> tuple[dict, str]:
    """Saves the profile's CV file (replaces the previous one). Returns (info, extracted text)."""
    _checked_id(profile_id)
    name, ext = _validated(filename, data)
    text = extract_text(ext, data)
    with db.write_lock, db.connect() as con:
        store(con, user_id, profile_id, name, data, db.now())
    return info(user_id, profile_id), text


def delete(user_id: int, profile_id: str) -> bool:
    _checked_id(profile_id)
    with db.write_lock, db.connect() as con:
        return con.execute("DELETE FROM cv_files WHERE user_id=? AND profile_id=?",
                           (user_id, profile_id)).rowcount > 0


def cleanup(user_id: int, keep_ids: set[str]) -> list[str]:
    """Removes the account's files of profiles no longer in its settings (e.g. a deleted profile)."""
    removed = sorted(with_file(user_id) - set(keep_ids))
    with db.write_lock, db.connect() as con:
        con.executemany("DELETE FROM cv_files WHERE user_id=? AND profile_id=?", [(user_id, p) for p in removed])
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
