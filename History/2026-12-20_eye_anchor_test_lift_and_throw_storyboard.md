# Протокол: Автотест зіниць (`SM25_EYES`), підйом за комірець (`#75 × #68 v2`) і розкадровка повітряного кидка (`Split-Row`)

- **Дата:** 2026-12-20 (`Europe/Kyiv`)
- **Статус:** виконано локально, **не закомічено / не запушено / не задеплоєно**

## 1. Лазери строго на очах + автотест

- **Першопричина зміщення:** `drawSuperman2025` малює комірку зі зсувом `dy = SPR_OY + 2 - ANCHOR_Y` (`+2 px` = `-0.5u` по `y`), а старі координати не враховували цей зсув (плюс `#60` сиділа на `1.4u` нижче — на щоці/носі!).
- У [superman-2025-atlas.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/render/superman-2025-atlas.js) винесено єдину таблицю `SM25_EYES` (усі 5 лазерних поз, виміряних за реальною формулою `py = 270 - y * 4, px = 144 + x * 4`):
  - `#20`: `4.25 / 6.10, y=55.85`
  - `#44`: `1.15 / 2.88, y=51.35`
  - `#60`: `3.85 / 5.95, y=53.95`
  - `#74`: `1.00 / 2.75, y=53.35`
  - `#75`: `2.15 / 3.85, y=52.25`
- Усі 5 місць у [renderer.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/render/renderer.js) переведено на `SM25_EYES`.
- Створено [tests/eye-anchors.test.js](file:///E:/файли/Робота/Game/SPvsHK/tests/eye-anchors.test.js) (чистий Node PNG RGBA декодер): читає реальні пікселі `public/sprites/superman-2025.png` і **гарантовано падає**, якщо хоча б одна зіниця потрапляє в прозоре тло, світлу шкіру чола/щоки чи не має темної зіниці / червоного ока поруч.

## 2. Підйом за комірець (`[Image #2]` замість `[Image #3]`)

- У [superman-2025-atlas.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/render/superman-2025-atlas.js) (`grab_att` `t=13..25`) замінено «дай п'ять» `#71..#73` на `#75` (кулаки на комірці).
- У [hancock-street-atlas.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/render/hancock-street-atlas.js) (`grab_vic` `t=13..38`) замінено `#67` на `#68 v2` (зібраний комірець).
- У [core.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/sim/core.js) (`t=13..22`) зафіксовано `o.x = f.x + f.face * 22`, `o.y = f.y` — ідентичний стик від відриву від землі до лазера.
- У [renderer.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/render/renderer.js) спалах `t=16` перенесено в точку стискання комірця (`atk.x + atk.face * 20, atk.y + 45`).

## 3. Розкадровка логічного кидка з повітря (`Split-Row NEAR/FAR`)

- Створено [build_aerial_throw_storyboard.py](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/build_aerial_throw_storyboard.py) → [guide_aerial_throw_split_row_3x2.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/guide_aerial_throw_split_row_3x2.png):
  - `T01 (t=38)`: утримання комірця після лазера (`0 px` зазору);
  - `T02 (t=41)`: підтягування по дузі вгору-назад до плечей, корпус ворога розвертається;
  - `T03 (t=44)`: широкий замах над головою по тому ж радіусу рук;
  - `T04 (t=47)`: силовий кидок вниз під `-45°` із зафіксованим комірцем;
  - `T05 (t=49)`: розтискання пальців і вільне падіння останніх `12u` до точки удару;
  - `T06 (t=50–56)`: плаский відскок `#70` об бетон + героїчне приземлення `#79`.
- **Нові спрайти для `T02..T05` ще НЕ генерувалися** — чекає підтвердження розкадровки власником.

## Верифікація

- `npm test`: **122/122 PASS** (включно з новим `tests/eye-anchors.test.js`)
- `python -B .codex/hooks/tests/test_spvshk_hooks.py -v`: **6/6 OK**
- `git diff --check`: exit **0**
- Відео `1080p60`: [superman_aerial_grab_and_breath_1080p60.mp4](file:///E:/файли/Робота/Game/SPvsHK/docs/superman_aerial_grab_and_breath_1080p60.mp4) (`16.22 MB`, `0` помилок)
- Підтверджено візуально на `verified_wind_eyes_zoom.jpg` (`#74`), `verified_eyes_zoom.jpg` (`#75`) і `grab_04_takeoff.jpg` (підйом за комірець).
