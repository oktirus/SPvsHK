# 2026-12-15 — Street Hancock 2D Sprite Set (Staging Ready, 12f Split-Row NEAR/FAR)

## Контекст
На основі затвердженого концепт-арту `docs/hancock-street-concept.png` (`864×1152` Native RGBA) створено повний staging-сет спрайтів рухів і бойових поз **Street Hancock** строго за скілами `run-biomechanics`, `nb3-sprite-pipeline` і стандартом `docs/RUN_LOCOMOTION_STANDARD.md`.

## Виконані етапи
1. **12-фазні біомеханічні гайди:** згенеровано через `build_run_biomechanics_guides.py --weapon unarmed --bulk 1.05` (`guide_hancock_street_stride_a_3x2.png`, `guide_hancock_street_stride_b_3x2.png`), візуально перевірено.
2. **Генерація 2K Native RGBA аркушів у чистих окремих сесіях:**
   - `raw/run_stride_a_6.png` (`3×2`, `F00–F05` NEAR lead) — PASS з 1-ї спроби.
   - `raw/run_stride_b_6.png` → **відхилено після `legs_ab_zoom.png`** (2-й ряд `10–12` дзеркалив глибину кишені шортів). Перегенеровано у новій чистій сесії як `raw/run_stride_b_6_v2.png` — **PASS** (12/12 істинне чергування NEAR/FAR з перехрестям на `03 NEAR Passing` і `09 FAR Passing`).
   - `raw/idle_block_crouch_8.png` (`4×2`: 4 кадри `idle`, `block`, `crouch_enter`, `crouch_hold`, `crouch_block`) — PASS.
   - `raw/jump_dash_hit_8.png` (`4×2`: `jump_rise`, `jump_apex`, `jump_fall`, `land_squat`, `dash_fwd`, `dash_back`, `hit_recoil`, `knockdown`) — PASS.
   - `raw/combat_strikes_8.png` (`4×2`: `jab`, `cross`, `uppercut`, `high_kick`, `low_sweep`, `air_kick`, `ground_slam`, `victory`) — PASS.
3. **Пакування staging (`docs/HancockStreetStaging/staging/`, без змін у `public/`):**
   - `hancock-street-spritesheet.png` (`1344×1344`, сітка `6×6` комірок `224×224`, 36 унікальних поз, півот `[112, 208]`) + `hancock-street-spritesheet.json`.
   - `hancock_street_2d.json` + 19 окремих PNG-стріпів (включно з 12-кадровим `hancock_street_run.png`, `step=3, ticks=36`, фізика `4/2`, Disney squash/stretch, `head_cx` X-lock).
4. **QA та 60 FPS відео (`docs/HancockStreetStaging/preview/`):**
   - `legs_ab_zoom.png`, `run_12frames_qa.png`, `run_80px_gamescale_qa.png`, `all_36_poses_qa.png`.
   - `hancock_street_showcase_60fps.mp4` (`h264`, `1280×720`, `yuv420p`, `60/1` fps, `12.17 с`) + 3 перевірені контрольні кадри (`sample_mp4_down.png`, `sample_mp4_flight.png`, `sample_mp4_far_passing.png`).

## Числові гейти (100% PASS)
- `total_poses = 36/36`, `unique_run_crops = 12/12`
- `max_scale = 0.7018× <= 0.80×` (Downscale-Only)
- `max_head_y_delta = 0 px <= 5 px` (`run_head_ys = [-156, -149, -155, -159, -163, -159] × 2`)
- `green_halo = 0`, `magenta_halo = 0`, `low_dust = 0`, `stray_islands = 0`, `clipped_frames = 0`

## Наступний крок (після схвалення власника)
Промоут у `public/sprites/`, додавання слота `Хенкок (Вуличний)` у `public/js/render/` + `public/js/sim/data.js` (`ROSTER`, збереження спільного `ch: 1`), `npm test` і браузерна перевірка.
