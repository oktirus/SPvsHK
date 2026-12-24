import test from 'node:test';
import assert from 'node:assert/strict';
import { createCapeState, updateCapeTrail, shouldShowCapeTrail } from '../public/js/render/superman-cape-trail.js';

test('Фізичний підшар плаща Супермена (#16): інерція, гальмування, розворот і стрибок', () => {
  const s = createCapeState();
  updateCapeTrail(s, { ch: 0, st: 'stand', y: 0, face: 1, t: 0 }, 100, 0, false);

  // Біг праворуч -> плащ відстає назад (lagX < -8)
  for (let i = 1; i <= 12; i++) {
    updateCapeTrail(s, { ch: 0, st: 'walk', y: 0, face: 1, t: i }, 100 + i * 3.5, i, false);
  }
  assert.ok(s.lagX < -10, `expected trailing lagX < -10 during run, got ${s.lagX}`);
  const runLag = s.lagX;

  // Різке гальмування -> інерція тягне плащ уперед (зростання lagX)
  for (let i = 0; i < 6; i++) {
    updateCapeTrail(s, { ch: 0, st: 'stand', y: 0, face: 1, t: i }, 142, 13 + i, true);
  }
  assert.ok(s.lagX > runLag + 18, `expected forward whip on brake: run=${runLag}, after=${s.lagX}`);

  // Розворот -> turnSnap > 0.5
  updateCapeTrail(s, { ch: 0, st: 'walk', y: 0, face: -1, t: 1 }, 140, 20, false);
  assert.ok(s.turnSnap > 0.5, `expected turnSnap > 0.5 on flip, got ${s.turnSnap}`);

  // Стрибок угору -> lagY > 0; падіння вниз -> lagY < 0
  const sj = createCapeState();
  updateCapeTrail(sj, { ch: 0, st: 'jump', y: 0, face: 1, t: 0 }, 100, 0, false);
  for (let i = 1; i <= 8; i++) updateCapeTrail(sj, { ch: 0, st: 'jump', y: i * 4, face: 1, t: i }, 100, i, false);
  assert.ok(sj.lagY > 8, `expected downward cape lagY > 8 rising, got ${sj.lagY}`);
  for (let i = 1; i <= 10; i++) updateCapeTrail(sj, { ch: 0, st: 'jump', y: 32 - i * 4, face: 1, t: 8 + i }, 100, 8 + i, false);
  assert.ok(sj.lagY < -6, `expected upward cape lagY < -6 falling, got ${sj.lagY}`);

  // Безпечне вимкнення та захист від подвійного плаща на запечених спрайтах
  assert.equal(shouldShowCapeTrail({ ch: 0, st: 'down' }, null, 0, new Set([0])), false);
  assert.equal(shouldShowCapeTrail({ ch: 1, st: 'walk' }, null, 0, new Set([0])), false);
  assert.equal(shouldShowCapeTrail({ ch: 0, st: 'fin_vic' }, { sil: [255, 0, 0] }, 0, new Set([0])), false);
  assert.equal(shouldShowCapeTrail({ ch: 0, st: 'atk', mv: 'z_comet' }, null, 0, new Set([0])), false);
  // За замовчуванням (доки #0..#91 мають запечений плащ) — 0 подвійних плащів!
  assert.equal(shouldShowCapeTrail({ ch: 0, st: 'walk' }, null, 0), false);
  assert.equal(shouldShowCapeTrail({ ch: 0, st: 'atk', mv: 'lp' }, null, 28), false);
  assert.equal(shouldShowCapeTrail({ ch: 0, st: 'stand' }, null, 66), false);
  // На явно зареєстрованих capeless-кадрах плащ вмикається
  const capelessRun = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.equal(shouldShowCapeTrail({ ch: 0, st: 'walk' }, null, 4, capelessRun), true);
  assert.equal(shouldShowCapeTrail({ ch: 0, st: 'atk', mv: 'lp' }, null, 28, capelessRun), false);
});
