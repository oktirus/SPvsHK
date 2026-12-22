# 2026-12-22 — Супергьорл 2026 HD Хвиля 1: `SG26_EYES` + гладкі HD VFX + 3 aftermath

## Що змінено

### 1. Виміряні координати зіниць, губ і кінцівок (`public/js/render/supergirl-2026-atlas.js` + `tests/supergirl-eyes.test.js`)
- **`SG26_EYES`** (`1u = 6 px`, `anchor = [216, 408]`):
  - `#44 heat_vision`: `{ xL: 1.67, xR: 3.83, y: 48.67 }` (раніше `46.0u` — лазер бив із рота/підборіддя!).
  - `#47 hover`: `{ xL: 2.67, xR: 5.00, y: 59.50 }`.
- **`SG26_MOUTH`**: `#45 hurricane_breath`: `{ x: 4.00, y: 45.67 }`.
- **`SG26_LIMBS` + `sg26StrikePoint`** — усі 13 ударних поз (`#34 steel_hook` виправлено з ноги на реальний кулак `[28.7, 38.5]`).
- Додано автотест [tests/supergirl-eyes.test.js](file:///E:/файли/Робота/Game/SPvsHK/tests/supergirl-eyes.test.js) (перевірка реальних RGBA-пікселів `supergirl-2026-hd.webp`).

### 2. Заміна всіх піксельних VFX Супергьорл на гладкі HD (`public/js/render/renderer.js`)
- **`hd_wind_funnel`** — гладкий спіральний HD-вихор із м'яким верхнім затуханням (для `sg_wind` касту й снаряду + висока воронка `h: 250` у `fin2` «Ураган і зріз», без піксельних конфеті `storm_vortex`).
- **`hd_plasma_burst`** — гладкий криптоніанський плазмовий вибух (замість піксельного `plasma_blast` у `fin0`).
- **`hd_supernova_blast`** — гладкий вибух «Наднової спалаху» з короною й променями (замість піксельного `big_explosion` у `fin1`).
- **`hd_solar_flare`** — радіальний золотий спалах від грудей і піднятих рук `#48` (для `sg_flare` і Ультра «Сонячна буря»).
- **`hd_warp_streak`** — гладкий золотисто-блакитний шлейф швидкості (замість зигзагоподібної блискавки з неба у `sg_cross`).
- **`sg_beam` (`airbeam`)** — гладкий подвійний HD-лазер `pendingHdBeams` строго з `SG26_EYES[44]` у ціль.
- **`sg_hover`** — антигравітаційне кільце під чоботами (без горизонтальних смуг поперек спідниці).
- **«Криптоніанська карусель» (`grab_vic`)** — нахил і підйом жертви у польоті (`rot = -f.face * (0.48 + p * 0.95)`).
- **Контурні `aura`** (`EX`/`Drive`/`Ultra`), **західне контрове світло** на даху (`S.arena === 0`), посилений `bstun` (`3.2u`), динамічне лазерне освітлення для `sg_beam`/`fin0`/`fin2`, та **3 унікальні `st.hd` aftermath** після фаталіті (`fin0`/`fin1`/`fin2`).
- **`public/js/sim/` не змінювався.**

## Верифікація
- Виправлено зайву `}` у `renderer.js:452` (`node --check` — `SYNTAX OK`).
- **`npm test`**: **124/124 PASS** (`12.3 с`, включно з новим `supergirl-eyes.test.js`).
- **`npm run test:hooks`**: **6/6 OK**.
- **`git diff --check`**: exit `0`.
- **Живий Playwright Chromium (`1920×1080`, `errs: []`)**: перевірено `01_wind_proj.png`, `02_beam_air.png`, `03_hover.png`, `04_cross.png`, `05_flare.png`, `06_grab_carousel.png`, `07_ultra_air.png`, `08_fin0_laser.png`, `09_fin0_blast.png`, `10_fin1_blast.png`, `11_fin1_post.png`, `12_fin2_vortex_v2.png`, `13_fin2_laser_v2.png`.
- Усі зміни локальні (не закомічено, не запушено, не задеплоєно).

## Що лишилося опціональним (Хвиля 2 — новий арт)
- 5 нових HD `432×432` поз (`8×8 → 8×9`): `#60 block_impact`, `#61 brake_stop`, `#62 win_krypton`, `#63 win_nova`, `#64 win_hurricane`.
- Перезйомка фінального відео Супергьорл після схвалення.
