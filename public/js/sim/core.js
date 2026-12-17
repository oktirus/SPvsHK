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

const GRAV = 0.42, PUSH_DECAY = 0.78, MAX_SEP = VIEW_W - 44, JUGGLE_MAX = 5;
const NO_HIT = ['down', 'getup', 'ko', 'gone', 'fin_att', 'fin_vic', 'win', 'grab_att', 'grab_vic'];
const NO_PUSH = ['down', 'ko', 'gone', 'fin_att', 'fin_vic', 'grab_att', 'grab_vic'];
const NEUTRAL = ['stand', 'walk', 'crouch'];

const mv = (f) => CHARS[f.ch].moves[f.mv];

function newFighter(ch, i) {
  return {
    i, ch, x: STAGE_W / 2 + (i ? 55 : -55), y: 0, vx: 0, vy: 0, push: 0, face: i ? -1 : 1, hp: 100,
    st: 'stand', t: 0, air: false, mv: null, con: false, hitDone: false, rt: -1, armorUsed: false,
    stun: 0, stop: 0, inv: 0, juggle: 0, cHits: 0, cDmg: 0, bc: false, lowHit: false, frozen: false, hidden: false,
    prev: 255, ev: [], buf: null, dash: 0, dd: 0,
  };
}

export function newSession() {
  return {
    f: 0, ph: 'select', pt: 0,
    sel: [{ c: 0, ok: false }, { c: 1, ok: false }], prev: [255, 255],
    F: null, pr: [], arena: 0, props: [], round: 1, wins: [0, 0], timer: ROUND_TIME, win: -1, to: false,
    fin: { by: -1, t: 0, hit: false, done: false },
    ev: [],
  };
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
  const btn = pressed & BTN.GRAB ? 'GRAB' : pressed & 64 ? 'H' : pressed & 32 ? 'K' : pressed & 16 ? 'P' : null;
  if (btn) f.buf = { b: btn, m: motionOf(f, now), t: 8 };
  else if (f.buf && f.stop <= 0 && --f.buf.t <= 0) f.buf = null;
  f.prev = inp;
}

// ---------- стани ----------
function startMove(S, f, id) {
  const m = CHARS[f.ch].moves[id];
  f.st = 'atk'; f.mv = id; f.t = 0; f.con = false; f.hitDone = false; f.rt = -1; f.armorUsed = false; f.buf = null;
  if (!f.air) f.vx = 0;
  S.ev.push({ e: 'move', i: f.i, id, sp: !!m.sp });
}

function toNeutral(f) {
  f.st = 'stand'; f.mv = null; f.t = 0; f.vx = 0; f.hidden = false; f.rt = -1;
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

function grabDmg(S, f, o, dmg, heavy, hitNum, totalDmgSoFar, finalBlow) {
  const take = finalBlow ? dmg : Math.min(Math.max(0, o.hp - 1), dmg);
  o.hp = Math.max(0, o.hp - take);
  o.cHits = hitNum;
  o.cDmg = totalDmgSoFar;
  S.ev.push({
    e: 'hit', x: o.x - f.face * 4, y: o.y + 34, i: f.i,
    heavy, n: hitNum, dmg: totalDmgSoFar, ko: o.hp <= 0, grab: true,
  });
}

function stepGrabScene(S, f, o, inp) {
  const t = f.t;
  if (f.ch === 0) {
    // Супермен 2025 («Криптонський прес»): підйом у повітря -> удар -> лазер впритул -> розгром об бетон.
    if (t <= 15) {
      o.x = f.x + f.face * 17;
      o.y = Math.round((t * 26) / 15);
    } else if (t === 16) {
      o.x = f.x + f.face * 17; o.y = 26;
      grabDmg(S, f, o, 4, false, 1, 4, false);
    } else if (t <= 37) {
      o.x = f.x + f.face * 18; o.y = 27;
      if (t === 24) S.ev.push({ e: 'beam', i: f.i, k: 'heat' });
      if (t === 34) grabDmg(S, f, o, 4, true, 2, 8, false);
    } else if (t <= 49) {
      f.y = t < 44 ? (t - 38) * 2 : (49 - t) * 2;
      o.x = f.x + f.face * 20;
      o.y = Math.max(0, 27 - Math.round(((t - 38) * 27) / 11));
    } else if (t === 50) {
      f.y = 0; o.y = 0; o.x = f.x + f.face * 20;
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
    // Хенкок 4 («Вулична розправа»): притягування -> два коліна -> дворучний молот об дах.
    if (t <= 13) {
      o.x = f.x + f.face * 16; o.y = 0;
    } else if (t === 14) {
      o.x = f.x + f.face * 16; o.y = 0;
      grabDmg(S, f, o, 4, false, 1, 4, false);
    } else if (t <= 29) {
      o.x = f.x + f.face * 17;
      o.y = Math.round(((t - 14) * 14) / 15);
    } else if (t === 30) {
      o.x = f.x + f.face * 17; o.y = 14;
      grabDmg(S, f, o, 4, true, 2, 8, false);
    } else if (t <= 47) {
      o.x = f.x + f.face * 19;
      o.y = Math.max(0, 14 - Math.max(0, t - 38));
    } else if (t === 48) {
      o.y = 0; o.x = f.x + f.face * 20;
      S.ev.push({ e: 'slam', i: f.i });
      grabDmg(S, f, o, 6, true, 3, 14, true);
      const matchPoint = o.hp <= 0 && S.ph === 'fight' && S.wins[f.i] + 1 >= WINS_NEEDED && f.hp > 0;
      o.inv = 0;
      if (matchPoint) {
        o.st = 'dizzy'; o.t = 0; o.vx = 0; o.push = f.face * 2.4;
      } else {
        o.st = 'air_hit'; o.t = 0; o.air = true; o.y = 2; o.vx = f.face * 2.7; o.vy = 4.4; o.juggle = 1;
      }
    }
    if (t >= 60) { f.inv = 0; toNeutral(f); ground(S, f, o, inp); }
  }
}

// Спроба виконати буферизовану команду. cur — поточний прийом (контекст скасування) або null.
function tryCommand(S, f, o, inp, cur) {
  const b = f.buf; if (!b) return false;
  if (b.b === 'GRAB') {
    if (cur || f.air) return false;
    const realO = S.F[1 - f.i];
    const oppCrouching = realO.st === 'crouch'
      || ((realO.st === 'block' || realO.st === 'bstun') && realO.bc)
      || (realO.st === 'atk' && mv(realO).crouch);
    const grabBox = [f.face > 0 ? f.x + 2 : f.x - 32, f.y + 8, 30, 44];
    if (!oppCrouching && realO.st !== 'grab_att' && realO.st !== 'grab_vic' && throwable(o) && overlap(grabBox, hurtRect(realO))) {
      // Симетричний розрив (throw tech), якщо обидва натиснули захват на одному тіку
      if (realO.buf?.b === 'GRAB' && ['stand', 'walk', 'crouch', 'block'].includes(realO.st)) {
        f.buf = null; realO.buf = null;
        f.push = -f.face * 2.4; realO.push = -realO.face * 2.4;
        toNeutral(f); toNeutral(realO);
        S.ev.push({ e: 'clash', x: (f.x + realO.x) / 2, y: 36 });
        return true;
      }
      beginGrabScene(S, f, realO);
      return true;
    }
    f.st = 'grab_try'; f.t = 0; f.vx = f.face * 0.9; f.buf = null;
    S.ev.push({ e: 'move', i: f.i, id: CHARS[f.ch].throw, sp: false });
    return true;
  }
  const C = CHARS[f.ch];
  if (!cur || cur.sc) {
    for (const sp of C.specials) {
      if (sp.btn !== b.b || !!sp.air !== f.air) continue;
      if (sp.hold ? !(inp & 2) : !b.m.endsWith(sp.motion)) continue;
      if (C.moves[sp.mv].proj && S.pr.some((p) => p.o === f.i)) continue;
      startMove(S, f, sp.mv); return true;
    }
  }
  if (cur) {
    const nx = cur.chain && cur.chain[b.b];
    if (nx) { startMove(S, f, nx); return true; }
    return false;
  }
  if (f.air) { startMove(S, f, C.airN[b.b]); return true; }
  const fwd = inp & (f.face > 0 ? 8 : 4);
  if (b.b === 'H' && fwd && Math.abs(o.x - f.x) < 31 && throwable(o)) { startMove(S, f, C.throw); return true; }
  startMove(S, f, inp & 2 ? C.crouch[b.b] : C.stand[b.b]);
  return true;
}

function ground(S, f, o, inp) {
  const C = CHARS[f.ch];
  if (tryCommand(S, f, o, inp, null)) return;
  if (inp & 128) { if (f.st !== 'block') f.t = 0; f.st = 'block'; f.bc = !!(inp & 2); f.vx = 0; return; }
  if (f.dash) {
    f.st = 'dash'; f.t = 0; f.dd = f.dash * f.face; // 1 — уперед, -1 — назад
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

function act(S, f, o, inp) {
  const C = CHARS[f.ch];
  if (f.inv > 0) f.inv--;
  switch (f.st) {
    case 'stand': case 'walk': case 'crouch': ground(S, f, o, inp); break;
    case 'block':
      if (inp & 128) { f.bc = !!(inp & 2); f.vx = 0; f.buf = null; } else { f.st = 'stand'; f.t = 0; ground(S, f, o, inp); }
      break;
    case 'dash': {
      const len = f.dd > 0 ? 16 : 18;
      f.vx = f.t < 10 ? f.dd * f.face * C.dashV * (f.dd > 0 ? 1 : 0.9) : 0;
      if (f.dd > 0 && f.t >= 5 && tryCommand(S, f, o, inp, null)) break;
      if (f.t >= len) { f.st = 'stand'; f.t = 0; f.vx = 0; ground(S, f, o, inp); }
      break;
    }
    case 'jump': tryCommand(S, f, o, inp, null); break;
    case 'atk': {
      const m = mv(f), t = f.t;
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
      if (m.a === 'heat' && t === m.su) {
        S.ev.push({ e: 'beam', i: f.i, k: 'heat' });
      }
      if (m.proj && t === m.proj.f) {
        S.pr.push({ o: f.i, k: m.proj.k, x: f.x + f.face * 14, y: m.proj.y, vx: m.proj.vx * f.face, t: 0, mv: f.mv });
        S.ev.push({ e: 'proj', i: f.i, k: m.proj.k });
      }
      if (f.con && f.buf && !m.air && t >= m.su && (m.chain || m.sc)) tryCommand(S, f, o, inp, m);
      break;
    }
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
  f.y = 0; f.vy = 0; f.air = false;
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
  const clamp = (f) => { f.x = Math.min(MAX_X, Math.max(MIN_X, f.x)); };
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
  // броня: поглинає один не смертельний удар без оглушення
  if (d.st === 'atk' && lvl !== 'u') {
    const dm = mv(d);
    if (dm.armor && !d.armorUsed && d.t >= dm.armor[0] && d.t < dm.armor[1] && d.hp - h.dmg > 0) {
      d.armorUsed = true; d.hp -= h.dmg; d.stop = Math.max(d.stop, 6); if (!proj && !h.ranged) a.stop = Math.max(a.stop, 6);
      S.ev.push({ e: 'armor', x: hx, y: hy, i: a.i });
      return;
    }
  }
  if (NEUTRAL.includes(d.st) && !d.air && d.prev & 128) { d.st = 'block'; d.bc = !!(d.prev & 2); } // блок затиснуто, але стан ще не оновився
  const blocking = (d.st === 'block' || d.st === 'bstun') && lvl !== 'u' && (d.bc ? lvl !== 'o' : lvl !== 'l');
  const atWall = d.x <= MIN_X + 1 || d.x >= MAX_X - 1;
  if (blocking) {
    d.st = 'bstun'; d.t = 0; d.stun = h.bs || 10; d.push = kb * 0.8 * dir;
    if (h.chip) d.hp = Math.max(1, d.hp - h.chip);
    d.stop = Math.max(d.stop, 4);
    if (!proj && !h.ranged) { a.stop = Math.max(a.stop, 4); if (atWall) a.push = -kb * 0.8 * dir; }
    S.ev.push({ e: 'block', x: hx, y: hy, i: a.i });
    return;
  }
  const wasDizzy = d.st === 'dizzy';
  d.cHits++;
  const dmg = Math.max(1, Math.round(h.dmg * Math.max(0.4, 1 - 0.1 * (d.cHits - 1))));
  d.cDmg += dmg;
  d.hp = Math.max(0, d.hp - dmg);
  const stop = (proj || h.ranged) ? 5 : h.heavy ? 9 : 6;
  d.stop = Math.max(d.stop, stop); if (!proj && !h.ranged) a.stop = Math.max(a.stop, stop);
  const ko = d.hp <= 0;
  const matchPoint = ko && S.ph === 'fight' && S.wins[a.i] + 1 >= WINS_NEEDED && a.hp > 0;
  if (wasDizzy) S.fin.hit = true;
  d.mv = null; d.hidden = false; d.rt = -1; d.buf = null;
  if (d.air || h.launch || wasDizzy || (ko && !matchPoint)) {
    let lx, ly;
    if (h.launch) [lx, ly] = h.launch; else if (d.air) { lx = kb * 0.4 + 0.4; ly = 4.6; } else { lx = 2.0; ly = 4.4; }
    ly = Math.max(2.6, ly - 0.45 * d.juggle);
    d.st = 'air_hit'; d.t = 0; d.air = true; d.vx = lx * dir; d.vy = ly; d.push = 0; d.juggle++;
  } else if (matchPoint) {
    d.st = 'dizzy'; d.t = 0; d.vx = 0; d.push = kb * dir;
  } else {
    d.st = 'hit'; d.t = 0; d.vx = 0; d.push = kb * dir;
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
    if (a.st !== 'atk' || a.hitDone || a.hidden || a.rt >= 0) continue;
    const m = mv(a);
    if (!m.hb || a.t < m.su || a.t >= m.su + m.ac) continue;
    if (!canBeHit(d) || (m.grab && !throwable(d))) continue;
    if (overlap(hitRect(a, m), hurtRect(d))) hits.push([a, d, m]);
  }
  for (const [a, d, m] of hits) applyHit(S, a, d, m, false, 0);

  // снаряди
  for (const p of S.pr) {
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
    if (pr[i].o !== pr[j].o && !pr[i].dead && !pr[j].dead && overlap(projRect(pr[i]), projRect(pr[j]))) {
      pr[i].dead = pr[j].dead = true;
      S.ev.push({ e: 'clash', x: (pr[i].x + pr[j].x) / 2, y: 30 });
    }
  }
  for (const p of pr) {
    if (p.dead) continue;
    const d = F[1 - p.o];
    if (canBeHit(d) && overlap(projRect(p), hurtRect(d))) {
      const hit = p.prop ? (arenaProps(ARENAS[S.arena])[p.idx]?.hit ?? ARENA_HIT) : CHARS[F[p.o].ch].moves[p.mv].proj;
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
      vx: item.speed * dir, vy: item.arc ? 3.3 : null, t: 0 });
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
  S.F = S.sel.map((slot, i) => newFighter(ROSTER[slot.c].ch, i));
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
      } else if (--S.timer <= 0) {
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
      if (l.st === 'dizzy' && ++S.pt > FINISH_TIME) { collapse(l); S.fin.hit = true; endRound(S, w, false); }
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
