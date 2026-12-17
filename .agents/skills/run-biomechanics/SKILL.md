---
name: run-biomechanics
description: Mandatory 12-frame biomechanical run-cycle protocol (Pose-Guided 12-Frame Split-Row NEAR/FAR) for bipedal 2D character sprites in SPvsHK. Always invoke before generating, regenerating, or fixing any character run/sprint/dash-run sprite sheet so every run uses exact Richard Williams 12-phase Split-Row NEAR/FAR pose guides (build_run_biomechanics_guides.py), two clean Gemini Web 2K Native RGBA chats, 4/2 airborne physics, parabolic head_y arc, and zoomed NEAR/FAR overlap QA.
---

# Run Biomechanics Skill (`12f Split-Row NEAR/FAR`)

Pose-Guided 12-Frame Split-Row (`NEAR/FAR`) Biomechanics Pipeline adapted from GREY ASH into **SPvsHK**. Use this skill for **every** bipedal 2D sprite run/sprint cycle alongside [docs/RUN_LOCOMOTION_STANDARD.md](../../../docs/RUN_LOCOMOTION_STANDARD.md) and [docs/combat-animation-standard.md](../../../docs/combat-animation-standard.md).

## Mandatory Steps & Completion Criteria

### Step 1 — Generate Exact 12-Phase Biomechanical Pose Guides
Run the canonical generator script from the repository root (`--weapon unarmed` is the default for unarmed fighters; armed archetypes `sabre`, `flail`, `spear_shield`, `crossbow`, `greatblade` are also supported):

```powershell
python .agents/skills/run-biomechanics/scripts/build_run_biomechanics_guides.py `
  --out-dir "docs/<char>-run-staging" `
  --prefix "<char>" `
  --weapon "unarmed" `
  --bulk 1.0
```

- **Exact kinematics (never downgrade to a stiff walk):** dynamic forward torso lean (`~26°`), horizontal rear-shin heel kick (`168°–178°`), high knee drive on Passing (`64°/156°`) and Push-Off (`42°/102°`), and true airborne `Flight A` / `Flight B` (`hip_dy = -18`). Full angle table: [`references/biomechanics-table.md`](references/biomechanics-table.md).
- **Color depth key:** `GREEN` = `NEAR` foreground right leg & near arm; `BLUE` = `FAR` background left leg & far arm.
- **Done when:** both `guide_<char>_stride_a_3x2.png` and `guide_<char>_stride_b_3x2.png` are generated and visually verified via `read_file`.

### Step 2 — Assemble Clean Golden Input Stack (Zero Chroma)
For each 6-pose sheet (`Stride A` and `Stride B`), attach clean non-chroma references:
1. Clean HD transparent RGBA identity anchor of the fighter (zero `#00FF00` background).
2. Locked art-style reference for that fighter's slot (e.g., approved concept/master still).
3. The matching biomechanical `3×2` guide (`guide_<char>_stride_a_3x2.png` or `guide_<char>_stride_b_3x2.png`).

- **Done when:** all reference images exist and the identity anchor is confirmed clean RGBA with zero chroma green.

### Step 3 — Generate 2× `3×2` 2K Native RGBA Sheets in Two Separate Clean Chats
Generate via signed-in Gemini Web (`Авто` / `Створити зображення`, `16:9` → `~2720×1530` Native RGBA) or NB3 image generator:
1. **Chat 1 (clean new chat) → `Stride A` (`F00–F05`, NEAR right leg leading):** explicitly prompt **FULL DYNAMIC RUN CYCLE (NOT A WALK)**, `~26°` forward torso lean, high horizontal rear shin kick, airborne `Flight A`, and clean arm/weapon carry lock. Save full-size PNG to `raw/run_stride_a_6.png`.
2. **Chat 2 (brand-new clean chat — NEVER reuse Stride A's chat!) → `Stride B` (`F06–F11`, FAR left leg leading):** reusing Stride A's chat causes the model to clone Stride A's leg depth. Explicitly describe `BLUE = FAR darker background` vs `GREEN = NEAR brighter foreground overlapping IN FRONT` depth crossover on `09 FAR Passing` and `10–12`. Save full-size PNG to `raw/run_stride_b_6.png`.
3. Verify both raw PNGs are genuine `RGBA` with transparent background (`alpha == 0` >= 20%), `6` clean separated cells, `0` edge clipping, and `raw_head_to_bottom >= 430 px` (Downscale-Only rule: final `scale <= 0.80×`).

- **Done when:** both 2K RGBA sheets pass alpha/cell/scale checks and visual inspection (`read_file`) with 1:1 fighter identity and dynamic running silhouette.

### Step 4 — Verify True `NEAR/FAR` Crossover (`legs_ab_zoom.png`)
Cut both sheets cleanly into 12 frames (premultiplied alpha resize + edge decontamination) and render a 2-row zoomed leg comparison (`legs_ab_zoom.png`, row 1 = `F00–F05`, row 2 = `F06–F11`):
- Inspect Column 3 (`03 NEAR Passing` vs `09 FAR Passing`) and Column 4 (`04 NEAR Push-Off` vs `10 FAR Push-Off`) via `read_file`:
  - `03 NEAR Passing`: straight standing right leg (`NEAR`) overlaps **in front of** the tucked bent left leg (`FAR`).
  - `09 FAR Passing`: bent swinging right leg (`NEAR`) overlaps **in front of** the straight standing left leg (`FAR`).
- If Stride B mirrors Stride A's overlap instead of crossing in front, **reject and regenerate Stride B in a fresh chat**.

- **Done when:** `legs_ab_zoom.png` and per-stride QA strips (on dark `#1A1B20` + checkerboard backdrops) are visually verified and show true 2-step alternation.

### Step 5 — Pack Staging with `4/2` Physics & Parabolic `head_y` Arc
Pack **exclusively** into a staging directory outside `public/` (never overwrite `public/sprites/` before owner approval):
- **Single-pass LANCZOS downscale** directly from raw 2K crops (`max_scale <= 0.80×`; for 1–2 defective cells use `2×1` or `1×1` HD bounded repair, never cramped `3×1`).
- **4/2 grounded/airborne physics + Disney squash/stretch** (scaled to the fighter's idle standing height `H_idle`, see [`references/biomechanics-table.md`](references/biomechanics-table.md)):
  - Contact/Down/Passing: `clearance = 0 px`; Push-Off/Flight/Pre-Contact: positive clearance (`+5 / +14 / +6` px baseline, scaled proportionally to `H_idle`).
  - Parabolic `head_y` wave: lowest on `Down`, smoothly rising through `Passing` → `Push-Off` → **highest apex on `Flight`** → descending on `Pre-Contact` → `Contact`.
- **Horizontal lock (`head_cx`):** align `ox = -head_cx` (median X of opaque pixels in top `2%..22%` band) for `0 px` horizontal jitter and symmetric left/right facing flip.
- **Cadence (60 Hz sim):** `step = 3` sim ticks per frame, `ticks = 36` (`12` unique frames → 20 FPS cycle) synchronized to the fighter's actual horizontal run speed in `public/js/sim/data.js`.
- **Hard numeric asserts:** `unique_crops == 12/12`, `max_scale <= 0.80`, `max_head_y_delta <= 5 px`, `green_halo == 0`, `magenta_halo == 0`, `clipped == 0`.

- **Done when:** staging atlas, metadata JSON, and game-scale QA contact strip pass every numeric gate.

### Step 6 — 60 FPS Comparison Video, Browser Review & Owner Approval Gate
1. Render a side-by-side 60 FPS comparison video (`h264`, `1280×720`, `yuv420p`, `60/1` fps) comparing live vs staging at real speed (`1.0×`) and slow-motion (`0.35×`/`0.5×`) with scrolling ground at the fighter's real movement speed.
2. Verify video with `ffprobe` and extract at least 3 sample frames (`Down`, `Flight`, `FAR Passing`), inspecting them plus the game-scale strip via `read_file`.
3. Present the QA sheet, pose guide, and MP4 link to the owner and **wait for explicit approval** before promoting into `public/sprites/` and updating `public/js/render/`.
4. After promotion: run `npm test` (`node --test "tests/*.test.js"`), launch `npm start`, verify in a real browser (both facing directions, character select + arena, console without errors, deterministic lockstep intact).
