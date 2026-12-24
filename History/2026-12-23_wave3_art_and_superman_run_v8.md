# 2026-12-23 — Арт Хвилі 3 (HK `89`, SG `77`, MARY `77`) та Superman 2025 `run_v8` QA

> **СТАТУС:**
> - **Хвиля 3 (32 нові 2K Native RGBA пози для Хенкока, Супергьорл, Мері):** **ІНТЕГРОВАНО ЛОКАЛЬНО ТА ПЕРЕВІРЕНО** (бекапи попередніх версій у `docs/Wave3Staging/backup_pre_wave3/`, без коміту/пушу/деплою).
> - **Супермен 2025 `#0..#11` (`run_v8`):** **у staging** (`docs/Superman2025Staging/raw/run_v8_stride_{a,b}_6.png`, **`sm_run_v8_ab_qa.png`**) — `public/sprites/superman-2025-hd.webp` **не перезаписувався**, бо `B_v8` не дав протифазного `NEAR/FAR` перехрестя й `arm-swap` (правило `run-biomechanics` Step 4).

## 1. Хвиля 3 — 32 нові 2K Native RGBA пози (`M-1` / `H-2` / `M-6`)
- **Джерела (`Gemini Web Авто`, `2720×1530` Native RGBA, `image-generator` повертав `HTTP 503`):**
  - `docs/Wave3Staging/raw/hk_wave3_part1_6.png` (`9.12 MB`, `alpha0=81.6%`) + `hk_wave3_part2_6.png` (`6.02 MB`, `alpha0=80.9%`)
  - `docs/Wave3Staging/raw/sg_wave3_part1_6.png` (`6.86 MB`, `alpha0=76.8%`) + `sg_wave3_part2_6.png` (`6.73 MB`, `alpha0=78.0%`)
  - `docs/Wave3Staging/raw/mary_wave3_part1_6.png` (`6.27 MB`, `alpha0=81.6%`) + `mary_wave3_part2_6.png` (`6.29 MB`, `alpha0=82.6%`)
- **Пакувальник:** `docs/Wave3Staging/pack_wave3.py` (premultiplied `RGBa` LANCZOS Downscale-Only `0.474×..0.575× <= 0.80×`, **`clip=False` 32/32**, **`g=0, m=0` 32/32**, підкручено `upper_coil=0.90`, `sweep=0.84` для 1:1 розміру голів).
- **Упаковано у `public/sprites/`:**
  - **Хенкок (`81 → 89` поз):** `hancock-street-hd.webp` (`1 454 902 B`) + `hancock-street-hd-ext.webp` (`581 288 B`). Додано `#81 air_punch_down` (`H-2`, `HK_LIMBS[81]=[23.8, 26.4]`, `alpha=255`), `#82 walk_fwd_stride`, `#83 sweep_follow`, `#84 cross_follow`, `#85 hook_mid`, `#86 upper_coil`, **`#87 walk_back_reach` + `#88 walk_back_tuck`** (`M-1` — замінили повтори `#40/#42`!).
  - **Супергьорл (`65 → 77` поз, `loadMultiHdAtlas`):** `supergirl-2026-hd.webp` (`1 201 626 B`, `3456×3456`) + `supergirl-2026-hd-ext.webp` (`344 254 B`, `3456×864`). Додано `#65 air_punch_down` (`H-2`, `SG26_LIMBS[65]=[24.0, 26.1]`, `alpha=255`), `#66..#76` (`jab_chamber`, `cross_follow`, `sweep_wind`, `sweep_follow`, `air_kick_wind`, `hook_mid`, `upper_coil`, `kick_chamber_low`, `kick_round_pivot`, `heavy_wind`, `heavy_follow`).
  - **Мері Ембрі (`65 → 77` поз, `loadMultiHdAtlas`, збережено `deps.loadHdAtlas`):** `mary-embrey-hd.webp` (`1 058 372 B`, `3456×3456`) + `mary-embrey-hd-ext.webp` (`291 060 B`, `3456×864`). Додано `#65 air_punch_down` (`H-2`, `MARY_LIMBS[65]=[22.6, 26.4]`, `alpha=255`) та `#66..#76` (той самий набір).
- **Підключено у:** `public/js/render/{hancock-street,supergirl-2026,mary-embrey}-atlas.js`.
- **Оновлено multi-page тести:** `tests/{hancock-limbs,hancock-street,hd-fighters,mary-limbs,supergirl-eyes}.test.js`.

## 2. Супермен 2025 `#0..#11` (`run_v8` у staging — не промоучено)
- **`run_v4_stride_a_6.png`** (`Tab A v5`, `5.40 MB`, `2720×1530` RGBA): **відхилено**, бо прикріплений повний 3×2 лист `run_v3_stride_b_6.png` призвів до клонування `#02..#05` з `B_v3`.
- **`run_v8_stride_a_6.png`** (`6.17 MB`, `2720×1530` RGBA, `alpha0=76.6%`, `h=603..665 px → 0.50×`, `shieldW=149..188`, `g=0, m=0, clip=False`): **найчистіший `Stride A` у проєкті** (повний 3/4 щит `S` на всіх 6/6, пишний стабільний плащ `capeMid=114.2 HD px`).
- **`run_v8_stride_b_6.png`** (`6.19 MB`, `2720×1530` RGBA, з одиночним референсом `sm_a_v8_single_ref.png`): **рекордна узгодженість плаща (`AVG capeMid A=114.2 vs B=109.0`, `DIFF=5.2 HD px` замість `60 px`!)** і однаковий масштаб (`647.5 px → 0.49×`). **Однак** на `sm_run_v8_ab_qa.png` видно, що `B_v8` повторив ту саму провідну ногу й положення рук, що й `A_v8` (`B06≈A00`, `B09≈A03`, `B10≈A04`, `B11≈A05`, без протифазного `NEAR/FAR` перехрестя й без `arm-swap`).
- Через правило `run-biomechanics` Step 4 `public/sprites/superman-2025-hd.webp` **не перезаписувався**; потрібне рішення Майстра Іллі:
  - **(A)** залишити поточний `v2` до окремої перегенерації протифазного `B` (або ручного дзеркального маскування/скелетного guide), чи
  - **(B)** тимчасово поставити `A_v8` як 6-кадровий супер-чіткий біг (`DIFF capeMid = 5 px`, повний 3/4 щит `S`, `0.50×`).

## 3. Верифікація
- `npm test`: **135/135 PASS**, `0 fail`, `14 256.5 ms`.
- `npm run test:hooks`: **6/6 OK** (`4.718 s`).
- `git diff --check`: exit `0` (лише LF/CRLF попередження).
- Живий `agent-browser` (`1920×1080`, `http://127.0.0.1:11734/`): **`errCount: 0`**, **`errs: []`**, усі 4 `*-hd-ext.webp` завантажені (`hancock-street-hd-ext.webp:581288`, `superman-2025-hd-ext.webp:695296`, `supergirl-2026-hd-ext.webp:344254`, `mary-embrey-hd-ext.webp:291060`).
- Переглянуто очима: `hk_wave3_qa.png`, `mary_wave3_qa.png` (до й після підкрутки масштабу), `sg_wave3_qa.png`, `sm_run_v8_vs_b3_qa.png`, `sm_run_v8_ab_qa.png`, живі `w3_01..w3_04.png` (зокрема **P2 Dark Kara** на `supergirl-2026-hd-ext.webp` — коректно!).
- Тимчасовий QA-сервер зупинено.
