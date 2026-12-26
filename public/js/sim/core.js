// Детермінована симуляція бою. Жодного DOM, Math.random чи часу — лише стан + ввід двох гравців.
// Один і той самий код працює у браузері (локально та в lockstep-онлайні) і в Node-тестах.
import { CHARS, ROSTER, FINISHERS } from './data.js';
import { ARENAS, ARENA_HIT, PROP_RANGE, arenaProps } from './arenas.js';

export const BTN = { U: 1, D: 2, L: 4, R: 8, P: 16, K: 32, H: 64, B: 128, USE: 256, FIN_H: 512, FIN_J: 1024, GRAB: 2048 };
export const INPUT_MASK = 4095;
export const VIEW_W = 320, VIEW_H = 180, STAGE_W = 560, FLOOR_Y = 152;
export const MIN_X = 16, MAX_X = STAGE_W - 16;
export const ROUND_TIME = 99 * 60, WINS_NEEDED = 2, FINISH_TIME = 360;
export const INTRO_FIGHT = 80, INTRO_LEN = 115;
export const METER_MAX = 500, METER_SEG = 100, EX_COST = 200, DRIVE_COST = 200, ULTRA_COST = 500;

const GRAV = 0.42, PUSH_DECAY = 0.78, MAX_SEP = VIEW_W - 44, JUGGLE_MAX = 5;
const NO_HIT = ['down', 'getup', 'ko', 'gone', 'fin_att', 'fin_vic', 'win', 'grab_att', 'grab_vic', 'ultra_att', 'ultra_vic'];
const NO_PUSH = ['down', 'ko', 'gone', 'fin_att', 'fin_vic', 'grab_att', 'grab_vic', 'ultra_att', 'ultra_vic'];
const NEUTRAL = ['stand', 'walk', 'crouch'];

function exBoost(m) {
  const su = m.su > 4 ? Math.max(4, m.su - 4) : m.su, d = m.su - su, sh = (k) => Math.max(0, k - d);
  const shWin = (v) => {
    if (!v) return v;
    const a1 = sh(v[0]), b1 = Math.max(a1, sh(v[1]));
    const span0 = v[1] - v[0], span1 = b1 - a1;
    // Зберігаємо дистанцію руху, якщо початок вікна вперся у 0 (напр. «Кидок у небо»)
    const val = (v.length >= 3 && span0 > 0 && span1 > 0 && span1 !== span0) ? v[2] * (span0 / span1) : v[2];
    return v.length >= 3 ? [a1, b1, val, ...v.slice(3)] : [a1, b1];
  };
  const hb = m.hb ? (m.freeze ? [m.hb[0], m.hb[1] - 2, m.hb[2] + 16, m.hb[3] + 4] : m.hb) : null;
  const proj = m.proj ? { ...m.proj, f: sh(m.proj.f), vx: m.proj.vx * 1.35, dmg: m.proj.dmg + 4, chip: Math.max(2, (m.proj.chip || 0) + 2), heavy: 1, noMeter: 1 } : null;
  const armor = (m.armor ? [1, m.armor[1]] : (!m.air && !proj && !m.parry ? [2, m.su + 6] : null));
  return {
    ...m,
    su,
    vel: m.vel?.map(shWin),
    hover: m.hover && shWin(m.hover),
    hide: m.hide?.map(sh),
    tp: m.tp && { ...m.tp, f: sh(m.tp.f) },
    crossup: m.crossup && { ...m.crossup, f: sh(m.crossup.f) },
    hang: m.hang && sh(m.hang),
    dmg: (m.dmg || 0) + (m.dmg ? 4 : 0),
    hs: m.hs ? (m.freeze ? 52 : m.hs + 8) : undefined,
    bs: (m.bs || 10) + 3,
    chip: m.chip ? Math.max(2, m.chip + 2) : undefined,
    hb,
    proj,
    armor,
    parry: m.parry ? [1, m.parry[1] + 4] : undefined,
    inv: m.inv ? [0, m.inv[1] + 4] : undefined,
    noMeter: 1,
    ex: 1,
    heavy: m.parry ? undefined : 1,
  };
}

export const mv = (f) => {
  const m = CHARS[f.ch].moves[f.mv];
  return f.ex && m?.sp ? exBoost(m) : m;
};

function addMeter(f, amt) {
  if (amt > 0) f.meter = Math.min(METER_MAX, (f.meter || 0) + amt);
}

function newFighter(ch, i) {
  return {
    i, ch, x: STAGE_W / 2 + (i ? 55 : -55), y: 0, vx: 0, vy: 0, push: 0, face: i ? -1 : 1, hp: 100, meter: 0,
    st: 'stand', t: 0, air: false, mv: null, ex: false, con: false, hitDone: false, rt: -1, armorUsed: false,
    wb: 0, hoverUsed: false,
    stun: 0, stop: 0, inv: 0, juggle: 0, cHits: 0, cDmg: 0, bc: false, lowHit: false, frozen: false, hidden: false,
    prev: 255, ev: [], buf: null, dash: 0, dd: 0, running: false,
  };
}

export function newSession() {
  return {
    f: 0, ph: 'select', pt: 0,
    sel: [{ c: 0, ok: false }, { c: 1, ok: false }], prev: [255, 255],
    F: null, pr: [], arena: 0, props: [], round: 1, wins: [0, 0], timer: ROUND_TIME, win: -1, to: false,
    fin: { by: -1, t: 0, hit: false, done: false },
    training: null,
    ev: [],
  };
}

export function enableTraining(S, opts = {}) {
  S.training = {
    healDelay: 0,
    regenMeter: opts.regenMeter ?? true,
    autoHeal: opts.autoHeal ?? true,
    fatality: !!opts.fatality,
  };
}

export function resetTraining(S, fatalityTest = false) {
  if (!S.training) enableTraining(S);
  S.training.fatality = !!fatalityTest;
  S.training.healDelay = 0;
  S.wins = fatalityTest ? [1, 0] : [0, 0];
  S.round = 1;
  startRound(S);
  S.ph = 'fight';
  S.pt = 0;
  S.F[0].hp = 100;
  S.F[1].hp = fatalityTest ? 1 : 100;
  const startMeter = S.training.regenMeter ? METER_MAX : 0;
  S.F[0].meter = startMeter;
  S.F[1].meter = startMeter;
}

export function debugBoxes(S) {
  if (!S?.F) return { hurt: [], hit: [], grab: [] };
  const hurt = [], hit = [], grab = [];
  for (const f of S.F) {
    if (!f.hidden && f.st !== 'gone') hurt.push({ i: f.i, box: hurtRect(f) });
    if (f.st === 'atk' && f.rt < 0) {
      const m = mv(f);
      if (m.hb && f.t >= m.su && f.t < m.su + m.ac) hit.push({ i: f.i, box: hitRect(f, m) });
    } else if (f.st === 'drive' && f.t >= 12 && f.t < 17) {
      hit.push({ i: f.i, box: hitRect(f, { hb: [6, 18, 30, 36] }) });
    } else if (f.st === 'ultra_try' && f.t >= 8 && f.t < 16) {
      hit.push({ i: f.i, box: hitRect(f, { hb: [4, 12, 32, 44] }) });
    }
    if (f.st === 'grab_try' || (S.training && NEUTRAL.includes(f.st) && f.i === 0)) {
      grab.push({ i: f.i, box: [f.face > 0 ? f.x + 2 : f.x - 32, f.y + 8, 30, 44] });
    }
  }
  for (const p of S.pr) {
    hit.push({ i: p.o, box: projRect(p) });
  }
  return { hurt, hit, grab };
}

export function hashState(S) {
  const ev = S.ev; S.ev = undefined;
  const s = JSON.stringify(S); S.ev = ev;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// ---------- ввід ----------
function motionOf(f, now) {
  const rel = (c) => (c === 'L' ? (f.face > 0 ? 'B' : 'F') : c === 'R' ? (f.face > 0 ? 'F' : 'B') : c);
  const e = f.ev; let s = '', last = now, lim = 14;
  for (let i = e.length - 1; i >= 0 && s.length < 3; i--) {
    if (last - e[i][1] > lim) break;
    s = rel(e[i][0]) + s; last = e[i][1]; lim = 16;
  }
  return s;
}

function readInput(S, f, inp) {
  const now = S.f, pressed = inp & ~f.prev;
  const dirs = [[1, 'U'], [2, 'D'], [4, 'L'], [8, 'R']];
  for (const [bit, code] of dirs) {
    if (!(pressed & bit)) continue;
    if (code === 'L' || code === 'R') {
      const last = f.ev[f.ev.length - 1];
      if (last && last[0] === code && now - last[1] <= 12) f.dash = code === 'R' ? 1 : -1;
    }
    f.ev.push([code, now]);
    if (f.ev.length > 4) f.ev.shift();
  }
  const atkPressed = pressed & (BTN.P | BTN.K | BTN.H);
  const atkDown = inp & (BTN.P | BTN.K | BTN.H);
  const chordCount = Number(!!(atkDown & BTN.P)) + Number(!!(atkDown & BTN.K)) + Number(!!(atkDown & BTN.H));
  const btn = pressed & BTN.GRAB ? 'GRAB'
    : (atkPressed && (atkDown & BTN.K) && (atkDown & BTN.H) && (pressed & (BTN.K | BTN.H)) ? 'KH'
      : atkPressed && (atkDown & BTN.P) && (atkDown & BTN.K) && (pressed & (BTN.P | BTN.K)) ? 'PK'
        : pressed & 64 ? 'H' : pressed & 32 ? 'K' : pressed & 16 ? 'P' : null);
  if (btn) f.buf = { b: btn, one: pressed & 64 ? 'H' : pressed & 16 ? 'P' : 'K', m: motionOf(f, now), t: 8, ex: chordCount >= 2, btns: atkDown };
  else if (f.buf && f.stop <= 0 && --f.buf.t <= 0) f.buf = null;
  f.prev = inp;
}

// ---------- стани ----------
function startMove(S, f, id, ex = false) {
  const m = CHARS[f.ch].moves[id];
  f.st = 'atk'; f.mv = id; f.ex = !!ex; f.t = 0; f.con = false; f.hitDone = false; f.rt = -1; f.armorUsed = false; f.buf = null;
  if (m.hoverDash) f.hoverUsed = true;
  if (!f.air) f.vx = 0;
  if (f.ex) {
    f.meter = Math.max(0, f.meter - EX_COST);
    S.ev.push({ e: 'ex', i: f.i, ch: f.ch, x: f.x, y: f.y + 34 });
  } else if (m.sp) {
    addMeter(f, 8);
  }
  S.ev.push({ e: 'move', i: f.i, id, sp: !!m.sp, ex: f.ex });
}

function toNeutral(f) {
  f.st = 'stand'; f.mv = null; f.ex = false; f.t = 0; f.vx = 0; f.hidden = false; f.rt = -1; f.armorUsed = false;
}

function throwable(d) {
  return !d.air && !d.hidden && d.inv <= 0 && (NEUTRAL.includes(d.st) || d.st === 'block' || d.st === 'dash');
}

// Нове натискання після оголошення «Добий!» працює навіть під час
// hitstop, польоту або відновлення. Утримана з бою кнопка не спрацьовує.
function beginFinisher(S, w, variant) {
  const a = S.F[w], d = S.F[1-w];
  S.ph = 'finisher';
  S.fin.variant = variant;
  S.pr = [];
  for (const f of S.F) {
    Object.assign(f, { t: 0, y: 0, vx: 0, vy: 0, push: 0, stop: 0, air: false,
      hidden: false, mv: null, buf: null, frozen: false, st: f === a ? 'fin_att' : 'fin_vic' });
  }
  a.face = d.x >= a.x ? 1 : -1;
  d.face = -a.face;
  const mid = Math.min(MAX_X - 48, Math.max(MIN_X + 48, (a.x+d.x)/2));
  a.x = mid - a.face*48;
  d.x = mid + a.face*48;
  S.ev.push({ e: 'finisher', i: w, ch: a.ch });
}

function beginGrabScene(S, f, o) {
  f.face = o.x >= f.x ? 1 : -1;
  o.face = -f.face;
  const safeMid = Math.max(MIN_X + 26, Math.min(MAX_X - 26, (f.x + o.x) / 2));
  f.x = safeMid - f.face * 10;
  o.x = safeMid + f.face * 10;
  for (const x of [f, o]) {
    Object.assign(x, {
      t: 0, y: 0, vx: 0, vy: 0, push: 0, stop: 0, air: false,
      hidden: false, mv: null, buf: null, rt: -1, frozen: false, armorUsed: false, inv: 68,
    });
  }
  f.st = 'grab_att';
  o.st = 'grab_vic';
  o.cHits = 0; o.cDmg = 0;
  S.ev.push({ e: 'grab', i: f.i, ch: f.ch, x: (f.x + o.x) / 2, y: 36 });
}

function grabDmg(S, f, o, dmg, heavy, hitNum, totalDmgSoFar, finalBlow, gainMeter = true) {
  const minHp = S.training && !S.training.fatality ? 1 : 0;
  const take = finalBlow ? dmg : Math.min(Math.max(0, o.hp - 1), dmg);
  o.hp = Math.max(minHp, o.hp - take);
  o.cHits = hitNum;
  o.cDmg = totalDmgSoFar;
  if (finalBlow && gainMeter) { addMeter(f, 30); addMeter(o, 15); }
  S.ev.push({
    e: 'hit', x: o.x - f.face * 4, y: o.y + 34, i: f.i,
    heavy, n: hitNum, dmg: totalDmgSoFar, ko: o.hp <= 0, grab: true,
  });
}

function stepGrabScene(S, f, o, inp) {
  const t = f.t;
  if (f.ch === 0) {
    // Супермен 2025 («Криптонський прес» — 12-кадровий повітряний захват):
    // клінч обома руками -> зліт у повітря -> лазер з очей впритул -> розгром об бетон.
    if (t <= 8) {
      f.y = 0;
      o.x = Math.max(MIN_X + 8, Math.min(MAX_X - 8, f.x + f.face * 24));
      o.y = 0;
    } else if (t <= 12) {
      f.y = 0;
      o.x = Math.max(MIN_X + 8, Math.min(MAX_X - 8, f.x + f.face * 24));
      o.y = Math.round(((t - 8) * 6) / 4);
    } else if (t <= 22) {
      const k = t - 12; // 1..10
      f.y = Math.round((k * 44) / 10);
      // Підйом строго за комірець (як на Image #2: dx=+22u, одна висота f.y===o.y без «дай п'ять»)
      o.x = Math.max(MIN_X + 8, Math.min(MAX_X - 8, f.x + f.face * 22));
      o.y = f.y;
      if (t === 16) grabDmg(S, f, o, 4, false, 1, 4, false);
    } else if (t <= 38) {
      f.y = 44;
      // Перевірено візуально на dx_test.png: при dx = +22u обидва кулаки SM #75 стискають зібраний комірець HK #68 v2 (0 px зазору, коліна вільні!)
      o.x = Math.max(MIN_X + 8, Math.min(MAX_X - 8, f.x + f.face * 22));
      o.y = 44;
      if (t === 24) S.ev.push({ e: 'beam', i: f.i, k: 'heat' });
      if (t === 34) grabDmg(S, f, o, 4, true, 2, 8, false);
    } else if (t <= 42) {
      // T02: тягне комірець по дузі вгору-назад (SM#71 + HK#67, dx=+22u, dy=+10u)
      f.y = 44;
      o.x = Math.max(MIN_X + 8, Math.min(MAX_X - 8, f.x + f.face * 22));
      o.y = 54;
    } else if (t <= 45) {
      // T03: замах над головою по тому ж радіусу рук (SM#72 + HK#72, dx=+12u, dy=+20u)
      f.y = 42;
      o.x = Math.max(MIN_X + 8, Math.min(MAX_X - 8, f.x + f.face * 12));
      o.y = 62;
    } else if (t <= 47) {
      // T04: силовий кидок вниз під -45° (SM#73 + HK#73, dx=+24u, dy=+6u)
      f.y = 28;
      o.x = Math.max(MIN_X + 8, Math.min(MAX_X - 8, f.x + f.face * 24));
      o.y = 34;
    } else if (t <= 49) {
      // T05: розтискання пальців і падіння на бетон (SM#78 + HK#74, dx=+34u, dy=-12u)
      f.y = 18;
      o.x = Math.max(MIN_X + 8, Math.min(MAX_X - 8, f.x + f.face * 34));
      o.y = 6;
    } else if (t === 50) {
      f.y = 4; o.y = 0;
      o.x = Math.max(MIN_X + 8, Math.min(MAX_X - 8, f.x + f.face * 36));
      S.ev.push({ e: 'slam', i: f.i });
      grabDmg(S, f, o, 6, true, 3, 14, true);
      const matchPoint = o.hp <= 0 && S.ph === 'fight' && S.wins[f.i] + 1 >= WINS_NEEDED && f.hp > 0;
      o.inv = 0;
      if (matchPoint) {
        o.st = 'dizzy'; o.t = 0; o.vx = 0; o.push = f.face * 2.4;
      } else {
        o.st = 'air_hit'; o.t = 0; o.air = true; o.y = 2; o.vx = f.face * 2.5; o.vy = 4.6; o.juggle = 1;
      }
    } else {
      f.y = Math.max(0, 4 - (t - 50) * 2);
    }
    if (t >= 62) { f.y = 0; f.inv = 0; toNeutral(f); ground(S, f, o, inp); }
  } else if (f.ch === 1) {
    // Хенкок («У небо й головою вниз»): підкидає противника високо за межі екрана (t=15),
    // чекає схрестивши руки, а рівно через 2 секунди (t=135, Δ=120 тіків) ворог падає головою вниз об бетон (14 HP).
    const landX = Math.max(MIN_X + 8, Math.min(MAX_X - 8, f.x + f.face * 34));
    if (t <= 8) {
      o.x = Math.max(MIN_X + 8, Math.min(MAX_X - 8, f.x + f.face * 20));
      o.y = 0;
    } else if (t <= 14) {
      o.x = Math.max(MIN_X + 8, Math.min(MAX_X - 8, f.x + f.face * 22));
      o.y = Math.round(((t - 8) * 14) / 6);
    } else if (t === 15) {
      o.x = Math.max(MIN_X + 8, Math.min(MAX_X - 8, f.x + f.face * 24));
      o.y = 20;
      grabDmg(S, f, o, 4, true, 1, 4, false);
    } else if (t <= 66) {
      // Швидкий зліт угору далеко за межі екрана (o.y: 20 -> 340)
      const k = t - 15; // 1..51
      const p = Math.min(51, k);
      o.x = Math.max(MIN_X + 8, Math.min(MAX_X - 8, f.x + f.face * (24 + Math.round((p * 10) / 51))));
      o.y = 20 + Math.round((p * 320) / 51);
    } else if (t <= 118) {
      // Ворог високо в небі (не видно на екрані), Хенкок спокійно чекає внизу
      o.x = landX;
      o.y = 340;
    } else if (t <= 134) {
      // Виразне падіння головою вниз через весь кадр (16 тіків: 185 -> 0, цілочисельний квадрат!)
      const k = t - 118; // 1..16
      o.x = landX;
      o.y = Math.max(0, 185 - Math.round((k * k * 185) / 256));
    } else if (t === 135) {
      o.y = 0;
      o.x = landX;
      S.ev.push({ e: 'slam', i: f.i });
      grabDmg(S, f, o, 10, true, 2, 14, true);
      const matchPoint = o.hp <= 0 && S.ph === 'fight' && S.wins[f.i] + 1 >= WINS_NEEDED && f.hp > 0;
      o.inv = 0;
      if (matchPoint) {
        o.st = 'dizzy'; o.t = 0; o.vx = 0; o.push = f.face * 2.4;
      } else {
        o.st = 'air_hit'; o.t = 0; o.air = true; o.y = 2; o.vx = f.face * 2.2; o.vy = 5.0; o.juggle = 1;
      }
    }
    if (t >= 149) { f.inv = 0; toNeutral(f); ground(S, f, o, inp); }
  } else if (f.ch === 2) {
    // Супергьорл («Криптоніанська карусель»): акробатичний обліт із 2 ударами ногами й кидком за спину (14 HP).
    if (t <= 17) {
      o.x = f.x + f.face * Math.round(17 - t * 0.35);
      o.y = Math.round((t * 28) / 17);
    } else if (t === 18) {
      o.x = f.x + f.face * 11; o.y = 28;
      grabDmg(S, f, o, 4, false, 1, 4, false);
    } else if (t <= 33) {
      o.x = Math.max(MIN_X + 8, Math.min(MAX_X - 8, f.x + f.face * Math.round(11 - ((t - 18) * 26) / 15)));
      o.y = 28;
    } else if (t === 34) {
      o.y = 28;
      grabDmg(S, f, o, 4, true, 2, 8, false);
    } else if (t <= 49) {
      f.y = t < 42 ? (t - 34) * 2 : (49 - t) * 2;
      o.x = Math.max(MIN_X + 8, Math.min(MAX_X - 8, f.x - f.face * 18));
      o.y = Math.max(0, 28 - Math.round(((t - 34) * 28) / 15));
    } else if (t === 50) {
      f.y = 0; o.y = 0;
      o.x = Math.max(MIN_X + 8, Math.min(MAX_X - 8, f.x - f.face * 20));
      f.face = o.x >= f.x ? 1 : -1;
      o.face = -f.face;
      S.ev.push({ e: 'slam', i: f.i });
      grabDmg(S, f, o, 6, true, 3, 14, true);
      const matchPoint = o.hp <= 0 && S.ph === 'fight' && S.wins[f.i] + 1 >= WINS_NEEDED && f.hp > 0;
      o.inv = 0;
      if (matchPoint) {
        o.st = 'dizzy'; o.t = 0; o.vx = 0; o.push = f.face * 2.4;
      } else {
        o.st = 'air_hit'; o.t = 0; o.air = true; o.y = 2; o.vx = f.face * 2.5; o.vy = 4.6; o.juggle = 1;
      }
    }
    if (t >= 62) { f.inv = 0; toNeutral(f); ground(S, f, o, inp); }
  } else {
    // Мері Ембрі («Грозовий вихор» — за мотивами бою в Hancock 2008):
    // поштовх долонею -> підйом у смерчі до 48u + удар блискавкою -> жорсткий кидок об бетон із відскоком від стіни (14 HP).
    const clampGrabX = (dx) => Math.max(MIN_X + 8, Math.min(MAX_X - 8, f.x + f.face * dx));
    if (t <= 13) {
      o.x = clampGrabX(15 + Math.round((t * 6) / 13));
      o.y = Math.round((t * 12) / 13);
    } else if (t === 14) {
      o.x = clampGrabX(21); o.y = 12;
      grabDmg(S, f, o, 4, false, 1, 4, false);
    } else if (t <= 27) {
      const k = t - 14; // 1..13: закручування вихором вгору
      const swirl = [0, 3, 5, 3, 0, -3, -5, -3][k % 8];
      o.x = clampGrabX(24 + swirl);
      o.y = 12 + Math.round((k * 36) / 13);
    } else if (t === 28) {
      o.x = clampGrabX(25); o.y = 48;
      grabDmg(S, f, o, 4, true, 2, 8, false);
    } else if (t <= 39) {
      const k = t - 28; // утримання в грозовій хмарі
      const swirl = [0, 2, 3, 2, 0, -2, -3, -2][k % 8];
      o.x = clampGrabX(26 + swirl);
      o.y = 48 + (k % 4 < 2 ? 1 : -1);
    } else if (t <= 45) {
      const k = t - 39; // 1..6: різкий телекінетичний кидок вниз-вперед
      o.x = clampGrabX(26 + Math.round((k * 12) / 6));
      o.y = Math.max(0, 48 - Math.round((k * k * 48) / 36));
    } else if (t === 46) {
      o.y = 0; o.x = clampGrabX(38);
      S.ev.push({ e: 'slam', i: f.i });
      grabDmg(S, f, o, 6, true, 3, 14, true);
      const matchPoint = o.hp <= 0 && S.ph === 'fight' && S.wins[f.i] + 1 >= WINS_NEEDED && f.hp > 0;
      o.inv = 0;
      if (matchPoint) {
        o.st = 'dizzy'; o.t = 0; o.vx = 0; o.push = f.face * 2.8;
      } else {
        o.st = 'air_hit'; o.t = 0; o.air = true; o.y = 2; o.vx = f.face * 4.0; o.vy = 4.2; o.wb = 1; o.juggle = 1;
      }
    }
    if (t >= 60) { f.inv = 0; toNeutral(f); ground(S, f, o, inp); }
  }
}

function beginUltraScene(S, f, o) {
  f.face = o.x >= f.x ? 1 : -1;
  o.face = -f.face;
  const safeMid = Math.max(MIN_X + 28, Math.min(MAX_X - 28, (f.x + o.x) / 2));
  f.x = safeMid - f.face * 12;
  o.x = safeMid + f.face * 12;
  for (const x of [f, o]) {
    Object.assign(x, {
      t: 0, y: 0, vx: 0, vy: 0, push: 0, stop: 0, air: false, ex: false,
      hidden: false, mv: null, buf: null, rt: -1, frozen: false, armorUsed: false, inv: 78,
    });
  }
  f.st = 'ultra_att';
  o.st = 'ultra_vic';
  o.cHits = 0; o.cDmg = 0;
  S.ev.push({ e: 'ultra', i: f.i, ch: f.ch, x: (f.x + o.x) / 2, y: 38, cinematic: true });
}

function stepUltraScene(S, f, o, inp) {
  const t = f.t;
  if (f.ch === 0) {
    // Супермен («Сила Криптону»): апперкот у повітря -> вертикальний тепловий зір -> сонячний удар у дах (26 HP).
    if (t <= 13) {
      o.x = f.x + f.face * 18;
      o.y = Math.round((t * 36) / 13);
    } else if (t === 14) {
      o.x = f.x + f.face * 18; o.y = 36;
      grabDmg(S, f, o, 6, true, 1, 6, false, false);
    } else if (t <= 43) {
      o.x = f.x + f.face * 20; o.y = 38;
      if (t === 24) S.ev.push({ e: 'beam', i: f.i, k: 'heat' });
      if (t === 40) grabDmg(S, f, o, 8, true, 2, 14, false, false);
    } else if (t <= 57) {
      f.y = t < 50 ? (t - 44) * 3 : (57 - t) * 3;
      o.x = f.x + f.face * 20;
      o.y = Math.max(0, 38 - Math.round(((t - 44) * 38) / 13));
    } else if (t === 58) {
      f.y = 0; o.y = 0; o.x = f.x + f.face * 21;
      S.ev.push({ e: 'slam', i: f.i });
      grabDmg(S, f, o, 12, true, 3, 26, true, false);
      const matchPoint = o.hp <= 0 && S.ph === 'fight' && S.wins[f.i] + 1 >= WINS_NEEDED && f.hp > 0;
      o.inv = 0;
      if (matchPoint) {
        o.st = 'dizzy'; o.t = 0; o.vx = 0; o.push = f.face * 2.8;
      } else {
        o.st = 'air_hit'; o.t = 0; o.air = true; o.y = 2; o.vx = f.face * 3.1; o.vy = 5.4; o.juggle = 1;
      }
    }
    if (t >= 72) { f.inv = 0; toNeutral(f); ground(S, f, o, inp); }
  } else if (f.ch === 1) {
    // Хенкок («Гнів Лос-Анджелеса»): розгінний апперкот -> грозовий удар зверху -> дворучний розлом (26 HP).
    if (t <= 13) {
      o.x = f.x + f.face * 18;
      o.y = Math.round((t * 32) / 13);
    } else if (t === 14) {
      o.x = f.x + f.face * 18; o.y = 32;
      grabDmg(S, f, o, 6, true, 1, 6, false, false);
    } else if (t <= 41) {
      o.x = f.x + f.face * 19; o.y = 34;
      if (t === 28) S.ev.push({ e: 'tp', i: f.i });
      if (t === 36) grabDmg(S, f, o, 8, true, 2, 14, false, false);
    } else if (t <= 55) {
      f.y = t < 48 ? (t - 42) * 3 : (55 - t) * 3;
      o.x = f.x + f.face * 20;
      o.y = Math.max(0, 34 - Math.round(((t - 42) * 34) / 13));
    } else if (t === 56) {
      f.y = 0; o.y = 0; o.x = f.x + f.face * 21;
      S.ev.push({ e: 'slam', i: f.i });
      grabDmg(S, f, o, 12, true, 3, 26, true, false);
      const matchPoint = o.hp <= 0 && S.ph === 'fight' && S.wins[f.i] + 1 >= WINS_NEEDED && f.hp > 0;
      o.inv = 0;
      if (matchPoint) {
        o.st = 'dizzy'; o.t = 0; o.vx = 0; o.push = f.face * 2.8;
      } else {
        o.st = 'air_hit'; o.t = 0; o.air = true; o.y = 2; o.vx = f.face * 3.1; o.vy = 5.4; o.juggle = 1;
      }
    }
    if (t >= 70) { f.inv = 0; toNeutral(f); ground(S, f, o, inp); }
  } else if (f.ch === 2) {
    // Супергьорл («Сонячна буря»): швидке коліно -> сонячний спалах у небі -> метеорний кік (26 HP).
    if (t <= 14) {
      o.x = f.x + f.face * 16;
      o.y = Math.round((t * 36) / 14);
    } else if (t === 15) {
      o.x = f.x + f.face * 16; o.y = 36;
      grabDmg(S, f, o, 6, true, 1, 6, false, false);
    } else if (t <= 42) {
      o.x = f.x + f.face * 18; o.y = 38;
      if (t === 28) S.ev.push({ e: 'ex', i: f.i, ch: 2, x: o.x, y: 40 });
      if (t === 36) grabDmg(S, f, o, 8, true, 2, 14, false, false);
    } else if (t <= 56) {
      f.y = t < 49 ? (t - 42) * 3 : (56 - t) * 3;
      o.x = f.x + f.face * 20;
      o.y = Math.max(0, 38 - Math.round(((t - 42) * 38) / 14));
    } else if (t === 57) {
      f.y = 0; o.y = 0; o.x = f.x + f.face * 20;
      S.ev.push({ e: 'slam', i: f.i });
      grabDmg(S, f, o, 12, true, 3, 26, true, false);
      const matchPoint = o.hp <= 0 && S.ph === 'fight' && S.wins[f.i] + 1 >= WINS_NEEDED && f.hp > 0;
      o.inv = 0;
      if (matchPoint) {
        o.st = 'dizzy'; o.t = 0; o.vx = 0; o.push = f.face * 2.8;
      } else {
        o.st = 'air_hit'; o.t = 0; o.air = true; o.y = 2; o.vx = f.face * 3.0; o.vy = 5.6; o.juggle = 1;
      }
    }
    if (t >= 71) { f.inv = 0; toNeutral(f); ground(S, f, o, inp); }
  } else {
    // Мері Ембрі («Небесний гнів»): вихор вгору -> небесні блискавки -> пробивний удар у стіну (26 HP).
    if (t <= 13) {
      o.x = f.x + f.face * 17;
      o.y = Math.round((t * 34) / 13);
    } else if (t === 14) {
      o.x = f.x + f.face * 17; o.y = 34;
      grabDmg(S, f, o, 6, true, 1, 6, false, false);
    } else if (t <= 41) {
      o.x = f.x + f.face * 18; o.y = 34;
      if (t === 26) S.ev.push({ e: 'tp', i: f.i });
      if (t === 36) grabDmg(S, f, o, 8, true, 2, 14, false, false);
    } else if (t <= 55) {
      o.x = f.x + f.face * 20;
      o.y = Math.max(0, 34 - Math.round(((t - 41) * 34) / 14));
    } else if (t === 56) {
      f.y = 0; o.y = 0; o.x = f.x + f.face * 21;
      S.ev.push({ e: 'slam', i: f.i });
      grabDmg(S, f, o, 12, true, 3, 26, true, false);
      const matchPoint = o.hp <= 0 && S.ph === 'fight' && S.wins[f.i] + 1 >= WINS_NEEDED && f.hp > 0;
      o.inv = 0;
      if (matchPoint) {
        o.st = 'dizzy'; o.t = 0; o.vx = 0; o.push = f.face * 2.8;
      } else {
        o.st = 'air_hit'; o.t = 0; o.air = true; o.y = 2; o.vx = f.face * 3.8; o.vy = 4.2; o.wb = 1; o.juggle = 1;
      }
    }
    if (t >= 70) { f.inv = 0; toNeutral(f); ground(S, f, o, inp); }
  }
}

// Спроба виконати буферизовану команду. cur — поточний прийом (контекст скасування) або null.
function tryCommand(S, f, o, inp, cur) {
  const b = f.buf; if (!b) return false;
  if (b.b === 'GRAB') {
    if (cur || f.air) return false;
    f.st = 'grab_try'; f.t = 0; f.vx = f.face * 0.9; f.buf = null;
    S.ev.push({ e: 'move', i: f.i, id: CHARS[f.ch].throw, sp: false });
    return true;
  }
  const C = CHARS[f.ch];
  if (!cur || cur.sc) {
    const btns = b.btns || (b.b === 'H' ? 64 : b.b === 'K' ? 32 : b.b === 'P' ? 16 : 0);
    for (const sp of C.specials) {
      const btnBit = sp.btn === 'H' ? 64 : sp.btn === 'K' ? 32 : 16;
      const matchesBtn = b.b === sp.btn || (b.ex && (btns & btnBit));
      if (!matchesBtn || !!sp.air !== f.air) continue;
      if (sp.hold ? !(inp & 2) : !b.m.endsWith(sp.motion)) continue;
      if (C.moves[sp.mv].hoverDash && f.hoverUsed) continue;
      if (C.moves[sp.mv].proj && S.pr.some((p) => p.o === f.i)) continue;
      const useEx = !!(b.ex && f.meter >= EX_COST && !C.moves[sp.mv].hoverDash);
      startMove(S, f, sp.mv, useEx); return true;
    }
  }
  if (!cur && !f.air && b.b === 'KH' && f.meter >= ULTRA_COST) {
    f.meter -= ULTRA_COST;
    f.st = 'ultra_try'; f.t = 0; f.vx = 0; f.hitDone = false; f.armorUsed = false; f.inv = 9; f.buf = null;
    S.ev.push({ e: 'ultra', i: f.i, ch: f.ch, x: f.x, y: 38, cinematic: false });
    return true;
  }
  if (!cur && !f.air && b.b === 'PK' && f.meter >= DRIVE_COST) {
    f.meter -= DRIVE_COST;
    f.st = 'drive'; f.t = 0; f.vx = 0; f.hitDone = false; f.armorUsed = false; f.buf = null;
    S.ev.push({ e: 'drive', i: f.i, ch: f.ch, x: f.x, y: 34 });
    return true;
  }
  const singleBtn = b.one; // щойно натиснута кнопка: затиснута попередня не ламає комбо
  if (cur) {
    const nx = cur.chain && cur.chain[singleBtn];
    if (nx) { startMove(S, f, nx); return true; }
    return false;
  }
  if (f.air) { startMove(S, f, C.airN[singleBtn]); return true; }
  const fwd = inp & (f.face > 0 ? 8 : 4);
  if (singleBtn === 'H' && fwd && Math.abs(o.x - f.x) < 31 && throwable(o)) { startMove(S, f, C.throw); return true; }
  startMove(S, f, inp & 2 ? C.crouch[singleBtn] : C.stand[singleBtn]);
  return true;
}

function ground(S, f, o, inp) {
  const C = CHARS[f.ch];
  if (tryCommand(S, f, o, inp, null)) return;
  if (inp & 128) { if (f.st !== 'block') f.t = 0; f.st = 'block'; f.bc = !!(inp & 2); f.vx = 0; return; }
  if (f.dash) {
    f.st = 'dash'; f.t = 0; f.dd = f.dash * f.face; // 1 — уперед, -1 — назад
    f.running = false;
    if (f.dd < 0) f.inv = 7;
    S.ev.push({ e: 'dash', i: f.i });
    return;
  }
  const dir = (inp & 8 ? 1 : 0) - (inp & 4 ? 1 : 0);
  if (inp & 1) {
    f.st = 'jump'; f.t = 0; f.air = true; f.vy = C.jumpVy; f.vx = dir * C.jumpVx;
    S.ev.push({ e: 'jump', i: f.i });
    return;
  }
  if (inp & 2) { if (f.st !== 'crouch') { f.st = 'crouch'; f.t = 0; } f.vx = 0; return; }
  if (dir === 0) { if (f.st !== 'stand') { f.st = 'stand'; f.t = 0; } f.vx = 0; return; }
  if (f.st !== 'walk') { f.st = 'walk'; f.t = 0; }
  f.vx = dir === f.face ? dir * C.walkF : dir * C.walkB;
}

// Захвати, розпочаті цього кадру, розв'язуються після дій обох бійців — порядок гравців не важить.
function resolveGrabs(S) {
  const ok = S.F.filter((f) => {
    if (f.st !== 'grab_try' || f.t !== 0) return false;
    const d = S.F[1 - f.i];
    const low = d.st === 'crouch' || ((d.st === 'block' || d.st === 'bstun') && d.bc) || (d.st === 'atk' && mv(d).crouch);
    return !low && (throwable(d) || (d.st === 'grab_try' && d.t === 0)) && overlap([f.face > 0 ? f.x + 2 : f.x - 32, f.y + 8, 30, 44], hurtRect(d));
  });
  if (ok.length === 2) {
    for (const f of ok) { toNeutral(f); f.push = -f.face * 2.4; }
    S.ev.push({ e: 'clash', x: (ok[0].x + ok[1].x) / 2, y: 36 });
  } else if (ok.length) beginGrabScene(S, ok[0], S.F[1 - ok[0].i]);
}

function act(S, f, o, inp) {
  const C = CHARS[f.ch];
  if (f.inv > 0) f.inv--;
  switch (f.st) {
    case 'stand': case 'walk': case 'crouch': ground(S, f, o, inp); break;
    case 'block':
      if (inp & 128) { f.bc = !!(inp & 2); f.vx = 0; f.buf = null; } else { f.st = 'stand'; f.t = 0; ground(S, f, o, inp); }
      break;
    case 'dash': {
      const fwdHeld = f.dd > 0 && ((f.face > 0 && !!(inp & 8)) || (f.face < 0 && !!(inp & 4)));
      if (f.dd > 0 && f.t >= 5) {
        if (inp & 128) { f.running = false; f.st = 'block'; f.t = 0; f.bc = !!(inp & 2); f.vx = 0; break; }
        if (tryCommand(S, f, o, inp, null)) { f.running = false; break; }
      }
      // Продовжуємо біг, доки гравець утримує кнопку «вперед» після подвійного натискання
      if (f.dd > 0 && f.t >= 9 && fwdHeld) {
        f.running = true;
        f.vx = f.face * C.dashV * 0.92;
        break;
      }
      if (f.running && !fwdHeld) {
        f.running = false;
        f.st = 'stand'; f.t = 0; f.vx = 0;
        break;
      }
      const len = f.dd > 0 ? 16 : 18;
      f.vx = f.t < 10 ? f.dd * f.face * C.dashV * (f.dd > 0 ? 1 : 0.9) : 0;
      if (f.t >= len) { f.running = false; f.st = 'stand'; f.t = 0; f.vx = 0; ground(S, f, o, inp); }
      break;
    }
    case 'jump': tryCommand(S, f, o, inp, null); break;
    case 'atk': {
      const m = mv(f), t = f.t;
      if (t <= 2 && !f.air && !f.con && !f.ex && (f.buf?.b === 'PK' || f.buf?.b === 'KH') && f.meter >= EX_COST && tryCommand(S, f, o, inp, null)) break; // 2-тікове пробачення акорду для Drive/Ультра/EX
      if (f.rt >= 0) { // відновлення після приземлення (untilLand)
        if (++f.rt >= m.rc) { toNeutral(f); ground(S, f, o, inp); }
        break;
      }
      if (!m.untilLand && !m.air && !f.air && t >= m.su + m.ac + m.rc) { toNeutral(f); ground(S, f, o, inp); break; }
      if (m.vel) {
        let on = false;
        if (!f.con) for (const [a, b, v] of m.vel) if (t >= a && t < b) { f.vx = v * f.face; on = true; }
        if (!on && !f.air) f.vx = 0;
        if (!on && m.hover) f.vx *= 0.7;
      }
      if (m.hover && t >= m.hover[0] && t < m.hover[1]) { f.y = m.hover[2]; f.vy = 0; f.air = true; }
      if (m.hang && t < m.hang) { f.vx = 0; f.vy = 0; }
      if (m.rise && t === m.su) { f.air = true; f.vx = m.rise[0] * f.face; f.vy = m.rise[1]; }
      if (m.hide) f.hidden = t >= m.hide[0] && t < m.hide[1];
      if (m.tp && t === m.tp.f) {
        f.x = Math.min(MAX_X, Math.max(MIN_X, o.x)); f.y = m.tp.h; f.air = true; f.vx = 0; f.vy = -1;
        S.ev.push({ e: 'tp', i: f.i });
      }
      if (m.crossup && t === m.crossup.f) {
        const dir = o.x >= f.x ? 1 : -1;
        f.x = Math.min(MAX_X, Math.max(MIN_X, o.x + dir * m.crossup.behind));
        f.y = m.crossup.h; f.air = true; f.vx = 0; f.vy = 0;
        f.face = o.x > f.x ? 1 : o.x < f.x ? -1 : dir;
        S.ev.push({ e: 'tp', i: f.i });
      }
      if ((m.a === 'heat' || m.a === 'airbeam') && t === m.su) {
        S.ev.push({ e: 'beam', i: f.i, k: m.a === 'airbeam' ? 'airbeam' : 'heat' });
      }
      if (m.proj && t === m.proj.f) {
        const mp = m.proj;
        S.pr.push({
          o: f.i, k: mp.k, x: f.x + f.face * 14, y: mp.y, vx: mp.vx * f.face, t: 0, mv: f.mv,
          hit: { dmg: mp.dmg, hs: mp.hs, bs: mp.bs, kb: mp.kb, chip: mp.chip, heavy: mp.heavy, noMeter: mp.noMeter, windPush: mp.windPush, pull: mp.pull },
        });
        S.ev.push({ e: 'proj', i: f.i, k: mp.k });
      }
      if ((f.con || m.hoverDash) && f.buf && t >= m.su && (m.chain || m.sc)) tryCommand(S, f, o, inp, m);
      break;
    }
    case 'drive':
      f.vx = f.t >= 4 && f.t < 15 && !f.hitDone ? f.face * 2.1 : 0;
      if (f.t >= 35) { toNeutral(f); ground(S, f, o, inp); }
      break;
    case 'ultra_try':
      f.vx = f.t >= 4 && f.t < 15 && !f.hitDone ? f.face * 4.4 : 0;
      if (f.t >= 34) { f.inv = 0; toNeutral(f); ground(S, f, o, inp); }
      break;
    case 'ultra_att':
      stepUltraScene(S, f, S.F[1 - f.i], inp);
      break;
    case 'ultra_vic':
      break;
    case 'hit':
      if (--f.stun <= 0) { f.st = 'stand'; f.t = 0; f.cHits = 0; f.cDmg = 0; f.frozen = false; ground(S, f, o, inp); }
      break;
    case 'bstun':
      if (inp & 128) f.bc = !!(inp & 2);
      if (--f.stun <= 0) { f.st = 'stand'; f.t = 0; ground(S, f, o, inp); }
      break;
    case 'down':
      if (f.t >= 26) {
        if (f.hp <= 0 && !(S.ph === 'finish' && !S.fin.hit)) f.st = 'ko'; else f.st = 'getup';
        f.t = 0;
      }
      break;
    case 'getup':
      if (f.t >= 14) {
        f.cHits = 0; f.cDmg = 0; f.juggle = 0; f.t = 0;
        if (f.hp <= 0) f.st = 'dizzy'; else { f.st = 'stand'; ground(S, f, o, inp); }
      }
      break;
    case 'grab_try':
      f.vx = f.t < 7 ? f.face * 0.9 : 0;
      if (f.t >= 20) { toNeutral(f); ground(S, f, o, inp); }
      break;
    case 'grab_att':
      stepGrabScene(S, f, S.F[1 - f.i], inp);
      break;
    case 'grab_vic':
      break;
    default: break; // air_hit, dizzy, ko, win, gone, fin_* — керує фізика або сесія
  }
  f.dash = 0;
}

function land(S, f) {
  f.y = 0; f.vy = 0; f.air = false; f.hoverUsed = false; f.wb = 0;
  if (f.st === 'jump') { f.st = 'stand'; f.t = 0; f.vx = 0; S.ev.push({ e: 'land', i: f.i }); }
  else if (f.st === 'atk') {
    const m = mv(f);
    if (m.untilLand) { f.rt = 0; f.vx = 0; S.ev.push({ e: 'slam', i: f.i }); }
    else if (m.air) { toNeutral(f); S.ev.push({ e: 'land', i: f.i }); }
    else f.vx = 0;
  } else if (f.st === 'air_hit') { f.st = 'down'; f.t = 0; f.push = f.vx * 0.6; f.vx = 0; S.ev.push({ e: 'fall', i: f.i }); }
}

function physics(S, f) {
  if (f.air) {
    const m = f.st === 'atk' ? mv(f) : null;
    const nograv = m && f.rt < 0 && ((m.hover && f.t >= m.hover[0] && f.t < m.hover[1]) || (m.hang && f.t < m.hang));
    // Зависання фіксує висоту, але не скасовує горизонтальний рух польоту.
    f.x += f.vx;
    if (!nograv) {
      let g = GRAV;
      if (m && m.grav) g *= m.grav;
      if (f.st === 'air_hit') g *= 1 + 0.08 * f.juggle;
      f.vy -= g; f.y += f.vy;
      if (f.y <= 0 && f.vy <= 0) land(S, f);
    }
  } else {
    f.x += f.vx;
  }
  if (f.push !== 0) {
    f.x += f.push; f.push *= PUSH_DECAY;
    if (Math.abs(f.push) < 0.1) f.push = 0;
  }
}

function resolvePush(S, snap) {
  const [a, b] = S.F;
  const solid = (f) => !f.hidden && !NO_PUSH.includes(f.st);
  const min = CHARS[a.ch].w + CHARS[b.ch].w;
  const sep = () => {
    if (!solid(a) || !solid(b) || Math.abs(a.y - b.y) >= 44) return;
    const dx = b.x - a.x, ad = Math.abs(dx);
    if (ad >= min) return;
    const s = dx > 0 ? 1 : dx < 0 ? -1 : a.face > 0 ? 1 : -1, ov = (min - ad) / 2;
    a.x -= s * ov; b.x += s * ov;
  };
  const clamp = (f) => {
    f.x = Math.min(MAX_X, Math.max(MIN_X, f.x));
    if (f.wb && f.st === 'air_hit' && (f.x <= MIN_X + 2 || f.x >= MAX_X - 2)) {
      const wdir = f.x <= MIN_X + 2 ? 1 : -1;
      f.wb = 0; f.vx = wdir * 2.5; f.vy = 5.4;
      S.ev.push({ e: 'wall_bounce', x: f.x, y: f.y + 32, dir: wdir });
    }
  };
  sep(); clamp(a); clamp(b);
  // якщо когось притиснуло до стіни — зсуваємо іншого на всю глибину перекриття
  if (solid(a) && solid(b) && Math.abs(a.y - b.y) < 44) {
    const dx = b.x - a.x, ad = Math.abs(dx);
    if (ad < min) {
      const s = dx > 0 ? 1 : dx < 0 ? -1 : a.x <= MIN_X ? 1 : -1, ov = min - ad;
      if (a.x <= MIN_X || a.x >= MAX_X) b.x += s * ov; else a.x -= s * ov;
      clamp(a); clamp(b);
    }
  }
  const d = b.x - a.x;
  if (Math.abs(d) > MAX_SEP) {
    // камеру «розтягує» той, хто цього кадру віддалявся; якщо обидва або жоден — ділимо порівну
    const ex = Math.abs(d) - MAX_SEP, s = Math.sign(d);
    const awayA = (a.x - snap[0].x) * -s > 0, awayB = (b.x - snap[1].x) * s > 0;
    if (awayA && !awayB) a.x += s * ex; else if (awayB && !awayA) b.x -= s * ex; else { a.x += s * ex / 2; b.x -= s * ex / 2; }
  }
}

// ---------- удари ----------
function hitRect(f, m) {
  const [x0, y0, w, h] = m.hb;
  return [f.face > 0 ? f.x + x0 : f.x - x0 - w, f.y + y0, w, h];
}

export function hurtRect(f) {
  const C = CHARS[f.ch];
  let h = C.h, y = f.y;
  if (f.st === 'crouch' || ((f.st === 'block' || f.st === 'bstun') && f.bc) || (f.st === 'atk' && mv(f).crouch)) h = C.ch;
  else if (f.air) { h = C.h - 14; y = f.y + 4; }
  return [f.x - C.w, y, C.w * 2, h];
}

function projRect(p) {
  return p.k === 'quake' ? [p.x - 7, 0, 14, 16] : [p.x - 8, p.y - 4, 16, 8];
}

const overlap = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

function canBeHit(d) {
  if (d.hidden || d.inv > 0 || NO_HIT.includes(d.st)) return false;
  if (d.st === 'air_hit' && d.juggle >= JUGGLE_MAX) return false;
  if (d.st === 'atk') { const m = mv(d); if (m.inv && d.rt < 0 && d.t >= m.inv[0] && d.t < m.inv[1]) return false; }
  return true;
}

function applyHit(S, a, d, h, proj, dir) {
  if (!dir) dir = d.x > a.x ? 1 : d.x < a.x ? -1 : a.face;
  const lvl = h.lvl || 'm', kb = h.kb || 1.5;
  const hx = d.x - dir * 6, hy = d.y + (h.hb ? Math.min(h.hb[1] + h.hb[3] / 2, 50) : 36);
  if (!proj) { a.hitDone = true; a.con = true; }
  // контрударна стійка Мері Ембрі («Гнів безсмертної»): поглинає не-неблокований удар і миттєво контратакує
  if (d.st === 'atk' && !d.air && lvl !== 'u' && mv(d).parry) {
    const [p0, p1] = mv(d).parry;
    if (d.t >= p0 && d.t < p1) {
      a.stop = Math.max(a.stop, 10);
      if (!proj) a.hitDone = true;
      if (CHARS[d.ch].moves.m_parry_atk) {
        d.mv = 'm_parry_atk'; d.ex = false; d.t = 0; d.con = false; d.hitDone = false; d.rt = -1; d.inv = 14; d.stop = 4; d.buf = null;
      }
      S.ev.push({ e: 'parry', x: d.x, y: d.y + 34, i: d.i });
      return;
    }
  }
  // броня: поглинає один не смертельний удар без оглушення (також у Drive та Ultra)
  if ((d.st === 'atk' || d.st === 'drive' || d.st === 'ultra_try') && lvl !== 'u') {
    const dm = d.st === 'drive' ? { armor: [2, 17] } : d.st === 'ultra_try' ? { armor: [0, 14] } : mv(d);
    if (dm.armor && !d.armorUsed && d.t >= dm.armor[0] && d.t < dm.armor[1] && d.hp - h.dmg > 0) {
      d.armorUsed = true; d.hp -= h.dmg; d.stop = Math.max(d.stop, 6); if (!proj && !h.ranged) a.stop = Math.max(a.stop, 6);
      S.ev.push({ e: 'armor', x: hx, y: hy, i: a.i });
      return;
    }
  }
  if (NEUTRAL.includes(d.st) && !d.air && d.prev & 128) { d.st = 'block'; d.bc = !!(d.prev & 2); } // блок затиснуто, але стан ще не оновився
  const blocking = (d.st === 'block' || d.st === 'bstun') && lvl !== 'u' && (d.bc ? lvl !== 'o' : lvl !== 'l');
  const atWall = d.x <= MIN_X + 1 || d.x >= MAX_X - 1;
  const minHp = S.training && !S.training.fatality ? 1 : 0;
  if (blocking && h.drive) {
    // Drive-прорив трощить стоячий і сидячий блок (Guard Crush), відкриваючи суперника під комбо!
    d.cHits = 1;
    const gDmg = 8;
    d.cDmg = gDmg;
    d.hp = Math.max(minHp, d.hp - gDmg);
    d.stop = Math.max(d.stop, 10);
    if (!proj) a.stop = Math.max(a.stop, 10);
    const ko = d.hp <= 0;
    const matchPoint = ko && S.ph === 'fight' && S.wins[a.i] + 1 >= WINS_NEEDED && a.hp > 0;
    d.mv = null; d.ex = false; d.hidden = false; d.rt = -1; d.buf = null;
    if (matchPoint) { d.st = 'dizzy'; d.t = 0; d.vx = 0; d.push = 2.6 * dir; }
    else if (ko) { d.st = 'air_hit'; d.t = 0; d.air = true; d.vx = 2.2 * dir; d.vy = 4.5; d.push = 0; d.juggle++; }
    else { d.st = 'hit'; d.t = 0; d.vx = 0; d.push = 2.8 * dir; d.stun = 34; d.frozen = false; d.lowHit = false; }
    S.ev.push({ e: 'drive_break', x: hx, y: hy, i: a.i, dmg: gDmg, ko });
    return;
  }
  if (blocking) {
    const bPush = h.pull ? -dir * 1.8 : h.windPush ? (kb * 1.35 + h.windPush * 0.12) * dir : kb * 0.8 * dir;
    d.st = 'bstun'; d.t = 0; d.stun = h.bs || 10; d.push = bPush;
    if (h.chip) d.hp = Math.max(1, d.hp - h.chip);
    d.stop = Math.max(d.stop, 4);
    if (!proj && !h.ranged) { a.stop = Math.max(a.stop, 4); if (atWall) a.push = -kb * 0.8 * dir; }
    if (!h.noMeter) { addMeter(a, 12); addMeter(d, 18); }
    S.ev.push({ e: 'block', x: hx, y: hy, i: a.i });
    return;
  }
  if (!h.noMeter) {
    const heavyGain = h.heavy || h.sp || proj;
    addMeter(a, heavyGain ? 35 : 22);
    addMeter(d, heavyGain ? 16 : 12);
  }
  const wasDizzy = d.st === 'dizzy';
  d.cHits++;
  const dmg = Math.max(1, Math.round(h.dmg * Math.max(0.4, 1 - 0.1 * (d.cHits - 1))));
  d.cDmg += dmg;
  d.hp = Math.max(minHp, d.hp - dmg);
  const stop = (proj || h.ranged) ? 5 : h.heavy ? 9 : 6;
  d.stop = Math.max(d.stop, stop); if (!proj && !h.ranged) a.stop = Math.max(a.stop, stop);
  const ko = d.hp <= 0;
  const matchPoint = ko && S.ph === 'fight' && S.wins[a.i] + 1 >= WINS_NEEDED && a.hp > 0;
  if (wasDizzy) S.fin.hit = true;
  d.mv = null; d.ex = false; d.hidden = false; d.rt = -1; d.buf = null;
  if (h.wallBounce && !ko && !wasDizzy) {
    d.st = 'air_hit'; d.t = 0; d.air = true; d.vx = dir * 4.3; d.vy = 2.6; d.wb = 1; d.push = 0; d.juggle++;
  } else if (d.air || h.launch || wasDizzy || (ko && !matchPoint)) {
    let lx, ly;
    if (h.launch) [lx, ly] = h.launch; else if (d.air) { lx = kb * 0.4 + 0.4; ly = 4.6; } else { lx = 2.0; ly = 4.4; }
    ly = Math.max(2.6, ly - 0.45 * d.juggle);
    d.st = 'air_hit'; d.t = 0; d.air = true; d.vx = lx * dir; d.vy = ly; d.push = 0; d.juggle++;
  } else if (matchPoint) {
    d.st = 'dizzy'; d.t = 0; d.vx = 0; d.push = kb * dir;
  } else {
    d.st = 'hit'; d.t = 0; d.vx = 0;
    d.push = h.pull ? -dir * 4.2 : h.windPush ? (kb + h.windPush * 0.25) * dir : kb * dir;
    d.stun = Math.max(6, (h.hs || 14) - Math.max(0, d.cHits - 3));
    d.frozen = !!h.freeze;
    d.lowHit = !!h.hb && h.hb[1] + h.hb[3] / 2 < 28;
  }
  if (!proj && !h.ranged && atWall && !d.air) a.push = -kb * dir;
  S.ev.push({ e: 'hit', x: hx, y: hy, i: a.i, heavy: !!h.heavy, n: d.cHits, dmg: d.cDmg, ko, grab: !!h.grab });
}

function resolveHits(S) {
  const F = S.F, hits = [];
  for (let i = 0; i < 2; i++) {
    const a = F[i], d = F[1 - i];
    if (a.hitDone || a.hidden || !canBeHit(d)) continue;
    if (a.st === 'atk' && a.rt < 0) {
      const m = mv(a);
      if (!m.hb || a.t < m.su || a.t >= m.su + m.ac) continue;
      if (m.grab && !throwable(d)) continue;
      if (overlap(hitRect(a, m), hurtRect(d))) hits.push([a, d, m, 'atk']);
    } else if (a.st === 'drive' && a.t >= 12 && a.t < 17) {
      const m = { hb: [6, 18, 30, 36], dmg: 12, kb: 2.2, hs: 38, bs: 22, drive: 1, noMeter: 1, heavy: 1 };
      if (overlap(hitRect(a, m), hurtRect(d))) hits.push([a, d, m, 'drive']);
    } else if (a.st === 'ultra_try' && a.t >= 8 && a.t < 16) {
      const m = { hb: [4, 12, 32, 44], dmg: 26, kb: 2.6, bs: 18, chip: 5, noMeter: 1, heavy: 1 };
      if (overlap(hitRect(a, m), hurtRect(d))) hits.push([a, d, m, 'ultra']);
    }
  }
  if (hits.length === 2 && hits.every((h) => h[3] === 'ultra')) { // дві Ультри в один кадр — розрив
    for (const [a] of hits) { a.hitDone = true; a.push = -a.face * 2.4; }
    S.ev.push({ e: 'clash', x: (F[0].x + F[1].x) / 2, y: 36 });
    hits.length = 0;
  }
  hits.sort((p, q) => (q[3] === 'ultra') - (p[3] === 'ultra')); // Ультра першою, незалежно від номера гравця
  for (const [a, d, m, kind] of hits) {
    if (NO_HIT.includes(a.st) || NO_HIT.includes(d.st)) continue; // сцена вже почалася: зустрічний удар не рахується
    if (kind === 'ultra') {
      a.hitDone = true; a.con = true;
      if (NEUTRAL.includes(d.st) && !d.air && d.prev & 128) { d.st = 'block'; d.bc = !!(d.prev & 2); }
      const blocking = (d.st === 'block' || d.st === 'bstun');
      if (blocking || d.st === 'dizzy') {
        applyHit(S, a, d, { ...m, dmg: d.st === 'dizzy' ? 26 : 12 }, false, 0);
      } else {
        beginUltraScene(S, a, d);
      }
      continue;
    }
    applyHit(S, a, d, m, false, 0);
  }

  // снаряди (S-8: delay дає 6 тіків замаху перед польотом і хітбоксом предметів арени)
  for (const p of S.pr) {
    if (p.delay > 0) { p.delay--; continue; }
    p.x += p.vx; p.t++;
    if (p.vy != null) {
      p.y += p.vy;
      p.vy -= .22;
      if (p.y < 5) {
        p.dead = true;
        if (p.prop) S.ev.push({ e: 'prop_hit', k: p.k, x: p.x, y: 8, dir: Math.sign(p.vx) || 1 });
      }
    }
  }
  const pr = S.pr;
  for (let i = 0; i < pr.length; i++) for (let j = i + 1; j < pr.length; j++) {
    if (!pr[i].delay && !pr[j].delay && !(pr[i].prop && pr[i].t === 0) && !(pr[j].prop && pr[j].t === 0) && pr[i].o !== pr[j].o && !pr[i].dead && !pr[j].dead && overlap(projRect(pr[i]), projRect(pr[j]))) {
      pr[i].dead = pr[j].dead = true;
      S.ev.push({ e: 'clash', x: (pr[i].x + pr[j].x) / 2, y: 30 });
    }
  }
  for (const p of pr) {
    if (p.dead || p.delay > 0 || (p.prop && p.t === 0)) continue;
    const d = F[1 - p.o];
    if (canBeHit(d) && overlap(projRect(p), hurtRect(d))) {
      const hit = p.prop ? (arenaProps(ARENAS[S.arena])[p.idx]?.hit ?? ARENA_HIT) : (p.hit || CHARS[F[p.o].ch].moves[p.mv].proj);
      applyHit(S, F[p.o], d, hit, true, p.vx > 0 ? 1 : -1);
      if (p.prop) S.ev.push({ e: 'prop_hit', k: p.k, x: d.x, y: Math.max(16, p.y), dir: Math.sign(p.vx) || 1 });
      p.dead = true;
    } else if (p.x < -20 || p.x > STAGE_W + 20 || p.t > 200) p.dead = true;
  }
  S.pr = pr.filter((p) => !p.dead);
}

function collapse(f) {
  f.st = 'air_hit'; f.t = 0; f.air = true; f.y = 0; f.vy = 2.4; f.vx = -f.face * 1.1; f.push = 0;
  f.juggle = JUGGLE_MAX; f.mv = null; f.hidden = false;
}

function useProps(S, ins) {
  const items = arenaProps(ARENAS[S.arena]);
  const candidates = S.F.map((f, i) => {
    if (!(ins[i] & ~f.prev & BTN.USE) || f.stop || f.air || !NEUTRAL.includes(f.st) || (ins[i] & BTN.B)) return -1;
    let best = -1, bestDist = PROP_RANGE + 1;
    for (let j = 0; j < items.length; j++) {
      if (!S.props[j]) continue;
      const dist = Math.abs(f.x - items[j].x);
      if (dist <= PROP_RANGE && dist < bestDist) { best = j; bestDist = dist; }
    }
    return best;
  });
  for (const f of S.F) {
    const j = candidates[f.i];
    if (j < 0) continue;
    const item = items[j];
    const other = S.F[1 - f.i];
    if (j === candidates[other.i] && Math.abs(f.x - item.x) >= Math.abs(other.x - item.x)) continue;
    const dir = Math.sign(other.x - f.x) || f.face;
    S.props[j] = false;
    S.pr.push({ prop: true, k: item.kind, idx: j, o: f.i, x: f.x + 9 * dir, y: item.y ?? 32,
      vx: item.speed * dir, vy: item.arc ? 3.3 : null, t: 0, delay: 6 });
    f.stop = 9;
    S.ev.push({ e: 'prop', i: f.i, k: item.kind, x: f.x, y: 26 });
  }
}

// Спільний крок бою: ввід → стани → фізика → зіткнення → удари → розворот.
function simFight(S, ins) {
  const F = S.F;
  if (S.ph === 'fight') useProps(S, ins);
  for (let i = 0; i < 2; i++) readInput(S, F[i], ins[i]);
  // Обидва бійці ухвалюють рішення за знімком суперника на початок кадру,
  // тож порядок оновлення не дає переваги жодному гравцеві.
  const snap = F.map((f) => ({ x: f.x, st: f.st, air: f.air, hidden: f.hidden, inv: f.inv }));
  const live = [F[0].stop <= 0, F[1].stop <= 0];
  for (let i = 0; i < 2; i++) { if (live[i]) act(S, F[i], snap[1 - i], ins[i]); else F[i].stop--; }
  resolveGrabs(S);
  for (let i = 0; i < 2; i++) if (live[i]) { physics(S, F[i]); F[i].t++; }
  resolvePush(S, snap);
  resolveHits(S);
  for (let i = 0; i < 2; i++) {
    const f = F[i], o = F[1 - i];
    if ((NEUTRAL.includes(f.st) || f.st === 'block') && o.x !== f.x && !o.hidden) f.face = o.x > f.x ? 1 : -1;
  }
}

function endRound(S, winner, timeout) {
  S.ph = 'roundEnd'; S.pt = 0; S.win = winner; S.to = !!timeout;
  if (winner >= 0) S.wins[winner]++;
  for (const f of S.F) { if (f.st === 'dizzy') collapse(f); f.hitDone = true; f.buf = null; } // після гонга удари не влучають
  S.pr = []; // снаряди, що ще летять, не мають бити після кінця раунду
  S.ev.push({ e: timeout ? 'timeout' : 'ko', w: winner });
}

function startRound(S) {
  const prevMeters = S.F ? S.F.map((f) => Math.min(METER_MAX, f.meter || 0)) : [0, 0];
  S.F = S.sel.map((slot, i) => newFighter(ROSTER[slot.c].ch, i));
  S.F.forEach((f, i) => { f.meter = prevMeters[i]; });
  S.pr = []; S.timer = ROUND_TIME; S.ph = 'intro'; S.pt = 0; S.win = -1; S.to = false;
  S.fin = { by: -1, t: 0, hit: false, done: false };
  S.props = arenaProps(ARENAS[S.arena]).map(() => true);
}

function stepSelect(S, ins) {
  if (ARENAS.length > 1 && !S.sel[0].ok && (ins[0] & ~S.prev[0] & BTN.USE)) {
    S.arena = (S.arena + 1) % ARENAS.length;
    S.ev.push({ e: 'ui_move' });
  }
  for (let i = 0; i < 2; i++) {
    const p = ins[i] & ~S.prev[i], s = S.sel[i];
    if (!s.ok) {
      const dir = Number(!!(p & BTN.R)) - Number(!!(p & BTN.L));
      if (dir) {
        s.c = (s.c + dir + ROSTER.length) % ROSTER.length;
        S.ev.push({ e: 'ui_move' });
      }
      if (p & 80) { s.ok = true; S.ev.push({ e: 'ui_ok' }); }
    } else if (p & 32 && S.pt < 20) { s.ok = false; S.ev.push({ e: 'ui_move' }); }
  }
  if (S.training && S.sel[0].ok) {
    S.sel[1].ok = true;
    resetTraining(S, S.training.fatality);
    return;
  }
  if (S.sel[0].ok && S.sel[1].ok) {
    if (++S.pt >= 50) { S.wins = [0, 0]; S.round = 1; startRound(S); }
  } else S.pt = 0;
}

export function step(S, in0, in1) {
  S.ev = [];
  const ins = [in0 & INPUT_MASK, in1 & INPUT_MASK];
  switch (S.ph) {
    case 'select': stepSelect(S, ins); break;
    case 'intro':
      if (S.pt === 0) S.ev.push({ e: 'round', n: S.round });
      if (S.pt === INTRO_FIGHT) S.ev.push({ e: 'fight' });
      for (let i = 0; i < 2; i++) { S.F[i].prev = ins[i]; S.F[i].t++; }
      if (++S.pt >= INTRO_LEN) { S.ph = 'fight'; S.pt = 0; }
      break;
    case 'fight': {
      simFight(S, ins);
      const [a, b] = S.F;
      if (S.training && !S.training.fatality) {
        if (a.hp <= 0) a.hp = 1;
        if (b.hp <= 0) b.hp = 1;
      }
      if (a.hp <= 0 || b.hp <= 0) {
        if (a.hp <= 0 && b.hp <= 0) endRound(S, -1, false);
        else {
          const w = a.hp <= 0 ? 1 : 0;
          if (S.wins[w] + 1 >= WINS_NEEDED) {
            S.ph = 'finish'; S.pt = 0; S.fin = { by: w, t: 0, hit: false, done: false };
            S.pr = S.pr.filter((p) => p.o === w); // снаряд переможеного вже не може влучити в переможця
            S.ev.push({ e: 'finish', w });
          } else endRound(S, w, false);
        }
      } else if (S.training) {
        const calm = [a, b].every((f) => (NEUTRAL.includes(f.st) || f.st === 'block') && !f.air);
        if (calm) {
          if (++S.training.healDelay >= 65) {
            if (S.training.autoHeal) {
              a.hp = 100;
              b.hp = S.training.fatality ? 1 : 100;
              a.cHits = 0; a.cDmg = 0; b.cHits = 0; b.cDmg = 0;
            }
            if (S.training.regenMeter) { a.meter = METER_MAX; b.meter = METER_MAX; }
            S.training.healDelay = 65;
          }
        } else {
          S.training.healDelay = 0;
        }
      } else if (!/^(grab|ultra)_(att|vic)$/.test(a.st) && --S.timer <= 0) {
        endRound(S, a.hp === b.hp ? -1 : a.hp > b.hp ? 0 : 1, true);
      }
      break;
    }
    case 'finish': {
      const w = S.fin.by, l = S.F[1 - w];
      const winner = S.F[w];
      const pressed = ins[w] & ~winner.prev;
      const variant = pressed & BTN.FIN_H ? 1 : pressed & BTN.FIN_J ? 2 : pressed & BTN.H ? 0 : -1;
      if (variant >= 0) {
        beginFinisher(S, w, variant);
        break;
      }
      simFight(S, [w === 0 ? ins[0] : 0, w === 1 ? ins[1] : 0]);
      if (S.ph !== 'finish') break; // почалося добивання
      if (S.fin.hit) { endRound(S, w, false); break; }
      if (!S.training && l.st === 'dizzy' && ++S.pt > FINISH_TIME) { collapse(l); S.fin.hit = true; endRound(S, w, false); }
      break;
    }
    case 'finisher': {
      const w = S.fin.by, a = S.F[w], d = S.F[1 - w], fin = FINISHERS[a.ch][S.fin.variant];
      S.fin.t++; a.t++; d.t++;
      if (S.fin.t === fin.gone) d.st = 'gone';
      if (S.fin.t >= fin.len) {
        S.fin.done = true; S.wins[w]++; S.win = w; a.st = 'win'; a.t = 0;
        S.ph = 'matchEnd'; S.pt = 0;
        S.ev.push({ e: 'match', w });
      }
      break;
    }
    case 'roundEnd': {
      simFight(S, [0, 0]);
      S.pt++;
      for (const f of S.F) {
        if (S.pt >= 40 && f.i === S.win && NEUTRAL.includes(f.st)) { f.st = 'win'; f.t = 0; f.vx = 0; }
      }
      if (S.pt >= 190) {
        if (S.wins[0] >= WINS_NEEDED || S.wins[1] >= WINS_NEEDED) { S.ph = 'matchEnd'; S.pt = 0; S.ev.push({ e: 'match', w: S.win }); }
        else { S.round++; startRound(S); }
      }
      break;
    }
    case 'matchEnd': {
      S.pt++;
      if (S.win >= 0 && S.F[S.win].st === 'win') S.F[S.win].t++;
      const p = (ins[0] & ~S.prev[0]) | (ins[1] & ~S.prev[1]);
      if (S.training && S.pt > 60 && (p & BTN.P)) {
        resetTraining(S, S.training.fatality);
        S.ev.push({ e: 'ui_ok' });
        break;
      }
      if (S.pt > 100 && p & 16) {
        S.arena = ARENAS.length > 1 ? (S.arena + 1) % ARENAS.length : 0;
        S.ph = 'select'; S.pt = 0; S.F = null; S.pr = []; S.sel[0].ok = false; S.sel[1].ok = false;
        S.ev.push({ e: 'ui_ok' });
      }
      break;
    }
    default: break;
  }
  S.prev = ins;
  S.f++;
}
