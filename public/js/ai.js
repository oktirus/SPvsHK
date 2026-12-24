// Комп'ютерний суперник для режиму «Проти комп'ютера» та демо. Повертає бітову маску вводу на кожен кадр.
// Працює лише локально (в онлайні обидва гравці — люди), тому власний генератор випадковості не впливає на синхронізацію.
import { BTN, DRIVE_COST, EX_COST, ULTRA_COST } from './sim/core.js';
import { ARENAS, PROP_RANGE, arenaProps } from './sim/arenas.js';
import { CHARS } from './sim/data.js';

// skill: 0.35 (легко), 0.60 (середньо), 0.90–1.0 (важко / демо).
export function makeAI(idx, seed = 12345, skill = 1) {
  let s = seed >>> 0;
  const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  let q = [], think = 0, selWait = 40;
  const reactDelay = Math.max(0, Math.round((1 - skill) * 14));
  let threatAge = 0, lastThreatKey = '';

  // сценарій: 'F'/'B' — відносно погляду; розгортаємо в кадри
  const push = (face, seq) => {
    for (const [tok, n] of seq) {
      let b = 0;
      if (tok === 'GRAB') b = BTN.GRAB;
      else if (tok === 'USE') b = BTN.USE;
      else if (tok === 'DRIVE') b = BTN.P | BTN.K;
      else if (tok === 'ULTRA') b = BTN.K | BTN.H;
      else if (tok === 'FIN_J') b = BTN.FIN_J;
      else if (tok === 'FIN_H') b = BTN.FIN_H;
      else {
        for (const c of tok) {
          if (c === 'F') b |= face > 0 ? BTN.R : BTN.L; else if (c === 'B') b |= face > 0 ? BTN.L : BTN.R;
          else if (c === 'U') b |= BTN.U; else if (c === 'D') b |= BTN.D; else if (c === 'P') b |= BTN.P;
          else if (c === 'K') b |= BTN.K; else if (c === 'H') b |= BTN.H; else if (c === 'G') b |= BTN.B;
        }
      }
      for (let i = 0; i < n; i++) q.push(b);
    }
  };

  const MOTION = { DF: [['D', 2], ['DF', 2]], DB: [['D', 2], ['DB', 2]], BF: [['B', 2], ['F', 2]], DD: [['D', 2], ['', 2], ['D', 2]] };
  const special = (face, sp, useEx = false) => {
    const m = MOTION[sp.motion];
    if (!m) return;
    const last = sp.motion[sp.motion.length - 1];
    const exBtn = useEx ? (sp.btn === 'P' ? 'PK' : sp.btn === 'K' ? 'KH' : 'PH') : sp.btn;
    push(face, [...m, [(last === 'D' ? 'D' : last) + exBtn, 2], ['', 6]]);
  };

  return function aiInput(S) {
    if (S.ph === 'select') {
      if (S.sel[idx].ok) return 0;
      if (--selWait > 0) return 0;
      if (selWait === 0) {
        const pick = rnd();
        if (pick < 0.25) return BTN.R;
        if (pick < 0.5) return BTN.L;
        if (pick < 0.75) { push(1, [['F', 1], ['', 2], ['F', 1]]); return q.shift(); }
        return 0;
      }
      if (selWait < -6) return BTN.P;
      return 0;
    }
    if (S.ph === 'matchEnd') { selWait = 40; threatAge = 0; return 0; }
    if (!S.F || (S.ph !== 'fight' && S.ph !== 'finish')) { q = []; threatAge = 0; return 0; }
    if (q.length) return q.shift();
    const me = S.F[idx], op = S.F[1 - idx], C = CHARS[me.ch];
    const face = op.x >= me.x ? 1 : -1, dist = Math.abs(op.x - me.x);
    const free = ['stand', 'walk', 'crouch'].includes(me.st);
    if (!free) { threatAge = 0; return 0; }
    if (think > 0) { think--; return 0; }

    // S-9: випадковий вибір із усіх 3 фаталіті
    if (S.ph === 'finish') {
      if (S.fin.by !== idx || op.st !== 'dizzy') return 0;
      const finTok = ['H', 'FIN_H', 'FIN_J'][Math.floor(rnd() * 3)];
      push(face, [['', 6], [finTok, 2], ['', 20]]);
      return q.shift();
    }

    const r = rnd();
    const opProj = S.pr.find((p) => p.o !== idx && !p.delay && Math.abs(p.x - me.x) < 76 && Math.sign(p.vx) === Math.sign(me.x - p.x));
    const opDrive = op.st === 'drive';
    const opUltra = op.st === 'ultra_try' || op.st === 'ultra_att';
    const opGrab = op.st === 'grab_try';
    const opAtk = op.st === 'atk' && (dist < 76 || (op.mv === 'z_spear' && Math.sign(me.x - op.x) === op.face));
    const threatKey = opUltra ? 'U' : opDrive ? 'D' : opGrab ? 'G' : opProj ? 'P' : opAtk ? `A:${op.mv}` : '';
    if (threatKey) {
      threatAge = threatKey === lastThreatKey ? threatAge + 1 : 1;
      lastThreatKey = threatKey;
    } else {
      threatAge = 0;
      lastThreatKey = '';
    }

    // S-9: захист із реальною затримкою реакції (реагує на Drive, Ультру, захват, снаряди й удари)
    if (threatKey && threatAge >= reactDelay && r < 0.62 * skill) {
      if (opGrab && dist < 44) {
        if (rnd() < 0.55) push(face, [['D', 10]]); // низький профіль уникає захвату
        else push(face, [['U', 2], ['', 20]]);
        return q.shift();
      }
      if (opUltra) {
        if (rnd() < 0.65) push(face, [['G', 18]]);
        else push(face, [['B', 2], ['', 2], ['B', 2], ['', 12]]);
        return q.shift();
      }
      if (opDrive) {
        if (me.meter >= ULTRA_COST && rnd() < 0.45 * skill) push(face, [['ULTRA', 2], ['', 12]]);
        else if (rnd() < 0.55) push(face, [['U', 2], ['', 20]]);
        else push(face, [['G', 14]]);
        return q.shift();
      }
      const low = op.st === 'atk' && CHARS[op.ch].moves[op.mv]?.lvl === 'l';
      const boltIn = S.pr.some((p) => p.o !== idx && p.k === 'quake');
      const beamIn = op.st === 'atk' && (op.mv === 'z_spear' || op.mv === 'm_bolt');
      if (C.id === 'mary' && op.st === 'atk' && dist < 68 && rnd() < 0.42) {
        special(face, C.specials[3], me.meter >= EX_COST && rnd() < 0.35);
      } else if (boltIn && rnd() < 0.55) push(face, [['U', 2], ['', 26]]);
      else if (beamIn && rnd() < 0.45) push(face, [['D', 16]]);
      else push(face, [[low ? 'DG' : 'G', 14]]);
      return q.shift();
    }

    // S-9: покарання Drive / Ультрою після промаху суперника в середній/близькій зоні
    if (op.st === 'atk' && op.rt >= 2 && dist < 96 && r < 0.68 * skill) {
      if (me.meter >= ULTRA_COST && dist < 76 && rnd() < 0.45) {
        push(face, [['ULTRA', 2], ['', 14]]);
        return q.shift();
      }
      if (me.meter >= DRIVE_COST && dist < 86 && rnd() < 0.55) {
        push(face, [['DRIVE', 2], ['', 12]]);
        return q.shift();
      }
    }

    // антиповітряний удар
    if (op.air && op.st !== 'air_hit' && dist < 46 && r < 0.55 * skill) { push(face, [['DH', 2], ['', 26]]); return q.shift(); }
    if (op.st === 'down' || op.st === 'getup') { push(face, dist > 60 ? [['F', 10]] : [['B', 6]]); return q.shift(); }

    // S-9: кинути найближчий доступний об'єкт арени
    if (S.props && dist > 62 && dist < 240 && r < 0.14 * skill) {
      const items = arenaProps(ARENAS[S.arena]);
      const near = items.some((it, j) => S.props[j] && Math.abs(me.x - it.x) <= PROP_RANGE);
      if (near) {
        push(face, [['USE', 2], ['', 12]]);
        return q.shift();
      }
    }

    // S-9: спецзахват впритул проти блокуючого суперника
    if (dist <= 40 && (op.st === 'block' || op.st === 'bstun') && !op.bc && r < 0.48 * skill) {
      push(face, [['GRAB', 2], ['', 14]]);
      return q.shift();
    }

    const canEx = me.meter >= EX_COST && rnd() < (0.38 * skill + (me.meter >= 400 ? 0.35 : 0));

    if (dist > 130) {
      const longSp = C.id === 'mary' ? C.specials[2] : C.specials[0];
      if (r < 0.4) special(face, longSp, canEx);
      else if (r < 0.55) push(face, [['F', 2], ['', 2], ['F', 2], ['', 14]]);
      else if (r < 0.7) push(face, C.id === 'supergirl' ? [['UF', 2], ['', 14], ['D', 2], ['DF', 2], ['FP', 2], ['', 12]] : [['UF', 2], ['', 26], ['K', 2], ['', 12]]);
      else push(face, [['F', 16]]);
    } else if (dist > 42) {
      if (me.meter >= ULTRA_COST && dist < 74 && r < 0.14 * skill) {
        push(face, [['ULTRA', 2], ['', 14]]);
      } else if (me.meter >= DRIVE_COST && dist < 90 && r < 0.18 * skill) {
        push(face, [['DRIVE', 2], ['', 12]]);
      } else if (C.id === 'supergirl') {
        if (r < 0.24) special(face, C.specials[0], canEx);
        else if (r < 0.38 && dist < 96) special(face, C.specials[3], canEx);
        else if (r < 0.52) push(face, [['UF', 2], ['', 12], ['D', 2], ['DF', 2], ['FP', 2], ['', 12]]);
        else if (r < 0.62) push(face, [['G', 10]]);
        else push(face, [['F', 10]]);
      } else if (C.id === 'mary') {
        if (r < 0.20 && dist < 76) special(face, C.specials[1], canEx);
        else if (r < 0.34 && dist < 86) special(face, C.specials[0], canEx);
        else if (r < 0.46) special(face, C.specials[2], canEx);
        else if (r < 0.56) push(face, [['UF', 2], ['', 20], ['DH', 2], ['', 12]]);
        else if (r < 0.64) push(face, [['G', 10]]);
        else push(face, [['F', 10]]);
      } else {
        if (r < 0.18) special(face, C.specials[1], canEx);
        else if (r < 0.3) special(face, C.specials[0], canEx);
        else if (r < 0.42 && C.id === 'hancock') special(face, C.specials[2], canEx);
        else if (dist < 59 && C.id === 'superman' && r < .41) special(face, C.specials[3], canEx);
        else if (r < 0.52) push(face, [['UF', 2], ['', 24], ['K', 2], ['', 12]]);
        else if (r < 0.6) push(face, [['G', 10]]);
        else push(face, [['F', 10]]);
      }
    } else {
      const zo = C.id === 'superman' || C.id === 'supergirl';
      if (r < 0.10 * skill && me.meter >= DRIVE_COST) push(face, [['DRIVE', 2], ['', 12]]);
      else if (r < 0.16 * skill) push(face, [['GRAB', 2], ['', 14]]);
      else if (r < 0.30) push(face, zo ? [['P', 2], ['', 6], ['P', 2], ['', 7], ['K', 2], ['', 9], ['H', 2], ['', 16]] : [['P', 2], ['', 7], ['P', 2], ['', 8], ['H', 2], ['', 18]]);
      else if (r < 0.46) push(face, zo ? [['K', 2], ['', 8], ['K', 2], ['', 9], ['H', 2], ['', 16]] : [['K', 2], ['', 9], ['K', 2], ['', 8], ['H', 2], ['', 18]]);
      else if (r < 0.55) push(face, [['DK', 2], ['D', 16]]);
      else if (r < 0.63) push(face, [['FH', 2], ['F', 12]]);
      else if (r < 0.70) push(face, [['DH', 2], ['', 24]]);
      else if (r < 0.78) {
        const closeSp = C.id === 'supergirl' ? C.specials[4] : C.id === 'mary' ? C.specials[0] : C.specials[zo ? 2 : 3];
        special(face, closeSp, canEx);
      } else if (!zo && r < .85) special(face, C.specials[C.id === 'mary' ? 3 : 4], canEx);
      else if (r < 0.90) push(face, [['G', 12]]);
      else push(face, [['B', 12]]);
    }
    think = 2 + Math.floor(rnd() * 8 + (1 - skill) * 24);
    return q.length ? q.shift() : 0;
  };
}
