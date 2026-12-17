# 2026-12-15 — Імпорт пайплайнів, скілів, правил і хуків із GREY ASH до SPvsHK

## Контекст
За дорученням Майстра Іллі з репозиторію `E:\файли\Робота\Game\GREY ASH` перенесено та адаптовано під архітектуру **SPvsHK** (браузерний 2D-файтинг, vanilla JS ES-модулі, Canvas 2D, 60 Гц детермінована симуляція + WebSocket lockstep) усі релевантні пайплайни 2D-анімації, VFX, правила, документацію й хуки безпеки.

## Виконані зміни
1. **Пайплайн 12-кадрового бігу (`run-biomechanics`):**
   - Створено `.agents/skills/run-biomechanics/` (`SKILL.md`, `agents/openai.yaml`, `references/biomechanics-table.md`, `scripts/build_run_biomechanics_guides.py`) і дзеркало `.claude/skills/run-biomechanics/SKILL.md`.
   - Створено `docs/RUN_LOCOMOTION_STANDARD.md` (адаптовано під SPvsHK; `.gdignore` у генераторі зроблено опціональним `--gdignore`, пресет за замовчуванням `--weapon unarmed`).
2. **NB3 / Chroma спрайт-пайплайн (`nb3-sprite-pipeline`):**
   - Створено `.agents/skills/nb3-sprite-pipeline/` (`SKILL.md`, `agents/openai.yaml`, `references/prompt-playbook.md`) і дзеркало `.claude/skills/nb3-sprite-pipeline/SKILL.md`.
   - Перенесено й адаптовано скрипти `nb3_sheet_cutout.py`, `chroma_sheet_cutout.py`, `render_nb3_comparison.py` (додано `--title`, за замовчуванням `"SPvsHK"`), `gemini_tab_download.ps1`.
3. **Універсальні арт/анімаційні скіли та MIT-бібліотека `pixelfx`:**
   - Перенесено в `.agents/skills/` (з дзеркалом `SKILL.md` у `.claude/skills/`): `disney-animation-rule-skill`, `pixelfx`, `art-consistency`, `pixel-art-sprites`, `game-image-generation-rules`, `image-enhancement`.
   - Перенесено `tools/pixelfx/` (`src/`, `tools/`, `docs/AUTHORING.md`, `docs/CATALOG.md`, `LICENSE`, `NOTICE.md`, `package.json`, `README.md`, адаптований `UPSTREAM.md`; виключено `.gdignore`, не-MIT `gallery/fonts` і 11.8 МБ прев'ю-GIF).
4. **Правила, хуки та документація:**
   - Створено `AGENTS.md`, `docs/ASSET_RIGHTS_REGISTER.md`, `docs/BLENDER_PIPELINE.md`.
   - Створено спільні хуки Codex/Claude Code: `.codex/hooks.json`, `.claude/settings.json`, `.codex/hooks/spvshk_hooks.py` і тести `.codex/hooks/tests/test_spvshk_hooks.py`.
5. **Оновлення індексів і пам'яті:**
   - Оновлено `README.md` (збережено всі наявні локальні правки) та `knowledge/README.md`.
   - Ініціалізовано `Memory/MEMORY.md`, `Memory/project_spvshk_pipelines.md` і цей протокол у `History/`.

## Верифікація
- `python -B .codex/hooks/tests/test_spvshk_hooks.py -v` — **6/6 PASS** (перевірено деструктивні git/rm/PowerShell, детермінованість `public/js/sim/`, секрети без витоку, `PostToolUse` нагадування, маршрутизація українських промптів).
- Синтаксис і CLI `--help` усіх 4 Python-скриптів (`build_run_biomechanics_guides.py`, `nb3_sheet_cutout.py`, `chroma_sheet_cutout.py`, `render_nb3_comparison.py`), PowerShell AST-парсинг `gemini_tab_download.ps1` та JSON-валідація `.codex/hooks.json` і `.claude/settings.json` — **PASS**.
- Smoke-запуск `build_run_biomechanics_guides.py` (`--weapon unarmed`) + візуальна перевірка обох `3×2` гайдів — **PASS**.
- Smoke-запуск `tools/pixelfx`: `node tools/list.mjs hit` та `node tools/check.mjs` — **PASS**.
- Повний прогін `npm test` — **68/68 PASS**.
