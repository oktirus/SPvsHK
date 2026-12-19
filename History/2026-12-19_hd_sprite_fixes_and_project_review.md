# 2026-12-19 — Виправлення HD-спрайтів (Supergirl 2026 + Mary Embrey) та рев’ю проєкту SPvsHK

## 1. Виконані виправлення аудитних зауважень

1. **Fix 1 — `head_cx` X-lock (`L=2` clamping) на обох HD-атласах:**
   - В обох `build_staging_hd.py` введено per-pose `anchor` (`apx=264` для `run_00..11`, `apx=196` для широких випадів/ударів, `apx=216` за замовчуванням), а також оновлено перерахунок прев’ю з `poses_index[name]["anchor"]`.
   - **Результат:** `SUPERGIRL_CLAMPED: 0 []` (було 12/12 `run_00..11`), `MARY_CLAMPED: 0 []` (було 4: `#00, #01, #04, #05`).

2. **Fix 2 — Оновлення `public/sprites/portraits.png` (`1024×256` RGBA):**
   - Бекап старого файлу: `docs/Supergirl2026V2Staging/portraits_before_20261219.png`.
   - Слоти 0–1 (Супермен, Хенкок) збережено, слоти 2–3 перезібрано з затверджених 2K-концептів `docs/supergirl-concept.png` та `docs/mary-concept.png`. Візуально перевірено на `portraits_4_updated_qa.png`.

3. **Fix 3 — Вирівнювання `reach_u` та `foot_cx` для `victory` і `dizzy`:**
   - Розширено `ox`-clamp у `build_staging_hd.py` до `[-48, +80]`, переведено `victory` (#35) і `dizzy` (#59) на `foot_cx`.
   - **Supergirl 2026 HD:** `steel_hook` `25.2u → 30.5u` (ціль `33.0u`), `roundhouse_kick` `31.0u`, `victory` (`R8.3 / L22.3`), `dizzy` (`R16.0 / L8.8`).
   - **Mary Embrey HD:** `angry_hook` `27.8u → 33.0u` (точно), `parry_counter` `35.0u` (ціль `35.0u`, проти `m_parry_atk` `38.0u`), `wall_shove` `33.0u`, `front_kick` / `roundhouse_kick` `34.0u`, `victory` (`R11.5 / L14.5`), `dizzy` (`R18.0 / L10.8`).

4. **Fix 5 — Мері Ембрі `run_stride_b_6` (нахил корпусу ~26°):**
   - Збережено старий аркуш як `docs/Mary2KV2Staging/raw/run_stride_b_6_v1.png`, промоутнуто `run_stride_b_6_v2.png` (`2720×1530` Native RGBA, Gemini Web `Гелій`) → `run_stride_b_6.png`.
   - `F02 vs F08`: `dw=-52 px → -1 px`; `F01 vs F07`: `dw=-98 px → +62 px` (через сильний спортивний нахил `08` та хвіст кардигана на `01`). `09 FAR Passing` перехрестя ніг чисте (`legs_ab_zoom.png`).

5. **Fix 6 — Колірні правки Мері Ембрі:**
   - `decontaminate_soft`: нейтралізовано непрозорі м’ятно-блакитні відблиски на кісточках (`138°..192°`, `s>=0.22`, `v>=0.35`). Перевірка на вибірці idle + walk_fwd + walk_back: **`MARY_MINT_OPAQUE_SAMPLE: 0`**.
   - `recolor_p2_wine`: виключено синюваті джинси (`b - r > 6`). Візуально перевірено в `all_60_and_p2_qa.jpg` — кардиган бордовий, джинси лишаються темно-синім графітом, шкіра/волосся/прикраси збережені.

6. **Fix 4 — Мері Ембрі `walk_combat_8_v2` (відкладено через ліміт Gemini Web):**
   - Повторна відправка у старому чаті `170321e61198174b` і у свіжому чаті `Гелій` (`dc825dc9a24e7eef`) повернула `image generation tool calls are unavailable in this turn`.
   - Наявний `walk_combat_8.png` залишено без змін (чистий контур і пропорції; `wide0` і `wide2` у `walk_fwd` візуально схожі, на відміну від виразно відмінного `walk_back_2`).

## 2. Підсумкові параметри перезібраних HD-атласів (staging, поза `public/`)
- **Supergirl 2026 HD** (`docs/Supergirl2026V2Staging/staging_hd/supergirl-2026-hd.webp`): `3456×3456`, **`1.35 MB`**, `max_scale_4x2=0.5326×`, `max_scale_run=0.7358×`, `0` гало/пилу/островів/обрізів/клампів, `dHeadY=0 px`.
- **Mary Embrey HD** (`docs/Mary2KV2Staging/staging_hd/mary-embrey-hd.webp`): `3456×3456`, **`1.16 MB`**, `max_scale_4x2=0.5258×`, `max_scale_run=0.7506×`, `0` гало/пилу/островів/обрізів/клампів, `dHeadY=0 px`, `mary-fatality-truck.webp` (`139 924` B).

## 3. Верифікація
- `npm test` — **117/117 PASS** (`11.37 s`).
- `python -B .codex/hooks/tests/test_spvshk_hooks.py -v` — **6/6 PASS** (`0.698 s`).
- Детермінованість `public/js/sim/`: `git grep` не знайшов жодного забороненого виклику (`Math.random`, `Math.sin/cos/tan/atan2/hypot`, `Date.now`, `new Date`, `performance.now`, `window`, `document`).

## 4. Ключові знахідки рев’ю проєкту
- **P1 — ~`11.3 MB` невикористаних legacy-спрайтів у `public/sprites/`** (`22.7 MB` весь `public/`): `superman-rig-*.webp`/`json`, `superman-ideogram.png`, `superman-qwen.png`, `hancock-2*.png`, `hancock-java-*`.
- **P1 — Логіка `ch % 2` замість 4 незалежних героїв**: `server.js:105`, `public/js/render/renderer.js:1022`, `public/js/render/rig.js:171`, `public/js/audio.js:454`.
- **P1 — Нові HD-бійці ще не інтегровані у `public/`**: `ROSTER[2]` (Супергьорл) і `ROSTER[3]` (Мері Ембрі) досі `atlas: null`; `renderer.js:1235` для `variant === 0` Мері показує процедурну «Бетономішалку» замість `mary-fatality-truck.webp`.
- **P2 — Контракт адаптера HD 1:1**: майбутній рендерер для Supergirl/Mary має читати per-pose `anchor: [apx, apy]` із JSON (не константу `216`) та прив’язати `sg_k2` до `#54 windup_kick`.
- **P2 — Апскейл Супермена й Хенкока**: `superman-2025.png` (`2.64 MB`) та `hancock-street.png` (`2.42 MB`) досі зібрані з `1344×756` (для 1080p HD потрібні 2K-вихідники або окреме рішення).
- **P3 — Гігієна репозиторію**: 22 змінені + 26 невідстежуваних файлів (зокрема `.agents/skills/nb3-sprite-pipeline/scripts/__pycache__/chroma_sheet_cutout.cpython-312.pyc`).
