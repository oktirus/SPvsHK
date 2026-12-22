# Протокол: коміт `75fa69b`, push та деплой LBS idle-рогів на `oracle-hub` (21 грудня 2026)

## Підсумок
- Закомічено та запушено у `origin/main` (`145f906..75fa69b`):
  - **`75fa69b`** — `feat(render): add seamless 432x432 HD LBS idle rigs for all 4 fighters and lbs-idle-rig skill` (`25` файлів, `+1216 / -17`).
- Опубліковано на **`oracle-hub`** (`https://oktirus.site/svh/`).

## Деплой (`oracle-hub`, `/opt/svh`)
- **Дата/час:** 2026-12-21, 11:46 за Києвом (`09:46:36Z`).
- **Пакет:** `svh-release-20261221.tgz` (`17 046 677` байт, SHA-256 `9083730307c77da0225cd7544e17ace5c778795a8a2591e5e858dc869c2031bc` — збігся локально і на сервері).
- **Резервна копія:** `/opt/svh-backups/20261221T094636Z-lbs-idle/previous.tgz` (`16M`).
- **Сервіс:** `svh.service` — `active`, `MainPID`: `74480 → 120076`.
- **Побайтова перевірка (SHA-256 локально == сервер):** **`12/12`** файлів збіглися (`lbs-idle-core.js`, `lbs-idle-configs.js`, `superman-idle-rig.js`, `renderer.js`, `hancock-street-atlas.js`, `stage.js` та всі 6 `*-idle-*.webp`).
- **Публічні перевірки:** **`11/11`** URL `https://oktirus.site/svh/...` повернули **HTTP 200**.
- **Онлайн-рахунок:** `{"total":[0,0],"pending":false}` (збережено).
- **Живий Playwright smoke-тест на `https://oktirus.site/svh/` (`1280×720`):** `ph: "fight"`, усі **8/8** JS/WebP модулів LBS-рогів завантажено **HTTP 200**, **`errs: []`**, скріншот `prod_smoke_lbs.png` візуально перевірено.
- **Прибирання:** тимчасовий tarball видалено локально та з `/tmp/` на сервері.

## Примітка
- Повна 2-вкладкова перевірка онлайн WebSocket-кімнати (`lockstep`) на публічному URL окремо не запускалася (змін у `sim/` і `net/` не було).
