# 2026-12-23 — Superman 2025: перегенерація 2K спринту `#0..#11` із запеченим плащем (Варіант A)

## Що зроблено (локально, без коміту/деплою)
- Згенеровано **2 окремі чисті 2K Native RGBA** аркуші (`2720×1530`) у **Gemini Web (модель `Авто` + `Зображення`)**:
  - `docs/Superman2025Staging/raw/run_caped_v2_stride_a_6.png` (`5 883 374 B`, `RGBA`, `alpha0=88.5%`, висоти `432..463 px`).
  - `docs/Superman2025Staging/raw/run_caped_v2_stride_b_6.png` (`6 216 454 B`, `RGBA`, `alpha0=88.7%`, висоти `435..466 px`).
- Запаковано `#0..#11` у **`public/sprites/superman-2025-hd.webp`** (`1 422 196 B`, `3456×3456`, **`#12..#91` не змінено**) та оновлено **`public/sprites/superman-2025-hd.json`**:
  - Бекап до змін: `docs/Superman2025Staging/superman-2025-hd_before_run_v2.{webp,json}`.
  - **Downscale-Only:** рівномірний `scale = 0.7168×` (`<= 0.80×`), premultiplied `RGBa` LANCZOS.
  - **0 обрізки плаща:** `x0 = 25..61 px`, `x1 = 371..406 px` у всіх `12/12` клітинках `432×432` (порівняно зі старим `x0 = 2..4 px`).
  - **Індивідуальний `anchor: [head_cx - 26, 408]`** (виміряно по голові без червоного плаща) → `0 px` горизонтального тремтіння та чіткий `NEAR/FAR` перехрест на `#02` vs `#08`.
  - **Деспіл:** прибрано `27` дрібних зелених пікселів із ліній pose guide; `post-WebP g=0, m=0, clipped=0`, `max |head_y_A - head_y_B| = 5 px`.
  - **`public/js/render/superman-cape-trail.js`**: `CAPELESS_SPRITE_IDS` лишається порожнім — `0` подвійних плащів на всіх позах.

## Артефакти QA
- [legs_ab_caped_v2_zoom.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/legs_ab_caped_v2_zoom.png)
- [sm_run_caped_v2_packed_qa.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/sm_run_caped_v2_packed_qa.png)
- [superman_run_2k_fixed_1080p60.mp4](file:///E:/файли/Робота/Game/SPvsHK/docs/superman_run_2k_fixed_1080p60.mp4) (`1280×720`, `h264`, `yuv420p`, `60/1 fps`, `360f / 6.0 s`, `1 246 542 B`, `1.0×` + `0.35×` slow-mo)
- [01_live_2k_sprint_right.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/qa_run_v2_live/01_live_2k_sprint_right.png) / [02_live_2k_sprint_zoom.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/qa_run_v2_live/02_live_2k_sprint_zoom.png)

## Чесне зауваження щодо кута грудей
- На `#04`, `#05`, `#07` груди розвернуті трохи сильніше в `3/4`-профіль (`~60%` ширини щита проти `~90%` на решті кадрів), хоча щит, обличчя, нахил і плащ залишаються цілісними без сутулості.

## Верифікація
- `npm test` — **127/127 PASS** (`12 545 ms`).
- `npm run test:hooks` — **6/6 OK** (`1.213 s`).
- `git diff --check` — exit `0` (лише LF/CRLF warnings).
- `ffprobe` на `docs/superman_run_2k_fixed_1080p60.mp4` — `h264`, `1280×720`, `yuv420p`, `60/1 fps`, `360` кадрів.
- Живий `agent-browser` (`1920×1080`, «Тренування», реальний `keydown KeyD`, `st="walk", t=43, x=254`) — **`0` помилок консолі**, візуально підтверджено чіткий 2K спринт, плащ на плечах без обрізки і без подвійного шару.
- `public/js/sim/` не змінювався.
