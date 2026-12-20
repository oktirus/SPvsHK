# Протокол: переведення Супермена 2025 у розширений атлас 68 поз (20 грудня 2026)

## Підсумок
Розширено `public/sprites/superman-2025.png` з `10×6` (`2880×1728`, `60` поз) до **`10×7` (`2880×2016`, `68` поз)** із підключенням усіх 8 нових Native RGBA поз із `docs/Superman2025Staging/raw/wave2_extras_8.png`. Резервна копія старого 60-позного атласу: [superman-2025_60_backup.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/superman-2025_60_backup.png).

## Додані пози (`#60..#67`, Downscale-Only `0.665×..0.700×`, `clipped = 0`)
- **`#60 heat_vision_up`** — погляд угору під ~35° для `ultra_att` і `grab_att` (виміряні зіниці: `xL=2.8`, `xR=5.6`, `y=52.6`).
- **`#61 win_redsun`** — унікальний фінал Фаталіті 1 «Червоне сонце».
- **`#62 win_ice`** — унікальний фінал Фаталіті 2 «Крижана могила».
- **`#63 win_sun`** — унікальний фінал Фаталіті 3 «Сонячний удар» (на коліні з розвіяним плащем).
- **`#64 grab_clinch`** — захват обома руками для `grab_try`, `grab_att` (старт) і `z_throw` (замах); `right_u=(27.8, 42.7)`.
- **`#65 air_punch_down`** — удар зверху вниз для `z_jp` (замість горизонтального `#51`); `right_u=(25.8, 26.4)`.
- **`#66 brake_stop`** — гальмування після спринту (`braking && t < 7`).
- **`#67 block_impact`** — важкий стоячий блок під ударом (`bstun && !bc`).

## Змінені файли
- [public/sprites/superman-2025.png](file:///E:/файли/Робота/Game/SPvsHK/public/sprites/superman-2025.png) (`2880×2016`, `RGBA`)
- [docs/Superman2025Staging/pack_wave2_68.py](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/pack_wave2_68.py) (пакувальник із premultiplied RGBA `LANCZOS` resize)
- [public/js/render/superman-2025-atlas.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/render/superman-2025-atlas.js) (`SM25_ROWS=7`, `SM25_POSES=68`, `SM25_LIMBS`, `clips`, `bstun`, `grab_try`/`grab_att`, `ultra_att`, `fin_att`, `braking`)
- [public/js/render/renderer.js](file:///E:/файли/Робота/Game/SPvsHK/public/js/render/renderer.js) (зіниці `#60`, `fin.done` `#61/#62/#63`, `braking`)
- [tests/superman-2025.test.js](file:///E:/файли/Робота/Game/SPvsHK/tests/superman-2025.test.js), [tests/grab.test.js](file:///E:/файли/Робота/Game/SPvsHK/tests/grab.test.js), [tests/meter.test.js](file:///E:/файли/Робота/Game/SPvsHK/tests/meter.test.js) (динамічні перевірки `< SM25_POSES` та явні тести `#60..#67`)

## Верифікація
- `npm test`: **121/121 PASS** (`11.94 s`). *(2 тести `grab.test.js` і `meter.test.js` спочатку впали через захардкоджену стару межу `< 60` — замінено на `< SM25_POSES`.)*
- `python -B .codex/hooks/tests/test_spvshk_hooks.py -v`: **6/6 OK** (`1.04 s`).
- **QA-смуга всіх 8 нових поз:** [wave2_68_qa.png](file:///E:/файли/Робота/Game/SPvsHK/docs/Superman2025Staging/wave2_68_qa.png) (масштаб голів/торсів 1:1 із `REF idle_0 #12` і `REF heat #44`).
- **Full HD відео (`1.0×` / `60 FPS`, `1920×1080`, `h264`, `yuv420p`, `3952` кадри = `65.87 с`, `122.98 MB`, `0` помилок консолі):** [superman_all_moves_68poses_1080p60.mp4](file:///E:/файли/Робота/Game/SPvsHK/docs/superman_all_moves_68poses_1080p60.mp4).
- **Контрольний аркуш (9 кадрів):** `p68_grid.jpg` оглянуто візуально (`#60`, `#61`, `#62`, `#63`, `#64`, `#65`).

## Не перевірялося / поза межами
- На кадрі `p68_01_block_impact_67.jpg` знято момент до контакту `h_h` (сам `#67` покритий юніт-тестом і `wave2_68_qa.png`).
- Коміт, push, закриття GitHub Issues і деплой не виконувались.
