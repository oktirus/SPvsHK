# Протокол: коміт `6bed828`, push та деплой Мері Ембрі HD (Хвиля 1 + Хвиля 2) на `oracle-hub` (22 грудня 2026)

## Підсумок
- Закомічено та запушено у `origin/main` (`1186977..6bed828`):
  - **`6bed828`** — `feat(mary): complete Wave 1-2 HD VFX, 65-pose atlas, MARY_LIMBS, and 3 win poses` (`12` файлів, `+640 / -65`).
- Опубліковано на **`oracle-hub`** (`https://oktirus.site/svh/`).
- **Усі 4 бійці SPvsHK (Супермен 2025, Хенкок, Супергьорл 2026, Мері Ембрі) повністю завершені та викладені в продакшн!**

## Деплой (`oracle-hub`, `/opt/svh`)
- **Дата/час:** 2026-12-22, 16:50–16:51 за Києвом (`14:50:50Z`).
- **Пакет:** `svh-release-20261222-mary.tgz` (`17 470 185` байт, SHA-256 `44a2d22bcbf9bda4056e77ce6453a5c56ddb2ab8b7e93358026b2820a780b190` — збігся локально і на сервері).
- **Резервна копія:** `/opt/svh-backups/20261222T145050Z-mary-w2/previous.tgz` (`17M`).
- **Сервіс:** `svh.service` — `active / running`, `MainPID`: `182282 → 184814`.
- **Побайтова перевірка (SHA-256 локально == сервер):** **`4/4`** ключових файлів збіглися:
  - `public/js/render/renderer.js`: `f551a930d99b0c9c4dccab0d8f1a60325a8af8d57832c347f0e8134178585bb6`
  - `public/js/render/mary-embrey-atlas.js`: `c7edae0295c379c20e55cff442459e477bcf24dad31cce7c060bb07e68aeb8c0`
  - `public/sprites/mary-embrey-hd.webp`: `90dedbab2dc53395a7136bdb78903b3f686d1c2617e0cb2bd4febb1b0338421b`
  - `public/sprites/mary-embrey-hd.json`: `2f69fdea5bbd31873ad8522bb8848b4fbb8627ee120c2a2a8b8ccdda0a11bb9c`
- **Публічні перевірки:** **`7/7`** URL `https://oktirus.site/svh/...` повернули **HTTP 200**.
- **Онлайн-рахунок:** `{"total":[0,0],"pending":false}` (збережено).
- **Живий Playwright smoke-тест на `https://oktirus.site/svh/` (`1280×720`):** `ph: "fight"`, `c0: 3`, `c1: 0`, усі **4/4** оновлені файли повернули **HTTP 200**, **`errs: []`**, `prod_smoke_mary_w2.png` візуально перевірено.
- **Прибирання:** тимчасовий tarball видалено локально та з `/tmp/` на сервері.

## Примітка
- Повна 2-вкладкова перевірка онлайн WebSocket-кімнати (`lockstep`) на публічному URL окремо не запускалася (тести детермінованості й `lockstep` у складі `npm test` — **125/125 PASS**).
