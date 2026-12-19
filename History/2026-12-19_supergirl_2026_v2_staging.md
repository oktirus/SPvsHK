# Протокол 2026-12-19 — Staging 60-позного 2D-сету Супергьорл 2026 (`run-biomechanics` + `nb3-sprite-pipeline`)

## Виконані кроки
1. **Манекен-гайди (`docs/Supergirl2026V2Staging/`, `--bulk 0.92`):**
   - `guide_supergirl_2026_stride_a_3x2.png` (`F00–F05`, `NEAR` веде)
   - `guide_supergirl_2026_stride_b_3x2.png` (`F06–F11`, `FAR` веде)
   - `guide_supergirl_2026_walk_4x2.png` (`4×2` бойова хода вперед/назад)
2. **Генерація 8 сирих аркушів (`docs/Supergirl2026V2Staging/raw/`, 2K `2720×1530` Native RGBA):**
   - Через тижневий ліміт `image-generator` API (`HTTP 429 RESOURCE_EXHAUSTED`, скидання через `~167h46m`) генерацію проведено за основним маршрутом `run-biomechanics` — у 8 окремих чистих чатах **Gemini Web 2K `16:9` Native RGBA** (скрипти `submit_gemini_sheets.ps1`, `save_gemini_sheets.ps1`) на базі нового [docs/supergirl-concept.png](file:///E:/файли/Робота/Game/SPvsHK/docs/supergirl-concept.png).
   - На `run_stride_b_6` прибрано фразу `"bare upper thigh"` (видавала помилку фільтра Gemini) і перезапущено у свіжому ізольованому чаті (`57fa5a24c27f9f07`).
   - Усі `8/8` аркушів (`run_stride_a_6`, `run_stride_b_6`, `idle_block_crouch_8`, `jump_dash_hit_8`, `combat_strikes_8`, `walk_combat_8`, `specials_8`, `transitions_8`) мають `2720×1530 mode=RGBA`, `clipped=0`.
3. **Пакування та числові QA-гейти (`docs/Supergirl2026V2Staging/build_staging.py`):**
   - Staging-атлас: [supergirl-2026-spritesheet.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Supergirl2026V2Staging/staging/supergirl-2026-spritesheet.png) (`2880×1728`, `10×6`, `288×288` 1:1, `H_IDLE=218 px`, `2 489 581` байт) + `supergirl-2026-spritesheet.json`.
   - Усі асерти **PASS**: `max_scale_4x2 = 0.355×`, `max_scale_run = 0.4897×` (`<= 0.80×`), `total_green_halo = 0`, `total_magenta_halo = 0`, `total_low_dust = 0`, `total_stray_islands = 0`, `clipped_frames = 0`, `max_head_y_delta = 0 px`, парабола `run_head_ys = [-213, -202, -210, -216, -222, -216] × 2`.
   - `crouch_hold`, `crouch_block`, `crouch_jab` строго `<= 136 px` (`34.0u = CHARS[2].ch`).
   - Примітка для інтеграції: `34 steel_hook` має `reach_u = 25u` (проти `sg_h` `33u`) — за потреби легко підсунути `ox` в адаптері.
   - Вибірковий P2-реколор **Midnight Suit** (обсидіаново-графітовий костюм зі збереженням шкіри, волосся, золотого пояса/V-канту та бордового плаща/спідниці/чобіт).
4. **Візуальна верифікація та відео:**
   - [legs_ab_zoom.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Supergirl2026V2Staging/preview/legs_ab_zoom.png) — чесне перекриття `03 NEAR Passing` vs `09 FAR Passing` і `04` vs `10`.
   - [all_60_and_p2_qa.jpg](file:///E:/файли/Робота/Game/SPvsHK/docs/Supergirl2026V2Staging/preview/all_60_and_p2_qa.jpg) та [run_80px_gamescale_qa.jpg](file:///E:/файли/Робота/Game/SPvsHK/docs/Supergirl2026V2Staging/preview/run_80px_gamescale_qa.jpg) — оглянуто, без артефактів і з високою схожістю Міллі Алкок.
   - [supergirl_2026_showcase_60fps.mp4](file:///E:/файли/Робота/Game/SPvsHK/docs/Supergirl2026V2Staging/preview/supergirl_2026_showcase_60fps.mp4): `ffprobe` → `h264`, `1280×720`, `yuv420p`, `60/1` fps, `15.33 с` (`920` кадрів, `2 571 919` байт); 3 кадри (`sample_mp4_down.jpg`, `sample_mp4_flight.jpg`, `sample_mp4_far_passing.jpg`) перевірено.
5. **`public/sprites/` не змінювався** — чекає схвалення власника перед інтеграцією `supergirl-2026-atlas.js` у `ROSTER[2]`.
6. **HD-пакування (Варіант 2 + Варіант 3, `build_staging_hd.py`):**
   - Перепаковано ті самі 2K-сирці у `8×8` сітку `432×432` (**`3456×3456`** `<= 4096` GPU limit), **`H_IDLE = 327 px`** (`1:1` під `1920×1080`), м’яка альфа AA (`alpha_cutoff = 6 → 4`, нейтралізація green/magenta до `a <= 200`).
   - Результат: [supergirl-2026-hd.webp](file:///E:/файли/Робота/Game/SPvsHK/docs/Supergirl2026V2Staging/staging_hd/supergirl-2026-hd.webp) (**`1 414 326` байт = `1.35 МБ`**, на **43% менше**, ніж `2.49 МБ` PNG!).
   - Усі QA-гейти **PASS**: `max_scale_4x2 = 0.5326×`, `max_scale_run = 0.7358×`, `green_halo = 0`, `magenta_halo = 0`, `stray_dust = 0`, `stray_islands = 0`, `clipped = 0`, `max_head_y_delta = 0 px`.
   - Візуальне порівняння [before_after_dizzy_and_idle.jpg](file:///E:/файли/Робота/Game/SPvsHK/docs/Supergirl2026V2Staging/preview_hd/before_after_dizzy_and_idle.jpg) та нове 60 FPS відео [supergirl_2026_hd_showcase_60fps.mp4](file:///E:/файли/Робота/Game/SPvsHK/docs/Supergirl2026V2Staging/preview_hd/supergirl_2026_hd_showcase_60fps.mp4) (`ffprobe`: `h264`, `1280×720`, `yuv420p`, `60/1` fps, `10.67 с`, `1 887 354` байт) перевірено; 3 витягнуті кадри (`dizzy`, `flight`, `far_passing`) без піксельних сходинок.
