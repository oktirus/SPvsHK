import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { SM25_CELL, SM25_COLS, SM25_EYES } from '../public/js/render/superman-2025-atlas.js';

// Мінімальний чистий PNG RGBA декодер (8-bit, non-interlaced, colorType=6) без сторонніх пакетів
function decodePngRgba(buf) {
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  const bitDepth = buf[24];
  const colorType = buf[25];
  assert.equal(bitDepth, 8, 'PNG має бути 8-bit');
  assert.equal(colorType, 6, 'PNG має бути RGBA (colorType=6)');
  const idat = [];
  let off = 8;
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    if (type === 'IDAT') idat.push(buf.subarray(off + 8, off + 8 + len));
    if (type === 'IEND') break;
    off += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const bpp = 4;
  const stride = w * bpp;
  const out = Buffer.alloc(h * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
  };
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[dst + x - bpp] : 0;
      const b = y > 0 ? out[dst - stride + x] : 0;
      const c = (y > 0 && x >= bpp) ? out[dst - stride + x - bpp] : 0;
      const v = raw[src + x];
      out[dst + x] = (
        f === 0 ? v
        : f === 1 ? (v + a)
        : f === 2 ? (v + b)
        : f === 3 ? (v + ((a + b) >> 1))
        : (v + paeth(a, b, c))
      ) & 255;
    }
  }
  return { w, h, data: out };
}

function getPx(img, cellIdx, x, y) {
  const ox = (cellIdx % SM25_COLS) * SM25_CELL;
  const oy = Math.floor(cellIdx / SM25_COLS) * SM25_CELL;
  const px = Math.round(x), py = Math.round(y);
  const i = ((oy + py) * img.w + (ox + px)) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]];
}

const isEyePixel = ([r, g, b, a]) => {
  if (a < 220) return false;
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  const redGlow = r >= 150 && r - g >= 35 && r - b >= 35; // #60 світяться червоні очі
  const darkIris = luma < 125;                             // #20/#44/#74/#75 темні зіниці
  return darkIris || redGlow;
};

test('Усі координати очей у SM25_EYES (#20, #44, #60, #74, #75) реально лежать на зіницях із урахуванням зсуву +2 px у drawSuperman2025', () => {
  const pngPath = new URL('../docs/legacy-sprites/superman-2025.png', import.meta.url);
  const img = decodePngRgba(fs.readFileSync(pngPath));
  const ids = [20, 44, 60, 74, 75];

  for (const id of ids) {
    const e = SM25_EYES[id];
    assert.ok(e, `SM25_EYES[${id}] має бути визначений`);
    const ipd = e.xR - e.xL;
    assert.ok(ipd >= 1.4 && ipd <= 2.4, `#${id}: міжзінична відстань ${ipd.toFixed(2)}u поза межами [1.4..2.4]`);

    // Реальна формула рендера drawSuperman2025: dy = SPR_OY + 2 - ANCHOR_Y -> cell_py = 270 - y * 4
    const py = 270 - e.y * 4;
    for (const [side, ux] of [['L', e.xL], ['R', e.xR]]) {
      const px = 144 + ux * 4;
      const rgba = getPx(img, id, px, py);
      // Додаткова перевірка: або сам піксель, або сусід у радіусі 1 px — реальна зіниця/червоне око, і САМ піксель НЕ світла шкіра чола (luma > 165 без червоного світіння)
      const selfLuma = 0.299 * rgba[0] + 0.587 * rgba[1] + 0.114 * rgba[2];
      const selfRed = rgba[0] >= 150 && rgba[0] - rgba[1] >= 35;
      assert.ok(rgba[3] >= 220, `#${id} eye ${side}: потрапляє в прозоре тло rgba=${rgba}`);
      assert.ok(selfLuma < 170 || selfRed, `#${id} eye ${side}: потрапляє на світлу шкіру чола/щоки (${ux}, ${e.y}) -> cell(${px.toFixed(1)}, ${py.toFixed(1)}) rgba=${rgba} luma=${selfLuma.toFixed(1)}`);

      let hitEye = isEyePixel(rgba);
      if (!hitEye) {
        for (const dy of [-1, 0, 1]) {
          for (const dx of [-1, 0, 1]) {
            if (isEyePixel(getPx(img, id, px + dx, py + dy))) hitEye = true;
          }
        }
      }
      assert.ok(hitEye, `#${id} eye ${side}: поруч немає зіниці чи червоного ока rgba=${rgba}`);
    }
  }
});
