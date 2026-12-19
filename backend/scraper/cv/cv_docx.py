"""The tailored CV (cv_tailor.build) as a Word file – written with the standard library, no extra package.

A .docx is a zip of a few XML files; this writes the smallest set Word, LibreOffice and Google Docs open:
content types, the package relation, the document and its styles. One column, A4, Calibri – easy to edit further.
"""
from __future__ import annotations

import io
import zipfile
from xml.sax.saxutils import escape

from scraper.common.predicates import is_present

_W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
ACCENT = "1F4E79"
MUTED = "595959"

CONTENT_TYPES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml"
 ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml"
 ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>"""

PACKAGE_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"
 Target="word/document.xml"/>
</Relationships>"""

DOCUMENT_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles"
 Target="styles.xml"/>
</Relationships>"""

STYLES = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles {_W}>
<w:docDefaults>
 <w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="21"/>
 <w:lang w:val="pl-PL"/></w:rPr></w:rPrDefault>
 <w:pPrDefault><w:pPr><w:spacing w:after="60" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault>
</w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/>
 <w:pPr><w:spacing w:after="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="40"/><w:color w:val="{ACCENT}"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/>
 <w:rPr><w:sz w:val="26"/><w:color w:val="{MUTED}"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/>
 <w:next w:val="Normal"/>
 <w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/>
 <w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="{ACCENT}"/></w:pBdr><w:outlineLvl w:val="0"/></w:pPr>
 <w:rPr><w:b/><w:caps/><w:sz w:val="22"/><w:color w:val="{ACCENT}"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/>
 <w:next w:val="Normal"/>
 <w:pPr><w:keepNext/><w:spacing w:before="120" w:after="20"/><w:outlineLvl w:val="1"/></w:pPr>
 <w:rPr><w:b/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Bullet"><w:name w:val="Bullet"/><w:basedOn w:val="Normal"/>
 <w:pPr><w:spacing w:after="20"/><w:ind w:left="360" w:hanging="220"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Small"><w:name w:val="Small"/><w:basedOn w:val="Normal"/>
 <w:pPr><w:spacing w:before="360"/></w:pPr><w:rPr><w:sz w:val="15"/><w:color w:val="{MUTED}"/></w:rPr></w:style>
</w:styles>"""

#: A4 with 2 cm margins
SECTION = ('<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>'
           '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567"'
           ' w:gutter="0"/></w:sectPr>')


def _p(text: str, style: str = "Normal") -> str:
    return (f'<w:p><w:pPr><w:pStyle w:val="{style}"/></w:pPr>'
            f'<w:r><w:t xml:space="preserve">{escape(text)}</w:t></w:r></w:p>')


def _bullet(text: str) -> str:
    return _p(f"•  {text}", "Bullet")


def _blocks(items: list[dict]) -> list[str]:
    out = []
    for block in items:
        out.append(_p(block["heading"], "Heading2"))
        out.extend(_bullet(line["text"]) if line["bullet"] else _p(line["text"]) for line in block["lines"])
    return out


def _section(heading: str, body: list[str]) -> list[str]:
    """A heading with its paragraphs; an empty section is left out."""
    return [_p(heading, "Heading1"), *body] if is_present(body) else []


def _joined(items: list[str]) -> list[str]:
    return [_p(" · ".join(items))] if is_present(items) else []


def _paragraph(text: str) -> list[str]:
    return [_p(text)] if is_present(text) else []


def body(cv: dict) -> list[str]:
    h = cv["headings"]
    out = [_p(cv["name"], "Title"), _p(cv["headline"], "Subtitle")]
    if is_present(cv["contact"]):
        out.append(_p("  |  ".join(cv["contact"])))
    out += _section(h["summary"], _paragraph(cv["summary"]))
    out += _section(h["key_skills"], _joined(cv["key_skills"]))
    out += _section(h["experience"], _blocks(cv["experience"]))
    out += _section(h["other_skills"], _joined(cv["other_skills"]))
    out += _section(h["education"], _blocks(cv["education"]))
    out += _section(h["languages"], [_bullet(lang) for lang in cv["languages"]])
    if is_present(cv["clause"]):
        out.append(_p(cv["clause"], "Small"))
    return out


def render(cv: dict) -> bytes:
    document = (f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document {_W}><w:body>'
                + "".join(body(cv)) + SECTION + "</w:body></w:document>")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", CONTENT_TYPES)
        z.writestr("_rels/.rels", PACKAGE_RELS)
        z.writestr("word/_rels/document.xml.rels", DOCUMENT_RELS)
        z.writestr("word/document.xml", document)
        z.writestr("word/styles.xml", STYLES)
    return buf.getvalue()
