# CLAUDE.md

Настанови для Claude Code у репозиторії **SPvsHK («Дахи над портом»)**. Повні актуальні правила проєкту закріплені в [AGENTS.md](AGENTS.md), а поточний стан і протоколи — у [Memory/MEMORY.md](Memory/MEMORY.md) та [knowledge/README.md](knowledge/README.md).

## Що це

«Дахи над портом» (**SPvsHK**) — браузерний 2D-файтинг 1 на 1 (vanilla JS ES-модулі, Canvas 2D `1920×1080`, без збірки) з онлайн-режимом через WebSocket lockstep (`ws` — єдина залежність у `package.json`).
- **4 активні бійці:** Супермен (`ch: 0`), Хенкок (`ch: 1`), Супергьорл (`ch: 2`), Мері Ембрі (`ch: 3`).
- **2 арени:** «Дахи над портом» і «Міський парк» з інтерактивними предметами та руйнуванням.
- **Механіки:** 60 Гц детермінована симуляція, шкала ЗАРЯД (EX / Drive / Ультра), MK-захват, по 3 фаталіті на бійця, режим «Тренування» з хітбоксами, підтримка клавіатури, Xbox-геймпада й мобільного мультитач-геймпада (`touch-pad.js`).
- **Мова інтерфейсу, коментарів і документації:** українська.

## Команди

```powershell
npm install                 # єдина залежність: ws
npm start                   # сервер на http://localhost:8080 (PORT=... для іншого порту)
npm test                    # node --test "tests/*.test.js" (усі автотести проєкту)
npm run test:hooks          # python -B .codex/hooks/tests/test_spvshk_hooks.py -v
npm run check:agents        # python tools/check_agents.py (скіли, дзеркала, посилання)
node tests/balance.js 2000 20001
```

Лінтера й бандлера немає: браузер вантажить `public/js/*.js` напряму.

## Архітектура

- `public/js/sim/core.js` — **детермінована симуляція**. `step(S, in0, in1)` просуває стан на 1 кадр (60 Гц); ввід — бітова маска `BTN`. Стан `S` серіалізується й хешується (`hashState`).
- `public/js/sim/data.js` — баланс і дані бійців (`CHARS`): frame data, хітбокси, ланцюжки (`chain`), спецприйоми (`specials`), добивання (`fin`) та комбо (`COMBOS`).
- `public/js/net/lockstep.js` — мережевий lockstep (вводи й контрольні хеші).
- `server.js` — статика з `public/`, кімнати WebSocket і серверний `step` у `scoreInput` для чесного підрахунку загального рахунку (`online-score.json` / `SVH_SCORE_FILE`).
- `public/js/render/` — Canvas 2D рендер із `S` та `S.ev`: атласи 2D-спрайтів (`superman-2025-atlas.js`, `hancock-street-atlas.js`, `hd-atlas.js`, `supergirl-2026-atlas.js`, `mary-embrey-atlas.js`), арени (`stage.js`), VFX (`vfx-pixelfx.png`), камера й SF6 HUD (`renderer.js`).
- `public/js/audio.js` — BGM арен (ACE-Step 1.5), репліки українського диктора (StyleTTS2-uk + Seed-VC) та SFX (Stable Audio 3 Small-SFX) з WebAudio fallback.
- `public/js/main.js` і `public/js/touch-pad.js` — меню, режими, ігровий цикл, клавіатура/Xbox/мобільний тач, `window.__game`.

## Жорсткі правила

1. **Детермінованість симуляції (`public/js/sim/`).** Заборонені `Math.random`, `Date`, `performance`, DOM (`window`/`document`), тригонометрія (`Math.sin`/`Math.cos` тощо) і будь-який стан поза `S`. Це додатково блокується хуком `.codex/hooks/spvshk_hooks.py`.
2. **Рендер не змінює стан симуляції (`public/js/render/`).** Рендер лише читає `S` і події `S.ev`.
3. **Баланс — це дані.** Зміни прийомів робити в `public/js/sim/data.js`, перевіряти `tests/combos.test.js` та оновлювати [docs/heroes.md](docs/heroes.md).
4. **Мережеві дані не довірені.** Усе з WebSocket валідується в `public/js/net/lockstep.js` і `server.js`.
5. **Спрайти, staging і права активів.** Нові 2D-спрайти й аркуші завжди збирати в staging поза `public/` за правилами `nb3-sprite-pipeline` / `run-biomechanics`, фіксувати джерело й ліцензію в [docs/ASSET_RIGHTS_REGISTER.md](docs/ASSET_RIGHTS_REGISTER.md) і **не перезаписувати `public/sprites/` без явного схвалення власника**.
6. **Жодних комітів, push, деплоїв або відкату чужих змін без прямого запиту власника.**

## Перевірка в браузері та QA

Юніт-тестів недостатньо для рендера, HUD і тачу: після змін у `public/js/render/`, `public/js/main.js`, `public/js/touch-pad.js` або перед деплоєм дотримуйся скілу [`spvshk-qa-release`](.claude/skills/spvshk-qa-release/SKILL.md) (перевірка на `http://localhost:8080`, обидва напрямки бою, мобільний `390 px`, `0` console/page errors; для онлайн-змін — звірка `__game.S` у двох вкладках).

## Скіли та хуки

- Основні скіли проєкту живуть у `.agents/skills/` із дзеркалом у `.claude/skills/`. Після змін у скілах або правилах запускати `npm run check:agents`.
- Ключові спеціалізовані скіли: `run-biomechanics`, `lbs-idle-rig`, `nb3-sprite-pipeline`, `spvshk-qa-release`, `spvshk-java-sprites`, `pixelfx`, `disney-animation-rule-skill`, `game-feel`, `audio-design`, `game-ui-ux`, `web-games`, `multiplayer`, `gemini-api-dev`, `gemini-api-cli`, `break-ai-fix-loops`, `art-consistency`, `blender-*`.
- Спільні хуки безпеки, детермінованості та роутингу підключено через `.claude/settings.json` → `.codex/hooks/spvshk_hooks.py`.
