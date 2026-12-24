import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { HK_LIMBS, STREET_CELL, STREET_COLS, STREET_ROWS, STREET_POSES } from '../public/js/render/hancock-street-atlas.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function decodePngRgba(filePath) {
  const buf = fs.readFileSync(filePath);
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  const idat = [];
  let off = 8;
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    if (type === 'IDAT') idat.push(buf.subarray(off + 8, off + 8 + len));
    off += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * 4;
  const out = Buffer.alloc(h * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  let pos = 0;
  for (let y = 0; y < h; y++) {
    const f = raw[pos++];
    const rowStart = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[pos++];
      const a = x >= 4 ? out[rowStart + x - 4] : 0;
      const b = y > 0 ? out[rowStart - stride + x] : 0;
      const c = x >= 4 && y > 0 ? out[rowStart - stride + x - 4] : 0;
      out[rowStart + x] = (val + (f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? ((a + b) >> 1) : paeth(a, b, c))) & 255;
    }
  }
  return { w, h, data: out };
}

test('Усі координати ударних кінцівок у HK_LIMBS реально лежать на непрозорих пікселях hancock-street.png', () => {
  const png = decodePngRgba(path.join(ROOT, 'public/sprites/hancock-street.png'));
  assert.equal(png.w, STREET_CELL * STREET_COLS);
  assert.equal(png.h, STREET_CELL * STREET_ROWS);

  const hdLimbs = {};
  for (const [idStr, [ux, uy]] of Object.entries(HK_LIMBS)) {
    const id = Number(idStr);
    if (id >= STREET_POSES) {
      hdLimbs[id] = [ux, uy];
      continue;
    }
    const col = id % STREET_COLS;
    const row = Math.floor(id / STREET_COLS);
    const cx = Math.round(144 + ux * 4);
    const cy = Math.round(270 - uy * 4);
    // Перевіряємо 5x5 окіл пікселів (бо виміряне середнє може лежати на 1px від краю пальців/кулака)
    let hit = false;
    for (let dy = -3; dy <= 3 && !hit; dy++) {
      for (let dx = -3; dx <= 3 && !hit; dx++) {
        const px = col * STREET_CELL + cx + dx;
        const py = row * STREET_CELL + cy + dy;
        if (px >= 0 && py >= 0 && px < png.w && py < png.h) {
          if (png.data[(py * png.w + px) * 4 + 3] > 60) hit = true;
        }
      }
    }
    assert.equal(hit, true, `HK_LIMBS[${id}] = [${ux}, ${uy}] (cell px ${cx},${cy}) не торкається непрозорого пікселя`);
  }
  if (Object.keys(hdLimbs).length > 0) {
    const py = `
import json, sys
from pathlib import Path
from PIL import Image
data = json.loads(sys.stdin.read())
meta = json.loads(Path(r'public/sprites/hancock-street-hd.json').read_text(encoding='utf-8'))
by_idx = {p['index']: p for p in meta['poses'].values()}
pages = [Image.open(Path(r'public/sprites') / pg['url']).convert('RGBA') for pg in meta['pages']]
for k, pt in data.items():
    idx = int(k); p = by_idx[idx]; apx, apy = p['anchor']
    px, py_ = round(apx + pt[0] * 6.0), round(apy - pt[1] * 6.0)
    a = pages[p['page']].getpixel((p['col']*432 + px, p['row']*432 + py_))[3]
    if a < 100: sys.exit(f'#{idx} alpha={a}')
print('OK')
`;
    const res = spawnSync('python', ['-c', py], { input: JSON.stringify(hdLimbs), encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr || res.stdout);
  }
});
