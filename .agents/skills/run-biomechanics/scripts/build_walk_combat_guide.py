"""Biomechanical 8-frame (4x2) upright fighting-game Combat Walk Forward & Combat Retreat Backward
pose guide generator (GREEN = NEAR foreground right leg/arm, BLUE = FAR background left leg/arm).

Row 1 (01..04): Upright Combat Walk Forward (wide -> narrow passing -> opposite wide -> opposite narrow passing).
Row 2 (05..08): Upright Combat Retreat Backward, STILL FACING RIGHT (reach back -> pull front foot back passing ->
                opposite reach back -> opposite pull-back passing, with slight defensive lean back).
"""
from __future__ import annotations

import argparse
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

COL_BG = (247, 248, 250)
COL_TORSO = (78, 82, 92)
COL_HEAD = (106, 112, 124)
COL_NEAR = (44, 160, 74)    # GREEN = NEAR foreground right leg & near arm
COL_FAR = (56, 118, 214)    # BLUE  = FAR background left leg & far arm

# Angle convention: 0° = right, 90° = straight down, >90° = left/back
# (label, torso_dx, hip_dy, near_leg(thigh,shin,foot), far_leg(thigh,shin,foot), far_arm(u,f), near_arm(u,f))
WALK_PHASES = [
    # --- Row 1: Combat Walk Forward (upright +8px forward lean, clear wide/narrow alternation) ---
    ("01 FWD Step A (wide)",       +10,  +4, (64,  86,   0), (118, 126,  30), (54, -22), (102,  14)),
    ("02 FWD Passing A (narrow)",  +10,  -4, (88,  92,   0), (62,  132,  55), (50, -26), (98,   10)),
    ("03 FWD Step B (wide)",       +10,  +4, (118, 126,  30), (64,  86,   0), (56, -20), (104,  18)),
    ("04 FWD Passing B (narrow)",  +10,  -4, (62,  132,  55), (88,  92,   0), (52, -24), (100,  12)),
    # --- Row 2: Combat Retreat Backward (facing RIGHT, slight -8px defensive lean back, true stepping back!) ---
    ("05 BACK Reach A (wide)",      -8,  +4, (124, 112,  10), (66,  84,  -12), (48, -32), (96,    4)),
    ("06 BACK Passing A (narrow)",  -8,  -3, (92,  90,   0), (74,  134,  40), (46, -34), (94,    0)),
    ("07 BACK Reach B (wide)",      -8,  +4, (66,  84,  -12), (124, 112,  10), (50, -30), (98,    6)),
    ("08 BACK Passing B (narrow)",  -8,  -3, (74,  134,  40), (92,  90,   0), (46, -34), (94,    2)),
]


def pt(origin: tuple[float, float], deg: float, length: float) -> tuple[float, float]:
    rad = math.radians(deg)
    return (origin[0] + math.cos(rad) * length, origin[1] + math.sin(rad) * length)


def limb(draw: ImageDraw.ImageDraw, p0: tuple[float, float], p1: tuple[float, float], w: int, color: tuple[int, int, int]) -> None:
    draw.line([p0, p1], fill=color, width=w)
    r = w // 2
    for x, y in (p0, p1):
        draw.ellipse([x - r, y - r, x + r, y + r], fill=color)


def solve_chain(origin: tuple[float, float], deg1: float, deg2: float, l1: float, l2: float):
    mid = pt(origin, deg1, l1)
    end = pt(mid, deg2, l2)
    return mid, end


def render_walk_guide(bulk: float, out_path: Path) -> None:
    W, H = 1920, 1080
    cw, ch = W // 4, H // 2
    img = Image.new("RGB", (W, H), COL_BG)
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype(r"C:\Windows\Fonts\segoeuib.ttf", 17)
    except Exception:
        font = ImageFont.load_default()

    for idx, (label, torso_dx, hip_dy, nleg, fleg, farm, narm) in enumerate(WALK_PHASES):
        col, row = idx % 4, idx // 4
        x0, y0 = col * cw, row * ch
        draw.rectangle([x0, y0, x0 + cw - 1, y0 + ch - 1], outline=(205, 210, 218), width=2)
        cx = x0 + cw * 0.48
        ground_y = y0 + ch - 52
        draw.line([(x0 + 20, ground_y), (x0 + cw - 20, ground_y)], fill=(220, 62, 62), width=3)
        draw.line([(cx, y0 + 30), (cx, ground_y + 10)], fill=(215, 220, 226), width=1)
        draw.text((x0 + 14, y0 + 10), label, fill=(40, 44, 52), font=font)

        # Direction arrow badge in top-right of cell (green right = walk fwd, blue left = retreat back while facing right)
        ay = y0 + 46
        if row == 0:
            draw.line([(x0 + cw - 78, ay), (x0 + cw - 30, ay)], fill=COL_NEAR, width=4)
            draw.polygon([(x0 + cw - 30, ay - 7), (x0 + cw - 18, ay), (x0 + cw - 30, ay + 7)], fill=COL_NEAR)
        else:
            draw.line([(x0 + cw - 66, ay), (x0 + cw - 18, ay)], fill=COL_FAR, width=4)
            draw.polygon([(x0 + cw - 66, ay - 7), (x0 + cw - 78, ay), (x0 + cw - 66, ay + 7)], fill=COL_FAR)

        # Upright boxing/fighting stance torso
        hip = (cx, ground_y - 166 + hip_dy)
        sh = (hip[0] + torso_dx, hip[1] - 102)
        head = (sh[0] + 6, sh[1] - 34)

        nk, na = solve_chain(hip, nleg[0], nleg[1], 84.0, 80.0)
        fk, fa = solve_chain(hip, fleg[0], fleg[1], 84.0, 80.0)
        fe, fw = solve_chain(sh, farm[0], farm[1], 56.0, 52.0)
        ne, nw = solve_chain(sh, narm[0], narm[1], 56.0, 50.0)

        tw = int(round(46 * bulk))
        lw = int(round(24 * bulk))
        sw = int(round(20 * bulk))
        aw = int(round(18 * bulk))

        # 1. FAR leg & FAR arm (behind torso)
        limb(draw, hip, fk, lw, COL_FAR)
        limb(draw, fk, fa, sw, COL_FAR)
        limb(draw, fa, pt(fa, fleg[2], 32), int(round(16 * bulk)), COL_FAR)
        limb(draw, sh, fe, aw, COL_FAR)
        limb(draw, fe, fw, max(12, aw - 3), COL_FAR)
        draw.ellipse([fw[0] - 12, fw[1] - 12, fw[0] + 12, fw[1] + 12], fill=COL_FAR)

        # 2. Torso + Head (always facing RIGHT!)
        limb(draw, hip, sh, tw, COL_TORSO)
        hr = int(round(30 * (0.94 + 0.06 * bulk)))
        draw.ellipse([head[0] - hr, head[1] - hr, head[0] + hr, head[1] + hr], fill=COL_HEAD, outline=(36, 40, 48), width=3)
        draw.polygon([(head[0] + hr - 2, head[1] - 8), (head[0] + hr + 14, head[1] + 2), (head[0] + hr - 2, head[1] + 10)], fill=(36, 40, 48))

        # 3. NEAR leg (foreground green)
        limb(draw, hip, nk, lw + 1, COL_NEAR)
        limb(draw, nk, na, sw + 1, COL_NEAR)
        limb(draw, na, pt(na, nleg[2], 32), int(round(16 * bulk)), COL_NEAR)

        # 4. NEAR arm (foreground green boxing guard)
        limb(draw, sh, ne, aw + 1, COL_NEAR)
        limb(draw, ne, nw, max(13, aw - 2), COL_NEAR)
        draw.ellipse([nw[0] - 12, nw[1] - 12, nw[0] + 12, nw[1] + 12], fill=COL_NEAR)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    print(f"Saved combat walk 4x2 guide: {out_path}")


def main() -> None:
    ap = argparse.ArgumentParser(description="Generate biomechanical 4x2 Combat Walk Forward/Backward pose guide.")
    ap.add_argument("--out", required=True, help="Output PNG path")
    ap.add_argument("--bulk", type=float, default=1.03, help="Limb/torso thickness scale")
    args = ap.parse_args()
    render_walk_guide(args.bulk, Path(args.out))


if __name__ == "__main__":
    main()
