# 2026-12-26 — Коміт `350e389`, push у `origin/main` і реліз на `oracle-hub` (`oktirus.site/svh/`)

## 1. Підсумок
- Промоутовано `v13_final` (12-кадровий біг Супермена 2025, `gemini-nano-banana-3`, `2K Transparent`, `step=3 / 36t` = 20 FPS, `anchor=[250, 408]`) у `public/sprites/superman-2025-hd.{webp,json}` (бекап `docs/Superman2025Staging/backups/20261226_pre_v13/`) та `public/js/render/superman-2025-atlas.js`.
- Поліровано toast геймпада в `public/js/main.js` (прибрано обрізання `(Vendor: ...` при `slice`).
- **Закомічено й запушено:** **`6ef5d8d..350e389`** (`18` файлів, `+500/-137`; включає `v13_final` + 4 раніше перевірені фікси: тривалий біг, LBS idle на виборі + зріст Супергьорл, захват Мері «Грозовий вихор», мульти-слотовий Xbox-геймпад і `puddleCv`).
- **Локальні перевірки перед пушем:** `npm test` **145/145 PASS**, `test_spvshk_hooks.py` **6/6 OK**, `git diff --check` exit `0`, локальний Chrome Playwright (`1920×1080` + `390×844`): **`0` помилок консолі / мережі, `docOverflow: 0`**.

## 2. Деплой (`oracle-hub`, `/opt/svh`, порт `8096`)
- **Дата/час:** 2026-12-26, `19:22` за Києвом (`17:22:19Z`).
- **Пакет:** `svh-release-20261226.tgz` (`18 064 430 B`, SHA-256 `bbe59682eea62e6c7d1d6ad11901ce8cb3724f496cbc7c69553d8a33f363d83d` — ідентичний локально й на сервері; тимчасовий архів видалено локально та з `/tmp/`).
- **Резервна копія:** `/opt/svh-backups/20261226T172219Z-run-v13/previous.tgz` (`tar -tzf` OK).
- **Сервіс:** `svh.service` — `active / running`, `MainPID`: `348594 → 470546`.
- **Рахунок онлайн:** `{"total":[0,0],"pending":false}` (збережено в `StateDirectory=svh`).
- **Побайтова перевірка SHA-256 (8/8 збіг):**
  - `server.js`: `01506924e1d0da48879c7a31fcb875177c921e86bcc0a8df69b7efb193369602`
  - `public/js/main.js`: `5a80c56430609c0a7ff183f3bdf85ae230bfbf4a03dfed4765958388d8ceabc8`
  - `public/js/sim/core.js`: `29c92aa2ce03a306ac175aec39e170d68c028d78c82f4cf38efeaea552cabcce`
  - `public/js/render/renderer.js`: `fa14ad54b014510e8e8e50535007db74f117541ced5489632de9c3a3f04bc820`
  - `public/js/render/hud.js`: `0b2613c7af6975e29343952900b2abf89cf83ba0bc9f68fe39ebffa790ff0678`
  - `public/js/render/superman-2025-atlas.js`: `ad9d2a335ed5e213cc5da69a878d00f67eb1e942f8736d6e4bd0a9c7ced241b5`
  - `public/sprites/superman-2025-hd.json`: `8de83975fdb0ea69cb49e7cb333636023462850619616b8902ae0d2c3323df59`
  - `public/sprites/superman-2025-hd.webp`: `bc63b34967445e87973a37fe563fd76f0c860d1b56ec9efe9f511dc0bf7349e1`

## 3. Верифікація на живому продакшені (`https://oktirus.site/svh/`)
- **`9/9`** перевірених HTTPS URL — **`HTTP 200`**.
- **`ETag` / `304`**: `ETAG="29c92aa2ce03a306"`, `HTTP_304=304`.
- **`superman-2025-hd.json` на проді:** `qa.run_v13` підтверджено (`max_scale: 0.716`, `anchor_x: 250`, `max_head_y_delta: 2`, `post_webp_green_halo/magenta_halo/clipped: 0`).
- **Живий Chromium Playwright на `https://oktirus.site/svh/`:** `consoleErrors: []`, `pageErrors: []`, `failedRequests: []`, візуально перевірено `prod_01_select.png` і `prod_02_run_v13.png`.

## 4. Rollback
```bash
sudo tar -xzf /opt/svh-backups/20261226T172219Z-run-v13/previous.tgz -C /opt/svh && sudo systemctl restart svh.service
```
