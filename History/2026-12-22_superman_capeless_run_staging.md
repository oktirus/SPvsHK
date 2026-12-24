# 2026-12-22 — Superman 2025: фікс подвійного плаща + staging capeless-бігу й окремого комікс-плаща

## Що зроблено в репо (локально, без коміту/деплою)
- **`public/js/render/superman-cape-trail.js`**: додано `CAPELESS_SPRITE_IDS = new Set()` та перевірку `capelessSet.has(spriteId)` у `shouldShowCapeTrail(f, post, spriteId, capelessSet)`. Поки `#0..#91` у `public/sprites/superman-2025-hd.webp` містять запечений плащ, динамічний підшар більше не створює «подвійний/нарізаний» напівпрозорий плащ позаду тіла.
- **`public/js/render/renderer.js`**: передано `id` спрайта у `shouldShowCapeTrail(f, hdPost, id)`.
- **`tests/superman-cape-trail.test.js`**: оновлено тест — перевірено фізику інерції/гальмування/розвороту/стрибка, гарантію `false` на запечених спрайтах (`0, 28, 66`) і `true` лише для явно зареєстрованих capeless-ID.

## Що згенеровано й перевірено в staging (`docs/Superman2025Staging/`)
- **`raw/run_capeless_stride_a_6.png`** (`1344×756`, `RGBA`, `alpha0=91.5%`) — 100% без плаща, цілісна модель Superman 2025, відкритий `S`-щит на всіх 6 кадрах; дефект Attempt 1: у `#03..#05` не помінялись руки, а `#05` повторює передню праву ногу замість лівої.
- **`raw/run_capeless_stride_b_6.png`** (`1344×756`, `RGBA`, `alpha0=92.2%`) — 100% без плаща, справжнє перехрестя на `#08 FAR Passing`; дефект Attempt 1: `#06/#07` вужчий `S`-щит, `#09..#11` повторюють `#03..#05`.
- **`raw/run_sprint_cape_isolated.png`** (`1344×756`, `RGBA`, `alpha0=74.2%`) — чистий комікс-плащ для бігу (без тіла, без плоских вирізів вертикального `superman-2025-idle-cape.webp`, із чорним контуром і плавним кріпленням на плечі).
- QA-матеріали: `legs_ab_capeless_zoom.png`, `sm_run_cape_clean.png`, `sm_run_cape_single_qa.png`, `sm_run_cape_single_hero_qa.png`, **`sm_run_capeless_preview_1080p60.mp4`** (`1280×720`, `h264`, `yuv420p`, `60/1 fps`, `360f / 6.0 s`, `1 154 661 B`, `1.0×` + `0.35×` slow-mo), `qa_no_double_cape/06_real_sprint_1920x1080.png`, `07_real_sprint_zoom.png`.

## Чому capeless `#0..#11` НЕ перезаписано в `public/sprites/`
1. **Квота `image-generator`:** повторні спроби виправлення Attempt 2 / v3 отримали `RESOURCE_EXHAUSTED (HTTP 429)` (скидання приблизно через 2 години).
2. **Якісні гейти `run-biomechanics`:** сирі `Stride A/B` Attempt 1 мають висоту фігури `215..231 px` (потребує `1.45×` апскейлу замість Downscale-Only `<= 0.80×`), а нижній ряд `#09..#11` дублює `#03..#05` замість контралатерального маху руками/ногами.
3. **Смужки у попередньому рендері плаща:** у швидкому Python-прев'ю `14` жорстких вертикальних смуг дають помітні сходинки на великій амплітуді хвилі (`preview_frame_04_flight.png`); для фінальної інтеграції у Canvas 2D потрібні плавні `1–2 px` смуги або афінний mesh.

## Верифікація
- `node --check public/js/render/superman-cape-trail.js && node --check public/js/render/renderer.js` — exit `0`.
- `npm test` — **127/127 PASS** (`12 352 ms`).
- `npm run test:hooks` — **6/6 OK** (`1.482 s`).
- `git diff --check` — exit `0` (лише LF/CRLF warnings).
- Live `agent-browser` (`1920×1080`, режим «Тренування», реальний `keydown KeyD`, `st="walk", t=47, x=247.1`) — **`0` console errors**, візуально підтверджено зникнення подвійного плаща (`qa_no_double_cape/07_real_sprint_zoom.png`).
- `ffprobe` на `sm_run_capeless_preview_1080p60.mp4` — `h264`, `1280×720`, `yuv420p`, `60/1 fps`, `360` кадрів.

## Наступний крок (після скидання квоти `image-generator` через ~2 год)
1. Перегенерувати `capeless Stride A` (фікс `#03..#05` рук/ніг, щільніше кадрування `raw_h >= 400 px`) і `capeless Stride B` (фікс `#06/#07` кута грудей та `#09..#11` контралатеральності) у двох окремих чистих чатах.
2. Запакувати `#0..#11` із `head_cx` X-lock + `4/2` фізикою + `cape_pin`, а `run_sprint_cape_isolated.png` — у `public/sprites/superman-2025-run-cape.webp` із плавним рендером без сходинок і ввімкнути `CAPELESS_SPRITE_IDS = new Set([0..11])`.
3. Оновити фінальний QA-відеозвіт, за потреби закомітити/задеплоїти `#13` і `#16`.
