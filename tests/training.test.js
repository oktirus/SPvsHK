import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newSession, step, BTN, ROUND_TIME, METER_MAX, FINISH_TIME, hashState,
  enableTraining, resetTraining, debugBoxes,
} from '../public/js/sim/core.js';

function startTrainingSession() {
  const S = newSession();
  enableTraining(S, { regenMeter: true, autoHeal: true, fatality: false });
  step(S, 0, 0);
  step(S, BTN.P, 0);
  assert.equal(S.ph, 'fight');
  return S;
}

test('Тренування одразу заходить у бій, тримає вічний таймер і повний ЗАРЯД', () => {
  const S = startTrainingSession();
  assert.equal(S.F[0].hp, 100);
  assert.equal(S.F[1].hp, 100);
  assert.equal(S.F[0].meter, METER_MAX);
  for (let i = 0; i < 120; i++) step(S, 0, 0);
  assert.equal(S.timer, ROUND_TIME, 'таймер тренування не зменшується');
  assert.equal(S.ph, 'fight');
});

test('У тренуванні манекен не помирає від серій і авто-відновлює HP + ЗАРЯД після паузи', () => {
  const S = startTrainingSession();
  for (let i = 0; i < 120 && Math.abs(S.F[1].x - S.F[0].x) > 22; i++) step(S, BTN.R, 0);
  S.F[1].hp = 3;
  step(S, BTN.P, 0); // 4 dmg -> має затиснути на 1 HP без нокауту
  for (let i = 0; i < 20; i++) step(S, 0, 0);
  assert.equal(S.ph, 'fight');
  assert.equal(S.F[1].hp, 1);

  // Після 70 спокійних кадрів HP й ЗАРЯД відновлюються
  for (let i = 0; i < 75; i++) step(S, 0, 0);
  assert.equal(S.F[1].hp, 100);
  assert.equal(S.F[0].meter, METER_MAX);
});

test('Тест фаталіті (1 HP) відкриває вічне вікно ДОБИЙ! і повертає у тренування після фіналу', () => {
  const S = startTrainingSession();
  resetTraining(S, true);
  assert.equal(S.F[1].hp, 1);
  assert.deepEqual(S.wins, [1, 0]);
  for (let i = 0; i < 120 && Math.abs(S.F[1].x - S.F[0].x) > 22; i++) step(S, BTN.R, 0);
  step(S, BTN.P, 0);
  for (let i = 0; i < 25; i++) step(S, 0, 0);
  assert.equal(S.ph, 'finish');

  // Вікно не згорає по FINISH_TIME
  for (let i = 0; i < FINISH_TIME + 30; i++) step(S, 0, 0);
  assert.equal(S.ph, 'finish');

  // Запускаємо фаталіті та після завершення натискаємо P для повернення в тренування
  step(S, BTN.FIN_H, 0);
  assert.equal(S.ph, 'finisher');
  for (let i = 0; i < 180; i++) step(S, 0, 0);
  assert.equal(S.ph, 'matchEnd');
  for (let i = 0; i < 65; i++) step(S, 0, 0);
  step(S, BTN.P, 0);
  assert.equal(S.ph, 'fight');
  assert.equal(S.F[1].hp, 1);
});

test('debugBoxes повертає hurt, active hit і grab прямокутники в координатах симуляції', () => {
  const S = startTrainingSession();
  for (let i = 0; i < 120 && Math.abs(S.F[1].x - S.F[0].x) > 22; i++) step(S, BTN.R, 0);
  const idleBoxes = debugBoxes(S);
  assert.equal(idleBoxes.hurt.length, 2);
  assert.equal(idleBoxes.hit.length, 0);
  assert.equal(idleBoxes.grab.length, 1);

  step(S, BTN.P, 0); // z_p: su=4, ac=3
  for (let i = 0; i < 4; i++) step(S, 0, 0);
  const activeBoxes = debugBoxes(S);
  assert.equal(activeBoxes.hit.length, 1);
  assert.equal(activeBoxes.hit[0].box.length, 4);
});

test('Детермінізм hashState у режимі тренування', () => {
  const run = () => {
    const S = startTrainingSession();
    step(S, BTN.R, BTN.B);
    step(S, BTN.P, BTN.B);
    for (let i = 0; i < 80; i++) step(S, 0, BTN.B);
    return hashState(S);
  };
  assert.equal(run(), run());
});
