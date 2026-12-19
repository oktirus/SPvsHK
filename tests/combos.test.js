import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARS, COMBOS } from '../public/js/sim/data.js';
import { fightSession, runSeq } from './helpers.js';

// Кожна задокументована комбінація має реально проходити по нерухомому супернику.
for (let c = 0; c < CHARS.length; c++) {
  for (const combo of COMBOS[c]) {
    test(`${CHARS[c].name}: «${combo.name}» (${combo.notation}) — щонайменше ${combo.hits} удари`, () => {
      const S = fightSession(c, c % 2 ? 0 : 1);
      S.F[0].x = combo.jump ? 232 : 260; S.F[1].x = 260 + CHARS[0].w + CHARS[1].w + 2;
      const r = runSeq(S, combo.seq);
      if (process.env.COMBO_REPORT) console.log(`${CHARS[c].name} | ${combo.name} | ${combo.notation} | ${r.maxHits} ударів | ${r.maxDmg}% шкоди`);
      assert.ok(r.maxHits >= combo.hits, `серія дала лише ${r.maxHits} ударів (шкода ${r.maxDmg})`);
      assert.equal(100 - S.F[1].hp, r.maxDmg, 'уся шкода має бути в межах однієї серії');
    });
  }
}

test('frame data: ланцюжки посилаються на існуючі прийоми, вікна узгоджені', () => {
  for (const C of CHARS) {
    for (const [id, m] of Object.entries(C.moves)) {
      assert.ok(m.su > 0 && m.ac > 0 && m.rc >= 0, `${id}: некоректні кадри`);
      for (const nx of Object.values(m.chain || {})) {
        assert.ok(C.moves[nx], `${id}: ланцюжок веде у невідомий прийом ${nx}`);
        // наступний удар ланцюжка має встигати до кінця hitstun попереднього
        if (m.hs) assert.ok(C.moves[nx].su < m.hs, `${id} → ${nx}: startup ${C.moves[nx].su} не вкладається в hitstun ${m.hs}`);
      }
      assert.ok(m.hb || m.proj || m.hoverDash || m.parry, `${id}: немає ні хітбокса, ні снаряда`);
    }
    for (const sp of C.specials) assert.ok(C.moves[sp.mv], `невідомий спецприйом ${sp.mv}`);
    for (const k of ['P', 'K', 'H']) { assert.ok(C.moves[C.stand[k]]); assert.ok(C.moves[C.crouch[k]]); assert.ok(C.moves[C.airN[k]]); }
    assert.ok(C.moves[C.throw].grab);
  }
});
