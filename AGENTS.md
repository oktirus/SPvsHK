# Правила для агентів SPvsHK («Дахи над портом»)

> Локальні правила репозиторію **SPvsHK** (`Супермен проти Хенкока`, браузерний 2D-файтинг 1 на 1, vanilla JS ES-модулі, Canvas 2D, 60 Гц детермінована симуляція + WebSocket lockstep). Перед початком роботи читай `Memory/MEMORY.md` та `knowledge/README.md`.

## 1. Архітектура та жорсткі інваріанти

1. **Детермінованість симуляції (`public/js/sim/`).** У `public/js/sim/` заборонені `Math.random`, `Date`, `performance`, DOM (`window`/`document`), тригонометрія (`Math.sin`/`Math.cos` тощо) і будь-який стан поза `S`. Після будь-якої зміни в `sim/` обов'язково запускати `npm test` (усі тести детермінованості й lockstep мають лишатися зеленими).
2. **Рендер не змінює стан симуляції (`public/js/render/`).** Рендер лише читає `S` і події `S.ev`, зберігаючи візуальні буфери окремо. Зміна вигляду героя не має змінювати `ch` (`0` = Супермен, `1` = Хенкок), хітбокси, frame data, комбо чи правила підрахунку перемог.
3. **Баланс — це дані.** Зміни прийомів робити в `public/js/sim/data.js`; після змін перевіряти `tests/combos.test.js` та оновлювати `docs/heroes.md`.
4. **Мережеві дані не довірені.** Усе, що приходить із WebSocket, валідується за типом і діапазоном (`public/js/net/lockstep.js`, `server.js`).
5. **Збереження незакомічених змін і заборона публікації без дозволу.** Не відкатуй чужі незакомічені зміни. Деплой, push, коміт або перезапис `public/sprites/` зі staging — лише за явним рішенням власника проєкту.

## 2. Пайплайни 2D-спрайтів, анімацій та VFX

- **2D-біг і локомоція (12 кадрів Split-Row NEAR/FAR):** для будь-якої генерації, переробки чи виправлення циклів **бігу** 2D-персонажів **ЗАВЖДИ** використовуй скіл [`run-biomechanics`](.agents/skills/run-biomechanics/SKILL.md) (`scripts/build_run_biomechanics_guides.py`, два окремі чисті чати 2K Native RGBA на Stride A та Stride B, збільшена перевірка перехрестя `legs_ab_zoom.png`, фізика `4/2`, `step=3/ticks=36`) і стандарт [`docs/RUN_LOCOMOTION_STANDARD.md`](docs/RUN_LOCOMOTION_STANDARD.md).
- **Генерація, нарізка, QA і порівняння 2D-спрайтів:** використовуй скіл [`nb3-sprite-pipeline`](.agents/skills/nb3-sprite-pipeline/SKILL.md) (`nb3_sheet_cutout.py` для Native RGBA, `chroma_sheet_cutout.py` для `#00FF00`, `render_nb3_comparison.py` для 60 FPS відеопорівняння, `gemini_tab_download.ps1`). Завжди пакуй у staging поза `public/`, проходь числові гейти (`scale <= 0.80×`, `0` гало/спеклів/обрізів) і чекай схвалення власника перед записом у `public/sprites/`.
- **Хенкок 3 (Java ME):** для `hancock-java` (RP10, RP16, бойові пози) використовуй скіл [`spvshk-java-sprites`](.agents/skills/spvshk-java-sprites/SKILL.md) та [`knowledge/java-me.md`](knowledge/java-me.md).
- **Супермен 3D (Blender 5.2 LTS):** дотримуйся [`docs/BLENDER_PIPELINE.md`](docs/BLENDER_PIPELINE.md) і скілів `blender-*` + `game-dev-combat-animation`.
- **Процедурна анімація та піксельні VFX:** для `rig.js`/`motion.js` застосовуй [`disney-animation-rule-skill`](.agents/skills/disney-animation-rule-skill/SKILL.md), [`game-feel`](.agents/skills/game-feel/SKILL.md) та [`docs/combat-animation-standard.md`](docs/combat-animation-standard.md); для піксельних ефектів (іскри, удари, спалахи) використовуй локальну MIT-бібліотеку `tools/pixelfx/` і скіл [`pixelfx`](.agents/skills/pixelfx/SKILL.md).
- **Gemini API / NB3 CLI, аудіо, HUD і мережа:** для прямих викликів `gemini-nano-banana-3` (`v1beta`, `background="transparent"`, до 8K, `annotations`), `gemini-decision-2` та CLI використовуй [`gemini-api-dev`](.agents/skills/gemini-api-dev/SKILL.md) і [`gemini-api-cli`](.agents/skills/gemini-api-cli/SKILL.md); для міксу/дакінгу звуку — [`audio-design`](.agents/skills/audio-design/SKILL.md); для HUD/тач/геймпада — [`game-ui-ux`](.agents/skills/game-ui-ux/SKILL.md) та [`web-games`](.agents/skills/web-games/SKILL.md); для еволюції lockstep — [`multiplayer`](.agents/skills/multiplayer/SKILL.md).
- **Консистентність арту та права:** звіряйся зі скілами `art-consistency`, `pixel-art-sprites`, `game-image-generation-rules`, `image-enhancement` та реєстром походження активів [`docs/ASSET_RIGHTS_REGISTER.md`](docs/ASSET_RIGHTS_REGISTER.md).

## 3. Верифікація та пам'ять

- **Тести та цілісність скілів:** `npm test` (`node --test "tests/*.test.js"`), `python -B .codex/hooks/tests/test_spvshk_hooks.py -v`, `python tools/check_agents.py`, за потреби `node tests/balance.js 2000 20001`.
- **Перевірка в реальному браузері та QA-гейт:** після змін у `public/js/render/`, `public/js/main.js` або перед деплоєм дотримуйся [`spvshk-qa-release`](.agents/skills/spvshk-qa-release/SKILL.md): запускай `npm start` (`http://localhost:8080`) і перевіряй реальний рендер (вибір героїв + бій у двох напрямках, мобільний 390 px, консоль без помилок). Для онлайн-змін звіряй `__game.S` у двох вкладках. Якщо дебаг зациклився — застосовуй [`break-ai-fix-loops`](.agents/skills/break-ai-fix-loops/SKILL.md).
- **Пам'ять і протоколи:** після завершення значущої задачі оновлюй `Memory/MEMORY.md` (і відповідний `Memory/project_*.md`) та фіксуй протокол у `History/YYYY-MM-DD_<опис>.md`.
