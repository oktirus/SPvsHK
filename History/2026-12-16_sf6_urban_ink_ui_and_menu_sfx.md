# 2026-12-16 · Плавний 1080p UI/UX «Street Fighter 6 Urban Street Ink», HD-портрети, лічильник комбо, звук стрибка №4 і аудит фаталіті

## Що зроблено

1. **Звук підскоку (Варіант 4) і MK × SF звуки меню:**
   - `docs/JumpVariantsStaging/jump_4_cape.mp3` → `public/audio/sfx/jump.mp3`.
   - `docs/MenuSfxStaging/ui_2.mp3` → `public/audio/sfx/ui.mp3`, `ok_1.mp3` → `public/audio/sfx/ok.mp3`; у `public/js/main.js` додано `sfx('ui')` при наведенні й `sfx('ok')` при підтвердженні.

2. **Окремі HD SF6 Urban Street Ink портрети для останніх двох бійців:**
   - Згенеровано 1024×1024 Native RGBA портрети у стилі трикутників `[Image #2]`:
     - `docs/UiMockupsStaging/portrait_superman_2025_sf6.png` (**Супермен 2025**, дивиться праворуч)
     - `docs/UiMockupsStaging/portrait_hancock_street_sf6.png` (**Хенкок 4**, дивиться ліворуч)
   - Перезібрано атлас `public/sprites/portraits.png` у роздільності `2304×256` (`256×256` на слот `ROSTER[0..8]`).

3. **Гладкий Full HD 1920×1080 UI/UX *Street Fighter 6 Urban Street Ink* + лічильник комбо:**
   - У `public/style.css`: прибрано `image-rendering: pixelated` з `#game`, оновлено картки меню на напівпрозоре матове скло (`backdrop-filter: blur(14px)`, радіальні неонові акценти ціан/маджента, м'які округлі рамки).
   - У `public/js/render/renderer.js`: основне полотно піднято до `1920×1080` (`SCALE = 6`, логічний HUD у `1.5×` з `imageSmoothingQuality = 'high'`), реалізовано гострокутні трикутні портретні щити з патьоками фарби та виходом голови за верхній край, чорнильну підкладку за шкалами HP/іменами, 5-сегментні шкали `DRIVE`, лічильник комбо (`COMBO ×N` / `МАКС ×N` під шкалами + великий графіті-бейдж `N УДАРИ` при серіях), центральний трафаретний таймер `99` з червоним мазком і нижню панель підказок.

4. **Аудит фаталіті для Супермена 2025 та Хенкока 4 (read-only аналіз):**
   - Зафіксовано 4 конкретні дефекти синхронізації у `renderer.js`, `superman-2025-atlas.js` та `hancock-street-atlas.js` (передусім падіння жертви в горизонтальний нокдаун `27` посеред лазерного/орбітального добивання та ігнорування `variant 1/2` у `streetHancockFrame`).

## Верифікація
- `npm test` — **77/77 PASS**; `python -B .codex/hooks/tests/test_spvshk_hooks.py -v` — **6/6 PASS**.
- Playwright (`http://localhost:8088/`, `1920×1080`) — `0` помилок і `0` попереджень консолі; живий локальний сервер працює на `http://localhost:8088/`.
