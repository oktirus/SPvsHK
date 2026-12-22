# Протокол: Супергьорл 2026 HD — Хвиля 2 (`#60..#64`, 65 поз `8×9`) і оновлене відео `1080p60`

- **Дата:** `2026-12-22` (`Europe/Kyiv`)
- **Статус:** локально виконано, перевірено (`npm test` **124/124**, хуки **6/6**, `git diff --check` exit `0`, Playwright **`errs: []`**). **Не закомічено / не запушено / не задеплоєно** (чекає схвалення Майстра Іллі).
- **Симуляція `public/js/sim/`:** не змінювалася.

## 1. Атлас `8×9` (`3456×3888` WebP, 65 поз)
- **Вихідний аркуш:** `docs/Supergirl2026V2Staging/raw/wave2_extras_5.png` (`1344×756` Native RGBA, `alpha0=80.6%`, `5` чистих поз, слот 6 порожній).
- **Бекап попередньої версії (60 поз):** `docs/Supergirl2026V2Staging/supergirl-2026-hd_60_backup.{webp,json}`.
- **Скрипт пакування (pure Pillow, premultiplied `RGBa` LANCZOS):** `docs/Supergirl2026V2Staging/pack_wave2_65.py`.
- **Нові пози (`#60..#64`, усі суворий downscale `< 1.0×`, `clipped=False`, `foot_y=0`, `anchor_y=408`):**
  - `#60 block_impact` — `256×301` (`scale=0.950×`, `anchor=[216, 408]`)
  - `#61 brake_stop` — `299×290` (`scale=0.950×`, `anchor=[216, 408]`)
  - `#62 win_krypton` — `236×330` (`scale=0.951×`, `anchor=[216, 408]`, = `REF #35` `330 px`)
  - `#63 win_nova` — `260×331` (`scale=0.954×`, `anchor=[216, 408]`)
  - `#64 win_hurricane` — `263×332` (`scale=0.954×`, `anchor=[216, 408]`)
- **QA:**
  - Контактний лист dual-backdrop (dark + checkerboard): `docs/Supergirl2026V2Staging/wave2_65_qa.png` (`3456×864`).
  - RAW-перевірка: `0` зеленого / `0` маджента гало.
  - Повний post-WebP аудит усіх **65 поз** у `public/sprites/supergirl-2026-hd.webp` (`1 488 866` байт, `1.42 MB`): **`g_tot=0, m_tot=0, clipped=0`** (pre-WebP Lanczos ringing `g=13, m=3` честно зафіксовано в `qa.wave2_pre_webp_ringing_px`).
  - Зауваження щодо масштабу: `image-generator` видає `1344×756` (а не `2720×1530` 2K), тому фактичний downscale становить `0.950×..0.954×` (без жодного апскейлу `< 1.0×`).

## 2. Зміни в коді та тестах
- `public/js/render/supergirl-2026-atlas.js`: `SG26_ROWS = 9`, `SG26_POSES = 65`; додано параметр `braking = false` до `supergirl2026Frame()` (`stand` повертає `#61` при `braking && t < 7`); `bstun` стоячи повертає `#60` (`block` пасивно лишається `#16`, сидячи `#19`); `fin_att` завершується `#62` / `#63` / `#64` залежно від `variant`.
- `public/js/render/renderer.js`:
  - `lbsIdleActive`: додано `'supergirl-2026'` до умови переривання LBS idle при гальмуванні (`smBrake > 4 && f.t < 7`).
  - `hdActive`: передано `braking = f.st === 'stand' && smBrake > 4` у `supergirl2026Frame(...)`.
  - `S.fin.done`: `a.ch === 2` → `[62, 63, 64][S.fin.variant || 0] ?? 62` замість `35`.
  - `newFighterFinisher` (`a.ch === 2`): `fin0` фінал `35 → 62`, `fin1` явний `atlasFrame: t < 22 ? 20 : t < 106 ? 48 : 63`, `fin2` фінал `35 → 64`.
- `tests/hd-fighters.test.js`: оновлено перевірки Супергьорл (`[3456, 3888]`, `rows=9`, `65` поз, `row < 9`, + явні асерти для `#60/#61/#62/#63/#64`); Мері Ембрі лишилася `[3456, 3456]`, `rows=8`, `60` поз.

## 3. Верифікація
- `npm test`: **124/124 PASS** (`0` fail, `12.28 s`), включно з `tests/hd-fighters.test.js` та `tests/supergirl-eyes.test.js`.
- `npm run test:hooks`: **6/6 OK** (`1.37 s`).
- `git diff --check`: exit `0`.
- Оновлене повне відео прийомів (`1.0×` ігрова швидкість, `1920×1080`, `60 fps`):
  - `docs/supergirl_all_moves_wave2_1080p60.mp4` (`44.56 MB`, `1802` кадри / `30.03 s`, `53` контрольні кадри, **`errors: []`**).
  - `ffprobe`: `codec_name=h264`, `width=1920`, `height=1080`, `pix_fmt=yuvj420p`, `r_frame_rate=60/1`, `duration=30.033333`, `nb_frames=1802`.
  - Переглянуто ключові живі кадри: `02d_stop_after_sprint.jpg` (`#61`), `04d_bstun_stand.jpg` (`#60`), `09b_sg_wind_proj.jpg`, `10_sg_beam_air.jpg`, `11_sg_hover.jpg`, `12_sg_cross_mid.jpg`, `13_sg_flare.jpg`, `18b_fin0_laser.jpg`, `18d_fin0_post.jpg` (`#62`), `19c_fin1_post.jpg` (`#63`), `20_fin2_vortex.jpg`, `20b_fin2_laser.jpg`, `20c_fin2_post.jpg` (`#64`).
