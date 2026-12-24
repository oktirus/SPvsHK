# Протокол: Issues #13 та #16 — Супермен 2025 HD WebP (92 пози) та гібридний фізичний підшар плаща

- **Дата:** `2026-12-22` (`Europe/Kyiv`)
- **Статус:** локально виконано, перевірено (`npm test` **127/127 PASS**, хуки **6/6 OK**, `git diff --check` exit `0`, Playwright **`errs: []`**). **Не закомічено / не запушено / не задеплоєно, Issues `#13` і `#16` не закривались** (чекає схвалення Майстра Іллі).
- **Симуляція `public/js/sim/`:** не змінювалася.

## 1. Issue #13 — Перехід `superman-2025` у HD WebP + 12 проміжних поз (`#80..#91`)
- **Двосторінковий `432×432` HD WebP-атлас** (обидві текстури `<= 3456 px`, безпечно для мобільних GPU `<= 4096 px`):
  - `public/sprites/superman-2025-hd.webp` (`8×8` = `3456×3456`, `#0..#63`, **`1.38 MB`**)
  - `public/sprites/superman-2025-hd-ext.webp` (`8×4` = `3456×1728`, `#64..#91`, **`0.66 MB`**)
  - Разом **`2.04 MB`** WebP (замість `3.87 MB` `288×288` PNG!).
  - `public/sprites/superman-2025-hd.json` (єдині метадані для **92 поз**, `clipped_frames=0`).
  - `public/sprites/superman-2025.png` тимчасово збережено для сумісності тестів `eye-anchors.test.js` та `superman-2025.test.js`.
- **Чесна примітка по джерелах:** пози `#0..#79` сконвертовано premultiplied `RGBa` LANCZOS `1.5×` із зафіксованого `superman-2025.png` (зі зсувом `+3 px` по Y, щоб точно зберегти `SM25_EYES`/`SM25_LIMBS` і `0 px` перехід із LBS idle); **12 нових проміжних поз `#80..#91`** упаковано напряму з `1344×756` Native RGBA аркушів (`sm_inbetween_strikes_6.png`, `sm_inbetween_low_air_6.png`; масштаб `0.956×..1.070×`, `clipped=0`).
- **Нові пози (`#80..#91`):**
  - `#80 jab_chamber` (`z_p`, `z_p2`), `#81 cross_follow` (`z_p2`), `#82 hook_mid` (`z_h`), `#83 upper_coil` (`z_ch`), **`#84 kick_chamber_low` (`z_k`)**, **`#85 kick_round_pivot` (`z_k2`)** *(розділено спільну `#54`!)*, `#86 sweep_wind` / `#87 sweep_follow` (`z_ck`), `#88 krypton_wind` / `#89 krypton_follow` (`z_h2`), `#90 air_kick_wind` (`z_jk`), `#91 flight_brake` (`z_comet`, `z_dive`).
- **Код:** `public/js/render/hd-atlas.js` (`loadMultiHdAtlas` + підтримка `pages` у `drawHdFighter`), `public/js/render/superman-2025-atlas.js` (`SM25_HD_POSES = 92`, `loadSuperman2025Hd`, `sm25Retreat`, оновлені `clips`), `public/js/render/renderer.js` (`isHdAtlas` + `'superman-2025'`, `yOff=+3` на `lbs-idle`, `sm25Retreat`, контурна `aura`).
- **QA-контактний лист:** `docs/Superman2025Staging/sm_hd_92_inbetweens_qa.png`.
- **Новий тест:** `tests/superman-hd-92.test.js` (+ оновлено верхню межу `SM25_HD_POSES` у `tests/superman-2025.test.js`).

## 2. Issue #16 — Гібридний фізичний підшар плаща Супермена
- **Модуль:** `public/js/render/superman-cape-trail.js` (нуль зайвих мережевих завантажень — перевикористовує `this.idleRigs['superman-2025'].cape`, тобто `superman-2025-idle-cape.webp`, `432×432`).
- **Фізика (spring-damper поза `sim/`):** інерція при розгоні, **викид уперед при різкому гальмуванні (`brake_stop`)**, **перехльост `turnSnap` при розвороті**, вертикальне відставання при стрибку/падінні, 8 смуг подвійної некратної хвилі (`globalAlpha=0.72`).
- **Безпечні винятки:** вимикається на `lbs-idle` (там уже 3-шаровий LBS плащ), `down`/`ko`/`gone`/`grab_vic`/`grab_att`/`fin_att`/`fin_vic`, `sil`/`dissolve` і горизонтальних/діагональних польотах (`z_comet`, `z_zenith`, `z_dive`), що перевірено візуально на `09_hd_comet_and_p2.png`.
- **Новий тест:** `tests/superman-cape-trail.test.js`.

## 3. Верифікація
- `node --check`: OK (`hd-atlas.js`, `superman-2025-atlas.js`, `superman-cape-trail.js`, `renderer.js`).
- `npm test`: **127/127 PASS** (`12.02 s`).
- `npm run test:hooks`: **6/6 OK** (`1.41 s`).
- `git diff --check`: exit `0`.
- Live Playwright `1920×1080` (`scratch/qa_superman_13_16.mjs`): **`200 superman-2025-hd.json`, `200 superman-2025-hd-ext.webp`, `200 superman-2025-hd.webp`, `errs: []`**.
- Переглянуто кадри: `02_sprint_cape_trail.png`, `03_brake_cape_whip.png`, `04_zk_84_chamber.png`, `05_zk2_85_round_pivot.png`, `06_zh2_88_krypton_wind.png`, `08_hd_heat_vision_eyes.png` (лазери строго по зіницях!), `09_hd_comet_and_p2.png` (чистий політ без зайвого плаща + P2 Solar Black Suit).
