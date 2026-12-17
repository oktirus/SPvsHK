# 2026-12-17 — Правило блоку для MK-захвату, імена основних героїв та нова 4K арена «Міський парк»

## Виконані зміни

### 1. MK-спецзахват (`U` / Xbox `LB`) проти сидячого блоку (`public/js/sim/core.js`, `public/js/main.js`)
- У `tryCommand` для `BTN.GRAB` додано перевірку присіду суперника (`realO.st === 'crouch' || ((realO.st === 'block' || realO.st === 'bstun') && realO.bc) || (realO.st === 'atk' && mv(realO).crouch)`):
  - **Стоячий блок (`BTN.B`):** спецзахват пробиває його й запускає скриптову сцену.
  - **Сидячий блок (`BTN.D | BTN.B`) або присід (`BTN.D`):** спецзахват упритул промахується у `grab_try`, не зачепивши суперника.
- Оновлено опис у довідці «Прийоми та керування» в [public/js/main.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/main.js) і додано перевірку в [tests/grab.test.js](file:///E:/файли/Робота/Game/SPvsHK/tests/grab.test.js).

### 2. Імена основних героїв без цифр (`public/js/sim/data.js`, тести)
- У `ROSTER` замінено `СУПЕРМЕН 2025` / `ХЕНКОК 4` на **`СУПЕРМЕН`** (`Людина зі сталі`) і **`ХЕНКОК`** (`Герой Лос-Анджелеса`) без зміни `ch` чи посилань на атласи (`superman-2025` / `hancock-street`).
- Оновлено відповідні перевірки в [tests/superman-2025.test.js](file:///E:/файли/Робота/Game/SPvsHK/tests/superman-2025.test.js) та [tests/hancock-street.test.js](file:///E:/файли/Робота/Game/SPvsHK/tests/hancock-street.test.js).

### 3. Нова динамічна 4K арена «Міський парк» та 4 паркові предмети
- **Генерація та пакування ([docs/Park4KStaging/build_park.py](file:///E:/файли/Робота/Game/SPvsHK/docs/Park4KStaging/build_park.py)):**
  - 4K майстер у comic-inked cel-shaded стилі [docs/park-4k.png](file:///E:/файли/Робота/Game/SPvsHK/docs/park-4k.png) (`3840×2160`).
  - Безшовні ігрові шари [public/sprites/stage-park-bg.webp](file:///E:/файли/Робота/Game/SPvsHK/public/sprites/stage-park-bg.webp) (`1616×720`, паралакс `0.35×`) і [public/sprites/stage-park-floor.webp](file:///E:/файли/Робота/Game/SPvsHK/public/sprites/stage-park-floor.webp) (`2240×256` 1:1 променад і балюстрада).
  - 4 інтерактивні предмети [public/sprites/park-props.png](file:///E:/файли/Робота/Game/SPvsHK/public/sprites/park-props.png) (`512×128`, Native RGBA, `halo=0`, `low_dust=0`, `stray_islands=0`) + 4×2 руйнування [public/sprites/park-props-break.png](file:///E:/файли/Робота/Game/SPvsHK/public/sprites/park-props-break.png) (`640×320`):
    1. `bench` — **Паркова лавка** (`x: 142`, важкий кидок по дузі, `11` dmg).
    2. `trashbin` — **Смітник** (`x: 202`, швидкий кидок по дузі, `8` dmg).
    3. `hydrant` — **Пожежний гідрант** (`x: 362`, кидок із підкиданням у джагл `[1.3, 5.2]` + прорив водяного гейзера, `9` dmg).
    4. `scooter` — **Електросамокат** (`x: 422`, швидкий горизонтальний пуск на рівні корпуса з електро-іскрами, `10` dmg).
- **Динамічний фон (`public/js/render/stage.js`) і перемикання арен:**
  - Анімовані струмені й брижі центрального фонтана, мерехтливе світіння 4 паркових ліхтарів, золоті сутінкові світлячки, птахи в призахідному небі й кружляння осіннього листя поверх балюстради (строго в рендері, без впливу на детермінізм `sim/`).
  - У `padBits` додано `BTN.USE` (`RB` / `View`) під час фази `select` для перемикання між аренами `Дахи над портом` та `Міський парк` з Xbox-геймпада, у `renderer.js` — `groundY` та тематичні VFX ударів.
  - Зафіксовано `SP-BG-002` у [docs/ASSET_RIGHTS_REGISTER.md](file:///E:/файли/Робота/Game/SPvsHK/docs/ASSET_RIGHTS_REGISTER.md).

## Верифікація
- `npm test` — **86/86 PASS** (`0` помилок, оновлені `tests/grab.test.js`, `tests/arenas.test.js`, `tests/audio.test.js`, `tests/superman-2025.test.js`, `tests/hancock-street.test.js`).
- `python -B .codex/hooks/tests/test_spvshk_hooks.py -v` — **6/6 PASS**.
- Реальний браузер (Playwright `http://127.0.0.1:8088/`): перевірено перемикання на `МІСЬКИЙ ПАРК` клавішею `E`, імена `СУПЕРМЕН` / `ХЕНКОК` без цифр у виборі й HUD, промах захвату `U` по сидячому блоку (`grab_try`) та пробиття стоячого (`grab_att`), кидок і руйнування пожежного гідранта (`-9` HP + підкидання + водяний гейзер) та консоль (`0` помилок, `0` попереджень). На `oracle-hub` зміни ще не викатувалися.
