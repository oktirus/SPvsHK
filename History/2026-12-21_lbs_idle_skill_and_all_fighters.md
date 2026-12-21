# 2026-12-21 — База знань, скіл `lbs-idle-rig`, правила проєкта та LBS idle для всіх 4 бійців

## Що зроблено

### 1. База знань, скіл та правила репозиторію
- Створено базу знань [knowledge/lbs-idle-rig.md](file:///E:/файли/Робота/Game/SPvsHK/knowledge/lbs-idle-rig.md) та додано посилання в [knowledge/README.md](file:///E:/файли/Робота/Game/SPvsHK/knowledge/README.md).
- Створено й віддзеркалено проєктний скіл [`.agents/skills/lbs-idle-rig/SKILL.md`](file:///E:/файли/Робота/Game/SPvsHK/.agents/skills/lbs-idle-rig/SKILL.md) ↔ [`.claude/skills/lbs-idle-rig/SKILL.md`](file:///E:/файли/Робота/Game/SPvsHK/.claude/skills/lbs-idle-rig/SKILL.md) (`drifted=0`).
- Додано в правила проєкта [AGENTS.md](file:///E:/файли/Робота/Game/SPvsHK/AGENTS.md) і [CLAUDE.md](file:///E:/файли/Робота/Game/SPvsHK/CLAUDE.md), а також авто-роутинг (`idle`/`lbs`/`stance`/`breathing`/`blink` / `стійк`/`диханн`/`морганн`) у [`.codex/hooks/spvshk_hooks.py`](file:///E:/файли/Робота/Game/SPvsHK/.codex/hooks/spvshk_hooks.py) та тест у [`test_spvshk_hooks.py`](file:///E:/файли/Робота/Game/SPvsHK/.codex/hooks/tests/test_spvshk_hooks.py).

### 2. Спільний LBS idle-рушій та всі 4 бійці (`253.8 KB` lossless WebP сумарно)
- [public/js/render/lbs-idle-core.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/render/lbs-idle-core.js) — спільний рушій без дублювання (3-шарові й 1-шарові роги, точні `e/f` афінного трикутника + `0.45 px` напуск + локальний `drawImage` + `rig.gridCache`, двонаправлений `smoothstep`, `periodicHermite`, 3-фазне моргання або діагональний блік окулярів, вторинна хвиля `secondary`, `post.tint`, `lastScratchAlt`).
- [public/js/render/lbs-idle-configs.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/render/lbs-idle-configs.js) — декларативні конфіги та P2-реколори для всього ростера:
  - **Супермен 2025 (`superman-2025`):** 3 шари (`73.5 KB`), `144/108/76/240/270/480`, 3-фазне моргання, `yOffset=+3`, P2 Solar Black Suit.
  - **Хенкок (`hancock-street`):** 1 шар (`64.5 KB`, чистий downscale `0.9887×` із `raw/idle_block_crouch_8.png`), `156/118/84/264/295/520`, **діагональний блік по окулярах** + легкий рух полів худі, `yOffset=+3`, P2 Street Cobalt.
  - **Супергьорл 2026 (`supergirl-2026`):** 1 шар (`64.7 KB` із `supergirl-2026-hd.webp`, бо `gemini-nano-banana-3` повернув `HTTP 503` на `body_no_cape`), `128/96/68/216/245/430`, вторинна хвиля крила плаща/нижньої складки/волосся/спідниці + 3-фазне моргання (`222,112` / `236,114`), `yOffset=0`, P2 Dark Kara.
  - **Мері Ембрі (`mary-embrey`):** 1 шар (`51.1 KB` із `mary-embrey-hd.webp`), `138/104/74/232/260/460`, вторинна хвиля полів кардигана і довгого волосся + 3-фазне моргання (`221,103` / `236,105`), `yOffset=0`, P2 Wine Cardigan (джинси збережено).
- [public/js/render/superman-idle-rig.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/render/superman-idle-rig.js) спрощено до тонкої обгортки над спільним рушієм.
- [public/js/render/renderer.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/render/renderer.js) підключає `this.idleRigs` **перед** `hdActive`, із типом `'lbs-idle'`, миттєвим перериванням на `0`-му кадрі та mirror-безпечними віддзеркаленнями у калюжах.

## Верифікація
- `npm run check:agents` — **PASS** (`drifted=0`, усі посилання валідні).
- `npm run test:hooks` — **6/6 OK**.
- `npm test` — **122/122 PASS** (`12.5 s`).
- `git diff --check` — `exit 0`.
- **Живий Chromium (Playwright):**
  - 6/6 WebP завантажено **HTTP 200**, **`consoleErrors: []`**, **`pageErrors: []`**, `390×844` `overflowX: false`.
  - **Мікробенчмарк кожного рогу окремо (headless CPU, `40` кадрів):**
    - `superman-2025`: `avg 2.04 ms / p50 1.90 ms / p95 3.10 ms`
    - `hancock-street`: `avg 1.38 ms / p50 1.30 ms / p95 2.00 ms`
    - `supergirl-2026`: `avg 1.66 ms / p50 1.60 ms / p95 2.70 ms`
    - `mary-embrey`: `avg 1.44 ms / p50 1.30 ms / p95 2.50 ms`
  - **Переходи й живий рух (`idleMotionDiffPixels` у зоні ніг/торсу між тіками `0` і `18` + `block`):**
    - `superman`: `81 188 px`, `block` миттєво;
    - `hancock`: `23 165 px`, `block` миттєво;
    - `supergirl`: `5 581 px`, `block` миттєво;
    - `mary`: `1 602 px`, `block` миттєво.
  - **Візуальний огляд:** `all4_magenta_and_blink_qa.png` (`#FF00FF` P1, P2 та 4× зум повік/бліку окулярів — **0 швів, 0 зачеплених брів**), `live_seg_40/220/400/580.jpg`, `all4_mobile_sg_mary.png`.
  - **1080p60 живе відео всіх 4 бійців:** [docs/all_fighters_lbs_idle_1080p60.mp4](file:///E:/файли/Робота/Game/SPvsHK/docs/all_fighters_lbs_idle_1080p60.mp4) (`1920×1080`, `60 fps`, `12.0 s`, `720` кадрів, `4.05 MB`).

## Обмеження й що далі
- Через `HTTP 503` на `gemini-nano-banana-3` Супергьорл зараз використовує **цільний 1-шаровий HD-спрайт** із плавним вторинним полем плаща/спідниці/волосся (0 розрізів і 0 швів). За потреби пізніше можна замінити лише `supergirl-2026-idle-body.webp` на 3-шаровий варіант із AI `body_no_cape`.
- На відео `all_fighters_lbs_idle_1080p60.mp4` верхня плашка підпису трохи торкається напису `ТРЕНАЖЕР`.
- Зміни локальні (не закомічено, не запушено, не задеплоєно).
