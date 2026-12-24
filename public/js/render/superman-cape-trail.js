// Гібридний фізичний підшар плаща Супермена 2025 (Issue #16).
// Рендериться ПОЗАДУ бойового спрайта у русі/ударах/польоті/гальмуванні/розвороті,
// використовуючи реальний ізольований HD-плащ superman-2025-idle-cape.webp (0 зайвих завантажень).
// Повністю у рендер-шарі — ZERO змін у public/js/sim/.
// УВАГА: малюється ЛИШЕ на справжніх capeless-кадрах (у CAPELESS_SPRITE_IDS),
// щоб НІКОЛИ не виникало «подвійного/напівпрозорого» плаща позаду запечених спрайтів!

export const CAPE_IMG_X0 = 74;
export const CAPE_IMG_Y0 = 118;
export const CAPE_IMG_W = 185; // 259 - 74
export const CAPE_IMG_H = 220; // 338 - 118
export const CAPE_PIN_X = 216; // півот Супермена у 432×432
export const CAPE_PIN_Y = 408;

// Порожній, доки в public/sprites/superman-2025-hd.webp усі кадри #0..#91 мають запечений плащ.
// Після промоції фінального capeless-циклу бігу додати 0..11 (і окремі cape_pin із JSON).
export const CAPELESS_SPRITE_IDS = new Set();

export function createCapeState() {
  return {
    init: false,
    prevX: 0,
    prevY: 0,
    prevFace: 1,
    lagX: 0,
    lagY: 0,
    velX: 0,
    velY: 0,
    turnSnap: 0,
  };
}

export function shouldShowCapeTrail(f, post, spriteId = -1, capelessSet = CAPELESS_SPRITE_IDS) {
  if (!f || f.ch !== 0 || f.hidden) return false;
  if (f.st === 'down' || f.st === 'ko' || f.st === 'gone' || f.st === 'grab_vic' || f.st === 'grab_att') return false;
  if (f.st === 'fin_att' || f.st === 'fin_vic') return false;
  if (f.st === 'atk' && (f.mv === 'z_comet' || f.mv === 'z_zenith' || f.mv === 'z_dive')) return false;
  if (post?.sil || (post?.dissolve && post.dissolve > 0)) return false;
  // Захист від подвійного плаща: рендеримо динамічний плащ ВИКЛЮЧНО позаду capeless-спрайтів.
  return !!(capelessSet && capelessSet.has(spriteId));
}

// Spring-damper оновлення інерції плаща (pure render, 1 виклик на кадр рендера).
export function updateCapeTrail(state, f, worldX, time, braking = false) {
  if (!state.init) {
    state.init = true;
    state.prevX = worldX;
    state.prevY = f.y || 0;
    state.prevFace = f.face || 1;
    state.lagX = 0;
    state.lagY = 0;
    state.velX = 0;
    state.velY = 0;
    state.turnSnap = 0;
    return state;
  }

  const face = f.face || 1;
  const dx = worldX - state.prevX;
  const dy = (f.y || 0) - state.prevY;
  // Локальна швидкість у координатах погляду (+1 вперед, -1 назад)
  const localVx = Math.max(-18, Math.min(18, (dx * face)));
  const localVy = Math.max(-18, Math.min(18, dy));

  // При різкому розвороті плащ не дзеркалиться миттєво, а «перехльостує» через спину!
  if (face !== state.prevFace) {
    state.turnSnap = Math.min(1.6, state.turnSnap + 1.15);
    state.lagX = -state.lagX * 0.65 + 22;
    state.velX += 14;
  }

  // Цільове відставання хвоста плаща (px у просторі 432×432 -> 1920×1080)
  let targetX = -localVx * 11.5;
  let targetY = localVy * 7.8;

  if (f.st === 'dash') {
    targetX = f.dd < 0 ? 34 : -48;
  } else if (f.st === 'atk' && f.mv === 'z_comet') {
    targetX = -56;
    targetY = -10;
  } else if (f.st === 'atk' && (f.mv === 'z_zenith' || f.mv === 'z_dive')) {
    targetX = f.mv === 'z_dive' ? -38 : -16;
    targetY = f.mv === 'z_dive' ? -44 : 38;
  } else if (braking && f.t < 7) {
    // Інерційне закидання плаща ВПЕРЕД після різкого гальмування!
    targetX = 28;
    targetY = -8;
  } else if (f.st === 'hit' || f.st === 'air_hit') {
    targetX = 22;
    targetY = -12;
  } else if (f.st === 'atk') {
    targetX += -12;
  }

  targetX = Math.max(-62, Math.min(46, targetX));
  targetY = Math.max(-48, Math.min(42, targetY));

  const k = braking ? 0.16 : 0.22;
  const damp = braking ? 0.72 : 0.66;
  state.velX = (state.velX + (targetX - state.lagX) * k) * damp;
  state.velY = (state.velY + (targetY - state.lagY) * k) * damp;
  state.lagX += state.velX;
  state.lagY += state.velY;
  state.turnSnap *= 0.86;

  state.prevX = worldX;
  state.prevY = f.y || 0;
  state.prevFace = face;
  return state;
}

// Малює ізольований HD-плащ позаду Супермена з 8 плавними хвильовими смугами (zero seams).
export function drawSupermanCapeTrail(c, trail) {
  const { img, x, y, face, scale = 1, lagX = 0, lagY = 0, turnSnap = 0, time = 0, crouch = false } = trail;
  if (!img) return;
  const slices = 8;
  const sliceH = CAPE_IMG_H / slices;
  const heightScale = crouch ? 0.74 : 1.0;
  const stretchX = 1 + Math.min(0.45, Math.abs(lagX) / 140) + turnSnap * 0.16;

  c.save();
  c.translate(x, y);
  c.scale(face * scale, scale);
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  // Ледь приглушуємо хвіст плаща позаду бойового спрайта, щоб не сперечався із запеченим основним плащем
  c.globalAlpha = 0.72;
  c.filter = 'brightness(0.84) contrast(1.04)';

  for (let i = 0; i < slices; i++) {
    const u0 = i / slices;
    const u1 = (i + 1) / slices;
    const w0 = Math.pow(u0, 1.35);
    const wave = (Math.sin(time * 0.14 - i * 0.62) * 5.8 + Math.sin(time * 0.089 - i * 0.41) * 3.1) * (0.25 + w0 * 1.15);
    const ox = (lagX * 0.92 + wave + turnSnap * 14 * Math.sin(u0 * Math.PI)) * w0;
    const oy = (lagY * 0.88) * w0;

    const sy = CAPE_IMG_Y0 + i * sliceH;
    const sh = Math.min(sliceH + 1.5, CAPE_IMG_Y0 + CAPE_IMG_H - sy);
    const dx = (CAPE_IMG_X0 - CAPE_PIN_X - 8) * (0.94 + w0 * 0.08 * stretchX) + ox;
    const dy = (sy - CAPE_PIN_Y + (crouch ? 58 : 10)) * heightScale + oy;
    const dw = CAPE_IMG_W * (0.94 + w0 * 0.10 * stretchX);
    const dh = sh * heightScale + 1.2;

    c.drawImage(img, CAPE_IMG_X0, sy, CAPE_IMG_W, sh, dx, dy, dw, dh);
  }
  c.restore();
}
