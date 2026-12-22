# Протокол: базове відео `1080p60` і візуальний аудит Мері Ембрі HD (22 грудня 2026)

- **Статус:** read-only аудит (код гри не змінювався).
- **Відео:** `docs/mary_all_moves_1080p60.mp4` (`1920×1080`, `60/1 fps`, `1822` кадри / `30.37 с`, `46.8 MB`, `h264`, `yuvj420p`, `54` контрольні кадри, **`errors: []`**).
- **Звіт:** `docs/mary_visual_analysis.md`.
- **Ключові знахідки:**
  - `P0`: піксельні `storm_cloud`/`lightning_strike`/`thunderclap` у `m_bolt` та `fin1`; піксельні `big_explosion`/`ground_slam` у `fin2`; піксельний `zap_hit` + `fillRect` у `m_pull`; блискавка `ultra_att` б'є повз ціль; плоский бірюзовий `tint` у `drive`.
  - `P1`: `m_gale` (`zenith_column` → `mach_cone`), `m_parry` (золота `aura`), 3 `st.hd` aftermath у `S.fin.done`, `MARY_LIMBS`/`maryStrikePoint` + `tests/mary-limbs.test.js`, рим-світло/відблиск блискавки.
  - `P2` (Хвиля 2 арту): 5 нових поз `#60..#64` (`block_impact`, `brake_stop`, `win_truck`, `win_storm`, `win_wall` → `8×9` `3456×3888` WebP).
