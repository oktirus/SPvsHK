"""Canonical 12-phase Richard Williams Split-Row NEAR/FAR biomechanical pose guide generator
for bipedal 2D character run cycles (imported from GREY ASH into SPvsHK).

Usage:
  python .agents/skills/run-biomechanics/scripts/build_run_biomechanics_guides.py \
    --out-dir "docs/fighter-run-staging" \
    --prefix "fighter" \
    --weapon "unarmed" \
    --bulk 1.0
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
COL_WEAPON = (158, 62, 38)
COL_BLADE = (196, 128, 38)
COL_SHIELD = (146, 134, 120)

# Canonical 12-phase running kinematics (angle convention: 0° = right, 90° = straight down, >90° = back)
PHASES_A = [
    # (label, hip_dy, near_leg(thigh,shin,foot), far_leg(thigh,shin,foot), far_arm(u,f), near_arm(u,f))
    ("01 NEAR Contact",    +2, (52, 74, -10),  (124, 168, 130), (60, 16),  (114, 92)),
    ("02 NEAR Down",      +14, (64, 96,   0),  (118, 178, 145), (54, 10),  (116, 96)),
    ("03 NEAR Passing",    -4, (90, 94,   0),  (64,  156, 138), (70, 24),  (110, 90)),
    ("04 NEAR Push-Off",   -8, (120, 134, 60), (42,  102,  82), (86, 36),  (104, 86)),
    ("05 Flight A (air)", -18, (132, 174, 142),(38,   78,  15), (94, 48),  (106, 88)),
    ("06 Pre-Contact B",   -9, (128, 172, 136),(46,   72, -12), (80, 32),  (110, 90)),
]

PHASES_B = [
    ("07 FAR Contact",     +2, (124, 168, 130),(52,  74, -10),  (114, 60), (112, 90)),
    ("08 FAR Down",       +14, (118, 178, 145),(64,  96,   0),  (120, 68), (114, 94)),
    ("09 FAR Passing",     -4, (64,  156, 138),(90,  94,   0),  (100, 44), (110, 90)),
    ("10 FAR Push-Off",    -8, (42,  102,  82),(120, 134, 60),  (72,  24), (106, 88)),
    ("11 Flight B (air)", -18, (38,   78,  15),(132, 174, 142), (58,  14), (108, 90)),
    ("12 Pre-Contact A",   -9, (46,   72, -12),(128, 172, 136), (64,  18), (112, 92)),
]


# Unarmed symmetric anti-phase arm swing (NEAR arm forward when FAR leg leads, keeping chest emblem & rear fist clear)
UNARMED_ARMS_A = [
    # (far_arm(u,f), near_arm(u,f))
    ((62,   4), (142, 92)),  # 01 NEAR Contact:   FAR arm fwd, NEAR arm clearly back behind hip
    ((54,  -6), (148, 98)),  # 02 NEAR Down:      FAR arm peak fwd, NEAR arm peak back
    ((80,  26), (112, 62)),  # 03 NEAR Passing:   arms crossing mid-torso
    ((116, 68), (74,  18)),  # 04 NEAR Push-Off:  NEAR arm driving fwd, FAR arm back
    ((144, 94), (56,  -4)),  # 05 Flight A (air): NEAR arm peak fwd, FAR arm clearly back
    ((146, 96), (60,   2)),  # 06 Pre-Contact B:  NEAR arm fwd, FAR arm back
]
UNARMED_ARMS_B = [(na, fa) for (fa, na) in UNARMED_ARMS_A]


def pt(origin: tuple[float, float], deg: float, length: float) -> tuple[float, float]:
    rad = math.radians(deg)
    return (origin[0] + math.cos(rad) * length, origin[1] + math.sin(rad) * length)


def limb(draw: ImageDraw.ImageDraw, p0: tuple[float, float], p1: tuple[float, float], w: int, color: tuple[int, int, int]) -> None:
    draw.line([p0, p1], fill=color, width=w)
    r = w // 2
    for x, y in (p0, p1):
        draw.ellipse([x - r, y - r, x + r, y + r], fill=color)


def foot_poly(draw: ImageDraw.ImageDraw, ankle: tuple[float, float], deg: float, length: float, color: tuple[int, int, int], w: int) -> None:
    limb(draw, ankle, pt(ankle, deg, length), w, color)


def solve_chain(origin: tuple[float, float], deg1: float, deg2: float, l1: float, l2: float):
    mid = pt(origin, deg1, l1)
    end = pt(mid, deg2, l2)
    return mid, end


def render_guide(phases: list, weapon: str, bulk: float, out_path: Path) -> None:
    W, H = 1920, 1080
    cw, ch = W // 3, H // 2
    img = Image.new("RGB", (W, H), COL_BG)
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype(r"C:\Windows\Fonts\segoeui.ttf", 18)
    except Exception:
        font = ImageFont.load_default()

    for idx, (label, hip_dy, nleg, fleg, farm, narm) in enumerate(phases):
        col, row = idx % 3, idx // 3
        x0, y0 = col * cw, row * ch
        draw.rectangle([x0, y0, x0 + cw - 1, y0 + ch - 1], outline=(205, 210, 218), width=2)
        cx = x0 + cw * 0.46
        ground_y = y0 + ch - 52
        draw.line([(x0 + 24, ground_y), (x0 + cw - 24, ground_y)], fill=(220, 62, 62), width=3)
        draw.line([(cx, y0 + 28), (cx, ground_y + 10)], fill=(215, 220, 226), width=1)
        draw.text((x0 + 14, y0 + 10), f"{label} [{weapon}]", fill=(40, 44, 52), font=font)

        # Canonical ~26 deg forward lean runner torso
        hip = (cx - 10, ground_y - 166 + hip_dy)
        sh = (hip[0] + 46, hip[1] - 96)
        head = (sh[0] + 24, sh[1] - 26)

        nk, na = solve_chain(hip, nleg[0], nleg[1], 82.0, 78.0)
        fk, fa = solve_chain(hip, fleg[0], fleg[1], 82.0, 78.0)

        if weapon == "crossbow":
            fe, fw = solve_chain(sh, 70, 12, 54.0, 56.0)
            ne, nw = solve_chain(sh, 104, 20, 56.0, 48.0)
        elif weapon == "greatblade":
            # Heavy low-ready cleaver at right hip (forward-down ~26 deg) + left-arm counterbalance
            fe, fw = solve_chain(sh, farm[0], farm[1], 66.0, 58.0)
            ne, nw = solve_chain(sh, 112, 86, 66.0, 56.0)
        elif weapon == "spear_shield":
            fe, fw = solve_chain(sh, 54, -10, 52.0, 48.0)
            ne, nw = solve_chain(sh, 114, 56, 60.0, 54.0)
        elif weapon == "unarmed":
            u_arms = UNARMED_ARMS_A if phases is PHASES_A else UNARMED_ARMS_B
            uf, un = u_arms[idx]
            fe, fw = solve_chain(sh, uf[0], uf[1], 64.0, 58.0)
            ne, nw = solve_chain(sh, un[0], un[1], 64.0, 58.0)
        else:
            fe, fw = solve_chain(sh, farm[0], farm[1], 64.0, 58.0)
            ne, nw = solve_chain(sh, narm[0], narm[1], 64.0, 58.0)

        tw = int(round(46 * bulk))
        lw = int(round(24 * bulk))
        sw = int(round(20 * bulk))
        aw = int(round(18 * bulk))

        # 1. FAR leg & FAR arm (behind torso)
        limb(draw, hip, fk, lw, COL_FAR)
        limb(draw, fk, fa, sw, COL_FAR)
        foot_poly(draw, fa, fleg[2], 32, COL_FAR, int(round(16 * bulk)))
        limb(draw, sh, fe, aw, COL_FAR)
        limb(draw, fe, fw, max(12, aw - 3), COL_FAR)
        draw.ellipse([fw[0] - 11, fw[1] - 11, fw[0] + 11, fw[1] + 11], fill=COL_FAR)

        # 2. Torso + Head
        limb(draw, hip, sh, tw, COL_TORSO)
        hr = int(round(32 * (0.94 + 0.06 * bulk)))
        draw.ellipse([head[0] - hr, head[1] - hr, head[0] + hr, head[1] + hr], fill=COL_HEAD, outline=(36, 40, 48), width=3)
        draw.polygon([(head[0] + hr - 2, head[1] - 8), (head[0] + hr + 14, head[1] + 2), (head[0] + hr - 2, head[1] + 10)], fill=(36, 40, 48))

        if weapon == "spear_shield":
            sc = (sh[0] + 44, sh[1] + 34)
            draw.ellipse([sc[0] - 28, sc[1] - 72, sc[0] + 28, sc[1] + 72], fill=COL_SHIELD, outline=(62, 68, 76), width=4)

        # 3. NEAR leg (foreground green)
        limb(draw, hip, nk, lw + 1, COL_NEAR)
        limb(draw, nk, na, sw + 1, COL_NEAR)
        foot_poly(draw, na, nleg[2], 32, COL_NEAR, int(round(16 * bulk)))

        # 4. Weapon carry + NEAR arm
        if weapon == "crossbow":
            xb = 6
            butt, nose = pt(nw, xb + 180, 14), pt(nw, xb, 114)
            ptop, pbot = pt(nose, xb - 122, 46), pt(nose, xb + 122, 44)
            smid, btip = pt(nw, xb, 38), pt(nose, xb, 18)
            draw.line([ptop, nose, pbot], fill=(104, 62, 42), width=9)
            draw.line([ptop, smid, pbot], fill=(60, 64, 72), width=3)
            limb(draw, butt, nose, 11, COL_WEAPON)
            draw.line([smid, btip], fill=COL_BLADE, width=5)
        elif weapon == "greatblade":
            gb_ang = 26 + (idx % 3 - 1) * 2
            pommel = pt(nw, gb_ang + 180, 42)
            guard = pt(nw, gb_ang, 18)
            tip = pt(guard, gb_ang, 152)
            limb(draw, pommel, guard, 12, COL_WEAPON)
            limb(draw, guard, tip, 24, COL_BLADE)
        elif weapon == "sabre":
            sa = 25
            limb(draw, pt(nw, sa + 180, 20), pt(nw, sa, 112), 9, COL_BLADE)
        elif weapon == "flail":
            tip = pt(nw, 28, 74)
            limb(draw, pt(nw, 208, 28), tip, 10, COL_WEAPON)
            limb(draw, tip, pt(tip, 108, 62), 14, COL_BLADE)
        elif weapon == "spear_shield":
            limb(draw, pt(nw, 165, 130), pt(nw, -15, 195), 9, COL_WEAPON)

        limb(draw, sh, ne, aw + 1, COL_NEAR)
        limb(draw, ne, nw, max(13, aw - 2), COL_NEAR)
        draw.ellipse([nw[0] - 11, nw[1] - 11, nw[0] + 11, nw[1] + 11], fill=COL_NEAR)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    print(f"Saved biomechanical 3x2 guide: {out_path}")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--out-dir", type=Path, required=True)
    p.add_argument("--prefix", type=str, required=True)
    p.add_argument("--weapon", choices=["sabre", "flail", "spear_shield", "crossbow", "greatblade", "unarmed"], default="unarmed")
    p.add_argument("--bulk", type=float, default=1.0, help="Body/limb thickness multiplier (e.g. 1.25 for heavy fighter)")
    p.add_argument("--gdignore", action="store_true", help="Also create an empty .gdignore file in out-dir")
    args = p.parse_args()
    args.out_dir.mkdir(parents=True, exist_ok=True)
    if args.gdignore:
        (args.out_dir / ".gdignore").write_text("", encoding="utf-8")
    render_guide(PHASES_A, args.weapon, args.bulk, args.out_dir / f"guide_{args.prefix}_stride_a_3x2.png")
    render_guide(PHASES_B, args.weapon, args.bulk, args.out_dir / f"guide_{args.prefix}_stride_b_3x2.png")


if __name__ == "__main__":
    main()
