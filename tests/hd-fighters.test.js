import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CHARS, ROSTER, FINISHERS } from '../public/js/sim/data.js';
import { supergirl2026Frame } from '../public/js/render/supergirl-2026-atlas.js';
import { maryEmbreyFrame, loadMaryEmbrey } from '../public/js/render/mary-embrey-atlas.js';

function readWebpSize(path) {
  const buf = fs.readFileSync(path);
  assert.ok(buf.length > 50_000, `${path} too small`);
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return [w, h];
  }
  if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return [1 + (bits & 0x3fff), 1 + ((bits >> 14) & 0x3fff)];
  }
  if (chunk === 'VP8 ') {
    return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
  }
  throw new Error(`Unsupported WebP chunk ${chunk} in ${path}`);
}

test('Супергьорл 2026 HD і Мері Ембрі HD підключені в ROSTER із валідними розмірами WebP, межами та per-pose anchor', () => {
  assert.equal(ROSTER[2].atlas, 'supergirl-2026');
  assert.equal(ROSTER[3].atlas, 'mary-embrey');
  assert.equal(CHARS[3].fin.name, 'ФУРА ЛОС-АНДЖЕЛЕСА');

  assert.deepEqual(readWebpSize('public/sprites/supergirl-2026-hd.webp'), [3456, 3456]);
  assert.deepEqual(readWebpSize('public/sprites/supergirl-2026-hd-ext.webp'), [3456, 864]);
  assert.deepEqual(readWebpSize('public/sprites/mary-embrey-hd.webp'), [3456, 3456]);
  assert.deepEqual(readWebpSize('public/sprites/mary-embrey-hd-ext.webp'), [3456, 864]);
  const [fw, fh] = readWebpSize('public/sprites/mary-fatality-truck.webp');
  assert.ok(fw >= 900 && fh >= 400);

  const [tw, th] = readWebpSize('public/sprites/mary-truck-parts.webp');
  const partsMeta = JSON.parse(fs.readFileSync('public/sprites/mary-truck-parts.json', 'utf8'));
  assert.deepEqual(partsMeta.size, [tw, th]);
  assert.equal(Object.keys(partsMeta.parts).length, 8);
  assert.equal(partsMeta.assembly.length, 12);
  for (const [name, p] of Object.entries(partsMeta.parts)) {
    assert.ok(p.x >= 0 && p.y >= 0 && p.w > 0 && p.h > 0 && p.x + p.w <= tw && p.y + p.h <= th, `${name} bounds`);
  }
  for (const item of partsMeta.assembly) {
    assert.ok(partsMeta.parts[item.name], `assembly part ${item.name} missing`);
    assert.ok(Number.isFinite(item.x) && Number.isFinite(item.y) && item.w > 0 && item.h > 0);
  }

  for (const [jsonPath, ch, frameFn, expectedRows, expectedPoses] of [
    ['public/sprites/supergirl-2026-hd.json', 2, supergirl2026Frame, 8, 77],
    ['public/sprites/mary-embrey-hd.json', 3, maryEmbreyFrame, 8, 77],
  ]) {
    const meta = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    assert.deepEqual(meta.cell, [432, 432]);
    assert.equal(meta.cols, 8);
    assert.equal(meta.rows, expectedRows);
    assert.equal(Object.keys(meta.poses).length, expectedPoses);
    assert.equal(meta.qa.clipped_frames, 0);
    assert.equal(meta.qa.total_green_halo, 0);
    assert.equal(meta.qa.total_magenta_halo, 0);
    assert.equal(meta.qa.max_head_y_delta, 0);

    for (const [name, p] of Object.entries(meta.poses)) {
      assert.ok(Array.isArray(p.anchor) && p.anchor.length === 2, `${name} anchor`);
      assert.ok(Number.isFinite(p.anchor[0]) && p.anchor[0] >= 0 && p.anchor[0] <= 432, `${name} apx`);
      assert.ok(Number.isFinite(p.anchor[1]) && p.anchor[1] >= 0 && p.anchor[1] <= 432, `${name} apy`);
      assert.ok(p.col >= 0 && p.col < 8 && p.row >= 0 && p.row < expectedRows, `${name} grid`);
    }

    for (const [mv, m] of Object.entries(CHARS[ch].moves)) {
      const id = frameFn({ ch, st: 'atk', mv, t: m.su, rt: -1, face: 1, vx: 0, vy: 0 }, 0);
      assert.ok(Number.isInteger(id) && id >= 0 && id < expectedPoses, `${mv} -> ${id}`);
    }
    for (let v = 0; v < FINISHERS[ch].length; v++) {
      const id = frameFn({ ch, st: 'fin_att', t: 55, face: 1, vx: 0, vy: 0 }, 0, false, v);
      assert.ok(Number.isInteger(id) && id >= 0 && id < expectedPoses, `fin v=${v} -> ${id}`);
    }
    // Перевіряємо всі основні стани
    for (const st of ['stand', 'walk', 'dash', 'block', 'bstun', 'crouch', 'jump', 'hit', 'air_hit', 'down', 'ko', 'getup', 'dizzy', 'grab_try', 'grab_att', 'grab_vic', 'drive', 'ultra_try', 'ultra_att', 'ultra_vic', 'win', 'fin_vic']) {
      const id = frameFn({ ch, st, t: 10, vx: 1.5, vy: 1, face: 1, dd: 1, bc: false, stun: 8 }, 10);
      assert.ok(Number.isInteger(id) && id >= 0 && id < expectedPoses, `st=${st} -> ${id}`);
    }
    const walkFwdSet = new Set();
    for (let t = 0; t < 60; t++) {
      walkFwdSet.add(frameFn({ ch, st: 'walk', t, vx: 1.5, face: 1 }, t));
    }
    assert.deepEqual([...walkFwdSet].sort((a, b) => a - b), [36, 37, 38, 39], `ch=${ch} хода вперед має лишатися 36..39 без спринту`);
    const backSet = new Set();
    for (let t = 0; t < 72; t++) {
      backSet.add(frameFn({ ch, st: 'walk', t, vx: -1.1, face: 1 }, t));
    }
    assert.equal(backSet.size, 4, `ch=${ch} має охоплювати 4 фази бойового відступу`);
    // Ривок уперед: гальмування #61 замість «коліна», повернення у #14; Drive старт #24
    assert.equal(frameFn({ ch, st: 'dash', t: 10, dd: 1, face: 1 }, 10), 61);
    assert.equal(frameFn({ ch, st: 'dash', t: 13, dd: 1, face: 1 }, 13), 14);
    assert.equal(frameFn({ ch, st: 'drive', t: 4, face: 1 }, 4), 24);
  }

  const k2 = CHARS[2].moves.sg_k2;
  assert.equal(supergirl2026Frame({ ch: 2, st: 'atk', mv: 'sg_k2', t: k2.su, rt: -1, face: 1 }, 0), 54);
  // Хвиля 2 Супергьорл (#60..#64)
  assert.equal(supergirl2026Frame({ ch: 2, st: 'bstun', t: 2, bc: false, face: 1 }, 0), 60);
  assert.equal(supergirl2026Frame({ ch: 2, st: 'bstun', t: 2, bc: true, face: 1 }, 0), 19);
  assert.equal(supergirl2026Frame({ ch: 2, st: 'block', t: 2, bc: false, face: 1 }, 0), 16);
  assert.equal(supergirl2026Frame({ ch: 2, st: 'stand', t: 3, face: 1 }, 0, false, 0, true), 61);
  assert.equal(supergirl2026Frame({ ch: 2, st: 'fin_att', t: 120, face: 1 }, 0, false, 0), 62);
  assert.equal(supergirl2026Frame({ ch: 2, st: 'fin_att', t: 120, face: 1 }, 0, false, 1), 63);
  assert.equal(supergirl2026Frame({ ch: 2, st: 'fin_att', t: 120, face: 1 }, 0, false, 2), 64);
  // Хвиля 2 Мері Ембрі (#60..#64)
  assert.equal(maryEmbreyFrame({ ch: 3, st: 'bstun', t: 2, bc: false, face: 1 }, 0), 60);
  assert.equal(maryEmbreyFrame({ ch: 3, st: 'bstun', t: 2, bc: true, face: 1 }, 0), 19);
  assert.equal(maryEmbreyFrame({ ch: 3, st: 'block', t: 2, bc: false, face: 1 }, 0), 16);
  assert.equal(maryEmbreyFrame({ ch: 3, st: 'stand', t: 3, face: 1 }, 0, false, 0, true), 61);
  assert.equal(maryEmbreyFrame({ ch: 3, st: 'fin_att', t: 120, face: 1 }, 0, false, 0), 62);
  assert.equal(maryEmbreyFrame({ ch: 3, st: 'fin_att', t: 120, face: 1 }, 0, false, 1), 63);
  assert.equal(maryEmbreyFrame({ ch: 3, st: 'fin_att', t: 120, face: 1 }, 0, false, 2), 64);
});

test('hd-atlas dissolve скидає globalAlpha та fillStyle після tint (без 42% привида)', async () => {
  const ops = [];
  const mockCtx = {
    globalCompositeOperation: 'source-over',
    globalAlpha: 1,
    fillStyle: '#000000',
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high',
    clearRect() {},
    drawImage() {},
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() { ops.push({ op: this.globalCompositeOperation, alpha: this.globalAlpha, fill: this.fillStyle }); },
  };
  const prevDoc = globalThis.document;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => mockCtx }) };
  try {
    const { drawHdFighter } = await import(`../public/js/render/hd-atlas.js?t=${Date.now()}`);
    const atlas = { img: {}, altImg: {}, cellW: 432, cellH: 432, cols: 8, anchors: [[216, 408]], defaultAnchor: [216, 408] };
    drawHdFighter(mockCtx, atlas, 0, 100, 100, 1, 1, false, { tint: [[255, 190, 120], 0.58], dissolve: 1, fromTop: false });
    const destOut = ops.filter((o) => o.op === 'destination-out');
    assert.ok(destOut.length >= 1, 'має викликатись destination-out');
    for (const call of destOut) {
      assert.equal(call.alpha, 1, 'destination-out має працювати з globalAlpha=1');
      assert.equal(call.fill, '#000000', 'destination-out має працювати з непрозорим fillStyle');
    }
    assert.equal(mockCtx.globalCompositeOperation, 'source-over');
  } finally {
    globalThis.document = prevDoc;
  }
});

test('loadMaryEmbrey повертає справний атлас Мері навіть при 404/відмові файлів фури', async () => {
  const res = await loadMaryEmbrey({
    loadHdAtlas: async () => ({ img: 'MARY', altImg: 'MARY', cellW: 432, cellH: 432, cols: 8, anchors: [] }),
    loadImage: async () => { throw new Error('404 truck'); },
    fetch: async () => ({ ok: false, status: 404 }),
  });
  assert.equal(res.img, 'MARY');
  assert.equal(res.truckImg, null);
  assert.equal(res.truckParts, null);
});

test('Rotated AABB обмежує нижній край повернутого причепа над підлогою', () => {
  const lw = 304 * 0.80, lh = 128 * 0.80, ang = -0.88, groundY = 666;
  const halfH = Math.abs(Math.sin(ang)) * (lw / 2) + Math.abs(Math.cos(ang)) * (lh / 2);
  const floorLim = groundY - halfH;
  assert.ok(floorLim + halfH <= groundY + 1e-6);
  assert.ok(halfH > 120, `expected rotated halfH > 120, got ${halfH}`);
});
