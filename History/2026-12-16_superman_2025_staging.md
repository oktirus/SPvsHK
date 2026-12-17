# 2026-12-16 — Staging 60-позного 2D-сету Супермен 2025 (`run-biomechanics` + `nb3-sprite-pipeline`)

## Виконані кроки
1. **Майстер-концепт:** згенеровано та очищено `docs/superman-2025-concept.png` (`864×1152` Native RGBA, `0` гало / `0` пилу / `0` зайвих островів / `0` обрізів) за 7 референсами Супермена 2025 (Девід Коренсвет / DC Studios) із точним збігом comic-inked cel-shaded стилю й західного освітлення до `docs/hancock-street-concept.png`.
2. **Біомеханіка бігу (`run-biomechanics`):**
   - Згенеровано обидва `3×2` гайди `docs/Superman2025Staging/guide_superman_2025_stride_a_3x2.png` та `guide_superman_2025_stride_b_3x2.png` (`--weapon unarmed --bulk 1.03`).
   - У двох окремих чистих сесіях згенеровано `run_stride_a_6.png` (`F00–F05`) та `run_stride_b_6.png` (`F06–F11`). На збільшеному QA `legs_ab_zoom.jpg` підтверджено чесне перехрестя ніг `03 NEAR Passing` vs `09 FAR Passing` і `04` vs `10` із першої спроби.
3. **Повний 60-позний набір (`docs/Superman2025Staging/raw/`, 8 Native RGBA аркушів):**
   - `run_stride_a_6.png` (6), `run_stride_b_6.png` (6), `walk_combat_8.png` (8 — вертикальна бойова хода вперед/назад), `idle_block_crouch_8.png` (8), `jump_dash_hit_8.png` (8 — прямий стрибок без перекручування), `combat_strikes_8.png` (8), `specials_8.png` (8 — `heat_vision`, `freeze_breath`, `supersonic_flight`, `zenith_rise`, `meteor_dive`, `roundhouse_kick`, `crouch_jab`, `air_punch`), `transitions_8.png` (8 — `krypton_strike`, `grab_throw`, `windup_kick`, `windup_hook`, `hit_low`, `air_hit`, `getup_rise`, `dizzy`, розділено 2D BFS без торкань).
4. **Пакування та QA (`docs/Superman2025Staging/build_staging.py`):**
   - Staging-атлас: `docs/Superman2025Staging/staging/superman-2025-spritesheet.png` (`2880×1728`, `10×6`, `288×288` 1:1, `H_IDLE=230 px`, `2 810 308` байт) + `superman-2025-spritesheet.json`.
   - Усі числові гейти **PASS**: `max_scale_4x2 = 0.7099× <= 0.80×`, `max_head_y_delta = 0 px`, `green_halo = 0`, `magenta_halo = 0`, `low_dust = 0`, `stray_islands = 0`, `clipped_frames = 0`.
   - Присід (`crouch_hold = 36.0u`, `crouch_block = 35.0u`, `crouch_jab = 36.0u`) суворо `<= CHARS[0].ch (36u)`.
   - Усі 17 прийомів `CHARS[0].moves` мають власні пози з вирівняними опорами `reach_u` під хітбокси.
   - Спроєктовано вибірковий P2-реколор **Solar Black Suit** (обсидіаново-чорний костюм зі 100% збереженням шкіри, червоного плаща/чобіт і золотого пояса).
5. **60 FPS відео-шоукейс (`ffprobe` PASS):**
   - `docs/Superman2025Staging/preview/superman_2025_showcase_60fps.mp4` (`h264`, `1280×720`, `yuv420p`, `60/1` fps, `15.33 с`, `920` кадрів).
   - **Посилення ходи вперед/назад (`build_walk_combat_guide.py`):** створено багаторазовий `4×2` біомеханічний манекен-гайд бойової ходи вперед і відступу назад (`.agents/skills/run-biomechanics/scripts/build_walk_combat_guide.py`) і перегенеровано `walk_combat_8.png` — тепер і вперед (`157 → 97 → 158 → 94 px`, різниця ніг `84–86%`), і назад (`159 → 99 → 167 → 95 px`, різниця ніг зросла з `36%` до `79–85%`) мають чесне чергування широкого кроку й вузького NEAR/FAR перенесення ноги. Візуально перевірено `walk_fwd_vs_back_zoom_v2.jpg`, `all_60_and_p2_qa.jpg`, `run_80px_gamescale_qa.jpg` та 3 кадри відео (`Down`, `Flight`, `FAR Passing`).
6. **`public/sprites/` не змінювався** — очікує явного схвалення власника перед інтеграцією та деплоєм.
