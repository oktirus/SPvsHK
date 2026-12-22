# Протокол: коміт `df9b06e`, push та деплой Хенкока (Хвиля 1 + Хвиля 2) на `oracle-hub` (22 грудня 2026)

## Підсумок
- Закомічено та запушено у `origin/main` (`75fa69b..df9b06e`):
  - **`df9b06e`** — `feat(hancock): complete Wave 1-2 HD VFX, 81-pose atlas, hd_quake_spike, and 2s vertical sky grab` (`13` файлів, `+971 / -155`).
- Опубліковано на **`oracle-hub`** (`https://oktirus.site/svh/`).

## Деплой (`oracle-hub`, `/opt/svh`)
- **Дата/час:** 2026-12-22, 12:29 за Києвом (`10:29:46Z`).
- **Пакет:** `svh-release-20261222.tgz` (`17 313 311` байт, SHA-256 `07edf8d8850ad4f9856ef1b97d467113f963244558bcf9fa931dfecacaa7d771` — збігся локально і на сервері).
- **Резервна копія:** `/opt/svh-backups/20261222T102946Z-hancock-w2/previous.tgz` (`17M`).
- **Сервіс:** `svh.service` — `active / running`, `MainPID`: `120076 → 175870`.
- **Побайтова перевірка (SHA-256 локально == сервер):** **`4/4`** ключових файлів збіглися (`core.js`, `renderer.js`, `hancock-street-atlas.js`, `hancock-street.png`).
- **Публічні перевірки:** **`7/7`** URL `https://oktirus.site/svh/...` повернули **HTTP 200**.
- **Онлайн-рахунок:** `{"total":[0,0],"pending":false}` (збережено).
- **Живий Playwright smoke-тест на `https://oktirus.site/svh/` (`1280×720`):** усі **5/5** оновлених модулів/спрайтів завантажено **HTTP 200**, **`errs: []`**, `prod_smoke_hk_w2.png` візуально перевірено.
- **Прибирання:** тимчасовий tarball видалено локально та з `/tmp/` на сервері.

## Примітка
- Повна 2-вкладкова перевірка онлайн WebSocket-кімнати (`lockstep`) на публічному URL окремо не запускалася (тести детермінованості й `lockstep` у складі `npm test` — **123/123 PASS**).
