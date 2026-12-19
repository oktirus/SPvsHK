import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { step, BTN, hashState, MAX_X } from '../public/js/sim/core.js';
import { CHARS, ROSTER, FINISHERS } from '../public/js/sim/data.js';
import { makeAI } from '../public/js/ai.js';
import { fightSession, runSeq, bits } from './helpers.js';

test('ROSTER і портрети мають 4 унікальних героїв (Супермен, Хенкок, Супергьорл, Мері Ембрі)', () => {
  assert.equal(CHARS.length, 4);
  assert.equal(ROSTER.length, 4);
  assert.equal(FINISHERS.length, 4);
  assert.deepEqual(CHARS.map((c) => c.id), ['superman', 'hancock', 'supergirl', 'mary']);
  for (let ch = 0; ch < 4; ch++) assert.equal(FINISHERS[ch].length, 3);
  const png = fs.readFileSync('public/sprites/portraits.png');
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
  assert.equal(w, 1024);
  assert.equal(h, 256);
});

test('Супергьорл (ch=2): Ураганний подих відкидає хвилею, Космічний крос-ап міняє бік, Паріння 1 раз за стрибок', () => {
  const S = fightSession(2, 1);
  S.F[0].x = 200; S.F[1].x = 260;
  const xBeforeWind = S.F[1].x;
  runSeq(S, [['D', 2], ['DF', 2], ['FK', 2], ['', 32]]);
  assert.ok(S.F[1].hp < 100 && S.F[1].x > xBeforeWind + 12, 'Ураганний подих має пошкодити та сильно відкинути суперника');

  // Космічний крос-ап перестрибує за спину ворога
  S.F[0].x = 240; S.F[1].x = 290; S.F[1].hp = 100; S.F[1].st = 'stand';
  runSeq(S, [['D', 2], ['DB', 2], ['BP', 2], ['', 35]]);
  assert.ok(S.F[0].x > S.F[1].x, 'Космічний крос-ап має перемістити Супергьорл за спину ворога');
  assert.ok(S.F[1].hp < 100, 'Крос-ап має завдати удару після зміни боку');

  // Криптоніанське паріння: один раз за стрибок + скидання після приземлення
  const S2 = fightSession(2, 0);
  runSeq(S2, [['UF', 2], ['', 6], ['D', 2], ['', 2], ['D', 2], ['DK', 2]]);
  assert.equal(S2.F[0].mv, 'sg_hover');
  assert.equal(S2.F[0].hoverUsed, true);
  // Чекаємо приземлення — hoverUsed має обнулитися
  for (let i = 0; i < 60 && S2.F[0].air; i++) step(S2, 0, 0);
  step(S2, 0, 0);
  assert.equal(S2.F[0].hoverUsed, false);
});

test('Мері Ембрі (ch=3): Гнів безсмертної контрударом карає атаку, Удар крізь стіну відбиває від кута, Вихор притягує', () => {
  // 1) Контрудар (parry -> m_parry_atk)
  const S = fightSession(3, 0);
  S.F[0].x = 260; S.F[1].x = 282;
  let parryEv = false;
  for (let f = 0; f < 40; f++) {
    let b0 = 0, b1 = 0;
    if (f === 0 || f === 1) b0 = BTN.D;
    if (f === 2 || f === 3) b0 = BTN.D | BTN.L;
    if (f === 4 || f === 5) b0 = BTN.L | BTN.K; // DB+K = m_parry (su: 3, parry [3, 23])
    if (f === 8 || f === 9) b1 = BTN.P; // Супермен б'є прямо у вікно паррі
    step(S, b0, b1);
    if (S.ev.some((e) => e.e === 'parry')) parryEv = true;
  }
  assert.ok(parryEv, 'Має спрацювати подія парирування');
  assert.ok(S.F[1].hp < 100 && S.F[0].hp === 100, 'Контрудар Мері має не пропустити шкоду і вдарити суперника');

  // 2) Удар крізь стіну відскакує ворога від стіни арени
  const Sw = fightSession(3, 1);
  Sw.F[0].x = MAX_X - 42; Sw.F[1].x = MAX_X - 18;
  let wbEv = false;
  runSeq(Sw, [['B', 2], ['F', 2], ['FP', 2], ['', 50]], 0, (s) => {
    if (s.ev.some((e) => e.e === 'wall_bounce')) wbEv = true;
  });
  assert.ok(wbEv, 'Удар крізь стіну біля краю арени має викликати wall_bounce');
  assert.ok(Sw.F[1].hp <= 88, 'Удар крізь стіну має завдати шкоди');

  // 3) Вихор тиску притягує дальнього ворога до Мері
  const Sp = fightSession(3, 1);
  Sp.F[0].x = 180; Sp.F[1].x = 290;
  const distBefore = Sp.F[1].x - Sp.F[0].x;
  runSeq(Sp, [['D', 2], ['DF', 2], ['FK', 2], ['', 45]]);
  assert.ok(Sp.F[1].hp < 100 && Sp.F[1].x - Sp.F[0].x < distBefore - 10, 'Вихор тиску має притягти ворога ближче');
});

test('Спецзахвати (U) та Ультра-атаки (K+H) для Супергьорл і Мері Ембрі повністю детерміновані', () => {
  for (const ch of [2, 3]) {
    const a = fightSession(ch, 1 - (ch % 2));
    const b = fightSession(ch, 1 - (ch % 2));
    for (const s of [a, b]) { s.F[0].x = 240; s.F[1].x = 264; s.F[0].meter = 500; }

    // 1) MK спецзахват на U -> 14 HP
    for (const s of [a, b]) {
      step(s, BTN.GRAB, BTN.B);
      for (let t = 0; t < 55; t++) step(s, 0, 0);
    }
    assert.equal(a.F[1].hp, 86, `ch=${ch} MK-захват має зняти 14 HP`);
    assert.equal(hashState(a), hashState(b), `ch=${ch} захват має бути детермінованим`);
    if (ch === 2) assert.ok(a.F[0].x > a.F[1].x, 'Карусель Супергьорл має міняти сторони');

    // 2) Ультра на K+H -> 26 HP (скидаємо положення та бік перед Ультрою)
    for (const s of [a, b]) {
      s.F[0].st = 'stand'; s.F[0].mv = null; s.F[0].rt = -1; s.F[0].face = 1;
      s.F[1].st = 'stand'; s.F[1].air = false; s.F[1].y = 0; s.F[1].face = -1;
      s.F[0].x = 240; s.F[1].x = 266; s.F[0].meter = 500;
      step(s, BTN.K | BTN.H, 0);
      for (let t = 0; t < 75; t++) step(s, 0, 0);
    }
    assert.equal(a.F[1].hp, 60, `ch=${ch} Ультра має зняти ще 26 HP`);
    assert.equal(hashState(a), hashState(b), `ch=${ch} Ультра має бути детермінованою`);
  }
});

test('Бій AI: Супергьорл проти Мері Ембрі завершується без помилок і детермінований', () => {
  const runMatch = () => {
    const S = fightSession(2, 3);
    const ai0 = makeAI(0, 777, 1);
    const ai1 = makeAI(1, 888, 1);
    let f = 0;
    while (S.ph !== 'matchEnd' && f++ < 9000) step(S, ai0(S), ai1(S));
    return { ph: S.ph, win: S.win, hash: hashState(S) };
  };
  const r1 = runMatch();
  const r2 = runMatch();
  assert.equal(r1.ph, 'matchEnd');
  assert.ok(r1.win === 0 || r1.win === 1);
  assert.equal(r1.hash, r2.hash);
});
