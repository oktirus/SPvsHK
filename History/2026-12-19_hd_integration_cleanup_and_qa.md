# 2026-12-19 — Інтеграція Supergirl 2026 HD + Mary Embrey HD (+ фура), архів legacy-спрайтів та QA

## 1. Що реалізовано

1. **Інтеграція обох 1080p HD WebP-атласів у гру:**
   - Скопійовано в `public/sprites/`: `supergirl-2026-hd.webp` (`1 414 118` B) + `.json`, `mary-embrey-hd.webp` (`1 211 850` B) + `.json`, `mary-fatality-truck.webp` (`139 924` B).
   - Створено `public/js/render/hd-atlas.js` (спільний `1920×1080` direct-draw рендерер із per-pose `anchor: [apx, apy]`, кешованим P2-реколором і `432×432` scratch-канвасом для `tint`/`sil`/`dissolve`).
   - Створено `public/js/render/supergirl-2026-atlas.js` (`sg_k2` → `#54 windup_kick`, P2 Dark Kara реколор) та `public/js/render/mary-embrey-atlas.js` (усі 18 прийомів, P2 Wine Cardigan без джинсів).
   - Підключено в `public/js/sim/data.js` (`ROSTER[2].atlas = 'supergirl-2026'`, `ROSTER[3].atlas = 'mary-embrey'`) і `public/js/render/renderer.js` (`pendingHdFighters` / `pendingHdSelect` поверх `this.low` у 1:1 `SCALE = 6`).

2. **Нове фаталіті Мері Ембрі («Фура Лос-Анджелеса», `variant === 0`):**
   - Оновлено назву в `public/js/sim/data.js` (`CHARS[3].fin.name`) і `docs/heroes.md:195`.
   - Замінено процедурну «Бетономішалку» в `public/js/render/renderer.js` на атаку червоною фурою (`mary-fatality-truck.webp`).
   - Під час візуального QA у браузері виявлено й виправлено 2 баги: напрямок руху (`fromDir = a.face`, щоб фура їхала з боку жертви й не перекривала Мері), квадратний ореол вибуху (замінено на гладкий радіальний HD-спалах) і прямокутне обрізання світла фар (замінено на конічний промінь `beginPath`).

3. **Архівування legacy-спрайтів та гігієна репозиторію:**
   - Перенесено `23` невикористані файли (`10.95 MB`: `superman-rig-*.webp`/`json`, `superman-ideogram.png`, `superman-qwen.png`, `hancock-2*.png`, `hancock-java-*`) з `public/sprites/` у `docs/legacy-sprites/`.
   - Загальна вага `public/` зменшилась із **`22.7 MB` → `14.45 MB`** (навіть із двома новими HD-атласами й фурою!).
   - Оновлено шляхи фікстур у `tests/superman.test.js` та `tests/hancock-java.test.js`.
   - Додано `__pycache__/` і `*.pyc` до `.gitignore`, видалено застарілий `.pyc`.
   - У `server.js:105` залишено командний рахунок **`[Криптон, Хенкок]` (`ch % 2`)** з явним коментарем; у `rig.js:171`, `audio.js:454` та `renderer.js:1078` замінено `ch % 2` на явні перевірки (`ch === 1 || ch === 3`).

4. **Повторна спроба `walk_combat_8_v2` для Мері:**
   - Gemini Web (`Гелій`, `chat=9cdbfb56293727ef`) повернув `walk_combat_8_v2.png` (`2720×1530`), але **відхилено** після візуального аудиту (повтор `Cell 1/3` і дрібніші фігури `body_h=[328..482]`). У проді залишено чистий `walk_combat_8.png`.

5. **Нові автотести:** `tests/hd-fighters.test.js` (валідні WebP, `60` поз, `per-pose anchor`, `0` гало/обрізів, `dHeadY=0`, усі прийоми, `sg_k2 → 54`, 3 добивання, 12f спринт + 4f відступ).

## 2. Верифікація
- `npm test` — **118/118 PASS** (`11.59 s`).
- `python -B .codex/hooks/tests/test_spvshk_hooks.py -v` — **6/6 PASS** (`0.83 s`).
- `node --check public/js/render/renderer.js` — **0 помилок**.
- **Реальний браузер (`localhost:8097`, Orca Chromium, `1920×1080`):**
  - `console` порожній (`0` помилок / `0` попереджень), усі 5 HD-ресурсів HTTP `200`, усі 4 атласи (`supergirl-2026`, `mary-embrey`, `hancock-street`, `superman-2025`) завантажено з `atlasErrors: []`.
  - Візуально оглянуто 6 скріншотів: `qa_browser_1_select.jpg`, `qa_browser_2_fight.jpg`, `qa_browser_3_mary_p2.jpg`, `qa_browser_4_truck_fatality.jpg`, `qa_browser_4b_truck_approach.jpg`, `qa_browser_5_sg_vs_sm.jpg`.

## 3. Не виконано без окремої команди
- Коміт, push і деплой на `oracle-hub` (`https://oktirus.site/svh/`) не виконувалися — чекають явного підтвердження власника.
- Старі тестові сторінки `public/lab/superman/index.html` і `public/lab/java-poses/index.html` досі посилаються на старі шляхи `../../sprites/` (не входять до ігрового клієнта).

## 4. Переробка фаталіті «Фура Лос-Анджелеса» під сцену з фільму *Hancock* (2008)
- Оновлено `public/js/render/mary-embrey-atlas.js` (`fin_att` `variant === 0`: `#23` → `#46` → `#45` → `#23` → `#35`) та `public/js/render/renderer.js:1293-1435`:
  - `t = 0..16`: Мері підхоплює фуру знизу (`#23`).
  - `t = 16..40`: злітає на `oy = 22` і піднімає фуру (`tw = 420`) однією рукою над головою (`#46`), без перекриття HP-бара.
  - `t = 40..48`: коротка пауза (anticipation) з нахилом кабіни вниз прямо на суперника.
  - `t = 48..66`: потужний кидок обома руками (`#45`), фура пікірує по дузі з лініями швидкості й конусом фар; обличчя Мері лишається відкритим.
  - `t = 66` (`hitT`): удар об асфальт і жертву (`shake = 10`, `flash = 5`), підстрибування/затухання, ударне кільце, вогняний HD-спалах, іскри та уламки, жертва впечатується (`#27`, `scale = 0.72`) і розчиняється (`t = 84..114`).
- Верифіковано: `npm test` **118/118 PASS** (`11.40 s`) + `4` ключових 1920×1080 кадри з браузера (`qa_throw_1_lift.jpg`, `qa_throw_2_aim.jpg`, `qa_throw_3_hurl.jpg`, `qa_throw_4_slam.jpg`).
- Додано **анімацію розбивання фури** (`renderer.js:1397-1600`): жорстке сплющення при ударі (`t=66..70`), тріщини в бетоні, рваний розрив на 2 половини (білий причіп + червона кабіна з обвугленим зломом усередині силуету), `8` мальованих уламків прямо з `truckImg` (панелі, кабіна, крило, бампер, 2 колеса), дим, радіальний вогняний спалах, ударна хвиля та іскри. Перевірено `4` реальні 1920×1080 кадри: `qa_break_1_squash.jpg`, `qa_break_2_split.jpg`, `qa_break_3_wreckage.jpg`, `qa_break_4_aftermath.jpg`.

## 5. Пошарова модульна фура (`mary-truck-parts.webp`, 8 деталей / 12 шарів)
- Згенеровано `docs/Mary2KV2Staging/raw/truck_parts_8.png` (`2720×1530` Native RGBA, Gemini Web `Гелій`, `clipped=0`, ортографічний 2D вид збоку).
- Нарізано й спаковано скриптом `docs/Mary2KV2Staging/build_truck_parts.py` у `public/sprites/mary-truck-parts.webp` (`1692×961`, `205 286` B) + `mary-truck-parts.json` (`trailer_box`, `cab_body`, `hood_grille`, `bumper`, `exhaust_stack`, `fuel_tank`, `wheel` ×5, `chassis_frame`).
- QA збірки: `docs/Mary2KV2Staging/preview_hd/truck_assembled_qa.png`.
- Підключено в `public/js/render/mary-embrey-atlas.js` і `public/js/render/renderer.js`: збирається в цілу фуру на `t < 69` (колеса обертаються в польоті), а на `t >= 69` усі 12 шарів незалежно розлітаються з власною гравітацією, обертанням, відскоком і тінню.
- Верифіковано: `npm test` **118/118 PASS** (`11.60 s`) + `4` свіжих `1920×1080` кадри (`HAS_TP=true parts=8`): `qa_layers_1_aim.jpg`, `qa_layers_2_hurl.jpg`, `qa_layers_3_explode.jpg`, `qa_layers_4_aftermath.jpg`.

## 6. Виправлення за результатами READ-ONLY рев’ю Codex (`ctx_eee5ac958e1a`)
- **P1 (`renderer.js` Z-order):** додано `this.lowFx` (`VIEW_W * DETAIL × VIEW_H * DETAIL`) + `pendingDrawFighters`/`pendingDrawSelect` у строгому спільному `order` (legacy + HD); тепер `drawProj`, `drawBeams`, `propBreaks`, `vfx`, `fin.front`, `parts` і `flash` завжди малюються **поверх** обох бійців, а атакуючий legacy-боєць перекриває захисника HD.
- **P2 (`hd-atlas.js` `dissolve`):** перед `destination-out` примусово виставляється `sc.globalAlpha = 1; sc.fillStyle = '#000000'` (і скидається після); усунено 42% «привида» жертви при `tint + dissolve = 1`.
- **P2 (`mary-embrey-atlas.js` стійкість):** `truckImg`, `truckParts.img`, `truckParts.meta` вантажаться незалежно через `.catch(() => null)`, щоб помилка 404/decode фури не ламала атлас Мері.
- **P2 (`renderer.js` rotated AABB):** `floorLim` враховує повернуту напіввисоту `Math.abs(Math.sin(ang)) * lw/2 + Math.abs(Math.cos(ang)) * lh/2`; причіп на `t = 109` стоїть рівно на `groundY` без провалювання.
- **P2 (`public/lab/`):** перенесено `public/lab/{hancock,java-poses,superman}` → `docs/legacy-labs/` (жодних битих публічних посилань).
- **P3 (`tools/build_truck_parts.py`, `tests/hd-fighters.test.js`, `ASSET_RIGHTS_REGISTER.md`):** генератор скопійовано у `tools/build_truck_parts.py`; тести розширено реальним парсингом розмірів WebP, перевіркою меж/finite `anchor`, усіх станів, регресійним тестом `dissolve`, `loadMaryEmbrey` fallback і rotated AABB (`121/121 PASS`); оновлено статуси legacy-рядків та правовий статус `SP-SPR-006`.
- **Верифікація:** `npm test` **121/121 PASS** (`11.50 s`), `test_spvshk_hooks.py` **6/6 OK** (`0.71 s`), `git diff --check` exit `0`, живий браузер `1920×1080` (`console: []`, `atlasErrors: []`, `qa_fix_1_select.jpg`, `qa_fix_2_zorder.jpg`, `qa_fix_3_t109_after.jpg`).
