import test from 'node:test';
import assert from 'node:assert/strict';
import {
  step, BTN, METER_MAX, EX_COST, DRIVE_COST, ULTRA_COST, hashState,
} from '../public/js/sim/core.js';
import { fightSession } from './helpers.js';
import { superman2025Frame, SM25_POSES } from '../public/js/render/superman-2025-atlas.js';
import { streetHancockFrame, STREET_POSES } from '../public/js/render/hancock-street-atlas.js';

function closeTo(S, dist = 24) {
  for (let i = 0; i < 160 && Math.abs(S.F[1].x - S.F[0].x) > dist; i++) step(S, BTN.R, 0);
}

test('ЗАРЯД стартує з 0 і детерміновано накопичується за удари та блок', () => {
  const S = fightSession(0, 1);
  assert.equal(S.F[0].meter, 0);
  assert.equal(S.F[1].meter, 0);
  closeTo(S, 24);
  step(S, BTN.P, 0);
  for (let i = 0; i < 16; i++) step(S, 0, 0);
  assert.equal(S.F[0].meter, 22);
  assert.equal(S.F[1].meter, 12);

  // Блок важкого удару додає +12 атакувальному та +18 захиснику
  closeTo(S, 24);
  step(S, BTN.H, BTN.B);
  for (let i = 0; i < 25; i++) step(S, 0, BTN.B);
  assert.equal(S.F[0].meter, 34);
  assert.equal(S.F[1].meter, 30);
});

test('EX-спецприйом витрачає 200 ЗАРЯДУ, пришвидшує Тепловий зір і піднімає шкоду до 14', () => {
  const S = fightSession(0, 1);
  S.F[0].meter = EX_COST;
  step(S, BTN.D, 0); step(S, BTN.D, 0);
  step(S, BTN.D | BTN.R, 0); step(S, BTN.D | BTN.R, 0);
  step(S, BTN.R | BTN.P | BTN.K, 0);
  assert.equal(S.F[0].st, 'atk');
  assert.equal(S.F[0].mv, 'z_spear');
  assert.equal(S.F[0].ex, true);
  assert.equal(S.F[0].meter, 0);
  assert.equal(S.ev.some((e) => e.e === 'ex'), true);

  let hitHp = 100;
  for (let i = 0; i < 25; i++) {
    step(S, 0, 0);
    hitHp = Math.min(hitHp, S.F[1].hp);
  }
  assert.equal(100 - hitHp, 14, 'EX Тепловий зір має зняти 14 HP замість 10');
});

test('Drive-прорив (P+K за 200 ЗАРЯДУ) має броню та ламає стоячий і сидячий блок', () => {
  for (const defense of [BTN.B, BTN.D | BTN.B]) {
    const S = fightSession(0, 1);
    closeTo(S, 25);
    S.F[0].meter = DRIVE_COST;
    step(S, BTN.P | BTN.K, defense);
    assert.equal(S.F[0].st, 'drive');
    assert.equal(S.F[0].meter, 0);

    let sawBreak = false;
    for (let i = 0; i < 25; i++) {
      step(S, 0, defense);
      if (S.ev.some((e) => e.e === 'drive_break')) sawBreak = true;
    }
    assert.equal(sawBreak, true, `Drive-прорив має зламати оборону ${defense}`);
    assert.equal(S.F[1].hp, 92, 'Guard Crush має зняти 8 HP');
    assert.equal(S.F[1].st, 'hit', 'суперник лишається відкритим у hitstun під комбо');
  }

  // Перевірка 1-хіт броні Drive-прориву проти зустрічного джеба
  const ArmorS = fightSession(0, 1);
  closeTo(ArmorS, 22);
  ArmorS.F[0].meter = DRIVE_COST;
  step(ArmorS, BTN.P | BTN.K, 0);
  step(ArmorS, 0, 0); step(ArmorS, 0, 0);
  step(ArmorS, 0, BTN.P); // зустрічний джеб на 3-му кадрі влучає у вікно броні Drive [2..17)
  let absorbed = false;
  for (let i = 0; i < 60; i++) {
    step(ArmorS, 0, 0);
    if (ArmorS.ev.some((e) => e.e === 'armor')) absorbed = true;
  }
  assert.equal(absorbed, true);
  assert.equal(ArmorS.F[0].st, 'stand');
  assert.equal(ArmorS.F[1].hp, 88, 'після поглинання бронею Drive влучає на 12 HP');
});

test('Ультра-атака (K+H за 500 ЗАРЯДУ) запускає 3-тактову сцену на 26 HP для обох героїв', () => {
  for (const ch of [0, 1]) {
    const S = fightSession(ch, 1 - ch);
    closeTo(S, 24);
    S.F[0].meter = ULTRA_COST;
    step(S, BTN.K | BTN.H, 0);
    assert.equal(S.F[0].st, 'ultra_try');
    assert.equal(S.F[0].meter, 0);

    let enteredScene = false;
    let sawSlam = false;
    for (let i = 0; i < 95; i++) {
      step(S, 0, 0);
      if (S.F[0].st === 'ultra_att') enteredScene = true;
      if (S.ev.some((e) => e.e === 'slam')) sawSlam = true;
    }
    assert.equal(enteredScene, true, `ch=${ch} має увійти в ultra_att`);
    assert.equal(sawSlam, true);
    assert.equal(S.F[1].hp, 74, `Ультра-атака ch=${ch} має зняти 26 HP`);
  }
});

test('ЗАРЯД переноситься між раундами та повністю детермінований у hashState', () => {
  const run = () => {
    const S = fightSession(0, 1);
    S.F[0].meter = METER_MAX;
    closeTo(S, 24);
    step(S, BTN.K | BTN.H, 0);
    for (let i = 0; i < 85; i++) step(S, 0, 0);
    return hashState(S);
  };
  assert.equal(run(), run());

  const roundTest = fightSession(0, 1);
  roundTest.F[0].meter = 340;
  roundTest.F[1].hp = 1;
  closeTo(roundTest, 22);
  step(roundTest, BTN.P, 0);
  for (let i = 0; i < 220 && roundTest.ph !== 'intro'; i++) step(roundTest, 0, 0);
  assert.equal(roundTest.ph, 'intro');
  assert.ok(roundTest.F[0].meter >= 340, 'накопичений ЗАРЯД має перенестись у наступний раунд');
});

test('Атласи Супермена й Хенкока покривають drive, ultra_try, ultra_att та ultra_vic', () => {
  for (const st of ['drive', 'ultra_try', 'ultra_att', 'ultra_vic']) {
    for (const t of [0, 8, 14, 30, 50]) {
      const f0 = superman2025Frame({ st, t, mv: null });
      const f1 = streetHancockFrame({ st, t, mv: null });
      assert.ok(Number.isInteger(f0) && f0 >= 0 && f0 < SM25_POSES, `sm25 ${st}@${t}`);
      assert.ok(Number.isInteger(f1) && f1 >= 0 && f1 < STREET_POSES, `hk4 ${st}@${t}`);
    }
  }
});
