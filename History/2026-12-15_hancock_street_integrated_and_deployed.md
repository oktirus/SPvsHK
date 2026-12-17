# 2026-12-15 — Інтеграція Хенкок 4 (Вуличний · 12f) та оновлення сервера `oktirus.site/svh/`

## Виконані зміни
1. **Промоут у `public/sprites/` та інтеграція в рендер і `ROSTER`:**
   - Скопійовано `docs/HancockStreetStaging/staging/hancock-street-spritesheet.png` → `public/sprites/hancock-street.png` (`1344×1344`, `808 032` байт).
   - Створено `public/js/render/hancock-street-atlas.js` (`loadStreetHancock`, `streetHancockFrame`, `drawStreetHancock`, 12-фазний біг `0..11` із реверсом назад, усі 17 прийомів і 3 добивання `CHARS[1]`, масштаб `RENDER_SCALE = 242 / 160` 1:1 із Суперменом).
   - Додано слот `ROSTER[7]` (`{ ch: 1, name: 'ХЕНКОК 4', title: 'Вуличний · 12f', atlas: 'hancock-street' }`) у `public/js/sim/data.js` та підключено в `public/js/render/renderer.js`.
   - Додано автотест `tests/hancock-street.test.js`.
2. **Локальна верифікація:**
   - `npm test` — **71/71 PASS** (`0` помилок).
   - Перевірка в реальному браузері (`Playwright` на `http://localhost:8099`): екран вибору героїв (1:1 висота із Суперменом) + бій `ХЕНКОК 4` vs `ХЕНКОК 4` в обох напрямках із бігом і `alt`-тонуванням, `0` помилок і `0` попереджень у консолі.
3. **Оновлення бойового сервера (`oracle-hub` → `/opt/svh`, `https://oktirus.site/svh/`):**
   - Preflight: `0` активних TCP-з’єднань на `:8096`, `package.json` і `package-lock.json` ідентичні, 29 ГБ вільного місця.
   - Архів `svh-release.tgz` (`12 303 173` байт), SHA-256 на ПК і сервері: `2f4b2f6b9e4d395848bdf33ef00a92094e8781a37ff68e4b9b0dbe279cdb9199`.
   - Резервна копія: `/opt/svh-backups/20261215T154846Z-sU4qKHli/previous.tgz`.
   - Сервіс `svh.service`: PID `2753868 → 2936286`, стан `active (running)`, локальний і публічний HTTPS — `HTTP 200`, онлайн-рахунок `/var/lib/svh/online-score.json` збережено (`[0, 0]`).
4. **Оновлено документацію:** `docs/deploy-log.md`, `README.md`, `knowledge/README.md`, `docs/ASSET_RIGHTS_REGISTER.md`, `Memory/MEMORY.md`.
