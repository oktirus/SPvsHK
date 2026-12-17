# Пайплайн Blender 5.2 LTS у SPvsHK (3D → 2D спрайт-атласи)

**Станом на:** 2026-12-15 (структура та інженерні правила адаптовані з GREY ASH `BLENDER_PIPELINE.md` під фактичний 3D-пайплайн SPvsHK).

У SPvsHK Blender використовується для рендеру стабільних 2D-спрайтів із 3D-скелета (актуальний слот 5 — **Супермен 3D**, `atlas: 'superman-rig'`), що дає однаковий об'єм, пропорції, плащ і дуги ударів на кожному кадрі без «кипіння» деталей.

## 1. Фактичні джерела та скрипти SPvsHK

| Етап | Файл / скрипт | Призначення |
| :--- | :--- | :--- |
| **Вихідна 3D-модель** | `3Dmodels/20261213084513_bce6df6e.glb` | Початкова 3D-геометрія персонажа |
| **Сцена зі скелетом** | `3Dmodels/Superman-Rig.blend` | Робочий риг і матеріали в Blender 5.2 LTS |
| **Побудова/налаштування рига** | `tools/superman_rig.py`, `tools/superman_motion.py` | Постановка скелета, контроль суглобів, рухи |
| **Опис кліпів і таймінгів** | `tools/superman_clips.mjs` | Мапінг 83 бойових і рухових кліпів на такти симуляції `public/js/sim/data.js` |
| **Пакетний рендер у Blender** | `tools/superman_game_render.py` | Відтворюваний headless-рендер кадрів (`blender -b ... -P ...`) |
| **Пакування атласів WebP** | `tools/superman_pack.py` | Збірка `public/sprites/superman-rig-0..14.webp` + `public/sprites/superman-rig.json` (1 390 записів, 1 251 унікальна область) |
| **Порівняння та прев'ю** | `tools/superman_atlas.py`, `tools/superman_compare.py` | Контакт-аркуші й відео-рев'ю (`docs/superman-3d-*.mp4/.png`) |
| **Рантайм-відтворення** | `public/js/render/superman-rig.js` | Читання JSON-атласу та синхронізація з 60 Гц станом симуляції |

## 2. Інструменти й робочі обмеження

- **Blender 5.2 LTS** (`bpy` через headless CLI `blender -b` або live MCP).
- **Апаратна база (GTX 1070, 8 GB VRAM):** комфортно тягне EEVEE / Cycles CUDA та базову симуляцію плаща/тканини.
- **Синхронізація з 60 Гц симуляцією:** перший активний кадр `su` з `public/js/sim/data.js` має відповідати фактичному контакту кулака/стопи на відрендереному кадрі (`docs/combat-animation-standard.md`).
- **Скіли для роботи з Blender у цьому репо:**
  - `blender-core`, `blender-character-rigging`, `blender-animation`, `blender-clothing`, `blender-lighting-lookdev`, `blender-rendering`, `blender-retopology-uv`, `blender-texture-baking`, `blender-asset-qa`
  - `game-dev-combat-animation` — перевірка рук, зап'ясть, ліктів, колапсів суглобів і дуг ударів на кожному кадрі
  - `sprite-atlas` — стабільні півоти, відсутність bleeding між клітинками та тремтіння опорної стопи

## 3. Порядок змін і обов'язкова верифікація

1. Перед пакуванням звіряти `sockets.json` / список кліпів із `tools/superman_clips.mjs`.
2. Для пробного прогону передавати `tools/superman_pack.py` окремий каталог результатів поза `public/sprites/`, щоб не перезаписати робочий атлас до перевірки.
3. Оглядати контакт-аркуш і 60 FPS порівняльне відео (`docs/superman-3d-combat-review.mp4` / `before-after.mp4`) на артефакти суглобів, плаща й лінії підлоги.
4. Після оновлення `public/sprites/superman-rig.*` запускати:
   ```powershell
   node --test tests/superman.test.js
   npm test
   ```
   та перевіряти слот 5 у реальному браузері (`npm start`, обидва напрямки, екран вибору й бій).
5. Будь-яку нову 3D-модель або зовнішній асет фіксувати в [`docs/ASSET_RIGHTS_REGISTER.md`](ASSET_RIGHTS_REGISTER.md).
