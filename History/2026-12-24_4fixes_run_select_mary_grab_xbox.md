# Протокол: 4 фікси (біг, екран вибору, захват Мері, Xbox-геймпад) + фікс калюж `puddleCv`

- **Дата:** 2026-12-24 (`Europe/Kyiv`)
- **Базовий коміт (origin/main і прод `oracle-hub`):** `6ef5d8d`
- **Стан:** локально виправлено й перевірено, **без коміту / пушу / деплою** (очікує підтвердження Майстра Іллі).

## 1. Що виправлено

1. **Тривалий біг після подвійного тапу (`public/js/sim/core.js`, 4 атласи, `public/js/render/renderer.js`):**
   - Додано поле `running: false` у стан бійця та при вході в `dash`.
   - У `case 'dash'`: якщо `f.dd > 0 && f.t >= 9 && fwdHeld`, активується `f.running = true` і біг триває зі швидкістю `f.face * C.dashV * 0.92` до відпускання «вперед», із можливістю скасування в блок/удар/спецприйом (`t >= 5`).
   - В атласах (`superman-2025`, `hancock-street`, `supergirl-2026`, `mary-embrey`): умова `if (f.running || t < 10)` крутить 12-кадровий цикл безперервно, зберігаючи гальмівну фазу `t === 10` при `!f.running`.
   - `walkTrack` у `renderer.js` відстежує `f.st === 'walk' || (f.st === 'dash' && f.dd > 0)` для гальмування й пилу при відпусканні.

2. **Екран вибору героя: плавний LBS idle + усунення зменшення Супергьорл (`public/js/render/hud.js`, `lbs-idle-core.js`, `renderer.js`):**
   - Причина зменшення Супергьорл при підтвердженні (`ГОТОВИЙ!`): різна висота кадрів `#12 stand` vs `#35 win` (`supergirl-2026`: `317 px` vs `290 px`, `1.093×` через піднятий кулак; у решти: `superman-2025` `1.000×`, `hancock-street` `0.988×`, `mary-embrey` `0.973×`) + попередній `scale: s.ok ? 1.31 : 1.46` (`−10%` при підтвердженні, сумарно `−18%`).
   - Додано опційний параметр `scale = 1` у `drawLbsIdleRig()`, підключено `type: 'lbs-idle'` на екрані вибору при `!s.ok && this.idleRigs?.[slot.atlas]`.
   - Уніфіковано `SELECT_SCALE = 1.42` і компенсовано `SELECT_WIN_SCALE`: `{ 'superman-2025': 1.42, 'hancock-street': 1.41, 'supergirl-2026': 1.55, 'mary-embrey': 1.39 }`.
   - Опущено заголовок `ОБЕРИ ГЕРОЯ` (`y=58 → y=64`, текст `67 → 73`), щоб не обрізався зверху.

3. **Новий кінематографічний захват Мері Ембрі «ГРОЗОВИЙ ВИХОР» (`public/js/sim/core.js`, `mary-embrey-atlas.js`, `renderer.js`):**
   - `stepGrabScene` (`ch === 3`): 60 тіків, рівно **14 HP** (`4+4+6`), лише детермінована цілочисельна математика: поштовх долонею (`t=0..14`, `o.y 0→12`, `4 HP`), підйом у спіральному смерчі (`t=15..28`, `o.y 12→48`, `4 HP`), утримання під грозовою хмарою (`t=29..39`), телекінетичний кидок об бетон (`t=40..46`, `o.x → +38u`, `wb=1`, `6 HP`).
   - Озвучено банером `'ГРОЗОВИЙ ВИХОР'`, обертанням жертви `rot`, синім контуром `opStorm`, `hd_wind_funnel` (`t=14..44`), `hd_storm_cloud` (`t=16..42`), посиленою `hd_lightning_bolt` (`t=21..36`, `scale: 1.32`, `dur: 14`, `(f.t-21)%8`), ударною хвилею `hd_quake_burst` + `shockwave` + тріщиною + брижами калюж (`t=46`).
   - Пози `grab_att` (`53 → 45 → 46 → 47 → 48 → 34 → 14`) і `grab_vic` (`26 → 57 → 27`).

4. **Автовизначення та мапінг Xbox-геймпада (`public/js/main.js`):**
   - Причина: `padBits` і `pollGamepadSystem` жорстко читали `navigator.getGamepads()[0]`, пропускаючи Bluetooth/Windows 11 Xbox-контролери на слотах `1..3`, без подій `gamepadconnected`/`gamepaddisconnected`, без non-standard D-pad hat (`axes[9]`) і без перевірки `o.value > 0.35`.
   - Додано `getConnectedPads()` (сканує всі слоти, пріоритет `standard`/Xbox/XInput/`045e`), `getPadAt(logicalIdx)`, `readPadDirs(gp, dz)` (`axes[9]` + deadzone `0.38` + `value > 0.35`), `btn(9) || btn(16)` для Menu/Pause, `showPadToast()` і слухачі `gamepadconnected`/`gamepaddisconnected`.

5. **Бонусний постійний фікс бага Chromium/Skia у калюжах (`public/js/render/renderer.js`):**
   - На `06_mary_grab_slam_t46.png` відтворився рідкісний баг `clip() + scale(y < 0)` на `pdx=192` навіть для звичайних `hd`-спрайтів (обнуляв фон поза еліпсом калюжі).
   - `drawPuddleReflections` переведено на окремий багаторазовий offscreen-буфер `this.puddleCv` (`clip()` + `scale(..., -0.26)` виключно в offscreen), з подальшим копіюванням через `c.drawImage(pcv, ...)`.

6. **Регресійні тести (`tests/real-atlas-guards.test.js`):**
   - `Q-1.6`: тривалий подвійний тап бігу (`st==='dash'`, `running===true` на тіку 40, зупинка при відпусканні).
   - `Q-1.7`: захват Мері «Грозовий вихор» (`maxY >= 46`, рівно `14 HP` → `hp===86`, чисте повернення).
   - `Q-1.8`: `lbs-idle` на виборі героя, `'supergirl-2026': 1.55`, `getConnectedPads`, `gamepadconnected`.
   - `Q-1.5`: оновлено перевірку `this.puddleCv` та відсутність `item.rig.scratch` в активному коді.

## 2. Перевірка (докази)

- **`npm test`:** exit `0` — **`145/145 PASS`**, `0 fail/cancelled/skipped/todo` (`29 327.58 ms`).
- **`python -B .codex/hooks/tests/test_spvshk_hooks.py -v`:** **`6/6 OK`** (`7.944 s`).
- **`git diff --check`:** exit `0` (лише LF/CRLF попередження Git на Windows).
- **Живий Playwright QA (`scratch/qa_4fixes.mjs`):** exit `0`, **`errCount: 0`**,
  - `runState`: `{ st: "dash", running: true, t: 20, x: 224 }`,
  - `padTest`: `{ toast: "🎮 Підключено: Xbox Wireless Controller (STANDARD (слот 2)", dev: "pad" }` (mock Gamepad у слоті `2`, слоти `0` і `1` порожні),
  - `padState`: `{ dev: "pad", hint: "Menu — меню" }`.
- **Візуально перевірені скріншоти:**
  - `02_select_sg_confirmed.png`: Супермен у плавному LBS idle, Супергьорл у `ГОТОВИЙ!` не зменшилась, заголовок `ОБЕРИ ГЕРОЯ` не обрізаний.
  - `05_mary_grab_tornado_t28.png`: Мері у телекінетичній позі, Хенкок у вихорі під хмарою, яскрава блакитно-біла блискавка.
  - `06_mary_grab_slam_t46.png`: фон даху повністю цілий (баг `puddleCv` усунено).
- **Додаткова перевірка долучених скріншотів старих багів (read-only):**
  - `public/sprites/superman-2025-hd.webp` (`pose_00..pose_11`): плащі на всіх 12 кадрах бігу суцільні, без зрізів; `CAPELESS_SPRITE_IDS` у `superman-cape-trail.js` порожній (`new Set()`).
  - У `public/js/` немає жодного активного виклику `spawnVfx` (`haste_trail`, `lightning_strike`, `fillRect`-парканчик `quake` замінені на `hd_ram_cone`, `hd_lightning_bolt`, `hd_quake_spike`); лишився лише `drawVfxSprite(..., 'frost_breath', ...)` як fallback для legacy (не `superman-2025`).
  - `pose_27` Супермена має голову ліворуч; у Canvas 2D (`y` вниз) поворот `+face * π/2` (`vic.t <= 118`) ставить голову **догори**, а `-face * π/2` (`vic.t > 118`) — **вниз** (для сценарію «У небо й головою вниз»).

## 3. Залишкові примітки

- **Фізичний Xbox-контролер:** виявлення на слоті `2` перевірено mock `Gamepad` у Chromium; реальний контролер потрібно перевірити на `https://oktirus.site/svh/` після деплою (натиснути будь-яку кнопку для пробудження Web Gamepad API; на HTTP LAN-IP браузер блокує `navigator.getGamepads()`).
- **Дрібна косметика:** у рядку toast-сповіщення геймпада є зайва відкрита дужка `(STANDARD (слот 2)`.
- Не закомічено й не задеплоєно — очікується рішення Майстра Іллі.
