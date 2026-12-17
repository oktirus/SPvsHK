import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BTN, newSession, step } from '../public/js/sim/core.js';
import { ARENAS, arenaProps } from '../public/js/sim/arenas.js';
import { FINISHERS, ROSTER } from '../public/js/sim/data.js';
import { fightSession } from './helpers.js';

test('активні 2 арени ("Дахи над портом" та "Міський парк") і E перемикає арену на виборі', () => {
  assert.equal(ARENAS.length, 2);
  assert.equal(ARENAS[0].name, 'Дахи над портом');
  assert.equal(ARENAS[1].name, 'Міський парк');
  const s = newSession();
  step(s, 0, 0);
  step(s, BTN.USE, 0);
  assert.equal(s.arena, 1);
  step(s, 0, 0);
  step(s, BTN.USE, 0);
  assert.equal(s.arena, 0);
  step(s, 0, 0);
  step(s, BTN.USE, 0);
  assert.equal(s.arena, 1);
  // Після підтвердження першого гравця (P) перемикання блокується
  step(s, 0, 0);
  step(s, BTN.P, 0);
  step(s, BTN.USE, BTN.USE);
  assert.equal(s.arena, 1);
});

test('кожен об’єкт арени витрачається один раз, завдає шкоди або блокується', () => {
  ARENAS.forEach((arena, index) => {
    const items = arenaProps(arena);
    items.forEach((item, itemIdx) => {
      for (const blocking of [false, true]) {
        const s = fightSession(0, 1);
        s.arena = index;
        s.props = items.map(() => true);
        s.F[0].x = item.x;
        s.F[1].x = item.x + 34;
        const defense = blocking ? BTN.B : 0;
        step(s, BTN.USE, defense);
        const expectedProps = items.map((_, j) => j !== itemIdx);
        assert.deepEqual(s.props, expectedProps, `${arena.name}:${item.kind}`);
        assert.equal(s.pr[0].k, item.kind);
        let launched = false;
        for (let i = 0; i < 60; i++) {
          step(s, 0, defense);
          if (s.F[1].air) launched = true;
        }
        assert.equal(s.F[1].hp, blocking ? 100 : 100 - item.hit.dmg, `${arena.name}:${item.kind}`);
        if (!blocking && item.hit.launch) assert.ok(launched, `${item.kind} має підкидати суперника`);
        step(s, BTN.USE, defense);
        assert.equal(s.pr.length, 0);
      }
    });
  });
});

test('4K сцени даху і парку та спрайт-аркуші інтерактивних предметів існують', () => {
  for (const prefix of ['rooftop', 'park']) {
    assert.ok(fs.existsSync(new URL(`../docs/${prefix}-4k.png`, import.meta.url)));
    assert.ok(fs.existsSync(new URL(`../public/sprites/stage-${prefix}-bg.webp`, import.meta.url)));
    assert.ok(fs.existsSync(new URL(`../public/sprites/stage-${prefix}-floor.webp`, import.meta.url)));
    const propPng = fs.readFileSync(new URL(`../public/sprites/${prefix}-props.png`, import.meta.url));
    assert.equal(propPng.readUInt32BE(16), 512);
    assert.equal(propPng.readUInt32BE(20), 128);
    const brkPng = fs.readFileSync(new URL(`../public/sprites/${prefix}-props-break.png`, import.meta.url));
    assert.equal(brkPng.readUInt32BE(16), 640);
    assert.equal(brkPng.readUInt32BE(20), 320);
  }
  assert.equal(arenaProps(ARENAS[0]).length, 4);
  assert.equal(arenaProps(ARENAS[1]).length, 4);
});

test('L, H і J запускають різні добивання для кожного слота та дають одну перемогу', () => {
  for (const slot of ROSTER.keys()) {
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
