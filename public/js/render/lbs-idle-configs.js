// Декларативні конфіги безшовних 432×432 HD LBS idle-рогів для всіх 4 активних бійців SPvsHK.
// Кожен боєць має власні некратні періоди дихання/тканини/ваги/моргання та точний P2-реколор.
import { loadLbsIdleRig, drawLbsIdleRig, LBS_IDLE_CELL, LBS_IDLE_ANCHOR_X, LBS_IDLE_ANCHOR_Y } from './lbs-idle-core.js';

export { drawLbsIdleRig, LBS_IDLE_CELL, LBS_IDLE_ANCHOR_X, LBS_IDLE_ANCHOR_Y };

const spriteUrl = (name) => new URL(`../../sprites/${name}`, import.meta.url).href;

// ---- Точні P2-реколори (ідентичні відповідним атласам) ----
function recolorSupermanP2(d) {
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const br = b - r;
    if (br <= 8) continue;
    const w = Math.max(0, Math.min(1, (br - 8) / 26));
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    d[i] = Math.round(r + (lum * 0.44 - r) * w);
    d[i + 1] = Math.round(g + (lum * 0.47 - g) * w);
    d[i + 2] = Math.round(b + (lum * 0.56 - b) * w);
  }
}

function recolorHancockP2(d) {
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
    if (mx < 34 || mn > 215) continue;
    const wCloth = Math.max(0, Math.min(1, (20 - (r - b)) / 20));
    if (wCloth <= 0.01) continue;
    const k = wCloth * Math.max(0, Math.min(1, (215 - mn) / 50));
    if (k <= 0.01) continue;
    d[i] = Math.round(r * (1 - 0.32 * k));
    d[i + 1] = Math.round(g * (1 - 0.12 * k));
    d[i + 2] = Math.min(255, Math.round(b + (b * 0.34 + 34) * k));
  }
}

function recolorSupergirlP2(d) {
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const br = b - r;
    if (br <= 10) continue;
    const w = Math.max(0, Math.min(1, (br - 10) / 28));
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    d[i] = Math.round(r + (lum * 0.62 - r) * w);
    d[i + 1] = Math.round(g + (lum * 0.56 - g) * w);
    d[i + 2] = Math.round(b + (lum * 0.72 - b) * w);
  }
}

function recolorMaryP2(d) {
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    if (b - r > 6) continue;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const sat = (mx - mn) / (mx + 1e-5);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (sat > 0.24 || lum < 24 || lum > 128) continue;
    const w = Math.max(0, Math.min(1, (0.24 - sat) / 0.16));
    d[i] = Math.round(r + (Math.min(255, lum * 1.48) - r) * w);
    d[i + 1] = Math.round(g + (lum * 0.58 - g) * w);
    d[i + 2] = Math.round(b + (lum * 0.70 - b) * w);
  }
}

export const LBS_IDLE_CONFIGS = {
  'superman-2025': {
    id: 'superman-2025',
    yOffset: 3, // +2 px у 288×288 DETAIL=4 = +3 px у 1920×1080 SCALE=6
    assets: {
      body: spriteUrl('superman-2025-idle-body.webp'),
      cape: spriteUrl('superman-2025-idle-cape.webp'),
      mantle: spriteUrl('superman-2025-idle-mantle.webp'),
    },
    recolorP2: recolorSupermanP2,
    periods: { breath: 144, cape1: 108, cape2: 76, weight: 240, blink: 270, guard: 480 },
    amp: { chest: 6.0, pelvis: 2.0, sway: 2.1, nod: 0.9, hair: 0.7, capeX1: 8.2, capeX2: 3.1 },
    mesh: {
      bodyBox: [102, 58, 312, 412], bodyGrid: [10, 14],
      capeBox: [64, 118, 266, 356], capeGrid: [7, 10], capeYStart: 128,
      mantleBox: [146, 112, 250, 144], mantleGrid: [4, 2],
    },
    regions: {
      footLock: [344, 294],
      pelvis: [336, 250, 182, 224],
      knees: [[160, 296, 36, 42], [258, 292, 36, 42]],
      chest: [232, 178, 106, 132],
      head: [126, 108],
      hair: { y0: 82, y1: 62, x0: 200, x1: 236 },
      emblemProtect: [212, 162, 34, 28],
      rArm: { upX0: 182, upX1: 146, upY0: 210, upY1: 136, topY0: 118, topY1: 140, fore: [152, 194, 28, 24], fist: [176, 198, 22, 22] },
      fArm: { upX0: 236, upX1: 260, upY0: 210, upY1: 136, topY0: 118, topY1: 140, fore: [272, 174, 26, 26], fist: [285, 138, 22, 26] },
    },
    blink: {
      seed: 73,
      eyes: [
        { x: 217, y: 96, w: 8, h: 2, skin: '#ce987a', lash: '#2a1814' },
        { x: 231, y: 96, w: 6, h: 2, skin: '#c49072', lash: '#2a1814' },
      ],
    },
  },

  'hancock-street': {
    id: 'hancock-street',
    yOffset: 3, // +2 px у 288×288 DETAIL=4 = +3 px у 1920×1080 SCALE=6
    assets: {
      body: spriteUrl('hancock-street-idle-body.webp'),
    },
    recolorP2: recolorHancockP2,
    periods: { breath: 156, cape1: 118, cape2: 84, weight: 264, blink: 295, guard: 520 },
    guardSeed: 53,
    amp: { chest: 5.4, pelvis: 2.2, sway: 2.5, nod: 1.0, hair: 0.35, rShFactor: 0.82 },
    mesh: {
      bodyBox: [100, 50, 318, 412], bodyGrid: [10, 14],
    },
    regions: {
      footLock: [350, 298],
      pelvis: [340, 250, 185, 226],
      knees: [[166, 295, 34, 38], [252, 292, 34, 38]],
      chest: [228, 172, 108, 134],
      head: [126, 108],
      hair: { y0: 84, y1: 60, x0: 196, x1: 246 },
      rArm: { upX0: 186, upX1: 138, upY0: 212, upY1: 134, topY0: 118, topY1: 140, fore: [148, 188, 28, 24], fist: [182, 198, 24, 22] },
      fArm: { upX0: 240, upX1: 268, upY0: 210, upY1: 130, topY0: 112, topY1: 136, fore: [272, 174, 26, 26], fist: [276, 134, 24, 26] },
      secondary: [
        // Легкий рух вільних полів розстебнутого худі й шнурків
        { cx: 158, cy: 238, rx: 22, ry: 26, lag: 0.7, ax1: 1.6, ax2: 0.7, ay1: 0.4, ay2: 0.2 },
        { cx: 248, cy: 236, rx: 20, ry: 24, lag: 0.7, ax1: 1.4, ax2: 0.6, ay1: 0.3, ay2: 0.2 },
      ],
    },
    glassesGlint: {
      seed: 61,
      dur: 18,
      lenses: [
        { x: 215, y: 88, w: 20, h: 12 },
        { x: 236, y: 88, w: 12, h: 11 },
      ],
    },
  },

  'supergirl-2026': {
    id: 'supergirl-2026',
    yOffset: 0, // Нативний 432×432 HD-атлас (без SPR_OY + 2)
    assets: {
      body: spriteUrl('supergirl-2026-idle-body.webp'),
    },
    recolorP2: recolorSupergirlP2,
    periods: { breath: 128, cape1: 96, cape2: 68, weight: 216, blink: 245, guard: 430 },
    guardSeed: 37,
    amp: { chest: 5.0, pelvis: 1.8, sway: 2.2, nod: 0.9, hair: 1.1, rShFactor: 0.80 },
    mesh: {
      bodyBox: [82, 74, 310, 412], bodyGrid: [11, 14],
    },
    regions: {
      footLock: [360, 314],
      pelvis: [330, 240, 185, 222],
      knees: [[166, 308, 30, 36], [254, 300, 30, 36]],
      chest: [228, 175, 122, 146],
      head: [138, 120],
      hair: { y0: 140, y1: 94, x0: 215, x1: 148 },
      emblemProtect: [224, 178, 32, 26],
      rArm: { upX0: 184, upX1: 146, upY0: 218, upY1: 146, topY0: 128, topY1: 150, fore: [152, 198, 24, 24], fist: [182, 214, 22, 20] },
      fArm: { upX0: 242, upX1: 270, upY0: 214, upY1: 144, topY0: 128, topY1: 148, fore: [274, 190, 24, 24], fist: [282, 152, 22, 24] },
      secondary: [
        // Плавна незалежна хвиля лівого крила плаща (0 розрізів, 0 швів!)
        { rect: true, x0: 148, x1: 102, y0: 190, y1: 248, yBase: 190, lag: 1.15, ax1: 5.2, ax2: 2.1, ay1: 0.9, ay2: 0.4 },
        // Нижня ділянка плаща між стегнами
        { cx: 204, cy: 318, rx: 14, ry: 22, yBase: 280, lag: 0.9, ax1: 2.6, ax2: 1.1, ay1: 0.4, ay2: 0.2 },
        // Пасма хвилястого блондинистого волосся
        { cx: 175, cy: 128, rx: 28, ry: 18, lag: 0.5, ax1: 2.2, ax2: 1.1, ay1: 0.4, ay2: 0.2 },
        // Легкий помах низу плісированої спідниці
        { cx: 196, cy: 266, rx: 42, ry: 14, lag: 0.65, ax1: 1.6, ax2: 0.7, ay1: 0.3, ay2: 0.15 },
      ],
    },
    blink: {
      seed: 67,
      eyes: [
        { x: 222, y: 112, w: 8, h: 3, skin: '#cc9779', lash: '#2a1814' },
        { x: 236, y: 114, w: 7, h: 2, skin: '#c28d70', lash: '#2a1814' },
      ],
    },
  },

  'mary-embrey': {
    id: 'mary-embrey',
    yOffset: 0, // Нативний 432×432 HD-атлас (без SPR_OY + 2)
    assets: {
      body: spriteUrl('mary-embrey-idle-body.webp'),
    },
    recolorP2: recolorMaryP2,
    periods: { breath: 138, cape1: 104, cape2: 74, weight: 232, blink: 260, guard: 460 },
    guardSeed: 43,
    amp: { chest: 5.0, pelvis: 1.9, sway: 2.0, nod: 0.85, hair: 1.1, rShFactor: 0.80 },
    mesh: {
      bodyBox: [112, 66, 310, 412], bodyGrid: [10, 14],
    },
    regions: {
      footLock: [360, 314],
      pelvis: [332, 238, 184, 218],
      knees: [[166, 312, 30, 36], [254, 300, 30, 36]],
      chest: [224, 170, 114, 138],
      head: [130, 112],
      hair: { y0: 132, y1: 88, x0: 215, x1: 145 },
      rArm: { upX0: 184, upX1: 142, upY0: 218, upY1: 140, topY0: 120, topY1: 144, fore: [146, 198, 26, 24], fist: [184, 214, 22, 20] },
      fArm: { upX0: 242, upX1: 270, upY0: 214, upY1: 136, topY0: 118, topY1: 140, fore: [278, 184, 26, 24], fist: [282, 148, 22, 24] },
      secondary: [
        // Вільні поли кардигана зліва і справа
        { cx: 152, cy: 266, rx: 28, ry: 34, yBase: 220, lag: 0.9, ax1: 3.1, ax2: 1.3, ay1: 0.55, ay2: 0.25 },
        { cx: 256, cy: 258, rx: 22, ry: 30, yBase: 220, lag: 0.85, ax1: 2.1, ax2: 0.9, ay1: 0.35, ay2: 0.2 },
        // Пасма довгого волосся зліва
        { cx: 174, cy: 118, rx: 28, ry: 18, lag: 0.5, ax1: 2.3, ax2: 1.1, ay1: 0.4, ay2: 0.2 },
      ],
    },
    blink: {
      seed: 71,
      eyes: [
        { x: 221, y: 103, w: 8, h: 3, skin: '#c48f71', lash: '#2e1a14' },
        { x: 236, y: 105, w: 6, h: 2, skin: '#ba8669', lash: '#2e1a14' },
      ],
    },
  },
};

export function loadAllIdleRigs(onLoaded) {
  for (const [id, cfg] of Object.entries(LBS_IDLE_CONFIGS)) {
    loadLbsIdleRig(cfg)
      .then((rig) => onLoaded(id, rig))
      .catch((err) => console.warn(`LBS idle-ріг ${id} недоступний, використано базовий #12`, err));
  }
}
