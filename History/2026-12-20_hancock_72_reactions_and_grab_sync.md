# Протокол: Wave 2.2 — 12 нових реакцій Хенкока (`#60–#71`) і парне зшивання повітряного захвату

- **Дата:** 2026-12-20 (`Europe/Kyiv`)
- **Статус:** виконано локально, **не закомічено / не запушено / не задеплоєно**
- **Бекап попереднього 60-позного атласу Хенкока:** [hancock-street_60_backup.png](file:///E:/файли/Робота/Game/SPvsHK/docs/HancockStreetStaging/hancock-street_60_backup.png)

## Що зроблено

1. **Гайди (`Pose-Guided 3×2`):** [build_react_guides.py](file:///E:/файли/Робота/Game/SPvsHK/docs/HancockStreetStaging/build_react_guides.py) → [guide_hancock_react_a_3x2.png](file:///E:/файли/Робота/Game/SPvsHK/docs/HancockStreetStaging/guide_hancock_react_a_3x2.png) (`R00..R05`) та [guide_hancock_react_b_3x2.png](file:///E:/файли/Робота/Game/SPvsHK/docs/HancockStreetStaging/guide_hancock_react_b_3x2.png) (`R06..R11`).
2. **2 окремі чисті генерації Native RGBA (`1344×756`, `alpha=0`, `clip=0`):**
   - [hancock_react_a_6.png](file:///E:/файли/Робота/Game/SPvsHK/docs/HancockStreetStaging/raw/hancock_react_a_6.png): `#60 hit_face_snap`, `#61 hit_hook_side`, `#62 hit_gut_fold`, `#63 hit_uppercut`, `#64 air_knockback`, `#65 air_tumble`.
   - [hancock_react_b_6.png](file:///E:/файли/Робота/Game/SPvsHK/docs/HancockStreetStaging/raw/hancock_react_b_6.png): `#66 grab_collar_hold`, `#67 grab_dangling_lift`, `#68 grab_laser_agony`, `#69 grab_overhead_held`, `#70 slam_impact_bounce`, `#71 bounce_recover_knee`.
3. **Пакування `10×8` (`2880×2304`, 72 активні пози):** [pack_react_72.py](file:///E:/файли/Робота/Game/SPvsHK/docs/HancockStreetStaging/pack_react_72.py) → [hancock-street_72_staging.png](file:///E:/файли/Робота/Game/SPvsHK/docs/HancockStreetStaging/hancock-street_72_staging.png) → промоутовано у [hancock-street.png](file:///E:/файли/Робота/Game/SPvsHK/public/sprites/hancock-street.png). Масштаби `0.770×..0.795×` (`<= 0.80×`), `clip=0` на всіх 12 позах, пози `#0..#59` збережено без змін. QA-стрічка: [react_72_qa.png](file:///E:/файли/Робота/Game/SPvsHK/docs/HancockStreetStaging/react_72_qa.png).
4. **Інтеграція та парне зшивання контакту:**
   - [hancock-street-atlas.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/render/hancock-street-atlas.js): `STREET_ROWS = 8`, `STREET_POSES = 72`. У `hit` чергуються `#60`/`#61`/`#62` за `cHits` і силою оглушення (`f.frozen` лишається `#26` під крижану оболонку); в `air_hit` — `#63` (аперкот), `#64` (відкидання), `#65` (перекид), `#70` (відскок від бетону); у `down`/`ko` — короткий `#70` перед `#27`; у `getup` — `#71` (підйом на коліно); у `grab_vic` — пофазно `#66 → #67 → #68 → #69 → #65 → #70`.
   - [core.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/sim/core.js): підкручено `o.x`/`o.y` у `grab_att` Супермена (`t=13..22` ближче до рук, `t=23..38` `o.y=44, o.x=+29`, `t=39..43` `o.y=68, o.x=+14`, `t=44..49` синхронне падіння `68→2` із руками `#77`).
   - [renderer.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/render/renderer.js): піднято іскру підйому (`t=16`) до висоти рук Супермена (`atk.y + 52`) і прив'язано лазер `#75` точно до грудей/обличчя прогнутого Хенкока `#68` (`op.face * 5`, `op.y + 46`).
   - Тести: оновлено [hancock-street.test.js](file:///E:/файли/Робота/Game/SPvsHK/tests/hancock-street.test.js) (`2880×2304`, усі `72/72` пози), [grab.test.js](file:///E:/файли/Робота/Game/SPvsHK/tests/grab.test.js) та [meter.test.js](file:///E:/файли/Робота/Game/SPvsHK/tests/meter.test.js) (`< STREET_POSES`).

## Верифікація

- `npm test`: **121/121 PASS**
- `python -B .codex/hooks/tests/test_spvshk_hooks.py -v`: **6/6 OK**
- `git diff --check`: exit **0**
- Демо-відео `1080p60` (`16.33 MB`, `0` помилок консолі): [superman_aerial_grab_and_breath_1080p60.mp4](file:///E:/файли/Робота/Game/SPvsHK/docs/superman_aerial_grab_and_breath_1080p60.mp4)
- Візуально підтверджено на `paired_grab_grid.jpg` та `f324_beam.jpg`:
  - `grab_01_lunge` / `grab_02_clinch`: руки Супермена стикуються з коміром/зап'ястями `#66` без проміжку;
  - `grab_05_rise`: підйом у повітря `#67` із висячими ногами прямо на руках Супермена;
  - `f324_beam`: подвійний рубіновий лазер `#75` точно зі зіниць б'є прямо в груди прогнутого `#68` у повітрі;
  - `pair_laser` (`#76 + #69`): замах над головою перед кидком;
  - `grab_10_slamdown` / `grab_11_slamend` / `pair_slam`: синхронний кидок вниз, удар об бетон із шоквейвом і відскок `#70`.

## Доповнення: піксельне зшивання `#75 × #68` (`2026-12-20`)

- За збільшеним кадром власника виправлено два моменти:
  - У [core.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/sim/core.js) на фазі лазера `t=23..38` змінено `o.x` з `f.face * 29` на **`f.face * 23`** (кулаки `#75` закінчуються на `+21.00u`, лівий край куртки `#68` у дзеркалі починається на `-3.25..-5.00u`, тобто прибрано ~`5u` повітря між кулаками й коміром).
  - У [renderer.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/render/renderer.js) замінено горизонтальні `dirSpark` (що стирчали двома червоними хвостами праворуч крізь щоку/шию) на компактні радіальні `this.spark` (`dur: 4`), а точку влучання лазера перенесено точно на центр грудей (`op.face * 0.5`, `y + 44`).
- Повторно перевірено: `npm test` **121/121 PASS**, `test_spvshk_hooks.py` **6/6 OK**, `git diff --check` exit `0`, [superman_aerial_grab_and_breath_1080p60.mp4](file:///E:/файли/Робота/Game/SPvsHK/docs/superman_aerial_grab_and_breath_1080p60.mp4) (`16.42 MB`, `0` помилок). На `grab_08_laser_zoom.jpg` і `grab_06_apex.jpg` червоних хвостів за шиєю немає, лазер б'є рівно в центр грудей, а кулаки щільно тримаються біля коміра.

## Доповнення 2: точкова заміна `#68 v2` і виправлення `stagePositions` (`2026-12-20`)

- Виконано `1×1` перегенерацію Хенкока `#68` ([hancock_grab_laser_v2.png](file:///E:/файли/Робота/Game/SPvsHK/docs/HancockStreetStaging/raw/hancock_grab_laser_v2.png), Native RGBA `864×1152`, `alpha=0`, downscale `0.224×`) із вертикальною посадкою ніг і зібраним уперед комірцем худі; оновлено виключно комірку `#68` у [hancock-street.png](file:///E:/файли/Робота/Game/SPvsHK/public/sprites/hancock-street.png).
- Виявлено й усунено першопричину впертого проміжку: у [motion.js:8–13](file:///E:/файли/Робота/Game/SPvsHK/public/js/render/motion.js#L8-L13) `stagePositions([a, b])` штучно розсувала бійців `pad` до `34u` навіть під час `grab_att`/`grab_vic`/`ultra_att`/`ultra_vic`. Додано виняток із поверненням `[a.x, b.x]`.
- На підставі візуальної проби `dx_test.png` виставлено **`o.x = f.x + f.face * 22`** у [core.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/sim/core.js) (`t=23..38`).
- Перевірено: `npm test` **121/121 PASS**, `test_spvshk_hooks.py` **6/6 OK**, `git diff --check` exit `0`, [superman_aerial_grab_and_breath_1080p60.mp4](file:///E:/файли/Робота/Game/SPvsHK/docs/superman_aerial_grab_and_breath_1080p60.mp4) (`16.29 MB`, `0` помилок). На `true_zero_gap_zoom.jpg` — **`0 px` зазору**: обидва кулаки `#75` тримають зібраний комірець `#68 v2`, коліна вільні, промінь іде точно зі зіниць у верх грудей без хвостів за шиєю.
