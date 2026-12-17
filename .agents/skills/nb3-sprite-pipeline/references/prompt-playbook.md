# 2D Sprite Prompt Playbook (SPvsHK — Native RGBA & Chroma)

Concrete prompt patterns proven on Nano Banana 3 / Gemini Web (`2K Native RGBA`) and `#00FF00` chroma sheets, adapted for **SPvsHK** fighting-game sprites.

## 1. Golden Input Stack

Pass **only** clean non-chroma references into a Native RGBA session:
1. **Approved Fighter Anchor** (clean native RGBA master pose or sheet — locks exact proportions, line weight, shading, face, and costume).
2. **Concept / Style Reference** (approved art direction for that fighter slot).
3. **Biomechanical Pose Guide** (when generating `run` via `build_run_biomechanics_guides.py`, or action storyboard).

Avoid mixing legacy `#00FF00` chroma sheets into Native RGBA prompts: models inherit stray green fringes and old silhouette errors from them.

## 2. Standard Sheet Layout Prompt Block

```text
LAYOUT & TECHNICAL REQUIREMENTS:
- Exact grid: 4 columns × 2 rows = 8 distinct animation frames (or 3 columns × 2 rows = 6 frames for split-row runs / wide attacks), ordered left-to-right, top-to-bottom, 16:9 widescreen, highest crisp resolution available.
- Native transparent alpha background (RGBA PNG, 100% empty transparent background).
- Pure transparent empty space around every figure, cape, and outstretched limb so all cells remain completely separated with generous margins and zero clipping at canvas edges.
- Consistent head-to-boot height, proportions, line weight, and horizontal ground baseline per row.
- Include only the fighter and worn costume — clean unbordered cells with zero text, zero numbers, zero grid lines, and zero cast ground shadows.
```

## 3. Positive Perspective & Identity Lock

State facing and costume details positively (`facing RIGHT`):

```text
STRICT SIDE-VIEW FIGHTING PERSPECTIVE LOCK (ALL FRAMES):
- Facing RIGHT in classic 2D side-view arcade fighting game perspective.
- Keep face, hair, eyewear/emblem, jacket/cape length, belt, and boots 100% identical to the anchor across every pose.
- Clearly distinguish NEAR limbs (foreground side closest to viewer) from FAR limbs (background side) with consistent lighting and overlap.
```

## 4. Split-Row Run Cycle Rule (`2×3×2` NEAR/FAR)

For any running / sprinting locomotion cycle, **never** use a single-pass `4×2` sheet:
- Generate **Chat 1 (clean new chat) → `Stride A` (`3×2`, `F00–F05`, NEAR leg leading)** using `guide_<char>_stride_a_3x2.png`.
- Generate **Chat 2 (brand-new clean chat — NEVER reuse Stride A's chat) → `Stride B` (`3×2`, `F06–F11`, FAR leg leading)** using `guide_<char>_stride_b_3x2.png`, explicitly describing `GREEN = NEAR` foreground crossing IN FRONT OF `BLUE = FAR` background on `09 FAR Passing` and `10–12`.
- Inspect `legs_ab_zoom.png` before packing.

## 5. Surgical Single- or Two-Frame Repair (Bounded HD Edit)

When 1–2 frames have an anatomy, hand, or cape defect while the rest of the sheet is clean:
- Keep clean frames untouched; never regenerate a whole passing sheet unnecessarily.
- Pack at most **1 frame (`1×1`) or 2 frames (`2×1`)** onto a `16:9` canvas so each repaired figure stays crisp (`scale <= 0.75×` downscale). Never squeeze 3 padded figures into one 1K `3×1` strip.
- Calibrate `scale` via `head_to_bottom` against the clean frames and verify color/sharpness match via `read_file`.

## 6. Mandatory Zero-VFX & Clean-Edge Lock

Always include this block in combat, dash, jump, and projectile-cast prompts:

```text
ZERO BAKED VFX & CLEAN SILHOUETTE LOCK:
- Draw ONLY the solid fighter and costume — ZERO motion-blur smears, ZERO white slash arcs, ZERO speed lines, ZERO impact flashes, ZERO dust puffs, ZERO floating pixel specks (all sparks, beams, shockwaves, and hit-flashes are rendered dynamically in the game engine).
- Keep hands, fists, boots, and costume edges crisp and intact on every frame.
```
