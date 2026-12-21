# 2026-12-20 — Інтеграція безшовного 432×432 HD LBS idle-рогу Супермена 2025

## Що зроблено
- Реалізовано та підключено у реальний рендер **безшовний 432×432 HD LBS-ріг спокійної стійки Супермена 2025** (`71 KB` сумарно, lossless WebP):
  - `public/sprites/superman-2025-idle-body.webp` (`54 KB`) — цільне тіло без плаща (`1024×1024` Native RGBA → чистий downscale `0.4238×`);
  - `public/sprites/superman-2025-idle-cape.webp` (`15 KB`) — цільний плащ із запасом прихованої спини (`>16 px`);
  - `public/sprites/superman-2025-idle-mantle.webp` (`2 KB`) — комір плаща на плечах;
  - `public/js/render/superman-idle-rig.js` — Canvas 2D LBS-деформація (`10×14` тіло, `7×10` плащ, `4×2` комір, мікро-напуск `0.45 px`, перефарбування P2 Solar Black Suit, детерміноване 3-фазне моргання кожні ~`3.5..5.5 с`, незалежні цикли: дихання `144`, плащ `108/76`, перенесення ваги `240`, корекція захисту ~`8 с`).
- Підключено в `public/js/render/renderer.js`:
  - асинхронне завантаження з безпечним fallback на базовий `#12`;
  - композитинг `sm25-idle` у `pendingDrawFighters` із точним базовим зміщенням `+3 px` під `SCALE=6` (ідентичним `SPR_OY + 2 - ANCHOR_Y` при `DETAIL=4`);
  - миттєве переривання на `0`-му кадрі при `walk`, `block`, `atk`, `jump`, приземленні (`prevSt?.landed && f.t < 5`), гальмуванні (`smBrake > 4 && f.t < 7`), `fin`, `sil` або `dissolve`;
  - підтримка відображень у калюжах (`drawPuddleReflections`) із розділенням `lastScratchAlt` для mirror-матчу P1 vs P2;
  - збереження теплого західного контрового світла на арені даху.

## Знайдений і виправлений баг під час живої перевірки
- У першому живому скріншоті Chromium (`lbs_live_crop_superman.png`) виявлено горизонтальне розшарування трикутників `drawTri`: формула вільних членів `e, f` афінної матриці мала протилежний знак відносно `m11..m22`.
- Виправлено на точну формулу `e = dx0 - m11 * sx0 - m21 * sy0`, `f = dy0 - m12 * sx0 - m22 * sy0`; додатково обмежено `drawImage` локальним прямокутником трикутника й закешовано `Float32Array` буфери сітки (`rig.gridCache`).

## Верифікація
- **Автотести:**
  - `npm test` — **122/122 PASS** (`14.2 s`);
  - `python -B .codex/hooks/tests/test_spvshk_hooks.py -v` — **6/6 OK**;
  - `git diff --check` — `exit 0` (лише попередження LF/CRLF).
- **Живий Chromium (Playwright, `1920×1080`, `1280×720`, `390×844`):**
  - `superman-2025-idle-{body,cape,mantle}.webp` — усі **HTTP 200**, `consoleErrors: []`, `pageErrors: []`, `overflowX: false`;
  - **`idleMotion` (10 знімків через `150 мс`):** `uniqueCanvasFrames: 10/10`, **`bootYSpreadPx: 0 px`** (`975` на всіх 10 кадрах);
  - **Переходи (`bootY`):** `stand = 975`, `block = 975`, `walk = 975`, `afterLand = 975` (`0 px` стрибка); `jab` (`st: "atk", mv: "z_p", t: 5`) та `jump` (`y: 30.7`) переривають стійку миттєво;
  - **Мікро-бенчмарк самого `drawSupermanIdleRig()` (`60` кадрів у offscreen `432×432`, CPU):** `avg = 2.64 ms`, `p50 = 2.60 ms`, `p95 = 3.20 ms`, `max = 4.80 ms` (~16% бюджету `16.67 ms` для 60 FPS).
  - **30-секундний `rAF` у headless SwiftShader (`1920×1080` без GPU):** `264` кадри, `avgFps = 8.79`, `p50 = 116.7 ms` (обмеження софтверного композитингу 4K фону + `1920×1080` canvas у SwiftShader; на апаратному GPU плавність 60 Гц потребує ручної перевірки користувачем).
- **Візуальний огляд скріншотів:**
  - `lbs_live_crop_superman.png` — 0 швів, 0 розривів, чіткі двотонові тіні під кожним чоботом, чистий плащ;
  - `lbs_live_p2_mirror.png` — коректний P2 Solar Black Suit, коректні віддзеркалення обох героїв у калюжах;
  - `lbs_live_1280x720.png`, `lbs_live_mobile_390x844.png` — чиста верстка, `«УЛЬТРА!»` без накладення, Xbox-тачпад не перекриває бій.

## Реальні піксельні метрики staging LBS-демо (`docs/Superman2025Staging/idle_rig/lbs_measured_metrics.json`, 720 кадрів)
- `rear_boot_drift_x_px = 0.0`, `rear_boot_drift_y_px = 0.0`, `front_boot_drift_x_px = 0.0`, `front_boot_drift_y_px = 0.0`
- `belt_shift_x_px = 4.66`, `belt_shift_y_px = 3.425`
- `head_range_y_px = 1.683`
- `rear_fist_range_y_px = 5.232` (`max_step = 0.342 px`), `front_fist_range_y_px = 7.289` (`max_step = 0.872 px`)
- `cape_left_range_x_px = 7.897`
- `blink_ticks_closed = [122, 123, 124, 377, 378, 379, 612, 613, 614]`

## Що НЕ зроблено / очікує рішення
- Зміни локальні (не закомічено, не запушено, не задеплоєно на `oracle-hub`, GitHub Issues `#13` і `#16` не закрито).
- Не перевірено вживу на апаратному GPU (лише headless SwiftShader).
- За бажанням — аналогічний LBS idle-ріг можна зробити для Хенкока, а після підтвердження закрити `#16` (незалежний анімований плащ).
