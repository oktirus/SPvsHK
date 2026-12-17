# 2026-12-16 — Інтеграція Супермен 2025 (60 поз, 1:1 `288×288`) та деплой на `oktirus.site/svh/`

## Виконані зміни
1. **Промоут у `public/sprites/` та інтеграція в рендер і `ROSTER`:**
   - Скопійовано `docs/Superman2025Staging/staging/superman-2025-spritesheet.png` → `public/sprites/superman-2025.png` (`2880×1728`, 60 поз `288×288` 1:1, `2 763 747` байт).
   - Створено `public/js/render/superman-2025-atlas.js` (`loadSuperman2025`, `superman2025Frame`, `drawSuperman2025`): біомеханічна бойова хода вперед (`36..39`) і відступ назад (`40..43`), 12-кадровий Split-Row NEAR/FAR спринт (`0..11`), прямий стрибок без перекручування (`spin = 0`), власні пози для всіх 17 прийомів і 3 добивань `CHARS[0]`, вибірковий P2-реколор **Solar Black Suit** (зі 100% збереженням шкіри й червоного плаща/чобіт).
   - Додано слот `ROSTER[8]` (`{ ch: 0, name: 'СУПЕРМЕН 2025', title: 'Кіно · 60p', atlas: 'superman-2025' }`) у `public/js/sim/data.js` та підключено в `public/js/render/renderer.js` (включно з точкою виходу променя з очей для `z_spear`).
   - Додано автотест `tests/superman-2025.test.js`.
2. **Локальна верифікація:**
   - `npm test` — **74/74 PASS** (`0` помилок); `python -B .codex/hooks/tests/test_spvshk_hooks.py -v` — **6/6 PASS**.
   - Реальний браузер (Playwright, `http://localhost:8099`): перевірено екран вибору (`СУПЕРМЕН 2025` vs `ХЕНКОК 4`, точний 1:1 масштаб і стиль) та дзеркальний бій (`СУПЕРМЕН 2025` vs `Solar Black Suit P2`, прямий стрибок без перекручування, крок назад, спринт), **0 помилок / 0 попереджень у консолі**.
3. **Оновлення сервера (`oracle-hub` → `/opt/svh`, `https://oktirus.site/svh/`):**
   - Preflight: `0` активних TCP-з’єднань на `:8096`, `package.json` і `package-lock.json` ідентичні, 28 ГБ вільно.
   - Архів `svh-release-sm25.tgz` (`16 788 148` байт), SHA-256 на обох машинах: `3eb021146e1bc702b9a8fe02e48a486a36b6e5bce2562aab4877c5eeb0c42b88`.
   - Побайтова ідентичність `superman-2025.png` (`6b132467...`) і `superman-2025-atlas.js` (`142f7b07...`).
   - Резервна копія: `/opt/svh-backups/20261216T074007Z-oZ0e4wtm/previous.tgz`.
   - Сервіс `svh.service`: PID `2942872 → 2977570`, стан `active (running)`; публічні HTTPS URL повернули `HTTP 200`, онлайн-рахунок `/var/lib/svh/online-score.json` не змінено (`[0, 0]`).
