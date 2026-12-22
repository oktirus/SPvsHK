import test from 'node:test';
import assert from 'node:assert/strict';
import { newSession, step, BTN, INPUT_MASK, hashState } from '../public/js/sim/core.js';
import { fightSession } from './helpers.js';
import { superman2025Frame, SM25_POSES } from '../public/js/render/superman-2025-atlas.js';
import { streetHancockFrame, STREET_POSES } from '../public/js/render/hancock-street-atlas.js';

function approachToRange(S, maxDist = 28) {
  for (let i = 0; i < 160 && Math.abs(S.F[1].x - S.F[0].x) > maxDist; i++) {
    step(S, BTN.R, 0);
  }
  assert.ok(Math.abs(S.F[1].x - S.F[0].x) <= maxDist, 'має підійти в зону захвату');
}

test('BTN.GRAB та INPUT_MASK експортовані коректно', () => {
  assert.equal(BTN.GRAB, 2048);
  assert.equal(INPUT_MASK, 4095);
  assert.equal((INPUT_MASK & BTN.GRAB) !== 0, true);
});

test('Холостий захват поза зоною переходить у grab_try і повертається в stand', () => {
  const S = fightSession(0, 1);
  // На старті бійці далеко один від одного (x ~ -80 та +80)
  step(S, BTN.GRAB, 0);
  assert.equal(S.F[0].st, 'grab_try');
  assert.equal(S.F[1].st, 'stand');
  for (let i = 0; i < 25; i++) step(S, 0, 0);
  assert.equal(S.F[0].st, 'stand');
});

test('Спецзахват впритул промахується по сидячому блоку (BTN.D | BTN.B) та звичайному присіду', () => {
  for (const defense of [BTN.D | BTN.B, BTN.D]) {
    const S = fightSession(0, 1);
    approachToRange(S, 24);
    step(S, 0, defense); // суперник входить у сидячий блок / присід
    step(S, BTN.GRAB, defense);
    assert.equal(S.F[0].st, 'grab_try', `має промахнутися при обороні ${defense}`);
    assert.notEqual(S.F[1].st, 'grab_vic');
    assert.equal(S.F[1].hp, 100);
  }
});

test('Спецзахват ламає активний блок (BTN.B) і запускає скриптову сцену для Супермена (14 HP)', () => {
  const S = fightSession(0, 1);
  approachToRange(S, 26);

  const hpBefore = S.F[1].hp;
  const events = [];
  step(S, BTN.GRAB, BTN.B);
  assert.equal(S.F[0].st, 'grab_att');
  assert.equal(S.F[1].st, 'grab_vic');
  for (const e of S.ev) events.push(e.e);

  let maxAttT = 0;
  let sawBeam = false;
  let sawSlam = false;
  for (let i = 0; i < 75 && S.F[0].st === 'grab_att'; i++) {
    maxAttT = Math.max(maxAttT, S.F[0].t);
    step(S, 0, BTN.B);
    for (const e of S.ev) {
      events.push(e.e);
      if (e.e === 'beam') sawBeam = true;
      if (e.e === 'slam') sawSlam = true;
    }
  }

  assert.ok(events.includes('grab'), 'має бути подія grab');
  assert.equal(sawBeam, true, 'у Криптонському пресі має бути лазер з очей');
  assert.equal(sawSlam, true, 'у фіналі сцени має бути удар об дах (slam)');
  assert.equal(hpBefore - S.F[1].hp, 14, 'повна сцена має зняти рівно 14 HP');
  assert.equal(S.F[0].st, 'stand');
  assert.ok(['air_hit', 'knockdown', 'stand'].includes(S.F[1].st));
  assert.ok(maxAttT >= 55);
});

test('Спецзахват Хенкока (У небо й головою вниз) підкидає за екран і б’є головою рівно через 2 с (120 тіків, 14 HP)', () => {
  const S = fightSession(1, 0);
  approachToRange(S, 26);

  const hpBefore = S.F[1].hp;
  step(S, BTN.GRAB, 0);
  assert.equal(S.F[0].st, 'grab_att');
  assert.equal(S.F[1].st, 'grab_vic');

  let maxVictimY = 0;
  let launchTick = -1;
  let slamTick = -1;
  for (let i = 0; i < 170 && S.F[0].st === 'grab_att'; i++) {
    step(S, 0, 0);
    maxVictimY = Math.max(maxVictimY, S.F[1].y);
    if (launchTick < 0 && S.F[1].hp < hpBefore) launchTick = S.F[0].t;
    if (slamTick < 0 && S.ev.some((e) => e.e === 'slam')) slamTick = S.F[0].t;
  }

  assert.ok(maxVictimY >= 300, `жертва має вилетіти високо за межі екрана (y=${maxVictimY})`);
  assert.equal(launchTick, 16, 'кидок вгору має зафіксуватися після тіку t=15');
  assert.equal(slamTick, 136, 'удар головою об бетон має зафіксуватися після тіку t=135');
  assert.equal(slamTick - launchTick, 120, 'між кидком і падінням головою вниз рівно 2 секунди (120 тіків)');
  assert.equal(hpBefore - S.F[1].hp, 14);
  assert.equal(S.F[0].st, 'stand');
});

test('Проміжні удари в захваті не вбивають до фіналу, а фінальний удар на матч-пойнті переводить у finish/dizzy', () => {
  const S = fightSession(0, 1);
  S.wins[0] = 1;
  S.F[1].hp = 10;
  approachToRange(S, 26);

  step(S, BTN.GRAB, 0);
  assert.equal(S.F[0].st, 'grab_att');

  let minMidHp = 100;
  for (let i = 0; i < 70 && S.F[0].st === 'grab_att'; i++) {
    step(S, 0, 0);
    if (S.F[0].st === 'grab_att' && S.F[0].t <= 50) minMidHp = Math.min(minMidHp, S.F[1].hp);
  }

  assert.equal(minMidHp, 2, 'проміжні удари мають залишити 2 HP перед фінальним ударом (10 -> 6 -> 2)');
  assert.equal(S.F[1].hp, 0);
  assert.equal(S.ph, 'finish');
  assert.equal(S.F[1].st, 'dizzy');
});

test('Одночасний захват обох гравців дає симетричний зрив (clash)', () => {
  const S = fightSession(0, 1);
  approachToRange(S, 26);

  step(S, BTN.GRAB, BTN.GRAB);
  assert.equal(S.F[0].st, 'stand');
  assert.equal(S.F[1].st, 'stand');
  assert.equal(S.ev.some((e) => e.e === 'clash'), true);
});

test('Атласи обох героїв повертають валідні кадри для grab_try, grab_att, grab_vic', () => {
  for (const st of ['grab_try', 'grab_att', 'grab_vic']) {
    for (const t of [0, 10, 25, 36, 52]) {
      const f0 = superman2025Frame({ st, t, mv: null });
      const f1 = streetHancockFrame({ st, t, mv: null });
      assert.ok(Number.isInteger(f0) && f0 >= 0 && f0 < SM25_POSES, `superman frame ${st}@${t} => ${f0}`);
      assert.ok(Number.isInteger(f1) && f1 >= 0 && f1 < STREET_POSES, `hancock frame ${st}@${t} => ${f1}`);
    }
  }
});

test('Детермінізм hashState при однаковому вводі BTN.GRAB', () => {
  const run = () => {
    const S = fightSession(0, 1);
    approachToRange(S, 26);
    step(S, BTN.GRAB, 0);
    for (let i = 0; i < 70; i++) step(S, 0, 0);
    return hashState(S);
  };
  assert.equal(run(), run());
});
