---
name: nb3-sprite-pipeline
description: >-
  Generate, audit, cut, despill, pack, and compare 2D character sprite sheets for SPvsHK
  using Nano Banana 3 native RGBA transparency (or #00FF00 chroma green when required):
  enforce strict handedness, zero-halo/zero-speckle QA, Downscale-Only sharpness (scale <= 0.80x),
  automated cutout manifests (nb3_sheet_cutout.py / chroma_sheet_cutout.py), and 60fps side-by-side
  comparison videos (render_nb3_comparison.py) before promoting into public/sprites/.
---

# SPvsHK 2D Sprite Pipeline (Native RGBA & Chroma `#00FF00` → Canvas 2D)

End-to-end production workflow for 2D fighter sprite sheets in **SPvsHK** (imported and adapted from GREY ASH's `grey-ash-nb3-sprite-pipeline` and `grey-ash-2d-character-pipeline`). Follow stages in order; never advance past a failing gate.

## Bundled Scripts (`scripts/`)
- `nb3_sheet_cutout.py` — `--probe`, `--config`, `--audit` for Native RGBA sheets (premultiplied `RGBa` LANCZOS resize, alpha decontamination, chromatic-speckle & stray-island checks, dual-backdrop QA strips, JSON manifest).
- `chroma_sheet_cutout.py` — `--probe`, `--config` for `#00FF00` chroma-green sheets (4-corner color-difference keying, analytical un-premultiply, zero-green + zero-magenta outline despill, 2D BFS segmentation).
- `render_nb3_comparison.py` — 60 FPS H.264 (`1280×720`, `yuv420p`) side-by-side comparison video + contact sheet between live and staging sprite sets.
- `gemini_tab_download.ps1` — scroll-safe full-resolution image downloader & sequential prompt sender for Gemini Web via Orca CLI.

## Stage 1: Lock Identity Anchor & Handedness

1. Gather strictly clean visual references — **never pass legacy `#00FF00` chroma sheets into a Native RGBA generation stack** (they inject green speckles and silhouette drift):
   - **Identity canon:** approved fighter concept art or clean master still (e.g., `docs/superman-concept.png` or approved fighter anchor).
   - **Locked RGBA anchor:** clean transparent pose/sheet locking exact line weight, proportions, costume details, and palette.
2. Lock explicit **handedness / emblem / cape orientation** in writing before generating any sheet (for right-facing side-view fighters: keep chest emblem, cape/jacket drape, glasses/hair parting, and lead/rear limbs consistent across every pose).

**Gate 1:** Clean RGBA anchor + style reference exist in a staging folder outside `public/`, and orientation/costume rules are locked.

## Stage 2: Generate Sheets (Downscale-Only Rule)

Read [references/prompt-playbook.md](references/prompt-playbook.md) before authoring prompts. For character **run / locomotion cycles**, read [docs/RUN_LOCOMOTION_STANDARD.md](../../../docs/RUN_LOCOMOTION_STANDARD.md) and invoke `$run-biomechanics` first — always use **Pose-Guided 12-Frame Split-Row (`2×3×2` NEAR/FAR)** in two separate clean chats, never single-pass `4×2` run sheets.

1. Choose grid density so raw standing height stays well above final atlas height (**Downscale-Only Rule: `scale <= 0.80×`**, zero upscaling `> 1.0×`):
   - **`3×2` (6 poses on 2K `~2720×1530`)** — mandatory for split-row run halves (`Stride A` NEAR lead + `Stride B` FAR lead), wide kicks/lunges, prone knockdowns, or flowing capes.
   - **`4×2` (8 poses on 2K)** — default for idle, block, hit reactions, crouch, combos, and victory/finishers.
   - **`2×1` or `1×1` (HD bounded repair on `1344×756`)** — mandatory for repairing 1–2 defective frames without squeezing 3 padded figures into one cramped `3×1` strip.
2. Prefer `Native transparent alpha background (RGBA PNG, 100% empty transparent background)`. If a model cannot output clean alpha, use flat `#00FF00` chroma green and process with `chroma_sheet_cutout.py`.
3. Never self-retry solely because `read_file` previews transparent PNGs on white — verify alpha objectively with `nb3_sheet_cutout.py --probe`.

**Gate 2:** Every raw sheet is stored in staging `raw/`, passes `--probe`, and satisfies `scale <= 0.80×`.

## Stage 3: Mandatory Per-Frame Visual Audit & Regeneration Loop

Inspect **every** raw sheet with `read_file` AND run `--probe` before packing. Reject and regenerate any sheet (or single defective cell via `1×1`/`2×1` bounded edit) that fails any check:
- **Identity & silhouette lock:** identical face, hair/glasses, chest emblem, cape/coat length, boots, and proportions relative to the anchor.
- **Clean segmentation:** exact expected frame count, `clipped == False` on every cell, zero overlapping limbs between adjacent cells, zero text labels, grid lines, or cast ground shadows.
- **Pure RGBA edges & Chromatic Speckle Gate:** `chromatic_speckles == 0`, `green_halo == 0`, `magenta_halo == 0` (always use premultiplied `RGBa` resize + `decontaminate_alpha()` before and after scaling).
- **Zero Baked VFX Gate (`stray_islands == 0`):** never bake white slash smears, motion streaks, dust clouds, or spark arcs into character sprite sheets (SPvsHK renders combat sparks, flashes, beams, and VFX separately in `public/js/render/`).

**Gate 3:** 100% of raw sheets pass `read_file` + `--probe` with `0` rejected frames and `0` edge clips.

## Stage 4: Cutout, Anchor Alignment, and QA Contact Sheets

1. Author `cutout_config.json` in the staging folder specifying each sheet's `rows`, `cols`, `target_standing_px`, and neutral `ref_pose`.
2. Run the matching cutter:
   ```powershell
   # Native RGBA sheets:
   python .agents/skills/nb3-sprite-pipeline/scripts/nb3_sheet_cutout.py --config "<staging>/cutout_config.json"
   python .agents/skills/nb3-sprite-pipeline/scripts/nb3_sheet_cutout.py --audit "<staging>/*.png"

   # Chroma #00FF00 sheets:
   python .agents/skills/nb3-sprite-pipeline/scripts/chroma_sheet_cutout.py --config "<staging>/cutout_config.json"
   ```
3. Visually inspect generated `*_qa.png` strips (dark `#1A1B20` + checkerboard backdrop, red ground baseline, cyan pivot line) via `read_file`.

**Gate 4:** `manifest.json` reports exact frame counts, `clipped_frames == 0`, `max_baseline_err_px <= 2`, `total_chromatic_speckles == 0`, `total_stray_islands == 0`, and `--audit` exits `0`.

## Stage 5: Pack Staging Atlases (Isolated Outside `public/`)

1. Pack staging atlases and metadata JSON strictly outside `public/` first (never overwrite `public/sprites/` before owner approval).
2. Match SPvsHK simulation timings from `public/js/sim/data.js` (`su`, active frames, recovery, `rt`, fatality timers) and preserve shared `ch` (0 = Superman, 1 = Hancock) and deterministic simulation invariance.
3. For 12-frame run cycles, enforce `4/2` clearance, `head_cx` X-lock, and `Δhead_y <= 5 px` symmetry between Stride A and Stride B.

**Gate 5:** Staging atlas and metadata pass structural checks and align with `docs/combat-animation-standard.md` and `docs/RUN_LOCOMOTION_STANDARD.md`.

## Stage 6: 60 FPS Comparison Video, Owner Review & SPvsHK Verification

1. Render a 60 FPS H.264 side-by-side comparison video (`1280×720`, `yuv420p`) + contact sheet (compatible with `*_2d.json` schema via `render_nb3_comparison.py`, or fighter-specific preview harness):
   ```powershell
   python .agents/skills/nb3-sprite-pipeline/scripts/render_nb3_comparison.py `
     --old-dir "<old-dir>" --new-dir "<staging>" --char "<id>" --title "SPvsHK" `
     --out "<staging>/preview/<id>_vs_live.mp4"
   ```
2. Verify stream with `ffprobe` (`h264`, `yuv420p`, `60/1` fps) and inspect the contact sheet + 3 sampled video frames via `read_file`.
3. Present clickable `file://` links to the owner and **wait for explicit approval** before promoting into `public/sprites/` and updating `public/js/render/`.
4. After promotion: run `npm test`, start `npm start`, inspect in a real browser (character select, both facing directions, close combat, console free of errors), and update `Memory/` + `History/`.
