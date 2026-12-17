"""Render a 60fps side-by-side comparison video and contact sheet between live and NB3 staging character sets."""
from __future__ import annotations

import argparse
import json
import os
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont


def get_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        r"C:\Windows\Fonts\segoeuib.ttf" if bold else r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf",
    ]
    for p in candidates:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def load_set(char_dir: Path, char_id: str) -> tuple[dict, dict[str, Image.Image]]:
    meta = json.loads((char_dir / f"{char_id}_2d.json").read_text(encoding="utf-8"))
    atlases: dict[str, Image.Image] = {}
    for clip_name, anim in meta["anims"].items():
        fn = anim["file"]
        if fn not in atlases:
            atlases[fn] = Image.open(char_dir / fn).convert("RGBA")
    return meta, atlases


def unique_count(anim: dict) -> int:
    return len({tuple(fr["r"]) for fr in anim["frames"]})


def get_frame_crop(anim: dict, atlases: dict[str, Image.Image], tick: int) -> tuple[Image.Image, list[int], int, int]:
    step = int(anim.get("step", 1))
    frames = anim["frames"]
    idx = min(tick // step, len(frames) - 1)
    fr = frames[idx]
    x, y, w, h = fr["r"]
    crop = atlases[anim["file"]].crop((x, y, x + w, y + h))
    # 1-based unique pose index
    uniq_rects = []
    for item in frames:
        rk = tuple(item["r"])
        if rk not in uniq_rects:
            uniq_rects.append(rk)
    pose_idx = uniq_rects.index(tuple(fr["r"])) + 1
    return crop, fr["o"], pose_idx, len(uniq_rects)


def render_comparison_frame(
    char_id: str,
    clip_name: str,
    clip_idx: int,
    clip_total: int,
    old_anim: dict,
    old_atlases: dict[str, Image.Image],
    new_anim: dict,
    new_atlases: dict[str, Image.Image],
    tick: int,
    speed_label: str,
    title: str = "SPvsHK",
) -> Image.Image:
    W, H = 1280, 720
    canvas = Image.new("RGBA", (W, H), (22, 22, 26, 255))
    draw = ImageDraw.Draw(canvas)

    f_title = get_font(24, bold=True)
    f_sub = get_font(16, bold=False)
    f_card = get_font(20, bold=True)
    f_mono = get_font(17, bold=True)
    f_small = get_font(15, bold=False)

    total_ticks = int(new_anim["ticks"])

    # Header
    draw.rectangle([0, 0, W, 82], fill=(15, 15, 19, 255))
    draw.line([0, 82, W, 82], fill=(64, 59, 68, 255), width=2)
    draw.text((26, 12), f"{title} — {char_id.upper()}  |  Кліп {clip_idx}/{clip_total}: {clip_name}", font=f_title, fill=(238, 232, 222, 255))
    draw.text((26, 48), f"Порівняння: Поточний у грі (Chroma) vs Новий Nano Banana 3 (Native RGBA)  •  {total_ticks} тіків @ 60 FPS", font=f_sub, fill=(170, 165, 160, 255))

    badge_col = (156, 58, 48, 255) if "SLOW" in speed_label else (56, 108, 78, 255)
    draw.rounded_rectangle([W - 220, 20, W - 24, 58], radius=8, fill=badge_col)
    draw.text((W - 204, 29), speed_label, font=f_mono, fill=(250, 245, 240, 255))

    mid = W // 2
    draw.line([mid, 92, mid, 622], fill=(60, 56, 66, 255), width=2)

    new_crop, new_o, new_pose, new_uniq = get_frame_crop(new_anim, new_atlases, tick)
    if old_anim is not None:
        old_crop, old_o, old_pose, old_uniq = get_frame_crop(old_anim, old_atlases, tick)
        draw.text((30, 96), "ПОТОЧНИЙ У ГРІ (Chroma #00FF00)", font=f_card, fill=(228, 200, 158, 255))
        draw.text((30, 124), f"{old_uniq} унік. поз  •  {len(old_anim['frames'])} записів (step={old_anim['step']})", font=f_small, fill=(165, 160, 155, 255))
    else:
        old_crop = None
        old_o = [0, 0]
        old_pose = 0
        old_uniq = 0
        draw.text((30, 96), "ПОТОЧНИЙ У ГРІ (не було кліпу)", font=f_card, fill=(200, 155, 125, 255))
        draw.text((30, 124), "Різкий перехід без анімації приземлення", font=f_small, fill=(165, 160, 155, 255))

    draw.text((mid + 30, 96), "НОВИЙ — NANO BANANA 3 (Native RGBA)", font=f_card, fill=(145, 228, 178, 255))
    draw.text((mid + 30, 124), f"{new_uniq} унік. поз  •  {len(new_anim['frames'])} записів (step={new_anim['step']})", font=f_small, fill=(165, 160, 155, 255))

    ground_y = 552
    left_piv_x = 300
    right_piv_x = mid + 300

    for px_c in (left_piv_x, right_piv_x):
        x0 = 24 if px_c < mid else mid + 24
        x1 = mid - 24 if px_c < mid else W - 24
        draw.rounded_rectangle([x0, 156, x1, 610], radius=10, fill=(34, 33, 39, 255), outline=(56, 53, 62, 255), width=1)
        for y in range(170, ground_y, 10):
            draw.line([px_c, y, px_c, min(y + 5, ground_y)], fill=(68, 64, 76, 255), width=1)
        draw.line([x0 + 16, ground_y, x1 - 16, ground_y], fill=(118, 108, 96, 255), width=2)

    # Composite inside clipped stage layer so wide sprites never bleed across the center divider
    if old_crop is not None:
        left_layer = Image.new("RGBA", (mid - 48, 454), (0, 0, 0, 0))
        left_layer.alpha_composite(old_crop, (left_piv_x - 24 + int(round(old_o[0])), ground_y - 156 + int(round(old_o[1]))))
        canvas.alpha_composite(left_layer, (24, 156))
    else:
        draw.text((140, 360), "Новий кліп (у старій версії не існував)", font=f_sub, fill=(150, 145, 155, 255))

    right_layer = Image.new("RGBA", (mid - 48, 454), (0, 0, 0, 0))
    right_layer.alpha_composite(new_crop, (right_piv_x - (mid + 24) + int(round(new_o[0])), ground_y - 156 + int(round(new_o[1]))))
    canvas.alpha_composite(right_layer, (mid + 24, 156))

    draw.text((38, 570), f"Поза: {old_pose}/{old_uniq}", font=f_mono, fill=(235, 225, 210, 255))
    draw.text((mid + 38, 570), f"Поза: {new_pose}/{new_uniq}", font=f_mono, fill=(185, 240, 200, 255))

    # Bottom progress bar
    bx0, bx1, by0, by1 = 36, W - 36, 638, 668
    bw = bx1 - bx0
    draw.rectangle([bx0, by0, bx1, by1], fill=(45, 44, 52, 255), outline=(145, 140, 152, 255), width=2)
    phases = new_anim.get("phases")
    if phases and len(phases) == 3:
        ps, pa, _ = phases
        ws = int(bw * ps / total_ticks)
        wa = int(bw * pa / total_ticks)
        draw.rectangle([bx0 + 1, by0 + 1, bx0 + ws, by1 - 1], fill=(74, 88, 120, 255))
        draw.rectangle([bx0 + ws, by0 + 1, bx0 + ws + wa, by1 - 1], fill=(188, 56, 48, 255))
        draw.rectangle([bx0 + ws + wa, by0 + 1, bx1 - 1, by1 - 1], fill=(70, 108, 86, 255))
    else:
        fill_w = int(bw * (tick + 1) / max(1, total_ticks))
        draw.rectangle([bx0 + 1, by0 + 1, bx0 + fill_w, by1 - 1], fill=(78, 114, 102, 255))

    cx = bx0 + int(bw * (tick + 0.5) / max(1, total_ticks))
    draw.rectangle([cx - 3, by0 - 5, cx + 3, by1 + 5], fill=(255, 240, 140, 255))

    draw.text((36, 680), f"Тік: {tick + 1:02d}/{total_ticks}  •  loop={new_anim['loop']}", font=f_mono, fill=(225, 220, 215, 255))
    draw.text((W - 470, 680), "Staging-порівняння — живі асети у грі не перезаписано", font=f_small, fill=(145, 140, 145, 255))
    return canvas.convert("RGB")


def build_contact_sheet(
    char_id: str,
    clip_names: list[str],
    old_meta: dict,
    old_atlases: dict[str, Image.Image],
    new_meta: dict,
    new_atlases: dict[str, Image.Image],
    out_png: Path,
    title: str = "SPvsHK",
) -> None:
    cols = 3
    rows = (len(clip_names) + cols - 1) // cols
    cell_w, cell_h = 460, 220
    sheet = Image.new("RGBA", (cols * cell_w, rows * cell_h + 52), (22, 22, 26, 255))
    draw = ImageDraw.Draw(sheet)
    f_h = get_font(22, bold=True)
    f_l = get_font(15, bold=True)
    f_s = get_font(13, bold=False)

    draw.text((16, 12), f"{title} — {char_id.upper()}: Зведений контакт-лист усіх {len(clip_names)} кліпів (Ліворуч: Поточний | Праворуч: Nano Banana 3)", font=f_h, fill=(238, 232, 222, 255))

    for idx, cname in enumerate(clip_names):
        r, c = divmod(idx, cols)
        x0, y0 = c * cell_w, 52 + r * cell_h
        draw.rectangle([x0 + 4, y0 + 4, x0 + cell_w - 5, y0 + cell_h - 5], fill=(34, 33, 39, 255), outline=(66, 62, 74, 255), width=1)
        old_a = old_meta["anims"][cname]
        new_a = new_meta["anims"][cname]
        # Pick representative mid/apex tick
        sample_t = int(old_a["ticks"] * 0.48) if cname != "dead" and not cname.startswith("dead_") else int(old_a["ticks"] * 0.85)
        oc, _, _, ou = get_frame_crop(old_a, old_atlases, sample_t)
        nc, _, _, nu = get_frame_crop(new_a, new_atlases, sample_t)

        # Fit each half into 210x160
        for is_new, crop in ((False, oc), (True, nc)):
            fit = min(204 / max(1, crop.width), 156 / max(1, crop.height), 1.0)
            nw, nh = max(1, int(round(crop.width * fit))), max(1, int(round(crop.height * fit)))
            small = crop.resize((nw, nh), Image.Resampling.LANCZOS)
            bx = x0 + (236 if is_new else 12) + (204 - nw) // 2
            by = y0 + 34 + (164 - nh)
            sheet.alpha_composite(small, (bx, by))

        draw.line([x0 + cell_w // 2, y0 + 30, x0 + cell_w // 2, y0 + cell_h - 10], fill=(72, 68, 80, 255), width=1)
        draw.text((x0 + 12, y0 + 8), f"{cname}  (Old {ou}p vs NB3 {nu}p)", font=f_l, fill=(225, 220, 210, 255))
        draw.text((x0 + 12, y0 + cell_h - 22), "OLD", font=f_s, fill=(215, 190, 145, 255))
        draw.text((x0 + cell_w // 2 + 8, y0 + cell_h - 22), "NB3 RGBA", font=f_s, fill=(140, 225, 175, 255))

    sheet.convert("RGB").save(out_png)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--old-dir", required=True, type=Path)
    parser.add_argument("--new-dir", required=True, type=Path)
    parser.add_argument("--char", required=True, type=str)
    parser.add_argument("--title", default="SPvsHK", type=str)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()

    old_meta, old_atlases = load_set(args.old_dir, args.char)
    new_meta, new_atlases = load_set(args.new_dir, args.char)

    clip_names = list(new_meta["anims"].keys())
    args.out.parent.mkdir(parents=True, exist_ok=True)

    contact_clips = [k for k in clip_names if k in old_meta["anims"]]
    contact_path = args.out.with_name(args.out.stem + "_contact.png")
    build_contact_sheet(args.char, contact_clips, old_meta, old_atlases, new_meta, new_atlases, contact_path, title=args.title)
    print(f"Contact sheet saved: {contact_path}")

    cmd = [
        "ffmpeg", "-y",
        "-f", "rawvideo", "-vcodec", "rawvideo", "-pix_fmt", "rgb24",
        "-s", "1280x720", "-r", "60", "-i", "-",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "19", "-preset", "medium", "-movflags", "+faststart",
        str(args.out),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
    total_frames = 0
    saved_samples = 0

    def emit(img: Image.Image, rep: int = 1) -> None:
        nonlocal total_frames
        raw = img.tobytes()
        for _ in range(rep):
            proc.stdin.write(raw)
            total_frames += 1

    for idx, cname in enumerate(clip_names, 1):
        oa = old_meta["anims"].get(cname)
        na = new_meta["anims"][cname]
        ticks = int(na["ticks"])

        # Play loops twice for short cycles, once for long ones; add slow-mo pass for guard_thrust
        if cname in ("run", "block_run"):
            repeats = 3
        elif cname in ("hitstun", "guard_break", "posture_break", "dead", "dead_headless", "dead_armless", "land"):
            repeats = 2
        else:
            repeats = 1

        for _ in range(repeats):
            for t in range(ticks):
                frame = render_comparison_frame(args.char, cname, idx, len(clip_names), oa, old_atlases, na, new_atlases, t, "1.0x GAME SPEED", title=args.title)
                emit(frame, 1)
                if cname in ("idle", "run", "guard_thrust", "dead", "execution_victim_1") and t == ticks // 2 and saved_samples < 5:
                    frame.save(args.out.parent / f"sample_{cname}.png")
                    saved_samples += 1
        # Brief hold on last frame for non-looping clips
        if not na["loop"]:
            hold = render_comparison_frame(args.char, cname, idx, len(clip_names), oa, old_atlases, na, new_atlases, ticks - 1, "1.0x GAME SPEED", title=args.title)
            emit(hold, 18)

        # Extra 0.5x slow-mo pass on hero attack
        if cname == "guard_thrust":
            for t in range(ticks):
                frame = render_comparison_frame(args.char, cname, idx, len(clip_names), oa, old_atlases, na, new_atlases, t, "0.50x SLOW-MO", title=args.title)
                emit(frame, 2)
            emit(render_comparison_frame(args.char, cname, idx, len(clip_names), oa, old_atlases, na, new_atlases, ticks - 1, "0.50x SLOW-MO", title=args.title), 15)

    proc.stdin.close()
    stderr = proc.stderr.read().decode("utf-8", errors="replace")
    ret = proc.wait()
    if ret != 0:
        raise RuntimeError(f"ffmpeg failed ({ret}):\n{stderr}")
    print(f"Video rendered: {args.out} ({total_frames} frames = {total_frames / 60.0:.2f}s @ 60 FPS)")


if __name__ == "__main__":
    main()
