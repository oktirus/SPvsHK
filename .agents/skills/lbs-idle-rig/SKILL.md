---
name: lbs-idle-rig
description: Build, verify, and integrate seamless 432x432 HD Canvas 2D LBS-skinned idle rigs for SPvsHK fighters (zero seams, 0 px boot drift, desynced cape/hair/cloth cycles, pelvis+knee+weight shift, lagged multi-joint arms, real 3-phase blink or sunglass glint, P2 recolor, puddle reflections, 0-frame combat interrupt). Always use when creating, upgrading, or fixing any character idle/stance animation.
---

# Проєктний скіл: Безшовний HD LBS idle-ріг (`lbs-idle-rig`)

> Використовуй цей скіл щоразу, коли створюєш, переробляєш або виправляєш **спокійну стійку (idle)** будь-якого 2D-персонажа в SPvsHK. Довідкова база знань: `knowledge/lbs-idle-rig.md`.

## Коли застосовувати / що НЕ робити

- **Застосовуй:** один цільний HD-спрайт тіла (без плаща для героїв із плащем) + окремий суцільний плащ із запасом прихованої спини + мантія коміра, анімовані в реальному часі через Canvas 2D афінну LBS-сітку (`public/js/render/lbs-idle-core.js`).
- **НЕ роби:**
  - не генеруй AI in-betweens між `#12–#15` (вони мерехтять і зміщують стопу);
  - не ріж спрайт на 6–8 окремих твердих шарів (paper-doll шви під пахвами й біля пояса);
  - не хардкодь метрики (`boot_drift = 0.0` тощо) — завжди вимірюй по реальних пікселях/кадрах;
  - не змінюй `public/js/sim/`.

## Обов'язковий покроковий пайплайн

### 1. Підготовка чистих 432×432 шарів (у staging поза `public/`)
1. Визнач джерело `#12` (idle) і точний півот `[216, 408]` на комірці `432×432`:
   - Якщо герой **з плащем** (наприклад, Супермен, Супергьорл):
     - Згенеруй `<hero>_body_no_cape_1024.png` у Native RGBA (`alpha=0` по кутах) за точним референсом `#12` (повністю прибрати плащ за спиною і на плечах, зберігши обличчя, спідницю/емблему/руки/ноги 1:1).
     - Зроби чистий **downscale** до `432×432` із півотом `[216, 408]` (`body_432.png`).
     - Витягни суцільний плащ (`cape_432.png`) із `#12` мінус маска `body_432.png`, **обов'язково домалювавши приховану спину плаща** з запасом **`>16 px`** під торсом і плечима, та окремо малий комір/мантію на плечах (`mantle_432.png`).
     - Зроби `clean_layers_magenta_qa.png` на `#FF00FF` і перевір очима (**0 дірок/щілин**).
   - Якщо герой **без плаща** (наприклад, Хенкок, Мері Ембрі):
     - Зроби чистий **downscale** із raw `#12` (або візьми вже готовий `432×432` HD `#12`), вирівняй підошви рівно на `y = 408`, центр тіла на `x = 216`.
2. Створи **`face_eye_grid.png`** (збільшений зум обличчя з координатною сіткою) та виміряй **точні пікселі повік** для обох очей (`{ x, y, w, h, skin, lash }`) — не торкатись брів і носа! Для героїв у темних окулярах замість повік задай `glassesGlint` (координати лінз для м'якого бліку).
3. Експортуй безвтратні WebP (`lossless=True`, `method=6`) у `public/sprites/<id>-idle-*.webp` (лише після перевірки в staging і схвалення власника або явного запиту).

### 2. Конфігурація LBS-рогу (`public/js/render/lbs-idle-core.js`)
Обов'язково перевикористовуй `lbs-idle-core.js` — не дублюй `drawTri` чи `periodicHermite`!

Кожен герой задає лише декларативний конфіг:
- `id`, `assets` (`body`, опціонально `cape` + `mantle`), `anchor` (`[216, 408]`), `recolorP2(d)` (ідентичний атласу героя!).
- `periods`: некратні періоди (`breath`, `cape1`, `cape2`, `weight`, `blink`, `guard`).
- `mesh`: `bodyBox`, `bodyGrid` (`10×14`), опціонально `capeBox`/`capeGrid` (`7×10`) і `mantleBox`/`mantleGrid` (`4×2`).
- `regions`: координати `footLock(y)`, `pelvisY`, `knees` (`[cx, cy, rx, ry]`), `chestY`, `headY`, `hair` / `cloth` / `skirt`, `rArm` / `fArm` (`up`, `fore`, `fist`), `emblemProtect` (щоб логотип `S` або принт не викривлявся).
- `blink`: `eyes` (`left`, `right`, кольори шкіри й вій) **або** `glassesGlint`.

### 3. Жорсткі математичні інваріанти (не порушувати!)
1. **`smoothstep(e0, e1, x)`** підтримує обидва напрями (`e0 > e1` і `e0 < e1`) через `span = e1 - e0` без `Math.max(1e-6, span)`.
2. **`drawTri` зміщення:** `e = dx0 - m11 * sx0 - m21 * sy0`, `f = dy0 - m12 * sx0 - m22 * sy0`, мікро-напуск **`0.45 px`**, локальний `drawImage(img, ux, uy, uw, uh, ux, uy, uw, uh)`, кеш `rig.gridCache` (`Float32Array`).
3. **Корекція `yPx` у `renderer.js`:**
   - Для `288×288` legacy-масштабованих атласів (`superman-2025`, `hancock-street`, де `dy = SPR_OY + 2 - ANCHOR_Y`): `yPx = (Math.round((y - visLift) * DETAIL) / DETAIL) * SCALE + 3`.
   - Для нативних `432×432` HD-атласів (`supergirl-2026`, `mary-embrey`): `yPx = y * SCALE`.
4. **Переривання на 0-му кадрі:** `f.st === 'stand' && !fin && !(prevSt?.landed && f.t < 5) && !(brake > 4 && f.t < 7) && !hdPost?.sil && !(hdPost?.dissolve > 0)`.
5. **Mirror-безпечні калюжі:** `drawPuddleReflections` читає `rig.scratch` лише коли `rig.scratchHasFrame && rig.lastScratchAlt === !!item.alt`, інакше `alt ? rig.altBody : rig.body`.

### 4. Обов'язковий QA-гейт перед здачею
1. **Контрастна `#FF00FF` QA-перевірка** 12 фаз дихання/хвилі — `0` дірок, `0` швів, `0` відірваних смуг.
2. **Збільшена перевірка моргання** (`3` фази на обличчі) — повіки точно в очних щілинах, брови й ніс не зачеплені.
3. **Живий Chromium (Playwright):**
   - `1920×1080`, `1280×720`, мобільний `390×844` — `0` console/page errors, `overflowX: false`;
   - **`uniqueCanvasFrames`** на `stand` > 1 (анімація жива);
   - **`bootYSpreadPx === 0`** (по реальному пікселю підошви на `stand`, `block`, `walk`, `afterLand`!);
   - дзеркальний матч P1 vs P2 — обидва правильні реколори + правильні віддзеркалення у калюжах;
   - **Мікро-бенчмарк** чистого `drawLbsIdleRig()` (`avg <= 4.0 ms` у headless CPU для одного бійця).
4. **Реальні автотести:** `npm test`, `npm run test:hooks`, `npm run check:agents`, `git diff --check`.
5. **Відео 1080p60** прямо з живого рушія (детермінований крок `1/60 с`).
