// Q-3: динамічна камера — плавне наведення фокусу, зум ближнього бою/захвату/фаталіті та тряска/мікрозум.
import { VIEW_W, VIEW_H } from '../sim/core.js';

export function updateCamera(S, F, cam, gy, fin, scale) {
  let targetCamZoom = 1, focusX = VIEW_W / 2, focusY = gy - 32;
  if (F && S.ph !== 'select') {
    const alive = F.filter((f) => f.st !== 'gone');
    if (alive.length === 1) {
      // Коли жертва зникла після фаталіті — кінематографічний крупний план виключно на переможця
      const w = alive[0];
      targetCamZoom = 1.24;
      focusX = Math.max(48, Math.min(VIEW_W - 48, w.x - cam));
      focusY = gy - 36;
    } else {
      const dist = Math.abs(F[1].x - F[0].x);
      const maxH = Math.max(F[0].y, F[1].y);
      const midX = (F[0].x + F[1].x) * 0.5 - cam;
      const midY = gy - Math.max(F[0].y, F[1].y) * 0.45 - 32;
      if (S.ph === 'finisher' || S.fin.done) {
        if (S.fin.done) targetCamZoom = 1.24;
        else if (S.F[S.fin.by].ch === 0) {
          targetCamZoom = S.fin.variant === 0 ? 1.19 : S.fin.variant === 1 ? 1.20 : 1.15;
        } else if (S.F[S.fin.by].ch === 1 && S.fin.variant === 1) {
          const actorOy = fin?.pose[S.fin.by]?.oy || 0;
          targetCamZoom = actorOy > 80 ? 1.04 : 1.20;
        } else {
          targetCamZoom = 1.16;
        }
      } else if (F.some((f) => f.st === 'ultra_att')) {
        const ua = F.find((f) => f.st === 'ultra_att');
        targetCamZoom = ua.t < 18 ? 1.20 : ua.t < 42 ? 1.14 : 1.10;
      } else if (F.some((f) => f.st === 'grab_att')) {
        const ga = F.find((f) => f.st === 'grab_att');
        targetCamZoom = ga.ch === 1 ? 1.0 : 1.18;
        if (ga.ch !== 1) focusY = Math.max(36, gy - Math.max(F[0].y, F[1].y) * 0.62 - 32);
      } else if (maxH < 32 && dist < 72) {
        targetCamZoom = 1.11;
      } else if (maxH < 44 && dist < 130) {
        targetCamZoom = 1.05;
      }
      // Гарантуємо, що обидва бійці + запас 46u з боків завжди поміщаються у кадрі
      const maxFit = (VIEW_W - 24) / Math.max(120, dist + 96);
      targetCamZoom = Math.max(1, Math.min(targetCamZoom, maxFit));
      focusX = Math.max(48, Math.min(VIEW_W - 48, midX));
      if (!F.some((f) => f.st === 'grab_att' && f.ch !== 1)) focusY = Math.max(40, Math.min(VIEW_H - 22, midY));
    }
  }
  // C-4: у третьому фаталіті Мері трохи зміщуємо фокус у бік стіни під час удару
  if (F && S.ph === 'finisher' && !S.fin.done && S.F[S.fin.by]?.ch === 3 && S.fin.variant === 2 && S.fin.t >= 50 && S.fin.t < 110) {
    focusX = Math.max(48, Math.min(VIEW_W - 48, focusX + S.F[S.fin.by].face * 24));
  }
  this.camFx = this.camFx == null || S.ph === 'select' ? focusX : this.camFx + (focusX - this.camFx) * 0.08;
  this.camFy = this.camFy == null || S.ph === 'select' ? focusY : this.camFy + (focusY - this.camFy) * 0.08;
  focusX = this.camFx; focusY = this.camFy;
  this.camZoom = (this.camZoom ?? 1) + (targetCamZoom - (this.camZoom ?? 1)) * 0.08;

  let ox = 0, oy = 0;
  if (this.shake > 0.3) {
    ox = Math.round((Math.random() - 0.5) * this.shake) * scale;
    oy = Math.round((Math.random() - 0.5) * this.shake) * scale;
    this.shake *= 0.82;
  } else this.shake = 0;
  if (this.zoom.hold > 0) this.zoom.hold--;
  else if (this.zoom.mag > 1.001) this.zoom.mag = 1 + (this.zoom.mag - 1) * 0.84;
  else this.zoom.mag = 1;
  const z = this.zoom.mag * this.camZoom;
  const dw = VIEW_W * scale * z, dh = VIEW_H * scale * z;
  const zx = z > 1.001 ? Math.max(VIEW_W * scale - dw, Math.min(0, focusX * scale * (1 - z))) : 0;
  const zy = z > 1.001 ? Math.max(VIEW_H * scale - dh, Math.min(0, focusY * scale * (1 - z))) : 0;
  return { ox, oy, z, dw, dh, zx, zy };
}
