// Супергьорл 2026 HD (65 поз, WebP 8×9, 432×432 1:1 під 1920×1080, per-pose anchor).
// 0..11  — 12-кадровий спринт Pose-Guided Split-Row NEAR/FAR (4/2 фізика, 0 клампів).
// 12..19 — idle (4), block_high, crouch_enter, crouch_hold (<=34u), crouch_block.
// 20..27 — jump_rise/apex/fall (прямий стрибок), land_squat, dash_fwd, dash_back, hit_recoil, knockdown.
// 28..35 — jab, cross, uppercut, front_kick, low_sweep, air_kick, steel_hook, victory.
// 36..43 — 8-кадрова бойова хода: walk_fwd (4) + walk_back (4).
// 44..51 — heat_vision, hurricane_breath, cosmic_cross, hover, solar_flare, roundhouse_kick, crouch_jab, air_punch.
// 52..59 — krypton_strike, grab_throw, windup_kick (також sg_k2 коліно), windup_hook, hit_low, air_hit, getup_rise, dizzy.
// 60..64 — block_impact, brake_stop, win_krypton, win_nova, win_hurricane (Хвиля 2).
import { CHARS } from '../sim/data.js';
import { loadHdAtlas } from './hd-atlas.js';

export const SG26_CELL = 432;
export const SG26_COLS = 8;
export const SG26_ROWS = 9;
export const SG26_POSES = 65;

// Виміряні реальні координати зіниць і губ (world units, 1u = 6 px у 432×432, anchor = [216, 408]).
// Перевіряється автотестом tests/supergirl-eyes.test.js по реальних RGBA-пікселях supergirl-2026-hd.webp.
export const SG26_EYES = {
  44: { xL: 1.67, xR: 3.83, y: 48.67 }, // heat_vision: raw (226,116), (239,116)
  47: { xL: 2.67, xR: 5.00, y: 59.50 }, // hover:       raw (232,51),  (246,51)
};
export const SG26_MOUTH = {
  45: { x: 4.00, y: 45.67 }, // hurricane_breath: raw (240,134)
};

// Виміряні реальні координати ударних кінцівок (world units, 1u = 6 px від anchor).
export const SG26_LIMBS = {
  28: [26.3, 37.2], // jab (sg_p)
  29: [29.2, 36.6], // cross (sg_p2)
  30: [19.3, 54.2], // upper (sg_ch)
  31: [31.2, 35.4], // kickF (sg_k)
  32: [33.7,  1.4], // sweep (sg_ck)
  33: [28.2,  4.8], // airK (sg_jk)
  34: [28.7, 38.5], // hook (sg_h)
  46: [25.8, 37.4], // crossup (sg_cross)
  50: [26.3, 25.7], // cjab (sg_cp)
  51: [25.2, 32.6], // airP (sg_jp)
  52: [10.8, 51.3], // somersault (sg_h2)
  53: [27.2, 40.5], // throw (sg_throw)
  54: [16.0, 33.4], // knee (sg_k2)
};

export function sg26StrikePoint(f, worldX, gap = Infinity) {
  if (!f || f.st !== 'atk' || !f.mv) return null;
  const clip = clips[f.mv];
  if (!clip) return null;
  const pt = SG26_LIMBS[clip[1]];
  if (!pt) return null;
  const near = Math.max(0, Math.min(1, (44 - gap) / 10));
  const rx = pt[0] - near * (clip[1] === 31 || clip[1] === 32 || clip[1] === 33 ? 4 : 2);
  return [worldX + f.face * rx, f.y + pt[1] - 0.5];
}

// [замах, контакт, повернення] для всіх 17 прийомів CHARS[2].moves.
const clips = {
  sg_p:     [[12],       28, [13, 12]],       // Швидка долоня
  sg_p2:    [[55],       29, [14, 12]],       // Обертовий кулак
  sg_k:     [[54, 54],   31, [54, 12]],       // Хай-кік
  sg_k2:    [[14],       54, [15, 12]],       // Розгінне коліно (точне коліно #54 windup_kick!)
  sg_h:     [[55, 55],   34, [14, 12]],       // Зворотний мах
  sg_h2:    [[55, 23],   52, [15, 12]],       // Сальто-удар
  sg_cp:    [[18],       50, [18]],           // Низька долоня
  sg_ck:    [[18, 17],   32, [18]],           // Підсічка
  sg_ch:    [[18, 23],   30, [14, 12]],       // Небесна долоня
  sg_jp:    [[21],       51, [22]],           // Сальто-кулак
  sg_jk:    [[21],       33, [22]],           // Летючий кік
  sg_throw: [[55],       53, [14, 12]],       // Криптоніанський кидок
  sg_wind:  [[16, 17],   45, [13, 12]],       // Ураганний подих
  sg_beam:  [[21],       44, [22]],           // Косий тепловий зріз
  sg_hover: [[21],       47, [22]],           // Криптоніанське паріння
  sg_cross: [[23, 24],   46, [22, 12]],       // Космічний крос-ап
  sg_flare: [[17, 23],   48, [15, 12]],       // Сонячний спалах
};

const sample = (frames, t, length) =>
  frames[Math.min(frames.length - 1, Math.floor((t * frames.length) / Math.max(1, length)))];

function attackFrame(f) {
  const m = CHARS[f.ch].moves[f.mv];
  const [wind, contact, recover] = clips[f.mv] || [[12], 28, [12]];
  if (f.rt >= 0) return sample(recover, f.rt, m.rc);
  if (f.t < m.su) return sample(wind, f.t, m.su);
  if (m.untilLand || f.t < m.su + m.ac + (m.proj ? 4 : 0)) return contact;
  return sample(recover, f.t - m.su - m.ac, m.rc || 6);
}

export function supergirl2026Frame(f, time, landed = false, variant = 0, braking = false) {
  const t = f.t;
  switch (f.st) {
    case 'stand':
      if (landed && t < 5) return 23;
      if (braking && t < 7) return 61;
      return 12 + (Math.floor(time / 9) % 4);
    case 'walk':
      if (f.vx * f.face < 0) return 40 + (Math.floor((t * Math.max(1.0, Math.abs(f.vx))) / 5) % 4);
      if (t < 20) return 36 + (Math.floor((t * Math.max(1.0, Math.abs(f.vx))) / 5) % 4);
      return Math.floor(((t - 20) * Math.max(1.0, Math.abs(f.vx))) / 3) % 12;
    case 'dash':
      if (f.dd < 0) return 25;
      if (t === 0) return 24;
      if (t < 13) return (t - 1) % 12;
      return 23;
    case 'block':
      return f.bc ? 19 : 16;
    case 'bstun':
      return f.bc ? 19 : 60;
    case 'crouch':
      return t < 3 ? 17 : 18;
    case 'jump':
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
      return t < 6 ? 14 : t < 14 ? 53 : 12;
    case 'grab_att':
      return t < 10 ? 53 : t < 22 ? 49 : t < 38 ? 46 : t < 50 ? 52 : 14;
    case 'grab_vic':
      return t < 18 ? 26 : t < 48 ? 57 : 27;
    case 'drive':
      return t < 11 ? 49 : t < 18 ? 29 : 12;
    case 'ultra_try':
      return t < 7 ? 14 : t < 17 ? 31 : 12;
    case 'ultra_att':
      return t < 16 ? 30 : t < 44 ? 48 : t < 58 ? 44 : 14;
    case 'ultra_vic':
      return t < 24 ? 26 : t < 56 ? 57 : 27;
    case 'win':
      return t < 5 ? 12 : 35;
    case 'fin_att':
      if (variant === 1) return t < 22 ? 20 : t < 106 ? 48 : 63;
      if (variant === 2) return t < 64 ? 45 : t < 112 ? 44 : 64;
      return t < 42 ? 47 : t < 118 ? 44 : 62;
    case 'fin_vic':
      return t < 42 ? 59 : t < 64 ? 26 : 57;
    default:
      return 12;
  }
}

// Вибірковий реколор P2 для Супергьорл 2026: синій костюм -> темно-фіолетово-графітовий (Dark Kara / Injustice alt),
// зі збереженням шкіри, блондинистого волосся, золотого пояса й бордової спідниці/плаща.
function recolorSupergirlP2(d) {
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const br = b - r;
    if (br <= 10) continue;
    const w = Math.max(0, Math.min(1, (br - 10) / 28));
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    d[i] = Math.round(r + (lum * 0.62 - r) * w);
    d[i + 1] = Math.round(g + (lum * 0.56 - g) * w);
    d[i + 2] = Math.round(b + (lum * 0.72 - b) * w);
  }
}

export function loadSupergirl2026() {
  return loadHdAtlas(
    new URL('../../sprites/supergirl-2026-hd.webp', import.meta.url).href,
    new URL('../../sprites/supergirl-2026-hd.json', import.meta.url).href,
    recolorSupergirlP2,
  );
}
