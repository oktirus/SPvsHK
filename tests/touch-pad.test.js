import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BTN } from '../public/js/sim/core.js';
import { stickToMask, touchButtonsToMask } from '../public/js/touch-pad.js';

test('stickToMask: мертва зона та всі 8 напрямків Xbox-стіка', () => {
  // Мертва зона у центрі
  assert.equal(stickToMask(0, 0, 56).mask, 0);
  assert.equal(stickToMask(6, -6, 56).mask, 0);

  // Кардинальні напрямки
  assert.equal(stickToMask(45, 0, 56).mask, BTN.R);
  assert.equal(stickToMask(-45, 0, 56).mask, BTN.L);
  assert.equal(stickToMask(0, -45, 56).mask, BTN.U);
  assert.equal(stickToMask(0, 45, 56).mask, BTN.D);

  // Діагоналі (стрибки та діагональний блок / спецприйоми)
  assert.equal(stickToMask(36, -36, 56).mask, BTN.U | BTN.R);
  assert.equal(stickToMask(-36, -36, 56).mask, BTN.U | BTN.L);
  assert.equal(stickToMask(36, 36, 56).mask, BTN.D | BTN.R);
  assert.equal(stickToMask(-36, 36, 56).mask, BTN.D | BTN.L);

  // Нормалізовані координати обмежуються [-1..1]
  const edge = stickToMask(200, 0, 50);
  assert.ok(Math.abs(edge.nx - 1) < 1e-6 && Math.abs(edge.ny) < 1e-6);
});

test('touchButtonsToMask: стандартна розкладка Xbox у меню вибору та в бою', () => {
  // Вибір героя / реванш
  assert.equal(touchButtonsToMask(['A'], 'select'), BTN.P);
  assert.equal(touchButtonsToMask(['X'], 'select'), BTN.P);
  assert.equal(touchButtonsToMask(['B'], 'select'), BTN.K);
  assert.equal(touchButtonsToMask(['Y'], 'select'), BTN.H);
  assert.equal(touchButtonsToMask(['RB'], 'select'), BTN.USE);
  assert.equal(touchButtonsToMask(['X'], 'matchEnd'), BTN.P);

  // Бій: X/A/B/Y + LB(Захват) + LT/RT(Блок) + RB(Об'єкт)
  assert.equal(touchButtonsToMask(['X'], 'fight'), BTN.P | BTN.FIN_J);
  assert.equal(touchButtonsToMask(['A'], 'fight'), BTN.K | BTN.FIN_H);
  assert.equal(touchButtonsToMask(['B'], 'fight'), BTN.H);
  assert.equal(touchButtonsToMask(['Y'], 'fight'), BTN.H);
  assert.equal(touchButtonsToMask(['LB'], 'fight'), BTN.GRAB);
  assert.equal(touchButtonsToMask(['RT'], 'fight'), BTN.B);
  assert.equal(touchButtonsToMask(['LT'], 'fight'), BTN.B);
  assert.equal(touchButtonsToMask(['RB'], 'fight'), BTN.USE);

  // Мультитач-комбінації Drive (X+A) та Ultra (A+B)
  const drive = touchButtonsToMask(['X', 'A'], 'fight');
  assert.ok((drive & BTN.P) && (drive & BTN.K));
  const ultra = touchButtonsToMask(['A', 'B'], 'fight');
  assert.ok((ultra & BTN.K) && (ultra & BTN.H));
});

test('index.html і style.css містять #xboxTouchPad і адаптивну обгортку таблиць #movesBody', () => {
  const html = fs.readFileSync('public/index.html', 'utf8');
  const css = fs.readFileSync('public/style.css', 'utf8');
  for (const attr of ['id="xboxTouchPad"', 'data-stick', 'data-xb="X"', 'data-xb="A"', 'data-xb="B"', 'data-xb="Y"', 'data-xb="LB"', 'data-xb="RT"', 'data-xb="RB"', 'data-xb-menu', 'id="touchToggle"']) {
    assert.ok(html.includes(attr), `index.html має містити ${attr}`);
  }
  assert.ok(css.includes('#movesBody .table-wrap'), 'style.css має містити overflow-обгортку таблиць');
  assert.ok(css.includes('#xboxTouchPad'), 'style.css має стилізувати #xboxTouchPad');
});
