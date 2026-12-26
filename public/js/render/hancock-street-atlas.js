// Хенкок 4 (Вуличний V2). Атлас 10 × 6 (60 унікальних поз, комірка 288 × 288, півот [144, 272], 1:1 без апскейлу).
// 0..11  — 12-кадровий спринт Pose-Guided Split-Row NEAR/FAR (4/2 фізика, hat/head X-lock).
// 12..19 — idle (4, плавне дихання ±2 px), block_high, crouch_enter, crouch_hold (<=38u), crouch_block (<=38u).
// 20..27 — jump_rise/apex/fall (прямий стрибок без перекручування), land_squat, dash_fwd, dash_back, hit_recoil, knockdown.
// 28..35 — jab, cross, uppercut, high_kick, low_sweep, air_kick, ground_slam, victory.
// 36..43 — 8-кадрова вертикальна бойова хода: walk_fwd (4) + walk_back (4).
// 44..51 — спецприйоми: ram_tackle, knee_strike, hammer_smash, burst_roar, body_hook, crouch_jab (<=38u), air_punch, grab_toss.
// 52..59 — замахи й реакції: windup_kick, windup_hook, windup_hammer, hit_low, air_hit, getup_rise, dizzy, victory_alt.
// 60..74 — Wave 2.2 розширені реакції: hit_face_snap..bounce_recover_knee та фази кидка T02..T05.
// 75..80 — Wave 2.3 докрутка: block_impact (#75), brake_stop (#76), meteor_dive (#77),
//          win_orbit (#78), win_meteor (#79), win_storm (#80).
import { mv } from '../sim/core.js';
import { CHARS } from '../sim/data.js';
import { DETAIL, SPR_OX, SPR_OY } from './pixel.js';
import { loadMultiHdAtlas } from './hd-atlas.js';
import { recolorHancockP2 } from './p2-recolor.js';

export const STREET_CELL = 288;
export const STREET_COLS = 10;
export const STREET_ROWS = 9;
export const STREET_STRIDE = STREET_CELL * STREET_COLS;
export const STREET_POSES = 81;
export const STREET_HD_POSES = 89;
const ANCHOR_X = 144;
const ANCHOR_Y = 272;

// Виміряні реальні координати ударних кінцівок (world units, 1u = 4 px у 288×288, півот [144, 272]).
// Перевіряється автотестом tests/hancock-limbs.test.js по реальних RGBA-пікселях hancock-street.png.
export const HK_LIMBS = {
  28: [28.8, 41.9], // jab (h_p)
  29: [33.2, 41.3], // big_hook (h_h)
  30: [17.4, 58.5], // uppercut (h_ch)
  31: [33.8, 41.1], // front_kick (h_k)
  32: [35.2,  1.4], // low_sweep (h_ck)
  33: [30.2, 20.1], // air_kick (h_jk)
  34: [17.0,  2.0], // ground_slam / drop (h_drop)
  44: [27.8, 32.8], // ram_tackle (h_ram)
  45: [26.8, 33.9], // knee_strike (h_k2)
  46: [26.2, 22.6], // hammer_smash (h_h2)
  48: [29.8, 41.5], // body_hook (h_p2)
  49: [28.8, 26.3], // crouch_jab (h_cp)
  50: [26.8, 30.2], // air_punch (h_jp)
  51: [28.2, 51.8], // grab_toss (h_toss)
  81: [23.8, 26.4], // air_punch_down (h_jp, H-2)
};

export function hkRetreat(id) {
  return id === 31 || id === 32 || id === 33 ? 4
    : id === 28 || id === 29 || id === 48 || id === 49 ? 2 : 0;
}

export function hkLimbPoint(id, f, worldX, gap = Infinity) {
  const pt = HK_LIMBS[id];
  if (!pt || !f) return null;
  const near = Math.max(0, Math.min(1, (44 - gap) / 10));
  const rx = pt[0] - near * hkRetreat(id);
  return [worldX + f.face * rx, f.y + pt[1] - 0.5];
}

export function hkStrikePoint(f, worldX, gap = Infinity) {
  if (!f || f.st !== 'atk' || !f.mv) return null;
  const clip = clips[f.mv];
  if (!clip) return null;
  return hkLimbPoint(clip[1], f, worldX, gap);
}

// [замах, контакт, повернення] для всіх 17 прийомів CHARS[1].moves.
const clips = {
  h_p:     [[12],       28, [13, 12]],       // Короткий джеб
  h_p2:    [[53],       48, [84, 12]],       // По корпусу (хук по ребрах)
  h_h:     [[53, 85],   29, [84, 12]],       // Розмашний (важкий крос)
  h_h2:    [[54, 54],   46, [23, 12]],       // Молот зверху
  h_k:     [[52, 52],   31, [52, 12]],       // Чобіт (підйом коліна -> хай-кік -> повернення)
  h_k2:    [[52],       45, [15, 12]],       // Удар коліном
  h_cp:    [[18],       49, [18]],           // Чесний тичок із присіду (<= 38u)
  h_ck:    [[18, 17],   32, [83, 18]],       // Підсічка
  h_ch:    [[18, 86],   30, [14, 12]],       // Аперкот
  h_jp:    [[21],       81, [22]],           // Кулак у стрибку (H-2)
  h_jk:    [[21],       33, [22]],           // Чобіт у стрибку
  h_throw: [[53],       51, [14, 12]],       // Кидок
  h_toss:  [[17, 53],   51, [30, 12]],       // Кидок у небо
  h_bolt:  [[54, 23],   34, [17, 12]],       // Розлом (замах -> удар по землі)
  h_ram:   [[24, 3],    44, [23, 12]],       // Таран плечем
  h_drop:  [[20, 21],   34, [23, 17, 12]],   // Жорстка посадка
  h_burst: [[17, 23],   47, [15, 12]],       // Ударна хвиля
};

const sample = (frames, t, length) =>
  frames[Math.min(frames.length - 1, Math.floor((t * frames.length) / Math.max(1, length)))];

function attackFrame(f) {
  const m = mv(f);
  const [wind, contact, recover] = clips[f.mv] || [[12], 28, [12]];
  if (f.rt >= 0) return sample(recover, f.rt, m.rc);
  if (f.mv === 'h_drop' && f.t < 8) return f.t < 4 ? 23 : 20;
  if (f.t < m.su) return sample(wind, f.t, m.su);
  if (m.untilLand || f.t < m.su + m.ac) return contact;
  return sample(recover, f.t - m.su - m.ac, m.rc || 6);
}

export function streetHancockFrame(f, time, landed = false, variant = 0, braking = false) {
  const t = f.t;
  switch (f.st) {
    case 'stand':
      if (landed && t < 5) return 23;
      if (braking && t < 7) return 76;
      return 12 + (Math.floor(time / 11) % 4);
    case 'walk': {
      // Відступ назад (#87 walk_back_reach, #88 walk_back_tuck замість повторів #40/#42) та крок уперед (#82 walk_fwd_stride).
      if (f.vx * f.face < 0) {
        const backSeq = [87, 41, 88, 43];
        return backSeq[Math.floor((t * Math.max(0.9, Math.abs(f.vx))) / 14) % 4];
      }
      const fwdSeq = [36, 82, 38, 39];
      return fwdSeq[Math.floor((t * Math.max(1.0, Math.abs(f.vx))) / 14) % 4];
    }
    case 'dash':
      if (f.dd < 0) return t < 11 ? 25 : 14;
      if (t === 0) return 24;
      if (f.running || t < 10) return Math.floor((t - 1) * CHARS[f.ch].dashV / 7.5) % 12;
      return t < 13 ? 76 : 14;
    case 'block':
      return f.bc ? 19 : 16;
    case 'bstun':
      return f.bc ? 19 : 75;
    case 'crouch':
      return t < 3 ? 17 : 18;
    case 'jump':
      // Прямий атлетичний стрибок (зліт -> пік -> падіння) без перекручування.
      return f.vy > 2.0 ? 20 : f.vy > -2.0 ? 21 : 22;
    case 'atk':
      return attackFrame(f);
    case 'hit': {
      if (f.frozen) return 26;
      if (f.stun < 4) return 12;
      if (f.lowHit) return 55;
      // Чергуємо реакції обличчя / боковий хук / живіт залежно від комбо й сили удару
      if (f.stun >= 14 && t < 9) return 62;
      const v = (f.cHits || 0) % 3;
      if (t < 6) return v === 1 ? 61 : v === 2 ? 62 : 60;
      return f.stun >= 10 ? 26 : 60;
    }
    case 'air_hit':
      if (f.vy > 3.6 && t < 9) return 63;
      if (f.vy >= 0) return 64;
      return f.y < 16 ? 70 : 65;
    case 'down':
      return t < 6 && !f.frozen ? 70 : 27;
    case 'ko':
      return t < 8 ? 70 : 27;
    case 'getup':
      return sample([27, 71, 57, 18, 12], t, 14);
    case 'dizzy':
      return t % 48 < 24 ? 58 : 55;
    case 'grab_try':
      return t < 6 ? 14 : t < 14 ? 51 : 12;
    case 'grab_att':
      // «У небо й головою вниз»: захват (53) -> підсяд (17) -> кидок вгору (51->30) -> чекає 2 с схрестивши руки (35/59) -> реакція на удар (14->12)
      if (t < 8) return 53;
      if (t < 14) return 17;
      if (t < 20) return 51;
      if (t < 32) return 30;
      if (t < 96) return 35;
      if (t < 134) return 59;
      if (t < 143) return 14;
      return 12;
    case 'grab_vic':
      // Пофазно синхронізовано з повітряним кидком Супермена (T01..T06)
      if (t < 13) return 66;
      if (t < 39) return 68;
      if (t < 43) return 67;
      if (t < 46) return 72;
      if (t < 48) return 73;
      if (t < 50) return 74;
      return 70;
    case 'drive':
      return t < 11 ? 44 : t < 18 ? 29 : 12;
    case 'ultra_try':
      return t < 7 ? 14 : t < 17 ? 44 : 12;
    case 'ultra_att':
      return t < 16 ? 30 : t < 42 ? 47 : t < 56 ? 46 : 23;
    case 'ultra_vic':
      return t < 24 ? 26 : t < 54 ? 56 : 27;
    case 'win':
      return t < 5 ? 12 : t < 32 ? 59 : 35;
    case 'fin_att':
      if (variant === 1) return t < 14 ? 23 : t < 48 ? 20 : t < 67 ? 77 : t < 112 ? 34 : 79;
      if (variant === 2) return t < 20 ? 23 : t < 38 ? 54 : t < 108 ? 47 : 80;
      return t < 38 ? (Math.floor(t * 0.45) % 12) : t < 46 ? 23 : t < 56 ? 53 : t < 105 ? 30 : 78;
    case 'fin_vic':
      return t < 42 ? 58 : t < 62 ? 26 : 56;
    default:
      return 12;
  }
}

export async function loadStreetHancockHd() {
  return loadMultiHdAtlas(
    [
      new URL('../../sprites/hancock-street-hd.webp', import.meta.url).href,
      new URL('../../sprites/hancock-street-hd-ext.webp', import.meta.url).href,
    ],
    new URL('../../sprites/hancock-street-hd.json', import.meta.url).href,
    recolorHancockP2,
  );
}

export async function loadStreetHancock() {
  const img = new Image();
  img.src = new URL('../../sprites/hancock-street.png', import.meta.url).href;
  await img.decode();
  if (img.naturalWidth !== STREET_STRIDE || img.naturalHeight !== STREET_CELL * STREET_ROWS) {
    throw Error('Невірний розмір атласу Хенкока 4 (Вуличний V2)');
  }
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  return new Uint32Array(ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
}

// Вибірковий реколор лише нейтрального/темного одягу P2 (худі, шорти, шапка, кросівки -> кобальт-індиго),
// зі 100% збереженням природного теплого тону шкіри й західних відблисків.
function recolorStreetP2(buf) {
  const d = buf.d;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
    if (mx < 34 || mn > 215) continue;
    const wCloth = Math.max(0, Math.min(1, (20 - (r - b)) / 20));
    if (wCloth <= 0.01) continue;
    const k = wCloth * Math.max(0, Math.min(1, (215 - mn) / 50));
    if (k <= 0.01) continue;
    d[i] = Math.round(r * (1 - 0.32 * k));
    d[i + 1] = Math.round(g * (1 - 0.12 * k));
    d[i + 2] = Math.min(255, Math.round(b + (b * 0.34 + 34) * k));
  }
}

export function drawStreetHancock(buf, atlas, f, pose, time, alt, gap = Infinity, landed = false, frame, variant = 0, braking = false) {
  const id = frame ?? streetHancockFrame(f, time, landed, variant, braking);
  const src = Math.floor(id / STREET_COLS) * STREET_CELL * STREET_STRIDE + (id % STREET_COLS) * STREET_CELL;
  const dst = new Uint32Array(buf.d.buffer);
  // На близькій дистанції злегка прибираємо глибокі випади назад, щоб кінцівки не проходили крізь суперника.
  const near = Math.max(0, Math.min(1, (44 - gap) / 10));
  const retreat = hkRetreat(id);
  // 1:1 піксель-у-піксель без дробового апскейлу й без обертання стрибка (прямий стрибок).
  const dx = SPR_OX - Math.round(near * retreat * DETAIL) - ANCHOR_X;
  const dy = SPR_OY + 2 - ANCHOR_Y;
  const x0 = Math.max(0, dx);
  const x1 = Math.min(buf.w, dx + STREET_CELL);
  const y0 = Math.max(0, dy);
  const y1 = Math.min(buf.h, dy + STREET_CELL);

  for (let y = y0; y < y1; y++) {
    const sRow = src + (y - dy) * STREET_STRIDE;
    const dRow = y * buf.w;
    for (let x = x0; x < x1; x++) {
      const px = atlas[sRow + (x - dx)];
      if (px >>> 24) dst[dRow + x] = px;
    }
  }
  if (alt) recolorStreetP2(buf);
}
