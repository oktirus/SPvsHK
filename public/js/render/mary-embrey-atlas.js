// Мері Ембрі HD (65 поз, WebP 8×9, 432×432 1:1 під 1920×1080, per-pose anchor).
// 0..11  — 12-кадровий спринт Pose-Guided Split-Row NEAR/FAR (4/2 фізика, Stride B v2 ~26° нахил, 0 клампів).
// 12..19 — idle (4), block_high, crouch_enter, crouch_hold (<=37u), crouch_block.
// 20..27 — jump_rise/apex/fall (прямий стрибок), land_squat, dash_fwd, dash_back, hit_recoil, knockdown.
// 28..35 — jab, cross, uppercut, front_kick, low_sweep, air_kick, angry_hook, victory.
// 36..43 — 8-кадрова бойова хода: walk_fwd (4) + walk_back (4).
// 44..51 — parry_stance, wall_shove, storm_summon, pull_vortex, parry_counter, roundhouse_kick, crouch_jab, gale_dive.
// 52..59 — body_lunge, grab_throw, windup_kick, windup_hook, hit_low, air_hit, getup_rise, dizzy.
// 60..64 — block_impact, brake_stop, win_truck, win_storm, win_wall (Хвиля 2).
import { CHARS } from '../sim/data.js';
import { loadHdAtlas, loadImage } from './hd-atlas.js';

export const MARY_CELL = 432;
export const MARY_COLS = 8;
export const MARY_ROWS = 9;
export const MARY_POSES = 65;

// Виміряні реальні координати ударних кінцівок (world units, 1u = 6 px від per-pose anchor у 432×432).
// Перевіряється автотестом tests/mary-limbs.test.js по реальних RGBA-пікселях mary-embrey-hd.webp.
export const MARY_LIMBS = {
  28: [28.1, 41.4], // jab (m_p)
  29: [29.9, 40.8], // cross (m_p2, m_jp)
  30: [18.3, 56.8], // uppercut (m_ch)
  31: [33.2, 37.7], // front_kick (m_k)
  32: [33.6,  6.6], // low_sweep (m_ck)
  33: [28.2,  5.2], // air_kick (m_jk)
  34: [27.3, 42.2], // angry_hook (m_h)
  45: [31.8, 44.3], // wall_shove (m_wall)
  48: [34.0, 43.3], // parry_counter (m_parry_atk)
  49: [33.2, 54.8], // roundhouse_kick (m_k2)
  50: [28.0,  1.9], // crouch_jab (m_cp)
  51: [26.1, 30.3], // gale_dive (m_gale)
  52: [30.9, 41.2], // body_lunge (m_h2)
  53: [27.0, 42.8], // grab_throw (m_throw)
};

export function maryStrikePoint(f, worldX, gap = Infinity) {
  if (!f || f.st !== 'atk' || !f.mv) return null;
  const clip = clips[f.mv];
  if (!clip) return null;
  const pt = MARY_LIMBS[clip[1]];
  if (!pt) return null;
  const isKick = clip[1] === 31 || clip[1] === 32 || clip[1] === 33 || clip[1] === 49;
  const near = Math.max(0, Math.min(1, (44 - gap) / 10));
  const rx = pt[0] - near * (isKick ? 4 : 2);
  return [worldX + f.face * rx, f.y + pt[1] - 0.5];
}

// [замах, контакт, повернення] для всіх 18 прийомів CHARS[3].moves.
const clips = {
  m_p:         [[12],       28, [13, 12]],       // Різкий джеб
  m_p2:        [[55],       29, [14, 12]],       // Боковий мах
  m_k:         [[54, 54],   31, [54, 12]],       // Прямий стопою
  m_k2:        [[54, 54],   49, [54, 12]],       // Круговий з розвороту
  m_h:         [[55, 55],   34, [14, 12]],       // Гнівний хук
  m_h2:        [[55, 23],   52, [15, 12]],       // Пробивний випад
  m_cp:        [[18],       50, [18]],           // Нижній поштовх
  m_ck:        [[18, 17],   32, [18]],           // Низька підсічка
  m_ch:        [[18, 23],   30, [14, 12]],       // Аперкот
  m_jp:        [[21],       29, [22]],           // Удар згори
  m_jk:        [[21],       33, [22]],           // Повітряний кік
  m_throw:     [[55],       53, [14, 12]],       // Відштовхування
  m_wall:      [[23, 24],   45, [14, 12]],       // Удар крізь стіну
  m_bolt:      [[17, 23],   46, [14, 12]],       // Грозова дуга
  m_pull:      [[55, 17],   47, [14, 12]],       // Вихор тиску
  m_parry:     [[16],       44, [12]],           // Гнів безсмертної (стійка паррі)
  m_parry_atk: [[55],       48, [14, 12]],       // Контрудар
  m_gale:      [[21],       51, [23, 12]],       // Небесний розгін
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

export function maryEmbreyFrame(f, time, landed = false, variant = 0, braking = false) {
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
      return t < 10 ? 53 : t < 22 ? 45 : t < 36 ? 48 : t < 48 ? 34 : 14;
    case 'grab_vic':
      return t < 18 ? 26 : t < 48 ? 57 : 27;
    case 'drive':
      return t < 11 ? 45 : t < 18 ? 34 : 12;
    case 'ultra_try':
      return t < 7 ? 14 : t < 17 ? 52 : 12;
    case 'ultra_att':
      return t < 16 ? 46 : t < 42 ? 47 : t < 56 ? 48 : 14;
    case 'ultra_vic':
      return t < 24 ? 26 : t < 56 ? 57 : 27;
    case 'win':
      return t < 5 ? 12 : 35;
    case 'fin_att':
      if (variant === 1) return t < 20 ? 44 : t < 112 ? 46 : 63;
      if (variant === 2) return t < 32 ? 55 : t < 98 ? 45 : 64;
      // Варіант 0: «Фура Лос-Анджелеса» — підхоплює знизу (#23), тримає над головою (#46), жбурляє (#45), приземлення (#23) → перемога (#62)
      if (t < 16) return 23;
      if (t < 48) return 46;
      if (t < 78) return 45;
      if (t < 96) return 23;
      return 62;
    case 'fin_vic':
      return t < 42 ? 59 : t < 64 ? 26 : 57;
    default:
      return 12;
  }
}

// Вибірковий реколор P2 — Wine/Burgundy Cardigan (ідентичний перевіреному QA в build_staging_hd.py):
// перефарбовує лише нейтрально-сірий кардиган і топ, не чіпаючи сині джинси (b - r > 6), шкіру, волосся й золото.
function recolorMaryP2Wine(d) {
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    if (b - r > 6) continue;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const sat = (mx - mn) / (mx + 1e-5);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (sat > 0.24 || lum < 24 || lum > 128) continue;
    const w = Math.max(0, Math.min(1, (0.24 - sat) / 0.16));
    d[i] = Math.round(r + (Math.min(255, lum * 1.48) - r) * w);
    d[i + 1] = Math.round(g + (lum * 0.58 - g) * w);
    d[i + 2] = Math.round(b + (lum * 0.70 - b) * w);
  }
}

export async function loadMaryEmbrey(deps = {}) {
  const fetchFn = deps.fetch || fetch;
  const loadImg = deps.loadImage || loadImage;
  const loadAtlas = deps.loadHdAtlas || loadHdAtlas;

  const atlas = await loadAtlas(
    new URL('../../sprites/mary-embrey-hd.webp', import.meta.url).href,
    new URL('../../sprites/mary-embrey-hd.json', import.meta.url).href,
    recolorMaryP2Wine,
  );
  // Додаткові пропси фури вантажимо незалежно: збій 404/decode не має ламати сам атлас Мері!
  const [truckImg, truckPartsImg, truckPartsMeta] = await Promise.all([
    loadImg(new URL('../../sprites/mary-fatality-truck.webp', import.meta.url).href).catch(() => null),
    loadImg(new URL('../../sprites/mary-truck-parts.webp', import.meta.url).href).catch(() => null),
    fetchFn(new URL('../../sprites/mary-truck-parts.json', import.meta.url).href)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
  ]);
  const truckParts = truckPartsImg && truckPartsMeta?.parts && Array.isArray(truckPartsMeta?.assembly)
    ? { img: truckPartsImg, meta: truckPartsMeta }
    : null;
  return { ...atlas, truckImg, truckParts };
}
