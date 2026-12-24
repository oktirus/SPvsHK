# 2026-12-24 — Завершення всіх хвиль (0–4), живий QA та фінальне відео 1080p 60 FPS

> **СТАТУС: ЛОКАЛЬНО ВИКОНАНО ТА ПЕРЕВІРЕНО (без коміту, пушу, деплою чи закриття GitHub Issues `#13`/`#16`).**
> **БЕЗПЕКА:** не комітити й не пушити `docs/full_code_and_visual_review_2026-12-23.md` у публічний репозиторій, доки фікс **`N-1`** (`server.js`) не задеплоєний на `oracle-hub`. `server.js` можна деплоїти окремо; зміни в `public/js/sim/core.js` — **обов'язково** разом сервер + клієнт.

## 1. Підсумок виконаних робіт по хвилях

### Хвиля 0 (раніше, `History/2026-12-23_waves_0_1_3.md`)
- **`N-1`**, **`N-2`**, **`N-3`** (`server.js`, `tests/net.test.js`): `ws.on('error')` до перевірки лімітів, `MAX_PING_PER_SEC = 20`, SHA-256 `ETag`/`304`.
- **`M-5`**, **`V-7`**, **`V-11`** (`hd-atlas.js`, `renderer.js`): `sxScale`/`syScale`, одинарна аура Супермена, P2 відображення в калюжах.

### Хвиля 1 (раніше, `History/2026-12-23_waves_0_1_3.md`)
- **`H-1`**, **`S-1..S-7`**, **`V-9`**, **`H-3`**, **`H-4`**, **`M-1`/`M-2`**, **`M-9`**, **`V-1`**, **`V-3`**, **`F-1`**, **`C-1..C-3`**, **`U-4`** (`sim/core.js`, `main.js`, 4 атласи, `renderer.js`, `tests/wave1-regressions.test.js`).

### Хвиля 2A — UX, пауза, мобільні режими, звук, складність (`U-1`, `U-2`, `U-3`, `U-6`, `U-7`, `U-8`)
- `public/index.html`, `public/style.css`, `public/js/main.js`, `public/js/audio.js`:
  - **`U-1`/`U-7`**: меню паузи `#pause` (`Esc` / `≡` / геймпад), підтвердження виходу `#quitConfirm`, слайдери гучності (`#volBgm`/`#volVoice`/`#volSfx`), `localStorage` (`svh_settings_v1`), `AI_LEVELS` (`0.35 / 0.60 / 0.90`), `reducedFx` (`prefers-reduced-motion`), прибрано подвійний звук KO у `audio.js`, пауза звуку на `visibilitychange`.
  - **`U-2`/`U-3`**: портретний підказник `#rotateHint` під час активної гри (`390×844`), 2-колонкове компактне альбомне меню (`844×390`), змінні `--tp-scale`/`--tp-opacity`.
  - **`U-6`/`U-8`**: HTTP fallback для `#copyLink`, піднятий заголовок `ОБЕРИ ГЕРОЯ`.

### Хвиля 2B — Симуляція предметів (`S-8`), ШІ (`S-9`) та анти-спідхак (`N-5`)
- `public/js/sim/arenas.js`: симетричні предмети парку відносно `x=280` (`[138, 198, 362, 422]`).
- `public/js/sim/core.js`: **`S-8`** — `delay: 6` тіків замаху перед польотом; **виправлено баг у цій сесії** (`core.js:996,1002`), коли предмет міг завдати удару на тіку `delay === 0 && t === 0` ще до початку руху.
- `public/js/ai.js`: **`S-9`** — випадкові добивання (`H`/`FIN_H`/`FIN_J`), `reactDelay`, захист від `drive`/`ultra`/`grab`, покарання, захват проти стоячого блоку, кидки предметів і EX-прийоми.
- `server.js`: **`N-5`** — `antiSpeedhack = true` (ігнорує нарахування `total`, якщо `game.f > elapsed*60 + 180`); додано unit-тест у `tests/net.test.js`.

### Хвиля 2C — Спільний P2 реколор, ледачі `altImg`, FX і переходи (`V-5`, `V-6`, `V-8`, `V-10`, `P-2`/`P-3`, `M-3`, `M-4`, `M-7`, `M-8`, `H-5`, `F-2`, `Q-4`)
- **`V-10`**: створено `public/js/render/p2-recolor.js`, підключено в `lbs-idle-configs.js` і всі 4 атласи.
- **`P-2`/`P-3` + `F-2`**: ледачий `ensureAltSrc(atlas, page)` у `hd-atlas.js` (`altImg: null` до реального дзеркального матчу), рвана світна крайка розпаду для `ice`/`stone`/`fire`.
- **`renderer.js`**: **`V-5`** (HD спалахи замість піксельних), **`V-6`** (м’якіший спалах із підтримкою `reducedFx`), **`V-8`** (атмосферний серпанок за бійцями; **зловлено й виправлено живим QA баг `ReferenceError: OUT_H is not defined`** → `VIEW_W * SCALE` / `VIEW_H * SCALE` + guard у `tests/real-atlas-guards.test.js`), **`H-5`** (`sg_wind` із рівня рота, `hd_storm_cloud` до блискавки `m_bolt`, радіус `opStorm < 115`), **`M-3`** (перехідні кадри `crouch/block/land→stand`), **`M-4`** (дихання у `crouch/block/dizzy/win`), **`M-7`** (тремтіння у `hitstop`), **`M-8`** (3-тіковий поворот).

### Хвиля 3 — 1080p арени, +32 нові 2K RGBA пози та Superman `run_v8`
- `public/sprites/stage-rooftop-bg.webp`: прибрано віддзеркалену праву ТВ-антену (підтверджено на `04_rooftop_mary_p2_and_antenna.png` і `s04_sm_run_v8.jpg`).
- `public/sprites/hancock-street-hd*.webp` (`89` поз), `supergirl-2026-hd*.webp` (`77` поз), `mary-embrey-hd*.webp` (`77` поз) — +32 нові 2K Native RGBA пози (`M-1`/`H-2`/`M-6`).
- `public/sprites/superman-2025-hd.webp` (`1 351 034 B`, бекап у `docs/Superman2025Staging/backup_before_v8/`): промоучено чіткий `run_v8` (`#0..#11`, `0.50×`, повний 3/4 щит `S`, `ΔcapeMid = 5.2 HD px` проти старих `60 px`). *(Чесна примітка: `B_v8` повторює ту саму провідну ногу/руку, що й `A_v8`, доки не згенеруємо окремий протифазний `B`.)*

### Хвиля 4 — Спільний модуль поз, реальні автотести та документація (`Q-1`, `Q-2`, `Q-5`, `S-10`)
- `public/js/render/pose-table.js` (`Q-2`), `tests/real-atlas-guards.test.js` (`Q-1`, + guard проти `OUT_W`/`OUT_H`), `docs/heroes.md` (`Q-5`).

## 2. Верифікація
- **`npm test`**: **141/141 PASS**, `0 fail`, `12 180.2 ms` (після правки `OUT_W`/`OUT_H` додатково прогнано `node --test tests/real-atlas-guards.test.js` — **5/5 PASS**).
- **`test_spvshk_hooks.py`**: **6/6 OK** (`1.311 s`).
- **`git diff --check`**: exit `0` (лише LF/CRLF попередження).
- **`node tests/balance.js 2000 20001`** (`S-10`, після фіксу `S-8`):
  - `skill: 0.6`: `wins: [1998, 1993]`, `draws: 9`, `left: 1957`, **`supermanPct: '50.0'`**
  - `skill: 1.0`: `wins: [2118, 1876]`, `draws: 6`, `left: 1931`, **`supermanPct: '53.0'`**
- **Живий Playwright QA** (`qa_final_viewports.mjs` після фіксу `OUT_H`): **`pauseVisible: true`**, **`rotateVisible: true`**, **`errCount: 0`**, **`errors: []`**. Оглянуто `01_menu_1080p.png`, `03_pause_u1_1080p.png`, `04_rooftop_mary_p2_and_antenna.png`, `05_rooftop_hancock_p2.png`, `06_menu_landscape_844x390.png`, `07_portrait_rotate_390x844.png`.
- **Фінальне відео** [spvshk_all_fixes_final_1080p60.mp4](file:///E:/файли/Робота/Game/SPvsHK/docs/spvshk_all_fixes_final_1080p60.mp4):
  - `ffprobe`: `h264 (High)`, **`1920×1080`**, `yuvj420p`, **`60/1 fps`**, **`1428` кадрів / `23.80 с`**, **`20 508 072 B`** (~19.56 MB), **`errCount: 0`**.
  - Оглянуто кадри: `s04_sm_run_v8.jpg`, `s04b_sm_airp.jpg`, `s04c_hk_walkback.jpg`, `s06_park_prop_throw.jpg`, `s07_sg_wind.jpg`, `s08_mary_bolt.jpg`, `s09_drive_hd_fx.jpg`, `s10_fatality_dissolve.jpg` (усі 8 чіткі; на `s10` чистий західний фон без синьої заливки; у `s04..s10` тимчасовий підпис відео `#__cap` трохи торкався нижньої панелі підказок `J/K/L`, сама гра не зачеплена).

## 3. Що свідомо залишено на окремий крок
- **`N-4`**: динамічне переузгодження online delay між раундами в `lockstep.js`.
- **`Q-3`**: розбиття `renderer.js` (~4560 рядків) на `camera.js`/`fx-hd.js`/`finishers.js`/`hud.js` (винесено лише `p2-recolor.js` та `pose-table.js`, щоб не ризикувати великим рефактором).
- **`F-3` / `F-4` / `C-4` / `U-5` / `U-8` (4-портретна сітка)**: косметичні допрацювання (прогрес-бар `#loading` уже в HTML/CSS, залишилось підв'язати живі лічильники).
- **Справжня протифазна генерація `Stride B` для `run_v8` Супермена** і **повний 2K реген базової 81 пози Хенкока**.
- **Дрібниця P2 Мері (`04_rooftop_mary_p2_and_antenna.png`):** ледь помітний бордовий блік на складці правих джинсів, де `b - r <= 3` та `sat <= 0.16`.
- **`public/sprites/superman-2025.png`** залишено, бо його читають `tests/eye-anchors.test.js` і `tests/superman-2025.test.js`.
