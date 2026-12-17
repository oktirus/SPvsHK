# Пайплайни, скіли, правила та хуки SPvsHK (перенесено з GREY ASH 2026-12-15)

## 1. 2D-біг і локомоція (`run-biomechanics`)
- **Шлях:** `.agents/skills/run-biomechanics/` (+ дзеркало `.claude/skills/run-biomechanics/SKILL.md`) і `docs/RUN_LOCOMOTION_STANDARD.md`.
- **Скрипт:** `.agents/skills/run-biomechanics/scripts/build_run_biomechanics_guides.py` — генерує точні `1920×1080` `3×2` манекен-гайди `Stride A` (`F00–F05`, `GREEN = NEAR`) і `Stride B` (`F06–F11`, `BLUE = FAR`) за біомеханікою Річарда Вільямса (`~26°` нахил, горизонтальний закид п'яти `168°–178°`, повітряний політ `Flight A/B`). Пресет за замовчуванням для SPvsHK — `--weapon unarmed`; прапорець `--gdignore` зроблено опціональним.
- **Ключові гейти:** два окремі чисті чати Gemini Web 2K Native RGBA (ніколи не перевикористовувати чат Stride A для Stride B), збільшена перевірка `legs_ab_zoom.png`, Downscale-Only `scale <= 0.80×`, фізика `4/2`, `head_cx` X-lock, `Δhead_y <= 5 px`, каденс `step=3, ticks=36` для 60 Гц симуляції, staging поза `public/`.

## 2. NB3 / Chroma спрайт-пайплайн (`nb3-sprite-pipeline`)
- **Шлях:** `.agents/skills/nb3-sprite-pipeline/` (+ дзеркало `.claude/skills/nb3-sprite-pipeline/SKILL.md`).
- **Скрипти (`scripts/`):**
  - `nb3_sheet_cutout.py` — `--probe`, `--config`, `--audit` (премножений `RGBa` LANCZOS resize, `decontaminate_alpha()`, аудит хроматичних спеклів і відірваних островів VFX, QA-стріпи на темному й шаховому фоні).
  - `chroma_sheet_cutout.py` — `--probe`, `--config` для хромакею `#00FF00` (4-кутове семплювання, аналітичний un-premultiply, zero-green + zero-magenta despill, 2D BFS сегментація).
  - `render_nb3_comparison.py` — рендер 60 FPS H.264 `1280×720` (`yuv420p`) side-by-side відеопорівняння + зведеного контакт-листа (підтримує `--title`, за замовчуванням `"SPvsHK"`).
  - `gemini_tab_download.ps1` — scroll-safe завантаження повнорозмірних зображень із Gemini Web через Orca CLI.

## 3. Кодові VFX і арт-скіли
- **`tools/pixelfx/` + скіл `pixelfx`:** локальна MIT-бібліотека `patch-gg/pixelfx` (`0.3.0`, ревізія `a8415968`, 244 піксельні ефекти, Node 18+, без `npm install`, без не-MIT шрифтів `gallery/fonts` і важких GIF).
- **Арт та анімація (`.agents/skills/` + дзеркало `SKILL.md` у `.claude/skills/`):**
  - `disney-animation-rule-skill` — 12 принципів Діснея для процедурної анімації (`rig.js`, `motion.js`).
  - `art-consistency` — утримання обличчя, костюма й стилю між кадрами та аркушами.
  - `pixel-art-sprites` — піксельна анімація, читабельність силуету та обмежені палітри.
  - `game-image-generation-rules` — бекенд-агностичний цикл генерації й QA ігрового арту.
  - `image-enhancement` — структурований цикл `reason → specify → render → inspect → repair`.

## 4. Правила, права, Blender і хуки безпеки
- **`AGENTS.md`:** актуальні правила репозиторію (детермінованість `public/js/sim/`, ізоляція `render/`, маршрутизація скілів, вимога браузерної перевірки й ведення `Memory/` + `History/`).
- **`docs/ASSET_RIGHTS_REGISTER.md`:** реєстр походження й ліцензій поточних ресурсів SPvsHK.
- **`docs/BLENDER_PIPELINE.md`:** документація фактичного пайплайну Blender 5.2 LTS для слота 5 (`Супермен 3D`).
- **Хуки (`.codex/hooks/spvshk_hooks.py`, `.codex/hooks.json`, `.claude/settings.json`):**
  - `PreToolUse`: блокує деструктивні команди (`git reset --hard`, `git clean -f`, `git push --force`, `git branch -D`, рекурсивне видалення `rm -rf` / `Remove-Item -Recurse`), блокує недетерміновані виклики (`Math.random`, `Date.now`, `performance.now`, `Math.sin`/`cos`, `window.`/`document.`) у `public/js/sim/`, попереджає про захардкоджені секрети без витоку значення.
  - `PostToolUse`: нагадує запустити `npm test` після змін у `sim/` та браузерну перевірку (`npm start`) після змін у `render/`.
  - `UserPromptSubmit`: підказує релевантний скіл SPvsHK за ключовими словами українською й англійською.
