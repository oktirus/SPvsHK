"""Copy original PNG blocks from Hancock v1.0.0 (a11). No image conversion."""
import hashlib
import io
import json
from pathlib import Path
import struct
import zipfile

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / "Hancock_JavaGame/Hancock-The-Mobile-Game_J2ME_EN_v100.zip"
TARGET = ROOT / "public/sprites"
JAR = "Hancock (2008)(Gamelion)(v1.0.0)(a11).jar"


def unpack(data):
    n = int.from_bytes(data[1:3], "big")
    sizes = struct.unpack_from(f">{n}H", data, 3)
    offset = 7 + 3 * n
    if data[0] != 64 or offset + sum(sizes) != len(data):
        raise ValueError("Invalid RP header")
    blocks = []
    for length in sizes:
        blocks.append(data[offset:offset + length])
        offset += length
    return blocks


def extract(jar, pack, index):
    blocks = unpack(jar.read(pack))
    table = blocks[index]
    png = blocks[int.from_bytes(table[:2], "big")]
    if not png.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError("Expected a PNG")
    width, height = struct.unpack_from(">II", png, 16)
    n = table[8]
    offset = 9
    fields = []
    # Offsets, atlas coordinates, dimensions. Layout specific to these two tables.
    for code in {"RP10": "bbBHBB", "RP16": "hhBBBB"}[pack]:
        fields.append(struct.unpack_from(f">{n}{code}", table, offset))
        offset += n * struct.calcsize(code)
    rects = []
    for _, _, x, y, w, h in zip(*fields):
        if not (0 < w <= width - x and 0 < h <= height - y):
            raise ValueError("Region outside atlas")
        rects.append([x, y, w, h])
    return png, rects


if __name__ == "__main__":
    with zipfile.ZipFile(ARCHIVE) as archive:
        source = archive.read(JAR)
    if hashlib.sha256(source).hexdigest() != "1106ef927ca43369098d5632bb9e1247952bd30d8abef3296045147547a6f5cc":
        raise ValueError("Different build, check the RP layout")
    regions = {}
    with zipfile.ZipFile(io.BytesIO(source)) as jar:
        for pack, index in [("RP10", 9), ("RP16", 5)]:
            png, regions[pack] = extract(jar, pack, index)
            print(pack, len(regions[pack]), hashlib.sha256(png).hexdigest())
            (TARGET / f"hancock-java-{pack}.png").write_bytes(png)
    (TARGET / "hancock-java.json").write_text(json.dumps(regions) + "\n", encoding="utf-8")
