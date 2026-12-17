# 2026-12-15 — Апгрейд Хенкок 4 V2 (60 поз, 1:1 `288×288`, прямий стрибок, P2-палітра) та деплой на `oktirus.site/svh/`

## Виконані зміни
1. **Пакування та QA атласу V2 (`docs/HancockStreetStaging/build_staging_v2.py`):**
   - Додано 3 нові верифіковані Native RGBA аркуші (`walk_combat_8.png`, `specials_8.png`, `transitions_8.png`, по `8` поз, `clipped=0`) до попередніх 5 аркушів → **60 унікальних поз** у сітці `10×6`, комірка `288×288` (`2880×1728` PNG, `2 534 697` байт).
   - Нативний масштаб `H_IDLE = 234 px`, `RENDER_SCALE = 1.0` (1:1 піксель-у-піксель у `PixBuf`, без дробового `1.5125×` nearest-neighbor апскейлу).
   - QA-метрики: `max_scale_4x2 = 0.6772× <= 0.80×`, `max_scale_run = 1.0275×`, `max_head_y_delta = 0 px`, `green_halo = 0`, `magenta_halo = 0`, `low_dust = 0`, `stray_islands = 0`, `clipped_frames = 0`.
   - Прив’язка `reach_u` усіх ударів до хітбоксів `CHARS[1].moves` (`uppercut` `9.5 → 23.5u`, `cross` `23.1 → 33.5u`, `high_kick` `38.6 → 34.0u`, `jab` `29.0u`, `knee_strike` `27.0u`, `crouch_jab` `29.0u`, `hit_recoil` відкат назад).
   - Присід (`crouch_hold = 37.5u`, `crouch_block = 36.5u`, `crouch_jab = 37.5u`) гарантовано `<= CHARS[1].ch (38u)`.
   - Дихання `idle_0..3` згладжено до `232..236 px` (`4 px` амплітуда); `head_cx` бігу заблоковано по верхній смузі `2%..15%` (шапка/голова без рукава).
2. **Рендер і автотести (`public/js/render/hancock-street-atlas.js`, `tests/hancock-street.test.js`):**
   - **Прямий стрибок без перекручування:** прибрано `spin` / `pose.rot` у стрибку й повітряних ударах (`jump_rise → jump_apex → jump_fall`, + окрема намальована поза `air_hit`).
   - **Розділення локомоції:** відступ назад завжди використовує 4-кадрову вертикальну бойову ходу назад (`40..43`), короткий рух уперед — бойову ходу вперед (`36..39`), тривалий біг (`t >= 22`) і передній ривок (`dash`) — 12-кадровий Split-Row NEAR/FAR спринт (`0..11`).
   - **Унікальні прийоми та замахи:** підключено всі 17 прийомів (`ram_tackle`, `knee_strike`, `hammer_smash`, `burst_roar`, `body_hook`, `crouch_jab`, `air_punch`, `grab_toss`), замахи (`windup_kick`, `windup_hook`, `windup_hammer`) і реакції (`hit_low`, `air_hit`, `getup_rise`, `dizzy`, `victory_alt`).
   - **Вибірковий P2-реколор одягу (`recolorStreetP2`):** плавний перехід нейтрального/холодного одягу (худі, шорти, шапка, кросівки) у кобальт-індиго зі 100% збереженням природного тону шкіри та західних відблисків.
3. **Локальна верифікація:**
   - `npm test` — **71/71 PASS** (`0` помилок).
   - `python -B .codex/hooks/tests/test_spvshk_hooks.py -v` — **6/6 PASS**.
   - Реальний браузер (Playwright, `http://localhost:8099`): перевірено екран вибору (1:1 масштаб і чіткість із Суперменом), дзеркальний бій із прямим стрибком та P2-кобальтовою палітрою, **0 помилок / 0 попереджень у консолі**.
4. **Оновлення сервера (`oracle-hub` → `/opt/svh`, `https://oktirus.site/svh/`):**
   - Preflight: `0` активних TCP-з’єднань на `:8096`, `package.json` і `package-lock.json` ідентичні, 29 ГБ вільно.
   - Архів `svh-release-v2.tgz` (`14 028 710` байт), SHA-256 на обох машинах: `8b2457bc4818efcf1aa9c3a7de5c4d3d641440c398dc04a19fad34ab9596728f`.
   - Побайтова ідентичність `hancock-street.png` (`1ea9d57e...`) і `hancock-street-atlas.js` (`cc30bff7...`).
   - Резервна копія: `/opt/svh-backups/20261215T182844Z-PrhW8CaT/previous.tgz`.
   - Сервіс `svh.service`: PID `2936286 → 2942872`, стан `active (running)`; публічні HTTPS-ресурси повернули `HTTP 200`, онлайн-рахунок `/var/lib/svh/online-score.json` не змінено (`[0, 0]`).
