// Арени 4K/HD («Дахи над портом», «Міський парк») з паралаксом, динамічними ефектами й інтерактивними предметами.
import { VIEW_W, VIEW_H, STAGE_W, FLOOR_Y } from '../sim/core.js';
import { ARENAS, arenaProps } from '../sim/arenas.js';

const ROOFTOP_PROP_INDEX = { ac: 0, brick: 1, barrel: 2, tank: 3 };
const PARK_PROP_INDEX = { bench: 0, trashbin: 1, hydrant: 2, scooter: 3 };
const PROP_CELL = 128;
const PROP_SIZE_U = 32; // 128 px / DETAIL(4) = 32 одиниці арени 1:1
const BREAK_CELL = 160;
const BREAK_SIZE_U = 40; // 160 px / DETAIL(4) = 40 одиниць арени 1:1

function loadImg(rel) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = new URL(rel, import.meta.url).href;
  });
}

export async function loadRooftopArt() {
  const [bg, floor, props, propsBreak, parkBg, parkFloor, parkProps, parkPropsBreak] = await Promise.all([
    loadImg('../../sprites/stage-rooftop-bg.webp'),
    loadImg('../../sprites/stage-rooftop-floor.webp'),
    loadImg('../../sprites/rooftop-props.png'),
    loadImg('../../sprites/rooftop-props-break.png'),
    loadImg('../../sprites/stage-park-bg.webp'),
    loadImg('../../sprites/stage-park-floor.webp'),
    loadImg('../../sprites/park-props.png'),
    loadImg('../../sprites/park-props-break.png'),
  ]);
  return { bg, floor, props, propsBreak, parkBg, parkFloor, parkProps, parkPropsBreak };
}

function rng(seed) { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }
function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

const HORIZON = 126;
const FAR_K = 0.2, MID_K = 0.5;

export function buildStage(index = 0) {
  const r = rng(20261211 + index);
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

  return { index, sky, far, mid, floor, fw, mw, clouds: Array.from({ length: 6 }, () => ({ x: r() * 400, y: 8 + r() * 50, w: 22 + r() * 30, v: 0.02 + r() * 0.05 })) };
}

function propSheetRef(kind, art) {
  if (!art) return null;
  if (ROOFTOP_PROP_INDEX[kind] != null && art.props) return { idx: ROOFTOP_PROP_INDEX[kind], props: art.props, brk: art.propsBreak };
  if (PARK_PROP_INDEX[kind] != null && art.parkProps) return { idx: PARK_PROP_INDEX[kind], props: art.parkProps, brk: art.parkPropsBreak };
  return null;
}

export function drawProp(ctx, arena, x, y, shot = false, art = null, kind = null, time = 0, dir = 1) {
  const k = kind ?? arena.kind;
  const ref = propSheetRef(k, art);
  if (ref) {
    const spriteIdx = ref.idx;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    if (shot) {
      ctx.translate(x, y);
      ctx.rotate(time * 0.24 * (dir || 1));
      ctx.drawImage(ref.props, spriteIdx * PROP_CELL, 0, PROP_CELL, PROP_CELL, -PROP_SIZE_U / 2, -PROP_SIZE_U / 2, PROP_SIZE_U, PROP_SIZE_U);
    } else {
      // Щільна контактна тінь точно під основою предмета (без зазору «паріння»)
      const rx = k === 'bench' ? 14.5 : k === 'ac' ? 12.5 : k === 'scooter' ? 11.5 : k === 'brick' ? 10.5 : k === 'trashbin' ? 9.5 : k === 'barrel' ? 8.5 : 7.5;
      ctx.fillStyle = 'rgba(10, 6, 22, 0.34)';
      ctx.beginPath();
      ctx.ellipse(x, y - 2.0, rx * 1.15, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(8, 4, 18, 0.48)';
      ctx.beginPath();
      ctx.ellipse(x, y - 2.2, rx * 0.85, 1.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(ref.props, spriteIdx * PROP_CELL, 0, PROP_CELL, PROP_CELL, x - PROP_SIZE_U / 2, y - 29.8, PROP_SIZE_U, PROP_SIZE_U);
    }
    ctx.restore();
    return;
  }
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = '#171124'; ctx.fillRect(x - 6, y - 6, 12, 9);
  ctx.fillStyle = arena.color;
  if (arena.arc) {
    ctx.fillRect(x - 5, y - 4, 9, 6); ctx.fillRect(x - 3, y - 6, 5, 7);
  } else if (k === 'crate') {
    ctx.fillRect(x - 5, y - 5, 10, 7);
    ctx.fillStyle = '#704339'; ctx.fillRect(x - 2, y - 4, 1, 5); ctx.fillRect(x + 2, y - 4, 1, 5);
  } else {
    const w = shot ? 16 : 8;
    ctx.fillRect(x - w / 2, y - 3, w, 5);
    ctx.fillStyle = '#fff6dd'; ctx.fillRect(x - w / 2 + 1, y - 1, w - 2, 1);
  }
}

export const ROOFTOP_PUDDLES = [
  { x: 68,  yOff: -3.5, rx: 14, ry: 2.2 },
  { x: 192, yOff: 9.5,  rx: 32, ry: 5.8 },
  { x: 310, yOff: -2.0, rx: 22, ry: 3.0 },
  { x: 350, yOff: 16.0, rx: 38, ry: 6.2 },
  { x: 492, yOff: -3.5, rx: 14, ry: 2.2 },
];

export function drawProps(ctx, state, cam, time, art = null, fighters = null) {
  const arena = ARENAS[state.arena];
  const items = arenaProps(arena);
  state.props.forEach((ready, i) => {
    if (!ready || !items[i]) return;
    const item = items[i];
    const x = item.x - cam;
    const isSprite = !!propSheetRef(item.kind, art);
    // Предмети лишаються біля парапету / балюстради (y = FLOOR_Y - 1), створюючи глибину відносно бійців
    drawProp(ctx, arena, x, isSprite ? FLOOR_Y - 1 : FLOOR_Y - 3, false, art, item.kind, time, 1);
    // Дистанційно-адаптивний індикатор предмета: спокійний здалеку, яскравий поблизу
    const minDist = fighters
      ? Math.min(...fighters.map((f) => Math.abs(f.x - item.x)))
      : 0;
    const near = minDist <= 56;
    const indAlpha = fighters ? (near ? 0.96 : 0.42) : 0.92;
    const sc = near ? 1.04 : 0.78;
    const bob = Math.sin(time * 0.14 + i) * (near ? 1.5 : 0.8);
    const offY = item.kind === 'brick' ? 22 : item.kind === 'bench' || item.kind === 'hydrant' ? 26 : item.kind === 'scooter' ? 32 : 30;
    const iy = isSprite ? FLOOR_Y - offY + bob : FLOOR_Y - 15 - (Math.floor(time / 14) % 2);
    ctx.save();
    ctx.globalAlpha = indAlpha;
    ctx.fillStyle = '#140d24';
    ctx.beginPath();
    ctx.moveTo(x, iy + 3.5 * sc); ctx.lineTo(x - 3.2 * sc, iy - 1 * sc); ctx.lineTo(x + 3.2 * sc, iy - 1 * sc); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = item.color || arena.color;
    ctx.beginPath();
    ctx.moveTo(x, iy + 2.4 * sc); ctx.lineTo(x - 2.2 * sc, iy - 0.5 * sc); ctx.lineTo(x + 2.2 * sc, iy - 0.5 * sc); ctx.closePath();
    ctx.fill();
    ctx.restore();
  });
}

export function drawPropBreak(ctx, b, cam, groundY, art) {
  const ref = propSheetRef(b.k, art);
  if (!ref || !ref.brk) return;
  const col = ref.idx;
  const row = b.t < 11 ? 0 : 1;
  const isBurst = b.k === 'tank' || b.k === 'hydrant';
  const scale = row === 0
    ? 0.94 + (b.t / 11) * (isBurst ? 0.28 : 0.18)
    : (isBurst ? 1.16 : 1.04) + ((b.t - 11) / Math.max(1, b.dur - 11)) * (isBurst ? 0.22 : 0.18);
  const alpha = b.t > b.dur - 11 ? Math.max(0, (b.dur - b.t) / 11) : 1;
  const x = b.x - cam + (b.dir || 1) * b.t * 0.30;
  const drop = row === 1 ? Math.min(Math.max(4, b.y - 6), (b.t - 11) * 1.35) : 0;
  const y = groundY - b.y + drop;
  const sz = BREAK_SIZE_U * scale;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(
    ref.brk,
    col * BREAK_CELL, row * BREAK_CELL, BREAK_CELL, BREAK_CELL,
    x - sz / 2, y - sz / 2, sz, sz,
  );
  ctx.restore();
}

export function drawHydrantSpill(ctx, sp, cam, gy) {
  const sx = sp.x - cam;
  const py = sp.y ?? gy;
  const grow = Math.min(1, sp.t / 14);
  const fade = sp.t > sp.dur - 36 ? Math.max(0, (sp.dur - sp.t) / 36) : 1;
  const rx = (sp.pipe ? (9 + grow * 11) : (13 + grow * 19)) * (0.88 + 0.12 * fade);
  const ry = (sp.pipe ? (2.0 + grow * 1.6) : (2.6 + grow * 2.4)) * (0.88 + 0.12 * fade);

  ctx.save();
  // Калюжа на асфальті або біля зірваної труби
  ctx.globalAlpha = 0.72 * fade;
  ctx.fillStyle = '#184266';
  ctx.beginPath();
  ctx.ellipse(sx, py + 0.6, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.58 * fade;
  ctx.fillStyle = '#4dc7ff';
  ctx.beginPath();
  ctx.ellipse(sx - 1.2, py + 0.4, rx * 0.74, ry * 0.66, 0, 0, Math.PI * 2);
  ctx.fill();

  const ripple = ((sp.t * 0.28) % 10) * 0.9;
  ctx.globalAlpha = 0.46 * fade * (1 - ripple / 10);
  ctx.strokeStyle = '#d6f7ff';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.ellipse(sx, py + 0.5, rx * 0.55 + ripple, ry * 0.55 + ripple * 0.18, 0, 0, Math.PI * 2);
  ctx.stroke();

  if (sp.pipe) {
    // Високий гейзер б'є саме зі зламаної труби біля балюстради (FLOOR_Y - 1), де стояв гідрант!
    const jetFade = Math.max(0, 1 - sp.t / (sp.dur * 0.92));
    if (jetFade > 0.04) {
      const jetH = (18 + 26 * jetFade) * (0.84 + 0.16 * Math.sin(sp.t * 0.48));
      // Зірваний фланець труби на землі
      ctx.globalAlpha = 0.94 * fade;
      ctx.fillStyle = '#8f251e';
      ctx.fillRect(sx - 3.0, py - 2.6, 6.0, 2.8);
      ctx.fillStyle = '#e0604c';
      ctx.fillRect(sx - 2.2, py - 3.2, 4.4, 1.1);

      // Природний пінистий стовп води з конусним розширенням і дугами бризок
      const topY = py - jetH;
      const gJet = ctx.createLinearGradient(sx, py - 2, sx, topY);
      gJet.addColorStop(0, 'rgba(220, 250, 255, 0.92)');
      gJet.addColorStop(0.55, 'rgba(128, 226, 255, 0.78)');
      gJet.addColorStop(1, 'rgba(255, 255, 255, 0.15)');
      ctx.fillStyle = gJet;
      ctx.beginPath();
      ctx.moveTo(sx - 1.6, py - 2);
      ctx.lineTo(sx - 3.2, topY + 3);
      ctx.lineTo(sx + 3.2, topY + 3);
      ctx.lineTo(sx + 1.6, py - 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.beginPath();
      ctx.moveTo(sx - 0.8, py - 2);
      ctx.lineTo(sx - 1.4, topY + 5);
      ctx.lineTo(sx + 1.4, topY + 5);
      ctx.lineTo(sx + 0.8, py - 2);
      ctx.closePath();
      ctx.fill();

      // Корона бризок і дуг води, що розлітаються з вершини труби
      for (let k = 0; k < 14; k++) {
        const p = ((sp.t * 0.08 + k * (1 / 14)) % 1);
        const side = k % 2 ? 1 : -1;
        const dx = side * (2.5 + (k % 5) * 2.4) * p;
        const dy = jetH * 0.84 + Math.sin(p * Math.PI) * 9 - p * p * 16;
        ctx.fillStyle = k % 3 === 0 ? 'rgba(255, 255, 255, 0.9)' : 'rgba(120, 225, 255, 0.82)';
        ctx.beginPath();
        ctx.arc(sx + dx, py - dy, k % 2 ? 0.95 : 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawParkDynamics(ctx, camX, time, parkPulse = 0) {
  const bgOff = camX * 0.35;
  const surge = Math.max(0, Math.min(1, parkPulse / 48));

  // 1. Тепле мерехтливе світіння 4 паркових ліхтарів (посилюється під час ударної хвилі)
  const lamps = [[96.25, 70.0], [135.75, 84.0], [267.5, 83.75], [307.5, 69.25]];
  for (let i = 0; i < lamps.length; i++) {
    const lx = lamps[i][0] - bgOff;
    const ly = lamps[i][1];
    const pulse = (0.85 + 0.15 * Math.sin(time * 0.055 + i * 1.7)) * (1 + surge * 0.45 * (0.7 + 0.3 * Math.sin(time * 0.8 + i)));
    const r = (i === 0 || i === 3 ? 13 : 9.5) * pulse;
    const halo = ctx.createRadialGradient(lx, ly, 0.5, lx, ly, r);
    halo.addColorStop(0, `rgba(255, 240, 175, ${(0.42 + surge * 0.32).toFixed(2)})`);
    halo.addColorStop(0.45, `rgba(255, 185, 92, ${(0.18 + surge * 0.22).toFixed(2)})`);
    halo.addColorStop(1, 'rgba(255, 150, 60, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(lx, ly, r, 0, Math.PI * 2); ctx.fill();
  }

  // 2. Живий фонтан у центрі парку: високий гейзер + пінні каскади + подвійні брижі від parkPulse
  const fx = 201.6 - bgOff;
  const fGlow = ctx.createRadialGradient(fx, 98, 2, fx, 98, 28 + surge * 20);
  fGlow.addColorStop(0, `rgba(185, 248, 255, ${(0.24 + surge * 0.42).toFixed(2)})`);
  fGlow.addColorStop(1, 'rgba(110, 210, 255, 0)');
  ctx.fillStyle = fGlow;
  ctx.fillRect(fx - 46, 48, 92, 72);

  if (surge > 0.05) {
    // Плавний пінистий сплеск і дуга водяного пилу фонтану (без різкого прямокутника)
    const plumeH = 9 + surge * 17;
    const spGrad = ctx.createRadialGradient(fx, 76 - plumeH * 0.5, 0.8, fx, 76 - plumeH * 0.45, 7 + surge * 11);
    spGrad.addColorStop(0, `rgba(245, 254, 255, ${(0.72 * surge).toFixed(2)})`);
    spGrad.addColorStop(0.5, `rgba(155, 234, 255, ${(0.42 * surge).toFixed(2)})`);
    spGrad.addColorStop(1, 'rgba(110, 210, 255, 0)');
    ctx.fillStyle = spGrad;
    ctx.beginPath();
    ctx.ellipse(fx, 76 - plumeH * 0.48, 3.8 + surge * 6.5, plumeH * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const jetCount = surge > 0.12 ? 22 : 10;
  for (let k = 0; k < jetCount; k++) {
    const phase = ((time * (0.045 + surge * 0.035) + k * (1 / jetCount)) % 1);
    const spread = (k % 2 ? 1 : -1) * (1.2 + (k % 4) * (0.95 + surge * 1.15));
    const jx = fx + spread * phase * 3.1;
    const jy = 78 - Math.sin(phase * Math.PI) * (9.5 + surge * 19.0) + phase * 6;
    ctx.fillStyle = phase < 0.6 ? 'rgba(246, 254, 255, 0.90)' : 'rgba(155, 232, 255, 0.72)';
    ctx.beginPath();
    ctx.arc(jx, jy, 0.55 + surge * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let s = 0; s < 8; s++) {
    const streamX = fx - 9.5 + s * 2.7 + Math.sin(time * 0.12 + s) * 0.35;
    const dropY = 89 + ((time * (0.58 + surge * 0.35) + s * 4.5) % 24);
    ctx.fillStyle = 'rgba(222, 250, 255, 0.74)';
    ctx.fillRect(streamX, dropY, 1.0 + surge * 0.4, 2.8 + surge * 1.2);
  }
  const maxRip = 16 + surge * 12;
  for (let rIdx = 0; rIdx < (surge > 0.1 ? 2 : 1); rIdx++) {
    const rippleR = 12 + ((time * (0.12 + surge * 0.12) + rIdx * (maxRip * 0.5)) % maxRip);
    ctx.strokeStyle = `rgba(218, 248, 255, ${((0.36 + surge * 0.44) * (1 - (rippleR - 12) / maxRip)).toFixed(2)})`;
    ctx.lineWidth = 0.75 + surge * 0.6;
    ctx.beginPath();
    ctx.ellipse(fx, 112.5, rippleR, 2.2 + surge * 0.8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 3. Птахи у призахідному небі
  ctx.strokeStyle = 'rgba(54, 28, 56, 0.65)';
  ctx.lineWidth = 0.85;
  for (let b = 0; b < 4; b++) {
    const bx = ((420 - ((time * (0.14 + b * 0.03) + b * 85) % 460)) + 20) - bgOff * 0.25;
    const by = 22 + b * 6 + Math.sin(time * 0.07 + b * 2.1) * 2.2;
    const flap = Math.sin(time * 0.22 + b * 1.9) * 2.0;
    ctx.beginPath();
    ctx.moveTo(bx - 3.2, by - flap);
    ctx.quadraticCurveTo(bx - 1.2, by - 1.4, bx, by);
    ctx.quadraticCurveTo(bx + 1.2, by - 1.4, bx + 3.2, by - flap);
    ctx.stroke();
  }

  // 4. Золоті сутінкові світлячки / вогники довкола дерев
  for (let m = 0; m < 12; m++) {
    const mx = 40 + ((m * 37 + Math.sin(time * 0.015 + m * 2.3) * 18) % 340) - bgOff * 0.6;
    const my = 62 + (m % 5) * 9 + Math.cos(time * 0.025 + m * 1.4) * 4;
    const a = 0.35 + 0.45 * Math.max(0, Math.sin(time * 0.06 + m * 1.9));
    ctx.fillStyle = `rgba(255, 228, 128, ${a.toFixed(2)})`;
    ctx.beginPath(); ctx.arc(mx, my, 0.85, 0, Math.PI * 2); ctx.fill();
  }
}

function drawParkForegroundLeaves(ctx, camX, time) {
  // Осіннє листя, що повільно кружляє над променадом парку поверх балюстради
  for (let i = 0; i < 10; i++) {
    const lx = (((i * 64 + time * (0.18 + (i % 3) * 0.06)) % 460) - 30) - camX * 0.55;
    const ly = 56 + ((i * 19 + time * (0.12 + (i % 2) * 0.04)) % 110) + Math.sin(time * 0.05 + i) * 3;
    const rot = time * 0.05 + i * 1.3;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(246, 152, 68, 0.78)' : i % 3 === 1 ? 'rgba(224, 98, 58, 0.72)' : 'rgba(250, 204, 92, 0.72)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 1.9, 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawRooftopDynamics(ctx, camX, time, pulse = 0) {
  const bgOff = camX * 0.35;
  const surge = Math.max(0, Math.min(1, pulse / 48));

  // 1. Повільні напівпрозорі західні хмари (спокійний фон, не відволікають від бою)
  for (let i = 0; i < 4; i++) {
    const cx = (((i * 128 + time * (0.045 + (i % 2) * 0.02)) % 500) - 55) - bgOff * 0.45;
    const cy = 22 + (i % 3) * 14;
    const rw = 34 + (i % 3) * 12;
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rw);
    cg.addColorStop(0, i % 2 ? 'rgba(255, 198, 138, 0.20)' : 'rgba(244, 152, 128, 0.16)');
    cg.addColorStop(1, 'rgba(244, 152, 128, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.ellipse(cx, cy, rw, 7.5 + (i % 2) * 2.5, 0, 0, Math.PI * 2); ctx.fill();
  }

  // 2. Мерехтіння відблиску сонця на воді порту (вирівняно під реальний диск сонця x=242u)
  const sunX = 242 - bgOff;
  for (let k = 0; k < 7; k++) {
    const wy = 79 + k * 2.5;
    const w = 26 - k * 2.0 + Math.sin(time * 0.09 + k * 1.4) * 5;
    const a = (0.30 + 0.14 * Math.sin(time * 0.11 + k * 2.1)) * (1 - k * 0.08);
    ctx.fillStyle = `rgba(255, 224, 136, ${a.toFixed(2)})`;
    ctx.fillRect(sunX - w * 0.5, wy, w, 1.0);
  }

  // 2b. Далекий портовий корабель / буксир, що повільно пливе затокою (y≈86u)
  const shipProgress = ((time * 0.028) % 86);
  const shipX = 186 + shipProgress - bgOff;
  const shipY = 86.2 + Math.sin(time * 0.04) * 0.3;
  if (shipX > 165 - bgOff && shipX < 268 - bgOff) {
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = '#33203d';
    ctx.beginPath();
    ctx.moveTo(shipX - 7, shipY);
    ctx.lineTo(shipX + 6, shipY);
    ctx.lineTo(shipX + 8.5, shipY - 2.0);
    ctx.lineTo(shipX - 6, shipY - 2.0);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(shipX - 4.2, shipY - 4.2, 4.4, 2.2);
    ctx.fillRect(shipX + 0.8, shipY - 3.6, 2.6, 1.6);
    // Теплий вогник рубки та тонкий слід на воді
    ctx.fillStyle = 'rgba(255, 228, 146, 0.85)';
    ctx.fillRect(shipX - 3.1, shipY - 3.5, 1.2, 0.9);
    ctx.strokeStyle = 'rgba(255, 210, 148, 0.30)';
    ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(shipX - 7.5, shipY + 0.3); ctx.lineTo(shipX - 18, shipY + 0.6); ctx.stroke();
    ctx.restore();
  }

  // 3. М'які маяки на реальних портових кранах (вирівняно під сталеві верхівки!)
  const blink = 0.55 + 0.45 * Math.sin(time * 0.08);
  const bRad = 3.2 + blink * 1.8 + surge * 2.4;
  for (const [bx, by] of [[198, 69], [258, 72], [291, 70], [308, 72]]) {
    const px = bx - bgOff;
    const hg = ctx.createRadialGradient(px, by, 0.3, px, by, bRad);
    hg.addColorStop(0, `rgba(255, 118, 102, ${(0.82 * blink).toFixed(2)})`);
    hg.addColorStop(0.45, `rgba(255, 62, 62, ${(0.32 * blink).toFixed(2)})`);
    hg.addColorStop(1, 'rgba(255, 42, 42, 0)');
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.arc(px, by, bRad, 0, Math.PI * 2); ctx.fill();
  }

  // 4. Легкий дим із вентиляційних труб / димарів дахів середнього плану
  for (const [sx0, sy0] of [[126, 94], [231, 98], [282, 86]]) {
    const sx = sx0 - bgOff * 0.85;
    for (let p = 0; p < 4; p++) {
      const k = ((time * 0.012 + p * 0.25) % 1);
      const px = sx + k * 14 + Math.sin(time * 0.04 + p) * 2;
      const py = sy0 - k * 22;
      const r = 2.6 + k * 6.4;
      ctx.fillStyle = `rgba(218, 186, 178, ${(0.18 * (1 - k)).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    }
  }

  // 4b. Обертання лопатей вентилятора даху + м'який відблиск кондиціонера
  const fanX = 232 - bgOff, fanY = 99.8;
  ctx.save();
  ctx.translate(fanX, fanY);
  ctx.rotate(time * 0.14);
  ctx.strokeStyle = 'rgba(255, 224, 178, 0.36)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-2.4, 0); ctx.lineTo(2.4, 0);
  ctx.moveTo(0, -1.3); ctx.lineTo(0, 1.3);
  ctx.stroke();
  ctx.restore();

  // 4c. Легке коливання дротів між сусідніми дахами
  const sway = Math.sin(time * 0.055) * (0.9 + surge * 1.6);
  ctx.save();
  ctx.strokeStyle = 'rgba(32, 18, 42, 0.58)';
  ctx.lineWidth = 0.65;
  ctx.beginPath();
  ctx.moveTo(176 - bgOff, 106);
  ctx.quadraticCurveTo(201 - bgOff, 109.5 + sway, 226 - bgOff, 105);
  ctx.moveTo(276 - bgOff, 107);
  ctx.quadraticCurveTo(296 - bgOff, 111.5 - sway * 0.8, 316 - bgOff, 106.5);
  ctx.stroke();
  ctx.restore();

  // 4d. Поступове ввімкнення/зігрівання вечірніх вікон у будинках
  const winGlows = [
    [13, 98], [52, 98], [76, 98], [326, 94], [344, 94], [368, 94],
  ];
  for (let i = 0; i < winGlows.length; i++) {
    const wave = 0.25 + 0.75 * Math.max(0, Math.sin(time * 0.009 + i * 2.15));
    if (wave < 0.32) continue;
    const wx = winGlows[i][0] - bgOff;
    const wy = winGlows[i][1];
    ctx.fillStyle = `rgba(255, 214, 126, ${(0.18 * wave).toFixed(2)})`;
    ctx.fillRect(wx - 2.0, wy - 3.2, 4.0, 6.4);
  }

  // 5. Спокійні птахи на далекому плані
  ctx.strokeStyle = 'rgba(48, 26, 52, 0.58)';
  ctx.lineWidth = 0.8;
  for (let b = 0; b < 3; b++) {
    const bx = (((410 - ((time * (0.12 + b * 0.03) + b * 115) % 460)) + 20)) - bgOff * 0.25;
    const by = 24 + b * 8 + Math.sin(time * 0.06 + b * 2.2) * 2.4;
    const flap = Math.sin(time * 0.20 + b * 1.8) * 1.9;
    ctx.beginPath();
    ctx.moveTo(bx - 3.0, by - flap);
    ctx.quadraticCurveTo(bx - 1.1, by - 1.2, bx, by);
    ctx.quadraticCurveTo(bx + 1.1, by - 1.2, bx + 3.0, by - flap);
    ctx.stroke();
  }

  // 5b. Рідкісні м'які пориви вітру в небі (посилюються від parkPulse)
  const gustStrength = 0.08 + surge * 0.14;
  ctx.strokeStyle = `rgba(255, 232, 200, ${gustStrength.toFixed(2)})`;
  ctx.lineWidth = 0.65;
  for (let g = 0; g < 2; g++) {
    const phase = (time * (0.75 + g * 0.35) + g * 240) % 520;
    const gx = 420 - phase - bgOff * 0.3;
    const gy = 48 + g * 26 + Math.sin(time * 0.04 + g) * 4;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.quadraticCurveTo(gx + 16, gy - 1.6, gx + 34, gy + 0.4);
    ctx.stroke();
  }

  // 6. Тепла атмосферна димка за парапетом + легке приглушення світлої кромки цегли на висоті підборідь/кулаків
  const haze = ctx.createLinearGradient(0, FLOOR_Y - 58, 0, FLOOR_Y - 8);
  haze.addColorStop(0, 'rgba(255, 178, 118, 0)');
  haze.addColorStop(1, 'rgba(255, 182, 128, 0.14)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, FLOOR_Y - 58, VIEW_W, 50);
  const parapetShade = ctx.createLinearGradient(0, FLOOR_Y - 40, 0, FLOOR_Y - 22);
  parapetShade.addColorStop(0, 'rgba(20, 14, 30, 0)');
  parapetShade.addColorStop(0.5, 'rgba(20, 14, 30, 0.14)');
  parapetShade.addColorStop(1, 'rgba(20, 14, 30, 0)');
  ctx.fillStyle = parapetShade;
  ctx.fillRect(0, FLOOR_Y - 40, VIEW_W, 18);

  // 7. Дрібні золотисті пилинки в променях заходу сонця
  for (let m = 0; m < 10; m++) {
    const mx = (((m * 47 + time * (0.12 + (m % 3) * 0.04)) % 390) - 20) - bgOff * 0.5;
    const my = 48 + (m % 5) * 16 + Math.sin(time * 0.035 + m * 1.8) * 3.5;
    const a = 0.22 + 0.26 * Math.max(0, Math.sin(time * 0.05 + m * 2.1));
    ctx.fillStyle = `rgba(255, 224, 152, ${a.toFixed(2)})`;
    ctx.beginPath(); ctx.arc(mx, my, 0.72, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawStage(ctx, st, camX, time, art = null, parkPulse = 0) {
  if (st.index === 0 && art?.bg && art?.floor) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    // Панорамне небо + порт + крани з м'яким паралаксом 0.35x (1616 px / 4 = 404u)
    ctx.drawImage(art.bg, -camX * 0.35, 0, 404, VIEW_H);
    drawRooftopDynamics(ctx, camX, time, parkPulse);
    // Передній план: цегляний парапет і бетонний дах 1:1 (2240 px / 4 = 560u = STAGE_W, висота 64u)
    ctx.drawImage(art.floor, -camX, FLOOR_Y - 36, STAGE_W, 64);
    ctx.restore();
    return;
  }
  if (st.index === 1 && art?.parkBg && art?.parkFloor) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    // 4K Міський парк: небо + силует міста + фонтан + ліхтарі з паралаксом 0.35x
    ctx.drawImage(art.parkBg, -camX * 0.35, 0, 404, VIEW_H);
    drawParkDynamics(ctx, camX, time, parkPulse);
    // Передній план: кам'яна балюстрада й парковий променад 1:1 (STAGE_W = 560u)
    ctx.drawImage(art.parkFloor, -camX, FLOOR_Y - 36, STAGE_W, 64);
    drawParkForegroundLeaves(ctx, camX, time);
    ctx.restore();
    return;
  }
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
