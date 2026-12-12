// Арена «Дахи над портом на світанку» — процедурний піксельний фон із паралаксом.
import { VIEW_W, VIEW_H, STAGE_W, FLOOR_Y } from '../sim/core.js';
import { ARENAS, PROP_POSITIONS } from '../sim/arenas.js';

function rng(seed) { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }
function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

const HORIZON = 126;
const FAR_K = 0.2, MID_K = 0.5;

export function buildStage(index = 0) {
  if (index) return buildAlternate(index);
  const r = rng(20261211);
  // --- небо ---
  const [sky, s] = mk(VIEW_W, VIEW_H);
  const bands = ['#171238', '#22184d', '#352062', '#522872', '#7a2f7a', '#a83d74', '#d2566a', '#ee7a5c', '#f9a35e', '#fdc873'];
  const bh = HORIZON / bands.length;
  bands.forEach((c, i) => {
    s.fillStyle = c; s.fillRect(0, Math.floor(i * bh), VIEW_W, Math.ceil(bh) + 1);
    if (i > 0) { s.fillStyle = bands[i - 1]; for (let x = 0; x < VIEW_W; x += 2) s.fillRect(x + (i % 2), Math.floor(i * bh), 1, 1); for (let x = 0; x < VIEW_W; x += 4) s.fillRect(x + 1, Math.floor(i * bh) + 1, 1, 1); }
  });
  for (let i = 0; i < 46; i++) { s.fillStyle = r() < 0.3 ? '#fff6d8' : '#b9a8e8'; s.fillRect(Math.floor(r() * VIEW_W), Math.floor(r() * 52), 1, 1); }
  // сонце, що сходить
  const sx = 214, sy = HORIZON + 4, sr = 27;
  for (let y = -sr; y <= 0; y++) {
    const w = Math.floor(Math.sqrt(sr * sr - y * y));
    if (y > -9 && (y + 9) % 4 === 0) continue;
    s.fillStyle = y < -17 ? '#fff3c4' : y < -8 ? '#ffe08a' : '#ffc866';
    s.fillRect(sx - w, sy + y, w * 2, 1);
  }
  // море
  s.fillStyle = '#3b2a6b'; s.fillRect(0, HORIZON, VIEW_W, VIEW_H - HORIZON);
  for (let y = HORIZON; y < HORIZON + 12; y++) for (let i = 0; i < 14; i++) {
    s.fillStyle = y % 2 ? '#f9a35e' : '#ffd58a';
    const w = 2 + Math.floor(r() * 6); s.fillRect(sx - 30 + Math.floor(r() * 60) - w / 2, y, w, 1);
  }

  // --- далекий план: порт із кранами ---
  const fw = VIEW_W + Math.ceil((STAGE_W - VIEW_W) * FAR_K) + 4;
  const [far, f] = mk(fw, VIEW_H);
  f.fillStyle = '#432a72';
  let x = 0;
  while (x < fw) {
    const w = 8 + Math.floor(r() * 16), h = 8 + Math.floor(r() * 26);
    f.fillRect(x, HORIZON + 4 - h, w, h + 8);
    f.fillStyle = '#ffd27a';
    for (let wy = HORIZON + 6 - h; wy < HORIZON; wy += 4) for (let wx = x + 2; wx < x + w - 1; wx += 3) if (r() < 0.22) f.fillRect(wx, wy, 1, 2);
    f.fillStyle = '#432a72';
    x += w + Math.floor(r() * 5);
  }
  const crane = (cx, hh) => {
    f.fillStyle = '#2f1d58';
    f.fillRect(cx, HORIZON + 4 - hh, 2, hh); f.fillRect(cx + 12, HORIZON + 4 - hh, 2, hh);
    f.fillRect(cx - 14, HORIZON + 2 - hh, 46, 2); f.fillRect(cx + 4, HORIZON - 6 - hh, 6, 6);
    for (let i = 0; i < hh; i += 6) { f.fillRect(cx, HORIZON + 4 - hh + i, 14, 1); }
    f.fillRect(cx - 12, HORIZON + 4 - hh, 1, 14); f.fillRect(cx - 14, HORIZON + 18 - hh, 5, 3);
    f.fillStyle = '#ff5a5a'; f.fillRect(cx + 6, HORIZON - 8 - hh, 1, 1);
  };
  crane(40, 52); crane(150, 60); crane(290, 48);

  // --- середній план: ближчі дахи ---
  const mw = VIEW_W + Math.ceil((STAGE_W - VIEW_W) * MID_K) + 4;
  const [mid, m] = mk(mw, VIEW_H);
  x = -4;
  while (x < mw) {
    const w = 26 + Math.floor(r() * 34), h = 14 + Math.floor(r() * 30), top = FLOOR_Y - 12 - h;
    m.fillStyle = '#241640'; m.fillRect(x, top, w, VIEW_H - top);
    m.fillStyle = '#33205a'; m.fillRect(x, top, w, 2);
    for (let wy = top + 6; wy < FLOOR_Y - 16; wy += 7) for (let wx = x + 3; wx < x + w - 4; wx += 6) {
      m.fillStyle = r() < 0.3 ? '#ffcf70' : r() < 0.2 ? '#6fd6ff' : '#1a0f30'; m.fillRect(wx, wy, 3, 4);
    }
    const kind = r();
    m.fillStyle = '#241640';
    if (kind < 0.35) { // водонапірна бочка
      m.fillRect(x + 6, top - 12, 12, 9); m.fillRect(x + 7, top - 3, 1, 3); m.fillRect(x + 16, top - 3, 1, 3);
      m.fillStyle = '#33205a'; m.fillRect(x + 6, top - 13, 12, 1);
    } else if (kind < 0.65) { // антена
      m.fillRect(x + w - 9, top - 18, 1, 18); m.fillRect(x + w - 12, top - 15, 7, 1); m.fillRect(x + w - 11, top - 11, 5, 1);
      m.fillStyle = '#ff5a5a'; m.fillRect(x + w - 9, top - 19, 1, 1);
    } else if (kind < 0.85) { // димар
      m.fillRect(x + 8, top - 8, 6, 8); m.fillStyle = '#33205a'; m.fillRect(x + 7, top - 9, 8, 2);
    }
    x += w + 3 + Math.floor(r() * 8);
  }

  // --- дах, на якому б'ються ---
  const [floor, g] = mk(STAGE_W, VIEW_H - FLOOR_Y + 20);
  const wallTop = 2, wallH = 14, fy = wallTop + wallH; // fy відповідає FLOOR_Y - 4
  g.fillStyle = '#6b3f63'; g.fillRect(0, wallTop, STAGE_W, wallH);
  g.fillStyle = '#9a6a86'; g.fillRect(0, wallTop, STAGE_W, 2);
  g.fillStyle = '#4b2a4a';
  for (let by = wallTop + 4; by < fy; by += 4) for (let bx = (by % 8 ? 0 : 5); bx < STAGE_W; bx += 10) g.fillRect(bx, by, 1, 3);
  for (let by = wallTop + 3; by < fy; by += 4) g.fillRect(0, by, STAGE_W, 1);
  g.fillStyle = '#3a2748'; g.fillRect(0, fy, STAGE_W, VIEW_H);
  g.fillStyle = '#4a3359'; g.fillRect(0, fy, STAGE_W, 2);
  const rows = [3, 7, 13, 21, 31];
  g.fillStyle = '#2c1c39';
  rows.forEach((ry, i) => {
    g.fillRect(0, fy + ry, STAGE_W, 1);
    const stepX = 18 + i * 7;
    for (let bx = (i % 2) * stepX / 2; bx < STAGE_W; bx += stepX) g.fillRect(Math.floor(bx), fy + ry, 1, (rows[i + 1] || 44) - ry);
  });
  for (let i = 0; i < 90; i++) { g.fillStyle = r() < 0.5 ? '#4a3359' : '#2c1c39'; g.fillRect(Math.floor(r() * STAGE_W), fy + 2 + Math.floor(r() * 26), 1 + Math.floor(r() * 2), 1); }
  // калюжі з відблиском світанку
  for (const px of [120, 300, 455]) { g.fillStyle = '#5b3d78'; g.fillRect(px, fy + 9, 22, 2); g.fillStyle = '#f9a35e'; g.fillRect(px + 5, fy + 9, 8, 1); }

  return { sky, far, mid, floor, fw, mw, clouds: Array.from({ length: 6 }, () => ({ x: r() * 400, y: 8 + r() * 50, w: 22 + r() * 30, v: 0.02 + r() * 0.05 })) };
}

function buildAlternate(index) {
  const r = rng(20261211 + index);
  const [sky, s] = mk(VIEW_W, VIEW_H);
  const [far, f] = mk(372, VIEW_H);
  const [mid, m] = mk(444, VIEW_H);
  const [floor, g] = mk(STAGE_W, 48);
  const palette = [
    ['#4c2630', '#f3a45f', '#83394b', '#512838', '#8e4840', '#f2a66e'],
    ['#101f35', '#306277', '#1c3b52', '#102333', '#294957', '#6de6cf'],
    ['#151b3d', '#536c98', '#283858', '#192541', '#3a485e', '#ecb468'],
    ['#171638', '#565379', '#3c425c', '#26273e', '#434051', '#a4d7e2'],
  ][index - 1];
  const [top, low, distant, near, ground, glow] = palette;
  const skyFade = s.createLinearGradient(0, 0, 0, 145);
  skyFade.addColorStop(0, top); skyFade.addColorStop(1, low);
  s.fillStyle = skyFade; s.fillRect(0, 0, VIEW_W, VIEW_H);
  const box = (ctx, color, x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  if (index === 1) {
    for (let dy = -16; dy <= 16; dy++) {
      const w = Math.floor(Math.sqrt(256 - dy * dy));
      box(s, '#ffe2a0', 222 - w, 61 + dy, w * 2, 1);
    }
    for (const [ctx, color, step] of [[f, distant, 46], [m, near, 83]]) {
      for (let x = -14; x < 450; x += step) {
        const y = 68 + Math.floor(r() * 43), w = step / 3;
        for (let i = 0; i < 9; i++) box(ctx, color, x - i * 2, y + 6 * i, w + 4 * i, 98 - 6 * i);
        for (let i = 0; i < 5; i++) box(ctx, distant, x - i, y + 15 + i * 9, w + 3 * i, 1);
      }
    }
  } else if (index === 2) {
    for (let x = 0; x < 380; x += 25) box(f, distant, x, 0, 4, 145);
    for (let x = -10; x < 450; x += 77) {
      box(m, near, x, 50, 61, 100);
      box(m, ground, x + 5, 58, 51, 65);
      box(m, '#185b62', x + 9, 64, 43, 53);
      box(m, glow, x + 16, 68, 2, 42);
      for (let y = 76; y < 116; y += 9) box(m, distant, x + 12, y, 37, 1);
      box(m, glow, x + 24, 128, 12, 2);
    }
  } else if (index === 3) {
    box(f, distant, 0, 104, 372, 50);
    for (let i = 0; i < 95; i++) box(f, low, Math.floor(r() * 372), 108 + Math.floor(r() * 37), 3 + Math.floor(r() * 12), 1);
    for (let x = -8; x < 445; x += 109) {
      box(m, near, x + 12, 49, 4, 96);
      box(m, near, x, 48, 83, 4);
      box(m, near, x + 70, 52, 1, 28);
      box(m, glow, x + 12, 46, 5, 2);
      box(m, near, x + 26, 111, 70, 34);
      box(m, distant, x + 28, 114, 66, 16);
      for (let q = x + 30; q < x + 94; q += 5) box(m, near, q, 115, 1, 14);
    }
  } else {
    for (let x = 8; x < 380; x += 66) {
      const y = 56 + Math.floor(r() * 25);
      for (let j = 0; j < 8; j++) box(f, distant, x - j, y + j * 7, 22 + j * 2, 95 - j * 7);
    }
    for (let x = 4; x < 445; x += 78) {
      box(m, near, x + 15, 83, 5, 63);
      box(m, near, x + 40, 83, 5, 63);
      for (let y = 82; y < 123; y += 6) box(m, distant, x + 11, y, 38, 3);
      box(m, glow, x + 15, 79, 30, 2);
      box(m, near, x, 122, 59, 25);
      box(m, glow, x + 23, 126, 14, 3);
    }
  }
  box(g, near, 0, 13, STAGE_W, 35);
  box(g, glow, 0, 19, STAGE_W, 1);
  box(g, ground, 0, 20, STAGE_W, 5);
  for (let x = 0; x < STAGE_W; x += 24) {
    box(g, ground, x, 28, 20, 2);
    if (index !== 1) box(g, distant, x + 16, 16, 5, 2);
  }
  return { sky, far, mid, floor, clouds: [] };
}

export function drawProp(ctx, arena, x, y, shot = false) {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = '#171124'; ctx.fillRect(x - 6, y - 6, 12, 9);
  ctx.fillStyle = arena.color;
  if (arena.arc) {
    ctx.fillRect(x - 5, y - 4, 9, 6); ctx.fillRect(x - 3, y - 6, 5, 7);
  } else if (arena.kind === 'crate') {
    ctx.fillRect(x - 5, y - 5, 10, 7);
    ctx.fillStyle = '#704339'; ctx.fillRect(x - 2, y - 4, 1, 5); ctx.fillRect(x + 2, y - 4, 1, 5);
  } else {
    const w = shot ? 16 : 8;
    ctx.fillRect(x - w / 2, y - 3, w, 5);
    ctx.fillStyle = '#fff6dd'; ctx.fillRect(x - w / 2 + 1, y - 1, w - 2, 1);
  }
}

export function drawProps(ctx, state, cam, time) {
  state.props.forEach((ready, i) => {
    if (!ready) return;
    const x = Math.round(PROP_POSITIONS[i] - cam);
    const arena = ARENAS[state.arena];
    drawProp(ctx, arena, x, FLOOR_Y - 3);
    ctx.fillStyle = arena.color;
    ctx.fillRect(x - 1, FLOOR_Y - 15 - (Math.floor(time / 14) % 2), 3, 2);
  });
}

export function drawStage(ctx, st, camX, time) {
  ctx.drawImage(st.sky, 0, 0);
  for (const c of st.clouds) {
    const x = ((c.x + time * c.v) % 420) - 60, y = Math.floor(c.y);
    ctx.fillStyle = '#8b4a86'; ctx.fillRect(Math.floor(x), y, Math.floor(c.w), 3);
    ctx.fillStyle = '#c46a86'; ctx.fillRect(Math.floor(x + 4), y - 2, Math.floor(c.w * 0.6), 2); ctx.fillRect(Math.floor(x + 8), y + 3, Math.floor(c.w * 0.5), 1);
  }
  ctx.drawImage(st.far, -Math.floor(camX * FAR_K), 0);
  ctx.drawImage(st.mid, -Math.floor(camX * MID_K), 0);
  ctx.drawImage(st.floor, -Math.floor(camX), FLOOR_Y - 20);
}
