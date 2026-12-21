"""Uploading, downloading and deleting CV files."""
from __future__ import annotations

from conftest import USER

import io
import zipfile
import pytest

from scraper.cv import cv_files


def make_pdf(text: str) -> bytes:
    """Minimal valid PDF with one page of text (with an xref table)."""
    stream = f"BT /F1 12 Tf 72 720 Td ({text}) Tj ET".encode()
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R "
        b"/Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out, offsets = io.BytesIO(), []
    out.write(b"%PDF-1.4\n")
    for i, body in enumerate(objects, 1):
        offsets.append(out.tell())
        out.write(b"%d 0 obj\n" % i + body + b"\nendobj\n")
    xref = out.tell()
    out.write(b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1))
    for off in offsets:
        out.write(b"%010d 00000 n \n" % off)
    out.write(b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objects) + 1, xref))
    return out.getvalue()


def make_docx(*paragraphs: str) -> bytes:
    ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
    body = "".join(f"<w:p><w:r><w:t>{p}</w:t></w:r></w:p>" for p in paragraphs)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("word/document.xml", f'<w:document xmlns:w="{ns}"><w:body>{body}</w:body></w:document>')
    return buf.getvalue()


def upload(client, pid, data: bytes, name: str):
    return client.post(f"/api/cv/{pid}/file", data={"file": (io.BytesIO(data), name)},
                       content_type="multipart/form-data")


@pytest.fixture
def profiles(client):
    client.put("/api/config", json={"cv_profiles": [
        {"id": "data", "name": "Data", "skills": ["SQL", "Power BI"], "roles": ["Data Analyst"], "level": "junior"},
        {"id": "web", "name": "Web", "skills": ["React", "TypeScript"], "roles": ["Frontend Developer"], "level": "junior"},
    ]})
    return ["data", "web"]


@pytest.mark.parametrize("name, data", [
    ("cv.txt", "Doświadczenie: Python, SQL, Power BI".encode("utf-8")),
    ("cv.txt", "Doświadczenie: Python, SQL, Power BI".encode("cp1250")),
    ("cv.pdf", make_pdf("Skills: Python, SQL, Power BI")),
    ("cv.docx", make_docx("Jan Kowalski", "Umiejętności: Python, SQL, Power BI")),
])
def test_upload_extracts_skills(client, profiles, name, data):
    r = upload(client, "data", data, name)

    body = r.get_json()
    result = {
        "status_code": r.status_code,
        "has_skills": {"python", "sql", "power bi"} <= {s.lower() for s in body["skills"]},
        "file_name": body["file"]["name"],
        "file_size": body["file"]["size"],
        "has_text": body["text_chars"] > 10,
    }
    expected = {"status_code": 200, "has_skills": True, "file_name": name, "file_size": len(data), "has_text": True}
    assert result == expected


def test_download_and_delete(client, profiles):
    data = make_pdf("Python")
    upload(client, "data", data, "Moje CV (2026).pdf")

    with client.get("/api/cv/data/file") as r:
        downloaded = (r.status_code, r.data, "Moje CV (2026).pdf" in r.headers["Content-Disposition"])
    deleted = client.delete("/api/cv/data/file").get_json()
    after_delete = client.get("/api/cv/data/file").status_code

    result = (downloaded, deleted, after_delete)
    expected = ((200, data, True), {"deleted": True}, 404)
    assert result == expected


def test_new_upload_replaces_old_file(client, profiles):
    upload(client, "data", b"Python", "stare.txt")

    upload(client, "data", b"SQL", "nowe.txt")

    result = cv_files.get(USER, "data")
    expected = cv_files.CvFile("nowe.txt", b"SQL")
    assert result == expected


@pytest.mark.parametrize("pid, name, data, msg", [
    ("data", "cv.exe", b"MZ", "unsupported file type"),
    ("data", "cv.txt", b"", "the file is empty"),
    ("data", "cv.pdf", b"to nie jest pdf", "could not read the file"),
    ("zly id!", "cv.txt", b"Python", "invalid profile id"),
])
def test_upload_validation(client, profiles, pid, name, data, msg):
    r = upload(client, pid, data, name)

    result = {
        "status_code": r.status_code,
        "has_message": msg in r.get_json()["error"],
        "saved_file": cv_files.get(USER, "data"),  # nothing was saved
    }
    expected = {"status_code": 400, "has_message": True, "saved_file": None}
    assert result == expected


def test_upload_too_large(client, profiles, monkeypatch):
    monkeypatch.setattr(cv_files, "MAX_BYTES", 10)

    r = upload(client, "data", b"Python SQL Excel", "cv.txt")

    result = (r.status_code, "10 MB" in r.get_json()["error"])
    expected = (400, True)
    assert result == expected


def test_upload_requires_file_field(client, profiles):
    result = client.post("/api/cv/data/file", data={}, content_type="multipart/form-data").status_code
    expected = 400
    assert result == expected


def test_filename_cannot_escape_cv_folder(client, profiles):
    upload(client, "data", b"Python", "../../evil.txt")

    result = cv_files.info(USER, "data")["name"]
    expected = "evil.txt"
    assert result == expected


def test_file_info_in_config_and_meta(client, profiles):
    upload(client, "web", b"React", "web.txt")

    cfg = {p["id"]: p for p in client.get("/api/config").get_json()["cv_profiles"]}
    meta = {p["id"]: p for p in client.get("/api/meta").get_json()["cv_profiles"]}

    result = (cfg["web"]["file"]["name"], cfg["data"]["file"], meta["web"]["file"]["name"])
    expected = ("web.txt", None, "web.txt")
    assert result == expected


def test_removing_profile_deletes_its_file(client, profiles):
    upload(client, "web", b"React", "web.txt")

    client.put("/api/config", json={"cv_profiles": [{"id": "data", "name": "Data"}]})

    result = (cv_files.get(USER, "web"), cv_files.with_file(USER))
    expected = (None, set())
    assert result == expected


def test_up_to_20_profiles(client):
    client.put("/api/config", json={"cv_profiles": [{"name": f"CV {i}"} for i in range(25)]})

    result = len(client.get("/api/config").get_json()["cv_profiles"])
    expected = 20
    assert result == expected
