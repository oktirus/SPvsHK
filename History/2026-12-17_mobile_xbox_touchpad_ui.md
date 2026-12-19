# Протокол 2026-12-17 — Issue #6: Сенсорний мобільний геймпад Xbox і адаптивна таблиця прийомів

## Мета
Реалізувати зручне сенсорне керування зі смартфона у стандартній розкладці Xbox Touch Controller і усунути горизонтальне переповнення таблиці прийомів на ширині 390 px.

## Що виконано
1. **Модуль [public/js/touch-pad.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/touch-pad.js):**
   - Ізольовано чисті функції `stickToMask(dx, dy, radius, deadzone)` (мертва зона `0.24`, 8 напрямків із діагоналями `22.5°`) і `touchButtonsToMask(activeIds, phase)` (`select`/`matchEnd` vs `fight`).
   - Мультитач-контролер `createTouchPad` на `PointerEvent` (`pointerId`) з фіксацією швидких тапів між кадрами 60 Гц (`tapIds`/`tapDirs`), підсвіткою кнопок `.active`, зсувом ручки стіка `.xb-nub` і безпечним `capturePointer` (`try/catch`) + слухачами на `window`.
2. **Розмітка та адаптивний CSS ([public/index.html](file:///E:/файли/Робота/Game/SPvsHK/public/index.html), [public/style.css](file:///E:/файли/Робота/Game/SPvsHK/public/style.css)):**
   - Додано `#xboxTouchPad`: кнопка меню `≡` у верхньому лівому куті, `LT` (`Блок`) і круглий стік руху ліворуч, плечові тригери `LB` (`Захват`), `RT` (`Блок`), `RB` (`Об'єкт`) і кольоровий ромб Xbox (`Y`/`X`/`B`/`A`) праворуч у напівпрозорому *Urban Street Ink* стилі.
   - У портретному режимі `@media (orientation: portrait)` полотно `#game` підіймається у верхню зону, залишаючи нижній простір повністю під геймпад без перекриття бійців і HUD. У ландшафті (`max-height: 520px`) контролер компактно сідає по нижніх кутах, не закриваючи таймер і ногу бійців.
   - Додано `.table-wrap` (`overflow-x: auto`) і `table.keys-table { min-width: 460px }` на `@media (max-width: 700px)` у `#movesBody`.
3. **Інтеграція у [public/js/main.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/main.js):**
   - Автоматичне ввімкнення за `pointer: coarse` або першим `touchstart` + ручний перемикач `#touchToggle` у меню (`авто` / `увімкнено` / `вимкнено`).
   - При активному сенсорному геймпаді перемикає `app.inputDevice = 'pad'`, приховує дублюючий `#hint` і підмішує `touchPad.sample(S.ph)` у `tick()` для `cpu`, `training`, `local` і `online`.
4. **Автотести ([tests/touch-pad.test.js](file:///E:/файли/Робота/Game/SPvsHK/tests/touch-pad.test.js)):**
   - Додано 3 тести на 8-напрямковий стік, розкладку Xbox в обох фазах (зокрема `X+A` Drive і `A+B` Ultra) та перевірку наявності контролів/стилів.

## Верифікація
- `npm test` — **117/117 PASS** (`0` fail).
- `python -B .codex/hooks/tests/test_spvshk_hooks.py -v` — **6/6 PASS**.
- Playwright (`http://127.0.0.1:8088/`):
  - `390×844`: `#moves` (`docOverflow = 0`, `modalOverflow = 0`, `keysWrapCW = 329`, `keysWrapSW = 460`), `canvasStickOverlap = false`, `RB` змінив арену `0 → 1`, стік перемкнув героя `0 → 1`, `A` запустив бій, `≡` повернув у `#menu`.
  - `844×390`: компактне розташування, `docOverflow = 0`, без перекриття таймера й ніг бійців.
  - Консоль: **0 errors, 0 warnings**.
