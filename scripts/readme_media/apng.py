"""Animated PNG (APNG) from PNG screenshots – no extra packages. GitHub and every current browser play it like a GIF,
with full colour (a GIF has 256), which keeps the dark theme clean.

Every frame must have the same size and colour format (screenshots of one browser window do).
"""
from __future__ import annotations

import struct
import zlib
from dataclasses import dataclass
from pathlib import Path

SIGNATURE = b"\x89PNG\r\n\x1a\n"


@dataclass(frozen=True)
class Frame:
    png: bytes
    #: how long the frame stays on screen
    milliseconds: int


def _chunks(png: bytes) -> list[tuple[bytes, bytes]]:
    """[(type, data)] of a PNG file."""
    if not png.startswith(SIGNATURE):
        raise ValueError("not a PNG file")
    out, at = [], len(SIGNATURE)
    while at < len(png):
        length, kind = struct.unpack(">I4s", png[at:at + 8])
        out.append((kind, png[at + 8:at + 8 + length]))
        at += 12 + length
    return out


def _chunk(kind: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))


def _header(png: bytes) -> bytes:
    return next(data for kind, data in _chunks(png) if kind == b"IHDR")


def _image_data(png: bytes) -> list[bytes]:
    return [data for kind, data in _chunks(png) if kind == b"IDAT"]


def _frame_control(sequence: int, header: bytes, milliseconds: int) -> bytes:
    width, height = struct.unpack(">II", header[:8])
    # x/y offset 0, delay = milliseconds/1000 s, dispose: none, blend: source (every frame is a whole screenshot)
    return _chunk(b"fcTL", struct.pack(">IIIIIHHBB", sequence, width, height, 0, 0, milliseconds, 1000, 0, 0))


def build(frames: list[Frame]) -> bytes:
    """One looping APNG; its first frame is also what a viewer without APNG support shows."""
    if not frames:
        raise ValueError("no frames")
    header = _header(frames[0].png)
    if any(_header(f.png) != header for f in frames):
        raise ValueError("all frames must have the same size and colour format")
    out = [SIGNATURE, _chunk(b"IHDR", header), _chunk(b"acTL", struct.pack(">II", len(frames), 0))]
    sequence = 0
    for index, frame in enumerate(frames):
        out.append(_frame_control(sequence, header, frame.milliseconds))
        sequence += 1
        for data in _image_data(frame.png):
            if index == 0:
                out.append(_chunk(b"IDAT", data))
                continue
            out.append(_chunk(b"fdAT", struct.pack(">I", sequence) + data))
            sequence += 1
    out.append(_chunk(b"IEND", b""))
    return b"".join(out)


def save(frames: list[Frame], path: Path) -> None:
    path.write_bytes(build(frames))
