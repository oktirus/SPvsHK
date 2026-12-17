// Мініатюрний піксельний растеризатор: малює капсули, диски й багатокутники у буфер RGBA
// без згладжування. Спрайти героїв збираються з цих примітивів щокадру (процедурний піксель-арт).

export const DETAIL = 4;
export const SPR_W = 120 * DETAIL, SPR_H = 112 * DETAIL, SPR_OX = 60 * DETAIL, SPR_OY = 88 * DETAIL; // розмір буфера і точка «ступні»

export class PixBuf {
  constructor(w = SPR_W, h = SPR_H) {
    this.w = w; this.h = h;
    this.d = new Uint8ClampedArray(w * h * 4);
  }
  clear() { this.d.fill(0); }
  set(x, y, c) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4, d = this.d;
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
  }
  // Локальні координати героя (x уперед, y вгору від підлоги) → пікселі буфера.
  px(x, y, c) { this.set(Math.round(SPR_OX + x * DETAIL), Math.round(SPR_OY - y * DETAIL), c); }

  // Капсула з двотоновим «cel»-затіненням: нижній/задній бік темніший.
  capsule(ax, ay, bx, by, r, col, shade, outline) {
    ax *= DETAIL; ay *= DETAIL; bx *= DETAIL; by *= DETAIL; r *= DETAIL;
    const X0 = SPR_OX + ax, Y0 = SPR_OY - ay, X1 = SPR_OX + bx, Y1 = SPR_OY - by;
    const ro = outline ? r + 1 : r;
    const minX = Math.floor(Math.min(X0, X1) - ro), maxX = Math.ceil(Math.max(X0, X1) + ro);
    const minY = Math.floor(Math.min(Y0, Y1) - ro), maxY = Math.ceil(Math.max(Y0, Y1) + ro);
    const dx = X1 - X0, dy = Y1 - Y0, len2 = dx * dx + dy * dy || 1e-6;
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      let t = ((x - X0) * dx + (y - Y0) * dy) / len2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = X0 + dx * t, cy = Y0 + dy * t, ox = x - cx, oy = y - cy, dd = ox * ox + oy * oy;
      if (dd <= r * r) this.set(x, y, shade && (oy * 0.8 - ox * 0.45 > r * 0.32) ? shade : col);
      else if (outline && dd <= ro * ro) this.set(x, y, outline);
    }
  }
  disc(cx, cy, r, col, shade, outline) { this.capsule(cx, cy, cx, cy, r, col, shade, outline); }

  // Заповнення між парами перетинів, включно з увігнутими контурами.
  // Функція кольору отримує координати пікселя всередині полігона.
  poly(pts, col) {
    const P = pts.map(([x,y]) => [SPR_OX + x * DETAIL, SPR_OY - y * DETAIL]);
    let lo = this.h, hi = 0;
    for (const [,y] of P) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
    const xs = [], sample = typeof col === 'function' ? col : null;
    for (let y = Math.ceil(lo); y < hi; y++) {
      xs.length = 0;
      for (let i = 0; i < P.length; i++) {
        const a = P[i], b = P[(i + 1) % P.length];
        if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
      }
      xs.sort((a,b) => a-b);
      for (let i = 0; i < xs.length; i += 2) {
        const start = Math.ceil(xs[i]);
        if (sample) {
          for (let x = start; x < xs[i+1]; x++) {
            const color = sample(x,y);
            if (color) this.set(x,y,color);
          }
        } else {
          for (let x = start; x < xs[i+1]; x++) this.set(x,y,col);
        }
      }
    }
  }

  line(ax, ay, bx, by, col) {
    ax *= DETAIL; ay *= DETAIL; bx *= DETAIL; by *= DETAIL;
    let x0 = Math.round(SPR_OX + ax), y0 = Math.round(SPR_OY - ay);
    const x1 = Math.round(SPR_OX + bx), y1 = Math.round(SPR_OY - by);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let n = 0; n < 400; n++) {
      this.set(x0, y0, col);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  // Темний контур довкола всього силуету.
  outline(col) {
    const { w, h, d } = this, src = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) src[i] = d[i * 4 + 3];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (src[i]) continue;
      if ((x > 0 && src[i - 1]) || (x < w - 1 && src[i + 1]) || (y > 0 && src[i - w]) || (y < h - 1 && src[i + w])) this.set(x, y, col);
    }
  }

  // --- пост-ефекти для добивань ---
  silhouette(col) {
    const d = this.d;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; }
  }
  tint(col, k) {
    const d = this.d;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]) {
      d[i] += (col[0] - d[i]) * k; d[i + 1] += (col[1] - d[i + 1]) * k; d[i + 2] += (col[2] - d[i + 2]) * k;
    }
  }
  // Розчинення: прибирає частку p пікселів за стабільним шумом; fromTop — згори донизу.
  dissolve(p, fromTop) {
    const { w, h, d } = this;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!d[i + 3]) continue;
      let n = ((x * 73856093) ^ (y * 19349663)) >>> 0; n = (n % 1000) / 1000;
      const k = fromTop ? n * 0.35 + (y / h) * 0.65 : n;
      if (k < p) d[i + 3] = 0;
    }
  }
}

// Колір: '#rrggbb' → [r,g,b]
export function hex(s) {
  const n = parseInt(s.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
