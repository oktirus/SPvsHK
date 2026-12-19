// Супермен 2025 (60 поз). Атлас 10 × 6 (комірка 288 × 288, півот [144, 272], 1:1 без дробового апскейлу).
// 0..11  — 12-кадровий спринт Pose-Guided Split-Row NEAR/FAR (4/2 фізика, head_cx X-lock).
// 12..19 — idle (4, плавне дихання ±2 px), block_high, crouch_enter, crouch_hold (<=36u), crouch_block (<=36u).
// 20..27 — jump_rise/apex/fall (прямий стрибок без перекручування), land_squat, dash_fwd, dash_back, hit_recoil, knockdown.
// 28..35 — jab (z_p), cross (z_p2), uppercut (z_ch), front_kick (z_k), low_sweep (z_ck), air_kick (z_jk), steel_hook (z_h), victory.
// 36..43 — 8-кадрова біомеханічна бойова хода: walk_fwd (4) + walk_back (4) із чітким NEAR/FAR перенесенням ноги.
// 44..51 — спецприйоми: heat_vision (z_spear), freeze_breath (z_frost), supersonic_flight (z_comet), zenith_rise (z_zenith),
//          meteor_dive (z_dive), roundhouse_kick (z_k2), crouch_jab (z_cp <=36u), air_punch (z_jp).
// 52..59 — прийоми, замахи й реакції: krypton_strike (z_h2), grab_throw (z_throw), windup_kick, windup_hook, hit_low, air_hit, getup_rise, dizzy.
import { CHARS } from '../sim/data.js';
import { DETAIL, SPR_OX, SPR_OY } from './pixel.js';

export const SM25_CELL = 288;
export const SM25_COLS = 10;
export const SM25_ROWS = 6;
export const SM25_STRIDE = SM25_CELL * SM25_COLS;
export const SM25_POSES = 60;
const ANCHOR_X = 144;
const ANCHOR_Y = 272;

// [замах, контакт, повернення] для всіх 17 прийомів CHARS[0].moves.
const clips = {
  z_p:     [[12],       28, [13, 12]],       // Джеб
  z_p2:    [[55],       29, [14, 12]],       // Крос
  z_k:     [[54, 54],   31, [54, 12]],       // Прямий ногою (підйом коліна -> удар -> повернення)
  z_k2:    [[54, 54],   49, [54, 12]],       // Кругова нога
  z_h:     [[55, 55],   34, [14, 12]],       // Сталевий хук
  z_h2:    [[55, 23],   52, [15, 12]],       // Удар Криптону
  z_cp:    [[18],       50, [18]],           // Чесний низький джеб (<= 36u)
  z_ck:    [[18, 17],   32, [18]],           // Підсічка
  z_ch:    [[18, 23],   30, [14, 12]],       // Аперкот
  z_jp:    [[21],       51, [22]],           // Удар у стрибку
  z_jk:    [[21],       33, [22]],           // Нога у стрибку
  z_throw: [[55],       53, [14, 12]],       // Кидок
  z_frost: [[16, 17],   45, [13, 12]],       // Крижане дихання (частинки малює рендерер)
  z_spear: [[16, 12],   44, [13, 12]],       // Тепловий зір (промінь малює рендерер)
  z_comet: [[23, 24],   46, [22, 23, 12]],   // Надзвуковий політ
  z_zenith:[[18, 23],   47, [22, 23, 12]],   // Зліт
  z_dive:  [[21],       48, [23, 17, 12]],   // Пікірування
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

export function superman2025Frame(f, time, landed = false, variant = 0) {
  const t = f.t;
  switch (f.st) {
    case 'stand':
      if (landed && t < 5) return 23;
      return 12 + (Math.floor(time / 9) % 4);
    case 'walk': {
      // Відступ назад — біомеханічний 4-кадровий крок назад (40..43) із чітким перенесенням ноги.
      if (f.vx * f.face < 0) {
        return 40 + (Math.floor((t * Math.max(1.0, Math.abs(f.vx))) / 5) % 4);
      }
      // Коротке зближення — вертикальний бойовий крок уперед (36..39); тривалий біг (t >= 22) — 12f Split-Row спринт (0..11).
      if (t < 22) {
        return 36 + (Math.floor((t * Math.max(1.0, Math.abs(f.vx))) / 5) % 4);
      }
      return Math.floor(((t - 22) * Math.max(1.0, Math.abs(f.vx))) / 3) % 12;
    }
    case 'dash':
      if (f.dd < 0) return 25;
      if (t === 0) return 24;
      if (t < 13) return (t - 1) % 12;
      return 23;
    case 'block':
    case 'bstun':
      return f.bc ? 19 : 16;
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
      return t < 6 ? 14 : t < 14 ? 53 : 12;
    case 'grab_att':
      return t < 10 ? 53 : t < 22 ? 49 : t < 38 ? 44 : t < 50 ? 52 : 14;
    case 'grab_vic':
      return t < 18 ? 26 : t < 48 ? 57 : 27;
    case 'drive':
      return t < 11 ? 49 : t < 18 ? 29 : 12;
    case 'ultra_try':
      return t < 7 ? 14 : t < 17 ? 31 : 12;
    case 'ultra_att':
      return t < 16 ? 30 : t < 44 ? 44 : t < 58 ? 34 : 14;
    case 'ultra_vic':
      return t < 24 ? 26 : t < 56 ? 57 : 27;
    case 'win':
      return t < 5 ? 12 : 35;
    case 'fin_att':
      if (variant === 1) return t < 111 ? 45 : 35;
      if (variant === 2) return t < 40 ? 20 : t < 108 ? 47 : 35;
      return t < 35 ? 20 : t < 136 ? 44 : 35;
    case 'fin_vic':
      return t < 42 ? 59 : t < 64 ? 26 : 57;
    default:
      return 12;
  }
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

export function drawSuperman2025(buf, atlas, f, pose, time, alt, gap = Infinity, variant = 0, landed = false, frame) {
  const id = frame ?? superman2025Frame(f, time, landed, variant);
  const src = Math.floor(id / SM25_COLS) * SM25_CELL * SM25_STRIDE + (id % SM25_COLS) * SM25_CELL;
  const dst = new Uint32Array(buf.d.buffer);
  const near = Math.max(0, Math.min(1, (44 - gap) / 10));
  const retreat = id === 31 || id === 32 || id === 33 || id === 49 ? 4 : id === 28 || id === 29 || id === 34 || id === 50 || id === 52 ? 2 : 0;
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
