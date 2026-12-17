"""Native RGBA sprite-sheet cutter and QA validator for Nano Banana 3 sheets in SPvsHK."""
from __future__ import annotations

import argparse
import colorsys
import glob
import hashlib
import json
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw

CANVAS_W = 512
CANVAS_H = 512
PIVOT_X = 256
PIVOT_Y = 480


def probe_alpha(im: Image.Image) -> dict:
    w, h = im.size
    has_alpha = "A" in im.getbands()
    if not has_alpha:
        return {
            "mode": im.mode,
            "size": [w, h],
            "has_alpha": False,
            "transparent_pct": 0.0,
            "corners_transparent": False,
        }
    rgba = im.convert("RGBA")
    a = rgba.getchannel("A")
    hist = a.histogram()
    total = w * h
    corners = [
        rgba.getpixel((0, 0))[3],
        rgba.getpixel((w - 1, 0))[3],
        rgba.getpixel((0, h - 1))[3],
        rgba.getpixel((w - 1, h - 1))[3],
    ]
    return {
        "mode": im.mode,
        "size": [w, h],
        "has_alpha": True,
        "transparent_pct": round(hist[0] / total * 100.0, 2),
        "semi_pct": round((total - hist[0] - hist[255]) / total * 100.0, 2),
        "opaque_pct": round(hist[255] / total * 100.0, 2),
        "corners_transparent": all(c == 0 for c in corners),
    }


def find_spans(proj: list[int], min_len: int = 8) -> list[tuple[int, int]]:
    spans: list[tuple[int, int]] = []
    in_s = False
    start = 0
    for i, v in enumerate(proj):
        if v > 0 and not in_s:
            in_s = True
            start = i
        elif v == 0 and in_s:
            in_s = False
            if i - start >= min_len:
                spans.append((start, i - 1))
    if in_s and len(proj) - start >= min_len:
        spans.append((start, len(proj) - 1))
    return spans


def decontaminate_alpha(crop: Image.Image, alpha_cutoff: int = 18) -> Image.Image:
    """Zero out low-alpha NB3 quantized RGB garbage before/after resampling to prevent colored edge speckles."""
    rgba = crop.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a <= alpha_cutoff:
                px[x, y] = (0, 0, 0, 0)
            elif a <= 55:
                # Neutralize highly saturated chromatic fringe on weak semi-transparent edges
                hh, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
                deg = hh * 360.0
                if (70.0 <= deg <= 325.0 and s >= 0.24) or s >= 0.45:
                    lum = int(round(0.299 * r + 0.587 * g + 0.114 * b))
                    px[x, y] = (lum, lum, lum, a)
    bbox = rgba.getchannel("A").getbbox()
    return rgba.crop(bbox) if bbox else rgba


def premultiplied_resize(crop: Image.Image, size: tuple[int, int]) -> Image.Image:
    """Resize RGBA in premultiplied alpha space (RGBa) so LANCZOS never leaks hidden transparent RGB."""
    clean = decontaminate_alpha(crop, alpha_cutoff=18)
    premul = clean.convert("RGBa")
    resized = premul.resize(size, Image.Resampling.LANCZOS).convert("RGBA")
    return decontaminate_alpha(resized, alpha_cutoff=14)


def audit_crop_quality(crop: Image.Image) -> dict:
    """Detect NB3 chromatic edge speckles and disconnected stray islands (baked slash arcs / speed streaks)."""
    rgba = crop.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    chromatic_speckles = 0
    vis = bytearray(w * h)
    comps: list[int] = []
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 0:
                hh, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
                deg = hh * 360.0
                if (70.0 <= deg <= 325.0 and s >= 0.25 and v >= 0.22) or (a <= 45 and s >= 0.45 and v >= 0.18):
                    chromatic_speckles += 1
            idx = y * w + x
            if vis[idx] or a <= 12:
                continue
            q = deque([(x, y)])
            vis[idx] = 1
            cnt = 0
            while q:
                cx, cy = q.popleft()
                cnt += 1
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < w and 0 <= ny < h:
                        nidx = ny * w + nx
                        if not vis[nidx] and px[nx, ny][3] > 12:
                            vis[nidx] = 1
                            q.append((nx, ny))
            comps.append(cnt)
    comps.sort(reverse=True)
    stray_islands = [c for c in comps[1:] if c >= 10]
    return {
        "chromatic_speckles": chromatic_speckles,
        "stray_islands": len(stray_islands),
        "stray_island_sizes": stray_islands[:6],
    }


def clean_small_specks(crop: Image.Image, min_pixels: int = 18) -> Image.Image:
    """Remove isolated stray alpha specks while preserving intact sprite silhouette."""
    rgba = decontaminate_alpha(crop, alpha_cutoff=18)
    w, h = rgba.size
    px = rgba.load()
    visited = bytearray(w * h)
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if visited[idx] or px[x, y][3] <= 12:
                continue
            comp = []
            q = deque([(x, y)])
            visited[idx] = 1
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < w and 0 <= ny < h:
                        nidx = ny * w + nx
                        if not visited[nidx] and px[nx, ny][3] > 12:
                            visited[nidx] = 1
                            q.append((nx, ny))
            if len(comp) < min_pixels:
                for cx, cy in comp:
                    px[cx, cy] = (0, 0, 0, 0)
    bbox = rgba.getchannel("A").getbbox()
    return rgba.crop(bbox) if bbox else rgba


def segment_sheet(im: Image.Image, expected_rows: int | None = None, expected_cols: int | None = None) -> list[dict]:
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    row_proj = [sum(1 for x in range(w) if px[x, y][3] > 16) for y in range(h)]
    row_spans = find_spans(row_proj, min_len=16)

    # Fallback to uniform row bands if projection merged vertically
    if expected_rows and len(row_spans) != expected_rows:
        band_h = h / expected_rows
        row_spans = [(int(round(r * band_h)), int(round((r + 1) * band_h)) - 1) for r in range(expected_rows)]

    cells = []
    for ri, (y0, y1) in enumerate(row_spans):
        col_proj = [sum(1 for y in range(y0, y1 + 1) if px[x, y][3] > 16) for x in range(w)]
        col_spans = find_spans(col_proj, min_len=12)
        if expected_cols and len(col_spans) != expected_cols:
            band_w = w / expected_cols
            col_spans = [(int(round(c * band_w)), int(round((c + 1) * band_w)) - 1) for c in range(expected_cols)]
        for ci, (x0, x1) in enumerate(col_spans):
            ys = [y for y in range(y0, y1 + 1) if any(px[x, y][3] > 16 for x in range(x0, x1 + 1))]
            if not ys:
                continue
            ty0, ty1 = min(ys), max(ys)
            xs_tight = [x for x in range(x0, x1 + 1) if any(px[x, y][3] > 16 for y in range(ty0, ty1 + 1))]
            tx0, tx1 = min(xs_tight), max(xs_tight)
            raw_crop = rgba.crop((tx0, ty0, tx1 + 1, ty1 + 1))
            crop = clean_small_specks(raw_crop)
            cw, ch = crop.size
            cpx = crop.load()
            body_xs = [xx for yy in range(int(ch * 0.22), int(ch * 0.86)) for xx in range(cw) if cpx[xx, yy][3] > 128]
            body_xs.sort()
            cx = body_xs[len(body_xs) // 2] if body_xs else cw // 2
            body_ys = [yy for yy in range(ch) for xx in range(max(0, cx - 26), min(cw, cx + 27)) if cpx[xx, yy][3] > 128]
            body_h = (max(body_ys) - min(body_ys) + 1) if body_ys else ch
            clipped = (tx0 <= 1 or ty0 <= 1 or tx1 >= w - 2 or ty1 >= h - 2)
            cells.append({
                "row": ri,
                "col": ci,
                "bbox": [tx0, ty0, tx1 + 1, ty1 + 1],
                "size": [cw, ch],
                "body_h": body_h,
                "cx": cx,
                "clipped": clipped,
                "image": crop,
            })
    return cells


def make_checker(w: int, h: int, sq: int = 16) -> Image.Image:
    bg = Image.new("RGBA", (w, h), (180, 180, 185, 255))
    draw = ImageDraw.Draw(bg)
    for y in range(0, h, sq):
        for x in range(0, w, sq):
            if ((x // sq) + (y // sq)) % 2 == 0:
                draw.rectangle([x, y, x + sq - 1, y + sq - 1], fill=(212, 212, 218, 255))
    return bg


def render_qa_strip(norm_frames: list[Image.Image], out_path: Path, tile: int = 256) -> None:
    n = len(norm_frames)
    if n == 0:
        return
    w = tile * n
    h = tile * 2
    qa = Image.new("RGBA", (w, h), (26, 27, 32, 255))
    checker = make_checker(w, tile, 12)
    qa.paste(checker, (0, tile))
    draw = ImageDraw.Draw(qa)

    scale = tile / CANVAS_W
    base_y = int(round(PIVOT_Y * scale))
    piv_x = int(round(PIVOT_X * scale))

    for i, fr in enumerate(norm_frames):
        small = fr.resize((tile, tile), Image.Resampling.LANCZOS)
        x0 = i * tile
        qa.alpha_composite(small, (x0, 0))
        qa.alpha_composite(small, (x0, tile))
        for y_off in (0, tile):
            draw.line([x0, y_off + base_y, x0 + tile - 1, y_off + base_y], fill=(235, 65, 65, 220), width=1)
            draw.line([x0 + piv_x, y_off, x0 + piv_x, y_off + tile - 1], fill=(70, 210, 235, 160), width=1)
            draw.rectangle([x0, y_off, x0 + tile - 1, y_off + tile - 1], outline=(85, 85, 95, 255), width=1)
    qa.save(out_path)


def run_probe(pattern: str) -> None:
    paths = sorted(glob.glob(pattern))
    if not paths:
        raise SystemExit(f"No files matched: {pattern}")
    for p in paths:
        im = Image.open(p)
        a = probe_alpha(im)
        cells = segment_sheet(im)
        heights = [c["body_h"] for c in cells]
        clipped = sum(1 for c in cells if c["clipped"])
        print(
            f"{Path(p).name:32s} {a['size'][0]}x{a['size'][1]} mode={a['mode']:4s} "
            f"alpha0={a['transparent_pct']:5.1f}% cells={len(cells):2d} clipped={clipped} body_h={heights}"
        )


def run_config(cfg_path: Path) -> None:
    cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
    base_dir = cfg_path.parent
    frames_dir = base_dir / "frames"
    preview_dir = base_dir / "preview"
    frames_dir.mkdir(parents=True, exist_ok=True)
    preview_dir.mkdir(parents=True, exist_ok=True)

    target_standing_px = float(cfg.get("target_standing_px", 310.0))
    manifest = {
        "pipeline": "grey-ash-nb3-sprite-pipeline",
        "canvas": [CANVAS_W, CANVAS_H],
        "pivot": [PIVOT_X, PIVOT_Y],
        "target_standing_px": target_standing_px,
        "non_rgba_sheets": 0,
        "clipped_frames": 0,
        "max_baseline_err_px": 0,
        "total_chromatic_speckles": 0,
        "total_stray_islands": 0,
        "sheets": {},
    }

    for sheet_name, spec in cfg["sheets"].items():
        src_path = base_dir / spec["source"]
        im = Image.open(src_path)
        a_info = probe_alpha(im)
        if not a_info["has_alpha"] or a_info["transparent_pct"] < 20.0:
            manifest["non_rgba_sheets"] += 1
            raise RuntimeError(f"Sheet {sheet_name} ({src_path}) is not native RGBA transparent: {a_info}")

        rows = spec.get("rows")
        cols = spec.get("cols")
        cells = segment_sheet(im, expected_rows=rows, expected_cols=cols)
        expected_n = (rows * cols) if (rows and cols) else len(cells)
        if len(cells) != expected_n:
            raise RuntimeError(f"Sheet {sheet_name}: expected {expected_n} cells, found {len(cells)}")

        # Optional per-frame override (for surgical single-frame replacements)
        overrides = spec.get("frame_overrides", {})
        for idx_str, ov_rel in overrides.items():
            ov_idx = int(idx_str)
            ov_im = Image.open(base_dir / ov_rel).convert("RGBA")
            ov_crop = clean_small_specks(ov_im)
            cw, ch = ov_crop.size
            cpx = ov_crop.load()
            bxs = sorted(xx for yy in range(int(ch * 0.22), int(ch * 0.86)) for xx in range(cw) if cpx[xx, yy][3] > 128)
            cx = bxs[len(bxs) // 2] if bxs else cw // 2
            bys = [yy for yy in range(ch) for xx in range(max(0, cx - 26), min(cw, cx + 27)) if cpx[xx, yy][3] > 128]
            bh = (max(bys) - min(bys) + 1) if bys else ch
            cells[ov_idx]["image"] = ov_crop
            cells[ov_idx]["size"] = [cw, ch]
            cells[ov_idx]["body_h"] = bh
            cells[ov_idx]["cx"] = cx
            cells[ov_idx]["clipped"] = False

        # Determine sheet scale factor
        if "scale" in spec:
            scale = float(spec["scale"])
        else:
            ref_idx = int(spec.get("ref_pose", 0))
            ref_h = float(spec.get("ref_standing_h", cells[ref_idx]["body_h"]))
            scale = target_standing_px / ref_h

        out_frames_meta = []
        norm_images = []
        for idx, cell in enumerate(cells):
            if cell["clipped"]:
                manifest["clipped_frames"] += 1
            crop = cell["image"]
            nw = max(1, int(round(crop.width * scale)))
            nh = max(1, int(round(crop.height * scale)))
            # Cap extreme widths/heights inside 512x512 while preserving aspect ratio
            if nw > CANVAS_W - 8 or nh > PIVOT_Y - 4:
                fit = min((CANVAS_W - 8) / nw, (PIVOT_Y - 4) / nh)
                nw = max(1, int(round(nw * fit)))
                nh = max(1, int(round(nh * fit)))
                scx = int(round(cell["cx"] * scale * fit))
            else:
                scx = int(round(cell["cx"] * scale))
            resized = premultiplied_resize(crop, (nw, nh))
            qa_metrics = audit_crop_quality(resized)
            manifest["total_chromatic_speckles"] += qa_metrics["chromatic_speckles"]
            manifest["total_stray_islands"] += qa_metrics["stray_islands"]

            canvas = Image.new("RGBA", (CANVAS_W, CANVAS_H), (0, 0, 0, 0))
            paste_x = PIVOT_X - scx
            godot_extra_ox = 0
            if paste_x < 2:
                godot_extra_ox = paste_x - 2
                paste_x = 2
            elif paste_x + nw > CANVAS_W - 2:
                godot_extra_ox = paste_x - (CANVAS_W - 2 - nw)
                paste_x = CANVAS_W - 2 - nw
            paste_y = PIVOT_Y - nh
            canvas.alpha_composite(resized, (paste_x, paste_y))

            bbox = canvas.getchannel("A").getbbox()
            base_err = abs(bbox[3] - PIVOT_Y) if bbox else 0
            manifest["max_baseline_err_px"] = max(manifest["max_baseline_err_px"], base_err)

            out_rel = f"frames/{sheet_name}_{idx:02d}.png"
            canvas.save(base_dir / out_rel)
            norm_images.append(canvas)
            out_frames_meta.append({
                "file": out_rel,
                "native_size": cell["size"],
                "native_body_h": cell["body_h"],
                "scaled_size": [nw, nh],
                "clipped": cell["clipped"],
                "baseline_err_px": base_err,
                "godot_extra_ox": godot_extra_ox,
                "chromatic_speckles": qa_metrics["chromatic_speckles"],
                "stray_islands": qa_metrics["stray_islands"],
                "md5": hashlib.md5(resized.tobytes()).hexdigest()[:12],
            })

        render_qa_strip(norm_images, preview_dir / f"{sheet_name}_qa.png")
        manifest["sheets"][sheet_name] = {
            "source": spec["source"],
            "alpha": a_info,
            "scale": round(scale, 4),
            "frame_count": len(out_frames_meta),
            "frames": out_frames_meta,
        }
        print(
            f"[OK] {sheet_name:22s}: {len(out_frames_meta):2d} frames | "
            f"alpha0={a_info['transparent_pct']:5.1f}% | scale={scale:.3f} | "
            f"clipped={sum(1 for f in out_frames_meta if f['clipped'])} | "
            f"speckles={sum(f['chromatic_speckles'] for f in out_frames_meta)} | "
            f"islands={sum(f['stray_islands'] for f in out_frames_meta)}"
        )

    out_manifest = base_dir / "manifest.json"
    out_manifest.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(
        f"Manifest written: {out_manifest} | clipped_frames={manifest['clipped_frames']} | "
        f"max_baseline_err_px={manifest['max_baseline_err_px']} | "
        f"chromatic_speckles={manifest['total_chromatic_speckles']} | "
        f"stray_islands={manifest['total_stray_islands']}"
    )


def run_audit(pattern: str) -> None:
    """Audit packed atlas PNGs (or single frames) for NB3 chromatic speckles and stray disconnected islands."""
    paths = sorted(glob.glob(pattern))
    if not paths:
        raise SystemExit(f"No files matched: {pattern}")
    failed = 0
    for p in paths:
        im = Image.open(p).convert("RGBA")
        # Segment horizontal strip cells when auditing packed atlases (if width > 1.8 * height)
        w, h = im.size
        px = im.load()
        col_proj = [sum(1 for y in range(h) if px[x, y][3] > 12) for x in range(w)]
        spans = find_spans(col_proj, min_len=24) if w > h * 1.4 else [(0, w - 1)]
        if not spans:
            spans = [(0, w - 1)]
        tot_sp = 0
        tot_isl = 0
        for x0, x1 in spans:
            sub = im.crop((x0, 0, x1 + 1, h))
            bb = sub.getchannel("A").getbbox()
            if not bb:
                continue
            q = audit_crop_quality(sub.crop(bb))
            tot_sp += q["chromatic_speckles"]
            tot_isl += q["stray_islands"]
        status = "PASS" if (tot_sp == 0 and tot_isl == 0) else "FAIL"
        if status == "FAIL":
            failed += 1
        print(f"[{status}] {Path(p).name:32s} cells={len(spans):2d} | chromatic_speckles={tot_sp:4d} | stray_islands={tot_isl:3d}")
    if failed:
        raise SystemExit(1)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--probe", type=str, help="Glob pattern of raw RGBA PNG sheets to probe")
    parser.add_argument("--config", type=Path, help="Path to cutout_config.json")
    parser.add_argument("--audit", type=str, help="Glob pattern of packed PNG atlases to audit (exits non-zero on defects)")
    args = parser.parse_args()
    if args.probe:
        run_probe(args.probe)
    elif args.config:
        run_config(args.config)
    elif args.audit:
        run_audit(args.audit)
    else:
        parser.error("Provide --probe, --config, or --audit")


if __name__ == "__main__":
    main()
