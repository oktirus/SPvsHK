# 2026-12-27 — Деплой на `oracle-hub` та повне тестування на продакшені (`https://oktirus.site/svh/`)

## 1. Склад релізу (без `git commit` / `git push`)
Оновлено файли у `/opt/svh`:
- `public/audio/bgm-rooftop.mp3` — новий саундтрек арени «Дахи над портом» (`lyria-4` `"Rooftop Rumble"`, `-16.0 LUFS`, `TP -1.4 dBFS`, `1 728 286 B`).
- `public/js/render/control-labels.js` — новий модуль динамічного форматування Xbox-кнопок (`X/A/B/Y/LB/RB/RT/LT`) і кольорових пігулок `.xb-pill`.
- `public/js/main.js` — автовизначення підключеного геймпада (`syncPadPresence()`), динамічна розкладка Xbox у «Прийоми та керування» (+ ручний перемикач), Xbox-історія вводу в «Тренуванні» та opt-in `?debug=1` (вимкнено за замовчуванням).
- `public/js/render/hud.js` — нижня бойова панель у режимі геймпада показує фірмовий спецприйом героя з Xbox-кнопкою.
- `public/style.css` — стилі банера активного пристрою та `.xb-pill`.

## 2. Переддеплойні перевірки (локально)
- `npm test`: **`146/146 PASS`** (включно з `Q-1.9`).
- `python -B .codex/hooks/tests/test_spvshk_hooks.py -v`: **`6/6 OK`**.
- `git diff --check`: `exit 0`; у `public/` `0` бекап/staging/tmp файлів.

## 3. Деплой (`oracle-hub`, `/opt/svh`, порт `8096`)
- **Дата/час:** 2026-12-27, `13:09` за Києвом (`11:09:25Z`).
- **Пакет:** `svh-release-20261227.tgz` (`18 677 174 B`, SHA-256 `801aa9f7ff1c297990991284b8188301ef0f9e27c7490d8d0446558bef163e0e` — ідентичний локально й на сервері; тимчасові архіви видалено).
- **Резервна копія:** `/opt/svh-backups/20261227T110925Z-xbox-rooftop-lyria4/previous.tgz` (`tar -tzf` OK).
- **Сервіс:** `svh.service` — `active / running`, `MainPID`: `470546 → 515812`, `journalctl -u svh.service` без помилок.
- **Побайтова перевірка SHA-256 (`9/9` збіг):**
  - `server.js`: `01506924e1d0da48879c7a31fcb875177c921e86bcc0a8df69b7efb193369602`
  - `public/index.html`: `99a3bfb9bff231abed3d37da61190a109e176c13148144360f76fb187dbe0027`
  - `public/style.css`: `c0d46dc844c81253fe971a699f299997c487d38bd98242825d42c10ea67a7ed7`
  - `public/js/main.js`: `843c295cffd4f4d0c652d786f9758ff4a230b4a0b8fec38699adbadf0b0ead4d`
  - `public/js/render/hud.js`: `ce5ec4ea29980a5967a3b9d32751b888217237349e2fc8969fe9763a0f745764`
  - `public/js/render/control-labels.js`: `fbfe6dd698604f5960614a62f30fdbd1ebacefdbaf2c1ca0d0da1ba01f61fec1`
  - `public/audio/bgm-rooftop.mp3`: `c8bedc02f8b00a2c17e09140c3ecc5dc99696e29e19b043bbf2e601dc83b860e`
  - `public/audio/bgm-park.mp3`: `cf7a8d9dc2084b45d150df74819be4410f37b87a306c85ce3a022180fafda943`
  - `public/sprites/superman-2025-hd.webp`: `bc63b34967445e87973a37fe563fd76f0c860d1b56ec9efe9f511dc0bf7349e1`

## 4. Живе тестування безпосередньо на сервері (`https://oktirus.site/svh/`)
- **HTTPS / кеш / аудіо:** **`14/14`** перевірених маршрутів — **`HTTP 200`**; `ETAG_CTRL="fbfe6dd698604f59"` → **`HTTP 304`**; публічний `https://oktirus.site/svh/audio/bgm-rooftop.mp3` має `1 728 286 B` і точний SHA-256 `c8bedc02...`; `https://oktirus.site/svh/api/score` → `{"total":[0,0],"pending":false}`.
- **Playwright Chrome E2E на `https://oktirus.site/svh/` (`consoleErrors: []`, `pageErrors: []`, `failedRequests: []`):**
  1. **Десктоп (`1920×1080`):** `#debugPadHud` відсутній за замовчуванням (`0`), WebAudio декодував і запустив **`bgm-rooftop.mp3` + `bgm-park.mp3`** (`bgmLoaded: true, bgmPlaying: true`), **`34/34` SFX**, **`11/11` реплік диктора**; тривалий подвійний біг Супермена `v13` (`st='dash', running=true, x=90 → 241`), пауза `Esc` і повернення працюють чисто ([01_prod_select.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/qa_prod_20261227/01_prod_select.png), [02_prod_fight_run.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/qa_prod_20261227/02_prod_fight_run.png), [03_prod_pause.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/qa_prod_20261227/03_prod_pause.png)).
  2. **Xbox-геймпад (`1280×900`):** автовизначення `autoDev: "pad"`, **`161`** кольорова Xbox-пігулка у «Прийоми та керування» (`noRawPKH: true`), у «Тренуванні» історія вводу записала `["LB", "X", "A"]`, нижня панель `X / A / B · LB ЗАХВАТ · ↓→ X ТЕПЛОВИЙ ЗІР · RT БЛОК · RB ОБ’ЄКТ · A+B УЛЬТРА!` і `Menu — меню` ([04_prod_moves_xbox.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/qa_prod_20261227/04_prod_moves_xbox.png), [05_prod_training_xbox.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/qa_prod_20261227/05_prod_training_xbox.png)).
  3. **Живий 2-вкладковий онлайн-матч по WebSocket (`wss://oktirus.site/svh/`):** кімната `LDUCD`, обидві вкладки синхронно зайшли в бій (`simF: 474 / 460`, `ping: 117 / 108 мс`, `delay: 8`, `0` розсинхронів і помилок WS).
  4. **Мобільний touch (`390×844` і `844×390`):** `portOverflow: 0`, `landOverflow: 0`, `#xboxTouchPad` активний ([06_prod_mobile_landscape.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/qa_prod_20261227/06_prod_mobile_landscape.png)).

## 5. Rollback
```bash
sudo tar -xzf /opt/svh-backups/20261227T110925Z-xbox-rooftop-lyria4/previous.tgz -C /opt/svh && sudo systemctl restart svh.service
```
