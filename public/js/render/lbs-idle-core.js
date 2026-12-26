// Спільний реальний 60 FPS Canvas 2D LBS-рушій спокійної стійки (idle) для ВСІХ персонажів SPvsHK.
// Підтримує 3-шарові (body + cape + mantle) та 1-шарові (body + вторинна хвиля тканини/волосся) роги,
// 3-фазне моргання або діагональний блік окулярів, P2-реколори, post.tint та mirror-безпечні калюжі.
// Працює без змін у sim/ та миттєво переривається на 0-му кадрі будь-якою бойовою дією.

export const LBS_IDLE_CELL = 432;
export const LBS_IDLE_ANCHOR_X = 216;
export const LBS_IDLE_ANCHOR_Y = 408;

const CELL = LBS_IDLE_CELL;
const ANCHOR_X = LBS_IDLE_ANCHOR_X;
const ANCHOR_Y = LBS_IDLE_ANCHOR_Y;

const DEFAULT_CHEST_UNIT = [[0, 0.0], [0.125, 0.167], [0.25, 0.667], [0.375, 1.0], [0.5, 0.917], [0.625, 0.667], [0.75, 0.333], [0.875, 0.083]];
const DEFAULT_PELVIS_UNIT = [[0, 0.0], [0.125, 0.0], [0.25, 0.5], [0.375, 1.0], [0.5, 1.0], [0.625, 0.75], [0.75, 0.5], [0.875, 0.15]];

export function smoothstep(e0, e1, x) {
  const span = e1 - e0;
  if (Math.abs(span) < 1e-6) return x >= e1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - e0) / span));
  return t * t * (3 - 2 * t);
}

export function gauss(x, y, cx, cy, rx, ry) {
  const dx = (x - cx) / rx;
  const dy = (y - cy) / ry;
  return Math.exp(-(dx * dx + dy * dy));
}

function periodicHermite(keys, period, t) {
  const n = keys.length;
  t = ((t % period) + period) % period;
  const m = new Array(n);
  for (let i = 0; i < n; i++) {
    const [tp, yp] = keys[(i - 1 + n) % n];
    const [, yc] = keys[i];
    const [tn, yn] = keys[(i + 1) % n];
    if ((yc >= yp && yc >= yn) || (yc <= yp && yc <= yn)) m[i] = 0;
    else m[i] = (yn - yp) / Math.max(1e-6, ((tn - tp) % period + period) % period);
  }
  let seg = n - 1;
  for (let i = 0; i < n - 1; i++) {
    if (keys[i][0] <= t && t < keys[i + 1][0]) { seg = i; break; }
  }
  const [t0, y0] = keys[seg];
  const [t1, y1] = keys[(seg + 1) % n];
  const h = ((t1 - t0) % period + period) % period;
  const u = (((t - t0) % period + period) % period) / Math.max(1e-6, h);
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * y0 + (u3 - 2 * u2 + u) * h * m[seg]
    + (-2 * u3 + 3 * u2) * y1 + (u3 - u2) * h * m[(seg + 1) % n];
}

function scaledKeys(unitKeys, period, amp) {
  return unitKeys.map(([u, v]) => [u * period, v * amp]);
}

// Глобальний детермінований 3-фазний таймер моргання (~3.5..5.5 с, не синхронізований із диханням).
export function blinkPhaseAt(tick, period = 270, seed = 73) {
  const cycle = Math.floor(tick / period);
  const local = tick - cycle * period;
  const start = Math.round(period * 0.42) + ((cycle * seed) % Math.round(period * 0.28));
  const d = local - start;
  if (d >= 0 && d < 2) return 1; // напівзакриті
  if (d >= 2 && d < 5) return 2; // закриті
  if (d >= 5 && d < 7) return 3; // відкривання
  return 0;
}

// Прогрес [0..1] діагонального бліку по темних окулярах (для Хенкока) або -1, коли блік неактивний.
function glintProgressAt(tick, period = 295, seed = 61, dur = 18) {
  const cycle = Math.floor(tick / period);
  const local = tick - cycle * period;
  const start = Math.round(period * 0.35) + ((cycle * seed) % Math.round(period * 0.38));
  const d = local - start;
  return d >= 0 && d < dur ? d / dur : -1;
}

function guardAdjust(tick, period = 480, seed = 41, dur = 52) {
  const cycle = Math.floor(tick / period);
  const d = (tick - cycle * period) - (Math.round(period * 0.54) + ((cycle * seed) % Math.round(period * 0.16)));
  if (d >= 0 && d < dur) {
    const s = Math.sin((Math.PI * d) / dur);
    return s * s;
  }
  return 0;
}

function loadImg(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${url}`));
    img.src = url;
  });
}

function buildAltCanvas(img, recolorFn) {
  if (!recolorFn || typeof document === 'undefined') return img;
  const cv = document.createElement('canvas');
  cv.width = img.naturalWidth || CELL;
  cv.height = img.naturalHeight || CELL;
  const cx = cv.getContext('2d');
  cx.drawImage(img, 0, 0);
  const id = cx.getImageData(0, 0, cv.width, cv.height);
  recolorFn(id.data);
  cx.putImageData(id, 0, 0);
  return cv;
}

export async function loadLbsIdleRig(cfg) {
  const [body, cape, mantle] = await Promise.all([
    loadImg(cfg.assets.body),
    cfg.assets.cape ? loadImg(cfg.assets.cape) : Promise.resolve(null),
    cfg.assets.mantle ? loadImg(cfg.assets.mantle) : Promise.resolve(null),
  ]);
  const altBody = buildAltCanvas(body, cfg.recolorP2);
  const scratch = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (scratch) { scratch.width = CELL; scratch.height = CELL; }
  const p = cfg.periods;
  return {
    cfg,
    body,
    altBody,
    cape,
    mantle,
    scratch,
    gridCache: {},
    scratchHasFrame: false,
    lastScratchAlt: false,
    chestKeys: scaledKeys(DEFAULT_CHEST_UNIT, p.breath, cfg.amp?.chest ?? 5.8),
    pelvisKeys: scaledKeys(DEFAULT_PELVIS_UNIT, p.breath, cfg.amp?.pelvis ?? 2.0),
  };
}

// Один афінний текстурований трикутник у Canvas 2D (мікро-напуск 0.45 px, локальне віконце drawImage).
function drawTri(ctx, img, sx0, sy0, sx1, sy1, sx2, sy2, dx0, dy0, dx1, dy1, dx2, dy2) {
  const denom = sx0 * (sy1 - sy2) + sx1 * (sy2 - sy0) + sx2 * (sy0 - sy1);
  if (Math.abs(denom) < 1e-4) return;
  const cx = (dx0 + dx1 + dx2) / 3, cy = (dy0 + dy1 + dy2) / 3;
  const bleed = (x, y) => {
    const lx = x - cx, ly = y - cy, len = Math.hypot(lx, ly) || 1;
    return [x + (lx / len) * 0.45, y + (ly / len) * 0.45];
  };
  const [p0x, p0y] = bleed(dx0, dy0);
  const [p1x, p1y] = bleed(dx1, dy1);
  const [p2x, p2y] = bleed(dx2, dy2);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(p0x, p0y);
  ctx.lineTo(p1x, p1y);
  ctx.lineTo(p2x, p2y);
  ctx.closePath();
  ctx.clip();

  const inv = 1 / denom;
  const m11 = (dx0 * (sy1 - sy2) + dx1 * (sy2 - sy0) + dx2 * (sy0 - sy1)) * inv;
  const m12 = (dy0 * (sy1 - sy2) + dy1 * (sy2 - sy0) + dy2 * (sy0 - sy1)) * inv;
  const m21 = (dx0 * (sx2 - sx1) + dx1 * (sx0 - sx2) + dx2 * (sx1 - sx0)) * inv;
  const m22 = (dy0 * (sx2 - sx1) + dy1 * (sx0 - sx2) + dy2 * (sx1 - sx0)) * inv;
  const e = dx0 - m11 * sx0 - m21 * sy0;
  const f = dy0 - m12 * sx0 - m22 * sy0;
  ctx.transform(m11, m12, m21, m22, e, f);

  const ux = Math.max(0, Math.floor(Math.min(sx0, sx1, sx2)) - 2);
  const uy = Math.max(0, Math.floor(Math.min(sy0, sy1, sy2)) - 2);
  const ux1 = Math.min(CELL, Math.ceil(Math.max(sx0, sx1, sx2)) + 2);
  const uy1 = Math.min(CELL, Math.ceil(Math.max(sy0, sy1, sy2)) + 2);
  if (ux1 > ux && uy1 > uy) {
    ctx.drawImage(img, ux, uy, ux1 - ux, uy1 - uy, ux, uy, ux1 - ux, uy1 - uy);
  }
  ctx.restore();
}

function drawDeformedGrid(ctx, img, gx, gy, box, dispFn, cache) {
  const [xMin, yMin, xMax, yMax] = box;
  const sw = (xMax - xMin) / gx;
  const sh = (yMax - yMin) / gy;
  const cols = gx + 1, rows = gy + 1, n = cols * rows;
  const key = `${gx}x${gy}`;
  let pair = cache[key];
  if (!pair || pair.dx.length !== n) {
    pair = { dx: new Float32Array(n), dy: new Float32Array(n) };
    cache[key] = pair;
  }
  const { dx, dy } = pair;
  for (let j = 0; j < rows; j++) {
    const sy = yMin + j * sh;
    for (let i = 0; i < cols; i++) {
      const sx = xMin + i * sw;
      const [ox, oy] = dispFn(sx, sy);
      const k = j * cols + i;
      dx[k] = sx + ox;
      dy[k] = sy + oy;
    }
  }
  for (let j = 0; j < gy; j++) {
    const sy0 = yMin + j * sh, sy1 = sy0 + sh;
    for (let i = 0; i < gx; i++) {
      const sx0 = xMin + i * sw, sx1 = sx0 + sw;
      const k00 = j * cols + i, k10 = k00 + 1, k01 = k00 + cols, k11 = k01 + 1;
      drawTri(ctx, img, sx0, sy0, sx1, sy0, sx0, sy1, dx[k00], dy[k00], dx[k10], dy[k10], dx[k01], dy[k01]);
      drawTri(ctx, img, sx1, sy0, sx1, sy1, sx0, sy1, dx[k10], dy[k10], dx[k11], dy[k11], dx[k01], dy[k01]);
    }
  }
}

function buildBodyDisp(cfg, t, chLift, pvLift, pvSway, hdLag, hdNod, hairSway, p1, p2, ga) {
  const r = cfg.regions;
  const amp = cfg.amp || {};
  const rSh = chLift * (amp.rShFactor ?? 0.78);
  const fSh = chLift;
  const elWave = Math.sin((2 * Math.PI * (t - 2.5)) / cfg.periods.breath);
  const wrWave = Math.sin((2 * Math.PI * (t - 4.5)) / cfg.periods.breath);
  const [f0, f1] = r.footLock;
  const [pv0, pv1, pv2, pv3] = r.pelvis;
  const [ch0, ch1, ch2, ch3] = r.chest;
  const [hd0, hd1] = r.head;
  const knees = r.knees || [];
  const emb = r.emblemProtect;
  const rArm = r.rArm, fArm = r.fArm;
  const hair = r.hair;
  const secondary = r.secondary || [];

  return (x, y) => {
    const footLock = smoothstep(f0, f1, y);
    if (footLock <= 0.0001) return [0, 0];

    const pelvisW = smoothstep(pv0, pv1, y) * smoothstep(pv2, pv3, y);
    let kneeSum = 0;
    for (let i = 0; i < knees.length; i++) {
      const k = knees[i];
      kneeSum += gauss(x, y, k[0], k[1], k[2], k[3]);
    }
    const kneeW = Math.min(1, kneeSum) * footLock;
    const chestW = smoothstep(ch0, ch1, y) * smoothstep(ch2, ch3, y);
    const headW = smoothstep(hd0, hd1, y);
    const hairW = hair ? smoothstep(hair.y0, hair.y1, y) * smoothstep(hair.x0, hair.x1, x) : 0;

    const rArmUp = smoothstep(rArm.upX0, rArm.upX1, x) * smoothstep(rArm.upY0, rArm.upY1, y) * smoothstep(rArm.topY0, rArm.topY1, y);
    const rFore = gauss(x, y, rArm.fore[0], rArm.fore[1], rArm.fore[2], rArm.fore[3]);
    const rFist = gauss(x, y, rArm.fist[0], rArm.fist[1], rArm.fist[2], rArm.fist[3]);
    const fArmUp = smoothstep(fArm.upX0, fArm.upX1, x) * smoothstep(fArm.upY0, fArm.upY1, y) * smoothstep(fArm.topY0, fArm.topY1, y);
    const fFore = gauss(x, y, fArm.fore[0], fArm.fore[1], fArm.fore[2], fArm.fore[3]);
    const fFist = gauss(x, y, fArm.fist[0], fArm.fist[1], fArm.fist[2], fArm.fist[3]);

    let dx = 0, dy = 0;
    dy += -pvLift * pelvisW * 0.92;
    dx += pvSway * smoothstep(f0 - 4, pv1 - 25, y) * 0.92;
    dy += -pvLift * 0.45 * kneeW;
    dx += (pvSway * 0.35 + (x > 205 ? 0.6 : -0.6) * (-pvLift * 0.25)) * kneeW;

    const shAsym = smoothstep(245, 155, x) * rSh + smoothstep(155, 245, x) * fSh;
    dy += -(chLift * 0.96 - pvLift * 0.15) * chestW * (1 - headW);
    const embProt = emb ? gauss(x, y, emb[0], emb[1], emb[2], emb[3]) : 0;
    dy += -(shAsym - chLift) * 0.85 * chestW * (1 - embProt) * (1 - headW);

    dy += -(hdLag * 0.43) * headW;
    dx += pvSway * 0.35 * headW + hdNod * 0.22 * headW + hairSway * hairW;

    dy += -rSh * 0.35 * rArmUp - 1.3 * elWave * rFore - 2.1 * wrWave * rFist - 2.6 * ga * rFist;
    dx += 0.9 * elWave * rFore + 0.8 * wrWave * rFist + 1.4 * ga * rFist;

    dy += -fSh * 0.35 * fArmUp - 1.8 * elWave * fFore - 3.0 * wrWave * fFist - 2.8 * ga * fFist;
    dx += 0.8 * elWave * fFore + 1.2 * wrWave * fFist - 1.2 * ga * fFist;

    // Вторинні м'які ділянки (довге волосся, поли кардигана, спідниця, 1-шаровий плащ тощо)
    for (let i = 0; i < secondary.length; i++) {
      const s = secondary[i];
      const w = s.rect
        ? smoothstep(s.x0, s.x1, x) * smoothstep(s.y0, s.y1, y)
        : gauss(x, y, s.cx, s.cy, s.rx, s.ry);
      if (w <= 0.001) continue;
      const lag = s.lag ? Math.max(0, (y - (s.yBase ?? s.y0 ?? 140)) / 180) * s.lag : 0;
      const wx = Math.sin(p1 - lag) * (s.ax1 ?? 0) + Math.sin(p2 - lag * 1.4) * (s.ax2 ?? 0);
      const wy = Math.cos(p1 - lag) * (s.ay1 ?? 0) + Math.cos(p2 - lag * 1.4) * (s.ay2 ?? 0);
      dx += wx * w * footLock;
      dy += wy * w * footLock;
    }

    return [dx, dy];
  };
}

function applyBlinkOrGlint(rig, bodySrc, tick) {
  const cfg = rig.cfg;
  const p = cfg.periods;

  // 1) 3-фазне моргання (повіки, виміряні за face_eye_grid.png)
  if (cfg.blink?.eyes) {
    const bphase = blinkPhaseAt(Math.floor(tick), p.blink, cfg.blink.seed ?? 73);
    if (bphase > 0) {
      const bc = rig.blinkCanvas || (rig.blinkCanvas = document.createElement('canvas'));
      bc.width = CELL; bc.height = CELL;
      const bx = bc.getContext('2d');
      bx.clearRect(0, 0, CELL, CELL);
      bx.drawImage(bodySrc, 0, 0);
      for (const eye of cfg.blink.eyes) {
        const lidH = (bphase === 1 || bphase === 3) ? Math.max(1, Math.floor(eye.h * 0.55)) : eye.h;
        bx.fillStyle = eye.skin;
        bx.fillRect(eye.x, eye.y, eye.w, lidH);
        bx.fillStyle = eye.lash;
        bx.fillRect(eye.x, eye.y + lidH, eye.w, 1);
      }
      return bc;
    }
  }

  // 2) Діагональний блік по темних окулярах (Хенкок)
  if (cfg.glassesGlint) {
    const gp = glintProgressAt(Math.floor(tick), p.blink, cfg.glassesGlint.seed ?? 61, cfg.glassesGlint.dur ?? 18);
    if (gp >= 0) {
      const bc = rig.blinkCanvas || (rig.blinkCanvas = document.createElement('canvas'));
      bc.width = CELL; bc.height = CELL;
      const bx = bc.getContext('2d');
      bx.clearRect(0, 0, CELL, CELL);
      bx.drawImage(bodySrc, 0, 0);
      const alpha = Math.sin(gp * Math.PI) * 0.62;
      bx.save();
      bx.globalCompositeOperation = 'source-atop';
      for (const lens of cfg.glassesGlint.lenses) {
        bx.save();
        bx.beginPath();
        bx.rect(lens.x, lens.y, lens.w, lens.h);
        bx.clip();
        const sweep = lens.x - 4 + gp * (lens.w + 8);
        bx.strokeStyle = `rgba(255, 244, 210, ${alpha.toFixed(3)})`;
        bx.lineWidth = 2.2;
        bx.beginPath();
        bx.moveTo(sweep - 3, lens.y + lens.h + 1);
        bx.lineTo(sweep + 4, lens.y - 1);
        bx.stroke();
        bx.restore();
      }
      bx.restore();
      return bc;
    }
  }

  return bodySrc;
}

export function drawLbsIdleRig(ctx, rig, xPx, yPx, face = 1, tick = 0, alt = false, post = null, scale = 1) {
  if (!rig?.body) return false;
  const sc = rig.scratch?.getContext('2d');
  if (!sc) return false;

  const cfg = rig.cfg;
  const p = cfg.periods;
  const t = tick;

  const chLift = periodicHermite(rig.chestKeys, p.breath, t);
  const pvLift = periodicHermite(rig.pelvisKeys, p.breath, t);
  const pvSway = (cfg.amp?.sway ?? 2.1) * Math.sin((2 * Math.PI * t) / p.weight);
  const hdLag = periodicHermite(rig.chestKeys, p.breath, t - 3.0);
  const hdNod = (cfg.amp?.nod ?? 0.9) * Math.sin((2 * Math.PI * (t - 2.0)) / p.breath);
  const hairSway = (cfg.amp?.hair ?? 0.7) * Math.sin((2 * Math.PI * t) / p.cape2);
  const ga = guardAdjust(t, p.guard, cfg.guardSeed ?? 41);

  const p1 = (2 * Math.PI * t) / p.cape1;
  const p2 = (2 * Math.PI * t) / p.cape2;
  const bodyDisp = buildBodyDisp(cfg, t, chLift, pvLift, pvSway, hdLag, hdNod, hairSway, p1, p2, ga);

  sc.setTransform(1, 0, 0, 1, 0, 0);
  sc.globalCompositeOperation = 'source-over';
  sc.globalAlpha = 1;
  sc.clearRect(0, 0, CELL, CELL);
  sc.imageSmoothingEnabled = true;
  sc.imageSmoothingQuality = 'high';

  const cache = rig.gridCache;
  if (rig.cape && cfg.mesh.capeBox) {
    const capeAmp = cfg.amp?.capeX1 ?? 8.2;
    const capeAmp2 = cfg.amp?.capeX2 ?? 3.1;
    const yStart = cfg.mesh.capeYStart ?? 128;
    const capeDisp = (_, y) => {
      const u = Math.max(0, Math.min(1, (y - yStart) / 210));
      const gain = u * u * (3 - 2 * u);
      const lag1 = u * 0.95, lag2 = u * 1.45;
      return [
        (Math.sin(p1 - lag1) * capeAmp + Math.sin(p2 - lag2) * capeAmp2) * gain,
        (Math.cos(p1 - lag1) * 1.2 + Math.cos(p2 - lag2) * 0.5) * gain,
      ];
    };
    const [cgx, cgy] = cfg.mesh.capeGrid || [7, 10];
    drawDeformedGrid(sc, rig.cape, cgx, cgy, cfg.mesh.capeBox, capeDisp, cache);
  }

  let bodySrc = alt ? rig.altBody : rig.body;
  bodySrc = applyBlinkOrGlint(rig, bodySrc, t);
  const [bgx, bgy] = cfg.mesh.bodyGrid || [10, 14];
  drawDeformedGrid(sc, bodySrc, bgx, bgy, cfg.mesh.bodyBox, bodyDisp, cache);

  if (rig.mantle && cfg.mesh.mantleBox) {
    const [mgx, mgy] = cfg.mesh.mantleGrid || [4, 2];
    drawDeformedGrid(sc, rig.mantle, mgx, mgy, cfg.mesh.mantleBox, bodyDisp, cache);
  }

  // Локальне динамічне освітлення сцени (захід сонця / лазер / заморозка)
  if (post?.tint) {
    const [[r, g, b], a] = post.tint;
    sc.globalCompositeOperation = 'source-atop';
    sc.fillStyle = `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
    sc.fillRect(0, 0, CELL, CELL);
    sc.globalCompositeOperation = 'source-over';
  }
  rig.scratchHasFrame = true;
  rig.lastScratchAlt = !!alt;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(xPx, yPx);
  ctx.scale(face * scale, scale);
  ctx.drawImage(rig.scratch, -ANCHOR_X, -ANCHOR_Y);
  ctx.restore();
  return true;
}
