import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { step, BTN } from '../public/js/sim/core.js';
import { CHARS, COMBOS, ROSTER } from '../public/js/sim/data.js';
import {
  SM25_CELL, SM25_COLS, SM25_ROWS, SM25_POSES,
  superman2025Frame, drawSuperman2025,
} from '../public/js/render/superman-2025-atlas.js';
import { PixBuf } from '../public/js/render/pixel.js';
import { fightSession, runSeq } from './helpers.js';

const slotIndex = ROSTER.findIndex(r => r.atlas === 'superman-2025');

test('Супермен зареєстрований у ROSTER зі спільним ch=0 і вибирається обома гравцями', () => {
  assert.ok(slotIndex >= 0, 'Слот superman-2025 має бути у ROSTER');
  assert.equal(ROSTER[slotIndex].ch, 0);
  assert.equal(ROSTER[slotIndex].name, 'СУПЕРМЕН');
  const s = fightSession(slotIndex, slotIndex);
  assert.deepEqual(s.F.map(f => f.ch), [0, 0]);
  assert.deepEqual(s.sel.map(p => p.c), [slotIndex, slotIndex]);
});

test('Супермен 2025 не змінює симуляцію бою, комбо та добивань', () => {
  for (const combo of COMBOS[0]) {
    const base = fightSession(0, 1);
    const sm25 = fightSession(slotIndex, 1);
    for (const s of [base, sm25]) { s.F[0].x = 260; s.F[1].x = 282; }
    runSeq(base, combo.seq, 0, s => {
      step(sm25, ...s.prev);
      assert.deepEqual(sm25.F, s.F);
      assert.deepEqual(sm25.pr, s.pr);
      assert.deepEqual(sm25.ev, s.ev);
    });
  }
  const a = fightSession(0, 1), b = fightSession(slotIndex, 1);
  for (const s of [a, b]) { s.wins[0] = 1; s.F[0].x = 260; s.F[1].x = 282; s.F[1].hp = 1; }
  for (let t = 0; t < 220; t++) {
    const input = t === 0 ? BTN.P : a.ph === 'finish' ? BTN.H : 0;
    step(a, input, 0); step(b, input, 0);
    assert.deepEqual(a.F, b.F);
    assert.deepEqual(a.fin, b.fin);
  }
  assert.equal(b.ph, 'matchEnd');
  assert.equal(b.sel[b.win].c, slotIndex);
});

test('Атлас Супермена 2025 існує (2880×2304 PNG), покриває всі 80 поз, бойовий крок вперед/назад, 12f спринт, 12f повітряний захват, прямий стрибок, 3 фінали фаталіті, Wave 2 пози і P2 Solar Black Suit', () => {
  const pngPath = new URL('../public/sprites/superman-2025.png', import.meta.url);
  const raw = fs.readFileSync(pngPath);
  assert.equal(raw.readUInt32BE(16), SM25_CELL * SM25_COLS);
  assert.equal(raw.readUInt32BE(20), SM25_CELL * SM25_ROWS);

  const used = new Set();
  const sample = (f, time = f.t, landed = false, variant = 0, braking = false) => {
    const id = superman2025Frame({ ch: 0, face: 1, rt: -1, ...f }, time, landed, variant, braking);
    assert.ok(Number.isInteger(id) && id >= 0 && id < SM25_POSES, `invalid frame ${id}`);
    used.add(id);
    return id;
  };

  // Короткий крок уперед — бойова хода 36..39; тривалий рух — 12f спринт 0..11
  const walkShort = new Set();
  for (let t = 0; t < 22; t++) walkShort.add(sample({ st: 'walk', t, vx: 1.4, face: 1 }));
  assert.deepEqual([...walkShort].sort((a, b) => a - b), [36, 37, 38, 39]);

  const runSustained = new Set();
  for (let t = 22; t < 64; t++) runSustained.add(sample({ st: 'walk', t, vx: 1.4, face: 1 }));
  assert.equal(runSustained.size, 12, 'Тривалий рух уперед має проходити всі 12 фаз спринту');

  // Відступ назад — виключно біомеханічний крок назад 40..43
  const walkBack = new Set();
  for (let t = 0; t < 60; t++) walkBack.add(sample({ st: 'walk', t, vx: -1.1, face: 1 }));
  assert.deepEqual([...walkBack].sort((a, b) => a - b), [40, 41, 42, 43]);

  // Перевіряємо всі 17 прийомів Супермена: зміна кадру на першому активному такті su
  for (const [mv, m] of Object.entries(CHARS[0].moves)) {
    const atk = t => sample({ st: 'atk', mv, t });
    for (let t = 0; t < m.su + m.ac + m.rc; t++) atk(t);
    assert.notEqual(atk(m.su - 1), atk(m.su), `Прийом ${mv} має змінити позу на su`);
    if (m.untilLand) for (let rt = 0; rt < m.rc; rt++) sample({ st: 'atk', mv, t: 50, rt });
  }

  for (const st of ['stand', 'dash', 'crouch', 'block', 'bstun', 'jump', 'hit', 'air_hit', 'down', 'getup', 'dizzy', 'grab_try', 'grab_att', 'ultra_att', 'win', 'fin_att', 'fin_vic']) {
    for (let t = 0; t < 165; t++) {
      for (const d of [-1, 1]) {
        for (const variant of (st === 'fin_att' ? [0, 1, 2] : [0])) {
          sample({ st, t, dd: d, vx: d, vy: d * 3, bc: d < 0, lowHit: d < 0, stun: 8 }, t, st === 'stand' && t < 3, variant, st === 'stand' && t < 4);
        }
      }
    }
  }
  // Також фіксуємо #51 (air_punch) як історичну позу в ряду 5, а всі 68 індексів мають бути валідними; перевіримо #60..#67 явно!
  assert.equal(superman2025Frame({ ch: 0, st: 'ultra_att', t: 30, face: 1 }, 30), 60);
  assert.equal(superman2025Frame({ ch: 0, st: 'fin_att', t: 150, face: 1 }, 150, false, 0), 61);
  assert.equal(superman2025Frame({ ch: 0, st: 'fin_att', t: 120, face: 1 }, 120, false, 1), 62);
  assert.equal(superman2025Frame({ ch: 0, st: 'fin_att', t: 120, face: 1 }, 120, false, 2), 63);
  assert.equal(superman2025Frame({ ch: 0, st: 'grab_try', t: 4, face: 1 }, 4), 68);
  assert.equal(superman2025Frame({ ch: 0, st: 'atk', mv: 'z_jp', t: 8, rt: -1, face: 1 }, 8), 65);
  assert.equal(superman2025Frame({ ch: 0, st: 'stand', t: 3, face: 1 }, 3, false, 0, true), 66);
  assert.equal(superman2025Frame({ ch: 0, st: 'bstun', t: 3, bc: false, face: 1 }, 3), 67);
  // Повний цикл повітряного захвату T01..T06 (підйом за комірець #75, лазер #74/#75, дуга кидка #71/#72/#73/#78, посадка #79)
  const grabFrames = new Set();
  for (let t = 0; t < 62; t++) grabFrames.add(sample({ st: 'grab_att', t }));
  assert.deepEqual([...grabFrames].sort((a, b) => a - b), [68, 69, 70, 71, 72, 73, 74, 75, 78, 79]);
  assert.ok(used.size >= SM25_POSES - 4, `Очікувалось покриття активних поз (резерв #51/#64/#76/#77), отримано ${used.size}`);

  // Перевірка 1:1 рендеру без перекручування стрибка + P2 Solar Black Suit (шкіра й плащ незмінні, синій костюм темнішає)
  const dummyAtlas = new Uint32Array(SM25_CELL * SM25_COLS * SM25_CELL * SM25_ROWS);
  const cell20 = Math.floor(20 / SM25_COLS) * SM25_CELL * SM25_CELL * SM25_COLS + (20 % SM25_COLS) * SM25_CELL;
  const skinPx = ((255 << 24) | (150 << 16) | (180 << 8) | 228) >>> 0; // warm skin R=228, G=180, B=150
  const capePx = ((255 << 24) | (38 << 16) | (42 << 8) | 200) >>> 0;   // crimson cape R=200, G=42, B=38
  const suitPx = ((255 << 24) | (210 << 16) | (130 << 8) | 38) >>> 0;  // cerulean blue suit R=38, G=130, B=210
  dummyAtlas[cell20 + 90 * SM25_CELL * SM25_COLS + 144] = skinPx;
  dummyAtlas[cell20 + 110 * SM25_CELL * SM25_COLS + 144] = capePx;
  dummyAtlas[cell20 + 130 * SM25_CELL * SM25_COLS + 144] = suitPx;

  const b0 = new PixBuf();
  const bRot = new PixBuf();
  drawSuperman2025(b0, dummyAtlas, { ch: 0, st: 'jump', t: 4, vy: 5, face: 1, air: true }, { rot: 0 }, 4, false);
  drawSuperman2025(bRot, dummyAtlas, { ch: 0, st: 'jump', t: 4, vy: 5, face: 1, air: true }, { rot: 180 }, 4, false);
  assert.deepEqual(b0.d, bRot.d, 'Стрибок Супермена 2025 не має обертатися від pose.rot');

  const bAlt = new PixBuf();
  drawSuperman2025(bAlt, dummyAtlas, { ch: 0, st: 'jump', t: 4, vy: 5, face: 1, air: true }, { rot: 0 }, 4, true);
  const u0 = new Uint32Array(b0.d.buffer);
  const uAlt = new Uint32Array(bAlt.d.buffer);
  const skinPos = u0.indexOf(skinPx);
  const capePos = u0.indexOf(capePx);
  const suitPos = u0.indexOf(suitPx);
  assert.ok(skinPos >= 0 && capePos >= 0 && suitPos >= 0);
  assert.equal(uAlt[skinPos], skinPx, 'Шкіра P2 Solar Black Suit не має змінюватися');
  assert.equal(uAlt[capePos], capePx, 'Червоний плащ P2 Solar Black Suit має лишатися червоним');
  const si = suitPos * 4;
  assert.ok(bAlt.d[si + 2] < 100 && Math.abs(bAlt.d[si + 2] - bAlt.d[si]) < 25, 'Синій костюм P2 має перетворюватися на темно-обсидіановий');
});
