#!/usr/bin/env python3
"""Reusable chroma-green (#00FF00) 4x2 sprite-sheet probe, cutout, and QA pipeline.

Implements the chroma-sprite-cutout workflow (imported from GREY ASH into SPvsHK):
  - Color-difference green chroma keying with 4-corner RGB sampling, analytical
    un-premultiplication, and zero-green + zero-magenta outline despill.
  - Full-sheet 2D BFS connected-component segmentation (auto-excludes detached
    text labels and stray ground dots; supports optional seam_cut).
  - Per-sheet neutral standing-height calibration to a single target_standing_px
    and pivot-centered horizontal alignment with godot_extra_ox preservation.
  - Dual-backdrop QA sheets (16px checkerboard + #14161A with baseline & pivot)
    plus 80px game-scale sheets and JSON manifest with automated halo/clip metrics.

Usage:
  python chroma_sheet_cutout.py --probe path/to/raw/*.jpg
  python chroma_sheet_cutout.py --config path/to/cutout_config.json
"""

from __future__ import annotations

import argparse
from collections import deque
import glob
import json
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter

DARK_BG = "#14161A"


def chroma_key_green_with_despill(
    img: Image.Image, low_g: float = 16.0, high_g: float = 86.0
) -> tuple[Image.Image, tuple[int, int, int]]:
    """Color-difference chroma keying with analytical un-premultiply and zero-green/magenta despill."""
    rgb = img.convert("RGB")
    w, h = rgb.size
    src = list(rgb.getdata())

    corners = (src[0], src[w - 1], src[(h - 1) * w], src[h * w - 1])
    bg_r = sum(c[0] for c in corners) / 4.0
    bg_g = sum(c[1] for c in corners) / 4.0
    bg_b = sum(c[2] for c in corners) / 4.0
    bg_int = (round(bg_r), round(bg_g), round(bg_b))

    out: list[tuple[int, int, int, int]] = [(0, 0, 0, 0)] * (w * h)
    for idx, (r, g, b) in enumerate(src):
        rb_max = r if r > b else b
        greenness = g - rb_max

        if greenness >= high_g:
            out[idx] = (0, 0, 0, 0)
            continue

        if greenness <= low_g:
            if greenness > 4 and g > rb_max:
                ng = int(round(rb_max + (greenness - 4) * 0.25))
                out[idx] = (r, ng, b, 255)
            else:
                out[idx] = (r, g, b, 255)
            continue

        t = (high_g - greenness) / (high_g - low_g)
        alpha_f = max(0.0, min(1.0, t ** 1.15))
        a = int(round(alpha_f * 255))
        if a <= 6:
            out[idx] = (0, 0, 0, 0)
            continue

        inv = 1.0 - alpha_f
        ur = max(0.0, min(255.0, (r - bg_r * inv) / alpha_f))
        ub = max(0.0, min(255.0, (b - bg_b * inv) / alpha_f))
        raw_ug = (g - bg_g * inv) / alpha_f
        rb_min = ur if ur < ub else ub
        rb_max = ur if ur > ub else ub
        if raw_ug < rb_min:
            if raw_ug < 0.0:
                damp = max(0.25, 1.0 + raw_ug / 120.0)
                ur *= damp
                ub *= damp
                ug = (ur + ub) * 0.5
            else:
                ug = rb_min
        else:
            ug = min(rb_max, raw_ug)
        out[idx] = (int(round(ur)), int(round(ug)), int(round(ub)), a)

    rgba = Image.new("RGBA", (w, h))
    rgba.putdata(out)
    return rgba, bg_int


def _measure_crop_metrics(crop: Image.Image) -> tuple[tuple[int, int, int, int], float]:
    solid_box = crop.getchannel("A").point(lambda v: 255 if v >= 48 else 0).getbbox()
    if solid_box is None:
        raise ValueError("Empty solid bounding box in crop")
    body_band = crop.getchannel("A").crop(
        (0, int(solid_box[1] + 0.45 * (solid_box[3] - solid_box[1])), crop.width, solid_box[3])
    )
    bw, bh = body_band.size
    bdata = body_band.tobytes()
    xs = [x for y in range(bh) for x in range(bw) if bdata[y * bw + x] >= 48]
    xs.sort()
    body_median_x = xs[len(xs) // 2] if xs else crop.width / 2.0
    return solid_box, body_median_x


def segment_grid_figures_bfs(
    rgba: Image.Image,
    cols: int = 4,
    rows: int = 2,
    seam_cut: tuple[int, int, int, int] | None = None,
    seam_pair: tuple[int, int] = (2, 3),
    min_comp_px_ds: int = 400,
) -> list[dict]:
    """Segment (cols * rows) full-body figures via 2D BFS on 2x downscaled alpha."""
    expected = cols * rows
    full_w, full_h = rgba.size
    alpha = rgba.getchannel("A")

    ds = 2
    sw, sh = max(1, full_w // ds), max(1, full_h // ds)
    small_a = alpha.resize((sw, sh), Image.Resampling.BILINEAR)
    if seam_cut is not None:
        draw = ImageDraw.Draw(small_a)
        cx0, cy0, cx1, cy1 = seam_cut
        draw.rectangle((cx0 // ds, cy0 // ds, cx1 // ds, cy1 // ds), fill=0)

    mask = small_a.point(lambda v: 255 if v >= 36 else 0).tobytes()
    seen = bytearray(sw * sh)
    comps: list[dict] = []

    for start, val in enumerate(mask):
        if not val or seen[start]:
            continue
        seen[start] = 1
        q = deque([start])
        pts: list[int] = []
        x0 = x1 = start % sw
        y0 = y1 = start // sw
        sum_x = 0
        sum_y = 0
        while q:
            pos = q.popleft()
            pts.append(pos)
            x, y = pos % sw, pos // sw
            sum_x += x
            sum_y += y
            if x < x0:
                x0 = x
            if x > x1:
                x1 = x
            if y < y0:
                y0 = y
            if y > y1:
                y1 = y
            for ny in (y - 1, y, y + 1):
                if ny < 0 or ny >= sh:
                    continue
                row_off = ny * sw
                for nx in (x - 1, x, x + 1):
                    if nx < 0 or nx >= sw:
                        continue
                    nidx = row_off + nx
                    if mask[nidx] and not seen[nidx]:
                        seen[nidx] = 1
                        q.append(nidx)
        if len(pts) >= min_comp_px_ds:
            comps.append(
                {
                    "points": pts,
                    "bbox_s": (x0, y0, x1 + 1, y1 + 1),
                    "size": len(pts),
                    "cx": (sum_x / len(pts)) * ds,
                    "cy": (sum_y / len(pts)) * ds,
                }
            )

    comps.sort(key=lambda c: c["size"], reverse=True)
    if len(comps) < expected:
        raise ValueError(f"Expected at least {expected} figure components, found {len(comps)}")
    top = comps[:expected]

    by_y = sorted(top, key=lambda c: c["cy"])
    ordered: list[dict] = []
    for r in range(rows):
        row_slice = by_y[r * cols : (r + 1) * cols]
        ordered.extend(sorted(row_slice, key=lambda c: c["cx"]))

    results: list[dict] = []
    for idx, comp in enumerate(ordered):
        sx0, sy0, sx1, sy1 = comp["bbox_s"]
        pad_s = 3
        sx0p, sy0p = max(0, sx0 - pad_s), max(0, sy0 - pad_s)
        sx1p, sy1p = min(sw, sx1 + pad_s), min(sh, sy1 + pad_s)
        mw, mh = sx1p - sx0p, sy1p - sy0p

        mbytes = bytearray(mw * mh)
        for pos in comp["points"]:
            px, py = pos % sw, pos // sw
            mbytes[(py - sy0p) * mw + (px - sx0p)] = 255
        small_mask = Image.frombytes("L", (mw, mh), bytes(mbytes)).filter(ImageFilter.MaxFilter(3))

        fx0, fy0 = max(0, sx0p * ds), max(0, sy0p * ds)
        fx1, fy1 = min(full_w, sx1p * ds), min(full_h, sy1p * ds)
        fw, fh = fx1 - fx0, fy1 - fy0

        full_mask = small_mask.resize((fw, fh), Image.Resampling.BILINEAR).point(
            lambda v: 255 if v >= 32 else 0
        )
        if seam_cut is not None and idx in seam_pair:
            cx0, cy0, cx1, cy1 = seam_cut
            seam_x = (cx0 + cx1) // 2
            ly0, ly1 = max(0, cy0 - fy0), min(fh, cy1 - fy0)
            mdraw = ImageDraw.Draw(full_mask)
            if idx == seam_pair[0] and seam_x < fx1 and ly0 < ly1:
                mdraw.rectangle((max(0, seam_x - fx0), ly0, fw, ly1), fill=0)
            elif idx == seam_pair[1] and seam_x > fx0 and ly0 < ly1:
                mdraw.rectangle((0, ly0, min(fw, seam_x - fx0), ly1), fill=0)

        crop = rgba.crop((fx0, fy0, fx1, fy1)).copy()
        crop.putalpha(ImageChops.multiply(crop.getchannel("A"), full_mask))

        tight = crop.getchannel("A").point(lambda v: 255 if v >= 24 else 0).getbbox()
        if tight is None:
            raise ValueError(f"Empty component after masking at index {idx}")
        pad = 2
        tx0, ty0 = max(0, tight[0] - pad), max(0, tight[1] - pad)
        tx1, ty1 = min(crop.width, tight[2] + pad), min(crop.height, tight[3] + pad)
        final_crop = crop.crop((tx0, ty0, tx1, ty1))

        solid_box, body_median_x = _measure_crop_metrics(final_crop)
        results.append(
            {
                "index": idx,
                "crop": final_crop,
                "sheet_left": fx0 + tx0,
                "sheet_top": fy0 + ty0,
                "solid_box": solid_box,
                "solid_h": solid_box[3] - solid_box[1],
                "solid_w": solid_box[2] - solid_box[0],
                "body_median_x": body_median_x,
                "component_pixels": comp["size"] * ds * ds,
            }
        )
    return results


def clean_resized_edges(frame: Image.Image) -> Image.Image:
    w, h = frame.size
    data = list(frame.getdata())
    cleaned = []
    for r, g, b, a in data:
        if a < 18:
            cleaned.append((0, 0, 0, 0))
            continue
        if a >= 205:
            a = 255
        if a < 252:
            rb_max = r if r > b else b
            if g > rb_max + 2:
                g = rb_max
            rb_min = r if r < b else b
            if rb_min > g + 10:
                cap = g + 10
                r = r if r < cap else cap
                b = b if b < cap else cap
        cleaned.append((r, g, b, a))
    out = Image.new("RGBA", (w, h))
    out.putdata(cleaned)
    return out


def measure_green_halo(frame: Image.Image) -> dict:
    data = list(frame.getdata())
    strong_green = mild_green = magenta_fringe = 0
    for r, g, b, a in data:
        if a < 20:
            continue
        greenness = g - max(r, b)
        if greenness > 24:
            strong_green += 1
        elif greenness > 14:
            mild_green += 1
        if a < 235 and (min(r, b) - g) > 16:
            magenta_fringe += 1
    return {
        "strong_green_px": strong_green,
        "mild_green_px": mild_green,
        "magenta_fringe_px": magenta_fringe,
    }


def qa_background(size: tuple[int, int], checker: bool) -> Image.Image:
    if not checker:
        return Image.new("RGBA", size, DARK_BG)
    bg = Image.new("RGBA", size, "#969696")
    draw = ImageDraw.Draw(bg)
    for y in range(0, size[1], 16):
        for x in range(0, size[0], 16):
            if (x // 16 + y // 16) % 2:
                draw.rectangle((x, y, x + 15, y + 15), fill="#BEBEBE")
    return bg


def write_qa_sheets(
    name: str, cells: list[Image.Image], cols: int, rows: int, canvas: int, baseline_y: int, pivot_x: int, preview_dir: Path
) -> None:
    qa = Image.new("RGBA", (256 * cols, 256 * rows * 2))
    small = Image.new("RGBA", (80 * cols, 80 * rows), DARK_BG)
    by = round(baseline_y * 256 / canvas)
    px = round(pivot_x * 256 / canvas)
    for idx, frame in enumerate(cells):
        reduced = frame.resize((256, 256), Image.Resampling.LANCZOS)
        for layer in range(2):
            surface = qa_background((256, 256), checker=(layer == 0))
            surface.alpha_composite(reduced)
            draw = ImageDraw.Draw(surface)
            draw.line((0, by, 255, by), fill=(220, 70, 70, 150), width=1)
            draw.line((px, 0, px, 255), fill=(70, 190, 220, 90), width=1)
            qa.alpha_composite(surface, ((idx % cols) * 256, (layer * rows + idx // cols) * 256))
        small.alpha_composite(
            frame.resize((80, 80), Image.Resampling.LANCZOS),
            ((idx % cols) * 80, (idx // cols) * 80),
        )
    qa.convert("RGB").save(preview_dir / f"{name}_qa.png")
    small.convert("RGB").save(preview_dir / f"{name}_game_scale.png")


def run_probe(patterns: list[str], cols: int, rows: int) -> int:
    paths: list[Path] = []
    for pat in patterns:
        matched = sorted(glob.glob(pat))
        if matched:
            paths.extend(Path(m) for m in matched)
        else:
            p = Path(pat)
            if p.exists():
                paths.append(p)
    if not paths:
        raise FileNotFoundError(f"No files matched: {patterns}")

    for p in paths:
        im = Image.open(p)
        rgba, key_rgb = chroma_key_green_with_despill(im)
        try:
            items = segment_grid_figures_bfs(rgba, cols=cols, rows=rows)
            print(f"[OK] {p.name:28s} size={im.size} key={key_rgb} ({len(items)} poses):")
            for it in items:
                print(
                    f"    pose {it['index']}: w={it['solid_w']:3d} h={it['solid_h']:3d} "
                    f"pos=({it['sheet_left']:4d},{it['sheet_top']:4d}) px={it['component_pixels']}"
                )
        except Exception as exc:
            print(f"[ERR] {p.name:28s} size={im.size} key={key_rgb}: {exc}")
    return 0


def run_config(config_path: Path) -> int:
    cfg = json.loads(config_path.read_text("utf-8"))
    base_dir = config_path.parent
    out_root = (base_dir / cfg.get("output_dir", ".")).resolve()
    frames_dir = out_root / "frames"
    preview_dir = out_root / "preview"
    frames_dir.mkdir(parents=True, exist_ok=True)
    preview_dir.mkdir(parents=True, exist_ok=True)

    canvas = int(cfg.get("canvas", 512))
    baseline_y = int(cfg.get("baseline_y", 480))
    pivot_x = int(cfg.get("pivot_x", canvas // 2))
    min_margin = int(cfg.get("min_margin_px", 10))
    target_standing_px = float(cfg.get("target_standing_px", 315.0))
    target_body_x = float(cfg.get("target_body_x", 248.0))

    manifest: dict = {
        "pipeline": "grey-ash-2d-character-pipeline / chroma_sheet_cutout.py",
        "canvas": [canvas, canvas],
        "baseline_y": baseline_y,
        "pivot_x": pivot_x,
        "target_standing_px": target_standing_px,
        "target_body_x": target_body_x,
        "sheets": {},
        "qa_summary": {},
    }

    all_min_margin = canvas
    all_max_berr = 0
    all_strong = all_mild = all_magenta = total_frames = 0

    for spec in cfg.get("sheets", []):
        name = spec["name"]
        raw_path = (base_dir / spec["source"]).resolve()
        cols = int(spec.get("cols", 4))
        rows = int(spec.get("rows", 2))
        seam_cut = tuple(spec["seam_cut"]) if spec.get("seam_cut") else None
        seam_pair = tuple(spec.get("seam_pair", (2, 3)))

        source = Image.open(raw_path)
        rgba, key_rgb = chroma_key_green_with_despill(source)
        items = segment_grid_figures_bfs(rgba, cols=cols, rows=rows, seam_cut=seam_cut, seam_pair=seam_pair)

        order = spec.get("order")
        if order:
            items = [dict(items[i], index=new_i) for new_i, i in enumerate(order)]

        scale = target_standing_px / float(spec["ref_standing_h"])
        baselines = spec.get("baselines", [baseline_y] * len(items))
        x_offsets = spec.get("x_offsets", [0] * len(items))

        cells: list[Image.Image] = []
        frames_meta: list[dict] = []

        for item in items:
            idx = item["index"]
            crop = item["crop"]
            nw, nh = max(1, round(crop.width * scale)), max(1, round(crop.height * scale))
            scaled = clean_resized_edges(crop.resize((nw, nh), Image.Resampling.LANCZOS))

            solid_box = scaled.getchannel("A").point(lambda v: 255 if v >= 48 else 0).getbbox()
            if solid_box is None:
                raise ValueError(f"{name} pose {idx}: empty after resize")

            t_by = int(baselines[idx])
            dest_y = t_by - solid_box[3]
            if dest_y + solid_box[1] < min_margin:
                dest_y = min_margin - solid_box[1]

            desired_x = round(target_body_x + float(x_offsets[idx]) - item["body_median_x"] * scale)
            dest_x = desired_x
            clamped_x = False
            if dest_x + solid_box[0] < min_margin:
                dest_x = min_margin - solid_box[0]
                clamped_x = True
            if dest_x + solid_box[2] > canvas - min_margin:
                dest_x = (canvas - min_margin) - solid_box[2]
                clamped_x = True
            godot_extra_ox = desired_x - dest_x

            frame = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
            frame.alpha_composite(scaled, (dest_x, dest_y))
            rel = f"frames/{name}_{idx:02d}.png"
            frame.save(out_root / rel)
            cells.append(frame)

            fbox = frame.getchannel("A").point(lambda v: 255 if v >= 48 else 0).getbbox()
            assert fbox is not None
            mm = min(fbox[0], fbox[1], canvas - fbox[2], canvas - fbox[3])
            berr = abs(fbox[3] - t_by)
            halo = measure_green_halo(frame)

            all_min_margin = min(all_min_margin, mm)
            all_max_berr = max(all_max_berr, berr)
            all_strong += halo["strong_green_px"]
            all_mild += halo["mild_green_px"]
            all_magenta += halo["magenta_fringe_px"]
            total_frames += 1

            frames_meta.append(
                {
                    "index": idx,
                    "file": rel,
                    "bbox_alpha48": list(fbox),
                    "target_baseline_y": t_by,
                    "baseline_y_actual": fbox[3],
                    "baseline_err_px": berr,
                    "min_margin_px": mm,
                    "x_clamped": clamped_x,
                    "godot_extra_ox": godot_extra_ox,
                    "halo": halo,
                }
            )

        write_qa_sheets(name, cells, cols, rows, canvas, baseline_y, pivot_x, preview_dir)
        manifest["sheets"][name] = {
            "source": str(spec["source"]),
            "key_rgb": list(key_rgb),
            "ref_standing_h": float(spec["ref_standing_h"]),
            "applied_scale": round(scale, 5),
            "frames": frames_meta,
        }
        print(
            f"[OK] {name:24s} scale={scale:.4f} min_margin={min(f['min_margin_px'] for f in frames_meta):2d} "
            f"max_berr={max(f['baseline_err_px'] for f in frames_meta)} "
            f"green={sum(f['halo']['strong_green_px'] + f['halo']['mild_green_px'] for f in frames_meta)} "
            f"magenta={sum(f['halo']['magenta_fringe_px'] for f in frames_meta)}"
        )

    # Optional pre-cut approved sheets imported with uniform horizontal shift (e.g. from a prior combo preview)
    for imp in cfg.get("import_frames", []):
        name = imp["name"]
        src_dir = (base_dir / imp["frames_dir"]).resolve()
        count = int(imp.get("count", 8))
        shift_x = int(imp.get("shift_x", 0))
        frames_meta = []
        for idx in range(count):
            src = Image.open(src_dir / f"{name}_{idx:02d}.png").convert("RGBA")
            box = src.getchannel("A").point(lambda v: 255 if v >= 48 else 0).getbbox()
            assert box is not None
            crop = src.crop(box)
            desired_x = box[0] + shift_x
            dest_x = max(min_margin, min((canvas - min_margin) - crop.width, desired_x))
            godot_extra_ox = desired_x - dest_x

            frame = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
            frame.alpha_composite(crop, (dest_x, box[1]))
            rel = f"frames/{name}_{idx:02d}.png"
            frame.save(out_root / rel)

            fbox = frame.getchannel("A").point(lambda v: 255 if v >= 48 else 0).getbbox()
            assert fbox is not None
            mm = min(fbox[0], fbox[1], canvas - fbox[2], canvas - fbox[3])
            berr = abs(fbox[3] - baseline_y)
            halo = measure_green_halo(frame)

            all_min_margin = min(all_min_margin, mm)
            all_max_berr = max(all_max_berr, berr)
            all_strong += halo["strong_green_px"]
            all_mild += halo["mild_green_px"]
            all_magenta += halo["magenta_fringe_px"]
            total_frames += 1

            frames_meta.append(
                {
                    "index": idx,
                    "file": rel,
                    "bbox_alpha48": list(fbox),
                    "target_baseline_y": baseline_y,
                    "baseline_y_actual": fbox[3],
                    "baseline_err_px": berr,
                    "min_margin_px": mm,
                    "x_clamped": dest_x != desired_x,
                    "godot_extra_ox": godot_extra_ox,
                    "halo": halo,
                }
            )
        manifest["sheets"][name] = {"source": str(imp["frames_dir"]), "shift_x": shift_x, "frames": frames_meta}
        print(f"[OK] {name:24s} (imported, shift_x={shift_x:+d})")

    manifest["qa_summary"] = {
        "total_sheets": len(manifest["sheets"]),
        "total_frames": total_frames,
        "target_standing_px": target_standing_px,
        "min_margin_px": all_min_margin,
        "max_baseline_err_px": all_max_berr,
        "total_strong_green_px": all_strong,
        "total_mild_green_px": all_mild,
        "total_magenta_px": all_magenta,
        "zero_clip_pass": all_min_margin >= min_margin,
        "baseline_lock_pass": all_max_berr <= 2,
        "green_halo_pass": all_strong == 0 and all_mild == 0,
        "magenta_fringe_pass": all_magenta == 0,
    }
    (out_root / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("\n=== QA SUMMARY ===")
    print(json.dumps(manifest["qa_summary"], indent=2))
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="GREY ASH chroma-green 4x2 sprite sheet probe & cutout.")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--probe", nargs="+", help="Raw sheet paths or glob patterns to probe BFS components & heights.")
    group.add_argument("--config", type=Path, help="Path to cutout_config.json.")
    parser.add_argument("--cols", type=int, default=4, help="Grid columns for --probe (default: 4).")
    parser.add_argument("--rows", type=int, default=2, help="Grid rows for --probe (default: 2).")
    args = parser.parse_args()

    if args.probe:
        return run_probe(args.probe, cols=args.cols, rows=args.rows)
    return run_config(args.config.resolve())


if __name__ == "__main__":
    raise SystemExit(main())
