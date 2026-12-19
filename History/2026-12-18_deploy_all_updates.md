# Протокол 2026-12-18 — Деплой усіх оновлень SPvsHK на сервер `oracle-hub`

- **Ціль:** `oracle-hub` → `/opt/svh`, сервіс `svh.service`, публічна адреса `https://oktirus.site/svh/`.
- **Preflight:**
  - `MainPID=2984360`, `ActiveState=active (running)`, `0` активних TCP-з’єднань на порту `8096`, `28G` вільно на `/`.
  - `package.json` (`9f9f83326d4e0ccacf01bdfedd2f82b887ff8b8e83d2028b3cf7948e1fc68558`) та `package-lock.json` (`efaaf3f658ef33ce49def1c93714859e86d6a4bd987f4538b2f397f11af43b83`) ідентичні на ПК і сервері; залежності не змінювалися.
  - Поточний `/var/lib/svh/online-score.json`: `{"total":[0,0]}`.
- **Пакет і передача:**
  - `svh-release-20261218.tgz` (`23 315 346` байт, склад: `package.json`, `package-lock.json`, `server.js`, `public/`).
  - SHA-256 на ПК і сервері збігся: `4550729b3d24e47021d329df55f15b127c4507958a2dd6a0edbcaf23d929e5e4`.
- **Резервна копія та оновлення:**
  - Резервна копія попередньої версії збережена й перевірена (`tar -tzf`): `/opt/svh-backups/20261218T081721Z-6Pvzsptj/previous.tgz` (`19M`).
  - Під час рестарту Node.js відкрив сокет `8096` через 2 с (`10:17:26` → `10:17:28`), через що перша миттєва `curl`-перевірка одразу після `sleep 2` не встигла; повторна перевірка та `systemctl status` підтвердили нормальний запуск.
  - Новий PID: `3102680`, стан `active (running)`. Тимчасові файли в `/tmp` видалено.
- **Верифікація:**
  - Побайтово звірено SHA-256 10 ключових файлів (`server.js`, `index.html`, `style.css`, `core.js`, `data.js`, `stage.js`, `renderer.js`, `touch-pad.js`, `portraits.png`, `bgm-park.mp3`).
  - Локальні (`http://127.0.0.1:8096/`, `/api/score`) та 12 публічних HTTPS URL (`https://oktirus.site/svh/...`) повернули `HTTP 200`. Збережений онлайн-рахунок: `{"total":[0,0]}`.
  - Playwright-перевірка живої сторінки `https://oktirus.site/svh/`: `0` помилок і `0` попереджень консолі, коректне меню й екран вибору «Супермен vs Супергьорл» у «Міському парку».
