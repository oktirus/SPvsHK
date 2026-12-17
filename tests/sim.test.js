import test from 'node:test';
import assert from 'node:assert/strict';
import { newSession, step, hashState, BTN, MIN_X, MAX_X, FINISH_TIME, STAGE_W } from '../public/js/sim/core.js';
import { makeAI } from '../public/js/ai.js';
import { CHARS } from '../public/js/sim/data.js';
import { fightSession, runSeq, bits } from './helpers.js';

test('Фаталіті з будь-якої відстані потребує нового натискання переможця', () => {
  for (const ch of [0, 1]) for (const w of [0, 1]) {
    const s = fightSession(ch, 1-ch);
    const a = s.F[w], d = s.F[1-w];
    s.wins[w] = 1;
    a.x = d.x - a.face*25; d.hp = 1;
    const tick = (win, lose=0) => w ? step(s,lose,win) : step(s,win,lose);
    for (let t=0; t<25 && s.ph === 'fight'; t++) tick(BTN.H);
    assert.equal(s.ph,'finish');
    s.F[0].x = 150; s.F[1].x = 410;
    tick(BTN.H,BTN.H);
    assert.equal(s.ph,'finish');
    tick(0);
    tick(BTN.H);
    assert.equal(s.ph,'finisher');
    assert.equal(s.fin.by,w);
    for (let t=0; t<200; t++) tick(0);
    assert.equal(s.ph,'matchEnd');
    assert.equal(s.wins[w],2);
  }
});

test('↓→K заморожує лише без блоку, кидок Хенкока долає блок лише зблизька', () => {
  const special = (ch, dist, guard) => {
    const s = fightSession(ch, 1-ch);
    s.F[0].x = s.F[1].x - dist;
    runSeq(s,[['D',2],['DF',2],['FK',2],['',22]],guard);
    return s;
  };
  const s = special(0,48,0);
  assert.equal(s.F[1].frozen,true);
  assert.equal(s.F[1].hp,95);
  runSeq(s,[['',45]]);
  assert.equal(s.F[1].frozen,false);
  assert.equal(special(0,48,BTN.B).F[1].hp,100);
  assert.equal(special(1,32,BTN.B).F[1].hp,84);
  assert.equal(special(1,75,BTN.B).F[1].hp,100);
});

test('Надзвуковий політ летить до суперника в обидва боки та карається після блоку', () => {
  for (const i of [0, 1]) {
    const S = fightSession(i, 1-i);
    const a = S.F[i], d = S.F[1-i], dir = a.face;
    d.x = a.x + dir*78;
    const start = a.x;
    const tick = (attack, defense) => i ? step(S, defense, attack) : step(S, attack, defense);
    for (const tok of ['B','B','F','F','FK']) tick(bits(tok,dir), BTN.B);
    assert.equal(a.mv, 'z_comet');
    for (let t=0; t<30 && !a.con; t++) tick(0, BTN.B);
    assert.ok((a.x-start)*dir > 35);
    assert.equal(a.y, 8);
    assert.equal(d.st, 'bstun');
    assert.equal(d.hp, 99);
    for (let t=0; t<30 && d.st === 'bstun'; t++) tick(0, 0);
    assert.equal(d.st, 'stand');
    assert.equal(a.st, 'atk');
  }
});

function lcg(seed) { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }

// Випадковий, але «людський» ввід: кнопки тримаються кілька кадрів.
function randomInputs(seed) {
  const r = lcg(seed); let cur = 0, left = 0;
  return () => {
    if (left-- <= 0) {
      left = 1 + Math.floor(r() * 9); cur = 0;
      if (r() < 0.75) cur |= [BTN.L, BTN.R, BTN.U, BTN.D, BTN.D | BTN.R, BTN.D | BTN.L][Math.floor(r() * 6)];
      if (r() < 0.55) cur |= [BTN.P, BTN.K, BTN.H, BTN.B][Math.floor(r() * 4)];
    }
    return cur;
  };
}

test('детермінованість: однаковий ввід → однаковий хеш на кожному кадрі', () => {
  for (const seed of [1, 7, 42]) {
    const A = newSession(), B = newSession();
    const a0 = randomInputs(seed), a1 = randomInputs(seed + 100), b0 = randomInputs(seed), b1 = randomInputs(seed + 100);
    for (let f = 0; f < 15000; f++) {
      step(A, a0(), a1()); step(B, b0(), b1());
      if (hashState(A) !== hashState(B)) assert.fail(`розбіжність на кадрі ${f}, seed ${seed}`);
    }
    assert.equal(hashState(A), hashState(B));
  }
});

test('інваріанти під випадковим вводом: межі арени, здоров’я, фази', () => {
  const phases = new Set();
  for (const seed of [3, 11, 99, 1234]) {
    const S = newSession(); const i0 = randomInputs(seed), i1 = randomInputs(seed * 7 + 1);
    for (let f = 0; f < 40000; f++) {
      step(S, i0(), i1()); phases.add(S.ph);
      if (!S.F) continue;
      for (const p of S.F) {
        assert.ok(p.x >= MIN_X - 0.001 && p.x <= MAX_X + 0.001, `x поза ареною: ${p.x} (${p.st})`);
        assert.ok(p.y >= 0 && p.y < 200, `y некоректний: ${p.y} (${p.st}/${p.mv})`);
        assert.ok(p.hp >= 0 && p.hp <= 100);
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.vy));
        if (!p.air) assert.equal(p.y, 0, `на землі, але y=${p.y} (${p.st}/${p.mv})`);
      }
      assert.ok(S.pr.length <= 2);
    }
  }
  for (const ph of ['select', 'intro', 'fight', 'roundEnd', 'matchEnd']) assert.ok(phases.has(ph), `фаза ${ph} не трапилась`);
});

test('блок: стоячий блок зупиняє джеб, підсічка пробиває стоячий блок, сидячий блок її тримає', () => {
  let S = fightSession(0, 1); S.F[0].x = 260; S.F[1].x = 282;
  runSeq(S, [['P', 2], ['', 20]], BTN.B);
  assert.equal(S.F[1].hp, 100, 'джеб у блок не має знімати здоров’я');
  S = fightSession(0, 1); S.F[0].x = 260; S.F[1].x = 282;
  runSeq(S, [['DK', 2], ['D', 30]], BTN.B);
  assert.ok(S.F[1].hp < 100, 'підсічка має пробити стоячий блок');
  S = fightSession(0, 1); S.F[0].x = 260; S.F[1].x = 282;
  runSeq(S, [['DK', 2], ['D', 30]], BTN.B | BTN.D);
  assert.equal(S.F[1].hp, 100, 'сидячий блок тримає підсічку');
});

test('оверхед у стрибку пробиває сидячий блок; кидок пробиває будь-який блок', () => {
  let S = fightSession(0, 1); S.F[0].x = 215; S.F[1].x = 282;
  runSeq(S, [['UF', 2], ['', 22], ['K', 2], ['', 30]], BTN.B | BTN.D);
  assert.ok(S.F[1].hp < 100, 'удар у стрибку має пробити сидячий блок');
  S = fightSession(0, 1); S.F[0].x = 260; S.F[1].x = 281;
  runSeq(S, [['FH', 2], ['F', 40]], BTN.B);
  assert.ok(S.F[1].hp <= 100 - 13, 'кидок має пройти крізь блок');
});

test('снаряди та промені: тепловий зір дістає через всю карту і летить над сидячим, хвилю можна перестрибнути', () => {
  for (const [c, dodge] of [[0, BTN.D], [1, BTN.U]]) {
    let S = fightSession(c, 1 - c); S.F[0].x = 40; S.F[1].x = c === 0 ? 500 : 170;
    runSeq(S, [['D', 2], ['DF', 2], ['FP', 2], ['', 70]], 0);
    assert.ok(S.F[1].hp < 100, `${CHARS[c].name}: атака має влучити у стоячого на дистанції`);
    S = fightSession(c, 1 - c); S.F[0].x = 40; S.F[1].x = c === 0 ? 500 : 170;
    let t = 0;
    runSeq(S, [['D', 2], ['DF', 2], ['FP', 2], ['', 70]], () => (c === 0 ? dodge : (++t > 38 && t < 44 ? dodge : 0)));
    assert.equal(S.F[1].hp, 100, `${CHARS[c].name}: від атаки можна ухилитися`);
  }
});

test('раунд і матч: нокаут → наступний раунд → добивання → кінець матчу → реванш', () => {
  const S = fightSession(0, 1);
  S.F[0].x = 260; S.F[1].x = 282; S.F[1].hp = 1;
  runSeq(S, [['P', 2], ['', 30]]);
  assert.equal(S.ph, 'roundEnd'); assert.deepEqual(S.wins, [1, 0]);
  let g = 0; while (S.ph !== 'fight' && g++ < 600) step(S, 0, 0);
  assert.equal(S.round, 2); assert.equal(S.F[1].hp, 100);
  // матч-пойнт: суперник має стати «оглушеним» і чекати добивання
  S.F[0].x = 260; S.F[1].x = 282; S.F[1].hp = 1;
  runSeq(S, [['P', 2], ['', 20]]);
  assert.equal(S.ph, 'finish'); assert.equal(S.F[1].st, 'dizzy');
  step(S, BTN.H, 0);
  assert.equal(S.ph, 'finisher');
  g = 0; while (S.ph === 'finisher' && g++ < 600) step(S, 0, 0);
  assert.equal(S.ph, 'matchEnd'); assert.ok(S.fin.done); assert.deepEqual(S.wins, [2, 0]);
  assert.equal(S.F[1].st, 'gone'); assert.equal(S.F[0].st, 'win');
  for (let i = 0; i < 110; i++) step(S, 0, 0);
  step(S, BTN.P, 0);
  assert.equal(S.ph, 'select'); assert.equal(S.F, null);
});

test('добивання Хенкока (H) і таймаут вікна добивання', () => {
  let S = fightSession(1, 0); S.wins = [1, 0];
  S.F[0].x = 260; S.F[1].x = 283; S.F[1].hp = 1;
  runSeq(S, [['K', 2], ['', 30]]);
  assert.equal(S.ph, 'finish');
  step(S, BTN.H, 0);
  assert.equal(S.ph, 'finisher');
  let g = 0; while (S.ph === 'finisher' && g++ < 600) step(S, 0, 0);
  assert.equal(S.ph, 'matchEnd'); assert.ok(S.fin.done);

  S = fightSession(1, 0); S.wins = [1, 0];
  S.F[0].x = 260; S.F[1].x = 283; S.F[1].hp = 1;
  runSeq(S, [['K', 2], ['', FINISH_TIME + 60]]);
  assert.equal(S.ph, 'roundEnd'); assert.equal(S.fin.done, false); assert.deepEqual(S.wins, [2, 0]);
  g = 0; while (S.ph !== 'matchEnd' && g++ < 600) step(S, 0, 0);
  assert.equal(S.ph, 'matchEnd'); assert.equal(S.F[1].st, 'ko');
});

test('звичайний удар по оглушеному завершує матч без добивання; запуск у повітря теж веде до оглушення', () => {
  const S = fightSession(0, 1); S.wins = [1, 0];
  S.F[0].x = 260; S.F[1].x = 282; S.F[1].hp = 1;
  runSeq(S, [['DH', 2], ['', 2]]); // аперкот підкидає
  let g = 0; while (S.F[1].st !== 'dizzy' && g++ < 300) step(S, 0, 0);
  assert.equal(S.F[1].st, 'dizzy'); assert.equal(S.ph, 'finish');
  S.F[0].x = S.F[1].x - 22;
  runSeq(S, [['P', 2], ['', 12]]);
  assert.equal(S.ph, 'roundEnd');
  g = 0; while (S.ph !== 'matchEnd' && g++ < 600) step(S, 0, 0);
  assert.equal(S.ph, 'matchEnd'); assert.equal(S.fin.done, false);
});

test('час вийшов: перемагає той, у кого більше здоров’я; нічия не дає очок', () => {
  let S = fightSession(0, 1); S.F[1].hp = 50; S.timer = 3;
  for (let i = 0; i < 5; i++) step(S, 0, 0);
  assert.equal(S.ph, 'roundEnd'); assert.ok(S.to); assert.deepEqual(S.wins, [1, 0]);
  S = fightSession(0, 1); S.timer = 3;
  for (let i = 0; i < 5; i++) step(S, 0, 0);
  assert.equal(S.win, -1); assert.deepEqual(S.wins, [0, 0]);
});

test('броня тарана поглинає удар; Зліт невразливий на старті', () => {
  // Хенкок (P1) робить таран крізь джеб Супермена
  let S = fightSession(1, 0); S.F[0].x = 230; S.F[1].x = 290;
  let t = 0;
  runSeq(S, [['B', 2], ['F', 2], ['FH', 2], ['', 60]], () => (++t >= 14 && t < 16 ? BTN.P : 0));
  assert.ok(S.F[1].hp < 100, 'таран має влучити попри зустрічний удар');
  // Зліт Супермена (P1) проходить крізь активний хук Хенкока
  S = fightSession(0, 1); S.F[0].x = 260; S.F[1].x = 284; t = 0;
  runSeq(S, [['', 8], ['D', 2], ['DB', 2], ['BP', 2], ['', 60]], () => (++t < 3 ? BTN.H : 0));
  assert.equal(S.F[0].hp, 100, 'Зліт не має отримати удар на невразливих кадрах');
  assert.ok(S.F[1].hp < 100, 'Зліт має покарати хук');
});

test('ривок подвійним натисканням і стрибок', () => {
  const S = fightSession(0, 1); const x0 = S.F[0].x;
  runSeq(S, [['F', 2], ['', 2], ['F', 2], ['', 3]]);
  assert.equal(S.F[0].st, 'dash');
  runSeq(S, [['', 30]]);
  assert.ok(S.F[0].x > x0 + 25, 'ривок має просунути героя');
  runSeq(S, [['U', 2], ['', 5]]);
  assert.ok(S.F[0].air && S.F[0].y > 10);
  runSeq(S, [['', 60]]);
  assert.equal(S.F[0].y, 0); assert.equal(S.F[0].st, 'stand');
});

test('bits-хелпер', () => { assert.equal(bits('DFP'), BTN.D | BTN.R | BTN.P); assert.equal(bits('B'), BTN.L); assert.equal(bits('G'), BTN.B); });

test('снаряд, що летить, зникає з кінцем раунду; снаряд переможеного — на початку добивання', () => {
  // ↓ → + P для героя, що дивиться ліворуч (Хенкок, гравець 2)
  const bolt = () => { let t = 0; return () => { t++; return t <= 2 ? BTN.D : t <= 4 ? BTN.D | BTN.L : t <= 6 ? BTN.L | BTN.P : 0; }; };
  // матч-пойнт: Супермен добиває джебом, поки хвиля Хенкока ще летить
  const S = fightSession(0, 1); S.wins = [1, 0];
  S.F[0].x = 200; S.F[1].x = 330;
  runSeq(S, [['', 20]], bolt());
  assert.equal(S.pr.length, 1, 'хвиля має летіти');
  S.pr[0].x = 500; S.pr[0].vx = 0.01; // тримаємо снаряд у польоті осторонь
  S.F[1].hp = 1; S.F[0].x = S.F[1].x - 22;
  runSeq(S, [['', 30], ['P', 2], ['', 10]]);
  assert.equal(S.ph, 'finish');
  assert.equal(S.pr.filter((p) => p.o === 1).length, 0, 'снаряди переможеного зникають на початку добивання');
  // час вийшов, поки снаряд у польоті
  const S2 = fightSession(0, 1);
  S2.F[0].x = 200; S2.F[1].x = 330;
  runSeq(S2, [['', 20]], bolt());
  assert.equal(S2.pr.length, 1);
  S2.timer = 2;
  runSeq(S2, [['', 6]]);
  assert.equal(S2.ph, 'roundEnd'); assert.equal(S2.pr.length, 0, 'після кінця раунду снарядів немає');
});

test('кадр після підйому: затиснутий блок тримає «міті»-удар за будь-якого таймінгу', () => {
  for (const [c, meaty, hold] of [[0, 'DH', BTN.B], [1, 'DH', BTN.B], [0, 'DK', BTN.B | BTN.D], [1, 'DK', BTN.B | BTN.D]]) {
    for (let wait = 18; wait <= 70; wait++) {
      const S = fightSession(c, 1 - c); S.F[0].x = 260; S.F[1].x = 282;
      runSeq(S, [['DK', 2], ['D', 4]]); // підсічка збиває з ніг
      const p2 = () => (S.F[1].st === 'down' || S.F[1].st === 'getup' || S.F[1].st === 'air_hit' ? hold : hold);
      runSeq(S, [['D', 8]], 0);
      const hpAfterSweep = S.F[1].hp;
      assert.ok(hpAfterSweep < 100, 'підсічка має влучити');
      S.F[0].x = S.F[1].x - 21;
      runSeq(S, [['', wait], [meaty, 2], ['D', 40]], p2);
      assert.equal(S.F[1].hp, hpAfterSweep, `герой ${c}, удар ${meaty}, пауза ${wait}: блок на підйомі пробито`);
    }
  }
});

test('симетрія гравців: одночасний кидок не дає переваги жодному', () => {
  for (const [c0, c1] of [[0, 0], [1, 1], [0, 1], [1, 0]]) {
    const S = fightSession(c0, c1); S.F[0].x = 269; S.F[1].x = 291;
    for (let i = 0; i < 2; i++) step(S, BTN.R | BTN.H, BTN.L | BTN.H);
    for (let i = 0; i < 60; i++) step(S, 0, 0);
    assert.equal(S.F[0].hp, 100, `${c0} проти ${c1}: гравець 1 не має втрачати здоров'я`);
    assert.equal(S.F[1].hp, 100, `${c0} проти ${c1}: гравець 2 не має втрачати здоров'я`);
  }
});

test('симетрія гравців: дзеркальний ввід у дзеркальному матчі дає дзеркальний бій', () => {
  const mirror = (b) => (b & ~12) | (b & 4 ? 8 : 0) | (b & 8 ? 4 : 0);
  for (const c of [0, 1]) for (const seed of [2, 17, 23, 31]) {
    const S = fightSession(c, c), next = randomInputs(seed);
    for (let f = 0; f < 6000 && S.F; f++) {
      const b = next(); step(S, b, mirror(b));
      if (!S.F) break;
      assert.equal(S.F[0].hp, S.F[1].hp, `герой ${c}, seed ${seed}, кадр ${f}: здоров'я розійшлося`);
      assert.ok(Math.abs(S.F[0].x + S.F[1].x - STAGE_W) < 1e-6, `герой ${c}, seed ${seed}, кадр ${f}: позиції не дзеркальні`);
      assert.equal(S.F[0].st, S.F[1].st, `герой ${c}, seed ${seed}, кадр ${f}: стани різні`);
    }
  }
});

test('після гонга удари не влучають', () => {
  const S = fightSession(0, 1); S.F[0].x = 260; S.F[1].x = 282; S.F[0].hp = 4; S.F[1].hp = 5; S.timer = 5;
  runSeq(S, [['H', 2], ['', 120]]);
  assert.equal(S.ph, 'roundEnd'); assert.ok(S.to); assert.equal(S.win, 1);
  assert.equal(S.F[1].hp, 5, 'переможець не має отримати удар після кінця раунду');
  assert.notEqual(S.F[1].st, 'ko');
});

test('обмеження відстані не тягне того, хто стоїть на місці', () => {
  const S = fightSession(0, 1);
  runSeq(S, [['', 5]], BTN.B);
  const x1 = S.F[1].x;
  runSeq(S, [['B', 400]], BTN.B);
  assert.equal(S.F[1].x, x1, 'гравець у блоці не має зсуватися');
  assert.ok(S.F[1].x - S.F[0].x <= 276 + 1e-9);
});

test('ШІ проти ШІ: матчі завершуються, трапляються добивання', () => {
  let fin = 0;
  for (let g = 0; g < 12; g++) {
    const S = newSession(), ai = [makeAI(0, 100 + g), makeAI(1, 900 + g)];
    let f = 0;
    for (; f < 60 * 60 * 6 && S.ph !== 'matchEnd'; f++) step(S, ai[0](S), ai[1](S));
    assert.equal(S.ph, 'matchEnd', `матч ${g} не завершився за 6 хвилин`);
    assert.ok(S.wins[0] === 2 || S.wins[1] === 2);
    if (S.fin.done) fin++;
  }
  assert.ok(fin > 0, 'ШІ має вміти виконати добивання');
});
