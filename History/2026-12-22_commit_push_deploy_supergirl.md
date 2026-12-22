# Протокол: коміт `1186977`, push та деплой Супергьорл 2026 HD (Хвиля 1 + Хвиля 2) на `oracle-hub` (22 грудня 2026)

## Підсумок
- Закомічено та запушено у `origin/main` (`df9b06e..1186977`):
  - **`1186977`** — `feat(supergirl): complete Wave 1-2 HD VFX, 65-pose atlas, eye/limb anchors, and 3 win poses` (`12` файлів, `+685 / -72`).
- Опубліковано на **`oracle-hub`** (`https://oktirus.site/svh/`).

## Деплой (`oracle-hub`, `/opt/svh`)
- **Дата/час:** 2026-12-22, 15:38–15:40 за Києвом (`13:38:59Z`).
- **Пакет:** `svh-release-20261222-sg.tgz` (`17 388 314` байт, SHA-256 `c313e6d6267c92e8f2a696ad74c9440fe399be1f69420cf35bad2a2bac1543b1` — збігся локально і на сервері).
- **Резервна копія:** `/opt/svh-backups/20261222T133859Z-supergirl-w2/previous.tgz` (`17M`).
- **Сервіс:** `svh.service` — `active / running`, `MainPID`: `175870 → 182282`.
- **Побайтова перевірка (SHA-256 локально == сервер):** **`4/4`** ключових файлів збіглися:
  - `public/js/render/renderer.js`: `29ce77dbe2315299b2d6a5dc97c2259543cb95fea694b44c00531cb8dbd93768`
  - `public/js/render/supergirl-2026-atlas.js`: `ea5a2bf8806b24bdd12582436676593bd8a7193eb83ce6fec418ef8eb86d7080`
  - `public/sprites/supergirl-2026-hd.webp`: `08de0fe2676225e7c93ff516d2e9efd9691af471a7885ba037334a5b8b4dd05e`
  - `public/sprites/supergirl-2026-hd.json`: `34c5f1ab440be26a287a590477ad7218ed459040393a92d62e892f3c8a1824af`
- **Публічні перевірки:** **`7/7`** URL `https://oktirus.site/svh/...` повернули **HTTP 200**.
- **Онлайн-рахунок:** `{"total":[0,0],"pending":false}` (збережено).
- **Живий Playwright smoke-тест на `https://oktirus.site/svh/` (`1280×720`):** `ph: "fight"`, `c0: 2`, `c1: 1`, усі **4/4** оновлені файли повернули **HTTP 200**, **`errs: []`**, `prod_smoke_sg_w2.png` візуально перевірено.
- **Прибирання:** тимчасовий tarball видалено локально та з `/tmp/` на сервері.

## Примітка
- Повна 2-вкладкова перевірка онлайн WebSocket-кімнати (`lockstep`) на публічному URL окремо не запускалася (тести детермінованості й `lockstep` у складі `npm test` — **124/124 PASS**).
