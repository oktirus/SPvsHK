// Супермен 2025 (60 поз). Атлас 10 × 6 (комірка 288 × 288, півот [144, 272], 1:1 без дробового апскейлу).
// 0..11  — 12-кадровий спринт Pose-Guided Split-Row NEAR/FAR (4/2 фізика, head_cx X-lock).
// 12..19 — idle (4, плавне дихання ±2 px), block_high, crouch_enter, crouch_hold (<=36u), crouch_block (<=36u).
// 20..27 — jump_rise/apex/fall (прямий стрибок без перекручування), land_squat, dash_fwd, dash_back, hit_recoil, knockdown.
// 28..35 — jab (z_p), cross (z_p2), uppercut (z_ch), front_kick (z_k), low_sweep (z_ck), air_kick (z_jk), steel_hook (z_h), victory.
// 36..43 — 8-кадрова біомеханічна бойова хода: walk_fwd (4) + walk_back (4) із чітким NEAR/FAR перенесенням ноги.
// 44..51 — спецприйоми: heat_vision (z_spear), freeze_breath (z_frost), supersonic_flight (z_comet), zenith_rise (z_zenith),
//          meteor_dive (z_dive), roundhouse_kick (z_k2), crouch_jab (z_cp <=36u), air_punch (z_jp).
// 52..59 — прийоми, замахи й реакції: krypton_strike (z_h2), grab_throw (z_throw), windup_kick, windup_hook, hit_low, air_hit, getup_rise, dizzy.
// 60..67 — Wave 2 розширення: heat_vision_up, win_redsun, win_ice, win_sun, grab_clinch, air_punch_down, brake_stop, block_impact.
// 68..79 — 12-кадровий повітряний захват (Pose-Guided Split-Row): lunge, clinch2, coil, takeoff, rise, hover_lock,
//          laser_wind, laser_fire, overhead, slam_down, slam_end, land.
// 80..91 — Issue #13 проміжні бойові пози HD (Native RGBA 1344×756 -> 432×432 WebP): jab_chamber, cross_follow, hook_mid,
//          upper_coil, kick_chamber_low, kick_round_pivot, sweep_wind, sweep_follow, krypton_wind, krypton_follow, air_kick_wind, flight_brake.
import { mv } from '../sim/core.js';
import { CHARS } from '../sim/data.js';
import { DETAIL, SPR_OX, SPR_OY } from './pixel.js';
import { loadMultiHdAtlas } from './hd-atlas.js';
import { recolorSupermanP2 } from './p2-recolor.js';

export const SM25_CELL = 288;
export const SM25_COLS = 10;
export const SM25_ROWS = 8;
export const SM25_STRIDE = SM25_CELL * SM25_COLS;
export const SM25_POSES = 80;
export const SM25_HD_POSES = 92;
const ANCHOR_X = 144;
const ANCHOR_Y = 272;

// Виміряні реальні координати ударних кінцівок (world units, 1u = 4 px у 288×288, півот [144, 272]).
// Використовуються рендерером для точної прив'язки спалахів, іскор і променів без змін у sim/.
export const SM25_LIMBS = {
  28: [27.8, 41.2], // jab (z_p)
  29: [30.8, 40.5], // cross (z_p2)
  30: [18.6, 58.0], // uppercut (z_ch)
  31: [32.8, 35.2], // front_kick (z_k)
  32: [34.2,  6.0], // low_sweep (z_ck)
  33: [28.8,  6.7], // air_kick (z_jk)
  34: [28.2, 43.2], // steel_hook (z_h)
  46: [29.2, 34.9], // supersonic_flight (z_comet)
  47: [15.1, 65.8], // zenith_rise (z_zenith)
  48: [25.8,  6.5], // meteor_dive (z_dive)
  49: [34.2, 45.4], // roundhouse_kick (z_k2)
  50: [27.8, 24.7], // crouch_jab (z_cp)
  51: [25.8, 34.8], // air_punch (z_jp)
  52: [29.8, 43.1], // krypton_strike (z_h2)
  53: [27.8, 36.4], // grab_throw (z_throw)
  64: [27.8, 42.7], // grab_clinch
  65: [25.8, 26.4], // air_punch_down (z_jp)
  68: [26.5, 45.5], // grab_lunge
  69: [23.8, 43.3], // grab_clinch2
  77: [20.5, 33.5], // grab_slam_down
  78: [14.2, 19.8], // grab_slam_end
};

// Субпіксельні координати зіниць для ВСІХ лазерних поз Супермена 2025,
// виміряні за реальною формулою drawSuperman2025 (dy = SPR_OY + 2 - ANCHOR_Y -> py = 270 - y*4, px = 144 + x*4).
// Перевіряється автотестом tests/eye-anchors.test.js по реальних RGBA-пікселях superman-2025.png.
export const SM25_EYES = {
  20: { xL: 4.25, xR: 6.10, y: 55.85 }, // jump_rise (fin1 takeoff)
  44: { xL: 1.15, xR: 2.88, y: 51.35 }, // heat_vision (z_spear, fin1 beam)
  60: { xL: 3.85, xR: 5.95, y: 53.95 }, // heat_vision_up (ultra_att)
  74: { xL: 1.00, xR: 2.75, y: 53.35 }, // grab_laser_wind
  75: { xL: 2.15, xR: 3.85, y: 52.25 }, // grab_laser_fire
};
export const SM25_GRAB_EYES = SM25_EYES;

export function sm25Retreat(id) {
  return id === 31 || id === 32 || id === 33 || id === 49 ? 4
    : id === 28 || id === 29 || id === 34 || id === 50 || id === 52 ? 2 : 0;
}

// Повертає світову точку контакту виміряної кінцівки [wx, wy] для заданої пози Супермена 2025.
export function sm25LimbPoint(id, f, worldX, gap = Infinity) {
  const pt = SM25_LIMBS[id];
  if (!pt || !f) return null;
  const near = Math.max(0, Math.min(1, (44 - gap) / 10));
  const rx = pt[0] - near * sm25Retreat(id);
  return [worldX + f.face * rx, f.y + pt[1] - 0.5];
}

// Повертає світову точку контакту ударної кінцівки [wx, wy] для активного прийому Супермена 2025.
export function sm25StrikePoint(f, worldX, gap = Infinity) {
  if (!f || f.st !== 'atk' || !f.mv) return null;
  const clip = clips[f.mv];
  if (!clip) return null;
  return sm25LimbPoint(clip[1], f, worldX, gap);
}

// [замах, контакт, повернення] для всіх 17 прийомів CHARS[0].moves (із 12 проміжними позами #80..#91, Issue #13!).
const clips = {
  z_p:     [[80],       28, [13, 12]],       // Джеб
  z_p2:    [[80, 55],   29, [81, 14, 12]],   // Крос
  z_k:     [[84, 84],   31, [84, 12]],       // Прямий ногою (окремий підйом коліна #84!)
  z_k2:    [[85, 85],   49, [85, 12]],       // Кругова нога (окремий розворот #85!)
  z_h:     [[55, 82],   34, [14, 12]],       // Сталевий хук (проміжний дуговий мах #82!)
  z_h2:    [[88, 23],   52, [89, 15, 12]],   // Удар Криптону (надголовий замах #88 + досилка #89!)
  z_cp:    [[18],       50, [18]],           // Чесний низький джеб (<= 36u)
  z_ck:    [[18, 86],   32, [87, 18]],       // Підсічка (замах #86 + повернення #87!)
  z_ch:    [[18, 83],   30, [14, 12]],       // Аперкот (глибока пружина #83!)
  z_jp:    [[21],       65, [22]],           // Удар у стрибку зверху вниз (air_punch_down)
  z_jk:    [[90],       33, [22]],           // Нога у стрибку (групування #90!)
  z_throw: [[64],       53, [14, 12]],       // Захват за плечі -> кидок
  z_frost: [[16, 17],   45, [13, 12]],       // Крижане дихання (частинки малює рендерер)
  z_spear: [[16, 12],   44, [13, 12]],       // Тепловий зір (промінь малює рендерер)
  z_comet: [[23, 24],   46, [91, 23, 12]],   // Надзвуковий політ (гальмування #91!)
  z_zenith:[[18, 23],   47, [22, 23, 12]],   // Зліт
  z_dive:  [[21],       48, [91, 17, 12]],   // Пікірування (тормоз #91!)
};

const sample = (frames, t, length) =>
  frames[Math.min(frames.length - 1, Math.floor((t * frames.length) / Math.max(1, length)))];

function attackFrame(f) {
  const m = mv(f);
  const [wind, contact, recover] = clips[f.mv] || [[12], 28, [12]];
  if (f.rt >= 0) return sample(recover, f.rt, m.rc);
  if (f.t < m.su) return sample(wind, f.t, m.su);
  if (m.untilLand || f.t < m.su + m.ac + (m.proj ? 4 : 0)) return contact;
  return sample(recover, f.t - m.su - m.ac, m.rc || 6);
}

export function superman2025Frame(f, time, landed = false, variant = 0, braking = false) {
  const t = f.t;
  switch (f.st) {
    case 'stand':
      if (landed && t < 5) return 23;
      if (braking && t < 7) return 66;
      return 12 + (Math.floor(time / 9) % 4);
    case 'walk': {
      // Відступ назад — біомеханічний 4-кадровий крок назад (40..43), крок уперед (36..39) без спринту на швидкості ходи.
      if (f.vx * f.face < 0) {
        return 40 + (Math.floor((t * Math.max(1.0, Math.abs(f.vx))) / 10.5) % 4);
      }
      return 36 + (Math.floor((t * Math.max(1.0, Math.abs(f.vx))) / 10.5) % 4);
    }
    case 'dash':
      if (f.dd < 0) return t < 11 ? 25 : 14;
      if (t === 0) return 24;
      if (t < 10) return Math.floor((t - 1) * CHARS[f.ch].dashV / 7) % 12;
      return t < 13 ? 66 : 14;
    case 'block':
      return f.bc ? 19 : 16;
    case 'bstun':
      return f.bc ? 19 : 67;
    case 'crouch':
      return t < 3 ? 17 : 18;
    case 'jump':
      // Прямий атлетичний стрибок (зліт -> пік -> падіння) без перекручування.
      return f.vy > 2.0 ? 20 : f.vy > -2.0 ? 21 : 22;
    case 'atk':
      return attackFrame(f);
    case 'hit':
      if (f.stun < 4 && !f.frozen) return 12;
      return f.lowHit ? 56 : 26;
    case 'air_hit':
      return f.vy < 0 && f.y < 14 ? 27 : 57;
    case 'down':
    case 'ko':
      return 27;
    case 'getup':
      return sample([27, 58, 18, 17, 12], t, 14);
    case 'dizzy':
      return t % 48 < 24 ? 59 : 56;
    case 'grab_try':
      return t < 12 ? 68 : 12;
    case 'grab_att':
      // Повний логічний кидок із повітря (T01..T06): клінч -> підйом за комірець -> лазер -> T02..T05 дуга кидка -> приземлення
      return t < 4 ? 68
        : t < 9 ? 69
        : t < 13 ? 70
        : t < 26 ? 75
        : t < 29 ? 74
        : t < 39 ? 75
        : t < 43 ? 71
        : t < 46 ? 72
        : t < 48 ? 73
        : t < 50 ? 78
        : 79;
    case 'grab_vic':
      return t < 18 ? 26 : t < 48 ? 57 : 27;
    case 'drive':
      return t < 11 ? 24 : t < 18 ? 29 : 12;
    case 'ultra_try':
      return t < 7 ? 14 : t < 17 ? 31 : 12;
    case 'ultra_att':
      return t < 16 ? 30 : t < 44 ? 60 : t < 58 ? 34 : 14;
    case 'ultra_vic':
      return t < 24 ? 26 : t < 56 ? 57 : 27;
    case 'win':
      return t < 5 ? 12 : 35;
    case 'fin_att':
      if (variant === 1) return t < 111 ? 45 : 62;
      if (variant === 2) return t < 40 ? 20 : t < 108 ? 47 : 63;
      return t < 35 ? 20 : t < 136 ? 44 : 61;
    case 'fin_vic':
      return t < 42 ? 59 : t < 64 ? 26 : 57;
    default:
      return 12;
  }
}

export function loadSuperman2025Hd() {
  return loadMultiHdAtlas(
    [
      new URL('../../sprites/superman-2025-hd.webp', import.meta.url).href,
      new URL('../../sprites/superman-2025-hd-ext.webp', import.meta.url).href,
    ],
    new URL('../../sprites/superman-2025-hd.json', import.meta.url).href,
    recolorSupermanP2,
  );
}

export async function loadSuperman2025() {
  const img = new Image();
  img.src = new URL('../../sprites/superman-2025.png', import.meta.url).href;
  await img.decode();
  if (img.naturalWidth !== SM25_STRIDE || img.naturalHeight !== SM25_CELL * SM25_ROWS) {
    throw Error('Невірний розмір атласу Супермена 2025');
  }
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  return new Uint32Array(ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
}

// Вибірковий реколор P2 — Solar Black Suit: перефарбовує лише синій костюм у темно-обсидіановий графіт,
// зі 100% збереженням шкіри, волосся, золотого пояса та червоного плаща/чобіт.
function recolorSuperman2025P2(buf) {
  const d = buf.d;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const br = b - r;
    if (br <= 8) continue;
    const w = Math.max(0, Math.min(1, (br - 8) / 26));
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    d[i] = Math.round(r + (lum * 0.44 - r) * w);
    d[i + 1] = Math.round(g + (lum * 0.47 - g) * w);
    d[i + 2] = Math.round(b + (lum * 0.56 - b) * w);
  }
}

export function drawSuperman2025(buf, atlas, f, pose, time, alt, gap = Infinity, variant = 0, landed = false, frame, braking = false) {
  const id = frame ?? superman2025Frame(f, time, landed, variant, braking);
  const src = Math.floor(id / SM25_COLS) * SM25_CELL * SM25_STRIDE + (id % SM25_COLS) * SM25_CELL;
  const dst = new Uint32Array(buf.d.buffer);
  const near = Math.max(0, Math.min(1, (44 - gap) / 10));
  const retreat = sm25Retreat(id);
  // 1:1 піксель-у-піксель без дробового апскейлу й без перекручування стрибка.
  const dx = SPR_OX - Math.round(near * retreat * DETAIL) - ANCHOR_X;
  const dy = SPR_OY + 2 - ANCHOR_Y;
  const x0 = Math.max(0, dx);
  const x1 = Math.min(buf.w, dx + SM25_CELL);
  const y0 = Math.max(0, dy);
  const y1 = Math.min(buf.h, dy + SM25_CELL);

  for (let y = y0; y < y1; y++) {
    const sRow = src + (y - dy) * SM25_STRIDE;
    const dRow = y * buf.w;
    for (let x = x0; x < x1; x++) {
      const px = atlas[sRow + (x - dx)];
      if (px >>> 24) dst[dRow + x] = px;
    }
  }
  if (alt) recolorSuperman2025P2(buf);
}
