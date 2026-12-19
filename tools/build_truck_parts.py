"""Cut and pack the 8 modular semi-truck RGBA layers from raw/truck_parts_8.png
into public/sprites/mary-truck-parts.webp + .json, and render an assembly QA preview!
"""
from __future__ import annotations

import json
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw

REPO = Path(__file__).resolve().parent.parent
RAW = REPO / "docs" / "Mary2KV2Staging" / "raw" / "truck_parts_8.png"
OUT_DIR = REPO / "public" / "sprites"
PREV_DIR = REPO / "docs" / "Mary2KV2Staging" / "preview_hd"

PART_NAMES = [
    "trailer_box",
    "cab_body",
    "hood_grille",
    "bumper",
    "exhaust_stack",
    "fuel_tank",
    "wheel",
    "chassis_frame",
]


def decontaminate(crop: Image.Image, cutoff: int = 6) -> Image.Image:
    im = crop.convert("RGBA")
    px = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a <= cutoff:
                px[x, y] = (0, 0, 0, 0)
    bb = im.getchannel("A").getbbox()
    return im.crop(bb) if bb else im


def find_row_col_gutters(im: Image.Image) -> list[tuple[int, int, int, int]]:
    """Find the exact 8 non-empty cell bboxes split on fully transparent horizontal & vertical gutters."""
    alpha = im.getchannel("A")
    w, h = im.size
    px = alpha.load()

    # Horizontal split near middle (y in 40%..60%)
    mid_y = h // 2
    best_y = min(range(int(h * 0.42), int(h * 0.58)), key=lambda y: sum(1 for x in range(w) if px[x, y] > 10))
    rows = [(0, best_y), (best_y, h)]

    boxes = []
    for y0, y1 in rows:
        col_occ = [sum(1 for y in range(y0, y1) if px[x, y] > 10) for x in range(w)]
        # Segment contiguous occupied X spans (merging tiny <= 18px gaps within a single part)
        spans = []
        in_run = False
        sx = 0
        for x, c in enumerate(col_occ):
            if c > 0 and not in_run:
                in_run = True
                sx = x
            elif c == 0 and in_run:
                in_run = False
                spans.append([sx, x])
        if in_run:
            spans.append([sx, w])
        # Merge spans with gap <= 22 px (safety for tiny antennas/mirrors)
        merged = []
        for s in spans:
            if merged and s[0] - merged[-1][1] <= 22:
                merged[-1][1] = s[1]
            else:
                merged.append(s)
        # Filter noise
        merged = [s for s in merged if s[1] - s[0] > 40]
        assert len(merged) == 4, f"Row ({y0}..{y1}) expected 4 parts, got {len(merged)}: {merged}"
        for x0, x1 in merged:
            sub = im.crop((max(0, x0 - 4), y0, min(w, x1 + 4), y1))
            bb = sub.getchannel("A").getbbox()
            assert bb, f"Empty cell {(x0, y0, x1, y1)}"
            boxes.append((max(0, x0 - 4) + bb[0], y0 + bb[1], max(0, x0 - 4) + bb[2], y0 + bb[3]))
    return boxes


# Assembly layout (in logical truck coordinates relative to center [0, 0], total width ~560 px)
# [name, draw_x, draw_y, draw_w, draw_h, z_order]  -- drawn from back (z=0) to front (z=10)!
ASSEMBLY = [
    ("chassis_frame",  -76,   8, 174,  62, 1),  # сталева рама під п'ятим колесом (з'єднує причіп і тягач)
    ("trailer_box",   -278, -88, 304, 128, 3),  # білий причіп ззаду
    ("cab_body",        22,-112, 134, 162, 4),  # червона спальна кабіна
    ("hood_grille",    134, -36, 102, 102, 5),  # капот з аркою переднього колеса
    ("fuel_tank",       62,  24,  90,  46, 6),  # хромований паливний бак між осями
    ("exhaust_stack",  108, -94,  36, 122, 7),  # вертикальна вихлопна труба + фільтр
    ("bumper",         194,  28,  52,  36, 8),  # важкий хромований передній бампер
    ("wheel",         -244,  32,  58,  58, 9),  # заднє колесо причепа 1
    ("wheel",         -182,  32,  58,  58, 9),  # заднє колесо причепа 2
    ("wheel",          -58,  32,  58,  58, 9),  # середнє ведуче колесо 1
    ("wheel",            4,  32,  58,  58, 9),  # середнє ведуче колесо 2
    ("wheel",          154,  32,  58,  58, 9),  # переднє колесо прямо під аркою капота
]


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    PREV_DIR.mkdir(parents=True, exist_ok=True)

    im = Image.open(RAW).convert("RGBA")
    boxes = find_row_col_gutters(im)
    print("DETECTED_8_PARTS:")
    crops = {}
    for name, (x0, y0, x1, y1) in zip(PART_NAMES, boxes):
        cr = decontaminate(im.crop((x0, y0, x1, y1)), cutoff=6)
        # Mild downscale (max side <= 620px for crisp HD 1:1 on 1920x1080 with small WebP size!)
        sc = min(0.75, 620 / max(cr.width, cr.height))
        nw, nh = max(1, int(round(cr.width * sc))), max(1, int(round(cr.height * sc)))
        sm = cr.convert("RGBa").resize((nw, nh), Image.Resampling.LANCZOS).convert("RGBA")
        sm = decontaminate(sm, cutoff=4)
        crops[name] = sm
        print(f"  {name:14s} raw={x1-x0}x{y1-y0} -> packed={sm.width}x{sm.height}")

    # Simple 2-row shelf pack with 8px padding
    pad = 8
    r1 = PART_NAMES[:4]
    r2 = PART_NAMES[4:]
    w1 = sum(crops[n].width + pad for n in r1) + pad
    w2 = sum(crops[n].width + pad for n in r2) + pad
    h1 = max(crops[n].height for n in r1) + pad * 2
    h2 = max(crops[n].height for n in r2) + pad * 2
    atlas_w = max(w1, w2)
    atlas_h = h1 + h2 - pad

    sheet = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    parts_meta = {}
    for row_idx, row_names in enumerate((r1, r2)):
        x = pad
        y = pad if row_idx == 0 else h1
        for n in row_names:
            sp = crops[n]
            sheet.alpha_composite(sp, (x, y))
            parts_meta[n] = {"x": x, "y": y, "w": sp.width, "h": sp.height}
            x += sp.width + pad

    webp_path = OUT_DIR / "mary-truck-parts.webp"
    sheet.save(webp_path, "WEBP", quality=92, alpha_quality=100, method=6)
    json_path = OUT_DIR / "mary-truck-parts.json"
    json_path.write_text(json.dumps({
        "atlas": "mary-truck-parts.webp",
        "size": [atlas_w, atlas_h],
        "parts": parts_meta,
        "assembly": [
            {"name": n, "x": dx, "y": dy, "w": dw, "h": dh, "z": z}
            for n, dx, dy, dw, dh, z in sorted(ASSEMBLY, key=lambda t: t[5])
        ],
    }, indent=2) + "\n", encoding="utf-8")
    print(f"SAVED {webp_path.name} ({atlas_w}x{atlas_h}, {webp_path.stat().st_size} bytes)")

    # Build assembly QA preview (Intact vs Exploded side-by-side)
    qa = Image.new("RGBA", (1280, 560), (26, 22, 43, 255))
    dr = ImageDraw.Draw(qa)
    # Left: assembled intact semi-truck
    ox, oy = 330, 290
    dr.line([40, oy + 90, 620, oy + 90], fill=(215, 118, 86, 255), width=2)
    for n, dx, dy, dw, dh, z in sorted(ASSEMBLY, key=lambda t: t[5]):
        sp = crops[n].convert("RGBa").resize((dw, dh), Image.Resampling.LANCZOS).convert("RGBA")
        qa.alpha_composite(sp, (ox + dx, oy + dy))
    # Right: exploded view showing all separated parts cleanly
    ox2, oy2 = 960, 290
    dr.line([660, oy2 + 90, 1240, oy2 + 90], fill=(215, 118, 86, 255), width=2)
    exp_off = [
        ("chassis_frame", -10,  46, 200,  76, 1),
        ("trailer_box",  -310, -135, 304, 128, 3),
        ("cab_body",       30, -170, 132, 162, 4),
        ("hood_grille",   165,  -80, 102, 102, 5),
        ("fuel_tank",      55,   68,  94,  54, 6),
        ("exhaust_stack", 142, -162,  38, 126, 7),
        ("bumper",        250,   32,  52,  36, 8),
        ("wheel",        -255,   96,  56,  56, 9),
        ("wheel",        -180,   64,  56,  56, 9),
        ("wheel",         -40,   98,  56,  56, 9),
        ("wheel",          18,   80,  56,  56, 9),
        ("wheel",         184,   94,  56,  56, 9),
    ]
    for n, dx, dy, dw, dh, z in exp_off:
        sp = crops[n].convert("RGBa").resize((dw, dh), Image.Resampling.LANCZOS).convert("RGBA")
        qa.alpha_composite(sp, (max(650, min(1270 - dw, ox2 + dx)), max(30, min(550 - dh, oy2 + dy))))
    qa.convert("RGB").save(PREV_DIR / "truck_assembled_qa.png")
    print(f"SAVED QA preview: {PREV_DIR / 'truck_assembled_qa.png'}")


if __name__ == "__main__":
    main()
