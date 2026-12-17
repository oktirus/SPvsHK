"""Build a thumbnail contact sheet for cross-page presentation QA."""

from __future__ import annotations

import argparse
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input-dir", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--columns", type=int, default=5)
    parser.add_argument("--thumb-width", type=int, default=384)
    args = parser.parse_args()

    try:
        from PIL import Image, ImageDraw, ImageFont
    except ImportError:
        print("[ERROR] Pillow is required for contact-sheet generation", flush=True)
        return 2

    files = sorted(
        p for p in args.input_dir.iterdir()
        if p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}
    )
    if not files:
        print(f"[ERROR] no image files found in {args.input_dir}", flush=True)
        return 1
    if args.columns < 1:
        print("[ERROR] columns must be positive", flush=True)
        return 2

    label_height = 28
    thumbs = []
    for file in files:
        with Image.open(file) as source:
            source = source.convert("RGB")
            ratio = args.thumb_width / source.width
            size = (args.thumb_width, max(1, round(source.height * ratio)))
            thumb = source.resize(size, Image.Resampling.LANCZOS)
            tile = Image.new("RGB", (args.thumb_width, size[1] + label_height), "#0b1020")
            tile.paste(thumb, (0, label_height))
            draw = ImageDraw.Draw(tile)
            try:
                font = ImageFont.load_default()
            except Exception:
                font = None
            draw.text((8, 7), file.stem, fill="#d9e5ff", font=font)
            thumbs.append(tile)

    rows = (len(thumbs) + args.columns - 1) // args.columns
    tile_w = args.thumb_width
    tile_h = max(tile.height for tile in thumbs)
    sheet = Image.new("RGB", (tile_w * args.columns, tile_h * rows), "#050914")
    for index, tile in enumerate(thumbs):
        x = (index % args.columns) * tile_w
        y = (index // args.columns) * tile_h
        sheet.paste(tile, (x, y))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(args.output)
    print(f"[OK] contact sheet written: {args.output} ({len(files)} slides)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
