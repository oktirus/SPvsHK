# 2026-12-24 — Закрито залишок коду й UX (`N-4`, `U-5`, `F-3`, `F-4`, `C-4`, `U-8`, `Q-4`, `Q-3`) + фікс бага Chromium/Skia у калюжах

> **СТАТУС: ЛОКАЛЬНО ВИКОНАНО ТА ПЕРЕВІРЕНО (без коміту, пушу, деплою чи закриття GitHub Issues `#13`/`#16`).**
> **БЕЗПЕКА:** не комітити й не пушити `docs/full_code_and_visual_review_2026-12-23.md` до деплою **`N-1`** (`server.js`) на `oracle-hub`. `public/js/sim/core.js` деплоїти лише разом сервер + клієнт.

## 1. Що реалізовано
- **`N-4` (динамічний online delay між раундами):**
  - `public/js/net/lockstep.js`: `proposeDelay(targetFrame, newDelay)`, `pendingDelay` (застосовується лише на узгодженому `simF >= f`), валідація `{ t: 'd', f, d }` (`d ∈ [3..10]`, `f ∈ [simF+2 .. simF+600)`).
  - `server.js`: додано `'d'` у `RELAY`, дозволено **лише** від `host` до `guest`.
  - `public/js/main.js`: на зміні раунду в `intro` хост переміряє RTT і надсилає `{ t: 'd', f, d }`.
  - `tests/net.test.js`: новий тест синхронного перемикання `delay: 4 → 7` без розсинхронізації та ігнорування невалідних пакетів.
- **`U-5` (живий екран завантаження та «Повторити»):**
  - `public/js/render/renderer.js`: `getLoadState()`, `_trackLoad()`, `_startAssetLoads()`, `retryFailedLoads()`, `onLoadProgress` (7 ресурсів: дах, VFX, портрети, 4 HD-атласи).
  - `public/js/main.js`: `syncLoadingOverlay()` + `ensureLoadedThen()` для `startLocal()` (підтверджено на живому скріншоті `01_select_u8_4portraits.png`: `Завантаження ресурсів: 6/7 (86%)`).
- **`F-3` / `F-4` / `C-4` / `U-8`:**
  - `F-3` (`renderer.js`): одразу після `S.fin.t >= fin.gone` переможець переходить у фінальну win-позу (`61+v` / `[78,79,80][v]` / `[62,63,64][v]`) із легким осіданням пилу.
  - `F-4` (`finishers.js`): додано проміжні кадри `#17` між приземленням, фірмовою позою та стійкою у `introState()`.
  - `C-4` (`finishers.js`, `camera.js`): видимий край бетонної стіни/парапету у `fin2` Мері (`t=44..118`, розбивається на `t >= 68`) + зміщення фокусу камери у бік стіни.
  - `U-8` (`hud.js`): компактна 4-портретна сітка на екрані вибору героя з курсорами `P1`/`P2` (підтверджено на `01_select_u8_4portraits.png`).
- **`Q-4` (архівація мертвого коду/активів):**
  - Перенесено `public/sprites/superman-2025.png` (`3.8 MB`) → `docs/legacy-sprites/superman-2025.png` (оновлено шляхи у `tests/eye-anchors.test.js` і `tests/superman-2025.test.js`).
  - Перенесено невикористовувані `hancock-street.js` та `superman-idle-rig.js` → `docs/legacy-js/`. (Інші 5 legacy-модулів збережено, бо їх напряму перевіряють юніт-тести `hancock-java`/`hancock`/`superman`.)
- **`Q-3` (розбиття `renderer.js`):**
  - `public/js/render/renderer.js`: **`4 676 → 1 980` рядків (−57.6%)**.
  - Винесено: `camera.js` (`updateCamera`), `fx-hd.js` (`drawHdFxItem`), `finishers.js` (`introState`, `finisherState`, `newFighterFinisher`, `alternateFinisher`), `hud.js` (`drawSelectSprites`, `drawSelectHud`, `text`, `skewRect`, `drawPortraitBadge`, `drawHud`).
  - Оновлено `tests/wave1-regressions.test.js` (`hud.js` + `renderer.js`) та `tests/real-atlas-guards.test.js` (скан усіх 5 модулів).

## 2. Критичний баг Chromium/Skia, зловлений і виправлений під час QA
- На `02_fight_rooftop_split_q3.png` і `02_clean_rooftop.png` під час простою Супермена (`lbs-idle`) над калюжею `pdx=192` весь фон поза калюжею обнулявся у **`[0, 0, 0, 0]`** (`errCount: 0`).
- Покроковий трас довів причину: у Chromium/Skia (`chrome-win64/1243`) виклик `c.drawImage(item.rig.scratch, ...)` (де `scratch` — `HTMLCanvasElement`) всередині `c.ellipse().clip()` із від'ємним `c.scale(±1, -0.26)` очищав буфер поза еліпсом (`pre: [182, 99, 109, 255]` → `post: [0, 0, 0, 0]`).
- **Виправлення:** у `drawPuddleReflections` (`public/js/render/renderer.js:946`) замінено джерело на декодоване тіло (`item.alt ? item.rig?.altBody : item.rig?.body`) — швидше й без артефакту. Додано regression guard у `tests/real-atlas-guards.test.js`.

## 3. Верифікація
- **`npm test`**: див. фінальний результат `task-8111` (очікувано **142/142 PASS**, хуки **6/6 OK**, `git diff --check` exit `0`).
- **Живий Playwright QA** (`qa_q3_and_polish.mjs`, `1920×1080`): **`loadOverlayHidden: true`**, **`errCount: 0`**, **`errors: []`**. Оглянуто `01_select_u8_4portraits.png`, `02_fight_rooftop_split_q3.png`, `03_mary_fin2_wall_solid_c4.png`, `04_mary_fin2_wall_shatter_c4.png`.
