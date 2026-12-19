# Протокол 2026-12-19 — Мері Ембрі (2K концепт, фура для фаталіті, 7/8 2K аркушів)

## Виконано
1. **Новий концепт-арт (Charlize Theron, «Хенкок» 2008):**
   - [docs/mary-concept.png](file:///E:/файли/Робота/Game/SPvsHK/docs/mary-concept.png) (`1752×2336`, Native RGBA, `alpha0=69.5%`, `clipped=0`) + швидкий якір `docs/Mary2KV2Staging/mary-anchor-rgba.png` (`864×1152`).
   - Довге хвилясте світле волосся, риси Шарліз Терон без окулярів, графітовий кардиган поверх темного топа, золоті сережки й кулон, темні джинси й чоботи на шнурівці в стилі `superman-2025-concept.png` / `supergirl-concept.png`.
2. **Фура для фаталіті (за сценою `https://youtu.be/_ivU3BFgiV4?t=88`):**
   - [docs/Mary2KV2Staging/mary_truck.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Mary2KV2Staging/mary_truck.png) (`2720×1530`, Native RGBA, `alpha0=49.6%`, `clipped=0`) — червоно-хромована американська фура з причепом без логотипів і тексту.
3. **Манекен-гайди (`docs/Mary2KV2Staging/`, `--bulk 0.94`):**
   - `guide_mary_stride_a_3x2.png`, `guide_mary_stride_b_3x2.png`, `guide_mary_walk_4x2.png`.
4. **7 із 8 сирих 2K аркушів (`docs/Mary2KV2Staging/raw/`, `2720×1530` Native RGBA, `clipped=0`):**
   - `run_stride_b_6.png` (`body_h=[415..696]`, `09 FAR Passing` перевірено візуально)
   - `idle_block_crouch_8.png` (`body_h=[440..523]`)
   - `jump_dash_hit_8.png` (`body_h=[404..688]`, `knockdown=134`)
   - `combat_strikes_8.png` (`body_h=[386..644]`)
   - `walk_combat_8.png` (`body_h=[444..697]`)
   - `specials_8.png` (`body_h=[368..560]`: `parry_stance`, `wall_shove`, `storm_summon`, `pull_vortex`, `parry_counter`, `roundhouse_kick`, `crouch_jab`, `gale_dive`)
   - `transitions_8.png` (`body_h=[379..704]`)
5. **Пакувальник HD:** підготовлено [docs/Mary2KV2Staging/build_staging_hd.py](file:///E:/файли/Робота/Game/SPvsHK/docs/Mary2KV2Staging/build_staging_hd.py) (`8×8` `432×432` WebP `3456×3456`, `H_IDLE=336 px`, P2 `Wine Cardigan`, сцена фаталіті з фурою).

## Блокер -> РОЗВ’ЯЗАНО
- **`run_stride_a_6.png` (`F00–F05`):** перемикання Gemini Web із `Neon` на **`Гелій`** до вибору `Створити зображення` зняло зависання — згенеровано за 61 с (`2720×1530` Native RGBA, `alpha0=91.8%`, `6` чистих комірок, `clipped=0`). *(Зафіксовано як золотий прийом для майбутніх 2K-генерацій.)*

## Результат HD-збірки (`build_staging_hd.py`, Варіант 2+3)
- [mary-embrey-hd.webp](file:///E:/файли/Робота/Game/SPvsHK/docs/Mary2KV2Staging/staging_hd/mary-embrey-hd.webp): `8×8` сітка `432×432` (**`3456×3456` <= 4096**), **`1 190 586` байт (`1.14 МБ`)**, `H_IDLE = 336 px` (`1:1` під `1080p`).
- [mary-fatality-truck.webp](file:///E:/файли/Робота/Game/SPvsHK/docs/Mary2KV2Staging/staging_hd/mary-fatality-truck.webp): **`139 876` байт**, 960 px комікс-арт фури.
- Усі числові гейти **PASS**: `max_scale_4x2 = 0.5258×`, `max_scale_run = 0.7506×` (`<= 0.80×`), `green_halo = 0`, `magenta_halo = 0`, `stray_dust = 0`, `stray_islands = 0`, `clipped = 0`, `max_head_y_delta = 0 px`, `run_head_ys = [-328, -312, -324, -333, -342, -333] × 2`, `crouch_hold/block/jab <= 37u`.
- Візуально перевірено: [legs_ab_zoom.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Mary2KV2Staging/preview_hd/legs_ab_zoom.png) (чесне перекриття `03` vs `09` і `04` vs `10`), [all_60_and_p2_qa.jpg](file:///E:/файли/Робота/Game/SPvsHK/docs/Mary2KV2Staging/preview_hd/all_60_and_p2_qa.jpg) (усі 60 + P2 **Wine Cardigan**), [mary_embrey_hd_showcase_60fps.mp4](file:///E:/файли/Робота/Game/SPvsHK/docs/Mary2KV2Staging/preview_hd/mary_embrey_hd_showcase_60fps.mp4) (`ffprobe`: `h264`, `1280×720`, `yuv420p`, `60/1` fps, `11.63 с`, `1 790 315` байт; у мокапі фура переїжджає саму Мері — в реальному фаталіті `renderer.js` летітиме з боку Мері у суперника).
- **`public/` не змінювався** — чекає схвалення власника перед інтеграцією **Супергьорл 2026 HD** та **Мері Ембрі HD**.
