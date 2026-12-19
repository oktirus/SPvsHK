# 2026-12-17 — Паркові SFX та саундтрек арени «Міський парк» [Issue #3]

## Підстава
Реалізація GitHub Issue [#3](https://github.com/oktirus/SPvsHK/issues/3): окреме звучання для руйнування 4 предметів парку та 2-й саундтрек для арени **«Міський парк»** із динамічним перемиканням залежно від `S.arena`.

## Виконані зміни

### 1. 4 нові паркові SFX (`game-sfx` / Stable Audio 3 Small-SFX → `public/audio/sfx/`)
- Згенеровано на GTX 1070 (`Vulkan`, `sa3.cpp`), обрізано до чистої одиничної події з мікро-фейдами й нормалізовано `ffmpeg` (`-12.5..-13.0 LUFS`, `44.1 kHz`, stereo `112 kbps` MP3), усі 4 прослухано:
  - `prop_bench.mp3` (`0.85 с`, `12 843 Б`) — тріск дерев'яних планок і металевий дзвін рами лавки.
  - `prop_trashbin.mp3` (`1.00 с`, `15 037 Б`) — гучний порожнистий удар по сталевому смітнику з дзвоном кришки.
  - `prop_hydrant.mp3` (`1.25 с`, `18 329 Б`) — злам чавунного вентиля та високонапірний гейзер води.
  - `prop_scooter.mp3` (`0.95 с`, `14 306 Б`, дубль B seed `445`) — удар алюмінієвої рами й коротке електричне іскріння батареї.

### 2. Саундтрек арени «Міський парк» (`ACE-Step 1.5 Vulkan0` → `public/audio/bgm-park.mp3`)
- Згенеровано 2 дублі (`75 с` кожен, `acestep-5Hz-lm-1.7B-Q8_0.gguf` + `acestep-v15-turbo-Q8_0.gguf`), прослухано обидва:
  - Обрано **Take A (`spvshk_park_bgm_a`)** — `~125 BPM` аркадний синт-фанк у дусі вечірніх паркових стейджів *Street Fighter* (мелодійний слеп-бас, теплі акорди й яскрава Capcom синт-мідь).
  - Зведено по фазі/ритму рівнопотужним косинусним crossfade (`0.80 с`) у безшовну петлю **`68.218 с`** (`1 092 588 Б`, `128 kbps` stereo, `-14.5 LUFS`, `+1.5 dB @ 85 Hz`, `-1.5 dB @ 3.5 kHz`); стик (`seam_check.mp3`) перевірено на слух.

### 3. Перемикання BGM за ареною, WebAudio-фолбеки, тести й реєстр
- [public/js/audio.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/audio.js):
  - Розширено `SFX_KEYS` до `34`, додано `BGM_TRACKS` (`0 → bgm-rooftop.mp3`, `1 → bgm-park.mp3`), `setMusicArena(arena)` та автоматичну синхронізацію треку в `playEvents(S, CHARS)`.
  - У `prop_hit` паркові об'єкти (`bench`, `trashbin`, `hydrant`, `scooter`) підключено до власних SFX (`prop_bench`, `prop_trashbin`, `prop_hydrant`, `prop_scooter`) + додано WebAudio fallback-реалізації.
- [public/js/main.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/main.js): передача `app.S.arena` у `startMusic` / `setMusicArena` при старті локальної/онлайн гри та поверненні в меню.
- [tests/audio.test.js](file:///E:/файли/Робота/Game/SPvsHK/tests/audio.test.js) та [docs/ASSET_RIGHTS_REGISTER.md](file:///E:/файли/Робота/Game/SPvsHK/docs/ASSET_RIGHTS_REGISTER.md) оновлено.

## Верифікація
- `npm test` — **97/97 PASS** (`0` помилок, оновлені перевірки у [tests/audio.test.js](file:///E:/файли/Робота/Game/SPvsHK/tests/audio.test.js) покривають обидва BGM-треки, 34 SFX та `setMusicArena`).
- `python -B .codex/hooks/tests/test_spvshk_hooks.py -v` — **6/6 OK**.
- **Playwright (`http://127.0.0.1:8088/`, 1280×720):** `AudioContext state = "running"`, `bgmTracksLoaded = [0, 1]`, `sfxLoaded` = 34/34, `voicesLoaded` = 9/9; натискання `E` на екрані вибору перемкнуло `bgmArena: 0 → 1` (`bgmPlaying: true`), кидок смітника в арені «Міський парк» спрацював (`props: [true, false, true, true]`), **0 помилок і 0 попереджень у консолі**.
