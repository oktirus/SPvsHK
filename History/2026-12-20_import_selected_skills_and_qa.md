# 2026-12-20 — Точковий імпорт скілів, Canvas QA-гейту та валідатора `.agents/`

## Контекст
Після аудиту 10 запропонованих GitHub-репозиторіїв (`sickn33/agentic-awesome-skills`, `google/skills`, `vudovn/ag-kit`, `google-gemini/gemini-skills`, `mrdoob/three.js`, `majidmanzarpour/threejs-game-skills`, `neilsonnn/image-blaster`, `google/model-viewer`, `YouMind-OpenLab/awesome-nano-banana-pro-prompts`, `ShinChven/nano-banana-skills`) у репозиторій **SPvsHK** точково інтегровано лише ті інструменти й знання, що реально підсилюють стек проєкту (vanilla JS, Canvas 2D, 60 Гц детермінована симуляція, WebSocket lockstep, Nano Banana 3 пайплайн), без сторонніх рантайм-залежностей у `public/` і без конфліктів із `AGENTS.md` / `spvshk_hooks.py`.

## Що додано та змінено

1. **Офіційні Gemini API / CLI скіли (`google-gemini/gemini-skills`, Apache-2.0):**
   - `.agents/skills/gemini-api-dev/` (`SKILL.md`, `references/migration.md`) + дзеркало `.claude/skills/gemini-api-dev/`
   - `.agents/skills/gemini-api-cli/` (`SKILL.md`) + дзеркало `.claude/skills/gemini-api-cli/`
   - Дає актуальну документацію `gemini-nano-banana-3` (`v1beta`, `background="transparent"`, до 8K, hard masks, `upscale`), `gemini-decision-2` та `lyria-4`.

2. **Точкові геймдев та дебаг-скіли (`sickn33/agentic-awesome-skills`, MIT):**
   - `.agents/skills/web-games/` + дзеркало `.claude/skills/web-games/`
   - `.agents/skills/multiplayer/` + дзеркало `.claude/skills/multiplayer/`
   - `.agents/skills/break-ai-fix-loops/` (`SKILL.md`, `LICENSE`, `references/evidence-ledger.md`, `scripts/fingerprint.py`, `scripts/test_fingerprint.py`) + дзеркало `.claude/skills/break-ai-fix-loops/`

3. **Синхронізація вже наявних повних локальних скілів у `.agents/skills/`:**
   - Виявлено, що `.claude/skills/` уже містив повні версії `audio-design` (11.7 КБ), `game-feel` (9.8 КБ) та `game-ui-ux` (10.5 КБ) із `awesome-gamedev-agent-skills` (повніші за скорочені копії в `sickn33`), але їх не було в `.agents/skills/`.
   - Скопійовано повні локальні версії `audio-design`, `game-feel`, `game-ui-ux` із `.claude/skills/` у `.agents/skills/`, щоб ними користувались усі агенти.

4. **Адаптований Canvas 2D QA-скіл `spvshk-qa-release` (за патернами `majidmanzarpour/threejs-game-skills`, MIT):**
   - `.agents/skills/spvshk-qa-release/SKILL.md` + дзеркало `.claude/skills/spvshk-qa-release/SKILL.md`
   - Перенесено й адаптовано під SPvsHK (`window.__game`, 4 бійці, 2 арени, мобільний `touch-pad.js`, WebSocket lockstep, `/svh/`): visual regression baselines, playtest-бот, мобільний чеклист, 60 FPS profiling і release traps.

5. **Валідатор цілісності `.agents/` (`tools/check_agents.py`, ідея `vudovn/ag-kit` `check:agents`):**
   - Перевіряє YAML frontmatter усіх `SKILL.md`, синхронність спільних дзеркал `.agents/skills/` ↔ `.claude/skills/` (з нормалізацією навмисного відносного ремапу `../../../.agents/skills/<name>/`), валідність локальних посилань у `AGENTS.md`, `Memory/MEMORY.md` та внутрішніх посилань усередині скілів.

6. **Повна інтеграція в робочий процес, документацію та реєстр прав:**
   - Актуалізовано `CLAUDE.md` у повну відповідність до `AGENTS.md` і реального стану проєкту (4 бійці, 2 арени, `server.js` із `scoreInput`, реальні скіли, хуки та команди).
   - Оновлено `.codex/hooks/spvshk_hooks.py`: додано 7 нових маршрутів `ROUTES` (`gemini-api-dev/cli`, `audio-design`, `game-ui-ux`/`web-games`, `multiplayer`, `spvshk-qa-release`, `game-feel`, `break-ai-fix-loops`) та `PostToolUse`-нагадування для `render/UI` (`spvshk-qa-release`), `audio.js` (`audio-design`), `net/server.js` (`multiplayer`), і `.agents/.claude/AGENTS.md/CLAUDE.md` (`npm run check:agents`).
   - Розширено юніт-тести `.codex/hooks/tests/test_spvshk_hooks.py` під усі нові маршрути й `PostToolUse`-події.
   - Додано скрипти `npm run check:agents` та `npm run test:hooks` у `package.json`, а в `tools/check_agents.py` додано перевірку посилань `CLAUDE.md`.
   - Оновлено `AGENTS.md`, `docs/ASSET_RIGHTS_REGISTER.md` (`SP-SKILL-002..004`) і `Memory/MEMORY.md`.

## Що свідомо НЕ брали
- `mrdoob/three.js`, `google/model-viewer` — не потрібні в zero-dependency Canvas 2D клієнті.
- `google/skills` — переважно Google Cloud / Ads / Analytics.
- `vudovn/ag-kit` (`ag-kit init`) — конфліктував би з існуючою архітектурою `.agents/`, `AGENTS.md`, `Memory/` та `spvshk_hooks.py`.
- `neilsonnn/image-blaster` — платні 3D-сервіси (World Labs, FAL, ElevenLabs), інший пайплайн.
- `YouMind-OpenLab/awesome-nano-banana-pro-prompts` та `ShinChven/nano-banana-skills` — не потрібні в репо (використовувати за потреби як зовнішній довідник).

## Верифікація
- `python tools/check_agents.py` — **PASS** (`.agents=29`, `.claude=42`, `shared=18`, `drifted=0`, усі посилання в `AGENTS.md` та `Memory/MEMORY.md` валідні).
- `python -m unittest discover -s .agents/skills/break-ai-fix-loops/scripts -p "test_*.py" -v` — **10/10 OK**.
- `npm test` — усі тести проєкту пройдені.
- `python -B .codex/hooks/tests/test_spvshk_hooks.py -v` — **6/6 OK**.
- `public/`, `package.json`, `server.js` та наявні незакомічені зміни користувача не зачеплено.
