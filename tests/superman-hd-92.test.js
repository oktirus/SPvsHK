import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CHARS } from '../public/js/sim/data.js';
import { SM25_HD_POSES, superman2025Frame } from '../public/js/render/superman-2025-atlas.js';

function readWebpSize(path) {
  const buf = fs.readFileSync(path);
  assert.ok(buf.length > 50_000, `${path} too small`);
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    return [
      1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16)),
      1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16)),
    ];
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

test('Супермен 2025 HD WebP (#13): 2 сторінки <= 3456 px, 92 пози, усі проміжні #80..#91 підключено', () => {
  assert.equal(SM25_HD_POSES, 92);
  assert.deepEqual(readWebpSize('public/sprites/superman-2025-hd.webp'), [3456, 3456]);
  assert.deepEqual(readWebpSize('public/sprites/superman-2025-hd-ext.webp'), [3456, 1728]);

  const meta = JSON.parse(fs.readFileSync('public/sprites/superman-2025-hd.json', 'utf8'));
  assert.deepEqual(meta.cell, [432, 432]);
  assert.equal(meta.cols, 8);
  assert.equal(meta.total_poses, 92);
  assert.equal(Object.keys(meta.poses).length, 92);
  assert.equal(meta.qa.clipped_frames, 0);
  assert.ok(meta.qa.max_texture_px <= 4096);

  // Перевіряємо, що всі 12 нових проміжних поз (#80..#91) реально використовуються у прийомах!
  const used = new Set();
  for (const [mv, m] of Object.entries(CHARS[0].moves)) {
    for (let t = 0; t < m.su + m.ac + 4; t++) {
      used.add(superman2025Frame({ ch: 0, st: 'atk', mv, t, rt: -1, face: 1 }, 0));
    }
    for (let rt = 0; rt < (m.rc || 6); rt++) {
      used.add(superman2025Frame({ ch: 0, st: 'atk', mv, t: m.su + m.ac, rt, face: 1 }, 0));
    }
  }
  for (let id = 80; id <= 91; id++) {
    assert.ok(used.has(id), `Проміжна поза #${id} має використовуватись у CHARS[0].moves`);
  }
  // Прямий удар ногою (#84) та круговий (#85) більше НЕ ділять #54!
  assert.equal(superman2025Frame({ ch: 0, st: 'atk', mv: 'z_k', t: 1, rt: -1, face: 1 }, 0), 84);
  assert.equal(superman2025Frame({ ch: 0, st: 'atk', mv: 'z_k2', t: 1, rt: -1, face: 1 }, 0), 85);

  // Біг v13_final: рівний 20 FPS цикл (step=3, ticks=36) і єдиний якір [250, 408] на всіх 12 кадрах
  assert.ok(meta.qa.run_v13 && meta.qa.run_v13.max_scale <= 0.80, 'meta.qa.run_v13 має фіксувати Downscale-Only <= 0.80');
  for (let i = 0; i < 12; i++) {
    assert.deepEqual(meta.poses[`pose_${String(i).padStart(2, '0')}`].anchor, [250, 408]);
    assert.equal(superman2025Frame({ ch: 0, st: 'dash', dd: 1, running: true, t: 1 + i * 3, face: 1 }, 0), i);
  }
});
