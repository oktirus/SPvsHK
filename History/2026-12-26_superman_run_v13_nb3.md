# 2026-12-26 — Перегенерація 12-кадрового бігу Супермена (`v13_final`) через `/nano-banana-studio` + `run-biomechanics`

## Мета
Перегенерувати 12-кадровий цикл бігу Супермена 2025 через Google AI Studio (`gemini-nano-banana-3`, `2K Transparent` RGBA, скіл `nano-banana-studio`) за протоколом **Pose-Guided 12-Frame Split-Row (NEAR/FAR) Biomechanics** (`run-biomechanics`), провести повний аудит і виправити виявлені дефекти (без перезапису `public/sprites/` до схвалення Майстра Іллі).

## Знайдений кореневий баг у генераторі гайдів
- У [build_run_biomechanics_guides.py](file:///E:/файли/Робота/Game/SPvsHK/.agents/skills/run-biomechanics/scripts/build_run_biomechanics_guides.py) пресет `--weapon unarmed` раніше брав кути `near_arm` із таблиці озброєного мечника (`104..116, 86..96` — рука висіла біля стегна на всіх 12 кадрах).
- Виправлено додаванням `UNARMED_ARMS_A` / `UNARMED_ARMS_B` з повною симетричною протифазою обох рук до ніг (`NEAR` рука вперед, коли `FAR` нога попереду, задній кулак чітко відділений позаду стегна).
- Згенеровано й візуально перевірено нові гайди:
  - [guide_sm2025_v13_stride_a_3x2.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/staging_run_v13/guides/guide_sm2025_v13_stride_a_3x2.png)
  - [guide_sm2025_v13_stride_b_3x2.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/staging_run_v13/guides/guide_sm2025_v13_stride_b_3x2.png)

## Генерація та ітеративний ремонт у Google AI Studio (`gemini-nano-banana-3`)
Preflight Orca: `appliedMode: "clean"`, `restartRequired: false`.
1. **Stride A** (чистий чат 1, `16:9 2K Transparent`): [run_v13_stride_a_6.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/staging_run_v13/raw/run_v13_stride_a_6.png) (`2720×1530`, `RGBA`, `alpha0=87.8%`, `6/6`, `clipped=0`).
2. **Stride B** (чистий чат 2, `16:9 2K Transparent`): [run_v13_stride_b_6.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/staging_run_v13/raw/run_v13_stride_b_6.png) (`2720×1530`, `RGBA`, `alpha0=88.7%`, `6/6`, `clipped=0`) — усі 6/6 (`#06–#11`) пройшли з першого разу.
3. **Первинне рев'ю (`packed_raw12`):** 10/12 кадрів ідеальні; знайдено 2 дефекти: `#04 Flight A` зклонувався в `#10 Flight B` (`HIP+LEGS IoU=0.91`, `ARMS IoU=0.95`), а `#05 Pre-Contact B` мав перевернуте перекриття стегна.
4. **Точковий ремонт #1 (`2×1 16:9 2K Transparent`, між сусідами `#03` та `#06`):** [run_v13_repair_04_05.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/staging_run_v13/raw/run_v13_repair_04_05.png) (`2720×1530`, `alpha0=85.8%`, `2/2`, `clipped=0`) → `#05 Pre-Contact B` виправлено на 10/10 (`HIP+LEGS IoU #5/11=0.40`). У `#04` лишилися трохи більша голова (`~7 px`) і передній шов стегна.
5. **Точковий ремонт #2 (`1×1 1:1 2K Transparent`, між ідеальними `#03` та `#05`):** [run_v13_repair_04_single.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/staging_run_v13/raw/run_v13_repair_04_single.png) (`2048×2048`, `alpha0=91.0%`, `1/1`, `clipped=0`) → голова 1:1 із `G#12/#03/#05`, зовнішній шов стегна йде в задню ногу (`HIP+LEGS IoU #4/10=0.37`, `SHINS IoU=0.20`).

## Фінальне пакування та перевірки (`packed_final`, staging поза `public/`)
Скрипт: [pack_run_v13.py](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/pack_run_v13.py) (`ALL HARD NUMERIC GATES PASSED`):
- **Унікальних кадрів:** `12/12`, `rawH = 436..1004 px`, `max_scale = 0.716× <= 0.80×` (Downscale-Only).
- **Чистота альфи:** `clip=0`, `g=0`, `m=0`, `stray_islands=0` на всіх 12/12 кадрах *(примітка: `nb3_sheet_cutout.py --audit` у `chromatic_speckles` хибно рахує сам синій костюм Супермена через діапазон `70°..325°` із GREY ASH)*.
- **Фізика `4/2` і симетрія:** `clr = [0, 0, 0, 7, 18, 8]` (`dClr=0 px`), `head_y A = [92, 106, 92, 80, 78, 87]` / `B = [93, 104, 91, 80, 78, 86]` (`max dHeadY = 2 px <= 5 px`, пік на `Flight`), єдиний якір `anc = [250, 408]` на всіх 12/12 кадрах (`0 px` тремтіння).
- **Плащ і колір:** `cape_px = 7 663..10 220` (`1.33×`), `suit_blue = (37.9..39.7, 76.9..80.6, 112.0..117.5)` (збіг із `G#12 = (39.8, 78.1, 112.7)`).
- **Відео 60 FPS (`ffprobe` підтверджено `h264`, `1280×720`, `yuv420p`, `60/1 fps`, `600f / 10.0 s`):** [sm_run_v13_final_vs_live_60fps.mp4](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/preview/sm_run_v13_final_vs_live_60fps.mp4).
- **Статус промоції:** `public/sprites/` та `3Dmodels/` не змінювалися — чекає схвалення Майстра Іллі.
