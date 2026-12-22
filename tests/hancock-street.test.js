import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { step, BTN } from '../public/js/sim/core.js';
import { CHARS, COMBOS, ROSTER } from '../public/js/sim/data.js';
import {
  STREET_CELL, STREET_COLS, STREET_ROWS, STREET_POSES,
  streetHancockFrame, drawStreetHancock,
} from '../public/js/render/hancock-street-atlas.js';
import { PixBuf } from '../public/js/render/pixel.js';
import { fightSession, runSeq } from './helpers.js';

const slotIndex = ROSTER.findIndex(r => r.atlas === 'hancock-street');

test('Хенкок (Вуличний V2) зареєстрований у ROSTER зі спільним ch=1 і вибирається обома гравцями', () => {
  assert.ok(slotIndex >= 0, 'Слот hancock-street має бути у ROSTER');
  assert.equal(ROSTER[slotIndex].ch, 1);
  assert.equal(ROSTER[slotIndex].name, 'ХЕНКОК');
  const s = fightSession(slotIndex, slotIndex);
  assert.deepEqual(s.F.map(f => f.ch), [1, 1]);
  assert.deepEqual(s.sel.map(p => p.c), [slotIndex, slotIndex]);
});

test('Хенкок 4 V2 не змінює симуляцію бою, комбо та добивань', () => {
  for (const combo of COMBOS[1]) {
    const base = fightSession(1, 0);
    const street = fightSession(slotIndex, 0);
    for (const s of [base, street]) { s.F[0].x = 260; s.F[1].x = 282; }
    runSeq(base, combo.seq, 0, s => {
      step(street, ...s.prev);
      assert.deepEqual(street.F, s.F);
      assert.deepEqual(street.pr, s.pr);
      assert.deepEqual(street.ev, s.ev);
    });
  }
  const a = fightSession(1, 0), b = fightSession(slotIndex, 0);
  for (const s of [a, b]) { s.wins[0] = 1; s.F[0].x = 260; s.F[1].x = 282; s.F[1].hp = 1; }
  for (let t = 0; t < 210; t++) {
    const input = t === 0 ? BTN.P : a.ph === 'finish' ? BTN.H : 0;
    step(a, input, 0); step(b, input, 0);
    assert.deepEqual(a.F, b.F);
    assert.deepEqual(a.fin, b.fin);
  }
  assert.equal(b.ph, 'matchEnd');
  assert.equal(b.sel[b.win].c, slotIndex);
});

test('Атлас Хенкока 4 V2 існує (2880×2592 PNG), покриває всі 81 позу (включно з реакціями, T02..T05 і Wave 2 #75..#80), бойовий крок, 12f спринт, прямий стрибок і P2-реколор', () => {
  const pngPath = new URL('../public/sprites/hancock-street.png', import.meta.url);
  const raw = fs.readFileSync(pngPath);
  assert.equal(raw.readUInt32BE(16), STREET_CELL * STREET_COLS);
  assert.equal(raw.readUInt32BE(20), STREET_CELL * STREET_ROWS);

  const used = new Set();
  const sample = (f, time = f.t, landed = false) => {
    const id = streetHancockFrame({ ch: 1, face: 1, rt: -1, ...f }, time, landed);
    assert.ok(Number.isInteger(id) && id >= 0 && id < STREET_POSES, `invalid frame ${id}`);
    used.add(id);
    return id;
  };

  // Короткий крок уперед — вертикальна бойова хода 36..39; тривалий рух — 12f спринт 0..11
  const walkShort = new Set();
  for (let t = 0; t < 22; t++) walkShort.add(sample({ st: 'walk', t, vx: 1.1, face: 1 }));
  assert.deepEqual([...walkShort].sort((a, b) => a - b), [36, 37, 38, 39]);

  const runSustained = new Set();
  for (let t = 22; t < 64; t++) runSustained.add(sample({ st: 'walk', t, vx: 1.1, face: 1 }));
  assert.equal(runSustained.size, 12, 'Тривалий рух уперед має проходити всі 12 фаз спринту');

  // Відступ назад — виключно вертикальна бойова хода назад 40..43 (жодного реверсу спринту!)
  const walkBack = new Set();
  for (let t = 0; t < 60; t++) walkBack.add(sample({ st: 'walk', t, vx: -0.9, face: 1 }));
  assert.deepEqual([...walkBack].sort((a, b) => a - b), [40, 41, 42, 43]);

  // Перевіряємо всі 17 прийомів: зміна кадру на першому активному такті su
  for (const [mv, m] of Object.entries(CHARS[1].moves)) {
    const atk = t => sample({ st: 'atk', mv, t });
    for (let t = 0; t < m.su + m.ac + m.rc; t++) atk(t);
    assert.notEqual(atk(m.su - 1), atk(m.su), `Прийом ${mv} має змінити позу на su`);
    if (m.untilLand) for (let rt = 0; rt < m.rc; rt++) sample({ st: 'atk', mv, t: 50, rt });
  }

  for (const st of ['stand', 'dash', 'crouch', 'block', 'bstun', 'jump', 'hit', 'air_hit', 'down', 'getup', 'dizzy', 'grab_vic', 'win', 'fin_att', 'fin_vic']) {
    for (let t = 0; t < 165; t++) {
      for (const d of [-1, 1]) {
        sample({ st, t, dd: d, vx: d, vy: d * 4.5, bc: d < 0, lowHit: d < 0, stun: 8, cHits: t % 3, y: d < 0 ? (t % 2 ? 10 : 24) : 28 }, t, st === 'stand' && t < 3);
      }
    }
  }
  // Wave 2: #75 block_impact, #76 brake_stop, #77 meteor_dive, #78 win_orbit, #79 win_meteor, #80 win_storm
  assert.equal(streetHancockFrame({ ch: 1, st: 'bstun', t: 2, bc: false, face: 1, rt: -1 }, 2), 75);
  assert.equal(streetHancockFrame({ ch: 1, st: 'stand', t: 2, face: 1, rt: -1 }, 2, false, 0, true), 76);
  assert.equal(streetHancockFrame({ ch: 1, st: 'fin_att', t: 55, face: 1, rt: -1 }, 55, false, 1), 77);
  assert.equal(streetHancockFrame({ ch: 1, st: 'fin_att', t: 120, face: 1, rt: -1 }, 120, false, 0), 78);
  assert.equal(streetHancockFrame({ ch: 1, st: 'fin_att', t: 120, face: 1, rt: -1 }, 120, false, 1), 79);
  assert.equal(streetHancockFrame({ ch: 1, st: 'fin_att', t: 120, face: 1, rt: -1 }, 120, false, 2), 80);
  used.add(76); used.add(77); used.add(78); used.add(79); used.add(80);
  // Резерв #69 (стара поза над головою) замінений на нову дугу кидка #67/#72/#73/#74
  assert.ok(used.size >= STREET_POSES - 1, `Очікувалось щонайменше ${STREET_POSES - 1} використаних поз (резерв #69), отримано ${used.size}`);

  // Перевірка 1:1 рендеру без перекручування стрибка (pose.rot=180 не змінює пікселі!)
  const dummyAtlas = new Uint32Array(STREET_CELL * STREET_COLS * STREET_CELL * STREET_ROWS);
  // Заповнюємо комірку #20 (jump_rise) теплим шкіряним пікселем (R=185,G=125,B=82) та сірим худі (R=88,G=90,B=96)
  const cell20 = Math.floor(20 / STREET_COLS) * STREET_CELL * STREET_CELL * STREET_COLS + (20 % STREET_COLS) * STREET_CELL;
  const skinPx = ((255 << 24) | (82 << 16) | (125 << 8) | 185) >>> 0;   // RGBA little-endian: R=185, G=125, B=82
  const clothPx = ((255 << 24) | (96 << 16) | (90 << 8) | 88) >>> 0;    // RGBA little-endian: R=88, G=90, B=96
  dummyAtlas[cell20 + 100 * STREET_CELL * STREET_COLS + 144] = skinPx;
  dummyAtlas[cell20 + 140 * STREET_CELL * STREET_COLS + 144] = clothPx;

  const b0 = new PixBuf();
  const bRot = new PixBuf();
  drawStreetHancock(b0, dummyAtlas, { ch: 1, st: 'jump', t: 4, vy: 5, face: 1, air: true }, { rot: 0 }, 4, false);
  drawStreetHancock(bRot, dummyAtlas, { ch: 1, st: 'jump', t: 4, vy: 5, face: 1, air: true }, { rot: 180 }, 4, false);
  assert.deepEqual(b0.d, bRot.d, 'Стрибок Хенкока 4 не має обертатися від pose.rot');

  // Перевірка вибіркового P2-реколору: шкіра лишається незмінною, сірий одяг синіє
  const bAlt = new PixBuf();
  drawStreetHancock(bAlt, dummyAtlas, { ch: 1, st: 'jump', t: 4, vy: 5, face: 1, air: true }, { rot: 0 }, 4, true);
  const idxOf = (pxVal, buf) => {
    const u32 = new Uint32Array(buf.d.buffer);
    return u32.indexOf(pxVal);
  };
  const skinPos = idxOf(skinPx, b0);
  const clothPos = idxOf(clothPx, b0);
  assert.ok(skinPos >= 0 && clothPos >= 0);
  // Шкіра на P2 має бути точно такою самою
  assert.equal(new Uint32Array(bAlt.d.buffer)[skinPos], skinPx, 'Шкіра P2 не має синіти');
  // Одяг на P2 має стати синішим (B > R)
  const ci = clothPos * 4;
  assert.ok(bAlt.d[ci + 2] > bAlt.d[ci] + 30, 'Одяг P2 має перефарбовуватися в кобальтово-синій');
});
