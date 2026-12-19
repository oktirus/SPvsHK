# Протокол 2026-12-17 — Issue #7: Супергьорл і Мері Ембрі (симуляція, HUD, озвучка, концепти й staging-гайди)

## Мета
Додати двох повноцінних бійців (**Супергьорл** `ch: 2` та **Мері Ембрі** `ch: 3`) з унікальними бойовими механіками, спецприйомами, MK-захватами (`U`), Ультра-атаками (`K+H`), 6 фаталіті, українською озвучкою перемоги, 4-слотовими SF6-портретами, AI та підготувати пайплайн 2D-спрайтів (`run-biomechanics` + `nb3-sprite-pipeline`).

## Що виконано
1. **Детермінована симуляція (`public/js/sim/data.js`, `public/js/sim/core.js`):**
   - Розширено `ROSTER` до 4 активних бійців: `СУПЕРМЕН`, `ХЕНКОК`, `СУПЕРГЬОРЛ`, `МЕРІ ЕМБРІ` (`atlas: null` для слотів 2–3 до завершення 60-позних 2D-атласів).
   - **Супергьорл (`ch: 2`):** повітряне скасування `sg_jp` (`sc: 1`) → `sg_hover` («Криптоніанське паріння», 1 раз за стрибок із переходом у `P/K/H`), `sg_wind` («Ураганний подих», `windPush: 16`), `sg_beam` («Косий тепловий зріз» з повітря), `sg_cross` («Космічний крос-ап» за спину), `sg_flare` («Сонячний спалах»), MK-захват «Криптоніанська карусель» (перекид за спину), Ультра «Сонячна буря», 3 фаталіті + 6 комбо.
   - **Мері Ембрі (`ch: 3`):** контрстійка `m_parry` («Гнів безсмертної» `[3, 23]` → автоматичний невразливий `m_parry_atk` + подія `parry`), `m_wall` («Удар крізь стіну» з відскоком від краю арени `wallBounce` + `wall_bounce`), `m_bolt` («Грозова дуга» зверху), `m_pull` («Вихор тиску», притягування `pull`), `m_gale` («Небесний розгін» з повітря), MK-захват «Кухонний нокаут», Ультра «Небесний гнів», 3 фаталіті + 6 комбо.
   - Дозволено повітряне скасування у `core.js:641` для прийомів із явним `chain`/`sc`.
2. **Серверний рахунок (`server.js`):**
   - Підрахунок командних перемог приведено до `game.F[match.w].ch % 2` (`0`/`2` — Криптон, `1`/`3` — Лос-Анджелес), зберігаючи сумісність із 2-елементним `online-score.json`.
3. **Аудіо, AI та рендер (`public/js/audio.js`, `public/js/ai.js`, `public/js/render/`):**
   - Додано [win_supergirl.mp3](file:///E:/файли/Робота/Game/SPvsHK/public/audio/announcer/win_supergirl.mp3) (`22 613 B`) та [win_mary.mp3](file:///E:/файли/Робота/Game/SPvsHK/public/audio/announcer/win_mary.mp3) (`17 598 B`) у тому самому CC0-тембрі диктора (StyleTTS2-uk → Seed-VC GPU → ffmpeg) + маршрутизацію `parry`, `wall_bounce`, `wind`/`pull`/`stormbolt`/`airbeam`/`flare`.
   - Оновлено `ai.js` (повітряні зв'язки Супергьорл, реактивне паррі Мері на загрозу, вибір усіх 4 бійців).
   - Зібрано 4-слотовий [portraits.png](file:///E:/файли/Робота/Game/SPvsHK/public/sprites/portraits.png) (`1024×256` RGBA).
   - Оновлено `rig.js`, `motion.js`, `characters.js` (розділення героїчного стилю з плащем/спідницею та вуличного без окулярів для Мері, `BODY[2..3]`, 18 `_w`/`_h` поз) і `renderer.js` (`parry`, `wall_bounce`, промені/вихори/блискавки, 6 фаталіті зокрема HD бетономішалка).
4. **Концепти та біомеханічний staging (`docs/`):**
   - Згенеровано та перевірено концепт-арти [docs/supergirl-concept.png](file:///E:/файли/Робота/Game/SPvsHK/docs/supergirl-concept.png) (`864×1152` RGBA) та [docs/mary-concept.png](file:///E:/файли/Робота/Game/SPvsHK/docs/mary-concept.png) (`864×1152` RGBA).
   - Побудовано 12f NEAR/FAR бігові та 4×2 ходові манекен-гайди у `docs/SupergirlStaging/` та `docs/MaryStaging/`.
   - Подальша пакетна генерація решти спрайт-аркушів через `image-generator` (Nano Banana) тимчасово вперлася в квоту `HTTP 429 RESOURCE_EXHAUSTED` (кулдаун до ~`12:20Z` / `~14:20` Київ).
5. **Документація й тести:**
   - Оновлено [docs/heroes.md](file:///E:/файли/Робота/Game/SPvsHK/docs/heroes.md), [docs/ASSET_RIGHTS_REGISTER.md](file:///E:/файли/Робота/Game/SPvsHK/docs/ASSET_RIGHTS_REGISTER.md), [tests/combos.test.js](file:///E:/файли/Робота/Game/SPvsHK/tests/combos.test.js), [tests/net.test.js](file:///E:/файли/Робота/Game/SPvsHK/tests/net.test.js), [tests/audio.test.js](file:///E:/файли/Робота/Game/SPvsHK/tests/audio.test.js) та створено [tests/new-fighters.test.js](file:///E:/файли/Робота/Game/SPvsHK/tests/new-fighters.test.js).

## Верифікація
- `npm test` — **114/114 PASS** (`0` fail).
- `COMBO_REPORT=1 node --test tests/combos.test.js` — **25/25 PASS** (усі 6 комбо для кожного з 4 бійців).
- `node tests/balance.js 200 201` — `wins: [209, 191]` (`skill: 0.6`), `wins: [233, 166]` (`skill: 1`).
- `python -B .codex/hooks/tests/test_spvshk_hooks.py -v` — **6/6 PASS**.
- Playwright (`http://127.0.0.1:8088/`): вибір `СУПЕРГЬОРЛ` vs `МЕРІ ЕМБРІ`, бій, SF6 HUD портрети, **0 errors / 0 warnings** у консолі.
