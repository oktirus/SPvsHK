# Протокол: виправлення Codex-рев'ю, коміт `b0b58dc` і деплой на `oracle-hub` (19 грудня 2026)

## Підсумок
Усі зауваження read-only рев'ю Codex (`ctx_eee5ac958e1a`, `gpt-6.1-sol`) виправлено, зміну закомічено й запушено в `origin/main` (**`b0b58dc`**), а також задеплоєно на **`oracle-hub`** (`https://oktirus.site/svh/`).

## Виправлення рев'ю (у `b0b58dc`)
- **P1 (`public/js/render/renderer.js`):** спільний Z-order бійців (legacy + HD) та VFX/променів/спалахів через `this.lowFx`.
- **P2 (`public/js/render/hd-atlas.js`):** явне скидання `globalAlpha = 1` і `fillStyle = '#000000'` перед `destination-out` у `dissolve` (прибрано 42% залишковий «привид» жертви після фаталіті Мері).
- **P2 (`public/js/render/mary-embrey-atlas.js`):** незалежне завантаження optional-асетів фури через `.catch(() => null)`, щоб помилка 404/decode не ламала атлас бійця.
- **P2 (`public/js/render/renderer.js`):** rotated AABB `floorLim` для уламків фури (`abs(sin)*lw/2 + abs(cos)*lh/2`), щоб причіп і кабіна не провалювалися під підлогу.
- **P2 (`public/lab/`):** перенесено `public/lab/{hancock,java-poses,superman}` у `docs/legacy-labs/`.
- **P3:** перенесено `23` legacy-спрайти (`10.95 MB`) у `docs/legacy-sprites/`, додано `tools/build_truck_parts.py`, оновлено `.gitignore` (`__pycache__/`, `*.pyc`), оновлено `docs/ASSET_RIGHTS_REGISTER.md` і розширено `tests/hd-fighters.test.js`.
- **Рішення власника:** командний онлайн-рахунок `server.js:105` (`ch % 2`) залишено як `[Криптон, Хенкок]`.

## Локальна верифікація (до коміту)
- `npm test`: **121/121 PASS** (`11.50 s`).
- `python -B .codex/hooks/tests/test_spvshk_hooks.py -v`: **6/6 OK** (`0.71 s`).
- `git diff --check`: exit `0`.
- Браузер QA (`localhost:8097`, `1920×1080`, `console: []`, `atlasErrors: []`): перевірено вибір бійців, Z-order і фінал фаталіті Мері (`t=109`).

## Деплой (`oracle-hub`, `/opt/svh`)
- **Дата/час:** 2026-12-19, 21:51 за Києвом.
- **Пакет:** `svh-release-20261219.tgz` (`14 872 629` байт, SHA-256 `9530d353db5d6d25769927d6fd36fa8b08c0c98340ae1c4fea110372dbd1707b` — збігся на ПК і сервері).
- **Резервна копія:** `/opt/svh-backups/20261219T195154Z-nEiKTMXm/previous.tgz` (`23M`).
- **Сервіс:** `svh.service` — `active (running)`, `MainPID`: `739 → 26210`.
- **Побайтова перевірка (SHA-256 локально == сервер):** усі 10/10 файлів збіглися (`server.js`, `renderer.js`, `hd-atlas.js`, `supergirl-2026-atlas.js`, `mary-embrey-atlas.js`, `supergirl-2026-hd.webp`, `mary-embrey-hd.webp`, `mary-truck-parts.webp`, `mary-truck-parts.json`, `portraits.png`).
- **Публічні HTTP-перевірки (`https://oktirus.site/svh/...`):** 11/11 актуальних URL → **HTTP 200**; архівовані `/svh/sprites/superman-rig.json` та `/svh/lab/superman/` → **HTTP 404**.
- **Онлайн-рахунок:** до і після деплою `{"total":[0,0],"pending":false}`.
- **Прибирання:** `/tmp/deploy_svh.sh`, `/tmp/svh-release-20261219.tgz` на сервері та локальний тимчасовий tarball видалено.

## Примітка про запуск скрипта
- Перший запуск `deploy_svh.sh` завершився помилкою форматування через PowerShell escaping `\$rc` у хвостовому рядку `ssh`, але сам скрипт відпрацював до кінця; `du` всередині скрипта не зміг прочитати `/opt/svh-backups/.../previous.tgz` без `sudo` (розмір `23M` підтверджено окремо через `sudo ls -lh`).

## Не перевірялося на живому сайті
- Живий браузерний прогін на `https://oktirus.site/svh/` (WebSocket-кімната, консоль, мережа, обидва напрямки бою).
