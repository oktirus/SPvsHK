import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { step, BTN, mv, EX_COST } from '../public/js/sim/core.js';
import { CHARS } from '../public/js/sim/data.js';
import { MARY_LIMBS } from '../public/js/render/mary-embrey-atlas.js';
import { fightSession } from './helpers.js';

function startFight(ch0 = 0, ch1 = 1) {
  const S = fightSession(ch0, ch1);
  S.F[0].meter = 500;
  S.F[1].meter = 500;
  S.F[0].hp = 100;
  S.F[1].hp = 100;
  S.F[0].x = 180;
  S.F[1].x = 260;
  S.F[0].face = 1;
  S.F[1].face = -1;
  return S;
}

test('H-1: exBoost() зсуває всі часові вікна і не зменшує дальність EX-прийомів', () => {
  for (let ch = 0; ch < CHARS.length; ch++) {
    for (const [id, m] of Object.entries(CHARS[ch].moves)) {
      if (!m.sp) continue;
      const ex = mv({ ch, mv: id, ex: 1 });
      const d = m.su - ex.su;
      assert.ok(d >= 0, `${id}: EX startup має бути не пізнішим`);
      if (m.proj) {
        assert.equal(ex.proj.f, Math.max(0, m.proj.f - d), `${id}: proj.f має зсуватись разом із su`);
      }
      if (m.vel) {
        const dist = (arr) => arr.reduce((sum, [a, b, v]) => sum + Math.max(0, b - a) * v, 0);
        assert.ok(
          Math.abs(dist(ex.vel)) + 1e-6 >= Math.abs(dist(m.vel)),
          `${id}: EX дальність ${dist(ex.vel).toFixed(1)} < звичайна ${dist(m.vel).toFixed(1)}`
        );
      }
    }
  }
});

test('H-4: якір MARY_LIMBS[50] (crouch_jab) лежить біля кулака в межах хітбокса за висотою', () => {
  const hb = CHARS[3].moves.m_cp.hb;
  const pt = MARY_LIMBS[50];
  assert.ok(pt, 'MARY_LIMBS[50] має існувати');
  assert.ok(pt[1] >= hb[1] - 6 && pt[1] <= hb[1] + hb[3] + 6, `m_cp якір y=${pt[1]} поза діапазоном хітбокса [${hb[1]}, ${hb[1] + hb[3]}]`);
});

test('S-1: подвійна Ультра в один тік завершується розривом (clash), а не перемогою лише P2', () => {
  const S = startFight(0, 1);
  S.F[0].x = 220; S.F[1].x = 246;
  step(S, BTN.K | BTN.H, BTN.K | BTN.H);
  assert.equal(S.F[0].st, 'ultra_try');
  assert.equal(S.F[1].st, 'ultra_try');
  let sawClash = false;
  for (let i = 0; i < 40; i++) {
    step(S, 0, 0);
    if (S.ev.some((e) => e.e === 'clash')) sawClash = true;
    if (sawClash) break;
  }
  assert.ok(sawClash || (S.F[0].st !== 'ultra_vic' && S.F[1].st !== 'ultra_vic'), 'дві Ультри не мають лишати одну сторону у ultra_vic');
});

test('S-4: одночасний захват симетрично розривається (throw tech), незалежно від індексу гравця', () => {
  const S = startFight(0, 1);
  S.F[0].x = 220; S.F[1].x = 244;
  step(S, BTN.GRAB, BTN.GRAB);
  assert.ok(S.ev.some((e) => e.e === 'clash'), 'одночасний захват має давати clash');
  assert.notEqual(S.F[0].st, 'grab_att');
  assert.notEqual(S.F[1].st, 'grab_att');
});

test('S-6: таймер раунду зупиняється під час сцен захвату та Ультри', () => {
  const S = startFight(0, 1);
  S.F[0].x = 220; S.F[1].x = 244;
  step(S, BTN.GRAB, 0);
  assert.equal(S.F[0].st, 'grab_att');
  const t0 = S.timer;
  for (let i = 0; i < 10; i++) step(S, 0, 0);
  assert.equal(S.timer, t0, 'таймер має стояти на паузі під час grab_att');
});

test('S-2: 2-тікове вікно пробачає натискання K+H для Ультри з різницею в 1 тік', () => {
  const S = startFight(0, 1);
  step(S, BTN.K, 0);
  assert.equal(S.F[0].st, 'atk');
  step(S, BTN.K | BTN.H, 0);
  assert.equal(S.F[0].st, 'ultra_try', 'друга кнопка K+H на наступному тіку має запустити Ультру');
  assert.ok(S.F[0].meter <= 500 - 500 + EX_COST, 'заряд Ультри має списатися');
});

test('U-4: HUD strip використовує реальні ключі CHARS[ch].specials[0] і moves[mv].n без sp0.name', () => {
  const validMotions = new Set(['DF', 'DB', 'BF', 'DD']);
  const validBtns = new Set(['P', 'K', 'H']);
  for (const ch of CHARS) {
    const sp0 = ch.specials[0];
    assert.ok(sp0 && validMotions.has(sp0.motion) && validBtns.has(sp0.btn), `${ch.id}: specials[0] має валідні motion/btn`);
    assert.ok(typeof ch.moves[sp0.mv]?.n === 'string' && ch.moves[sp0.mv].n.length > 0, `${ch.id}: moves[${sp0.mv}].n має бути непорожнім`);
  }
  const src = fs.readFileSync(new URL('../public/js/render/hud.js', import.meta.url), 'utf8')
    + '\n' + fs.readFileSync(new URL('../public/js/render/renderer.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('sp0.name'), 'hud/renderer не має звертатися до неіснуючого sp0.name');
  assert.ok(!src.includes("sp0.motion === '236'"), 'hud/renderer не має порівнювати motion із numpad-кодом 236');
});
