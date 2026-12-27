# 2026-12-26 — Оновлення аудіо SPvsHK через `/gemini-music` (`lyria-4`) — етап 1 (`bgm-rooftop.mp3`)

## 1. Узгоджений план (3 генерації `lyria-4`)
1. `bgm-rooftop.mp3` («Дахи над портом») — **ВИКОНАНО Й ІНТЕГРОВАНО ЛОКАЛЬНО**.
2. `bgm-park.mp3` («Міський парк») — **відкладено**: після першої генерації спрацював `Quota limit reached, change access method to continue` (ковзне вікно квоти `lyria-4`, відкрився 1 слот; повторних запитів не робили за правилами скіла).
3. `stingers_reel.mp3` (фанфари/UI `round/fight/finish/win/star/ko/ui/ok`) — **очікує наступне вікно квоти `lyria-4`**.

## 2. Згенерований трек (`bgm-rooftop.mp3`)
- **Модель:** `lyria-4` (Google AI Studio, `key_off`, Orca `identity = clean`).
- **Song title:** `Rooftop Rumble` (`16.8 с` генерації).
- **Сирий файл (`48 kHz` стерео):** `docs/AudioStaging/lyria4_20261226/raw/bgm-rooftop-lyria4-raw.mp3` (`1 693 760 B`, SHA-256 `680c33f7c33dd613ab7450cc517a5a8a6d5c9b956ff17d0eb1cbbb13f274b1cb`).
- **Мастеринг (`master_bgm.py`, 2-pass EBU R128):** `highpass=f=65:p=2`, fade-in `0.35 с`, fade-out `1.5 с`, `loudnorm=I=-16:TP=-1.5:LRA=8`, `44.1 kHz` стерео MP3 `-q:a 2`.
- **Фінальний файл (`public/audio/bgm-rooftop.mp3`):**
  - Розмір: `1 728 286 B`, SHA-256: `c8bedc02f8b00a2c17e09140c3ecc5dc99696e29e19b043bbf2e601dc83b860e`
  - Тривалість: `70.248 с`, `44 100 Hz`, стерео (`mp3`)
  - Рівні: **`-16.0 LUFS`**, `LRA = 1.7 LU`, **`True Peak = -1.4 dBFS`**, `max_volume = -1.4 dB`, `mean_volume = -18.4 dB`.
- **Бекап старого ACE-Step:** `docs/AudioStaging/lyria4_20261226/backup_orig/bgm-rooftop.mp3`.
- **QA:** спектрограма [bgm-rooftop-spectrogram.png](file:///E:/файли/Робота/Game/SPvsHK/docs/AudioStaging/lyria4_20261226/mastered/bgm-rooftop-spectrogram.png) та аудіо прослухано — чистий інструментал без вокалу й кліпінгу, `node --test tests/audio.test.js` **2/2 PASS**, `HTTP 200` на `http://127.0.0.1:8085/audio/bgm-rooftop.mp3`.
- **Реєстр прав:** додано запис `SP-AUDIO-003` у [ASSET_RIGHTS_REGISTER.md](file:///E:/файли/Робота/Game/SPvsHK/docs/ASSET_RIGHTS_REGISTER.md).
