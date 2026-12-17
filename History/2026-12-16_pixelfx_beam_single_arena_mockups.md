# 2026-12-16 · `pixelfx` VFX для спецприйомів, повноекранний тепловий зір, одна арена, 5 звуків стрибка і 5 UI/UX макетів MK × SF

## Що зроблено

1. **5 варіантів SFX стрибка (staging, `public/audio/sfx/jump.mp3` ще не замінено до вибору):**
   - Згенеровано через `game-sfx` (`sa3.cpp` Vulkan, `steps=8`, `1.5 s`, seeds `30101..30105`), обрізано й зведено `ffmpeg` у `docs/JumpVariantsStaging/`:
     - `jump_1_whoosh.mp3` — короткий повітряний ривок (`0.28 s`);
     - `jump_2_sneaker.mp3` — різкий відштовх кросівкою (`0.24 s`);
     - `jump_3_sonic.mp3` — важкий супергеройський поштовх бетоном (`0.30 s`);
     - `jump_4_cape.mp3` — хльосткий змах плаща (`0.30 s`);
     - `jump_5_arcade.mp3` — сухий класичний аркадний стрибок (`0.22 s`);
     - `jump_all_5_preview.mp3` — зведена склейка всіх 5 варіантів із паузами `0.5 s`, прослухано.

2. **Єдина арена «Дахи над портом»:**
   - У `public/js/sim/arenas.js` видалено 4 процедурні арени (`Каньйон`, `Лабораторія`, `Морський термінал`, `Електростанція`), залишено лише `ARENAS[0]` («Дахи над портом»).
   - У `public/js/sim/core.js` додано guard `ARENAS.length > 1` у `stepSelect` і скиданні після `matchEnd`.
   - У `public/js/render/stage.js` видалено `buildAlternate(1..4)`; у `public/js/render/renderer.js` прибрано підказку `E — змінити арену`, коли `ARENAS.length <= 1`.
   - Оновлено `tests/arenas.test.js`.

3. **Супермен: «Тепловий зір» (`z_spear`) → миттєвий лазер на всю арену:**
   - У `public/js/sim/data.js` замінено снаряд `proj` на миттєвий хітбокс `hb: [6, 41, 560, 14]`, `su: 13`, `ac: 7`, `rc: 22`, `ranged: 1` (дістає на всю ширину `STAGE_W = 560`, але проходить над сидячим бійцем висотою `36..38 < 41`).
   - У `public/js/sim/core.js` додано `{ e: 'beam', i: f.i, k: 'heat' }` на `t === m.su` (синхронізує звук `proj_heat` у `public/js/audio.js`) та ізольовано `applyHit` від відштовхування атакуючого у стіну при `h.ranged`.
   - У `public/js/ai.js` додано реакцію бота на повноекранний `z_spear` (присід або блок на будь-якій відстані).
   - Оновлено `docs/heroes.md` і `tests/sim.test.js` (перевірено влучання `x=40 → x=500` і ухилення присідом).

4. **`pixelfx` VFX-атлас для спецприйомів і контактів (`public/sprites/vfx-pixelfx.png` + `.json`):**
   - Згенеровано й переглянуто `contact.png` 9 ефектів із `tools/pixelfx/` (`--no-actor --bg none`): `arcane/arcane-beam` (перефарбований у багряно-золоту палітру теплового зору), `ice/frost-breath`, `ice/freeze`, `impacts/ground-slam`, `impacts/crit-hit`, `lightning/thunderclap`, `lightning/zap-hit`, `explosions/plasma-explosion` (золото-червоний+блакитний), `status/haste`.
   - Запаковано `72` обрізаних кадри в компактний RGBA-атлас `1024×1590` (`972 709` байт) + JSON (`4 798` байт).
   - У `public/js/render/renderer.js` підключено `loadVfxAtlas()`, `drawBeams()` (суцільний лазер `heat_beam` від очей Супермена на всю сцену або до суперника з іскрами), `frost_breath` + `freeze_ice` для `z_frost`, `thunderclap` для `h_burst`, `ground_slam` для `h_bolt`/`z_dive`/`h_drop`/`ac`/`barrel`, `zap_hit` для `quake`/`armor`/`tp`, `plasma_blast` для вибуху газового балона `tank`, `crit_hit` для важких влучань і `clash`, `haste_trail` для `z_comet`/`z_zenith`/`h_ram`.

5. **5 UI/UX-макетів у стилі *Mortal Kombat × Street Fighter* (`docs/UiMockupsStaging/` + `orca-visual`):**
   - Згенеровано 5 16:9 концепт-макетів на базі `rooftop-4k`, `superman-2025-concept` і `hancock-street-concept`: (1) *MK11 Dark Iron & Ember*, (2) *SF III / Alpha Neon Arcade*, (3) *SF6 Urban Street Ink*, (4) *Classic MK3 Basalt & Bronze Dragon*, (5) *SPvsHK Comic Arcade Hybrid*.

## Верифікація
- `npm test` — **77/77 PASS**.
- `python -B .codex/hooks/tests/test_spvshk_hooks.py -v` — **6/6 PASS**.
- Playwright (`http://localhost:8099/`, `local` Супермен 2025 vs Хенкок): перевірено єдину арену (`arenaAfterE === 0`), повноекранне влучання `z_spear` (`x=420 → 140`, `hp: 100 → 90`), візуальний рендер `heat_beam`, `frost_breath`, `thunderclap` (`0` помилок і `0` попереджень консолі).
- Сервер `oracle-hub` не змінювався (чекає вибору звуку стрибка й UI/UX-макета від власника).
