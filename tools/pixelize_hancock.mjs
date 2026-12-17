// Хенкок 2: перетворення атласу 8×6 (комірка 181) на справжній піксель-арт.
// Порт ідей spriteforge/pixel.py (MIT, Noamcelermajer/comfyui-text-to-sprite-mcp), незалежна реалізація:
//   одна палітра на всі кадри (k-means в OKLab) → сітка з кроком `cell`, прив'язана до точки опори кадру
//   → найчастіший колір внутрішньої частини клітинки, непрозора, якщо ≥50% → прибирання сиріт і шуму.
// Без залежностей. Вхід не змінює. Використання:
//   node tools/pixelize_hancock.mjs [висота_у_пікселях=72] [кольорів=24] [вихід=public/sprites/hancock-2-pixel.png]
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateSync, deflateSync } from 'node:zlib';

const CELL = 181, COLS = 8, ROWS = 6;
const SRC = new URL('../public/sprites/hancock-2.png', import.meta.url);
const grid = Number(process.argv[2] ?? 72), K = Number(process.argv[3] ?? 24);
const OUT = new URL(process.argv[4] ?? '../public/sprites/hancock-2-pixel.png', import.meta.url);
if (!(grid >= 16 && grid <= 181) || !(K >= 2 && K <= 64)) throw Error('висота 16..181, кольорів 2..64');

// Точки опори з public/js/render/hancock.js (комірка → [x,y]); читаємо з файлу, щоб не розходились.
const anchors = JSON.parse('[' + /const anchors = \[([\s\S]*?)\n\];/.exec(readFileSync(new URL('../public/js/render/hancock.js', import.meta.url), 'utf8'))[1].replace(/\],?\s*$/, ']') + ']');

// ---------------------------------------------------------------- PNG
function decodePNG(buf) {
  let p = 8, w, h, ct; const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('ascii', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; if (d[8] !== 8 || d[12] || ct !== 6) throw Error('потрібен RGBA 8 біт без interlace'); }
    if (type === 'IDAT') idat.push(d);
    p += 12 + len;
  }
  const bpp = 4, raw = inflateSync(Buffer.concat(idat)), stride = w * bpp, out = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], s = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[y * stride + x - bpp] : 0, b = y ? out[(y - 1) * stride + x] : 0, c = x >= bpp && y ? out[(y - 1) * stride + x - bpp] : 0;
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
      out[y * stride + x] = (s[x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]) & 255;
    }
  }
  return { w, h, d: out };
}
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function encodePNG(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'ascii'); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ---------------------------------------------------------------- колір (OKLab, Ottosson 2020)
const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function oklab(r, g, b) {
  r = lin(r / 255); g = lin(g / 255); b = lin(b / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}
const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
// Детермінований ГПВЧ, щоб результат повторювався.
let seed = 42; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

function kmeans(rgbs, k, iters = 20) {
  const lab = rgbs.map(c => oklab(...c));
  const cen = [lab[Math.floor(rnd() * lab.length)]];
  const dist = new Float64Array(lab.length).fill(Infinity);
  while (cen.length < k) { // k-means++
    let sum = 0;
    for (let i = 0; i < lab.length; i++) { dist[i] = Math.min(dist[i], d2(lab[i], cen.at(-1))); sum += dist[i]; }
    let r = rnd() * sum, i = 0; while (i < lab.length - 1 && (r -= dist[i]) > 0) i++;
    cen.push(lab[i]);
  }
  let idx = new Int32Array(lab.length);
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < lab.length; i++) { let b = 0, bd = Infinity; for (let j = 0; j < k; j++) { const d = d2(lab[i], cen[j]); if (d < bd) { bd = d; b = j; } } idx[i] = b; }
    const acc = Array.from({ length: k }, () => [0, 0, 0, 0]);
    for (let i = 0; i < lab.length; i++) { const a = acc[idx[i]]; a[0] += lab[i][0]; a[1] += lab[i][1]; a[2] += lab[i][2]; a[3]++; }
    acc.forEach((a, j) => { if (a[3]) cen[j] = [a[0] / a[3], a[1] / a[3], a[2] / a[3]]; });
  }
  // Колір кластера — медіана реальних пікселів, щоб палітра містила кольори з малюнка.
  const pal = [];
  for (let j = 0; j < k; j++) {
    const m = [0, 1, 2].map(c => { const v = []; for (let i = 0; i < rgbs.length; i++) if (idx[i] === j) v.push(rgbs[i][c]); return v.length ? v.sort((a, b) => a - b)[v.length >> 1] : null; });
    if (m[0] !== null) pal.push(m);
  }
  return pal;
}

// ---------------------------------------------------------------- атлас
const img = decodePNG(readFileSync(SRC));
if (img.w !== COLS * CELL || img.h !== ROWS * CELL) throw Error('Невірний розмір атласу Хенкока');
const px = (x, y) => (y * img.w + x) * 4;
const solidAt = (x, y) => img.d[px(x, y) + 3] >= 128;

// Прямокутник вмісту кожної комірки.
const frames = [];
for (let id = 0; id < COLS * ROWS; id++) {
  const ox = (id % COLS) * CELL, oy = Math.floor(id / COLS) * CELL;
  let x0 = CELL, y0 = CELL, x1 = -1, y1 = -1;
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) if (solidAt(ox + x, oy + y)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (x1 < 0) throw Error('порожня комірка ' + id);
  frames.push({ id, ox, oy, x0, y0, x1, y1 });
}
const tallest = Math.max(...frames.map(f => f.y1 - f.y0 + 1));
const cell = tallest / grid; // крок сітки в пікселях атласу, спільний для всіх кадрів

// Одна палітра на весь атлас (вибірка для швидкості).
const sample = [];
for (let i = 0, n = 0; i < img.w * img.h; i++) if (img.d[i * 4 + 3] >= 128 && n++ % 7 === 0) sample.push([img.d[i * 4], img.d[i * 4 + 1], img.d[i * 4 + 2]]);
const pal = kmeans(sample, K), palLab = pal.map(c => oklab(...c));
const nearest = (r, g, b) => { const l = oklab(r, g, b); let bi = 0, bd = Infinity; for (let j = 0; j < palLab.length; j++) { const d = d2(l, palLab[j]); if (d < bd) { bd = d; bi = j; } } return bi; };

const out = Buffer.alloc(img.w * img.h * 4); // прозорий чорний
const stats = { cells: 0, orphans: 0, speckle: 0 };
for (const f of frames) {
  const [ax, ay] = anchors[f.id];
  // Сітка прив'язана до точки опори: пікселі не «пливуть» між кадрами однієї анімації.
  const gx0 = Math.floor((f.x0 - ax) / cell), gx1 = Math.ceil((f.x1 + 1 - ax) / cell);
  const gy0 = Math.floor((f.y0 - ay) / cell), gy1 = Math.ceil((f.y1 + 1 - ay) / cell);
  const W = gx1 - gx0, H = gy1 - gy0;
  const idx = new Int32Array(W * H).fill(-1);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const cx0 = ax + (gx0 + i) * cell, cy0 = ay + (gy0 + j) * cell, ix = cell * 0.2, iy = cell * 0.2;
    const hist = new Map(); let solid = 0, total = 0;
    for (let y = Math.max(0, Math.ceil(cy0 + iy)); y < Math.min(CELL, Math.floor(cy0 + cell - iy) + 1); y++)
      for (let x = Math.max(0, Math.ceil(cx0 + ix)); x < Math.min(CELL, Math.floor(cx0 + cell - ix) + 1); x++) {
        total++;
        if (!solidAt(f.ox + x, f.oy + y)) continue;
        solid++;
        const o = px(f.ox + x, f.oy + y), k = nearest(img.d[o], img.d[o + 1], img.d[o + 2]);
        hist.set(k, (hist.get(k) ?? 0) + 1);
      }
    if (total && solid * 2 >= total && hist.size) idx[j * W + i] = [...hist].sort((a, b) => b[1] - a[1])[0][0];
  }
  // clean(): сироти без 4-сусідів. despeckle(): піксель, схожий на колір ≥3 з 4 сусідів, бере його.
  const at = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? -1 : idx[j * W + i]);
  const keep = idx.slice();
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const c = at(i, j); if (c < 0) continue;
    const n = [at(i, j - 1), at(i, j + 1), at(i - 1, j), at(i + 1, j)];
    if (n.every(v => v < 0)) { keep[j * W + i] = -1; stats.orphans++; continue; }
    for (const k of new Set(n)) if (k >= 0 && k !== c && n.filter(v => v === k).length >= 3 && Math.sqrt(d2(palLab[c], palLab[k])) < 0.08) { keep[j * W + i] = k; stats.speckle++; break; }
  }
  // Запис: кожна піксельна клітинка заповнює свій блок атласу (розмір і якорі лишаються тими самими).
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const c = keep[j * W + i]; if (c < 0) continue;
    stats.cells++;
    const bx0 = Math.round(ax + (gx0 + i) * cell), bx1 = Math.round(ax + (gx0 + i + 1) * cell);
    const by0 = Math.round(ay + (gy0 + j) * cell), by1 = Math.round(ay + (gy0 + j + 1) * cell);
    for (let y = Math.max(0, by0); y < Math.min(CELL, by1); y++) for (let x = Math.max(0, bx0); x < Math.min(CELL, bx1); x++) {
      const o = px(f.ox + x, f.oy + y);
      out[o] = pal[c][0]; out[o + 1] = pal[c][1]; out[o + 2] = pal[c][2]; out[o + 3] = 255;
    }
  }
}
writeFileSync(OUT, encodePNG(img.w, img.h, out));
console.log(JSON.stringify({ out: decodeURIComponent(OUT.pathname).slice(1), grid, cell: +cell.toFixed(3), tallest, colours: pal.length, ...stats }));
