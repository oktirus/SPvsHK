import { CHARS } from '../sim/data.js';
import { DETAIL, SPR_OX, SPR_OY } from './pixel.js';

const CELL = 288, COLUMNS = 4, STRIDE = CELL * COLUMNS;
const ANCHOR_X = 144, ANCHOR_Y = 271;
export const SUPERMAN_POSES = [
  'guard', 'step1', 'step2', 'step3', 'step4', 'crouch', 'block', 'punch',
  'kick', 'uppercut', 'beam', 'flight', 'jump', 'recoil', 'down', 'victory',
];
const [guard, step1, step2, step3, step4, crouch, block, punch, kick,
  uppercut, beam, flight, jump, recoil, down, victory] = SUPERMAN_POSES;
const steps = [step1, step2, step3, step4];
const attacks = {
  jab: [guard, punch], cross: [guard, punch], hook: [block, punch],
  kickF: [guard, kick], kickR: [block, kick],
  cjab: [crouch, punch], sweep: [crouch, kick], upper: [crouch, uppercut],
  airP: [jump, punch], airK: [jump, kick], throw: [block, punch],
  frost: [guard, beam], heat: [guard, beam],
  comet: [crouch, flight], zenith: [crouch, uppercut], dive: [jump, flight],
};

export function supermanFrame(f, landed = false, variant = 0) {
  const t = f.t;
  switch (f.st) {
    case 'walk': {
      const step = Math.floor(t * Math.abs(f.vx) / 6.5) % steps.length;
      return steps[f.vx * f.face < 0 ? (steps.length - step) % steps.length : step];
    }
    case 'crouch': return crouch;
    case 'block': case 'bstun': return f.bc ? crouch : block;
    case 'jump': return jump;
    case 'dash': return t < 11 && f.dd > 0 ? step3 : guard;
    case 'hit': return t < 9 || f.frozen ? recoil : guard;
    case 'air_hit': return f.vy < 0 && f.y < 10 ? down : recoil;
    case 'down': case 'ko': return down;
    case 'getup': return t < 5 ? down : t < 10 ? crouch : guard;
    case 'dizzy': return recoil;
    case 'win': return t < 5 ? guard : victory;
    case 'fin_att':
      if (variant === 1) return t < 111 ? beam : guard;
      if (variant === 2) return t < 40 ? jump : t < 108 ? uppercut : victory;
      return t < 35 ? jump : t < 68 ? guard : t < 126 ? beam : victory;
    case 'fin_vic': return t < 63 ? recoil : down;
    case 'atk': {
      const move = CHARS[0].moves[f.mv];
      const [windup, contact] = attacks[move.a];
      if (f.rt >= 0) return f.rt < move.rc / 2 ? crouch : guard;
      if (t < move.su) return windup;
      if (move.untilLand || t < move.su + move.ac + (move.proj ? 4 : 0)) return contact;
      return t < move.su + move.ac + move.rc * .45 ? windup : guard;
    }
    default: return landed && t < 3 ? crouch : guard;
  }
}

export async function loadSuperman(model) {
  const img = new Image();
  img.src = new URL(`../../sprites/superman-${model}.png`, import.meta.url).href;
  await img.decode();
  if (img.width !== STRIDE || img.height !== STRIDE) throw Error('Невірний розмір атласу Супермена');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = STRIDE;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  return new Uint32Array(ctx.getImageData(0, 0, STRIDE, STRIDE).data.buffer);
}

export function drawSuperman(buf, atlas, f, pose, time, alt, gap = Infinity, variant, landed) {
  const frame = supermanFrame(f, landed, variant);
  const id = SUPERMAN_POSES.indexOf(frame);
  const source = Math.floor(id / COLUMNS) * CELL * STRIDE + id % COLUMNS * CELL;
  const target = new Uint32Array(buf.d.buffer);
  const attack = f.st === 'atk' ? CHARS[0].moves[f.mv] : null;
  const closes = [punch, kick, flight].includes(frame);
  const retreat = closes ? Math.min(8, Math.max(0, (40 - gap) * .35)) : 0;
  const low = attack?.a === 'sweep' ? .62 : attack?.a === 'cjab' ? .72 : 1;
  const breathe = frame === guard && f.st === 'stand' ? Math.sin(time * .12) * .012 : 0;
  const zoomY = low + breathe;
  const spin = f.st === 'jump' ? pose.rot : f.st === 'air_hit' && frame === recoil ? pose.rot * .65 :
    frame === flight && attack?.a === 'dive' ? 26 : 0;
  const rad = spin * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
  const pivot = spin ? 22 * DETAIL : 0;
  const dx = Math.round(SPR_OX - retreat * DETAIL);
  const dy = SPR_OY - (frame === jump ? 4 * DETAIL : 0);

  for (let y = 0; y < buf.h; y++) {
    const v = y - dy + pivot;
    const left = spin ? 0 : Math.max(0, dx - ANCHOR_X);
    const right = spin ? buf.w : Math.min(buf.w, dx + CELL - ANCHOR_X);
    let sx = ANCHOR_X + (left - dx) * cos + v * sin;
    let sy = ANCHOR_Y + (-(left - dx) * sin + v * cos - pivot) / zoomY;
    if (!spin && (sy < 0 || sy >= CELL)) continue;
    for (let x = left; x < right; x++, sx += cos, sy -= sin / zoomY) {
      if (sx >= 0 && sx < CELL && sy >= 0 && sy < CELL) {
        target[y * buf.w + x] = atlas[source + (sy | 0) * STRIDE + (sx | 0)];
      }
    }
  }
  if (alt) buf.tint([135, 170, 231], .42);
}
