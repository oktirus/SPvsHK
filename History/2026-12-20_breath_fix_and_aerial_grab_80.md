# Протокол: Виправлення подиху (`#45`) та новий 12-кадровий повітряний захват Супермена (`#68–#79`)

- **Дата:** 2026-12-20 (`Europe/Kyiv`)
- **Статус:** виконано локально, **не закомічено / не запушено / не задеплоєно**
- **Бекап попереднього 68-позного атласу:** [superman-2025_68_backup.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/superman-2025_68_backup.png)

## 1. Виправлення «Крижаного дихання» (`frost_cone`)

- Виміряно реальні пікселі складених губ Супермена у позі `#45` (`public/sprites/superman-2025.png`): **`(+3.45u, 46.55u)`** (раніше `(+4.6, 45.2)` фактично чіпляло підборіддя й комір).
- У [renderer.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/render/renderer.js) прибрано різку вертикальну кромку трапеції (`moveTo(0, -4)..lineTo(0, 5)`). Замість неї додано плавний конус із наростанням альфи від `0` прямо на губах, компактну м'яку пару біля рота, органічні хвилі туману, тонкі хвилясті смужки й кристали льоду. Оновлено й у `z_frost`, і в `alternateFinisher` («Крижана могила»).

## 2. Новий 12-кадровий повітряний захват «Криптонський прес» (`Pose-Guided 12-Frame Split-Row`)

1. **Гайди:** створено [build_grab_guides.py](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/build_grab_guides.py) → [guide_superman_grab_a_3x2.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/guide_superman_grab_a_3x2.png) (`G00..G05`) та [guide_superman_grab_b_3x2.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/guide_superman_grab_b_3x2.png) (`G06..G11`) із кодуванням глибини `GREEN = NEAR`, `BLUE = FAR`, `AMBER = CORE`, `RED = CAPE`.
2. **Генерація у 2 окремих чистих чатах (Native RGBA `1344×756`):**
   - [grab_part_a_6.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/raw/grab_part_a_6.png) (`G00..G05`: кидок-захват, клінч обома руками, присідання-пружина, вибуховий зліт, підйом, зависання з утриманням).
   - [grab_part_b_6.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/raw/grab_part_b_6.png) (`G06..G11`: наведення, повітряний тепловий зір із відкритим обличчям, замах над головою, прискорення кидка вниз, скидання об бетон, супергеройське приземлення).
   - Обидва аркуші пройшли перевірку альфи (`alpha==0` на краях, `clip=0`, без ворога/VFX/тексту).
3. **Пакування `10×8` (`2880×2304`, 80 поз):** [pack_grab_80.py](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/pack_grab_80.py) → [superman-2025_80_staging.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/superman-2025_80_staging.png) → промоутовано в [superman-2025.png](file:///E:/файли/Робота/Game/SPvsHK/public/sprites/superman-2025.png). Усі масштаби `0.775×..0.790×` (`<= 0.80×`), `clip=0` на всіх 12 позах, пози `#0..#67` збережено байт-у-байт. QA-стрічка: [grab_80_qa.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/grab_80_qa.png).
4. **Піксельні зіниці для лазера:** виміряно на `zoom_eyes_74.png` (`#74`: `xL=1.15, xR=2.85, y=53.9`) і `zoom_eyes_75.png` (`#75`: `xL=2.15, xR=3.85, y=52.85`).
5. **Інтеграція в гру:**
   - [core.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/sim/core.js): оновлено траєкторію `stepGrabScene` для `f.ch === 0` — Супермен реально підлітає з ворогом до `f.y = 44u` (`o.y = 46u`), дає лазер на `t = 24..38`, підкидає над головою (`o.y = 72u`), шпурляє об бетон на `t = 50` (`4 + 4 + 6 = 14 HP`, усі правила `matchPoint`, `beam`, `slam`, `clash`, промах по присіду збережено).
   - [superman-2025-atlas.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/render/superman-2025-atlas.js): `SM25_ROWS = 8`, `SM25_POSES = 80`, `grab_try → #68`, `grab_att → #68..#79`, експортовано `SM25_GRAB_EYES`.
   - [renderer.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/render/renderer.js): прив'язка `grab_att` лазера до `SM25_GRAB_EYES` (заряд на `#74`, подвійний промінь на `#75` точно в обличчя/груди цілі з червоно-білими іскрами без жовтих).
   - [superman-2025.test.js](file:///E:/файли/Робота/Game/SPvsHK/tests/superman-2025.test.js): перевірка `2880×2304` і повного проходу всіх 12 поз `#68..#79` у `grab_att`.

## Верифікація

- `npm test`: **121/121 PASS**
- `python -B .codex/hooks/tests/test_spvshk_hooks.py -v`: **6/6 OK**
- `git diff --check`: exit **0**
- Демо-відео `1920×1080`, `60 fps`, `518` кадрів (`8.63 с`, `16.41 MB`, **`0` помилок консолі**):
  [superman_aerial_grab_and_breath_1080p60.mp4](file:///E:/файли/Робота/Game/SPvsHK/docs/superman_aerial_grab_and_breath_1080p60.mp4) (`1.0×` подих + `1.0×` і `0.33×` повтор захвату).
- Візуально підтверджено на `breath_fix_zoom.jpg`, `grab_07_wind.jpg`, `f334.jpg`, `grab_09_overhead.jpg`, `grab_10_slamdown.jpg`, `grab_11_slamend.jpg`, `grab_12_land.jpg`:
  - подих виходить м'яким конусом рівно зі складених губ, без плоскої вертикальної кромки;
  - очі `#74` (заряд) і `#75` (подвійний рубіновий лазер у повітрі) б'ють точно зі зіниць прямо в Хенкока;
  - кидок об бетон і героїчне приземлення `#79` читаються чисто з ударною хвилею й відскоком.

## Залишилось на Wave 2.2

- Хенкок під час захвату ще використовує старі пози `grab_vic` (`#55`/`#56`), тому для ідеального стику кулаків до коміра куртки потрібні окремі пози реакції Хенкока (пакет Wave 2.2).
- На `t=16` (`f315.jpg`) іскра підйому з'являється трохи нижче піднятих рук `#71`, а на `t=46` (`f338.jpg`) Хенкок на ~3 кадри трохи випереджає/відстає від кулаків перед самим ударом об підлогу.
