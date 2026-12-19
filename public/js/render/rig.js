// Скелет героя і бібліотека поз. Поза — це положення таза, нахил корпусу та цілі для кистей і стоп;
// лікті й коліна знаходить двокісткова IK. Усі координати локальні: x — уперед, y — угору від підлоги.
import { CHARS } from '../sim/data.js';

const BASE = { hip: [-1, 25.5], lean: 8, hd: 0, hF: [12, 40], hB: [5, 36], fF: [7, 0], fB: [-8, 0], rot: 0 };
const P = (o) => ({ ...BASE, ...o });

export const POSES = {
  stand: P({}),
  sun: P({ hip: [-2,27.8], lean: 6, hd: -9, hF: [2,35], hB: [17,44], fF: [10,0], fB: [-12,0] }),
  sunLow: P({ hip: [0,26], lean: 10, hd: -10, hF: [4,36], hB: [20,42], fF: [10,0], fB: [-12,0] }),
  storm: P({ hip: [-3,26.4], lean: 12, hd: -10, hF: [4,39], hB: [17,45], fF: [11,0], fB: [-14,0] }),
  stormLow: P({ hip: [-1,24.4], lean: 17, hd: -12, hF: [7,37], hB: [20,42], fF: [11,0], fB: [-14,0] }),
  crouch: P({ hip: [-6,12], lean: 28, hd: -24, hF: [5,27], hB: [15,28], fF: [10,0], fB: [-10.5,5] }),
  jumpUp: P({ hip: [0,27], lean: 5, hF: [9,40], hB: [16,46], fF: [5,13], fB: [-8,1] }),
  jump: P({ hip: [0,24], lean: 14, hd: -8, hF: [10,39], hB: [18,43], fF: [7,15], fB: [-9,8] }),
  tuck: P({ hip: [0,25], lean: 23, hd: 11, hF: [18,29], hB: [27,35], fF: [9,10], fB: [-6,8] }),
  land: P({ hip: [0,20], lean: 22, hd: -18, hF: [7,30], hB: [18,36], fF: [13,0], fB: [-13,0] }),
  dashF: P({ hip: [3,22], lean: 36, hd: -32, hF: [18,38], hB: [-6,26], fF: [14,0], fB: [-15,2] }),
  dashB: P({ hip: [-4,24], lean: -12, hF: [8,41], hB: [14,43], fF: [11,2], fB: [-11,0] }),
  blockS: P({ hip: [-3,25], lean: 6, hd: 10, hF: [9,51], hB: [13,47], fF: [12,0], fB: [-12,0] }),
  blockC: P({ hip: [-6,12], lean: 20, hd: -10, hF: [8,36], hB: [13,30], fF: [10,0], fB: [-10.5,5] }),
  hitHi: P({ hip: [-2,26], lean: -17, hd: -15, hF: [1,31], hB: [9,38], fF: [10,0], fB: [-12,0] }),
  brace: P({ hip: [-1,25], lean: 9, hd: -5, hF: [3,32], hB: [14,36], fF: [9,0], fB: [-12,0] }),
  hitLo: P({ hip: [-6,21], lean: 39, hd: 11, hF: [9,22], hB: [17,26], fF: [10,0], fB: [-13,0] }),
  airHit: P({ hip: [0, 22], lean: -24, hd: -14, rot: -40, hF: [9, 40], hB: [-9, 36], fF: [10, 6], fB: [3, 1] }),
  down: P({ hip: [-5, 5], lean: 0, rot: -90, hF: [0, 23], hB: [5, 17], fF: [-2, -20], fB: [-8, -22] }),
  dizzy1: P({ hip: [-1, 24], lean: 16, hd: 22, hF: [8, 23], hB: [0, 21], fF: [7, 0], fB: [-7, 0] }),
  dizzy2: P({ hip: [1, 24], lean: -5, hd: -16, hF: [5, 22], hB: [-5, 22], fF: [7, 0], fB: [-7, 0] }),
  win: P({ hip: [0,26], lean: -5, hd: -6, hF: [-13,59], hB: [11,35], fF: [8,0], fB: [-9,0] }),
  stormWin: P({ hip: [0,25], lean: -4, hd: -9, hF: [-19,49], hB: [19,48], fF: [10,0], fB: [-11,0] }),
  // --- удари: w — замах, h — момент удару ---
  jab_w: P({ hip: [-2,26], lean: 8, hd: -8, hF: [6,40], hB: [16,44], fF: [11,0], fB: [-12,0] }),
  jab_h: P({ hip: [2, 26], lean: 17, hd: -16, hF: [28, 44], hB: [14, 35], fF: [12,0], fB: [-11,0] }),
  cross_w: P({ lean: 4, hB: [12, 38], hF: [10, 40] }),
  cross_h: P({ hip: [3, 25], lean: 13, hd: -10, hB: [31, 43], hF: [8, 36], fB: [-9, 0] }),
  body_w: P({ hip: [-1, 23], lean: 16, hB: [-5, 28] }),
  body_h: P({ hip: [2, 22], lean: 18, hd: -16, hB: [30, 31], hF: [11, 35] }),
  hook_w: P({ hip: [-5, 24], lean: -9, hd: 11, hB: [-9, 34], hF: [9, 45], fF: [13,0], fB: [-12,0] }),
  hook_h: P({ hip: [5, 22], lean: 25, hd: -18, hB: [32, 39], hF: [8, 32], fF: [15,0], fB: [-10,0] }),
  hammer_w: P({ hip: [-2, 26], lean: -10, hB: [10, 62], hF: [3, 60] }),
  hammer_h: P({ hip: [3, 21], lean: 34, hB: [26, 26], hF: [27, 29] }),
  kickF_w: P({ hip: [-3, 27], lean: -8, hF: [5,40], hB: [12,43], fF: [9, 19], fB: [-5, 0] }),
  kickF_h: P({ hip: [0, 27], lean: -21, hd: 18, fF: [32, 27], fB: [-5, 0], hF: [6, 38], hB: [-4, 34] }),
  kickR_w: P({ hip: [-1, 26], lean: -11, fB: [1, 18], fF: [3, 0] }),
  kickR_h: P({ hip: [3, 27], lean: -24, hd: 24, fB: [31, 40], fF: [3, 0], hF: [2, 36], hB: [-9, 30] }),
  knee_w: P({ hip: [0, 25], lean: 2, fF: [2, 6] }),
  knee_h: P({ hip: [5, 26], lean: -8, fF: [14, 13], fB: [-6, 0], hF: [12, 43], hB: [9, 40] }),
  sweep_w: P({ hip: [-2, 13], lean: 10, hF: [10, 26], hB: [4, 23] }),
  sweep_h: P({ hip: [-1, 10], lean: -26, hd: 21, fF: [31, 3], fB: [-9, 0], hF: [5, 24], hB: [-10, 8] }),
  upper_w: P({ hip: [0, 13], lean: 24, hB: [7, 11], hF: [10, 26] }),
  upper_h: P({ hip: [2, 27], lean: -8, hB: [15, 64], hF: [4, 34], fF: [7, 0], fB: [-7, 0] }),
  cjab_w: P({ hip: [-2, 14], lean: 16, hF: [9, 27], hB: [5, 24] }),
  cjab_h: P({ hip: [-1, 14], lean: 22, hF: [28, 27], hB: [5, 24] }),
  airP_w: P({ hip: [0, 24], lean: 6, hF: [6, 44], hB: [13, 35], fF: [4, 10], fB: [-5, 9] }),
  airP_h: P({ hip: [1, 20], lean: 55, hd: -33, hF: [24, 16], hB: [4, 34], fF: [2, 10], fB: [-8, 12] }),
  airK_w: P({ hip: [0, 24], lean: 4, fF: [8, 14], fB: [-4, 10], hF: [8, 38], hB: [14, 38] }),
  airK_h: P({ hip: [0, 24], lean: -32, hd: 32, fF: [26, 6], fB: [-8, 14], hF: [-13, 29], hB: [7, 42] }),
  throw_w: P({ hip: [2, 24], lean: 20, hF: [21, 38], hB: [19, 34] }),
  throw_h: P({ hip: [1, 26], lean: 6, hF: [24, 54], hB: [22, 50] }),
  heat_w: P({ hip: [-2,25], lean: -6, hd: 10, hF: [-8,31], hB: [10,35] }),
  heat_h: P({ hip: [1,20], lean: 17, hd: -9, hF: [-5,29], hB: [12,26], fF: [13,0], fB: [-11,0] }),
  frost_w: P({ hip: [-2,25], lean: -12, hF: [-12,32], hB: [9,34] }),
  frost_h: P({ hip: [2,19], lean: 30, hd: -12, hF: [-4,27], hB: [18,28], fF: [14,0], fB: [-12,0] }),
  toss_w: P({ hip: [0,16], lean: 25, hd: -15, hF: [16,22], hB: [21,27], fF: [13,0], fB: [-11,0] }),
  toss_h: P({ hip: [3,26], lean: -8, hd: -19, hF: [12,55], hB: [14,60] }),
  comet_w: P({ hip: [-3, 20], lean: 26, hF: [8, 30], hB: [-6, 26] }),
  comet_h: P({ hip: [0, 16], lean: 1, hd: -50, rot: 76, hF: [7, 47], hB: [0, 29], fF: [2, -12], fB: [-3, -13] }),
  zenith_w: P({ hip: [0, 13], lean: 24, hB: [7, 11], hF: [10, 26] }),
  zenith_h: P({ hip: [0, 26], lean: -6, hB: [11, 64], hF: [-1, 30], fF: [5, 7], fB: [-4, 1] }),
  dive_w: P({ hip: [0, 24], lean: -8, hF: [2, 48], hB: [-2, 46], fF: [6, 12], fB: [-4, 9] }),
  dive_h: P({ hip: [0, 24], lean: 44, hF: [24, 12], hB: [22, 8], fF: [-9, 9], fB: [-15, 13] }),
  ram_w: P({ hip: [-3, 22], lean: 20, hF: [8, 30], hB: [-6, 26] }),
  ram_h: P({ hip: [4, 21], lean: 44, hd: -24, hF: [15, 30], hB: [2, 22], fF: [12, 0], fB: [-12, 0] }),
  drop_w: P({ hip: [-1, 15], lean: 20, hF: [8, 24], hB: [2, 22] }),
  drop_h: P({ hip: [0, 26], lean: 26, hF: [13, 6], hB: [-4, 42], fF: [-4, 12], fB: [-10, 16] }),
  burst_w: P({ hip: [-1,23], lean: -5, hF: [-21,39], hB: [20,44] }),
  burst_h: P({ hip: [1,22], lean: 15, hd: -12, hF: [20,37], hB: [21,38], fF: [12,0], fB: [-12,0] }),
  slam_w: P({ hip: [0, 26], lean: -8, hF: [4, 62], hB: [0, 34] }),
  slam_h: P({ hip: [2, 16], lean: 40, hF: [17, 2], hB: [0, 18], fF: [10, 0], fB: [-9, 0] }),
  // --- унікальні пози Супергьорл (wind/airbeam/hover/crossup/flare) та Мері Ембрі (wall/stormbolt/pull/parry) ---
  wind_w: P({ hip: [-2, 25], lean: -8, hd: 6, hF: [6, 36], hB: [10, 38] }),
  wind_h: P({ hip: [2, 22], lean: 24, hd: -14, hF: [22, 39], hB: [25, 42], fF: [13, 0], fB: [-12, 0] }),
  airbeam_w: P({ hip: [0, 25], lean: -4, hd: 6, hF: [-4, 34], hB: [-10, 36], fF: [5, 11], fB: [-8, 8] }),
  airbeam_h: P({ hip: [1, 24], lean: 18, hd: -20, hF: [-14, 32], hB: [-18, 28], fF: [-4, 10], fB: [-12, 7] }),
  hover_w: P({ hip: [0, 25], lean: 10, hF: [8, 40], hB: [14, 42], fF: [6, 12], fB: [-8, 9] }),
  hover_h: P({ hip: [2, 24], lean: 28, hd: -20, hF: [18, 41], hB: [-9, 30], fF: [11, 12], fB: [-13, 7] }),
  crossup_w: P({ hip: [0, 24], lean: 14, hF: [12, 32], hB: [4, 30], fF: [8, 12], fB: [-8, 9] }),
  crossup_h: P({ hip: [3, 25], lean: 20, hd: -12, hF: [28, 43], hB: [-8, 35], fF: [12, 4], fB: [-11, 0] }),
  flare_w: P({ hip: [-1, 23], lean: 14, hd: -10, hF: [4, 32], hB: [6, 31], fF: [9, 0], fB: [-9, 0] }),
  flare_h: P({ hip: [0, 26], lean: -10, hd: -6, hF: [23, 47], hB: [-21, 45], fF: [13, 0], fB: [-13, 0] }),
  wall_w: P({ hip: [-5, 22], lean: -6, hd: 8, hB: [-14, 32], hF: [10, 40], fB: [-14, 0] }),
  wall_h: P({ hip: [6, 22], lean: 32, hd: -22, hB: [33, 39], hF: [6, 30], fF: [15, 0], fB: [-13, 0] }),
  stormbolt_w: P({ hip: [-1, 25], lean: -6, hd: -10, hF: [8, 59], hB: [-6, 34] }),
  stormbolt_h: P({ hip: [2, 23], lean: 18, hd: -12, hF: [27, 45], hB: [-10, 32], fF: [12, 0], fB: [-12, 0] }),
  pull_w: P({ hip: [2, 24], lean: 16, hd: -10, hF: [28, 42], hB: [18, 36] }),
  pull_h: P({ hip: [-3, 25], lean: -10, hd: 8, hF: [5, 38], hB: [-13, 34], fF: [11, 0], fB: [-13, 0] }),
  parry_w: P({ hip: [-2, 25], lean: 4, hd: 4, hF: [14, 48], hB: [11, 44], fF: [11, 0], fB: [-11, 0] }),
  parry_h: P({ hip: [-2, 26], lean: -2, hd: 0, hF: [16, 49], hB: [9, 44], fF: [12, 0], fB: [-11, 0] }),
  // --- добивання ---
  finRise: P({ hip: [0, 27], lean: -8, hF: [15, 50], hB: [-13, 48], fF: [4, 2], fB: [-4, 0] }),
  finCharge: P({ hip: [-1, 26], lean: -4, hF: [13, 37], hB: [11, 31], fF: [6, 0], fB: [-7, 0] }),
  finBeam: P({ hip: [1,26], lean: 8, hd: 11, hF: [-9,27], hB: [9,28], fF: [4,2], fB: [-4,0] }),
  finFist: P({ hip: [0, 26.5], lean: -6, hB: [3, 66], hF: [8, 34], fF: [6, 0], fB: [-7, 0] }),
  finTurn: P({ hip: [0, 26], lean: 2, hF: [7, 26], hB: [-3, 25], fF: [5, 0], fB: [-5, 0] }),
  vicLift: P({ hip: [0, 25], lean: -14, hd: -20, hF: [9, 30], hB: [-8, 28], fF: [4, 3], fB: [-4, 1] }),
  vicShock: P({ hip: [0, 26], lean: -6, hd: -18, hF: [19, 52], hB: [-16, 50], fF: [9, 0], fB: [-9, 0] }),
  vicShock2: P({ hip: [0, 25], lean: 6, hd: 10, hF: [17, 44], hB: [-18, 54], fF: [10, 0], fB: [-8, 0] }),
};

// Яку пару «замах/удар» і базову стійку використовує анімація прийому.
const ANIM_BASE = { cjab: 'crouch', sweep: 'crouch', airP: 'jump', airK: 'jump', dive: 'jump', drop: 'crouch', airbeam: 'jump', hover: 'jump' };

// Хенкок переносить вагу на опорну ногу й б'є з нижчої стійки.
const POWER = {
  jab_w: P({ hip: [-4,22], lean: 12, hF: [2,38], hB: [16,44] }),
  jab_h: P({ hip: [2,24], lean: 16, hd: -13, hF: [29,44], hB: [16,35], fF: [13,0], fB: [-12,0] }),
  kickF_w: P({ hip: [-4,23], lean: 8, fF: [7,12], fB: [-5,0], hF: [6,40], hB: [16,44] }),
  kickF_h: P({ hip: [0,26], lean: -16, hd: 15, fF: [32,24], fB: [-7,0], hF: [5,43], hB: [10,39] }),
  hook_w: P({ hip: [-5,20], lean: 12, hB: [-12,32], hF: [12,44], fB: [-15,0] }),
  hook_h: P({ hip: [5,21], lean: 28, hd: -25, hB: [31,40], hF: [5,27], fF: [16,0], fB: [-12,0] }),
  upper_h: P({ hip: [4,26], lean: -5, hd: -14, hB: [16,61], hF: [3,36], fF: [11,0], fB: [-7,1] }),
};

export const BODY = [
  { thigh: 15.5, shin: 15.5, torso: 19, neck: 6, headR: 5.5, uArm: 10.5, fArm: 10.5 },
  { thigh: 15.5, shin: 15.5, torso: 21, neck: 6.5, headR: 6, uArm: 11, fArm: 11 },
  { thigh: 15.5, shin: 15.5, torso: 17.5, neck: 5.5, headR: 5.0, uArm: 9.5, fArm: 9.5 },
  { thigh: 15.5, shin: 15.5, torso: 18.5, neck: 5.8, headR: 5.2, uArm: 10.0, fArm: 10.0 },
];

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

export function lerpPose(a, b, t) {
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const v = (k) => [lerp(a[k][0], b[k][0], t), lerp(a[k][1], b[k][1], t)];
  return { hip: v('hip'), lean: lerp(a.lean, b.lean, t), hd: lerp(a.hd, b.hd, t), hF: v('hF'), hB: v('hB'), fF: v('fF'), fB: v('fB'), rot: lerp(a.rot, b.rot, t) };
}

// Цілі задаються до розрахунку ліктя і коліна. Удар зблизька коротший,
// у захисті контакт відбувається на передпліччях, а підсічка йде в гомілку.
function contactPose(p, a, gap, blocked) {
  if (gap>48) return p;
  const hand = gap-(blocked ? 14 : 8);
  const boot = gap-(blocked ? 14 : 7);
  const aim = (key,x) => ({ ...p, [key]:[Math.min(p[key][0]+2,x),p[key][1]] });
  switch (a) {
    case 'jab': case 'cjab': case 'airP': return aim('hF',hand);
    case 'hook': case 'body': return aim('hB',hand+(blocked ? 0 : 1));
    case 'cross': return aim('hB',hand+(blocked ? 0 : 3));
    case 'hammer': case 'dive': case 'throw':
      return {...aim('hF',hand), hB:[Math.min(p.hB[0],hand-1),p.hB[1]]};
    case 'sweep': return aim('fF',gap-16);
    case 'kickF': {
      const x = boot+(blocked ? 1.8 : 0);
      return {...aim('fF',x),hip:[Math.max(-3.6,Math.min(1,x-31.5)),p.hip[1]]};
    }
    case 'airK': return aim('fF',boot-6);
    case 'kickR': return {...aim('fB',boot-2),hip:[Math.max(-1,Math.min(3,boot-28)),p.hip[1]]};
    case 'knee': return {...p,hip:[5,26], fF:[16,12]};
    case 'upper': case 'zenith':
      return {...p,lean:16,hd:-14,hB:[Math.min(30,hand+3),48]};
    default: return p;
  }
}

// Поза героя з його стану симуляції. time — кадри рендера (для дихання/похитування).
export function fighterPose(f, time, entry = null, gap = Infinity, blocked = false) {
  const Z = POSES;
  const heavyStyle = f.ch === 1 || f.ch === 3;
  const rest = heavyStyle ? Z.storm : Z.sun, low = heavyStyle ? Z.stormLow : Z.sunLow;
  const beat = time * (heavyStyle ? .078 : .125) + f.i * 2;
  const idle = lerpPose(rest,low,.5 + .5*Math.sin(beat));
  idle.hF[1] += .88*Math.sin(beat-.85);
  idle.hB[1] += .67*Math.sin(beat-.45);
  idle.hd -= 2*Math.sin(beat-.4);
  switch (f.st) {
    case 'stand': return idle;
    case 'walk': {
      // Півциклу на опорі. У цей час світова координата стопи незмінна.
      const stride = heavyStyle ? 12 : 13;
      const sign = Math.sign(f.vx)*f.face;
      const phase = (f.t*Math.abs(f.vx)/(2*stride))%1;
      const foot = (home, offset) => {
        const t = (phase + offset)%1;
        const u = t*2-1;
        const forward = u<=0 ? .5-2*t : ease(u)-.5;
        return [home+sign*stride*forward, u<=0 ? 0 : Math.sin(u*Math.PI)**2*(heavyStyle ? 3.4 : 4.2)];
      };
      const swing = Math.sin(phase*2*Math.PI);
      const p = lerpPose(rest,low,.55+.4*Math.cos(phase*4*Math.PI));
      p.fB = foot(-10,sign>0?.25:.75);
      p.fF = foot(9,sign>0?.75:.25);
      p.hip[0] += swing*1.15;
      p.hip[1] -= heavyStyle ? .2 : 1.65;
      p.lean += 3*sign + 2*swing;
      p.hd -= 3*sign;
      const arms = Math.sin(phase*2*Math.PI-.55);
      p.hB[0] -= arms*2;
      p.hF[0] += arms*2.5;
      p.hF[1] += arms*1.4;
      p.hB[1] -= arms*1.1;
      return p;
    }
    case 'crouch': return lerpPose(idle, Z.crouch, ease(Math.min(1, f.t/4)));
    case 'jump': {
      const start=lerpPose(entry||idle,Z.jumpUp,ease(Math.min(1,f.t/5)));
      const descend=ease(Math.max(0,Math.min(1,(-f.vy-2)/5)));
      if (!f.vx) return lerpPose(lerpPose(start,Z.jump,ease(Math.min(1,f.t/12))),low,descend);
      // Перекид лише в напрямленому стрибку. Фізична траєкторія не змінюється.
      const spin = Math.max(0,Math.min(1,(f.t-4)/(f.ch?24:26)));
      const tuck = Math.min(1,spin*4,(1-spin)*4);
      const p=lerpPose(lerpPose(start,low,descend),Z.tuck,ease(tuck));
      p.rot=360*Math.sign(f.vx)*f.face*spin*spin*(3-2*spin);
      if (spin===1) p.rot=0;
      p.hip[0]-=4*Math.sin(p.rot*Math.PI/180);
      return p;
    }
    case 'dash': {
      const fore=f.dd>0;
      const p=lerpPose(low,fore?Z.dashF:Z.dashB,Math.min(1,f.t/2));
      const stride = Math.cos((f.t-1)*Math.PI/4.5), lift = f.dd*Math.sin((f.t-1)*Math.PI/4.5);
      p.fF=[13*stride,Math.max(0,-lift)*10];
      p.fB=[-13*stride,Math.max(0,lift)*10];
      if (f.t>=10) return lerpPose(fore?Z.dashF:Z.dashB,idle,ease(Math.min(1,(f.t-10)/(fore?6:8))));
      return p;
    }
    case 'block': case 'bstun': {
      const p = f.bc ? Z.blockC : Z.blockS;
      if (f.st === 'bstun') { const q = { ...p, hip: [p.hip[0] - 2, p.hip[1]], lean: p.lean - 6 }; return lerpPose(q, p, Math.min(1, f.t / 8)); }
      return lerpPose(f.bc ? Z.crouch : idle, p, Math.min(1, f.t / 3));
    }
    case 'hit': {
      if (f.frozen) return Z.hitHi;
      const flinch = f.lowHit ? Z.hitLo : Z.hitHi;
      const recover = lerpPose(Z.brace,idle,ease(Math.max(0,1-f.stun/6)));
      return lerpPose(recover,flinch,ease(Math.min(1,f.t/3))*ease(Math.max(0,Math.min(1,(9-f.t)/6))));
    }
    case 'air_hit': {
      const p = { ...Z.airHit, rot: -23 - 67*ease(Math.max(0,Math.min(1,(4-f.vy)/8))) };
      // Розігнути ноги до торкання підлоги, не перескакуючи в позу падіння.
      if (f.vy<0 && f.y<24) {
        const u = ease(1-Math.max(0,f.y)/24);
        return lerpPose(p,Z.down,u);
      }
      return p;
    }
    case 'down': case 'ko': return Z.down;
    case 'getup': return f.t < 8 ? lerpPose(Z.down, Z.crouch, ease(f.t / 8)) : lerpPose(Z.crouch, idle, ease((f.t - 8) / 6));
    case 'dizzy': return lerpPose(Z.dizzy1, Z.dizzy2, (Math.sin(f.t * 0.075) + 1) / 2);
    case 'win': return lerpPose(idle, heavyStyle ? Z.stormWin : Z.win, ease(Math.min(1, f.t / 14)));
    case 'atk': {
      const m = CHARS[f.ch].moves[f.mv];
      const base = entry || Z[ANIM_BASE[m.a]] || (m.crouch ? Z.crouch : idle);
      const key = suffix => (heavyStyle && POWER[m.a + suffix]) || Z[m.a + suffix] || base;
      const w = key('_w');
      const target = (f.mv === 'z_h2' || f.mv === 'sg_h2') ? { ...key('_h'), hB: [21, f.mv === 'sg_h2' ? 52 : 54] } : key('_h');
      const contact = contactPose(target,m.a,gap,blocked);
      const fade = Math.max(0,Math.min(1,(gap-42)/6));
      const h = lerpPose(contact,target,ease(fade));
      // Завершення аперкоту йде вгору й назад до плеча. Коли суперник
      // злітає, його коліна вже проходять повз кулак.
      if (m.a==='upper' && f.con && !f.stop && f.t>m.su) {
        const lift = ease(Math.min(1,(f.t-m.su)/4));
        h.hB = [lerp(h.hB[0],7,lift),lerp(h.hB[1],62,lift)];
        h.lean = lerp(h.lean,-6,lift);
      }
      if (f.rt >= 0) { const u = f.rt / Math.max(1, m.rc); return u < 0.5 ? lerpPose(m.a === 'zenith' ? Z.jump : h, Z.crouch, ease(u * 2)) : lerpPose(Z.crouch, idle, ease(u * 2 - 1)); }
      if (f.t < m.su) {
        // Спершу відвести руку, потім подати корпус уперед. Удар
        // розкривається за останні 2–4 кадри до активного вікна.
        const drive=Math.min(6,m.su-(m.su>=7 ? 3 : 2),Math.ceil(m.su*.61));
        const load=m.su-drive;
        const from=base.rot ? {...base,rot:((base.rot%360+540)%360)-180} : base;
        // У серії нога повертається по дузі перед тазом, поки руки
        // вже готують наступний удар. Не проводимо стопу крізь стегно.
        const retract = q => {
          for (const foot of ['fF','fB']) {
            if (from[foot][0]<15 || from[foot][1]<5 || w[foot][1]>1 || h[foot][1]>1) continue;
            const u=Math.min(1,f.t/Math.min(7,m.su-1));
            const step=lerpPose(from,h,ease(u))[foot];
            q[foot]=[step[0]+Math.sin(u*Math.PI)*7, step[1]];
          }
          return q;
        };
        if (f.t<=load) return retract(lerpPose(from,w,ease(f.t/load)));
        const u=(f.t-load)/drive;
        const q=lerpPose(w,h,ease(u)*(.64+.36*u));
        const lead=lerpPose(w,h,ease(Math.min(1,u*1.18)));
        q.hip=lead.hip;
        q.lean=lead.lean;
        q.hd=lead.hd;
        if (m.a==='upper' || m.a==='zenith') q.hB[0]+=Math.sin(u*Math.PI)*2;
        if (m.a==='hook') q.hB[1]-=Math.sin(u*Math.PI)*6;
        if (m.a==='hammer') {
          q.hB[0]+=Math.sin(u*Math.PI)*6;
          q.hF[0]+=Math.sin(u*Math.PI)*2;
        }
        if (m.a==='kickR') {
          q.fB[1]+=Math.sin(u*Math.PI)*4;
          q.hF[0]-=Math.sin(u*Math.PI)*4;
        }
        return retract(q);
      }
      if (m.a === 'ram' && f.t < m.su + m.ac && !f.con) {
        const phase = (f.t-m.su) * Math.PI/6;
        const stride = Math.cos(phase)*12, lift = Math.sin(phase)*9;
        return { ...h, hip: [4,19+Math.abs(lift)*.23],
          fF: [stride, Math.max(0,-lift)], fB: [-stride, Math.max(0,lift)] };
      }
      if (m.a === 'comet' && f.t >= m.su + m.ac) {
        const u = (f.t-m.su-m.ac)/m.rc;
        return u < .35 ? lerpPose(h,Z.dashF,ease(u/.35)) : lerpPose(Z.dashF,idle,ease((u-.35)/.65));
      }
      if (m.air && !m.untilLand && f.t >= m.su + m.ac)
        return lerpPose(h, Z.jump, ease(Math.min(1,(f.t-m.su-m.ac)/6)));
      if (m.a === 'zenith' && f.t >= m.su + m.ac)
        return lerpPose(h,Z.jump,ease(Math.min(1,(f.t-m.su-m.ac)/10)));
      if (f.t < m.su + m.ac || m.untilLand || m.air) return h;
      const end = m.crouch ? Z.crouch : idle;
      if (m.a === 'kickF' || m.a === 'kickR' || m.a === 'knee') {
        const u = (f.t - m.su - m.ac) / m.rc;
        return u < .42 ? lerpPose(h,w,ease(u/.42)) : lerpPose(w,end,ease((u-.42)/.58));
      }
      const u=(f.t-m.su-m.ac)/Math.max(1,m.rc);
      if (m.a==='sweep') return lerpPose(h,end,ease(Math.min(1,u*1.6)));
      // Рука повертається в захист раніше, ніж корпус остаточно випрямляється.
      const p=lerpPose(h,end,1-(1-u)**2);
      const guard=lerpPose(h,end,ease(Math.min(1,u*1.72)));
      p.hF=guard.hF; p.hB=guard.hB;
      if (m.heavy) p.hip[1]-=1.7*Math.sin(Math.PI*u);
      return p;
    }
    default: return idle;
  }
}

// Двокісткова IK: повертає проміжний суглоб. bend = +1 (коліно вперед) або -1 (лікоть униз/назад).
function ik(sx, sy, tx, ty, a, b, bend) {
  let dx = tx - sx, dy = ty - sy, d = Math.hypot(dx, dy) || 1e-4;
  const max = a + b - 0.13, min = Math.abs(a - b) + 0.05;
  const dc = d > max ? max : d < min ? min : d;
  const base = Math.atan2(dy, dx);
  const cosA = Math.min(1, Math.max(-1, (a * a + dc * dc - b * b) / (2 * a * dc)));
  const ang = base + bend * Math.acos(cosA);
  const jx = sx + Math.cos(ang) * a, jy = sy + Math.sin(ang) * a;
  // кінець кінцівки: якщо ціль недосяжна — тягнемося в її бік
  const ex = d > max || d < min ? sx + (dx / d) * dc : tx, ey = d > max || d < min ? sy + (dy / d) * dc : ty;
  return [jx, jy, ex, ey];
}

// Поза → суглоби в локальних координатах (з урахуванням повороту тіла довкола таза).
export function solve(pose, body) {
  const rad = Math.PI / 180, la = pose.lean * rad, ha = (pose.lean + pose.hd) * rad;
  const [hx, hy] = pose.hip;
  const neck = [hx + Math.sin(la) * body.torso, hy + Math.cos(la) * body.torso];
  const head = [neck[0] + Math.sin(ha) * body.neck, neck[1] + Math.cos(ha) * body.neck];
  const chest = [hx + Math.sin(la) * body.torso * 0.68, hy + Math.cos(la) * body.torso * 0.68];
  const sh = [neck[0] - Math.sin(la) * 2.5, neck[1] - Math.cos(la) * 2.5];
  const spread = body.torso === 21 ? 4.6 : body.torso < 18.5 ? 3.7 : 4.2;
  const reach = Math.min(spread + .5, Math.max(0, pose.hF[0] - sh[0] - 12) * .68);
  const aF = ik(sh[0] - spread + reach, sh[1], pose.hF[0], pose.hF[1], body.uArm, body.fArm, -1);
  const aB = ik(sh[0] + spread, sh[1], pose.hB[0], pose.hB[1], body.uArm, body.fArm, -1);
  const lF = ik(hx + 1, hy, pose.fF[0], pose.fF[1], body.thigh, body.shin, 1);
  const lB = ik(hx - 1, hy, pose.fB[0], pose.fB[1], body.thigh, body.shin, 1);
  const J = {
    hip: [hx, hy], neck, head, chest, shF: [sh[0] - spread + reach, sh[1]], shB: [sh[0] + spread, sh[1]],
    elF: [aF[0], aF[1]], haF: [aF[2], aF[3]], elB: [aB[0], aB[1]], haB: [aB[2], aB[3]],
    knF: [lF[0], lF[1]], ftF: [lF[2], lF[3]], knB: [lB[0], lB[1]], ftB: [lB[2], lB[3]],
    toeF: [lF[2] + 5, lF[3] + 0.4], toeB: [lB[2] + 5, lB[3] + 0.4],
    up: [Math.sin(la), Math.cos(la)], hup: [Math.sin(ha), Math.cos(ha)],
  };
  if (pose.rot) {
    const r = pose.rot * rad, c = Math.cos(r), s = Math.sin(r);
    for (const k in J) {
      const p = J[k];
      if (k === 'up' || k === 'hup') { J[k] = [p[0] * c + p[1] * s, -p[0] * s + p[1] * c]; continue; }
      const x = p[0] - hx, y = p[1] - hy;
      J[k] = [hx + x * c + y * s, hy - x * s + y * c];
    }
  }
  J.footUp = [Math.sin(pose.rot*rad), Math.cos(pose.rot*rad)];
  return J;
}
