# 2026-12-24 — Коміт `6ef5d8d`, push, реліз на `oracle-hub` та відео «ДО / ПІСЛЯ»

## 1. Підсумок
- **Задеплоєно на `oracle-hub`** (`https://oktirus.site/svh/`) **ПЕРЕД** пушем, щоб закрити `N-1` (`server.js`) на продакшені.
- **Закомічено й запушено** у `origin/main`: **`6bed828..6ef5d8d`** (`65` файлів, `+9 218 / -3 226`, `docs/full_code_and_visual_review_2026-12-23.md` та `docs/review-2026-12-23/` лишилися локально поза пушем).
- **Змонтовано відео порівняння «ДО / ПІСЛЯ» з реального продакшену:** [spvshk_before_after_2026-12-24_1080p60.mp4](file:///E:/файли/Робота/Game/SPvsHK/docs/spvshk_before_after_2026-12-24_1080p60.mp4).

## 2. Деплой (`oracle-hub`, `/opt/svh`, порт `8096`)
- **Дата/час:** 2026-12-24, `14:22` за Києвом (`12:22:07Z`).
- **Пакет:** `svh-release-20261224.tgz` (`18 081 835 B`, SHA-256 `9236b452420989b371494f4ab49ef40691d56362eafc5562fc26fa5d8bec2c9b` — збігся локально й на сервері; тимчасовий tarball видалено локально та з `/tmp/`).
- **Резервна копія:** `/opt/svh-backups/20261224T122207Z-waves04-q3/previous.tgz` (`tar -tzf` OK).
- **Сервіс:** `svh.service` — `active / running`, `MainPID`: `184814 → 348594`.
- **Рахунок онлайн:** `{"total":[0,0],"pending":false}` (до та після).
- **Побайтова перевірка SHA-256 (9/9 збіг):**
  - `server.js`: `01506924e1d0da48879c7a31fcb875177c921e86bcc0a8df69b7efb193369602`
  - `public/js/sim/core.js`: `54df722695fca4a696da4582dee89efee6e5d5d0895ed241f683d8258bc8790d`
  - `public/js/net/lockstep.js`: `c32abba5464ae4bc5fc5902f85d3923b1a223ab6ef8ffcc5700cd3c8a475c1c3`
  - `public/js/render/renderer.js`: `3a4b7ebe032b8c77b49ae5f7476348e0c9582dc0b2baa03324992f0300f17181`
  - `public/js/render/camera.js`: `55e770ed97bf7e0fe013058510bfac9e751ee226d6335720c9edd36a3e4df7ea`
  - `public/js/render/hud.js`: `3d5a670436477cfeda2c32bf3f2ce445aa98b3de97cd9ae0c257a18c74ec558d`
  - `public/sprites/superman-2025-hd.webp`: `9046c7b93f078e8200d02b115c6e395263a00b00ac7ff7302598a7e598f712e4`
  - `public/sprites/hancock-street-hd.webp`: `0bbd2400ac3ff6c9bb4c6d319903cac5099777ba0e4b4d1a79a355316907fbe7`
  - `public/sprites/stage-rooftop-bg.webp`: `a136b21334c7aa721d009843f02bbe5d55260749868f98bf7571d637ed613530`
- **Публічні перевірки HTTPS (`https://oktirus.site/svh/`):**
  - **`13/13`** активних маршрутів/модулів/спрайтів — **`HTTP 200`**.
  - **`2/2`** архівованих legacy-ресурсів (`superman-2025.png`, `hancock-street.js`) — **`HTTP 404`**.
  - **`ETag` / `304`**: `ETAG="54df722695fca4a6"`, **`HTTP_304=304`** (і на `127.0.0.1:8096`, і публічно через HTTPS).
- **Живий Playwright QA на продакшені:** ДО (`6bed828`) `errCount: 0`, ПІСЛЯ (`6ef5d8d`) `errCount: 0`.

## 3. Порівняльне відео «ДО / ПІСЛЯ»
- **Файл:** [spvshk_before_after_2026-12-24_1080p60.mp4](file:///E:/файли/Робота/Game/SPvsHK/docs/spvshk_before_after_2026-12-24_1080p60.mp4)
- **`ffprobe`:** `h264 (High)`, **`1920×1080`**, `yuv420p`, **`60/1 fps`**, **`1500` кадрів / `25.00 с`**, **`8 230 247 B`** (~7.85 MB).
- **8 сцен (обидві сторони знято прямо з живої `https://oktirus.site/svh/`):** меню (`U-7`), вибір героя (`U-8`/`F-1`), дах 1080p + HD Хенкок (`V-2`/`V-4`/`V-8`), дзеркальний P2 Мері (`V-10`/`V-11`), жива анімація спринту Супермена (`run_v8`), парк 1080p (`V-4`/`S-8`), Мері `fin2` видима стіна (`C-4`), меню паузи на `Esc` (`U-1`).
- Візуально оглянуто 5 витягнутих кадрів: `chk_01_select.jpg`, `chk_02_rooftop.jpg`, `chk_03_sprint.jpg`, `chk_04_fin2_wall.jpg`, `chk_05_pause.jpg` — усі чіткі.

## 4. Залишилось поза цим релізом
- GitHub Issues **`#13`** і **`#16`** ще не закривались.
- Окрема протифазна генерація `Stride B` для `run_v8` Супермена, повний 2K реген базової 81 пози Хенкока, мікро-блік P2 Мері на правій штанині та 2-вкладковий тест `N-4` на живому HTTPS.
