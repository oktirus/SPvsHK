import test from 'node:test';
import assert from 'node:assert/strict';
import { BTN, newSession, step } from '../public/js/sim/core.js';
import { ARENAS } from '../public/js/sim/arenas.js';
import { FINISHERS } from '../public/js/sim/data.js';
import { fightSession } from './helpers.js';

test('хост циклічно вибирає всі п’ять арен до підтвердження героя', () => {
  const s = newSession();
  step(s, 0, 0);
  for (let i = 1; i <= ARENAS.length; i++) {
    step(s, BTN.USE, BTN.USE);
    assert.equal(s.arena, i % ARENAS.length);
    step(s, 0, 0);
  }
  step(s, BTN.P, 0);
  step(s, BTN.USE, BTN.USE);
  assert.equal(s.arena, 0);
});

test('кожен об’єкт арени витрачається один раз, завдає шкоди або блокується', () => {
  ARENAS.forEach((arena, index) => {
    for (const blocking of [false, true]) {
      const s = fightSession(0, 1);
      s.arena = index;
      s.F[0].x = 215;
      s.F[1].x = 249;
      const defense = blocking ? BTN.B : 0;
      step(s, BTN.USE, defense);
      assert.deepEqual(s.props, [false, true], arena.name);
      assert.equal(s.pr[0].k, arena.kind);
      for (let i = 0; i < 60; i++) step(s, 0, defense);
      assert.equal(s.F[1].hp, blocking ? 100 : 92, arena.name);
      step(s, BTN.USE, defense);
      assert.equal(s.pr.length, 0);
    }
  });
});

test('L, H і J запускають різні добивання для кожного слота та дають одну перемогу', () => {
  for (const slot of [0, 1, 2]) {
    for (const [variant, button] of [BTN.H, BTN.FIN_H, BTN.FIN_J].entries()) {
      const s = fightSession(slot, 0);
      s.wins[0] = 1;
      s.F[0].x = 260;
      s.F[1].x = 282;
      s.F[1].hp = 1;
      step(s, BTN.P, 0);
      for (let i = 0; s.ph === 'fight' && i < 60; i++) step(s, 0, 0);
      assert.equal(s.ph, 'finish');
      step(s, button, 0);
      assert.equal(s.ph, 'finisher');
      assert.equal(s.fin.variant, variant);
      const fin = FINISHERS[s.F[0].ch][variant];
      for (let i = 0; i < fin.len; i++) step(s, 0, 0);
      assert.equal(s.ph, 'matchEnd');
      assert.equal(s.F[1].st, 'gone');
      assert.deepEqual(s.ev, [{ e: 'match', w: 0 }]);
      step(s, 0, 0);
      assert.equal(s.ev.length, 0);
    }
  }
});
