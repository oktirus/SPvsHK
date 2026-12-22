// Рендерер: арена 320x180 та спрайти з масштабом DETAIL на полотні 1280x720, поверх — HUD і написи.
import { VIEW_W, VIEW_H, STAGE_W, FLOOR_Y, INTRO_FIGHT, FINISH_TIME, WINS_NEEDED, debugBoxes } from '../sim/core.js';
import { CHARS, ROSTER, FINISHERS } from '../sim/data.js';
import { ARENAS, PROP_RANGE, arenaProps } from '../sim/arenas.js';
import { DETAIL, PixBuf, SPR_W, SPR_H, SPR_OX, SPR_OY } from './pixel.js';
import { POSES, BODY, fighterPose, lerpPose, solve } from './rig.js';
import { impactEvent, stagePositions, stagePose } from './motion.js';
import { drawChar, UI_COLORS } from './characters.js';
import { buildStage, drawStage, drawProp, drawProps, drawPropBreak, drawHydrantSpill, loadRooftopArt, ROOFTOP_PUDDLES } from './stage.js';
import { drawStreetHancock, loadStreetHancock, hkStrikePoint } from './hancock-street-atlas.js';
import { drawSuperman2025, loadSuperman2025, sm25StrikePoint, sm25LimbPoint, SM25_EYES } from './superman-2025-atlas.js';
import { loadAllIdleRigs, drawLbsIdleRig, LBS_IDLE_CELL, LBS_IDLE_ANCHOR_X, LBS_IDLE_ANCHOR_Y } from './lbs-idle-configs.js';
import { drawHdFighter } from './hd-atlas.js';
import { loadSupergirl2026, supergirl2026Frame, SG26_EYES, SG26_MOUTH, sg26StrikePoint } from './supergirl-2026-atlas.js';
import { loadMaryEmbrey, maryEmbreyFrame, maryStrikePoint } from './mary-embrey-atlas.js';

const SCALE = 6;
const UI_SCALE = SCALE / 4; // Логічний HUD 1280×720 рендериться у чіткому 1920×1080 зі згладжуванням
const streetColors = ['#ff9c54','#ffe6b8'];
const superman2025Colors = ['#5ec2ff','#ffe27a'];
const supergirl2026Colors = ['#ff5c7a','#ffe066'];
const maryEmbreyColors = ['#b892ff','#ffd27a'];
const colors = slot =>
  slot.atlas === 'superman-2025' ? superman2025Colors
  : slot.atlas === 'hancock-street' ? streetColors
  : slot.atlas === 'supergirl-2026' ? supergirl2026Colors
  : slot.atlas === 'mary-embrey' ? maryEmbreyColors
  : UI_COLORS[slot.ch];
const atlasLoaders = {
  'hancock-street': loadStreetHancock,
  'superman-2025': loadSuperman2025,
  'supergirl-2026': loadSupergirl2026,
  'mary-embrey': loadMaryEmbrey,
};
const isHdAtlas = id => id === 'supergirl-2026' || id === 'mary-embrey';

async function loadVfxAtlas() {
  const [img, data] = await Promise.all([
    new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('vfx-pixelfx.png load failed'));
      i.src = 'sprites/vfx-pixelfx.png';
    }),
    fetch('sprites/vfx-pixelfx.json').then(r => { if (!r.ok) throw new Error('vfx-pixelfx.json'); return r.json(); }),
  ]);
  return { img, fx: data.fx };
}

function loadPortraits() {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('portraits.png load failed'));
    i.src = 'sprites/portraits.png';
  });
}
const ease = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);

// Єдина візуальна трансформація спрайта та точок контакту (півот обертання [0, 30u] від стоп).
function fighterVisualTransform(atlasId, f, vic, worldX, prevSt, brakeTicks = 0) {
  let rot = 0, visLift = 0, sx = 1, sy = 1, recoilX = 0;
  // 1) Для Надзвукового польоту проти високо підкинутого суперника нахиляємо вектор польоту до цілі
  if (atlasId === 'superman-2025' && f.st === 'atk' && f.mv === 'z_comet' && f.t >= 10 && f.t < 24) {
    if (vic && vic.y > f.y + 10) {
      const dy = vic.y - f.y;
      const dx = Math.max(20, Math.abs(vic.x - worldX));
      rot = -f.face * Math.min(0.48, Math.atan2(dy, dx) * 0.85);
      visLift = Math.min(18, (dy - 10) * 0.52);
    }
  }
  // 2d) У «Криптоніанській каруселі» (захват Супергьорл) жертва злегка відхиляється у повітрі й перекидається, а не стоїть стовпом на спині
  if (f.st === 'grab_vic' && vic && vic.ch === 2 && vic.st === 'grab_att' && vic.t >= 18 && vic.t <= 48) {
    const p = (vic.t - 18) / 30;
    rot = -f.face * (0.48 + p * 0.95);
    visLift += 6 + Math.sin(p * Math.PI) * 8;
  }
  // 2) Віддача та легке просідання в блоці під ударом (bstun); для #67 і Хенкока зміщуємо корпус трохи назад
  if (f.st === 'bstun') {
    const k = Math.max(0, Math.min(1, f.stun / 12));
    const isSmBlock = atlasId === 'superman-2025' && !f.bc;
    const isHkBlock = atlasId === 'hancock-street' && !f.bc;
    const isSgBlock = atlasId === 'supergirl-2026' && !f.bc;
    recoilX = -f.face * (isSmBlock ? 3.8 : isHkBlock ? 3.5 : isSgBlock ? 3.2 : 2.4) * k;
    sx = 1 + (isSmBlock || isHkBlock || isSgBlock ? 0.04 : 0.03) * k;
    sy = 1 - (isSmBlock || isHkBlock || isSgBlock ? 0.05 : 0.04) * k;
  }
  // 2b) Жертва 2-секундного захвату Хенкока летить СТРОГО ВЕРТИКАЛЬНО у позі #27 (SM/SG/MR) / #70 (HK):
  // - при підйомі (t = 15..118) — головою ДОГОРИ (+face * PI/2),
  // - при падінні (t = 119..135) — головою ВНИЗ (-face * PI/2).
  if (f.st === 'grab_vic' && vic && vic.ch === 1 && vic.st === 'grab_att' && vic.t >= 15 && vic.t <= 135) {
    rot = (vic.t <= 118 ? 1 : -1) * f.face * Math.PI * 0.5;
  }
  // 2c) У «Падінні метеора» (Фаталіті 2 Хенкока) додаємо помірний нахил до нової пози #77 meteor_dive (~55° вниз)
  if (f.ch === 1 && f.st === 'fin_att' && f.t >= 48 && f.t < 67 && vic && vic.st === 'fin_vic' && f.y > 0) {
    rot = f.face * 0.24;
  }
  // 3) Плавне гальмування після тривалого спринту (короткий нахил назад і повернення ваги)
  if (f.st === 'stand' && brakeTicks > 0) {
    const bk = brakeTicks / 9;
    rot = -f.face * 0.065 * bk;
    recoilX = f.face * 1.4 * Math.sin(bk * Math.PI);
    sx = 1 + 0.025 * bk;
    sy = 1 - 0.025 * bk;
  }
  // 4) Амортизація приземлення (squash/stretch на перших 4 кадрах)
  if (f.st === 'stand' && prevSt?.landed && f.t < 4) {
    const lk = (4 - f.t) / 4;
    sx = 1 + 0.055 * lk;
    sy = 1 - 0.055 * lk;
  }
  return { rot, visLift, sx, sy, recoilX };
}

// Застосовує ту саму матрицю трансформації, що й Canvas у pendingDrawFighters, до світової точки кінцівки.
function transformFighterPoint(pt, f, worldX, xform) {
  if (!pt || !xform) return pt;
  const dx = pt[0] - worldX;
  const dy = pt[1] - f.y;
  const sx = xform.sx ?? 1, sy = xform.sy ?? 1;
  let px = dx * sx;
  let py = -dy * sy + 30;
  if (xform.rot) {
    const cs = Math.cos(xform.rot), sn = Math.sin(xform.rot);
    const rx = px * cs - py * sn;
    const ry = px * sn + py * cs;
    px = rx;
    py = ry;
  }
  return [worldX + (xform.recoilX || 0) + px, f.y + (xform.visLift || 0) + (30 - py)];
}

// Єдина світова точка завершення теплового зору (спільна для променя, спалахів і диму).
function heatVisionTarget(atk, op, pos, isSm25 = true) {
  const opCrouching = op.st === 'crouch' || (op.st === 'block' && op.bc) || (op.st === 'bstun' && op.bc) || (op.st === 'atk' && CHARS[op.ch].moves[op.mv]?.crouch);
  const inFront = (pos[op.i] - pos[atk.i]) * atk.face > 0;
  const hitTarget = inFront && !opCrouching && op.st !== 'down' && op.st !== 'gone' && !op.hidden;
  const headBackOff = (op.st === 'hit' || op.st === 'bstun') ? 13.5 : 1.5;
  const eyeY = atk.y + (isSm25 ? 51.4 : 50);
  const endX = hitTarget ? (pos[op.i] - op.face * headBackOff) : (pos[atk.i] + atk.face * 360);
  return { hitTarget, endX, targetY: eyeY, headBackOff };
}
const FONT = '"Segoe UI Black", "Montserrat", "Arial Black", system-ui, sans-serif';
const ARROWS = { F: '→', B: '←', D: '↓', U: '↑' };

export function motionText(motion, btn, face = 1) {
  const map = face > 0 ? ARROWS : { ...ARROWS, F: '←', B: '→' };
  return [...motion].map((c) => map[c]).join(' ') + ' + ' + btn;
}

export class Renderer {
  constructor(canvas) {
    this.cv = canvas; canvas.width = VIEW_W * SCALE; canvas.height = VIEW_H * SCALE;
    this.ctx = canvas.getContext('2d');
    this.low = document.createElement('canvas'); this.low.width = VIEW_W * DETAIL; this.low.height = VIEW_H * DETAIL;
    this.lx = this.low.getContext('2d');
    this.lx.scale(DETAIL, DETAIL);
    this.lowFx = document.createElement('canvas'); this.lowFx.width = VIEW_W * DETAIL; this.lowFx.height = VIEW_H * DETAIL;
    this.lxFx = this.lowFx.getContext('2d');
    this.lxFx.scale(DETAIL, DETAIL);
    this.spr = [0, 1].map(() => {
      const c = document.createElement('canvas'); c.width = SPR_W; c.height = SPR_H;
      const x = c.getContext('2d'); return { c, x, buf: new PixBuf(), img: x.createImageData(SPR_W, SPR_H) };
    });
    this.stages = ARENAS.map((_, index) => buildStage(index));
    this.rooftopArt = null;
    loadRooftopArt().then(art => { this.rooftopArt = art; }).catch(err => {
      console.error('Не вдалося завантажити 4K сцену даху', err);
    });
    this.atlases = {};
    this.atlasErrors = new Set();
    this.idleRigs = {};
    loadAllIdleRigs((id, rig) => { this.idleRigs[id] = rig; });
    this.vfxAtlas = null;
    loadVfxAtlas().then(v => { this.vfxAtlas = v; }).catch(err => {
      console.error('Не вдалося завантажити pixelfx VFX', err);
    });
    this.portraits = null;
    loadPortraits().then(img => { this.portraits = img; }).catch(err => {
      console.error('Не вдалося завантажити портрети бійців', err);
    });
    for (const [id, load] of Object.entries(atlasLoaders)) {
      load().then(atlas => { this.atlases[id] = atlas; }).catch(err => {
        this.atlasErrors.add(id);
        console.error('Не вдалося завантажити спрайти', id, err);
      });
    }
    this.reset();
  }

  reset() {
    this.time = 0; this.parts = []; this.vfx = []; this.propBreaks = []; this.hydrantSpills = []; this.parkLeaves = []; this.parkBirds = [];
    this.parkPulse = 0; this.shake = 0; this.flash = 0; this.zoom = { mag: 1, hold: 0, x: VIEW_W / 2, y: VIEW_H / 2 };
    this.camX = (STAGE_W - VIEW_W) / 2; this.camZoom = 1;
    this.pendingHdFx = []; this.pendingHdBackFx = [];
    this.banner = null; this.hpLag = [100, 100]; this.pop = [null, null]; this.combo = [null, null]; this.maxCombo = [0, 0];
    this.previous = [null, null];
    this.prevFrozen = [false, false];
    this.idlePhase = [0, 31];
    this.surfaceDecals = [];
    this.puddleRipples = [];
    this.lastMeter = [0, 0];
    this.meterFlash = [0, 0];
    this.lastRoundKey = '';
    this.walkTrack = [{ ticks: 0, dir: 0, brake: 0 }, { ticks: 0, dir: 0, brake: 0 }];
    this.rigMotion = [{}, {}];
    for (const sp of this.spr) { sp.clothTick = null; sp.lastStepTime = null; }
  }

  addSurfaceDecal(x, kind = 'crack', r = 18) {
    this.surfaceDecals.push({ x, kind, r, t: 0, dur: kind === 'scorch' ? 1400 : 960, seed: Math.round(x * 7) % 100 });
    if (this.surfaceDecals.length > 14) this.surfaceDecals.shift();
  }

  triggerPuddleRipples(x, strength = 1) {
    for (const pd of ROOFTOP_PUDDLES) {
      const dist = Math.abs(x - pd.x);
      if (dist <= pd.rx + 36) {
        const k = Math.max(0.35, 1 - dist / (pd.rx + 42)) * strength;
        this.puddleRipples.push({ px: pd.x, pyOff: pd.yOff, rx: pd.rx, ry: pd.ry, t: 0, dur: 46, k });
      }
    }
    if (this.puddleRipples.length > 12) this.puddleRipples.splice(0, this.puddleRipples.length - 12);
  }

  kickRoofDebris(x, n = 6) {
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI * (0.15 + Math.random() * 0.7);
      const spd = 0.7 + Math.random() * 1.9;
      this.parts.push({
        x: x + (Math.random() - 0.5) * 14,
        y: 1.5,
        vx: Math.cos(ang) * spd * 0.9,
        vy: Math.abs(Math.sin(ang)) * spd + 0.45,
        g: 0.14,
        life: 16 + (i % 9),
        max: 25,
        color: i % 3 === 0 ? '#6a5b60' : i % 2 ? '#4d414a' : '#9c867c',
        s: i % 2 ? 1.5 : 1.0,
        round: i % 2 === 0,
      });
    }
  }

  focusZoom(mag, wx, wy, cam, gy, hold = 5) {
    if (mag < this.zoom.mag && this.zoom.hold > 0) return;
    const sx = Math.max(36, Math.min(VIEW_W - 36, wx - cam));
    const sy = Math.max(28, Math.min(VIEW_H - 28, gy - wy));
    this.zoom = { mag: Math.max(this.zoom.mag, mag), hold: Math.max(this.zoom.hold, hold), x: sx, y: sy };
  }

  footDust(x, dir = 0, n = 6, color = '#b89b87') {
    for (let i = 0; i < n; i++) {
      const spread = (Math.random() - 0.5) * 1.1;
      const vx = dir ? dir * (0.45 + Math.random() * 0.95) + spread * 0.35 : spread * 1.45;
      this.parts.push({
        x: x + (Math.random() - 0.5) * 10,
        y: 1 + Math.random() * 1.5,
        vx,
        vy: 0.18 + Math.random() * 0.42,
        g: 0.012,
        life: 13 + (i % 6),
        max: 19,
        color,
        s: i % 3 === 0 ? 1.8 : 1.2,
        round: true,
      });
    }
  }

  propDebris(kind, x, y, dir = 1, count = 8) {
    if (kind !== 'bench' && kind !== 'trashbin') return;
    const cols = kind === 'bench'
      ? ['#e5a964', '#a86832', '#c98842', '#525c68']
      : ['#f6f4ec', '#dce6ec', '#7ed09e', '#ffe394'];
    const isPaper = kind === 'trashbin';
    for (let i = 0; i < count; i++) {
      const angle = (Math.random() - 0.5) * Math.PI * 0.9;
      const spd = 0.8 + Math.random() * 2.2;
      this.parts.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 8,
        vx: (dir || 1) * Math.cos(angle) * spd * 0.7 + (Math.random() - 0.5) * 1.3,
        vy: Math.abs(Math.sin(angle)) * spd + 0.7,
        g: isPaper ? 0.042 : 0.14,
        life: isPaper ? 26 + (i % 10) : 18 + (i % 8),
        max: isPaper ? 36 : 26,
        color: cols[i % cols.length],
        s: isPaper ? 1.6 : 2.0,
      });
    }
  }

  spawnParkLeaves(cam, gy, count = 16, originX = null) {
    if (this.parkLeaves.length > 90) this.parkLeaves.splice(0, this.parkLeaves.length - 90);
    const cols = ['#ff9e44', '#e85d38', '#ffd24a', '#d87638'];
    for (let i = 0; i < count; i++) {
      const fromOrigin = originX != null && i % 2 === 0;
      this.parkLeaves.push({
        x: fromOrigin ? originX + (Math.random() - 0.5) * 44 : cam + 12 + Math.random() * (VIEW_W - 24),
        y: fromOrigin ? Math.max(24, gy - (72 + Math.random() * 44)) : Math.max(10, gy - (96 + Math.random() * 34)),
        vx: (Math.random() - 0.5) * 1.15,
        vy: 0.34 + Math.random() * 0.42,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.16,
        scale: 0.78 + (i % 3) * 0.22,
        life: 96 + (i % 5) * 10,
        max: 140,
        color: cols[i % cols.length],
      });
    }
    if (this.parkBirds.length < 18) {
      const bxBase = originX ?? (cam + VIEW_W * 0.5);
      const birdCount = count >= 14 ? 5 : 3;
      for (let b = 0; b < birdCount; b++) {
        this.parkBirds.push({
          x: bxBase + (Math.random() - 0.5) * 90,
          y: 66 + Math.random() * 20,
          vx: (b % 2 ? 1 : -1) * (0.75 + Math.random() * 0.55),
          vy: -(0.52 + Math.random() * 0.38),
          phase: Math.random() * Math.PI * 2,
          life: 95 + (b % 4) * 12,
        });
      }
    }
  }

  spawnVfx(key, x, y, face = 1, scale = 1, maxFrames = 0) {
    if (!this.vfxAtlas?.fx?.[key]) return;
    const fx = this.vfxAtlas.fx[key];
    const len = maxFrames > 0 ? Math.min(maxFrames, fx.frames.length) : fx.frames.length;
    this.vfx.push({ key, x, y, face, scale, t: 0, fps: fx.fps || 15, len });
  }

  drawVfxSprite(g, key, fi, wx, wy, face = 1, scale = 1, angle = 0) {
    const v = this.vfxAtlas;
    const grp = v?.fx?.[key];
    if (!grp || !grp.frames.length) return false;
    const fr = grp.frames[Math.max(0, Math.min(grp.frames.length - 1, fi))];
    g.save();
    g.imageSmoothingEnabled = false;
    g.translate(Math.round(wx), Math.round(wy));
    g.scale(face * scale, scale);
    if (angle) g.rotate(angle);
    g.drawImage(v.img, fr.x, fr.y, fr.w, fr.h, -fr.ox, -fr.oy, fr.w, fr.h);
    g.restore();
    return true;
  }

  drawHitboxes(g, S, cam, gy) {
    const boxes = debugBoxes(S);
    g.save();
    g.lineWidth = 0.8;
    for (const { i, box: [x, y, w, h] } of boxes.hurt) {
      g.fillStyle = i ? 'rgba(0, 175, 255, 0.16)' : 'rgba(0, 229, 255, 0.18)';
      g.strokeStyle = i ? 'rgba(110, 210, 255, 0.85)' : 'rgba(0, 229, 255, 0.92)';
      g.fillRect(x - cam, gy - y - h, w, h);
      g.strokeRect(x - cam + 0.4, gy - y - h + 0.4, w - 0.8, h - 0.8);
    }
    g.setLineDash([2, 2]);
    for (const { box: [x, y, w, h] } of boxes.grab) {
      g.fillStyle = 'rgba(255, 224, 102, 0.12)';
      g.strokeStyle = 'rgba(255, 224, 102, 0.88)';
      g.fillRect(x - cam, gy - y - h, w, h);
      g.strokeRect(x - cam + 0.4, gy - y - h + 0.4, w - 0.8, h - 0.8);
    }
    g.setLineDash([]);
    for (const { box: [x, y, w, h] } of boxes.hit) {
      g.fillStyle = 'rgba(255, 42, 122, 0.30)';
      g.strokeStyle = '#ff2a7a';
      g.fillRect(x - cam, gy - y - h, w, h);
      g.strokeRect(x - cam + 0.4, gy - y - h + 0.4, w - 0.8, h - 0.8);
    }
    g.restore();
  }

  // На 4K аренах («Дахи над портом», «Міський парк») бійці стоять у центрі полотна (+12u), а предмети лишаються біля парапету/балюстради.
  groundY(S) {
    if (!this.rooftopArt) return FLOOR_Y;
    if (S.arena === 0 && this.rooftopArt.bg) return FLOOR_Y + 12;
    if (S.arena === 1 && this.rooftopArt.parkBg) return FLOOR_Y + 12;
    return FLOOR_Y;
  }

  // ---------- події симуляції → ефекти ----------
  handleEvents(S) {
    if (this.parts.length > 500) this.parts.splice(0, this.parts.length - 500); // у фоновій вкладці малювання немає — не копимо частинки
    const pos = S.F && stagePositions(S.F);
    const gy = this.groundY(S);
    const dustCol = S.arena === 1 ? '#b7ad9b' : '#b89b87';
    const gap = S.F ? Math.abs((pos?.[1] ?? S.F[1].x) - (pos?.[0] ?? S.F[0].x)) : Infinity;
    for (const event of S.ev) {
      let e = impactEvent(event,S.F,pos);
      // Для Супермена 2025 беремо точну координату ударної кінцівки через ту саму матрицю трансформації, що й спрайт
      let isLaserHit = false;
      let isFrostHit = false;
      if ((event.e === 'hit' || event.e === 'block') && S.F && pos && event.i != null) {
        const atk = S.F[event.i];
        const vic = S.F[1 - event.i];
        const atkAtlas = atk ? ROSTER[S.sel[atk.i].c]?.atlas : null;
        const vicAtlas = vic ? ROSTER[S.sel[vic.i].c]?.atlas : null;
        if (atk && atkAtlas === 'superman-2025') {
          const xform = fighterVisualTransform(atkAtlas, atk, vic, pos[atk.i], this.previous[atk.i], this.walkTrack?.[atk.i]?.brake || 0);
          if (atk.st === 'atk' && atk.mv === 'z_spear' && vic) {
            const ht = heatVisionTarget(atk, vic, pos, true);
            e = { ...e, x: ht.endX, y: ht.targetY };
            isLaserHit = true;
          } else if (atk.st === 'atk' && atk.mv === 'z_frost' && vic) {
            e = { ...e, x: pos[vic.i] - vic.face * 6, y: vic.y + 38 };
            isFrostHit = true;
          } else if (atk.st === 'grab_att' || atk.st === 'ultra_att') {
            const isUltra = atk.st === 'ultra_att';
            if (isUltra) {
              if (atk.t < 16) {
                const lp = transformFighterPoint(sm25LimbPoint(30, atk, pos[atk.i], gap), atk, pos[atk.i], xform);
                if (lp) e = { ...e, x: lp[0], y: lp[1] };
              } else if (atk.t < 44 && vic) {
                e = { ...e, x: pos[vic.i] - vic.face * 4.5, y: vic.y + 40 };
                isLaserHit = true;
              } else {
                const lp = transformFighterPoint(sm25LimbPoint(34, atk, pos[atk.i], gap), atk, pos[atk.i], xform);
                if (lp) e = { ...e, x: lp[0], y: lp[1] };
              }
            } else {
              if (atk.t < 23 && vic) {
                // Спалах підйому точно в точці стискання комірця (без вибуху в повітрі між руками)
                e = { ...e, x: pos[atk.i] + atk.face * 20, y: atk.y + 45 };
              } else if (atk.t < 39 && vic) {
                e = { ...e, x: pos[vic.i] + vic.face * 3.5, y: vic.y + 47 };
                isLaserHit = true;
              } else if (vic) {
                e = { ...e, x: pos[vic.i], y: Math.max(4, vic.y + 12) };
              }
            }
          } else {
            const rawLp = sm25StrikePoint(atk, pos[atk.i], gap);
            const lp = transformFighterPoint(rawLp, atk, pos[atk.i], xform);
            if (lp) e = { ...e, x: lp[0], y: lp[1] };
          }
        } else if (atk && atkAtlas === 'hancock-street') {
          const xform = fighterVisualTransform(atkAtlas, atk, vic, pos[atk.i], this.previous[atk.i], this.walkTrack?.[atk.i]?.brake || 0);
          if (atk.st === 'grab_att' && vic) {
            e = { ...e, x: pos[vic.i], y: atk.t < 20 ? 34 : Math.max(4, vic.y + 8) };
          } else if (atk.st === 'ultra_att' && vic) {
            e = { ...e, x: pos[vic.i], y: Math.max(8, vic.y + 28) };
          } else {
            const rawLp = hkStrikePoint(atk, pos[atk.i], gap);
            const lp = transformFighterPoint(rawLp, atk, pos[atk.i], xform);
            if (lp) e = { ...e, x: lp[0], y: lp[1] };
          }
        } else if (atk && atkAtlas === 'supergirl-2026') {
          const xform = fighterVisualTransform(atkAtlas, atk, vic, pos[atk.i], this.previous[atk.i], this.walkTrack?.[atk.i]?.brake || 0);
          if (atk.st === 'grab_att' && vic) {
            e = { ...e, x: pos[vic.i], y: Math.max(10, vic.y + 24) };
          } else if (atk.st === 'ultra_att' && vic) {
            e = { ...e, x: pos[vic.i], y: Math.max(14, vic.y + 28) };
          } else {
            const rawLp = sg26StrikePoint(atk, pos[atk.i], gap);
            const lp = transformFighterPoint(rawLp, atk, pos[atk.i], xform);
            if (lp) e = { ...e, x: lp[0], y: lp[1] };
          }
        } else if (atk && atkAtlas === 'mary-embrey') {
          const xform = fighterVisualTransform(atkAtlas, atk, vic, pos[atk.i], this.previous[atk.i], this.walkTrack?.[atk.i]?.brake || 0);
          if (atk.st === 'grab_att' && vic) {
            e = { ...e, x: pos[vic.i], y: Math.max(10, vic.y + 24) };
          } else if (atk.st === 'ultra_att' && vic) {
            e = { ...e, x: pos[vic.i], y: Math.max(14, vic.y + 28) };
          } else {
            const rawLp = maryStrikePoint(atk, pos[atk.i], gap);
            const lp = transformFighterPoint(rawLp, atk, pos[atk.i], xform);
            if (lp) e = { ...e, x: lp[0], y: lp[1] };
          }
        }
        // Для блоку Супермена #67 і Хенкока ставимо щит-дугу й іскри на межі передпліч
        if (event.e === 'block' && !isLaserHit && vic && (vicAtlas === 'superman-2025' || vicAtlas === 'hancock-street') && !vic.bc) {
          e = { ...e, x: pos[vic.i] + vic.face * 13.5, y: Math.max(vic.y + 32, Math.min(vic.y + 48, e.y)) };
        }
      }
      switch (e.e) {
        case 'hit': {
          const atk = S.F?.[e.i];
          const dir = atk?.face || (e.x >= (pos?.[e.i] ?? e.x) ? 1 : -1);
          if (isLaserHit) {
            for (let i = 0; i < (e.heavy ? 6 : 4); i++) this.spark(e.x, e.y, i % 2 ? '#ff3a4a' : '#fff4c4', 1.4, 5 + (i % 3));
            this.pendingHdFx.push({ kind: 'impact', x: e.x, y: e.y, dir, heavy: !!e.heavy, t: 0, dur: 4, col: '#ff4252' });
          } else if (isFrostHit) {
            for (let i = 0; i < 6; i++) this.dirSpark(e.x, e.y, dir, i % 2 ? '#c8f4ff' : '#ffffff', 1.8, 7 + (i % 3));
            this.pendingHdFx.push({ kind: 'impact', x: e.x, y: e.y, dir, heavy: false, t: 0, dur: 6, col: '#7ce4ff' });
          } else {
            const n = e.heavy ? 10 : 6;
            for (let i = 0; i < n; i++) this.dirSpark(e.x, e.y, dir, i % 3 ? '#ffe27a' : '#ffffff', e.heavy ? 2.8 : 1.9, 8 + (i % 5));
            this.pendingHdFx.push({ kind: 'impact', x: e.x, y: e.y, dir, heavy: !!e.heavy, t: 0, dur: (atk && (atk.st === 'grab_att' || atk.st === 'ultra_att')) ? 6 : (e.heavy ? 10 : 7), col: e.heavy ? '#ffaa44' : '#ffe89c' });
            if (e.heavy) {
              for (let i = 0; i < 4; i++) this.dirSpark(e.x, e.y, dir, '#ff8a3a', 1.7, 13);
            }
          }
          if (e.heavy) {
            this.focusZoom(1.045, e.x, e.y, this.camX, gy, 5);
            if (S.arena === 1) { this.parkPulse = Math.max(this.parkPulse, 52); this.spawnParkLeaves(this.camX, gy, 14, e.x); }
          }
          if (e.ko) this.focusZoom(1.08, e.x, e.y, this.camX, gy, 15);
          this.shake = Math.max(this.shake, e.heavy ? 3.2 : 1.8); if (e.heavy && !isLaserHit) this.flash = Math.max(this.flash, 1);
          if (e.n >= 1) this.maxCombo[e.i] = Math.max(this.maxCombo[e.i], e.n);
          if (e.n >= 2) this.combo[e.i] = { n: e.n, dmg: e.dmg, t: 0 };
          break;
        }
        case 'block': {
          const dir = S.F?.[e.i]?.face || 1;
          if (isLaserHit) {
            for (let i = 0; i < 4; i++) this.dirSpark(e.x, e.y, -dir, i % 2 ? '#ff6a78' : '#fff4c4', 1.6, 6);
            this.pendingHdFx.push({ kind: 'block', x: e.x, y: e.y, dir, t: 0, dur: 6, col: '#ff8a96' });
          } else {
            for (let i = 0; i < 5; i++) this.dirSpark(e.x, e.y, -dir, i % 2 ? '#9fd8ff' : '#ffffff', 1.6, 7);
            this.pendingHdFx.push({ kind: 'block', x: e.x, y: e.y, dir, t: 0, dur: 8, col: '#9fd8ff' });
          }
          break;
        }
        case 'armor':
          for (let i = 0; i < 10; i++) this.spark(e.x, e.y, '#8ff4ff', 2.4, 10);
          this.spawnVfx('zap_hit', e.x, e.y, 1, 0.72);
          this.shake = Math.max(this.shake, 3);
          break;
        case 'clash':
          for (let i = 0; i < 14; i++) this.spark(e.x, e.y, i % 2 ? '#8ff4ff' : '#ffe27a', 2.6, 14);
          this.spawnVfx('crit_hit', e.x, e.y, 1, 0.85);
          break;
        case 'land': {
          const f = S.F?.[e.i];
          if (f && pos) this.footDust(pos[e.i], 0, 7, dustCol);
          break;
        }
        case 'fall': case 'slam': {
          const f = S.F[e.i];
          const sx = (f.st === 'grab_att' || f.st === 'ultra_att') ? pos[1 - f.i] : pos[f.i];
          this.footDust(sx, 0, e.e === 'slam' ? 10 : 8, dustCol);
          if (e.e === 'slam') {
            this.pendingHdFx.push({ kind: 'shockwave', x: sx, y: 0, t: 0, dur: 18, col: '#f4dcc0', r: 34 });
            if (S.arena === 1) { this.parkPulse = Math.max(this.parkPulse, 56); this.spawnParkLeaves(this.camX, gy, 16, sx); }
          }
          this.shake = Math.max(this.shake, e.e === 'slam' ? 3 : 2); break;
        }
        case 'dash': {
          const f = S.F?.[e.i];
          this.footDust(pos[e.i], f ? -f.face * (f.dd < 0 ? -1 : 1) : 0, 6, dustCol);
          break;
        }
        case 'grab': {
          const grabNames = ['КРИПТОНСЬКИЙ ПРЕС', 'У НЕБО!', 'КРИПТОНІАНСЬКА КАРУСЕЛЬ', 'КУХОННИЙ НОКАУТ'];
          for (let i = 0; i < 8; i++) this.spark(e.x, e.y, i % 2 ? '#ffe27a' : '#ff4d88', 2.2, 10);
          this.pendingHdFx.push({ kind: 'impact', x: e.x, y: e.y, dir: S.F?.[e.i]?.face || 1, heavy: true, t: 0, dur: 9, col: '#ffe27a' });
          this.focusZoom(1.06, e.x, e.y, this.camX, gy, 8);
          this.shake = Math.max(this.shake, 2.2);
          this.pop[e.i] = { text: grabNames[e.ch] || 'ЗАХВАТ', t: 0 };
          break;
        }
        case 'parry':
          for (let i = 0; i < 12; i++) this.spark(e.x, e.y, i % 2 ? '#ffe066' : '#ffffff', 2.8, 12);
          this.pendingHdFx.push({ kind: 'impact', x: e.x, y: e.y, dir: S.F?.[e.i]?.face || 1, heavy: true, t: 0, dur: 11, col: '#ffe066' });
          this.focusZoom(1.06, e.x, e.y, this.camX, gy, 7);
          this.flash = Math.max(this.flash, 1);
          this.shake = Math.max(this.shake, 3.4);
          this.pop[e.i] = { text: 'КОНТРУДАР!', t: 0 };
          break;
        case 'wall_bounce':
          for (let i = 0; i < 12; i++) this.dirSpark(e.x, e.y, e.dir || 1, i % 2 ? '#ffe066' : '#8ff4ff', 3.0, 12);
          this.pendingHdFx.push({ kind: 'shockwave', x: e.x, y: 0, t: 0, dur: 16, col: '#8ff4ff', r: 34 });
          if (S.arena === 0) { this.addSurfaceDecal(e.x, 'crack', 22); this.kickRoofDebris(e.x, 8); this.triggerPuddleRipples(e.x, 1.1); this.parkPulse = Math.max(this.parkPulse, 26); }
          this.focusZoom(1.06, e.x, e.y, this.camX, gy, 8);
          if (S.arena === 1) { this.parkPulse = Math.max(this.parkPulse, 34); this.spawnParkLeaves(this.camX, gy, 6); }
          this.shake = Math.max(this.shake, 4.0);
          this.flash = Math.max(this.flash, 1);
          break;
        case 'ex':
          for (let i = 0; i < 10; i++) this.spark(e.x, e.y, i % 2 ? '#ffe066' : '#ffffff', 2.4, 11);
          this.pendingHdFx.push({ kind: 'ring', x: e.x, y: e.y, t: 0, dur: 16, col: '#ffe066', r: 38 });
          this.pendingHdFx.push({ kind: 'ring', x: e.x, y: e.y, t: 0, dur: 11, col: '#ffffff', r: 22 });
          break;
        case 'drive': {
          const col = e.i ? '#ff2a7a' : '#00e5ff';
          const dir = S.F?.[e.i]?.face || 1;
          for (let i = 0; i < 10; i++) this.dirSpark(e.x, e.y, dir, i % 3 ? col : '#ffe066', 2.6, 11);
          this.pendingHdFx.push({ kind: 'ring', x: e.x, y: e.y, t: 0, dur: 12, col, r: 26 });
          this.shake = Math.max(this.shake, 2.0);
          this.pop[e.i] = { text: 'DRIVE-ПРОРИВ', t: 0 };
          break;
        }
        case 'drive_break': {
          const col = e.i ? '#ff2a7a' : '#00e5ff';
          const dir = S.F?.[e.i]?.face || 1;
          for (let i = 0; i < 14; i++) this.dirSpark(e.x, e.y, dir, i % 2 ? col : '#ffffff', 3.4, 14);
          this.pendingHdFx.push({ kind: 'guard_crush', x: e.x, y: e.y, dir, t: 0, dur: 18, col });
          this.focusZoom(1.06, e.x, e.y, this.camX, gy, 8);
          if (S.arena === 1) { this.parkPulse = Math.max(this.parkPulse, 36); this.spawnParkLeaves(this.camX, gy, 8); }
          this.shake = Math.max(this.shake, 4.4);
          this.flash = Math.max(this.flash, 1);
          this.pop[e.i] = { text: 'ПРОЛОМ БЛОКУ!', t: 0 };
          break;
        }
        case 'ultra': {
          const ultraNames = ['СИЛА КРИПТОНУ!', 'ГНІВ ЛОС-АНДЖЕЛЕСА!', 'СОНЯЧНА БУРЯ!', 'НЕБЕСНИЙ ГНІВ!'];
          const dir = S.F?.[e.i]?.face || 1;
          for (let i = 0; i < (e.cinematic ? 16 : 10); i++) this.dirSpark(e.x, e.y, dir, i % 2 ? '#ffe066' : '#ff3a66', 3.0, 14);
          this.pendingHdFx.push({ kind: 'ring', x: e.x, y: e.y, t: 0, dur: 16, col: '#ffe066', r: e.cinematic ? 44 : 28 });
          this.focusZoom(e.cinematic ? 1.07 : 1.045, e.x, e.y, this.camX, gy, e.cinematic ? 10 : 6);
          if (S.arena === 1) { this.parkPulse = Math.max(this.parkPulse, 40); this.spawnParkLeaves(this.camX, gy, 8); }
          this.flash = Math.max(this.flash, e.cinematic ? 2 : 1);
          this.shake = Math.max(this.shake, e.cinematic ? 4.5 : 2.6);
          if (!e.cinematic) this.pop[e.i] = { text: ultraNames[e.ch] || 'УЛЬТРА!', t: 0 };
          break;
        }
        case 'beam': {
          // Без синьої електрики — при старті теплового зору очі спалахують червоним у drawDualHeatVision
          break;
        }
        case 'prop': {
          const f = S.F?.[e.i];
          if (f && pos) this.propDebris(e.k, pos[e.i] + f.face * 10, 24, f.face, 6);
          if (S.arena === 1 && e.k === 'hydrant') {
            // Гейзер б'є зі зламаної труби саме в тій точці біля балюстради, де стояв гідрант!
            const hydrantItem = arenaProps(ARENAS[S.arena]).find((it) => it.kind === 'hydrant');
            const pipeX = hydrantItem ? hydrantItem.x : e.x;
            this.hydrantSpills.push({ x: pipeX, y: FLOOR_Y - 1, pipe: true, dir: f?.face || 1, t: 0, dur: 240 });
            if (this.hydrantSpills.length > 5) this.hydrantSpills.shift();
            this.parkPulse = Math.max(this.parkPulse, 60);
            this.spawnParkLeaves(this.camX, gy, 14, pipeX);
          }
          break;
        }
        case 'prop_hit': {
          this.propBreaks.push({ k: e.k, x: e.x, y: e.y, dir: e.dir || 1, t: 0, dur: 34 });
          if (e.k === 'tank') {
            this.spawnVfx('plasma_blast', e.x, e.y + 8, e.dir || 1, 0.75);
            for (let i = 0; i < 24; i++) this.spark(e.x, e.y, i % 3 === 0 ? '#fff4b0' : i % 2 ? '#ff6a2a' : '#ff3a3a', 3.6, 15 + (i % 7));
            this.focusZoom(1.05, e.x, e.y, this.camX, gy, 6);
            this.shake = Math.max(this.shake, 4.6); this.flash = Math.max(this.flash, 2);
          } else if (e.k === 'hydrant') {
            // На місці зіткнення розливається широка калюжа + розбризкуються краплі (без фальшивої труби)
            this.hydrantSpills.push({ x: e.x, y: gy, pipe: false, dir: e.dir || 1, t: 0, dur: 210 });
            if (this.hydrantSpills.length > 5) this.hydrantSpills.shift();
            for (let i = 0; i < 28; i++) this.spark(e.x, e.y + 4, i % 3 === 0 ? '#ffffff' : i % 2 ? '#8ff4ff' : '#3ac6ff', 3.8, 18 + (i % 8));
            this.focusZoom(1.055, e.x, e.y, this.camX, gy, 7);
            this.shake = Math.max(this.shake, 4.5);
          } else if (e.k === 'scooter') {
            this.spawnVfx('zap_hit', e.x, e.y + 2, e.dir || 1, 0.72);
            for (let i = 0; i < 16; i++) this.spark(e.x, e.y, i % 2 ? '#ffe066' : '#7ae9ff', 3.1, 13 + (i % 6));
            this.shake = Math.max(this.shake, 3.4);
          } else if (e.k === 'ac' || e.k === 'barrel' || e.k === 'bench') {
            this.spawnVfx('ground_slam', e.x, 0, e.dir || 1, 0.48);
            const pCol = e.k === 'bench' ? ['#e5a964', '#8e5a34'] : ['#b8e2ff', '#ffd27a'];
            for (let i = 0; i < 14; i++) this.spark(e.x, e.y, pCol[i % 2], 2.8, 12 + (i % 6));
            if (e.k === 'bench') this.propDebris('bench', e.x, e.y, e.dir || 1, 16);
            this.shake = Math.max(this.shake, 3.2);
          } else {
            this.footDust(e.x, e.dir || 1, 8, dustCol);
            if (e.k === 'trashbin') this.propDebris('trashbin', e.x, e.y, e.dir || 1, 16);
            const dCol = e.k === 'trashbin' ? ['#7ed09e', '#dce6ec'] : ['#f39b72', '#d8b4a0'];
            for (let i = 0; i < 10; i++) this.spark(e.x, e.y, dCol[i % 2], 2.2, 11 + (i % 5));
          }
          if (S.arena === 1 && (e.k === 'hydrant' || e.k === 'bench' || e.k === 'scooter' || e.k === 'trashbin')) {
            this.parkPulse = Math.max(this.parkPulse, 66);
            this.spawnParkLeaves(this.camX, gy, 18, e.x);
          }
          break;
        }
        case 'tp': {
          const f = S.F[e.i];
          const op = S.F[1 - e.i];
          // Гладкий HD-розряд блискавки (для h_drop, Ультра Хенкока й Ультра Мері — точно в жертву, не в порожнечу!)
          if ((f.ch === 1 || f.ch === 3) && f.st === 'ultra_att' && op) {
            if (f.ch === 3) {
              this.pendingHdFx.push({ kind: 'hd_lightning_bolt', x: op.x, y: op.y, h: 170, seed: this.time, t: 0, dur: 18, scale: 1.05 });
            } else {
              this.pendingHdFx.push({ kind: 'hd_bolt_arc', x0: f.x + f.face * 4, y0: f.y + 42, x1: op.x, y1: op.y + 28, col: '#8ee6ff', seed: this.time, t: 0, dur: 16 });
            }
            this.pendingHdFx.push({ kind: 'shockwave', x: op.x, y: op.y + 26, t: 0, dur: 14, col: '#b8f2ff', r: 30 });
          } else if (f.ch === 2 && f.st === 'atk' && f.mv === 'sg_cross') {
            // Гладкий криптоніанський слід швидкості для «Космічного крос-апу» замість синьої зигзаг-блискавки з неба!
            this.pendingHdFx.push({ kind: 'hd_warp_streak', x: f.x, y: f.y + 26, dir: f.face, t: 0, dur: 14 });
            this.pendingHdFx.push({ kind: 'shockwave', x: f.x, y: f.y + 26, t: 0, dur: 12, col: '#ffe27a', r: 28 });
          } else {
            this.pendingHdFx.push({ kind: 'shockwave', x: f.x, y: Math.max(2, f.y + 16), t: 0, dur: 14, col: '#9ee8ff', r: 28 });
            this.pendingHdFx.push({ kind: 'hd_bolt_arc', x0: f.x, y0: f.y + 92, x1: f.x, y1: f.y + 26, col: '#9ee8ff', seed: this.time, t: 0, dur: 12 });
          }
          for (let i = 0; i < 12; i++) this.spark(f.x, f.y + 30, i % 2 ? '#ffffff' : '#8ff4ff', 2.4, 12);
          break;
        }
        case 'move': if (e.sp) this.pop[e.i] = { text: CHARS[S.F[e.i].ch].moves[e.id].n, t: 0 }; break;
        case 'round': this.banner = { text: 'РАУНД ' + e.n, t: 0, dur: INTRO_FIGHT - 4, color: '#ffe27a' }; break;
        case 'fight': this.banner = { text: 'БИЙСЯ!', t: 0, dur: 40, color: '#ff6a3a' }; break;
        case 'ko': {
          this.banner = { text: e.w < 0 ? 'НІЧИЯ' : 'НОКАУТ', t: 0, dur: 150, color: '#ff4a4a' };
          this.shake = 6; this.flash = 4;
          const kx = e.w >= 0 && pos ? pos[1 - e.w] : this.camX + VIEW_W / 2;
          this.focusZoom(1.08, kx, 34, this.camX, gy, 16);
          break;
        }
        case 'timeout': this.banner = { text: 'ЧАС ВИЙШОВ', sub: e.w < 0 ? 'нічия' : '', t: 0, dur: 150, color: '#ffe27a' }; break;
        case 'finish': this.banner = { text: 'ДОБИЙ!', t: 0, dur: FINISH_TIME + 200, color: '#ff3a5a', finishHint: { w: e.w }, small: true }; break;
        case 'finisher': this.banner = null; this.parts = []; break;
        case 'match': break;
        default: break;
      }
    }
  }

  spark(x, y, color, speed, life) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.8);
    this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 0.4, g: 0.11, life, max: life, color, s: 1.0, round: true });
  }
  dirSpark(x, y, dir, color, speed, life) {
    const spread = (Math.random() - 0.5) * 1.15;
    const v = speed * (0.55 + Math.random() * 0.65);
    this.parts.push({ x, y, vx: dir * Math.cos(spread) * v, vy: Math.sin(spread) * v + 0.3, g: 0.10, life, max: life, color, s: 1.0, streak: true });
  }
  dust(x, n) {
    for (let i = 0; i < n; i++) this.parts.push({ x: x + (Math.random() - 0.5) * 14, y: 1, vx: (Math.random() - 0.5) * 1.4, vy: Math.random() * 0.55, g: -0.01, life: 13, max: 13, color: '#b89b87', s: 1.6, round: true });
  }

  // Додатковий тік 60 Гц без малювання (коли за один кадр екрана минуло кілька тіків).
  advance() {
    this.time++;
    this.parts = this.parts.filter((p) => --p.life > 0);
    this.vfx = this.vfx.filter((v) => { v.t += v.fps / 60; return v.t < v.len; });
    this.propBreaks = this.propBreaks.filter((b) => ++b.t < b.dur);
    this.hydrantSpills = this.hydrantSpills.filter((sp) => ++sp.t < sp.dur);
    this.parkBirds = this.parkBirds.filter((b) => --b.life > 0);
    for (const b of this.parkBirds) { b.x += b.vx; b.y += b.vy; }
    if (this.parkPulse > 0) this.parkPulse--;
    this.parkLeaves = this.parkLeaves.filter((lv) => --lv.life > 0);
    for (const lv of this.parkLeaves) { lv.x += lv.vx + Math.sin(this.time * 0.08 + lv.rot) * 0.14; lv.y += lv.vy; lv.rot += lv.vr; }
    for (const p of this.parts) { p.x += p.vx; p.y += p.vy; p.vy -= p.g; if (p.y < 0 && p.g > 0) { p.y = 0; p.vy *= -0.4; } }
    if (this.flash > 0) this.flash -= 1;
    if (this.zoom.hold > 0) this.zoom.hold--;
    else if (this.zoom.mag > 1.001) this.zoom.mag = 1 + (this.zoom.mag - 1) * 0.84;
    else this.zoom.mag = 1;
    this.shake = this.shake > 0.3 ? this.shake * 0.82 : 0;
    if (this.banner) this.banner.t++;
    this.surfaceDecals = this.surfaceDecals.filter((d) => ++d.t < d.dur);
    this.puddleRipples = this.puddleRipples.filter((r) => ++r.t < r.dur);
    this.pendingHdFx = this.pendingHdFx.filter((fx) => ++fx.t < fx.dur);
    for (let i = 0; i < 2; i++) if (this.meterFlash[i] > 0) this.meterFlash[i]--;
    for (const list of [this.pop, this.combo]) for (const x of list) if (x) x.t++;
  }

  // Гладкі HD/vector VFX у стилі персонажів (заміна грубим квадратам pixelfx на ключових прийомах).
  drawHdFxItem(c, fx, cam, gy) {
    const S4 = 4;
    const p = fx.t / Math.max(1, fx.dur);
    const inv = 1 - p;
    const wx = (fx.x - cam) * S4;
    const wy = (gy - fx.y) * S4;
    c.save();
    if (fx.kind === 'impact') {
      const d = fx.dir || 1;
      const rBase = (fx.heavy ? 24 : 15) * (0.65 + p * 0.65);
      c.globalAlpha = Math.pow(inv, 1.35);
      const grad = c.createRadialGradient(wx, wy, 1, wx, wy, rBase * 1.45);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.32, fx.col || '#ffe89c');
      grad.addColorStop(1, 'rgba(255, 130, 50, 0)');
      c.fillStyle = grad;
      c.beginPath(); c.arc(wx, wy, rBase * 1.45, 0, Math.PI * 2); c.fill();
      if (fx.t <= 2) {
        c.fillStyle = '#ffffff';
        c.beginPath(); c.arc(wx, wy, fx.heavy ? 9 : 6, 0, Math.PI * 2); c.fill();
      }
      c.strokeStyle = fx.heavy ? '#fff4cc' : '#ffffff';
      c.lineWidth = fx.heavy ? 2.4 : 1.6;
      c.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        const ang = i * 0.42 + (d < 0 ? Math.PI : 0);
        const r0 = rBase * 0.35;
        const r1 = rBase * (1.25 + (i % 2 === 0 ? 0.55 : 0.15));
        c.beginPath();
        c.moveTo(wx + Math.cos(ang) * r0, wy + Math.sin(ang) * r0);
        c.lineTo(wx + Math.cos(ang) * r1, wy + Math.sin(ang) * r1);
        c.stroke();
      }
    } else if (fx.kind === 'block') {
      const d = fx.dir || 1;
      c.globalAlpha = inv;
      c.strokeStyle = fx.col || '#d8f2ff';
      c.lineWidth = 3.2 * inv + 1;
      c.beginPath();
      c.arc(wx, wy, (12 + p * 16) * 1.4, (d > 0 ? Math.PI : 0) - 0.9, (d > 0 ? Math.PI : 0) + 0.9);
      c.stroke();
    } else if (fx.kind === 'ring') {
      const rad = (8 + (fx.r || 32) * p) * 2.2;
      c.globalAlpha = inv * 0.85;
      c.strokeStyle = fx.col || '#ffe066';
      c.lineWidth = Math.max(1.2, 5.5 * inv);
      c.beginPath(); c.arc(wx, wy, rad, 0, Math.PI * 2); c.stroke();
    } else if (fx.kind === 'shockwave') {
      const rx = (12 + (fx.r || 34) * p) * 3.1;
      const ry = rx * 0.24;
      c.globalAlpha = inv * 0.8;
      c.strokeStyle = fx.col || '#e8e0ff';
      c.lineWidth = Math.max(1.2, 5 * inv);
      c.beginPath(); c.ellipse(wx, wy - 2, rx, ry, 0, 0, Math.PI * 2); c.stroke();
    } else if (fx.kind === 'guard_crush') {
      const d = fx.dir || 1;
      const col = fx.col || '#00e5ff';
      c.globalAlpha = Math.pow(inv, 0.85);
      const rad = (20 + p * 60) * 1.28;
      c.strokeStyle = col;
      c.lineCap = 'round';
      // Асиметричні рвані уламки енергії замість рівномірної дуги
      const shards = [
        [-1.18, 0.22, 0.72, 4.6], [-0.74, 0.34, 1.06, 2.8], [-0.28, 0.19, 0.88, 5.4],
        [0.06, 0.38, 1.18, 2.2], [0.52, 0.24, 0.82, 4.8], [0.92, 0.28, 1.12, 3.0],
      ];
      for (const [off, span, rm, lw] of shards) {
        const a0 = off + (d > 0 ? -0.18 : Math.PI - 0.18);
        c.lineWidth = Math.max(1.2, lw * inv);
        c.beginPath();
        c.arc(wx, wy, rad * rm, a0, a0 + span);
        c.stroke();
      }
      c.strokeStyle = '#ffffff';
      c.lineWidth = Math.max(1, 2.6 * inv);
      for (let i = -2; i <= 2; i++) {
        const ang = i * 0.48 + (d < 0 ? Math.PI : 0) + (i % 2 ? 0.08 : -0.06);
        c.beginPath();
        c.moveTo(wx + Math.cos(ang) * 10, wy + Math.sin(ang) * 10);
        c.lineTo(wx + Math.cos(ang) * (rad * 0.95), wy + Math.sin(ang) * (rad * 0.95));
        c.stroke();
      }
      if (fx.t <= 3) {
        c.globalAlpha = (1 - fx.t / 4) * 0.6;
        c.strokeStyle = '#ffffff';
        c.lineWidth = 3;
        c.beginPath(); c.arc(wx, wy, 24 + fx.t * 10, 0, Math.PI * 2); c.stroke();
      }
    } else if (fx.kind === 'mach_cone') {
      // М'яка дугоподібна повітряна хвиля зміщена за плечі (обличчя та емблема залишаються чистими)
      const d = fx.dir || 1;
      const ang = fx.ang || 0;
      c.translate(wx, wy);
      c.rotate(ang);
      c.scale(d, 1);
      const grad = c.createRadialGradient(-48, 0, 10, -48, 0, 86);
      grad.addColorStop(0, fx.ex ? 'rgba(255, 224, 118, 0.26)' : 'rgba(220, 244, 255, 0.24)');
      grad.addColorStop(0.55, fx.ex ? 'rgba(255, 204, 88, 0.11)' : 'rgba(165, 220, 255, 0.09)');
      grad.addColorStop(1, 'rgba(165, 220, 255, 0)');
      c.fillStyle = grad;
      c.beginPath(); c.ellipse(-52, 0, 68, 48, 0, 0, Math.PI * 2); c.fill();
      c.lineCap = 'round';
      // 2 асиметричні дуги ударної хвилі позаду плечей
      c.strokeStyle = fx.ex ? 'rgba(255, 232, 138, 0.48)' : 'rgba(235, 248, 255, 0.44)';
      c.lineWidth = 2.8;
      c.beginPath(); c.arc(-44, -2, 54, -Math.PI * 0.34, Math.PI * 0.30); c.stroke();
      c.strokeStyle = fx.ex ? 'rgba(255, 210, 96, 0.24)' : 'rgba(165, 222, 255, 0.24)';
      c.lineWidth = 1.8;
      c.beginPath(); c.arc(-74, 2, 64, -Math.PI * 0.28, Math.PI * 0.28); c.stroke();
      // Тонкі смуги швидкості позаду тіла/плаща
      c.lineWidth = 1.6;
      for (let i = -2; i <= 2; i++) {
        if (i === 0) continue;
        const yOff = i * 24;
        const len = 46 + ((fx.seed || 0) * 19 + Math.abs(i) * 23) % 40;
        const sg = c.createLinearGradient(-44, yOff, -44 - len, yOff);
        sg.addColorStop(0, i % 2 === 0 ? 'rgba(255,255,255,0.42)' : 'rgba(168,224,255,0.34)');
        sg.addColorStop(1, 'rgba(255,255,255,0)');
        c.strokeStyle = sg;
        c.beginPath(); c.moveTo(-44, yOff); c.lineTo(-44 - len, yOff); c.stroke();
      }
    } else if (fx.kind === 'frost_cone') {
      // Плавний конус морозного дихання точно зі складених губ (без різкої вертикальної кромки!)
      const d = fx.dir || 1;
      c.translate(wx, wy);
      c.scale(d, 1);
      const len = fx.ex ? 236 : 196;
      const seed = fx.seed || 0;
      // 1) М'який закруглений струмінь із плавним наростанням від точки губ (x=0 без «зрізу»)
      const jet = c.createLinearGradient(-4, 0, len * 0.56, 0);
      jet.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
      jet.addColorStop(0.07, 'rgba(235, 252, 255, 0.72)');
      jet.addColorStop(0.22, 'rgba(205, 244, 255, 0.62)');
      jet.addColorStop(0.62, 'rgba(148, 224, 255, 0.24)');
      jet.addColorStop(1.0, 'rgba(128, 214, 255, 0)');
      c.fillStyle = jet;
      c.beginPath();
      c.moveTo(-2, 0);
      c.quadraticCurveTo(len * 0.08, -7, len * 0.56, -24);
      c.quadraticCurveTo(len * 0.62, 0, len * 0.56, 26);
      c.quadraticCurveTo(len * 0.08, 7, -2, 0);
      c.closePath();
      c.fill();
      // 2) Компактний теплий-білий «подих» прямо біля губ для безшовного стику
      const puff = c.createRadialGradient(4, 0, 0.5, 6, 0, 18);
      puff.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
      puff.addColorStop(0.45, 'rgba(206, 246, 255, 0.42)');
      puff.addColorStop(1, 'rgba(165, 232, 255, 0)');
      c.fillStyle = puff;
      c.beginPath(); c.ellipse(6, 0, 18, 9, 0, 0, Math.PI * 2); c.fill();
      // 3) Органічні хвилі холодного туману вздовж потоку
      for (let i = 0; i < 8; i++) {
        const k = i / 7;
        const cx = 16 + k * (len * 0.86) + Math.sin(seed * 0.85 + i * 2.1) * 7;
        const cy = Math.sin(seed * 0.5 + i * 1.9) * (3 + k * 22);
        const rx = 18 + k * (fx.ex ? 56 : 44);
        const ry = 8 + k * (fx.ex ? 34 : 27);
        const mg = c.createRadialGradient(cx, cy, 2, cx, cy, rx);
        mg.addColorStop(0, `rgba(232, 251, 255, ${(0.38 * (1 - k * 0.58)).toFixed(3)})`);
        mg.addColorStop(0.55, `rgba(136, 220, 255, ${(0.22 * (1 - k * 0.65)).toFixed(3)})`);
        mg.addColorStop(1, 'rgba(128, 218, 255, 0)');
        c.fillStyle = mg;
        c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); c.fill();
      }
      // 4) Тонкі хвилясті смужки холодного повітря
      c.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        const sg = c.createLinearGradient(4, i * 2, len * 0.72, i * 14);
        sg.addColorStop(0, 'rgba(255,255,255,0)');
        sg.addColorStop(0.25, 'rgba(240,253,255,0.34)');
        sg.addColorStop(1, 'rgba(180,238,255,0)');
        c.strokeStyle = sg;
        c.lineWidth = i === 0 ? 2.2 : 1.3;
        const wob = Math.sin(seed * 0.7 + i * 1.8) * 5;
        c.beginPath();
        c.moveTo(4, i * 1.4);
        c.quadraticCurveTo(len * 0.32, i * 6 + wob, len * 0.72, i * 14 - wob * 0.7);
        c.stroke();
      }
      // 5) Дрібні ромбоподібні кристали льоду
      c.fillStyle = 'rgba(255, 255, 255, 0.88)';
      for (let i = 0; i < 16; i++) {
        const k = ((i * 0.13 + seed * 0.17) % 1);
        const px = 12 + k * len * 0.92;
        const py = Math.sin(i * 2.7 + seed * 0.4) * (5 + (fx.ex ? 42 : 34) * k);
        const sz = 1.6 + (i % 3) * 1.0;
        c.save();
        c.translate(px, py);
        c.rotate(seed * 0.25 + i);
        c.beginPath();
        c.moveTo(0, -sz); c.lineTo(sz * 0.65, 0); c.lineTo(0, sz); c.lineTo(-sz * 0.65, 0); c.closePath();
        c.fill();
        c.restore();
      }
    } else if (fx.kind === 'ice_shell') {
      // Повнорозмірна багатогранна крижана брила з внутрішнім заломленням, гранями, тріщинами та холодним туманом біля стоп
      const bw = 96, bh = 256;
      const offX = (fx.offX || 0) * S4;
      const crack = fx.crack ?? 0.35;
      c.translate(wx + offX, wy + 2);
      // Холодний туман біля підошви брили
      const mist = c.createRadialGradient(0, -4, 6, 0, -4, 132);
      mist.addColorStop(0, 'rgba(196, 244, 255, 0.34)');
      mist.addColorStop(0.55, 'rgba(128, 220, 255, 0.14)');
      mist.addColorStop(1, 'rgba(128, 220, 255, 0)');
      c.fillStyle = mist;
      c.beginPath(); c.ellipse(0, -4, 132, 24, 0, 0, Math.PI * 2); c.fill();
      const traceIce = () => {
        c.beginPath();
        c.moveTo(-bw * 0.78, 0);
        c.lineTo(-bw * 0.98, -bh * 0.48);
        c.lineTo(-bw * 0.62, -bh * 0.86);
        c.lineTo(-bw * 0.08, -bh);
        c.lineTo(bw * 0.56, -bh * 0.92);
        c.lineTo(bw * 0.95, -bh * 0.62);
        c.lineTo(bw * 0.84, -bh * 0.18);
        c.lineTo(bw * 0.72, 0);
        c.closePath();
      };
      traceIce();
      const grad = c.createLinearGradient(-bw, -bh, bw, 0);
      grad.addColorStop(0, 'rgba(232, 252, 255, 0.34)');
      grad.addColorStop(0.40, 'rgba(130, 232, 255, 0.10)');
      grad.addColorStop(0.75, 'rgba(92, 204, 248, 0.18)');
      grad.addColorStop(1, 'rgba(44, 152, 228, 0.36)');
      c.fillStyle = grad;
      c.fill();
      // Внутрішні діагональні бліки скла/криги
      c.save();
      traceIce();
      c.clip();
      c.fillStyle = 'rgba(255, 255, 255, 0.14)';
      c.beginPath();
      c.moveTo(-bw, -bh * 0.78); c.lineTo(bw * 0.32, -bh * 1.05);
      c.lineTo(bw * 0.55, -bh * 0.85); c.lineTo(-bw * 0.76, -bh * 0.56);
      c.closePath(); c.fill();
      c.fillStyle = 'rgba(220, 250, 255, 0.10)';
      c.beginPath();
      c.moveTo(-bw * 0.52, -bh * 0.22); c.lineTo(bw * 0.92, -bh * 0.68);
      c.lineTo(bw * 1.0, -bh * 0.54); c.lineTo(-bw * 0.36, -bh * 0.06);
      c.closePath(); c.fill();
      c.restore();
      // Повторно трасуємо зовнішній контур (save/restore не зберігає path у Canvas 2D!)
      traceIce();
      c.strokeStyle = 'rgba(236, 253, 255, 0.90)';
      c.lineWidth = 2.6;
      c.stroke();
      // Внутрішні ребра + дрібні тріщини
      c.strokeStyle = 'rgba(255,255,255,0.52)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(-bw * 0.62, -bh * 0.86); c.lineTo(-bw * 0.16, -bh * 0.44); c.lineTo(-bw * 0.78, 0);
      c.moveTo(-bw * 0.08, -bh); c.lineTo(bw * 0.16, -bh * 0.50); c.lineTo(bw * 0.72, 0);
      c.moveTo(-bw * 0.16, -bh * 0.44); c.lineTo(bw * 0.16, -bh * 0.50);
      c.stroke();
      if (crack > 0.05) {
        c.strokeStyle = `rgba(255, 255, 255, ${(0.42 + crack * 0.46).toFixed(2)})`;
        c.lineWidth = 1.1;
        c.beginPath();
        c.moveTo(-bw * 0.16, -bh * 0.44); c.lineTo(-bw * 0.46, -bh * 0.32); c.lineTo(-bw * 0.64, -bh * 0.40);
        c.moveTo(bw * 0.16, -bh * 0.50); c.lineTo(bw * 0.52, -bh * 0.60); c.lineTo(bw * 0.70, -bh * 0.50);
        c.stroke();
      }
    } else if (fx.kind === 'ice_shards') {
      // Гладкі різнорозмірні уламки льоду + дрібні кристали пилу
      const p2 = fx.t / Math.max(1, fx.dur);
      c.globalAlpha = Math.max(0, 1 - p2 * 0.92);
      for (let i = 0; i < 32; i++) {
        const ang = -Math.PI * 0.92 + (i / 31) * Math.PI * 1.24;
        const small = i % 3 === 2;
        const spd = (small ? 115 : 80) + (i % 5) * 44;
        const sx = wx + Math.cos(ang) * spd * p2;
        const sy = wy - 102 - Math.sin(ang) * spd * p2 + (small ? 190 : 255) * p2 * p2;
        const sz = small ? (4 + (i % 3) * 2.5) : (10 + (i % 4) * 8);
        c.save();
        c.translate(sx, sy);
        c.rotate(i * 0.8 + p2 * (small ? 8.2 : 5.0));
        c.fillStyle = i % 3 === 0 ? 'rgba(244, 254, 255, 0.94)' : i % 3 === 1 ? 'rgba(116, 224, 255, 0.80)' : 'rgba(210, 248, 255, 0.85)';
        c.strokeStyle = 'rgba(255,255,255,0.86)';
        c.lineWidth = small ? 0.8 : 1.3;
        c.beginPath();
        c.moveTo(0, -sz); c.lineTo(sz * 0.65, -sz * 0.1); c.lineTo(sz * 0.25, sz * 0.85); c.lineTo(-sz * 0.55, sz * 0.2); c.closePath();
        c.fill(); c.stroke();
        c.restore();
      }
    } else if (fx.kind === 'rim_glow') {
      // М'яке спрямоване контрове / локальне світіння з боку джерела світла
      const r = fx.r || 96;
      const g = c.createRadialGradient(wx, wy, 4, wx, wy, r);
      g.addColorStop(0, fx.col || 'rgba(255, 206, 128, 0.20)');
      g.addColorStop(1, 'rgba(255, 206, 128, 0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(wx, wy, r, 0, Math.PI * 2); c.fill();
    } else if (fx.kind === 'aura') {
      // М'яке світіння без жорсткого овалу: дихаюча радіальна аура + висхідні іскри енергії
      const ry = fx.ry || 136;
      const pulse = 1 + Math.sin(this.time * 0.35) * 0.08;
      const g = c.createRadialGradient(wx, wy, 10, wx, wy, ry * pulse);
      g.addColorStop(0, fx.inner || 'rgba(255, 228, 118, 0.56)');
      g.addColorStop(0.45, fx.mid || 'rgba(255, 198, 66, 0.24)');
      g.addColorStop(1, 'rgba(255, 190, 60, 0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(wx, wy, ry * pulse, 0, Math.PI * 2); c.fill();
      c.fillStyle = fx.ring || 'rgba(255, 240, 150, 0.78)';
      for (let i = 0; i < 6; i++) {
        const k = ((this.time * 0.045 + i / 6) % 1);
        const sx = wx + Math.sin(i * 2.1 + this.time * 0.14) * 58;
        const sy = wy + 90 - k * 210;
        const sz = (1 - k) * 4.5 + 1.5;
        c.beginPath(); c.arc(sx, sy, sz, 0, Math.PI * 2); c.fill();
      }
    } else if (fx.kind === 'zenith_column') {
      // Закріплені на бетоні кільця підйому + нерівномірні висхідні потоки повітря (без «скляної колби»)
      const baseWy = gy * S4;
      for (let r = 0; r < 3; r++) {
        const k = ((this.time * 0.06 + r * 0.33) % 1);
        const rad = 28 + k * 96;
        c.globalAlpha = (1 - k) * 0.45;
        c.strokeStyle = '#e8f4ff';
        c.lineWidth = Math.max(1.2, 4 * (1 - k));
        c.beginPath(); c.ellipse(wx, baseWy - k * 90, rad, rad * 0.22, 0, 0, Math.PI * 2); c.stroke();
      }
      c.globalAlpha = 0.55;
      for (let i = -2; i <= 2; i++) {
        const sx = wx + i * 24;
        const h = 110 + ((this.time * 13 + Math.abs(i) * 29) % 70);
        const sg = c.createLinearGradient(sx, baseWy, sx, baseWy - h);
        sg.addColorStop(0, 'rgba(226, 246, 255, 0.52)');
        sg.addColorStop(1, 'rgba(226, 246, 255, 0)');
        c.strokeStyle = sg;
        c.lineWidth = 3.0;
        c.lineCap = 'round';
        c.beginPath(); c.moveTo(sx, baseWy); c.lineTo(sx * 0.999 + i * 6, baseWy - h); c.stroke();
      }
    } else if (fx.kind === 'sun_strike_beam') {
      // Гладкий сонячний промінь для «Сонячний удар» із золотою ударною хвилею на бетоні (без піксельного plasma_blast/crit_hit)
      const reach = fx.reach ?? 1;
      const fade = fx.fade ?? 1;
      const endY = gy * S4 * reach;
      c.save();
      c.globalAlpha = Math.max(0, fade);
      const grad = c.createLinearGradient(wx - 44, 0, wx + 44, 0);
      grad.addColorStop(0, 'rgba(255, 200, 60, 0)');
      grad.addColorStop(0.28, 'rgba(255, 210, 75, 0.58)');
      grad.addColorStop(0.5, 'rgba(255, 252, 232, 0.96)');
      grad.addColorStop(0.72, 'rgba(255, 210, 75, 0.58)');
      grad.addColorStop(1, 'rgba(255, 200, 60, 0)');
      c.fillStyle = grad;
      c.fillRect(wx - 44, 0, 88, endY);
      if (reach > 0.92) {
        const g2 = c.createRadialGradient(wx, gy * S4, 8, wx, gy * S4, 150);
        g2.addColorStop(0, 'rgba(255, 250, 210, 0.72)');
        g2.addColorStop(0.45, 'rgba(255, 198, 72, 0.30)');
        g2.addColorStop(1, 'rgba(255, 170, 40, 0)');
        c.fillStyle = g2;
        c.beginPath(); c.ellipse(wx, gy * S4, 150, 38, 0, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    } else if (fx.kind === 'hd_ram_cone') {
      // Гладкий HD конус тиску повітря й шлейф швидкості (заміна 3 піксельних силуетів haste_trail!)
      const dir = fx.dir || 1;
      const col = fx.col || 'rgba(145, 224, 255, 0.55)';
      c.save();
      c.translate(wx, wy);
      c.scale(dir, 1);
      if (fx.ang) c.rotate(fx.ang * dir);
      const cg = c.createLinearGradient(-150, 0, 36, 0);
      cg.addColorStop(0, 'rgba(120, 215, 255, 0)');
      cg.addColorStop(0.55, col);
      cg.addColorStop(1, 'rgba(240, 252, 255, 0.85)');
      c.strokeStyle = cg;
      c.lineCap = 'round';
      for (const [yy, w0, lw, len] of [[-58, 12, 3.2, 132], [-28, 22, 4.4, 156], [4, 26, 4.8, 168], [32, 18, 3.6, 140], [56, 8, 2.6, 118]]) {
        c.lineWidth = lw;
        c.beginPath();
        c.moveTo(w0 - len, yy);
        c.quadraticCurveTo(w0 - len * 0.4, yy * 0.88, w0, yy * 0.62);
        c.stroke();
      }
      const arc = c.createRadialGradient(28, 0, 6, 10, 0, 96);
      arc.addColorStop(0, 'rgba(235, 250, 255, 0.42)');
      arc.addColorStop(0.5, 'rgba(110, 212, 255, 0.16)');
      arc.addColorStop(1, 'rgba(110, 212, 255, 0)');
      c.fillStyle = arc;
      c.beginPath(); c.ellipse(8, 0, 88, 62, 0, -Math.PI * 0.55, Math.PI * 0.55); c.fill();
      c.restore();
    } else if (fx.kind === 'hd_bolt_arc') {
      // Гладка гілляста HD-блискавка з м'яким bloom-світінням (від (x0,y0) точно до (x1,y1)!)
      const p0x = (fx.x0 - cam) * S4, p0y = (gy - fx.y0) * S4;
      const p1x = (fx.x1 - cam) * S4, p1y = (gy - fx.y1) * S4;
      const fade = fx.dur > 1 ? 1 - p : 1;
      const seed = (fx.seed || 1) * 1.37;
      const pts = [];
      const segs = 9;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const jx = (i === 0 || i === segs) ? 0 : Math.sin(seed * 7.1 + i * 2.9) * 24 + Math.cos(seed * 3.3 + i * 5.1) * 12;
        const jy = (i === 0 || i === segs) ? 0 : Math.cos(seed * 4.7 + i * 3.7) * 16;
        pts.push([p0x + (p1x - p0x) * u + jx, p0y + (p1y - p0y) * u + jy]);
      }
      const strokePath = (lw, col) => {
        c.lineWidth = lw; c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round';
        c.beginPath(); pts.forEach(([x, y], idx) => (idx ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
      };
      c.save();
      c.globalAlpha = Math.max(0, fade);
      strokePath(16, 'rgba(92, 198, 255, 0.28)');
      strokePath(7, fx.col || '#8ce6ff');
      strokePath(2.8, '#ffffff');
      if (pts.length > 5) {
        const m = pts[4];
        c.lineWidth = 2.2; c.strokeStyle = 'rgba(180, 238, 255, 0.78)';
        c.beginPath(); c.moveTo(m[0], m[1]);
        c.lineTo(m[0] + Math.sin(seed + 1) * 34, m[1] + 24);
        c.lineTo(m[0] + Math.sin(seed + 2) * 48, m[1] + 48);
        c.stroke();
      }
      const endG = c.createRadialGradient(p1x, p1y, 2, p1x, p1y, 38);
      endG.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
      endG.addColorStop(0.45, 'rgba(116, 224, 255, 0.45)');
      endG.addColorStop(1, 'rgba(80, 180, 255, 0)');
      c.fillStyle = endG;
      c.beginPath(); c.arc(p1x, p1y, 38, 0, Math.PI * 2); c.fill();
      c.restore();
    } else if (fx.kind === 'hd_drop_telegraph') {
      // Пульсуюче кільце-приціл на бетоні під місцем падіння (для h_drop та 2-секундного захвату Хенкока!)
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 0.42);
      const r = (fx.r || 42) * S4 * (0.72 + (fx.shrink ?? 1) * 0.35);
      c.save();
      c.fillStyle = `rgba(18, 12, 22, ${(0.22 + (1 - (fx.shrink ?? 1)) * 0.38).toFixed(2)})`;
      c.beginPath(); c.ellipse(wx, gy * S4 + 6, r * 0.78, r * 0.2, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = fx.col || `rgba(255, 192, 92, ${(0.35 + pulse * 0.45).toFixed(2)})`;
      c.lineWidth = 2.8;
      c.beginPath(); c.ellipse(wx, gy * S4 + 6, r, r * 0.25, 0, 0, Math.PI * 2); c.stroke();
      c.restore();
    } else if (fx.kind === 'hd_meteor_blast') {
      // Гладкий HD півсферичний вибух удару метеора (без піксельного купола big_explosion з обрізом знизу!)
      const env = Math.max(0, 1 - p);
      const rad = 52 + p * 210;
      const by = gy * S4 + 6;
      c.save();
      const gd = c.createRadialGradient(wx, by - rad * 0.22, 8, wx, by - rad * 0.12, rad);
      gd.addColorStop(0, `rgba(255, 250, 220, ${(0.95 * env).toFixed(2)})`);
      gd.addColorStop(0.32, `rgba(255, 152, 48, ${(0.78 * env).toFixed(2)})`);
      gd.addColorStop(0.68, `rgba(218, 56, 26, ${(0.38 * env).toFixed(2)})`);
      gd.addColorStop(1, 'rgba(120, 24, 16, 0)');
      c.fillStyle = gd;
      c.beginPath(); c.ellipse(wx, by - 4, rad * 1.12, rad * 0.72, 0, Math.PI, 0, false); c.closePath(); c.fill();
      c.strokeStyle = `rgba(255, 232, 168, ${(0.72 * env).toFixed(2)})`;
      c.lineWidth = Math.max(1.5, 6.5 * env);
      c.beginPath(); c.ellipse(wx, by, rad * 1.24, rad * 0.26, 0, 0, Math.PI * 2); c.stroke();
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 0.85 + 0.24;
        const spd = 85 + (i % 3) * 48;
        const dx = Math.cos(ang - Math.PI * 0.5) * spd * p * 1.9 * (i % 2 ? 1 : -1);
        const dy = -Math.sin(ang) * spd * p * 1.8 + p * p * 130;
        const sz = (7 + (i % 3) * 4) * (1 - p * 0.45);
        c.fillStyle = i % 2 ? `rgba(255, 192, 96, ${env.toFixed(2)})` : `rgba(82, 58, 48, ${env.toFixed(2)})`;
        c.save(); c.translate(wx + dx, by + dy - 16); c.rotate(p * 6 + i);
        c.fillRect(-sz * 0.6, -sz * 0.45, sz * 1.2, sz * 0.9);
        c.restore();
      }
      c.restore();
    } else if (fx.kind === 'hd_quake_burst') {
      // Гладка HD тріщина/хвиля бетону для h_bolt (quake) та h_burst
      const env = Math.max(0, 1 - p);
      const r = (fx.r || 42) * S4 * (0.4 + p * 0.9);
      const by = gy * S4 + 4;
      c.save();
      c.strokeStyle = fx.col || `rgba(255, 224, 152, ${(0.78 * env).toFixed(2)})`;
      c.lineWidth = Math.max(1.5, 5.5 * env);
      c.beginPath(); c.ellipse(wx, by, r, r * 0.2, 0, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = `rgba(145, 224, 255, ${(0.52 * env).toFixed(2)})`;
      c.lineWidth = Math.max(1, 3 * env);
      c.beginPath(); c.ellipse(wx, by, r * 0.72, r * 0.14, 0, 0, Math.PI * 2); c.stroke();
      c.restore();
    } else if (fx.kind === 'hd_wind_funnel') {
      // Гладкий HD-вихор / воронка «Ураганного подиху» та фаталіті «Ураган і зріз» (без піксельного storm_vortex!)
      const dir = fx.dir || 1;
      const sc = fx.scale || 1;
      const age = fx.age ?? fx.t ?? 0;
      const env = fx.dur > 1 ? Math.max(0, 1 - p * 0.85) : 1;
      c.save();
      c.translate(wx, wy);
      c.scale(dir, 1);
      c.globalAlpha = env;
      const h = (fx.h || 110) * sc;
      const wTop = (fx.wTop || 46) * sc;
      const wBot = (fx.wBot || 14) * sc;
      const grad = c.createLinearGradient(0, -h, 0, 6);
      grad.addColorStop(0, 'rgba(182, 238, 255, 0)');
      grad.addColorStop(0.22, 'rgba(182, 238, 255, 0.28)');
      grad.addColorStop(0.65, 'rgba(120, 208, 250, 0.22)');
      grad.addColorStop(1, 'rgba(225, 248, 255, 0.08)');
      c.fillStyle = grad;
      c.beginPath();
      c.moveTo(-wBot, 4);
      c.quadraticCurveTo(-wTop * 0.65, -h * 0.5, -wTop, -h);
      c.lineTo(wTop, -h);
      c.quadraticCurveTo(wTop * 0.65, -h * 0.5, wBot, 4);
      c.closePath();
      c.fill();
      c.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const u = (i / 6 + age * 0.045) % 1;
        const ry = 2 - u * h;
        const rx = wBot + Math.pow(u, 1.15) * (wTop - wBot) * 1.1;
        const sway = Math.sin(age * 0.28 + i * 1.4) * (5 + u * 10) * sc;
        c.strokeStyle = i % 2 ? 'rgba(235, 250, 255, 0.78)' : 'rgba(128, 218, 255, 0.58)';
        c.lineWidth = (2.2 + u * 1.8) * Math.min(1.4, sc);
        c.beginPath();
        c.ellipse(sway, ry, rx, Math.max(4, rx * 0.26), -0.06, Math.PI * 0.06, Math.PI * 0.94);
        c.stroke();
        c.strokeStyle = 'rgba(220, 246, 255, 0.26)';
        c.beginPath();
        c.ellipse(sway, ry, rx, Math.max(4, rx * 0.26), -0.06, Math.PI * 1.12, Math.PI * 1.88);
        c.stroke();
      }
      if (fx.baseGlow !== false) {
        c.strokeStyle = 'rgba(220, 246, 255, 0.52)';
        c.lineWidth = 2.4 * Math.min(1.4, sc);
        c.beginPath();
        c.ellipse(0, 4, wBot * 1.9, Math.max(5, wBot * 0.45), 0, 0, Math.PI * 2);
        c.stroke();
      }
      c.restore();
    } else if (fx.kind === 'hd_plasma_burst') {
      // Гладкий криптоніанський плазмовий вибух (заміна піксельного plasma_blast у fin0!)
      const env = Math.max(0, 1 - p);
      const rad = 44 + p * 185;
      c.save();
      const gd = c.createRadialGradient(wx, wy, 4, wx, wy, rad);
      gd.addColorStop(0, `rgba(255, 255, 242, ${(0.95 * env).toFixed(2)})`);
      gd.addColorStop(0.28, `rgba(255, 212, 92, ${(0.82 * env).toFixed(2)})`);
      gd.addColorStop(0.58, `rgba(116, 224, 255, ${(0.52 * env).toFixed(2)})`);
      gd.addColorStop(1, 'rgba(64, 150, 255, 0)');
      c.fillStyle = gd;
      c.beginPath(); c.arc(wx, wy, rad, 0, Math.PI * 2); c.fill();
      c.strokeStyle = `rgba(255, 242, 178, ${(0.76 * env).toFixed(2)})`;
      c.lineWidth = Math.max(1.5, 5.5 * env);
      c.beginPath(); c.ellipse(wx, wy, rad * 1.18, rad * 0.28, 0.14, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = `rgba(148, 234, 255, ${(0.68 * env).toFixed(2)})`;
      c.lineWidth = Math.max(1.2, 4.0 * env);
      c.beginPath(); c.arc(wx, wy, rad * 0.88, 0, Math.PI * 2); c.stroke();
      c.restore();
    } else if (fx.kind === 'hd_supernova_blast') {
      // Гладкий вибух «Наднової спалаху» (заміна піксельного big_explosion у fin1 Супергьорл!)
      const env = Math.max(0, 1 - p);
      const rad = 60 + p * 235;
      const by = gy * S4 + 6;
      c.save();
      const gd = c.createRadialGradient(wx, by - rad * 0.28, 10, wx, by - rad * 0.18, rad);
      gd.addColorStop(0, `rgba(255, 255, 244, ${(0.98 * env).toFixed(2)})`);
      gd.addColorStop(0.28, `rgba(255, 224, 88, ${(0.88 * env).toFixed(2)})`);
      gd.addColorStop(0.62, `rgba(255, 118, 34, ${(0.48 * env).toFixed(2)})`);
      gd.addColorStop(1, 'rgba(200, 48, 18, 0)');
      c.fillStyle = gd;
      c.beginPath(); c.ellipse(wx, by - 4, rad * 1.16, rad * 0.82, 0, Math.PI, 0, false); c.closePath(); c.fill();
      c.strokeStyle = `rgba(255, 244, 178, ${(0.82 * env).toFixed(2)})`;
      c.lineWidth = Math.max(2, 7.5 * env);
      c.beginPath(); c.ellipse(wx, by, rad * 1.32, rad * 0.26, 0, 0, Math.PI * 2); c.stroke();
      for (let i = 0; i < 12; i++) {
        const ang = -Math.PI + (i / 11) * Math.PI;
        const len = rad * (0.68 + (i % 3) * 0.24);
        c.strokeStyle = `rgba(255, 240, 165, ${(0.62 * env).toFixed(2)})`;
        c.lineWidth = (3.4 - (i % 2) * 1.2) * env;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(wx + Math.cos(ang) * rad * 0.16, by - 22 + Math.sin(ang) * rad * 0.16);
        c.lineTo(wx + Math.cos(ang) * len, by - 22 + Math.sin(ang) * len * 0.72);
        c.stroke();
      }
      c.restore();
    } else if (fx.kind === 'hd_solar_flare') {
      // Радіальний «Сонячний спалах» від грудей і піднятих рук (#48) для sg_flare та Ультра «Сонячна буря»!
      const env = Math.max(0, 1 - p);
      const rad = (fx.r || 135) * (0.45 + p * 0.88);
      c.save();
      const gd = c.createRadialGradient(wx, wy, 4, wx, wy, rad);
      gd.addColorStop(0, `rgba(255, 255, 240, ${(0.92 * env).toFixed(2)})`);
      gd.addColorStop(0.32, `rgba(255, 218, 86, ${(0.68 * env).toFixed(2)})`);
      gd.addColorStop(0.68, `rgba(255, 138, 42, ${(0.28 * env).toFixed(2)})`);
      gd.addColorStop(1, 'rgba(255, 108, 28, 0)');
      c.fillStyle = gd;
      c.beginPath(); c.arc(wx, wy, rad, 0, Math.PI * 2); c.fill();
      c.lineCap = 'round';
      const rays = fx.rays || 10;
      for (let i = 0; i < rays; i++) {
        const ang = (i / rays) * Math.PI * 2 + (fx.seed || 0) * 0.3 + p * 0.4;
        const r0 = rad * 0.18, r1 = rad * (i % 2 ? 0.92 : 1.18);
        c.strokeStyle = i % 2 ? `rgba(255, 246, 198, ${(0.72 * env).toFixed(2)})` : `rgba(255, 206, 78, ${(0.58 * env).toFixed(2)})`;
        c.lineWidth = Math.max(1.5, (i % 2 ? 4.2 : 6.0) * env);
        c.beginPath();
        c.moveTo(wx + Math.cos(ang) * r0, wy + Math.sin(ang) * r0);
        c.lineTo(wx + Math.cos(ang) * r1, wy + Math.sin(ang) * r1);
        c.stroke();
      }
      c.strokeStyle = `rgba(255, 238, 152, ${(0.74 * env).toFixed(2)})`;
      c.lineWidth = Math.max(1.5, 4.5 * env);
      c.beginPath(); c.arc(wx, wy, rad * 0.72, 0, Math.PI * 2); c.stroke();
      c.restore();
    } else if (fx.kind === 'hd_warp_streak') {
      // Гладкий криптоніанський дуговий шлейф швидкості (заміна блискавки з неба у sg_cross!)
      const env = Math.max(0, 1 - p);
      const dir = fx.dir || 1;
      c.save();
      c.translate(wx, wy);
      c.scale(dir, 1);
      c.lineCap = 'round';
      const wg = c.createLinearGradient(-150, 0, 28, 0);
      wg.addColorStop(0, 'rgba(255, 212, 92, 0)');
      wg.addColorStop(0.55, `rgba(118, 224, 255, ${(0.62 * env).toFixed(2)})`);
      wg.addColorStop(1, `rgba(255, 246, 206, ${(0.90 * env).toFixed(2)})`);
      c.strokeStyle = wg;
      for (const [oy, lw] of [[-46, 4.8], [-12, 6.2], [22, 4.4]]) {
        c.lineWidth = Math.max(1, lw * env);
        c.beginPath();
        c.moveTo(-150 + p * 30, oy * 1.15);
        c.quadraticCurveTo(-55, oy * 0.45, 24, oy * 0.15);
        c.stroke();
      }
      const cg = c.createRadialGradient(0, 0, 2, 0, 0, 58);
      cg.addColorStop(0, `rgba(255, 252, 224, ${(0.72 * env).toFixed(2)})`);
      cg.addColorStop(1, 'rgba(110, 220, 255, 0)');
      c.fillStyle = cg;
      c.beginPath(); c.arc(0, 0, 58, 0, Math.PI * 2); c.fill();
      c.restore();
    } else if (fx.kind === 'hd_storm_cloud') {
      // Гладкі об'ємні грозові хмари з внутрішнім електричним спалахом (заміна піксельного storm_cloud!)
      const env = fx.dur > 1 ? Math.max(0, Math.min(1, p < 0.14 ? p / 0.14 : (1 - p) / 0.25)) : 1;
      const sc = fx.scale || 1;
      const pulse = 0.55 + 0.45 * Math.sin((fx.seed || this.time) * 0.65);
      c.save();
      c.translate(wx, wy);
      c.globalAlpha = env;
      // Внутрішній блакитний спалах грози
      const glow = c.createRadialGradient(0, 10 * sc, 10, 0, 10 * sc, 170 * sc);
      glow.addColorStop(0, `rgba(148, 222, 255, ${(0.34 * pulse).toFixed(2)})`);
      glow.addColorStop(1, 'rgba(80, 140, 220, 0)');
      c.fillStyle = glow;
      c.beginPath(); c.ellipse(0, 10 * sc, 170 * sc, 56 * sc, 0, 0, Math.PI * 2); c.fill();
      // Шари м'яких безшовних хмарних клубів (без видимих овальних країв!)
      const puffs = [
        [-112, 8, 92, 48, 0.56], [114, 12, 88, 46, 0.54],
        [-58, -14, 108, 56, 0.68], [58, -10, 104, 54, 0.66],
        [0, -20, 128, 62, 0.76],
      ];
      for (const [ox, oy, rx, ry, a] of puffs) {
        c.save();
        c.translate(ox * sc, oy * sc);
        c.scale(1, ry / rx);
        const pg = c.createRadialGradient(0, -rx * sc * 0.12, rx * sc * 0.08, 0, 0, rx * sc);
        pg.addColorStop(0, `rgba(48, 58, 84, ${a})`);
        pg.addColorStop(0.45, `rgba(26, 30, 48, ${(a * 0.65).toFixed(2)})`);
        pg.addColorStop(1, 'rgba(18, 20, 32, 0)');
        c.fillStyle = pg;
        c.beginPath(); c.arc(0, 0, rx * sc, 0, Math.PI * 2); c.fill();
        c.restore();
      }
      // Тонкий світловий підсвіт нижньої кромки хмари
      const rim = c.createLinearGradient(0, -10 * sc, 0, 38 * sc);
      rim.addColorStop(0, 'rgba(130, 210, 255, 0)');
      rim.addColorStop(1, `rgba(170, 232, 255, ${(0.28 * pulse).toFixed(2)})`);
      c.fillStyle = rim;
      c.beginPath(); c.ellipse(0, 18 * sc, 128 * sc, 20 * sc, 0, 0, Math.PI * 2); c.fill();
      c.restore();
    } else if (fx.kind === 'hd_lightning_bolt') {
      // Гладкий розгалужений удар блискавки з неба у ціль (заміна піксельного lightning_strike + thunderclap!)
      const env = Math.max(0, 1 - p * 0.92);
      const sc = fx.scale || 1;
      const h = (fx.h || 150) * S4;
      const seed = (fx.seed || 1) * 1.73;
      const pts = [];
      const segs = 11;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const jitter = i === 0 || i === segs ? 0 : Math.sin(seed * 3.1 + i * 2.47) * 34 * sc + Math.cos(seed * 1.9 + i * 4.1) * 14 * sc;
        pts.push([wx + jitter, wy - h * (1 - u)]);
      }
      const trace = () => {
        c.beginPath();
        c.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
      };
      c.save();
      c.lineCap = 'round';
      c.lineJoin = 'round';
      // 3 проходи світіння: широка синя аура -> яскравий електричний -> біле ядро
      for (const [lw, col] of [
        [24 * sc * env, `rgba(74, 182, 255, ${(0.34 * env).toFixed(2)})`],
        [9.5 * sc * env, `rgba(148, 228, 255, ${(0.82 * env).toFixed(2)})`],
        [3.8 * sc * env, `rgba(255, 255, 255, ${(0.96 * env).toFixed(2)})`],
      ]) {
        c.strokeStyle = col;
        c.lineWidth = Math.max(1, lw);
        trace();
        c.stroke();
      }
      // Бічні відгалуження
      for (const bi of [2, 4, 7]) {
        const [bx, by] = pts[bi];
        const bdir = bi % 2 ? -1 : 1;
        c.strokeStyle = `rgba(164, 232, 255, ${(0.72 * env).toFixed(2)})`;
        c.lineWidth = Math.max(1, 3.2 * sc * env);
        c.beginPath();
        c.moveTo(bx, by);
        c.lineTo(bx + bdir * (26 + bi * 4) * sc, by + 34 * sc);
        c.lineTo(bx + bdir * (52 + bi * 5) * sc, by + 76 * sc);
        c.stroke();
      }
      // Спалах контакту на землі + плавні дуги
      const gg = c.createRadialGradient(wx, wy, 4, wx, wy, 86 * sc);
      gg.addColorStop(0, `rgba(255, 255, 255, ${(0.92 * env).toFixed(2)})`);
      gg.addColorStop(0.35, `rgba(130, 222, 255, ${(0.68 * env).toFixed(2)})`);
      gg.addColorStop(1, 'rgba(60, 140, 255, 0)');
      c.fillStyle = gg;
      c.beginPath(); c.ellipse(wx, wy, 86 * sc, 28 * sc, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = `rgba(218, 246, 255, ${(0.82 * env).toFixed(2)})`;
      c.lineWidth = Math.max(1, 4.0 * env);
      c.beginPath(); c.ellipse(wx, wy, (28 + p * 82) * sc, (8 + p * 18) * sc, 0, 0, Math.PI * 2); c.stroke();
      c.restore();
    } else if (fx.kind === 'hd_pull_vortex') {
      // Гладкий втягуючий вихор «Вихор тиску» (заміна піксельного thunderclap + fillRect!)
      const dir = fx.dir || 1;
      const age = fx.age ?? fx.t ?? 0;
      c.save();
      c.translate(wx, wy);
      c.scale(dir, 1);
      const vg = c.createRadialGradient(0, 0, 6, 0, 0, 74);
      vg.addColorStop(0, 'rgba(255, 246, 184, 0.85)');
      vg.addColorStop(0.38, 'rgba(128, 212, 255, 0.42)');
      vg.addColorStop(1, 'rgba(92, 162, 255, 0)');
      c.fillStyle = vg;
      c.beginPath(); c.ellipse(0, 0, 74, 52, 0, 0, Math.PI * 2); c.fill();
      c.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const u = 1 - ((age * 0.075 + i * 0.25) % 1);
        const rx = 14 + u * 54;
        const ry = 26 + u * 58;
        c.strokeStyle = i % 2 ? `rgba(255, 232, 130, ${(0.82 * (1 - u * 0.6)).toFixed(2)})` : `rgba(148, 224, 255, ${(0.78 * (1 - u * 0.6)).toFixed(2)})`;
        c.lineWidth = 2.6 + (1 - u) * 2.0;
        c.beginPath();
        c.ellipse(0, 0, rx, ry, age * 0.08 + i * 0.7, 0.2, Math.PI * 1.35);
        c.stroke();
      }
      c.fillStyle = 'rgba(255, 254, 235, 0.96)';
      c.beginPath(); c.arc(0, 0, 12 + Math.sin(age * 0.5) * 2.5, 0, Math.PI * 2); c.fill();
      c.restore();
    } else if (fx.kind === 'hd_wall_shatter') {
      // Гладкий вибух ударної хвилі й бетонні плити для «Пролом крізь стіну» (заміна піксельного big_explosion + ground_slam!)
      const env = Math.max(0, 1 - p);
      const rad = 52 + p * 195;
      const dir = fx.dir || 1;
      c.save();
      const fg = c.createRadialGradient(wx, wy, 8, wx, wy, rad);
      fg.addColorStop(0, `rgba(255, 252, 232, ${(0.94 * env).toFixed(2)})`);
      fg.addColorStop(0.32, `rgba(255, 198, 92, ${(0.82 * env).toFixed(2)})`);
      fg.addColorStop(0.68, `rgba(210, 96, 38, ${(0.45 * env).toFixed(2)})`);
      fg.addColorStop(1, 'rgba(120, 42, 18, 0)');
      c.fillStyle = fg;
      c.beginPath(); c.arc(wx, wy, rad, 0, Math.PI * 2); c.fill();
      // Ударне кільце
      c.strokeStyle = `rgba(255, 232, 168, ${(0.86 * env).toFixed(2)})`;
      c.lineWidth = Math.max(2, 8.5 * env);
      c.beginPath(); c.ellipse(wx, wy, rad * 0.85, rad * 1.18, 0, 0, Math.PI * 2); c.stroke();
      // Рвані багатогранні бетонні уламки з теплою фаскою, що відлітають назад
      const shards = [
        [[-1.0, -0.45], [-0.2, -0.95], [0.85, -0.55], [1.0, 0.25], [0.35, 0.85], [-0.75, 0.60]],
        [[-0.95, -0.60], [0.15, -0.85], [1.0, -0.15], [0.55, 0.90], [-0.45, 0.70]],
        [[-0.85, -0.75], [0.65, -0.60], [0.95, 0.35], [-0.15, 0.92], [-1.0, 0.15]],
      ];
      for (let i = 0; i < 9; i++) {
        const ang = (i / 9) * Math.PI * 1.4 - Math.PI * 0.7;
        const dist = 34 + p * (155 + (i % 3) * 58);
        const rx = wx - dir * Math.cos(ang) * dist * 0.82;
        const ry = wy + Math.sin(ang) * dist + p * p * 124;
        const sz = 16 + (i % 3) * 9;
        const poly = shards[i % shards.length];
        c.save();
        c.globalAlpha = Math.min(1, env * 1.15);
        c.translate(rx, ry);
        c.rotate(p * (i % 2 ? 3.4 : -3.0) + i * 0.9);
        c.fillStyle = i % 3 === 0 ? '#504b58' : i % 3 === 1 ? '#6e6570' : '#403b46';
        c.strokeStyle = '#141018';
        c.lineWidth = 2.4;
        c.lineJoin = 'round';
        c.beginPath();
        c.moveTo(poly[0][0] * sz, poly[0][1] * sz);
        for (let k = 1; k < poly.length; k++) c.lineTo(poly[k][0] * sz, poly[k][1] * sz);
        c.closePath();
        c.fill();
        c.stroke();
        // Тепла західна фаска зверху уламка
        c.strokeStyle = 'rgba(255, 206, 148, 0.58)';
        c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(poly[0][0] * sz * 0.82, poly[0][1] * sz * 0.82);
        c.lineTo(poly[1][0] * sz * 0.82, poly[1][1] * sz * 0.82);
        c.lineTo(poly[2][0] * sz * 0.82, poly[2][1] * sz * 0.82);
        c.stroke();
        c.restore();
      }
      c.restore();
    } else if (fx.kind === 'hd_quake_spike') {
      // HD сейсмічна хвиля: рвані багатогранні бетонні плити й клуби пилу для «Розлому» (h_bolt)
      const dir = fx.dir || 1;
      const age = fx.age || 0;
      const by = gy * S4 + 5;
      const ramp = Math.min(1, 0.72 + age * 0.08);
      const pulse = (0.9 + 0.1 * Math.sin(age * 0.65)) * ramp;
      const park = fx.arena === 1;
      c.save();
      c.translate(wx, by);
      c.scale(dir, 1);

      // Допоміжна функція малювання багатогранного уламка бетону
      const tracePoly = (pts) => {
        c.beginPath();
        c.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
        c.closePath();
      };

      // 1) Контактна тінь провалу + приглушене розломне тепло (замість рівної горизонтальної лінії)
      const pitG = c.createRadialGradient(-16, 4, 8, -18, 4, 96);
      pitG.addColorStop(0, 'rgba(18, 12, 16, 0.76)');
      pitG.addColorStop(0.55, 'rgba(28, 18, 22, 0.42)');
      pitG.addColorStop(1, 'rgba(28, 18, 22, 0)');
      c.fillStyle = pitG;
      c.beginPath(); c.ellipse(-18, 5, 98, 18, 0, 0, Math.PI * 2); c.fill();

      const emberG = c.createRadialGradient(-4, 2, 2, -12, 2, 68);
      emberG.addColorStop(0, 'rgba(255, 196, 102, 0.52)');
      emberG.addColorStop(0.45, 'rgba(235, 104, 42, 0.24)');
      emberG.addColorStop(1, 'rgba(80, 28, 16, 0)');
      c.fillStyle = emberG;
      c.beginPath(); c.ellipse(-10, 3, 72, 14, 0, 0, Math.PI * 2); c.fill();

      // 2) Гіллясті тріщини розлому на плиті підлоги (без яскравих кінчиків, що стирчать із пилу)
      const fissures = [
        [[-88, 5], [-62, 2], [-40, 7], [-18, 3], [4, 6], [26, 0], [44, 4]],
        [[-46, 7], [-58, 13], [-74, 15]],
        [[-16, 4], [-6, 12], [12, 14]],
        [[12, 2], [26, -6], [40, -4]],
        [[-60, 2], [-48, -5], [-34, -4]],
      ];
      c.lineCap = 'round';
      c.lineJoin = 'round';
      for (let i = 0; i < fissures.length; i++) {
        const path = fissures[i];
        c.beginPath();
        c.moveTo(path[0][0], path[0][1]);
        for (let j = 1; j < path.length; j++) c.lineTo(path[j][0], path[j][1]);
        c.strokeStyle = i === 0 ? 'rgba(20, 14, 18, 0.88)' : 'rgba(24, 16, 22, 0.68)';
        c.lineWidth = i === 0 ? 4.0 : 2.0;
        c.stroke();
      }
      // Внутрішнє тепло — лише в самому центрі під плитами
      c.beginPath();
      c.moveTo(-40, 7); c.lineTo(-18, 3); c.lineTo(4, 6); c.lineTo(20, 2);
      c.strokeStyle = 'rgba(255, 206, 118, 0.58)';
      c.lineWidth = 1.5;
      c.stroke();

      // 3) Задній шлейф клубів пилу (позаду плит, теплий верх / холодний низ)
      const backPuffs = [
        [-92, -10, 22, 0.34],
        [-70, -18, 28, 0.44],
        [-48, -24, 32, 0.50],
        [-22, -20, 28, 0.46],
        [  2, -14, 22, 0.36],
      ];
      for (let i = 0; i < backPuffs.length; i++) {
        const [bx, byOff, br, ba] = backPuffs[i];
        const drift = Math.sin(age * 0.45 + i * 1.7) * 4;
        const lift = ((age * 1.6 + i * 9) % 14) * 0.7;
        const r = br * (0.86 + 0.14 * Math.sin(age * 0.5 + i));
        const px = bx - (i * 2) + drift * 0.5;
        const py = byOff - lift;
        const dg = c.createRadialGradient(px + r * 0.22, py - r * 0.35, r * 0.12, px, py, r);
        if (park) {
          dg.addColorStop(0, `rgba(232, 220, 194, ${(ba * 0.92).toFixed(2)})`);
          dg.addColorStop(0.55, `rgba(164, 152, 132, ${(ba * 0.72).toFixed(2)})`);
          dg.addColorStop(1, 'rgba(92, 84, 72, 0)');
        } else {
          dg.addColorStop(0, `rgba(246, 206, 162, ${(ba * 0.92).toFixed(2)})`);
          dg.addColorStop(0.52, `rgba(154, 126, 118, ${(ba * 0.74).toFixed(2)})`);
          dg.addColorStop(1, 'rgba(72, 58, 68, 0)');
        }
        c.fillStyle = dg;
        c.beginPath(); c.ellipse(px, py, r * 1.24, r * 0.76, -0.1, 0, Math.PI * 2); c.fill();
      }

      // 4) Масивні рвані багатогранні плити бетону (4 перекриті шари, жодних голих трикутників!)
      const darkBase = park ? '#3d3934' : '#3a2f39';
      const midBreak = park ? '#665e54' : '#5e4c56';
      const topLight = park ? '#e6d3ad' : '#f4bd82';
      const topMid = park ? '#b2a38a' : '#b78870';
      const topShade = park ? '#6b6357' : '#5f4d58';

      const slabs = [
        // Задній уламок, що вже осідає
        {
          outer: [[-66, 7], [-62, -16 * pulse], [-49, -28 * pulse], [-41, -24 * pulse], [-36, -34 * pulse], [-26, -12 * pulse], [-24, 6]],
          topFace: [[-49, -28 * pulse], [-41, -24 * pulse], [-36, -34 * pulse], [-26, -12 * pulse], [-32, 4], [-46, -2]],
          sideFace: [[-66, 7], [-62, -16 * pulse], [-49, -28 * pulse], [-46, -2], [-56, 7]],
          cracks: [[[-50, -18 * pulse], [-42, -8 * pulse], [-38, 2]]],
          edgeHi: [[-49, -28 * pulse], [-36, -34 * pulse], [-26, -12 * pulse]],
        },
        // Головна масивна виламана плита (високий рваний гребінь, нахил уперед)
        {
          outer: [[-42, 9], [-36, -22 * pulse], [-24, -44 * pulse], [-16, -64 * pulse], [-5, -69 * pulse], [2, -55 * pulse], [10, -59 * pulse], [18, -32 * pulse], [14, -10 * pulse], [16, 8]],
          topFace: [[-16, -64 * pulse], [-5, -69 * pulse], [2, -55 * pulse], [10, -59 * pulse], [18, -32 * pulse], [14, -10 * pulse], [16, 8], [-6, 6], [-10, -24 * pulse], [-18, -40 * pulse]],
          sideFace: [[-42, 9], [-36, -22 * pulse], [-24, -44 * pulse], [-16, -64 * pulse], [-18, -40 * pulse], [-10, -24 * pulse], [-26, 7]],
          cracks: [
            [[-12, -56 * pulse], [-6, -36 * pulse], [2, -26 * pulse], [-2, -4]],
            [[4, -44 * pulse], [10, -32 * pulse], [6, -18 * pulse]],
            [[-28, -26 * pulse], [-18, -18 * pulse]],
          ],
          edgeHi: [[-16, -64 * pulse], [-5, -69 * pulse], [2, -55 * pulse], [10, -59 * pulse], [18, -32 * pulse]],
          chips: [[-4, -22 * pulse], [4, -46 * pulse], [-22, -14 * pulse]],
        },
        // Передній зубець-клин, що підіймається передньою кромкою вперед
        {
          outer: [[4, 9], [8, -18 * pulse], [18, -34 * pulse], [28, -46 * pulse], [35, -39 * pulse], [41, -18 * pulse], [36, 7]],
          topFace: [[18, -34 * pulse], [28, -46 * pulse], [35, -39 * pulse], [41, -18 * pulse], [36, 7], [18, 7], [21, -14 * pulse]],
          sideFace: [[4, 9], [8, -18 * pulse], [18, -34 * pulse], [21, -14 * pulse], [14, 9]],
          cracks: [[[26, -34 * pulse], [28, -18 * pulse], [24, 1]]],
          edgeHi: [[28, -46 * pulse], [35, -39 * pulse], [41, -18 * pulse]],
          chips: [[28, -28 * pulse], [31, -8 * pulse]],
        },
        // Низький вивержений край біля основи — перекриває лінію злому й дає товщину
        {
          outer: [[-28, 10], [-20, -9 * pulse], [-8, -16 * pulse], [4, -11 * pulse], [16, -15 * pulse], [26, -5 * pulse], [22, 11]],
          topFace: [[-8, -16 * pulse], [4, -11 * pulse], [16, -15 * pulse], [26, -5 * pulse], [22, 11], [-8, 10]],
          sideFace: [[-28, 10], [-20, -9 * pulse], [-8, -16 * pulse], [-8, 10]],
          cracks: [[[-2, -10 * pulse], [2, 2]]],
          edgeHi: [[-8, -16 * pulse], [4, -11 * pulse], [16, -15 * pulse]],
        },
      ];

      for (const s of slabs) {
        // Тілова заливка (темний внутрішній злам)
        c.fillStyle = darkBase;
        tracePoly(s.outer);
        c.fill();

        // Текстурована бічна грань зламу
        c.fillStyle = midBreak;
        tracePoly(s.sideFace);
        c.fill();

        // Освітлена сонцем верхня плита (бетон / асфальт даху)
        const minY = Math.min(...s.topFace.map((pt) => pt[1]));
        const maxX = Math.max(...s.topFace.map((pt) => pt[0]));
        const minX = Math.min(...s.topFace.map((pt) => pt[0]));
        const topG = c.createLinearGradient(minX, minY, maxX, 8);
        topG.addColorStop(0, topLight);
        topG.addColorStop(0.32, topMid);
        topG.addColorStop(1, topShade);
        c.fillStyle = topG;
        tracePoly(s.topFace);
        c.fill();

        // Внутрішні тріщини й сколи бетону
        c.strokeStyle = 'rgba(24, 16, 22, 0.72)';
        c.lineWidth = 1.6;
        c.lineCap = 'round';
        for (const cr of s.cracks) {
          c.beginPath();
          c.moveTo(cr[0][0], cr[0][1]);
          for (let j = 1; j < cr.length; j++) c.lineTo(cr[j][0], cr[j][1]);
          c.stroke();
        }
        if (s.chips) {
          c.fillStyle = 'rgba(28, 20, 26, 0.45)';
          for (const [cx, cy] of s.chips) {
            c.beginPath(); c.arc(cx, cy, 1.8, 0, Math.PI * 2); c.fill();
          }
        }

        // Чіткий коміксний контур плити
        c.strokeStyle = '#19121a';
        c.lineWidth = 2.8;
        c.lineJoin = 'round';
        tracePoly(s.outer);
        c.stroke();

        // Теплий західний блік уздовж верхнього рваного ребра
        c.strokeStyle = 'rgba(255, 240, 202, 0.88)';
        c.lineWidth = 1.7;
        c.beginPath();
        c.moveTo(s.edgeHi[0][0], s.edgeHi[0][1] + 1);
        for (let j = 1; j < s.edgeHi.length; j++) c.lineTo(s.edgeHi[j][0], s.edgeHi[j][1] + 1);
        c.stroke();
      }

      // 5) Передня завіса клубів пилу біля основи — ширші перекриті хмари без «крапкового» ритму
      const frontPuffs = [
        [-58, 6, 26, 0.56],
        [-30, 8, 32, 0.62],
        [  0, 9, 30, 0.58],
        [ 28, 7, 24, 0.50],
      ];
      for (let i = 0; i < frontPuffs.length; i++) {
        const [px0, py0, r0, a0] = frontPuffs[i];
        const wob = Math.sin(age * 0.55 + i * 2.1) * 3;
        const r = r0 * (0.92 + 0.08 * Math.cos(age * 0.6 + i));
        const px = px0 + wob * 0.6;
        const py = py0 - Math.abs(wob) * 0.35;
        const fg = c.createRadialGradient(px + r * 0.14, py - r * 0.28, r * 0.18, px, py, r);
        if (park) {
          fg.addColorStop(0, `rgba(224, 212, 188, ${(a0 * 0.88).toFixed(2)})`);
          fg.addColorStop(0.55, `rgba(164, 152, 132, ${(a0 * 0.64).toFixed(2)})`);
          fg.addColorStop(1, 'rgba(92, 82, 72, 0)');
        } else {
          fg.addColorStop(0, `rgba(232, 198, 166, ${(a0 * 0.86).toFixed(2)})`);
          fg.addColorStop(0.52, `rgba(154, 126, 118, ${(a0 * 0.66).toFixed(2)})`);
          fg.addColorStop(1, 'rgba(72, 56, 66, 0)');
        }
        c.fillStyle = fg;
        c.beginPath(); c.ellipse(px, py, r * 1.48, r * 0.56, -0.05, 0, Math.PI * 2); c.fill();
      }

      // 6) Різні рвані уламки щебеню й бетону (3 окремі силуети замість однакових шестикутників)
      const chunkShapes = [
        // Клин / уламок
        [[-1.1, 0.25], [-0.35, -0.92], [0.95, -0.18], [0.52, 0.72], [-0.55, 0.68]],
        // Плоский скол плити
        [[-1.25, -0.12], [0.15, -0.58], [1.15, -0.25], [0.92, 0.45], [-0.85, 0.52]],
        // Зубчастий камінь
        [[-0.85, 0.55], [-0.95, -0.35], [-0.15, -0.95], [0.65, -0.55], [0.98, 0.12], [0.22, 0.75]],
      ];
      const chunks = [
        [-80, -13, 6.8, 0.4],
        [-58, -33, 7.6, -0.5],
        [-40, -54, 5.2, 0.9],
        [-30, -68, 6.4, -0.8],
        [-4,  -78, 5.0, 0.3],
        [ 24, -56, 5.6, 1.1],
        [-90, -25, 4.4, -0.2],
        [-48, -22, 4.6, 0.6],
      ];
      for (let i = 0; i < chunks.length; i++) {
        const [cx0, cy0, sz, rot0] = chunks[i];
        const phase = (age * 0.45 + i * 0.87) % 1;
        const px = cx0 - phase * 14 + Math.sin(age * 0.4 + i) * 3;
        const py = cy0 - Math.sin(phase * Math.PI) * 10;
        const rot = rot0 + age * 0.18 * (i % 2 ? 1 : -1);
        const shape = chunkShapes[i % chunkShapes.length];
        c.save();
        c.translate(px, py);
        c.rotate(rot);
        const poly = shape.map(([sx, sy]) => [sx * sz, sy * sz]);
        c.fillStyle = i % 3 === 0 ? topLight : (i % 2 ? midBreak : darkBase);
        c.strokeStyle = '#1a131b';
        c.lineWidth = 1.6;
        c.lineJoin = 'round';
        tracePoly(poly);
        c.fill();
        c.stroke();
        c.restore();
      }

      // 7) Тонка розірвана дуга тиску попереду + швидкі штрихи пилу
      c.strokeStyle = 'rgba(255, 232, 178, 0.62)';
      c.lineWidth = 2.6;
      c.beginPath();
      c.ellipse(16, -6, 38, 66 * pulse, 0.22, -Math.PI * 0.44, -Math.PI * 0.04);
      c.stroke();
      c.lineWidth = 1.8;
      c.beginPath();
      c.ellipse(22, -2, 34, 52 * pulse, 0.18, 0.02, Math.PI * 0.22);
      c.stroke();

      c.restore();
    }
    c.restore();
  }

  drawDualHeatVision(c, b) {
    const S4 = 4;
    const fade = b.fade ?? 1;
    const pulse = b.pulse ?? 1;
    const eyeScale = b.eyeScale ?? 1;
    const eyes = [[b.xL * S4, b.yL * S4], [b.xR * S4, b.yR * S4]];
    c.save();
    c.lineCap = 'round';
    if (b.tx != null) {
      const tx = b.tx * S4, ty = b.ty * S4;
      for (const [ex, ey] of eyes) {
        c.strokeStyle = `rgba(255, 16, 44, ${(0.28 * fade).toFixed(3)})`;
        c.lineWidth = 8.4 * pulse;
        c.beginPath(); c.moveTo(ex, ey); c.lineTo(tx, ty); c.stroke();

        c.strokeStyle = `rgba(255, 28, 56, ${(0.95 * fade).toFixed(3)})`;
        c.lineWidth = 3.4 * pulse;
        c.beginPath(); c.moveTo(ex, ey); c.lineTo(tx, ty); c.stroke();

        c.strokeStyle = `rgba(255, 245, 238, ${(0.98 * fade).toFixed(3)})`;
        c.lineWidth = 1.4 * pulse;
        c.beginPath(); c.moveTo(ex, ey); c.lineTo(tx, ty); c.stroke();
      }
      // Тонкі теплові хвилі/іскри вздовж лазерного потоку
      const mx = (eyes[0][0] + eyes[1][0]) * 0.5, my = (eyes[0][1] + eyes[1][1]) * 0.5;
      const dx = tx - mx, dy = ty - my;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len, ny = dx / len;
      const t = b.t ?? this.time;
      c.strokeStyle = `rgba(255, 130, 90, ${(0.38 * fade).toFixed(3)})`;
      c.lineWidth = 1.4;
      for (let k = 0; k < 3; k++) {
        const s0 = ((t * 0.08 + k * 0.33) % 1);
        const s1 = Math.min(1, s0 + 0.16);
        const off = Math.sin(t * 0.45 + k * 2.2) * 4.5;
        c.beginPath();
        c.moveTo(mx + dx * s0 + nx * off, my + dy * s0 + ny * off);
        c.lineTo(mx + dx * s1 - nx * off * 0.6, my + dy * s1 - ny * off * 0.6);
        c.stroke();
      }
      if (b.hit) {
        const g = c.createRadialGradient(tx, ty, 2, tx, ty, 30 * pulse);
        g.addColorStop(0, `rgba(255, 248, 232, ${(0.95 * fade).toFixed(3)})`);
        g.addColorStop(0.35, `rgba(255, 42, 68, ${(0.75 * fade).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255, 16, 40, 0)');
        c.fillStyle = g;
        c.beginPath(); c.arc(tx, ty, 30 * pulse, 0, Math.PI * 2); c.fill();
      }
    }
    for (const [ex, ey] of eyes) {
      const rGlow = 4.5 * eyeScale;
      const g = c.createRadialGradient(ex, ey, 0.3, ex, ey, rGlow);
      g.addColorStop(0, `rgba(255, 246, 238, ${(0.95 * fade).toFixed(3)})`);
      g.addColorStop(0.36, `rgba(255, 22, 48, ${(0.72 * fade).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255, 12, 32, 0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(ex, ey, rGlow, 0, Math.PI * 2); c.fill();

      c.fillStyle = `rgba(255, 24, 52, ${(0.98 * fade).toFixed(3)})`;
      c.beginPath(); c.arc(ex, ey, 1.55 * eyeScale, 0, Math.PI * 2); c.fill();
      c.fillStyle = `rgba(255, 248, 242, ${(0.98 * fade).toFixed(3)})`;
      c.beginPath(); c.arc(ex, ey, 0.78 * eyeScale, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  // Сліди ударів на поверхні даху: радіальні тріщини бетону та обвуглені плями (FIFO max 14).
  drawSurfaceDecals(c, S, cam, gy) {
    if (!this.surfaceDecals.length) return;
    const S4 = 4;
    for (const d of this.surfaceDecals) {
      const fade = d.t > d.dur - 120 ? Math.max(0, (d.dur - d.t) / 120) : 1;
      const x = (d.x - cam) * S4;
      const y = (gy + 1.5) * S4;
      const r = d.r * S4;
      c.save();
      c.globalAlpha = fade * (d.kind === 'scorch' ? 0.68 : 0.62);
      if (d.kind === 'scorch') {
        const g = c.createRadialGradient(x, y, 4, x, y, r);
        g.addColorStop(0, 'rgba(20, 14, 10, 0.85)');
        g.addColorStop(0.55, 'rgba(82, 46, 22, 0.42)');
        g.addColorStop(1, 'rgba(82, 46, 22, 0)');
        c.fillStyle = g;
        c.beginPath(); c.ellipse(x, y, r, r * 0.24, 0, 0, Math.PI * 2); c.fill();
      } else {
        // Темне ядро удару + радіальні волосяні тріщини в бетоні
        const g = c.createRadialGradient(x, y, 2, x, y, r * 0.72);
        g.addColorStop(0, 'rgba(24, 18, 22, 0.56)');
        g.addColorStop(1, 'rgba(24, 18, 22, 0)');
        c.fillStyle = g;
        c.beginPath(); c.ellipse(x, y, r * 0.72, r * 0.16, 0, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(22, 16, 24, 0.72)';
        c.lineCap = 'round';
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2 + (d.seed % 11) * 0.14;
          const lx = Math.cos(ang) * r * (0.62 + (k % 3) * 0.18);
          const ly = Math.sin(ang) * r * 0.16;
          c.lineWidth = k % 2 ? 1.8 : 1.2;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x + lx * 0.52, y + ly * 0.44 + (k % 2 ? 2 : -1.5));
          c.lineTo(x + lx, y + ly);
          c.stroke();
        }
      }
      c.restore();
    }
  }

  // Відображення бійців, світлових ефектів та кіл на воді всередині реальних калюж даху.
  drawPuddleReflections(c, S, cam, gy, fin) {
    if (S.arena !== 0) return;
    const S4 = 4;
    const items = this.pendingDrawFighters;
    const beamGlows = this.pendingHdBeams;
    for (const pd of ROOFTOP_PUDDLES) {
      const px = (pd.x - cam) * S4;
      const py = (gy + pd.yOff) * S4;
      const rx = pd.rx * S4;
      const ry = pd.ry * S4;
      if (px + rx < -40 || px - rx > 1320) continue;

      c.save();
      c.beginPath();
      c.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      c.clip();

      // Перевернуте сплющене відображення бійців, що стоять поряд із калюжею
      const wave = Math.sin(this.time * 0.11 + pd.x * 0.05) * 1.4;
      for (const item of items) {
        const isHiRes = item.type === 'hd' || item.type === 'lbs-idle';
        const ix = (isHiRes ? item.x / SCALE : item.x) * S4;
        if (Math.abs(ix - px) > rx + 65) continue;
        c.save();
        c.globalAlpha = 0.22;
        c.translate(ix + wave, py - 2);
        c.scale(item.face * (item.scale || 1), -0.26 * (item.scale || 1));
        if (item.type === 'hd') {
          const cellW = item.atlas?.cellW || 432, cellH = item.atlas?.cellH || 432;
          const cols = item.atlas?.cols || 8;
          const [apx, apy] = item.atlas?.anchors?.[item.id] || item.atlas?.defaultAnchor || [cellW * 0.5, cellH * 0.92];
          const sx = (item.id % cols) * cellW, sy = Math.floor(item.id / cols) * cellH;
          if (item.atlas?.img) c.drawImage(item.atlas.img, sx, sy, cellW, cellH, -apx * (4 / SCALE), -apy * (4 / SCALE), cellW * (4 / SCALE), cellH * (4 / SCALE));
        } else if (item.type === 'lbs-idle') {
          const src = (item.rig?.scratchHasFrame && item.rig.lastScratchAlt === !!item.alt)
            ? item.rig.scratch
            : (item.alt ? item.rig?.altBody : item.rig?.body);
          if (src) c.drawImage(src, -LBS_IDLE_ANCHOR_X * (4 / SCALE), -LBS_IDLE_ANCHOR_Y * (4 / SCALE), LBS_IDLE_CELL * (4 / SCALE), LBS_IDLE_CELL * (4 / SCALE));
        } else {
          c.scale(S4 / DETAIL, S4 / DETAIL);
          c.drawImage(item.sp.c, -SPR_OX, -SPR_OY);
        }
        c.restore();
      }

      // Кольорові бліки променів (тепловий зір / заморозка / сонце) у воді калюжі
      if (beamGlows.length || (S.ph === 'finisher' && S.F[S.fin.by]?.ch === 0)) {
        const isIce = S.ph === 'finisher' && S.fin.variant === 1;
        const isSun = S.ph === 'finisher' && S.fin.variant === 2;
        const col = isIce ? 'rgba(130, 232, 255, 0.34)' : isSun ? 'rgba(255, 224, 118, 0.38)' : 'rgba(255, 62, 72, 0.30)';
        const gg = c.createRadialGradient(px, py, 2, px, py, rx * 0.9);
        gg.addColorStop(0, col);
        gg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = gg;
        c.fillRect(px - rx, py - ry, rx * 2, ry * 2);
      }

      // Круги на воді від приземлень/ударів/ривків поруч із калюжею
      for (const rp of this.puddleRipples) {
        if (Math.abs(rp.px - pd.x) > 1) continue;
        const k = rp.t / rp.dur;
        c.globalAlpha = (1 - k) * 0.58 * rp.k;
        c.strokeStyle = '#e8f6ff';
        c.lineWidth = Math.max(0.9, 2.2 * (1 - k));
        c.beginPath();
        c.ellipse(px, py, rx * (0.2 + k * 0.85), ry * (0.25 + k * 0.78), 0, 0, Math.PI * 2);
        c.stroke();
      }
      c.restore();
    }
  }

  // Освітлення поверхні підлоги від активних спецприйомів і фаталіті (тепловий зір, лід, EX, сонце, блискавки).
  drawGroundLightPools(c, S, cam, pos, fin, gy) {
    const S4 = 4;
    const fy = (gy + 1.0) * S4;
    const pool = (wx, rx, ry, inner, mid) => {
      const x = (wx - cam) * S4;
      const g = c.createRadialGradient(x, fy, 4, x, fy, rx);
      g.addColorStop(0, inner);
      g.addColorStop(0.55, mid);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath(); c.ellipse(x, fy, rx, ry, 0, 0, Math.PI * 2); c.fill();
    };
    c.save();
    for (const f of S.F) {
      if (f.st === 'gone' || f.hidden) continue;
      if (f.st === 'hit' && f.frozen) pool(pos[f.i], 130, 32, 'rgba(130, 232, 255, 0.34)', 'rgba(84, 196, 255, 0.14)');
      if (f.st === 'atk' && f.mv === 'z_frost' && f.t >= (f.ex ? 12 : 16) && f.t < (f.ex ? 23 : 27)) {
        pool(pos[f.i] + f.face * 24, 170, 34, 'rgba(155, 238, 255, 0.30)', 'rgba(92, 200, 255, 0.12)');
      }
      if (f.st === 'atk' && f.mv === 'z_spear' && f.t >= (f.ex ? 8 : 12) && f.t < 24) {
        const op = S.F[1 - f.i];
        const midX = op ? (pos[f.i] + pos[op.i]) * 0.5 : pos[f.i] + f.face * 50;
        pool(midX, 220, 36, 'rgba(255, 42, 62, 0.30)', 'rgba(255, 22, 42, 0.11)');
      }
      if ((f.ch === 0) && ((f.st === 'grab_att' && f.t >= 26 && f.t <= 38) || (f.st === 'ultra_att' && f.t >= 22 && f.t <= 42))) {
        const op = S.F[1 - f.i];
        pool(op ? pos[op.i] : pos[f.i], 185, 34, 'rgba(255, 42, 62, 0.32)', 'rgba(255, 28, 48, 0.12)');
      }
      if (f.st === 'atk' && f.ex) pool(pos[f.i], 125, 26, 'rgba(255, 218, 96, 0.28)', 'rgba(255, 176, 48, 0.10)');
      if (f.st === 'ultra_try' || f.st === 'ultra_att') pool(pos[f.i], 165, 32, 'rgba(255, 224, 118, 0.32)', 'rgba(255, 116, 62, 0.12)');
    }
    if (S.ph === 'finisher' && !S.fin.done) {
      const a = S.F[S.fin.by], d = S.F[1 - S.fin.by], t = S.fin.t;
      if (a.ch === 0 && S.fin.variant === 0 && t >= 48 && t < 136) pool((a.x + d.x) * 0.5, 240, 38, 'rgba(255, 42, 58, 0.36)', 'rgba(255, 20, 38, 0.14)');
      if (a.ch === 0 && S.fin.variant === 1 && t >= 38 && t < 118) pool(d.x, 195, 38, 'rgba(130, 232, 255, 0.38)', 'rgba(84, 196, 255, 0.16)');
      if (a.ch === 0 && S.fin.variant === 2 && t >= 40 && t < 114) pool(d.x, 220, 42, 'rgba(255, 232, 130, 0.48)', 'rgba(255, 178, 52, 0.20)');
      if (a.ch === 1 && S.fin.variant === 1 && t >= 66 && t < 122) pool(d.x, 210, 40, 'rgba(255, 138, 56, 0.42)', 'rgba(255, 62, 24, 0.16)');
      if (a.ch === 1 && S.fin.variant === 2 && t >= 34 && t < 118) pool(d.x, 190, 36, 'rgba(155, 218, 255, 0.36)', 'rgba(88, 152, 255, 0.14)');
    }
    c.restore();
  }

  // ---------- головний кадр ----------
  // ticks — скільки тіків симуляції минуло від попереднього малювання (усі таймери ефектів рахуються в тіках).
  draw(S, meta, ticks = 1) {
    for (let k = 1; k < ticks; k++) this.advance();
    this.time++;
    this.pendingHdBeams = [];
    this.pendingHdBackFx = [];
    const transientHdFx = [];
    this.pendingDrawFighters = [];
    this.pendingDrawSelect = [];
    const g = this.lx, gx = this.lxFx, t = this.time;
    g.imageSmoothingEnabled = false;
    gx.imageSmoothingEnabled = false;
    gx.clearRect(0, 0, VIEW_W, VIEW_H);
    const F = S.F;
    // камера
    if (F) {
      const mid = (F[0].x + F[1].x) / 2, target = Math.max(0, Math.min(STAGE_W - VIEW_W, mid - VIEW_W / 2));
      this.camX += (target - this.camX) * 0.18;
    } else this.camX += ((STAGE_W - VIEW_W) / 2 + Math.sin(t * 0.004) * 60 - this.camX) * 0.05;
    const cam = this.camX;
    const gy = this.groundY(S);
    const rKey = `${S.arena}:${S.round}:${S.ph === 'select' ? 's' : 'f'}`;
    if (rKey !== this.lastRoundKey) {
      if (S.ph === 'select' || S.round === 1 && S.pt < 4) this.surfaceDecals = [];
      this.puddleRipples = [];
      this.lastRoundKey = rKey;
    }
    this.surfaceDecals = this.surfaceDecals.filter((d) => ++d.t < d.dur);
    this.puddleRipples = this.puddleRipples.filter((r) => ++r.t < r.dur);
    if (this.parkPulse > 0) this.parkPulse--;
    drawStage(g, this.stages[S.arena], cam, t, this.rooftopArt, this.parkPulse);
    if (S.ph === 'fight' || S.ph === 'intro') drawProps(g, S, cam, t, this.rooftopArt, F);

    this.hydrantSpills = this.hydrantSpills.filter((sp) => ++sp.t < sp.dur);
    for (const sp of this.hydrantSpills) drawHydrantSpill(g, sp, cam, gy);

    this.parkBirds = this.parkBirds.filter((b) => --b.life > 0);
    if (S.arena === 1 && this.parkBirds.length) {
      g.save();
      g.strokeStyle = 'rgba(34, 18, 42, 0.85)';
      g.lineWidth = 1.05;
      for (const b of this.parkBirds) {
        b.x += b.vx;
        b.y += b.vy;
        const bx = b.x - cam;
        const flap = Math.sin(t * 0.38 + b.phase) * 2.6;
        g.beginPath();
        g.moveTo(bx - 3.8, b.y - flap);
        g.quadraticCurveTo(bx - 1.4, b.y - 1.6, bx, b.y);
        g.quadraticCurveTo(bx + 1.4, b.y - 1.6, bx + 3.8, b.y - flap);
        g.stroke();
      }
      g.restore();
    }

    this.parkLeaves = this.parkLeaves.filter((lv) => --lv.life > 0);
    for (const lv of this.parkLeaves) {
      lv.x += lv.vx + Math.sin(t * 0.08 + lv.rot) * 0.18;
      lv.y += lv.vy;
      lv.rot += lv.vr;
      const sc = lv.scale || 0.95;
      g.save();
      g.translate(lv.x - cam, lv.y);
      g.rotate(lv.rot);
      g.globalAlpha = lv.life < 20 ? lv.life / 20 : 0.90;
      g.fillStyle = lv.color;
      g.beginPath();
      g.moveTo(-2.4 * sc, 0);
      g.quadraticCurveTo(0, -1.25 * sc, 2.4 * sc, 0);
      g.quadraticCurveTo(0, 1.25 * sc, -2.4 * sc, 0);
      g.fill();
      g.restore();
    }

    const fin = F && (S.ph === 'finisher' || S.fin.done)
      ? this.finisherState(S, gy)
      : (F && S.ph === 'intro' && S.round === 1 && !S.training ? this.introState(S) : null);
    if (fin && fin.dark > 0) {
      g.fillStyle = fin.darkColor ? fin.darkColor(fin.dark) : `rgba(8,6,24,${fin.dark})`;
      g.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    if (fin && fin.back) fin.back(g, cam);

    if (F) {
      const pos = S.ph === 'finisher' || S.fin.done ? F.map(f=>f.x) : stagePositions(F);
      const gap = Math.abs(pos[1]-pos[0]);
      if (!fin || S.ph === 'intro') for (const f of F) {
        this.previous[f.i] = stagePose(f,F[1-f.i],pos[f.i],gap,t,this.previous[f.i]);
        const wt = this.walkTrack[f.i] || (this.walkTrack[f.i] = { ticks: 0, dir: 0, brake: 0 });
        if (f.st === 'walk') {
          wt.ticks += 1;
          wt.dir = Math.sign(f.vx) || f.face;
          wt.brake = 0;
        } else if (f.st === 'stand' && wt.ticks >= 14 && wt.dir === f.face) {
          wt.brake = 9;
          wt.ticks = 0;
          this.footDust(pos[f.i], wt.dir, 3, S.arena === 1 ? '#b7ad9b' : '#b89b87');
        } else if (f.st === 'stand' && wt.brake > 0) {
          wt.brake -= 1;
        } else {
          wt.ticks = 0;
          wt.brake = 0;
        }
      }
      if (S.ph === 'intro' && S.round === 1 && !S.training && S.pt === 24) {
        for (const f of F) if (f.ch === 0 || f.ch === 2) {
          this.footDust(pos[f.i], 0, 8, S.arena === 1 ? '#b7ad9b' : '#b89b87');
          this.shake = Math.max(this.shake, 1.4);
        }
      }
      if (S.ph === 'fight') {
        const slideDust = S.arena === 1 ? '#b7ad9b' : '#b89b87';
        for (const f of F) {
          if (!f.air && (f.st === 'hit' || f.st === 'down' || f.st === 'ko') && Math.abs(f.push) > 1.15 && t % 2 === 0) {
            this.footDust(pos[f.i], -Math.sign(f.push), 2, slideDust);
          }
          // Фізична взаємодія з дахом: тріщини/бризки при важкому приземленні, пікіруванні або зльоті
          if (S.arena === 0) {
            const prev = this.previous[f.i];
            if (prev?.landed && f.t === 0 && (f.st === 'stand' || f.st === 'down')) {
              this.kickRoofDebris(pos[f.i], f.st === 'down' ? 7 : 4);
              this.triggerPuddleRipples(pos[f.i], f.st === 'down' ? 1.15 : 0.72);
              if (f.st === 'down') { this.addSurfaceDecal(pos[f.i], 'crack', 18); this.parkPulse = Math.max(this.parkPulse, 20); }
            }
            if (f.st === 'atk' && f.mv === 'z_zenith' && f.t === 10) {
              this.addSurfaceDecal(pos[f.i], 'crack', 16);
              this.kickRoofDebris(pos[f.i], 7);
              this.triggerPuddleRipples(pos[f.i], 0.95);
            }
            if (f.st === 'atk' && f.mv === 'z_dive' && !f.air && f.t > 10 && f.t < 24 && f.rt === 0) {
              this.addSurfaceDecal(pos[f.i], 'crack', 22);
              this.kickRoofDebris(pos[f.i], 9);
              this.triggerPuddleRipples(pos[f.i], 1.25);
              this.parkPulse = Math.max(this.parkPulse, 28);
            }
            if (f.st === 'grab_att' && f.ch === 0 && f.t === 50) {
              const op = F[1 - f.i];
              if (op) {
                this.addSurfaceDecal(pos[op.i], 'crack', 24);
                this.kickRoofDebris(pos[op.i], 10);
                this.triggerPuddleRipples(pos[op.i], 1.3);
                this.parkPulse = Math.max(this.parkPulse, 30);
              }
            }
            if (f.st === 'dash' && f.t === 2) {
              this.triggerPuddleRipples(pos[f.i], 0.55);
            }
          }
        }
      }
      // Трирівневі фізичні тіні: (1) контактна тінь зникає з висотою, (2) широка розмита, (3) направлена від сонця
      const sunWorldX = S.arena === 0 ? (242 + cam * 0.65) : (201 + cam * 0.65);
      for (const f of F) {
        if (f.hidden || f.st === 'gone') continue;
        const frame = fin?.pose[f.i];
        if (frame?.scale < .68) continue;
        const h = Math.max(0, this.fighterHeight(S, f) + (frame?.oy || 0));
        const contactK = Math.max(0, 1 - h / 26); // щільна контактна тінь під стопами зникає у повітрі
        const airFade = Math.max(0.16, 1 - h * 0.0085);
        const airSpread = 1 + Math.min(0.42, h * 0.0045);
        const prone = f.st === 'down' || f.st === 'ko';
        const baseRx = prone ? 24 : 16.5;
        const baseRy = prone ? 3.2 : 3.2;
        const footX = pos[f.i] + (frame?.ox || 0) - cam;
        const sunDx = Math.max(-14, Math.min(14, (footX - (sunWorldX - cam)) * 0.11));
        // 3) Направлена тінь від реального положення сонця (світліша й ширша в повітрі)
        g.fillStyle = `rgba(14, 8, 28, ${(0.20 * airFade).toFixed(3)})`;
        g.beginPath(); g.ellipse(footX + sunDx * (0.7 + (1 - contactK) * 0.6), gy + 1.6, baseRx * 1.48 * airSpread, baseRy * 1.38 * airSpread, 0, 0, Math.PI * 2); g.fill();
        // 2) М'яка широка тінь тіла
        g.fillStyle = `rgba(10, 6, 22, ${(0.28 * airFade).toFixed(3)})`;
        g.beginPath(); g.ellipse(footX, gy - 0.3, baseRx * 1.08 * (0.95 + (1 - contactK) * 0.18), baseRy * 1.04, 0, 0, Math.PI * 2); g.fill();
        // 1) Контактна тінь безпосередньо під кожною підошвою (для стоячої стійки — окремі плями під обома стопами!)
        if (contactK > 0.04) {
          g.fillStyle = `rgba(8, 4, 18, ${(0.56 * contactK).toFixed(3)})`;
          if (f.st === 'stand' && !prone && h < 8) {
            const rearX = footX + f.face * (-15.0);
            const frontX = footX + f.face * (9.5);
            g.beginPath(); g.ellipse(rearX, gy - 0.6, 5.8 * contactK, 2.0 * contactK, 0, 0, Math.PI * 2); g.fill();
            g.beginPath(); g.ellipse(frontX, gy - 0.6, 6.2 * contactK, 2.0 * contactK, 0, 0, Math.PI * 2); g.fill();
          } else {
            g.beginPath(); g.ellipse(footX, gy - 0.7, baseRx * 0.76 * contactK, baseRy * 0.70 * contactK, 0, 0, Math.PI * 2); g.fill();
          }
        }
      }
      // сліди спецприйомів
      this.moveFx(S, g, cam, pos, gy, transientHdFx);
      // герої: збираємо в строгому order (атакуючий поверх), незалежно від HD чи legacy-атласу
      const order = F[0].st === 'atk' && F[1].st !== 'atk' ? [1, 0] : [0, 1];
      const heatOrigins = [];
      for (const i of order) heatOrigins[i] = this.drawFighter(gx, S, F[i], cam, fin, pos[i], gap, gy, transientHdFx);
      // снаряди, промені, уламки, VFX, fin.front, частинки й flash завжди поверх ОБИДВОХ бійців у lowFx
      for (const p of S.pr) {
        if (p.prop) {
          drawProp(gx, ARENAS[S.arena], p.x - cam, gy - p.y, true, this.rooftopArt, p.k, p.t, Math.sign(p.vx) || 1);
          if ((p.k === 'bench' || p.k === 'trashbin') && t % 3 === 0) {
            this.propDebris(p.k, p.x, p.y, Math.sign(p.vx) || 1, 1);
          }
        }
        else this.drawProj(gx, p, cam, heatOrigins[p.o], gy, S.arena);
      }
      // повноекранні промені теплового зору (z_spear)
      this.drawBeams(S, gx, cam, pos, heatOrigins, gy);
    }
    // 2-фазна анімація руйнування / вибуху предметів поверх контакту
    this.propBreaks = this.propBreaks.filter((b) => ++b.t < b.dur);
    for (const b of this.propBreaks) drawPropBreak(gx, b, cam, gy, this.rooftopArt);
    // pixelfx-ефекти поверх контакту
    this.vfx = this.vfx.filter((v) => {
      const fi = Math.floor(v.t);
      this.drawVfxSprite(gx, v.key, fi, v.x - cam, gy - v.y, v.face, v.scale);
      v.t += v.fps / 60;
      return v.t < v.len;
    });
    if (fin && fin.front) fin.front(gx, cam);

    // частинки (спрямовані іскри-штрихи та м'який круглий пил)
    this.parts = this.parts.filter((p) => --p.life > 0);
    for (const p of this.parts) {
      p.x += p.vx; p.y += p.vy; p.vy -= p.g; if (p.y < 0 && p.g > 0) { p.y = 0; p.vy *= -0.4; }
      const px = p.x - cam, py = gy - p.y;
      gx.globalAlpha = p.life / p.max > 0.35 ? 0.92 : (p.life / p.max) * 1.4;
      if (p.streak) {
        gx.strokeStyle = p.color;
        gx.lineWidth = Math.max(0.7, p.s * 0.9);
        gx.lineCap = 'round';
        gx.beginPath(); gx.moveTo(px, py); gx.lineTo(px - p.vx * 1.9, py + p.vy * 1.9); gx.stroke();
      } else if (p.round) {
        gx.fillStyle = p.color;
        gx.beginPath(); gx.arc(px, py, Math.max(0.6, p.s * 0.65), 0, Math.PI * 2); gx.fill();
      } else {
        gx.fillStyle = p.color;
        gx.fillRect(Math.round(px), Math.round(py), p.s, p.s);
      }
    }
    gx.globalAlpha = 1;
    if (this.flash > 0) { gx.fillStyle = `rgba(255,255,255,${Math.min(0.65, this.flash * 0.16)})`; gx.fillRect(0, 0, VIEW_W, VIEW_H); this.flash -= 1; }

    if (S.ph === 'select') this.drawSelectSprites(g, S);

    // Динамічна камера (плавне наближення в ближньому бою, захватах, ультрі й фаталіті зі збереженням обох бійців)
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
          targetCamZoom = 1.18;
          focusY = Math.max(36, gy - Math.max(F[0].y, F[1].y) * 0.62 - 32);
        } else if (maxH < 32 && dist < 72) {
          targetCamZoom = 1.11;
        } else if (maxH < 44 && dist < 130) {
          targetCamZoom = 1.05;
        }
        // Гарантуємо, що обидва бійці + запас 46u з боків завжди поміщаються у кадрі
        const maxFit = (VIEW_W - 24) / Math.max(120, dist + 96);
        targetCamZoom = Math.max(1, Math.min(targetCamZoom, maxFit));
        focusX = Math.max(48, Math.min(VIEW_W - 48, midX));
        focusY = Math.max(40, Math.min(VIEW_H - 22, midY));
      }
    }
    this.camZoom = (this.camZoom ?? 1) + (targetCamZoom - (this.camZoom ?? 1)) * 0.08;

    // Композитинг: фон/тіні (low) -> back HD aura -> бійці -> VFX/flash (lowFx) -> front HD VFX/beams -> HUD
    const c = this.ctx;
    c.imageSmoothingEnabled = false;
    let ox = 0, oy = 0;
    if (this.shake > 0.3) { ox = Math.round((Math.random() - 0.5) * this.shake) * SCALE; oy = Math.round((Math.random() - 0.5) * this.shake) * SCALE; this.shake *= 0.82; } else this.shake = 0;
    if (this.zoom.hold > 0) this.zoom.hold--;
    else if (this.zoom.mag > 1.001) this.zoom.mag = 1 + (this.zoom.mag - 1) * 0.84;
    else this.zoom.mag = 1;
    const z = Math.max(this.zoom.mag, this.camZoom);
    const fxPt = this.zoom.mag >= this.camZoom ? this.zoom.x : focusX;
    const fyPt = this.zoom.mag >= this.camZoom ? this.zoom.y : focusY;
    const dw = VIEW_W * SCALE * z, dh = VIEW_H * SCALE * z;
    const zx = z > 1.001 ? Math.max(VIEW_W * SCALE - dw, Math.min(0, fxPt * SCALE * (1 - z))) : 0;
    const zy = z > 1.001 ? Math.max(VIEW_H * SCALE - dh, Math.min(0, fyPt * SCALE * (1 - z))) : 0;
    c.fillStyle = '#07060d'; c.fillRect(0, 0, this.cv.width, this.cv.height);
    c.drawImage(this.low, zx + ox, zy + oy, dw, dh);

    // Сліди ударів на бетоні, віддзеркалення в калюжах та освітлення поверхні від спецприйомів
    if (F && S.ph !== 'select') {
      c.save();
      c.scale(UI_SCALE, UI_SCALE);
      c.translate((zx + ox) / UI_SCALE, (zy + oy) / UI_SCALE);
      c.scale(z, z);
      this.drawSurfaceDecals(c, S, cam, gy);
      this.drawPuddleReflections(c, S, cam, gy, fin);
      this.drawGroundLightPools(c, S, cam, S.ph === 'finisher' || S.fin.done ? F.map((f) => f.x) : stagePositions(F), fin, gy);
      c.restore();
    }

    if (this.pendingHdBackFx.length) {
      c.save();
      c.scale(UI_SCALE, UI_SCALE);
      c.translate((zx + ox) / UI_SCALE, (zy + oy) / UI_SCALE);
      c.scale(z, z);
      for (const fx of this.pendingHdBackFx) this.drawHdFxItem(c, fx, cam, gy);
      c.restore();
    }

    if (this.pendingDrawFighters.length || this.pendingDrawSelect.length) {
      c.save();
      c.translate(zx + ox, zy + oy);
      c.scale(z, z);
      for (const item of [...this.pendingDrawFighters, ...this.pendingDrawSelect]) {
        if (item.type === 'hd') {
          if (item.rot) {
            c.save();
            c.translate(item.x, item.y);
            c.translate(0, -30 * SCALE);
            c.rotate(item.rot);
            c.translate(0, 30 * SCALE);
            drawHdFighter(c, item.atlas, item.id, 0, 0, item.face, item.scale, item.alt, item.post);
            c.restore();
          } else {
            drawHdFighter(c, item.atlas, item.id, item.x, item.y, item.face, item.scale, item.alt, item.post);
          }
        } else if (item.type === 'lbs-idle') {
          drawLbsIdleRig(c, item.rig, item.x, item.y, item.face, item.tick, item.alt, item.post);
        } else {
          c.save();
          c.imageSmoothingEnabled = false;
          c.translate((Math.round(item.x * DETAIL) / DETAIL) * SCALE, (Math.round(item.y * DETAIL) / DETAIL) * SCALE);
          if (item.rot) {
            c.translate(0, -30 * SCALE);
            c.rotate(item.rot);
            c.translate(0, 30 * SCALE);
          }
          const sx = item.sx ?? 1, sy = item.sy ?? 1;
          c.scale(item.face * item.scale * sx * (SCALE / DETAIL), item.scale * sy * (SCALE / DETAIL));
          c.drawImage(item.sp.c, -SPR_OX, -SPR_OY);
          c.restore();
        }
      }
      c.restore();
    }

    c.imageSmoothingEnabled = false;
    c.drawImage(this.lowFx, zx + ox, zy + oy, dw, dh);

    if (meta.showBoxes && F) {
      c.save();
      c.translate(zx + ox, zy + oy);
      c.scale(SCALE * z, SCALE * z);
      this.drawHitboxes(c, S, cam, gy);
      c.restore();
    }

    c.save();
    c.scale(UI_SCALE, UI_SCALE);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    if (this.pendingHdFx.length || transientHdFx.length || this.pendingHdBeams.length || (fin && fin.hd)) {
      c.save();
      c.translate((zx + ox) / UI_SCALE, (zy + oy) / UI_SCALE);
      c.scale(z, z);
      for (const fx of this.pendingHdFx) this.drawHdFxItem(c, fx, cam, gy);
      for (const fx of transientHdFx) this.drawHdFxItem(c, fx, cam, gy);
      for (const b of this.pendingHdBeams) this.drawDualHeatVision(c, b);
      if (fin && fin.hd) fin.hd(c, cam);
      c.restore();
    }
    this.pendingHdFx = this.pendingHdFx.filter((fx) => ++fx.t < fx.dur);
    if (S.ph === 'select') this.drawSelectHud(c, S, meta);
    else this.drawHud(c, S, meta);
    if (meta.score && meta.total) {
      const [superman, hancock] = meta.total;
      const [roomSuperman, roomHancock] = meta.score;
      const score = `Супермен ${superman} : ${hancock} Хенкок   ·   У кімнаті ${roomSuperman} : ${roomHancock}` +
        (meta.scorePending ? '   ·   очікує збереження' : '');
      this.text(c, score, 640, S.ph === 'select' ? 104 : 138, 19, '#ffe27a', 'center');
    }
    if (meta.waiting) this.text(c, 'Очікування суперника…', 640, 690, 26, '#ffe27a', 'center');
    c.restore();
  }

  // ---------- герой ----------
  drawFighter(g, S, f, cam, fin, worldX, gap, gy = FLOOR_Y, transientHdFx = []) {
    if (f.st === 'gone') return;
    const sp = this.spr[f.i], buf = sp.buf, alt = f.i === 1 && S.sel[0].c === S.sel[1].c;
    let pose, oy = 0, post = null;
    if (fin && fin.pose[f.i]) { pose = fin.pose[f.i].pose; oy = fin.pose[f.i].oy || 0; post = fin.pose[f.i].post; }
    else pose = fin ? fighterPose(f,this.time) : this.previous[f.i].pose;
    if (f.hidden) return;
    const atlasId = ROSTER[S.sel[f.i].c].atlas;
    const atlas = this.atlases[atlasId];
    const hdActive = isHdAtlas(atlasId) && !!atlas;
    const J = solve(pose, BODY[f.ch]);
    buf.clear();
    if (f.st === 'hit' && f.frozen) post = { tint: [[123,226,255], 0.30] };
    // Автоматичний вибух уламків льоду в момент розморожування
    if (this.prevFrozen[f.i] && !f.frozen) {
      this.pendingHdFx.push({ kind: 'ice_shards', x: worldX, y: f.y, t: 0, dur: 22 });
      for (let k = 0; k < 8; k++) this.spark(worldX, f.y + 28, k % 2 ? '#e6fbff' : '#7ce4ff', 2.4, 11);
    }
    this.prevFrozen[f.i] = !!f.frozen;
    // Динамічне освітлення персонажів від реальних джерел сцени (сонце, тепловий зір, крижаний подих)
    const op = S.F[1 - f.i];
    if (!post && !f.frozen && op) {
      const opLaser = (op.st === 'atk' && op.mv === 'z_spear' && op.t >= (op.ex ? 8 : 12) && op.t < 24)
        || (op.ch === 0 && op.st === 'grab_att' && op.t >= 29 && op.t <= 38)
        || (op.ch === 0 && op.st === 'ultra_att' && op.t >= 22 && op.t <= 42)
        || (op.ch === 2 && op.st === 'atk' && op.mv === 'sg_beam' && op.t >= 8 && op.t < 16)
        || (S.ph === 'finisher' && !S.fin.done && S.fin.by === op.i && op.ch === 0 && S.fin.variant === 0 && S.fin.t >= 55 && S.fin.t < 136)
        || (S.ph === 'finisher' && !S.fin.done && S.fin.by === op.i && op.ch === 2 && ((S.fin.variant === 0 && S.fin.t >= 42 && S.fin.t < 118) || (S.fin.variant === 2 && S.fin.t >= 64 && S.fin.t < 108)));
      const selfLaser = (f.st === 'atk' && f.mv === 'z_spear' && f.t >= (f.ex ? 8 : 12) && f.t < 24)
        || (f.ch === 0 && f.st === 'grab_att' && f.t >= 26 && f.t <= 38)
        || (f.ch === 0 && f.st === 'ultra_att' && f.t >= 22 && f.t <= 42)
        || (f.ch === 2 && f.st === 'atk' && f.mv === 'sg_beam' && f.t >= 8 && f.t < 16);
      const opFrost = (op.st === 'atk' && op.mv === 'z_frost' && op.t >= (op.ex ? 12 : 16) && op.t < 28)
        || (S.ph === 'finisher' && !S.fin.done && S.fin.by === op.i && op.ch === 0 && S.fin.variant === 1 && S.fin.t >= 38 && S.fin.t < 96);
      const opStorm = (op.ch === 3 && op.st === 'atk' && op.mv === 'm_bolt' && op.t >= 14 && op.t < 26)
        || (op.ch === 3 && op.st === 'ultra_att' && op.t >= 20 && op.t <= 48)
        || (S.ph === 'finisher' && !S.fin.done && S.fin.by === op.i && op.ch === 3 && S.fin.variant === 1 && S.fin.t >= 34 && S.fin.t < 108);
      const sunFin = S.ph === 'finisher' && !S.fin.done && S.F[S.fin.by]?.ch === 0 && S.fin.variant === 2 && S.fin.t >= 40 && S.fin.t < 112;
      if (opLaser || selfLaser) post = { tint: [[255, 68, 72], opLaser ? 0.22 : 0.14] };
      else if (opFrost) post = { tint: [[132, 228, 255], 0.20] };
      else if (opStorm) post = { tint: [[124, 212, 255], 0.22] };
      else if (sunFin) post = { tint: [[255, 220, 118], 0.22] };
      else if (S.arena === 0 && !hdActive) post = { tint: [[255, 206, 138], 0.08] };
    }
    // Окремий незалежний таймер фази кожного бійця (не синхронізований між героями, завмирає на hitstop)
    if (!f.stop || sp.clothTick == null) {
      if (sp.lastStepTime !== this.time) {
        const dt = sp.lastStepTime == null ? 1 : Math.min(4, Math.max(0, this.time - sp.lastStepTime));
        this.idlePhase[f.i] = (this.idlePhase[f.i] || 0) + dt;
        sp.lastStepTime = this.time;
      }
      sp.clothTick = this.idlePhase[f.i];
    }
    let hdPost = post ? { ...post } : null;
    if (f.stop > 0 && (f.st === 'hit' || f.st === 'air_hit' || f.st === 'dizzy') && f.stop % 2) hdPost = { ...(hdPost || {}), tint: hdPost?.tint || [[255, 244, 212], 0.24] };
    if (atlasId === 'supergirl-2026' || atlasId === 'mary-embrey') {
      const isMary = atlasId === 'mary-embrey';
      // Західне контрове світло на даху + контурні HD-аури (без плаского миготіння tint!)
      if (S.arena === 0 && !f.ex && f.st !== 'drive' && f.st !== 'ultra_att' && !fin) {
        this.pendingHdBackFx.push({ kind: 'aura', x: worldX - f.face * 4, y: f.y + 34, ry: 96, inner: 'rgba(255, 206, 128, 0.14)', mid: 'rgba(255, 168, 92, 0.06)', ring: 'rgba(255, 210, 140, 0)', t: 0, dur: 1 });
      }
      if (f.st === 'atk' && f.ex) {
        this.pendingHdBackFx.push({ kind: 'aura', x: worldX, y: f.y + 30, rx: 78, ry: 128, inner: 'rgba(255, 224, 92, 0.36)', mid: 'rgba(255, 190, 48, 0.14)', ring: 'rgba(255, 232, 128, 0.52)', t: 0, dur: 1 });
      } else if (f.st === 'drive') {
        const isP2 = !!f.i;
        this.pendingHdBackFx.push({ kind: 'aura', x: worldX, y: f.y + 30, rx: 84, ry: 130, inner: isP2 ? 'rgba(255, 42, 122, 0.32)' : 'rgba(0, 229, 255, 0.32)', mid: isP2 ? 'rgba(255, 42, 122, 0.12)' : 'rgba(0, 229, 255, 0.12)', ring: isP2 ? 'rgba(255, 90, 150, 0.5)' : 'rgba(110, 240, 255, 0.5)', t: 0, dur: 1 });
      } else if (f.st === 'ultra_try' || f.st === 'ultra_att') {
        if (isMary) {
          this.pendingHdBackFx.push({ kind: 'aura', x: worldX, y: f.y + 34, rx: 98, ry: 148, inner: 'rgba(130, 216, 255, 0.44)', mid: 'rgba(92, 148, 255, 0.18)', ring: 'rgba(202, 242, 255, 0.62)', t: 0, dur: 1 });
        } else {
          this.pendingHdBackFx.push({ kind: 'aura', x: worldX, y: f.y + 34, rx: 98, ry: 148, inner: 'rgba(255, 224, 96, 0.48)', mid: 'rgba(255, 140, 48, 0.20)', ring: 'rgba(255, 240, 152, 0.64)', t: 0, dur: 1 });
          if (f.st === 'ultra_att' && f.t >= 18 && f.t <= 48 && f.t % 4 === 0) {
            this.pendingHdFx.push({ kind: 'hd_solar_flare', x: worldX, y: f.y + 36, r: 165, rays: 12, seed: f.t, t: 0, dur: 12 });
          }
        }
      } else if (isMary && f.st === 'atk' && f.mv === 'm_parry' && f.t >= 3 && f.t <= 23) {
        this.pendingHdBackFx.push({ kind: 'aura', x: worldX, y: f.y + 30, rx: 82, ry: 128, inner: 'rgba(255, 224, 102, 0.36)', mid: 'rgba(255, 186, 62, 0.16)', ring: 'rgba(255, 238, 148, 0.68)', t: 0, dur: 1 });
      }
    } else {
      if (f.st === 'atk' && f.ex && this.time % 4 < 2) hdPost = { ...(hdPost || {}), tint: [[255, 224, 92], 0.34] };
      if (f.st === 'drive') hdPost = { ...(hdPost || {}), tint: [f.i ? [255, 42, 122] : [0, 229, 255], this.time % 4 < 2 ? 0.44 : 0.24] };
      if (f.st === 'ultra_try' || f.st === 'ultra_att') hdPost = { ...(hdPost || {}), tint: [[255, 232, 140], this.time % 4 < 2 ? 0.38 : 0.18] };
      if (f.st === 'atk' && f.mv === 'm_parry' && f.t >= 3 && f.t <= 23 && this.time % 3 < 2) hdPost = { ...(hdPost || {}), tint: [[255, 224, 110], 0.34] };
      if (f.st === 'atk' && f.armorUsed === false && CHARS[f.ch].moves[f.mv].armor && f.t >= CHARS[f.ch].moves[f.mv].armor[0] && f.t < CHARS[f.ch].moves[f.mv].armor[1] && this.time % 4 < 2) hdPost = { ...(hdPost || {}), tint: [[143, 244, 255], 0.35] };
    }

    const frame = fin?.pose[f.i];
    const x = worldX - cam + (frame?.ox || 0);
    const y = gy - this.fighterHeight(S, f) - oy;
    const prevSt = this.previous[f.i];
    const smBrake = this.walkTrack[f.i]?.brake || 0;
    const idleRig = this.idleRigs[atlasId];
    const lbsIdleActive = !!idleRig
      && f.st === 'stand'
      && !fin
      && !(prevSt?.landed && f.t < 5)
      && !((atlasId === 'superman-2025' || atlasId === 'hancock-street' || atlasId === 'supergirl-2026' || atlasId === 'mary-embrey') && smBrake > 4 && f.t < 7)
      && !hdPost?.sil
      && !(hdPost?.dissolve > 0);
    const hkGrabFlight = f.st === 'grab_vic' && op && op.ch === 1 && op.st === 'grab_att' && op.t >= 15 && op.t <= 135;
    const hkGrabFrame = hkGrabFlight ? (f.ch === 1 ? 70 : 27) : null;
    if (lbsIdleActive) {
      // Безшовний 432×432 HD LBS-ріг спокійної стійки для всіх 4 героїв (0 швів, 0 px ковзання стоп, некратні цикли).
      // При будь-якому переході (удар/блок/крок/стрибок/приземлення) переривається на 0-му кадрі на базовий атлас.
      const { visLift, recoilX } = fighterVisualTransform(atlasId, f, S.F[1 - f.i], worldX, prevSt, smBrake);
      if (atlasId === 'superman-2025' && S.arena === 0 && !f.ex && f.st !== 'drive' && f.st !== 'ultra_att') {
        this.pendingHdBackFx.push({ kind: 'aura', x: worldX - f.face * 4, y: f.y + 34, ry: 96, inner: 'rgba(255, 206, 128, 0.14)', mid: 'rgba(255, 168, 92, 0.06)', ring: 'rgba(255, 210, 140, 0)', t: 0, dur: 1 });
      }
      const yOff = idleRig.cfg.yOffset || 0;
      this.pendingDrawFighters.push({
        type: 'lbs-idle',
        rig: idleRig,
        x: hdActive ? x * SCALE : (Math.round((x + recoilX) * DETAIL) / DETAIL) * SCALE,
        y: hdActive ? y * SCALE : (Math.round((y - visLift) * DETAIL) / DETAIL) * SCALE + yOff,
        face: f.face,
        tick: sp.clothTick,
        alt,
        post: hdPost,
      });
    } else if (hdActive) {
      const braking = f.st === 'stand' && smBrake > 4;
      const id = hkGrabFrame ?? frame?.atlasFrame ?? (atlasId === 'supergirl-2026'
        ? supergirl2026Frame(f, sp.clothTick, this.previous[f.i]?.landed, S.fin?.variant || 0, braking)
        : maryEmbreyFrame(f, sp.clothTick, this.previous[f.i]?.landed, S.fin?.variant || 0, braking));
      const { rot: hdRot, visLift: hdLift, recoilX: hdRecoil } = fighterVisualTransform(atlasId, f, S.F[1 - f.i], worldX, prevSt, smBrake);
      this.pendingDrawFighters.push({
        type: 'hd', atlas, id, x: (x + hdRecoil) * SCALE, y: (y - hdLift) * SCALE, face: f.face, scale: frame?.scale || 1, alt, post: hdPost, rot: hdRot,
      });
    } else {
      const useFrame = hkGrabFrame ?? frame?.atlasFrame;
      if (atlasId === 'hancock-street' && atlas) {
        const braking = f.st === 'stand' && smBrake > 4;
        drawStreetHancock(buf, atlas, f, pose, sp.clothTick, alt, gap, this.previous[f.i]?.landed, useFrame, S.fin?.variant || 0, braking);
      } else if (atlasId === 'superman-2025' && atlas) {
        const braking = f.st === 'stand' && smBrake > 4;
        drawSuperman2025(buf, atlas, f, pose, sp.clothTick, alt, gap, S.fin?.variant || 0, prevSt?.landed, useFrame, braking);
      } else drawChar(buf, f.ch, J, alt, sp.clothTick, f);
      if (post) {
        if (post.tint) buf.tint(post.tint[0], post.tint[1]);
        if (post.sil) buf.silhouette(post.sil);
        if (post.dissolve) buf.dissolve(post.dissolve, post.fromTop);
      }
      // спалах білим на кадрах hitstop для того, хто отримав удар + контурна аура для EX/Ultra/Drive у superman-2025
      if (f.stop > 0 && (f.st === 'hit' || f.st === 'air_hit' || f.st === 'dizzy') && f.stop % 2) buf.tint([255, 244, 212], 0.20);
      if (atlasId === 'superman-2025' || atlasId === 'hancock-street') {
        if (f.st === 'atk' && f.ex) {
          this.pendingHdBackFx.push({ kind: 'aura', x: worldX, y: f.y + 30, rx: 78, ry: 128, inner: 'rgba(255, 224, 92, 0.36)', mid: 'rgba(255, 190, 48, 0.14)', ring: 'rgba(255, 232, 128, 0.52)', t: 0, dur: 1 });
        } else if (f.st === 'drive') {
          const isP2 = !!f.i;
          this.pendingHdBackFx.push({ kind: 'aura', x: worldX, y: f.y + 30, rx: 84, ry: 130, inner: isP2 ? 'rgba(255, 42, 122, 0.32)' : 'rgba(0, 229, 255, 0.32)', mid: isP2 ? 'rgba(255, 42, 122, 0.12)' : 'rgba(0, 229, 255, 0.12)', ring: isP2 ? 'rgba(255, 90, 150, 0.5)' : 'rgba(110, 240, 255, 0.5)', t: 0, dur: 1 });
        } else if (f.st === 'ultra_try' || f.st === 'ultra_att') {
          this.pendingHdBackFx.push({ kind: 'aura', x: worldX, y: f.y + 32, rx: 92, ry: 140, inner: 'rgba(255, 220, 110, 0.42)', mid: 'rgba(255, 110, 72, 0.16)', ring: 'rgba(255, 232, 130, 0.58)', t: 0, dur: 1 });
        } else if (f.st === 'atk' && f.armorUsed === false && CHARS[f.ch].moves[f.mv].armor && f.t >= CHARS[f.ch].moves[f.mv].armor[0] && f.t < CHARS[f.ch].moves[f.mv].armor[1]) {
          this.pendingHdBackFx.push({ kind: 'aura', x: worldX, y: f.y + 30, rx: 82, ry: 124, inner: 'rgba(128, 234, 255, 0.34)', mid: 'rgba(84, 188, 255, 0.14)', ring: 'rgba(198, 246, 255, 0.62)', t: 0, dur: 1 });
        }
      } else {
        if (f.st === 'atk' && f.ex && this.time % 4 < 2) buf.tint([255, 224, 92], 0.34);
        if (f.st === 'drive') buf.tint(f.i ? [255, 42, 122] : [0, 229, 255], this.time % 4 < 2 ? 0.44 : 0.24);
        if (f.st === 'ultra_try' || f.st === 'ultra_att') buf.tint([255, 232, 140], this.time % 4 < 2 ? 0.38 : 0.18);
      }
      if (f.st === 'atk' && f.mv === 'm_parry' && f.t >= 3 && f.t <= 23 && this.time % 3 < 2) buf.tint([255, 224, 110], 0.34);
      if (atlasId !== 'superman-2025' && atlasId !== 'hancock-street' && f.st === 'atk' && f.armorUsed === false && CHARS[f.ch].moves[f.mv].armor && f.t >= CHARS[f.ch].moves[f.mv].armor[0] && f.t < CHARS[f.ch].moves[f.mv].armor[1] && this.time % 4 < 2) buf.tint([143, 244, 255], 0.35);
      sp.img.data.set(buf.d); sp.x.putImageData(sp.img, 0, 0);
    }
    if (f.st === 'drive' && f.t < 20) {
      g.save();
      const baseCol = f.i ? 'rgba(255, 42, 122, 0.78)' : 'rgba(0, 229, 255, 0.78)';
      const r0 = 11 + f.t * 1.45;
      const segs = [[-0.52, 0.24, 0.88, 2.8], [-0.18, 0.32, 1.08, 1.8], [0.22, 0.26, 0.94, 2.4]];
      g.lineCap = 'round';
      for (const [off, span, rm, lw] of segs) {
        g.strokeStyle = baseCol;
        g.lineWidth = lw * (1 - f.t / 24);
        const a0 = f.face > 0 ? off : Math.PI - off - span;
        g.beginPath();
        g.arc(x + f.face * 5, y - 30, r0 * rm, a0, a0 + span);
        g.stroke();
      }
      g.restore();
    }
    if (f.st === 'atk' && f.mv === 'm_parry' && f.t >= 3 && f.t <= 23) {
      g.save();
      g.strokeStyle = 'rgba(255, 224, 102, 0.85)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(x + f.face * 3, y - 30, 14 + Math.sin(this.time * 0.45) * 1.5, -Math.PI * 0.65, Math.PI * 0.65, f.face < 0);
      g.stroke();
      g.restore();
    }
    if (!hdActive && !lbsIdleActive) {
      const { rot, visLift, sx, sy, recoilX } = fighterVisualTransform(atlasId, f, S.F[1 - f.i], worldX, prevSt, smBrake);
      // Тепле західне контрове світло позаду плечей (для арени даху — тепер і для Хенкока!)
      if ((atlasId === 'superman-2025' || atlasId === 'hancock-street') && S.arena === 0 && !f.ex && f.st !== 'drive' && f.st !== 'ultra_att') {
        this.pendingHdBackFx.push({ kind: 'aura', x: worldX - f.face * 4, y: f.y + 34, ry: 96, inner: 'rgba(255, 206, 128, 0.14)', mid: 'rgba(255, 168, 92, 0.06)', ring: 'rgba(255, 210, 140, 0)', t: 0, dur: 1 });
      }
      // Пульсуючий приціл на бетоні й вертикальний потік під час 2-секундного захвату Хенкока
      if (f.ch === 1 && f.st === 'grab_att' && f.t >= 15 && f.t <= 135) {
        const op = S.F[1 - f.i];
        const lx = op ? op.x : worldX + f.face * 34;
        if (f.t >= 15 && f.t <= 34) {
          transientHdFx.push({ kind: 'zenith_column', x: lx, y: Math.min(180, (op?.y || 0)), h: 90, w: 22, t: 0, dur: 1 });
        }
        if (f.t >= 30 && f.t <= 135) {
          const shrink = f.t >= 119 ? Math.max(0.18, 1 - (f.t - 119) / 16) : 1;
          transientHdFx.push({ kind: 'hd_drop_telegraph', x: lx, y: 0, r: 28, shrink, t: 0, dur: 1 });
        }
        if (f.t >= 120 && f.t <= 135 && op) {
          transientHdFx.push({ kind: 'zenith_column', x: lx, y: op.y + 12, h: 96, w: 26, t: 0, dur: 1 });
        }
      }
      this.pendingDrawFighters.push({ type: 'low', sp, x: x + recoilX, y: y - visLift, face: f.face, scale: frame?.scale || 1, rot, sx, sy });
    }
    if (f.st === 'hit' && f.frozen) {
      // Багатогранна крижана оболонка з легкими тріщинами точно по корпусу Хенкока у позі hit_recoil (-9.5u)
      transientHdFx.push({ kind: 'ice_shell', x: worldX, y: f.y, offX: -f.face * 9.5, crack: 0.25 + (f.stun < 12 ? (12 - f.stun) * 0.05 : 0), t: 0, dur: 1 });
    }
    if (f.st === 'atk' && f.mv === 'z_frost') {
      const fStart = f.ex ? 12 : 16;
      if (f.t >= fStart && f.t < fStart + 11) {
        if (atlasId === 'superman-2025') {
          transientHdFx.push({ kind: 'frost_cone', x: worldX + f.face * 3.45, y: f.y + 46.55, dir: f.face, ex: !!f.ex, seed: f.t, t: 0, dur: 1 });
        } else {
          const [mouthX, mouthY] = [J.head[0] + 4, J.head[1] - 2];
          const mx = x + f.face * mouthX, my = y - mouthY;
          const fi = Math.floor(((f.t - fStart) * 0.8)) % 8;
          this.drawVfxSprite(g, 'frost_breath', fi, mx, my, f.face, f.ex ? 0.56 : 0.48);
        }
      }
    }
    if ((f.st === 'grab_att' && f.t >= 26 && f.t <= 38 || f.st === 'ultra_att' && f.t >= 22 && f.t <= 42) && atlasId === 'superman-2025') {
      const sx = Math.round(x * DETAIL) / DETAIL, sy = Math.round(y * DETAIL) / DETAIL;
      const isUltra = f.st === 'ultra_att';
      const op = S.F[1 - f.i];
      if (!isUltra) {
        // Повітряний захват #74/#75: координати зіниць із єдиної таблиці SM25_EYES -> верх грудей Хенкока #68 v2
        const isCharging = f.t < 29;
        const eyes = isCharging ? SM25_EYES[74] : SM25_EYES[75];
        const targetX = op ? (op.x - cam + op.face * 3.5) : (sx + f.face * 24);
        const targetY = op ? (gy - op.y - 47) : (sy - eyes.y);
        this.pendingHdBeams.push({
          xL: sx + f.face * eyes.xL, yL: sy - eyes.y,
          xR: sx + f.face * eyes.xR, yR: sy - eyes.y,
          tx: isCharging ? null : targetX, ty: isCharging ? null : targetY,
          fade: isCharging ? 0.65 + (f.t - 26) * 0.12 : 1,
          pulse: isCharging ? 0.72 : 1.02 + 0.08 * Math.sin(this.time * 0.7),
          eyeScale: isCharging ? 0.85 + (f.t - 26) * 0.09 : 1.04,
          hit: !isCharging, t: this.time,
        });
      } else {
        // Ультра-атака: єдина таблиця SM25_EYES[60]
        const eyes = SM25_EYES[60];
        const targetX = op ? (op.x - cam - op.face * 4.5) : (sx + f.face * 20);
        const targetY = op ? (gy - op.y - 40) : (sy - 62);
        this.pendingHdBeams.push({
          xL: sx + f.face * eyes.xL, yL: sy - eyes.y,
          xR: sx + f.face * eyes.xR, yR: sy - eyes.y,
          tx: targetX, ty: targetY,
          fade: 1, pulse: 1.04, eyeScale: 1.12, hit: true, t: this.time,
        });
      }
    }
    if (f.st === 'atk' && f.mv === 'z_spear' && f.t >= 10 && f.t < 20) {
      if (atlasId === 'superman-2025') {
        const sx = Math.round(x * DETAIL) / DETAIL, sy = Math.round(y * DETAIL) / DETAIL;
        if (f.t < 13) {
          this.pendingHdBeams.push({
            xL: sx + f.face * 1.15, yL: sy - 51.4,
            xR: sx + f.face * 2.88, yR: sy - 51.4,
            eyeScale: 0.88 + (f.t - 10) * 0.1,
            fade: 1,
          });
        }
        return [sx + f.face * 2.0, sy - 51.4];
      }
      const [eyeX, eyeY] = [J.head[0] + 3, J.head[1]];
      g.fillStyle = '#fff1d6';
      g.fillRect(x + f.face * eyeX - 1, y - eyeY - 1, 2, 2);
      return [x + f.face * eyeX, y - eyeY];
    }
  }

  fighterHeight(S, f) {
    return f.y;
  }

  blit(g, sp, x, y, face, size) {
    g.save();
    g.translate(Math.round(x * DETAIL) / DETAIL, Math.round(y * DETAIL) / DETAIL);
    g.scale(face * size / DETAIL, size / DETAIL);
    g.drawImage(sp.c, -SPR_OX, -SPR_OY);
    g.restore();
  }

  // Дві смуги жару з піксельним білим ядром.
  heat(g, x, y, tx, ty, power) {
    const n = Math.max(1, Math.ceil(Math.hypot(tx-x,ty-y)));
    for (const [size,color] of [[3,'#ff173429'],[2,'#ed1336'],[1,'#ff884f'],[.5,'#fff7bc']]) {
      g.fillStyle = color;
      for (let i=0; i<=n; i++) {
        const k=i/n, r=size*power*(.35+.65*k);
        g.fillRect(Math.round(x+(tx-x)*k)-r,Math.round(y+(ty-y)*k)-r,2*r,2*r);
      }
    }
  }

  ring(g,x,y,r,aspect=1) {
    for (let i=0;i<88;i++) {
      const t = i*Math.PI/44;
      g.fillStyle = i%5 ? '#ffebc1cc' : '#ffffff';
      g.fillRect(Math.round(x+r*Math.cos(t)),Math.round(y+r*aspect*Math.sin(t)),2,1);
    }
  }

  drawProj(g,p,cam,heatOrigin,gy = FLOOR_Y, arena = 0) {
    const x = Math.round(p.x-cam), d = Math.sign(p.vx);
    if (p.k === 'heat') {
      const y = gy - p.y;
      const [startX, startY] = heatOrigin ?? [x - d * Math.min(38, 6 + 4 * p.t), y];
      this.heat(g, startX, startY, x + d * 7, y, 1);
      g.fillStyle = '#fff9da'; g.fillRect(x + d * 5 - 1, y - 3, 2, 6);
    } else if (p.k === 'wind') {
      // Гладкий HD-вихор «Ураганного подиху» замість піксельних конфеті storm_vortex!
      this.pendingHdFx.push({ kind: 'hd_wind_funnel', x: p.x, y: p.y - 20, dir: d, scale: 0.72, h: 102, wTop: 44, wBot: 13, age: p.t, t: 0, dur: 1 });
    } else if (p.k === 'pull') {
      // Гладкий HD-втягуючий вихор «Вихор тиску» замість піксельних thunderclap + fillRect!
      this.pendingHdFx.push({ kind: 'hd_pull_vortex', x: p.x, y: p.y, dir: -d, age: p.t, t: 0, dur: 1 });
    } else {
      // Стильний HD проджектайл розлому бетону («Розлом» h_bolt) — замість піксельного fillRect-парканчика!
      this.pendingHdFx.push({ kind: 'hd_quake_spike', x: p.x, y: 0, dir: d, age: p.t, arena, t: 0, dur: 1 });
      if (p.t % 2 === 0) this.dust(p.x, 2);
    }
  }

  drawBeams(S, g, cam, pos, heatOrigins, gy = FLOOR_Y) {
    for (const f of S.F) {
      if (f.st !== 'atk' || f.mv !== 'z_spear') continue;
      const m = CHARS[f.ch].moves[f.mv], su = f.ex ? Math.max(4, m.su - 4) : m.su, age = f.t - su;
      if (age < 0 || age >= m.ac) continue;
      const [sx, sy] = heatOrigins[f.i] ?? [pos[f.i] - cam + f.face * 2.4, gy - this.fighterHeight(S, f) - 52];
      const op = S.F[1 - f.i];
      const isSm25 = ROSTER[S.sel[f.i].c].atlas === 'superman-2025';
      const ht = heatVisionTarget(f, op, pos, isSm25);
      const endX = ht.endX - cam;
      if (isSm25) {
        const fx = Math.round((pos[f.i] - cam) * DETAIL) / DETAIL;
        const fy = Math.round((gy - ht.targetY) * DETAIL) / DETAIL;
        const eyes = SM25_EYES[44];
        this.pendingHdBeams.push({
          xL: fx + f.face * eyes.xL, yL: fy,
          xR: fx + f.face * eyes.xR, yR: fy,
          tx: endX, ty: fy,
          fade: 1,
          pulse: (f.ex ? 1.18 : 0.90) + 0.10 * Math.sin(age * 0.9),
          eyeScale: f.ex ? 1.18 : 1.0,
          hit: ht.hitTarget,
          t: this.time,
        });
      } else {
        this.heat(g, sx, sy, endX, sy, 1.35);
      }
      if (ht.hitTarget && age % 2 === 0) {
        for (let i = 0; i < 2; i++) this.dirSpark(ht.endX, ht.targetY, f.face, i % 2 ? '#ff3a4a' : '#fff49d', 2.2, 8);
      }
    }
  }

  moveFx(S,g,cam,pos,gy = FLOOR_Y, transientHdFx = []) {
    for (const f of S.F) {
      if (f.st !== 'atk') continue;
      const m=CHARS[f.ch].moves[f.mv], age=f.t-m.su;
      const x=pos[f.i]-cam, y=gy-this.fighterHeight(S,f);
      const isSm25 = ROSTER[S.sel[f.i].c]?.atlas === 'superman-2025';
      if (f.hidden) {
        const targetX = pos[1-f.i];
        const shrink = Math.max(0.22, 1 - (f.t - 8) / 15);
        transientHdFx.push({ kind: 'hd_drop_telegraph', x: targetX, y: 0, r: 28, shrink, t: 0, dur: 1 });
        transientHdFx.push({ kind: 'zenith_column', x: targetX, y: Math.max(0, 120 - (f.t - 8) * 9), h: 52, w: 18, t: 0, dur: 1 });
        if (f.t === 8) {
          this.pendingHdFx.push({ kind: 'shockwave', x: pos[f.i], y: 0, t: 0, dur: 14, col: '#f2e0c8', r: 30 });
          this.dust(pos[f.i], 6);
        }
        continue;
      }
      if (age<0 || age>=m.ac || f.rt>=0) continue;
      switch (m.a) {
        case 'ram': case 'comet': case 'hover': case 'crossup':
          if (isSm25 && m.a === 'comet') {
            const vic = S.F[1 - f.i];
            const xf = fighterVisualTransform('superman-2025', f, vic, pos[f.i], this.previous[f.i], 0);
            transientHdFx.push({ kind: 'mach_cone', x: pos[f.i] + f.face * 8, y: f.y + 34 + xf.visLift, dir: f.face, ang: xf.rot, ex: !!f.ex, seed: age, t: 0, dur: 1 });
          } else if (m.a === 'hover') {
            // Антигравітаційні кільця під чоботами (замість ліній поперек спідниці!)
            transientHdFx.push({ kind: 'hd_drop_telegraph', x: pos[f.i], y: Math.max(0, f.y - 4), r: 18, shrink: 0.72 + (age % 6) * 0.06, col: 'rgba(182, 234, 255, 0.65)', t: 0, dur: 1 });
            if (age % 3 === 0) this.dust(pos[f.i], 1);
          } else if (m.a === 'crossup') {
            transientHdFx.push({ kind: 'hd_warp_streak', x: pos[f.i], y: f.y + 28, dir: f.face, t: 0, dur: 1 });
          } else {
            // Гладкий HD конус тиску замість піксельних 3 силуетів haste_trail!
            transientHdFx.push({
              kind: 'hd_ram_cone',
              x: pos[f.i] + f.face * 6,
              y: f.y + 30,
              dir: f.face,
              col: m.a === 'ram' ? 'rgba(128, 224, 255, 0.56)' : 'rgba(255, 232, 168, 0.52)',
              t: 0, dur: 1,
            });
          }
          if (m.a === 'ram') this.dust(pos[f.i], 1);
          if (m.a === 'crossup' && age === 0) this.pendingHdFx.push({ kind: 'shockwave', x: pos[f.i], y: f.y + 30, t: 0, dur: 12, col: '#ffe27a', r: 24 });
          break;
        case 'burst': case 'flare':
          if (m.a === 'flare') {
            // Радіальний «Сонячний спалах» від грудей і піднятих рук (#48) замість овалів на колінах!
            if (age === 0) this.pendingHdFx.push({ kind: 'hd_solar_flare', x: pos[f.i], y: f.y + 34, r: 175, rays: 12, seed: 1, t: 0, dur: 18 });
            if (age % 2 === 0) this.spark(pos[f.i] + (age % 4 ? 14 : -14), f.y + 28, '#ffe89c', 2.8, 10);
          } else {
            if (age === 0) this.pendingHdFx.push({ kind: 'hd_quake_burst', x: pos[f.i], y: 0, r: 54, col: 'rgba(155, 228, 255, 0.90)', t: 0, dur: 16 });
            if (age % 2 === 0) this.spark(pos[f.i] + (age % 4 ? 16 : -16), 8, '#a8ecff', 2.8, 10);
          }
          break;
        case 'airbeam': {
          // Гладкий подвійний HD-лазер строго з зіниць SG26_EYES[44] (замість сходинкового this.heat із грудей!)
          const eyes = f.ch === 2 ? SG26_EYES[44] : { xL: 2.0, xR: 3.8, y: 48.0 };
          const sx = pos[f.i] - cam;
          const sy = gy - f.y;
          const op = S.F[1 - f.i];
          const hitOp = op && Math.abs(op.x - pos[f.i]) < 110 && Math.sign(op.x - pos[f.i]) === f.face;
          const tx = hitOp ? (op.x - cam) : (sx + f.face * 56);
          const ty = hitOp ? (gy - op.y - 30) : (gy - 1);
          this.pendingHdBeams.push({
            xL: sx + f.face * eyes.xL, yL: sy - eyes.y,
            xR: sx + f.face * eyes.xR, yR: sy - eyes.y,
            tx, ty, fade: 1, pulse: 1.05, hit: true, t: age,
          });
          if (age % 2 === 0) this.spark(hitOp ? op.x : pos[f.i] + f.face * 56, hitOp ? op.y + 30 : 2, '#ff6868', 2.4, 8);
          break;
        }
        case 'wind':
          if (age === 0) {
            const mp = f.ch === 2 ? SG26_MOUTH[45] : { x: 6, y: 44 };
            this.pendingHdFx.push({ kind: 'hd_wind_funnel', x: pos[f.i] + f.face * (mp.x + 12), y: f.y + mp.y - 18, dir: f.face, scale: 0.62, h: 82, wTop: 34, wBot: 10, age: 0, t: 0, dur: 14 });
          }
          break;
        case 'wall':
          if (age === 0) this.pendingHdFx.push({ kind: 'shockwave', x: pos[f.i] + f.face * 14, y: 0, t: 0, dur: 14, col: '#f4dcc0', r: 28 });
          this.dust(pos[f.i], 2);
          break;
        case 'stormbolt': {
          const bx = pos[f.i] + f.face * 50;
          if (age === 0) {
            this.pendingHdFx.push({ kind: 'hd_storm_cloud', x: bx, y: 112, scale: 0.92, seed: this.time, t: 0, dur: 28 });
            this.pendingHdFx.push({ kind: 'hd_lightning_bolt', x: bx, y: 0, h: 112, scale: 0.90, seed: this.time, t: 0, dur: 18 });
            this.pendingHdFx.push({ kind: 'shockwave', x: bx, y: 0, t: 0, dur: 16, col: '#b8f2ff', r: 34 });
          }
          if (age % 2 === 0) this.spark(bx, 18, '#a4e8ff', 2.8, 10);
          break;
        }
        case 'pull':
          if (age === 0) this.pendingHdFx.push({ kind: 'shockwave', x: pos[f.i] + f.face * 14, y: 28, t: 0, dur: 12, col: '#9ee8ff', r: 22 });
          break;
        case 'slam':
          if (age === 0) this.pendingHdFx.push({ kind: 'shockwave', x: pos[f.i] + f.face * 15, y: 0, t: 0, dur: 16, col: '#f4dcc0', r: 30 });
          this.dust(pos[f.i] + f.face * 15, 10);
          break;
        case 'drop': case 'dive': case 'zenith':
          if (m.a === 'dive') {
            transientHdFx.push({ kind: 'mach_cone', x: pos[f.i] + f.face * 6, y: f.y + 18, dir: f.face, ang: f.face * 0.68, ex: !!f.ex, seed: age, t: 0, dur: 1 });
          } else if (isSm25 && m.a === 'zenith') {
            if (age === 0) this.pendingHdFx.push({ kind: 'shockwave', x: pos[f.i], y: 0, t: 0, dur: 16, col: f.ex ? '#ffe066' : '#e8f4ff', r: 34 });
            transientHdFx.push({ kind: 'zenith_column', x: pos[f.i], y: f.y, h: 64, w: 22, t: 0, dur: 1 });
          } else {
            if (m.a === 'zenith' && age === 0) this.pendingHdFx.push({ kind: 'shockwave', x: pos[f.i], y: 0, t: 0, dur: 14, col: '#f2e0c8', r: 30 });
            transientHdFx.push({ kind: 'zenith_column', x: pos[f.i], y: f.y + 16, h: 68, w: 22, t: 0, dur: 1 });
          }
          break;
      }
    }
  }

  // Бойове інтро перед «РАУНД 1»: приземлення Супермена й розминка Хенкока без втручання в симуляцію.
  introState(S) {
    const t = S.pt, Z = POSES;
    const pose = [null, null];
    for (const f of S.F) {
      if (f.ch === 0 || f.ch === 2) {
        if (t < 24) pose[f.i] = { pose: Z.jump, oy: Math.round((1 - ease(t / 24)) * 76), atlasFrame: t < 18 ? 22 : 21 };
        else if (t < 34) pose[f.i] = { pose: Z.land, atlasFrame: 23 };
        else if (t < 64) pose[f.i] = { pose: Z.sun, atlasFrame: 35 };
        else if (t < 76) pose[f.i] = { pose: Z.stand, atlasFrame: 14 };
      } else {
        if (t < 46) pose[f.i] = { pose: Z.stormWin, atlasFrame: 59 };
        else if (t < 56) pose[f.i] = { pose: Z.crouch, atlasFrame: 17 };
        else if (t < 72) pose[f.i] = { pose: Z.stand, atlasFrame: 14 };
      }
    }
    return { pose, dark: 0 };
  }

  // Постановка змінює тільки координати рендера. Стан бою спільний для обох клієнтів.
  finisherState(S, gy = FLOOR_Y) {
    const w = S.fin.by, a = S.F[w], d = S.F[1 - w], t = S.fin.t, Z = POSES;
    const st = { pose: [null, null], dark: 0 };
    if (S.fin.done) {
      // Безшовно фіксуємо фінальну позицію та 3 унікальні переможні пози Супермена (#61/#62/#63) після фаталіті!
      const finalOx = a.ch === 1 && S.fin.variant === 0 ? d.x - a.x - 18 * a.face
        : a.ch === 1 && S.fin.variant === 1 ? d.x - a.x - 22 * a.face
        : 0;
      const finalAtlasFrame = a.ch === 0 ? (61 + (S.fin.variant || 0))
        : a.ch === 1 ? ([78, 79, 80][S.fin.variant || 0] ?? 78)
        : a.ch === 2 ? ([62, 63, 64][S.fin.variant || 0] ?? 62)
        : ([62, 63, 64][S.fin.variant || 0] ?? 62);
      st.pose[w] = { pose: (a.ch === 1 || a.ch === 3) ? Z.stormWin : Z.sun, ox: finalOx, atlasFrame: finalAtlasFrame };
      if (a.ch === 0) {
        const v = S.fin.variant || 0;
        st.hd = (c, cam) => {
          const S4 = 4;
          const dx = (d.x - cam) * S4, dy = gy * S4;
          c.save();
          if (v === 0) {
            // «Червоне сонце»: теплий попіл і тліючі вуглинки + ледь помітне згасаюче червоне світіння очей
            const g = c.createRadialGradient(dx, dy, 8, dx, dy, 130);
            g.addColorStop(0, 'rgba(60, 16, 16, 0.55)');
            g.addColorStop(1, 'rgba(60, 16, 16, 0)');
            c.fillStyle = g; c.beginPath(); c.ellipse(dx, dy, 130, 26, 0, 0, Math.PI * 2); c.fill();
            const em = Math.max(0, 1 - S.pt / 120);
            if (em > 0.05) {
              const ex = (a.x - cam) * S4, ey = (gy - 51.5) * S4;
              const eg = c.createRadialGradient(ex, ey, 1, ex, ey, 22);
              eg.addColorStop(0, `rgba(255, 62, 72, ${(0.55 * em).toFixed(2)})`);
              eg.addColorStop(1, 'rgba(255, 32, 42, 0)');
              c.fillStyle = eg; c.beginPath(); c.arc(ex, ey, 22, 0, Math.PI * 2); c.fill();
            }
          } else if (v === 1) {
            // «Крижана могила»: нерегулярні грановані уламки льоду з тінями й холодним туманом
            const iy = dy - 16;
            const mist = c.createRadialGradient(dx, iy - 4, 8, dx, iy - 4, 165);
            mist.addColorStop(0, 'rgba(180, 236, 255, 0.28)');
            mist.addColorStop(1, 'rgba(180, 236, 255, 0)');
            c.fillStyle = mist; c.beginPath(); c.ellipse(dx, iy - 4, 165, 32, 0, 0, Math.PI * 2); c.fill();
            const shards = [[-92, 6, 13, 0.3], [-64, -2, 19, -0.4], [-34, 8, 11, 0.7], [-4, 2, 16, -0.15], [28, 7, 12, 0.5], [58, -1, 18, -0.35], [88, 6, 10, 0.25]];
            for (const [ox, oy, sz, ang] of shards) {
              c.save();
              c.translate(dx + ox, iy + oy);
              c.fillStyle = 'rgba(10, 18, 30, 0.34)';
              c.beginPath(); c.ellipse(0, 2, sz * 0.9, 3.2, 0, 0, Math.PI * 2); c.fill();
              c.rotate(ang);
              c.fillStyle = ox % 2 ? 'rgba(220, 249, 255, 0.80)' : 'rgba(116, 214, 255, 0.66)';
              c.strokeStyle = 'rgba(255, 255, 255, 0.78)';
              c.lineWidth = 1.0;
              c.beginPath();
              c.moveTo(-sz * 0.75, 2); c.lineTo(-sz * 0.3, -sz * 0.72); c.lineTo(sz * 0.45, -sz * 0.45); c.lineTo(sz * 0.78, 2); c.closePath();
              c.fill(); c.stroke();
              c.restore();
            }
          } else {
            // «Сонячний удар»: обвуглений сонячний слід/кратер на бетоні
            const sc = c.createRadialGradient(dx, dy, 6, dx, dy, 128);
            sc.addColorStop(0, 'rgba(28, 18, 12, 0.78)');
            sc.addColorStop(0.55, 'rgba(92, 52, 22, 0.36)');
            sc.addColorStop(1, 'rgba(92, 52, 22, 0)');
            c.fillStyle = sc; c.beginPath(); c.ellipse(dx, dy, 128, 26, 0, 0, Math.PI * 2); c.fill();
          }
          c.restore();
        };
      } else if (a.ch === 1) {
        // Aftermath для ВСІХ 3 фаталіті Хенкока (раніше не було жодного сліду!)
        const v = S.fin.variant || 0;
        st.hd = (c, cam) => {
          const S4 = 4;
          const dx = (d.x - cam) * S4, dy = gy * S4;
          c.save();
          if (v === 0) {
            // «На орбіту»: кратер запуску й легкий пил
            const g = c.createRadialGradient(dx, dy, 6, dx, dy, 120);
            g.addColorStop(0, 'rgba(38, 28, 24, 0.62)');
            g.addColorStop(0.55, 'rgba(130, 108, 92, 0.28)');
            g.addColorStop(1, 'rgba(130, 108, 92, 0)');
            c.fillStyle = g; c.beginPath(); c.ellipse(dx, dy, 120, 24, 0, 0, Math.PI * 2); c.fill();
            const fade = Math.max(0, 1 - S.pt / 130);
            if (fade > 0.05) {
              c.strokeStyle = `rgba(255, 242, 206, ${(0.38 * fade).toFixed(2)})`;
              c.lineWidth = 2.2;
              c.beginPath(); c.ellipse(dx, dy, 92 + S.pt * 0.7, 18 + S.pt * 0.14, 0, 0, Math.PI * 2); c.stroke();
            }
          } else if (v === 1) {
            // «Падіння метеора»: гарячий кратер + тліючі вуглинки
            const sc = c.createRadialGradient(dx, dy, 8, dx, dy, 150);
            sc.addColorStop(0, 'rgba(22, 12, 10, 0.85)');
            sc.addColorStop(0.45, 'rgba(210, 78, 26, 0.42)');
            sc.addColorStop(1, 'rgba(120, 32, 14, 0)');
            c.fillStyle = sc; c.beginPath(); c.ellipse(dx, dy, 150, 30, 0, 0, Math.PI * 2); c.fill();
          } else {
            // «Око бурі»: обпалена волога пляма + рідкі іскри
            const stG = c.createRadialGradient(dx, dy, 8, dx, dy, 138);
            stG.addColorStop(0, 'rgba(18, 26, 44, 0.78)');
            stG.addColorStop(0.55, 'rgba(72, 148, 218, 0.30)');
            stG.addColorStop(1, 'rgba(40, 90, 160, 0)');
            c.fillStyle = stG; c.beginPath(); c.ellipse(dx, dy, 138, 28, 0, 0, Math.PI * 2); c.fill();
          }
          c.restore();
        };
      } else if (a.ch === 2) {
        // Aftermath для ВСІХ 3 фаталіті Супергьорл 2026
        const v = S.fin.variant || 0;
        st.hd = (c, cam) => {
          const S4 = 4;
          const dx = (d.x - cam) * S4, dy = gy * S4;
          c.save();
          if (v === 0) {
            // «Остання дочка Криптону»: пропалений слід променя на бетоні
            const sg = c.createRadialGradient(dx, dy, 6, dx, dy, 136);
            sg.addColorStop(0, 'rgba(42, 16, 22, 0.80)');
            sg.addColorStop(0.5, 'rgba(255, 86, 54, 0.28)');
            sg.addColorStop(1, 'rgba(80, 20, 24, 0)');
            c.fillStyle = sg; c.beginPath(); c.ellipse(dx, dy, 136, 28, 0, 0, Math.PI * 2); c.fill();
          } else if (v === 1) {
            // «Наднова спалаху»: золотисто-темний кратер наднової
            const ng = c.createRadialGradient(dx, dy, 8, dx, dy, 165);
            ng.addColorStop(0, 'rgba(32, 18, 12, 0.84)');
            ng.addColorStop(0.45, 'rgba(255, 164, 52, 0.34)');
            ng.addColorStop(1, 'rgba(120, 48, 16, 0)');
            c.fillStyle = ng; c.beginPath(); c.ellipse(dx, dy, 165, 34, 0, 0, Math.PI * 2); c.fill();
          } else {
            // «Ураган і зріз»: розметений пил і волога смуга урагану
            const wg = c.createRadialGradient(dx, dy, 8, dx, dy, 148);
            wg.addColorStop(0, 'rgba(22, 34, 52, 0.72)');
            wg.addColorStop(0.52, 'rgba(124, 212, 248, 0.28)');
            wg.addColorStop(1, 'rgba(60, 120, 180, 0)');
            c.fillStyle = wg; c.beginPath(); c.ellipse(dx, dy, 148, 30, 0, 0, Math.PI * 2); c.fill();
          }
          c.restore();
        };
      } else if (a.ch === 3) {
        // Aftermath для ВСІХ 3 фаталіті Мері Ембрі
        const v = S.fin.variant || 0;
        st.hd = (c, cam) => {
          const S4 = 4;
          const dx = (d.x - cam) * S4, dy = gy * S4;
          c.save();
          if (v === 0) {
            // «Фура Лос-Анджелеса»: гальмівний слід, тріщини і кіптява під розбитою фурою
            const tg = c.createRadialGradient(dx, dy, 10, dx, dy, 175);
            tg.addColorStop(0, 'rgba(20, 14, 18, 0.84)');
            tg.addColorStop(0.55, 'rgba(64, 42, 32, 0.36)');
            tg.addColorStop(1, 'rgba(24, 16, 18, 0)');
            c.fillStyle = tg; c.beginPath(); c.ellipse(dx, dy, 175, 32, 0, 0, Math.PI * 2); c.fill();
            c.strokeStyle = 'rgba(10, 8, 16, 0.78)'; c.lineWidth = 3;
            for (const seg of [[[-16, -2], [-92, 6], [-156, 14]], [[12, -2], [86, 8], [148, 18]]]) {
              c.beginPath(); c.moveTo(dx + seg[0][0], dy + seg[0][1]);
              for (let s = 1; s < seg.length; s++) c.lineTo(dx + seg[s][0], dy + seg[s][1]);
              c.stroke();
            }
          } else if (v === 1) {
            // «Грозовий фронт»: обвуглений слід удару блискавки з блакитним ореолом
            const sg = c.createRadialGradient(dx, dy, 8, dx, dy, 148);
            sg.addColorStop(0, 'rgba(16, 22, 38, 0.86)');
            sg.addColorStop(0.5, 'rgba(98, 186, 255, 0.32)');
            sg.addColorStop(1, 'rgba(40, 80, 160, 0)');
            c.fillStyle = sg; c.beginPath(); c.ellipse(dx, dy, 148, 30, 0, 0, Math.PI * 2); c.fill();
          } else {
            // «Пролом крізь стіну»: тріснутий пил і бетонна крихта на видимому краю сцени
            const wx = (Math.max(cam + 28, Math.min(cam + VIEW_W - 28, d.x + a.face * 74)) - cam) * S4;
            const wg = c.createRadialGradient(wx, dy, 10, wx, dy, 160);
            wg.addColorStop(0, 'rgba(34, 28, 30, 0.82)');
            wg.addColorStop(0.52, 'rgba(148, 108, 72, 0.30)');
            wg.addColorStop(1, 'rgba(40, 28, 22, 0)');
            c.fillStyle = wg; c.beginPath(); c.ellipse(wx, dy, 160, 32, 0, 0, Math.PI * 2); c.fill();
          }
          c.restore();
        };
      }
      return st;
    }
    if (a.ch >= 2) return this.newFighterFinisher(S, st, a, d, gy);
    if (S.fin.variant) return this.alternateFinisher(S, st, a, d, gy);
    const ramp = (start, len) => ease((t - start) / len);
    // Фон арени лишається чистим без кольорової заливки/затемнення (атмосферу передають локальне світло й VFX).
    st.dark = 0;
    if (a.ch === 0) {
      // «Червоне сонце» (Супермен 2025): зліт, субпіксельна прив'язка зіниць #20/#44 до спрайта, подвійний рубіновий HD-лазер.
      const lift = 19 * ramp(0, 38) * (1 - ramp(133, 44));
      const pose = lerpPose(Z.sun, Z.finBeam, ramp(0, 35) * (1 - ramp(135, 40)));
      st.pose[w] = {
        pose, oy: lift,
        atlasFrame: t < 35 ? 20 : t < 136 ? 44 : 61,
      };
      st.pose[1 - w] = {
        pose: lerpPose(Z.dizzy1, Z.vicLift, ramp(54, 14)),
        oy: 12 * ramp(55, 32),
        atlasFrame: t < 42 ? 58 : t < 58 ? 26 : 56,
        post: t >= 91 ? { sil: [255, 224, 159], dissolve: ramp(98, 44), fromTop: true } : null,
      };
      st.front = (g, cam) => {
        if (t >= 55 && t < 136) {
          const reach = ramp(54, 5);
          const isSm25 = ROSTER[S.sel[w].c].atlas === 'superman-2025';
          const ex = isSm25 ? 2.0 : 5, ey = isSm25 ? 51.4 : 50;
          const x = a.x - cam + ex * a.face, y = gy - ey - lift;
          const ty = gy - 37 - 12 * ramp(55, 32);
          const bx = x + (d.x - cam - x) * reach, by = y + (ty - y) * reach;
          if (reach >= 0.95) {
            for (let i = 0; i < 3; i++) this.dirSpark(d.x, gy - ty, a.face, i % 2 ? '#ff3a4a' : '#fff49d', 2.8, 12);
          }
        }
      };
      st.hd = (c, cam) => {
        if (t <= 14 || t >= 136) return;
        const isSm25 = ROSTER[S.sel[w].c].atlas === 'superman-2025';
        const isJumpPose = t < 35;
        const ax = Math.round((a.x - cam) * DETAIL) / DETAIL;
        const ay = Math.round((gy - lift) * DETAIL) / DETAIL;
        const eyes = !isSm25 ? { xL: 4.2, xR: 5.8, y: 50 }
          : isJumpPose ? SM25_EYES[20]
          : SM25_EYES[44];
        const xL = ax + eyes.xL * a.face, xR = ax + eyes.xR * a.face;
        const yL = ay - eyes.y, yR = ay - eyes.y;
        const firing = t >= 55 && t < 136;
        const reach = firing ? ramp(54, 5) : 0;
        const fade = t < 20 ? ramp(14, 6) : 1 - ramp(126, 10);
        const mx = (xL + xR) * 0.5, my = (yL + yR) * 0.5;
        const ty = gy - 37 - 12 * ramp(55, 32);
        const bx = mx + (d.x - cam - mx) * reach, by = my + (ty - my) * reach;
        this.drawDualHeatVision(c, {
          xL, yL, xR, yR,
          tx: firing ? bx : null, ty: firing ? by : null,
          fade: Math.max(0, fade),
          pulse: 0.92 + 0.12 * Math.sin(t * 0.45),
          eyeScale: t < 55 ? 0.78 + 0.35 * ramp(18, 34) : 1.05,
          hit: reach >= 0.95 && t < 142,
          t,
        });
      };
    } else {
      // «На орбіту» (Хенкок 4): біговий розбіг 0..11 -> підсяд 23 -> відтяжка 53 -> аперкот 30 -> лишається на місці (без ковзання назад!).
      const rush = ramp(4, 38), strike = ramp(56, 8), travel = (d.x - a.x - 18 * a.face) * rush;
      const wind = lerpPose(Z.storm, Z.ram_h, ramp(0, 22));
      const swing = lerpPose(lerpPose(wind, Z.upper_w, ramp(42, 14)), Z.upper_h, strike);
      st.pose[w] = {
        pose: lerpPose(swing, Z.stormWin, ramp(105, 45)),
        ox: travel,
        atlasFrame: t < 38 ? (Math.floor(t * 0.45) % 12) : t < 46 ? 23 : t < 56 ? 53 : t < 105 ? 30 : 78,
      };
      const fly = clamp01((t - 62) / 53);
      st.pose[1 - w] = {
        pose: lerpPose(Z.dizzy1, Z.airHit, strike),
        oy: fly * 145, ox: a.face * fly * 25, scale: 1 - fly * .91,
        atlasFrame: t < 42 ? 59 : t < 62 ? 26 : 57,
      };
      st.front = (g, cam) => {
        const x = d.x - cam;
        if (t > 6 && t < 38 && t % 3 === 0) this.dust(a.x + travel, 3);
        if (t >= 62 && t < 78) {
          this.drawVfxSprite(g, 'crit_hit', Math.min(5, Math.floor((t - 62) * 0.45)), x, gy - 34, a.face, 0.9);
          this.drawVfxSprite(g, 'ground_slam', Math.min(8, Math.floor((t - 62) * 0.55)), x, gy, a.face, 0.52);
          this.spark(d.x, 32, '#fff1bb', 3, 14);
        }
        if (t >= 115 && t < 145) {
          if (!this.drawVfxSprite(g, 'plasma_blast', Math.min(8, Math.floor((t - 115) * 0.35)), x + a.face * 25, 31, 1, 0.45)) {
            const r = 12 * (1 - ramp(115, 30));
            g.fillStyle = '#fffac8'; g.fillRect(x + a.face * 25 - r, 31, 2 * r, 1); g.fillRect(x + a.face * 25, 31 - r, 1, 2 * r);
          }
        }
      };
      st.hd = (c, cam) => {
        if (t < 64 || t >= 115) return;
        const S4 = 4;
        const vx = (d.x - cam + a.face * fly * 25) * S4;
        const vy = (gy - 18 - fly * 145) * S4;
        const sc = 1 - fly * 0.72;
        c.save();
        // Гладкий конусний шлейф швидкості запуску на орбіту (без 5 жорстких вертикальних «прутів»)
        const grad = c.createLinearGradient(vx, vy + 10 * sc, vx - a.face * 24 * sc, vy + 165 * sc);
        grad.addColorStop(0, 'rgba(255, 250, 224, 0.78)');
        grad.addColorStop(0.35, 'rgba(145, 224, 255, 0.36)');
        grad.addColorStop(1, 'rgba(120, 198, 255, 0)');
        c.fillStyle = grad;
        c.beginPath();
        c.moveTo(vx - 18 * sc, vy + 8 * sc);
        c.lineTo(vx + 18 * sc, vy + 8 * sc);
        c.lineTo(vx + (46 - a.face * 24) * sc, vy + 165 * sc);
        c.lineTo(vx + (-46 - a.face * 24) * sc, vy + 165 * sc);
        c.closePath();
        c.fill();
        c.strokeStyle = 'rgba(255, 240, 195, 0.56)';
        c.lineWidth = 2.6 * sc;
        c.beginPath();
        c.ellipse(vx, vy + 14 * sc, 28 * sc, 8 * sc, a.face * 0.14, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      };
    }
    return st;
  }

  // Постановка 6 фірмових фаталіті для Супергьорл (ch: 2) та Мері Ембрі (ch: 3).
  newFighterFinisher(S, st, a, d, gy = FLOOR_Y) {
    const { t, variant } = S.fin, Z = POSES;
    const ramp = (start, len) => ease((t - start) / len);
    st.dark = 0;

    if (a.ch === 2) {
      const eyes44 = SG26_EYES[44];
      if (variant === 0) {
        // «Остання дочка Криптону»: надзвуковий круговий шквал + діагональний тепловий залп строго з очей #44!
        const lift = 28 * ramp(0, 28) * (1 - ramp(115, 42));
        const pose = lerpPose(Z.sun, Z.airbeam_h, ramp(18, 22) * (1 - ramp(115, 36)));
        st.pose[a.i] = { pose, oy: lift, atlasFrame: t < 42 ? 47 : t < 118 ? 44 : 62 };
        st.pose[d.i] = {
          pose: lerpPose(Z.dizzy1, Z.airHit, ramp(36, 20)),
          oy: 18 * ramp(36, 30),
          post: t >= 82 ? { sil: [255, 228, 150], dissolve: ramp(88, 42), fromTop: true } : null,
        };
        st.front = (g, cam) => {
          const y = gy - 34 - st.pose[d.i].oy;
          if (t >= 34 && t < 78 && t % 6 === 0) {
            this.pendingHdFx.push({ kind: 'impact', x: d.x + ((t % 12) - 6) * 2, y: gy - y, dir: a.face, heavy: true, col: '#ffe066', t: 0, dur: 8 });
            this.spark(d.x, gy - y, '#ffe066', 3.4, 12);
          }
          if (t === 78) this.pendingHdFx.push({ kind: 'hd_plasma_burst', x: d.x, y: gy - y, t: 0, dur: 44 });
        };
        st.hd = (c, cam) => {
          if (t < 42 || t >= 118) return;
          const ax = a.x - cam, ay = gy - lift;
          const fade = t < 50 ? ramp(42, 8) : 1 - ramp(106, 12);
          this.drawDualHeatVision(c, {
            xL: ax + a.face * eyes44.xL, yL: ay - eyes44.y, xR: ax + a.face * eyes44.xR, yR: ay - eyes44.y,
            tx: d.x - cam, ty: gy - 34 - st.pose[d.i].oy, fade: Math.max(0, fade), pulse: 1.05, hit: t >= 50, t,
          });
        };
      } else if (variant === 1) {
        // «Наднова спалаху»: міні-сонце над головою та гладкий HD-вибух наднової
        const lift = 22 * ramp(0, 26) * (1 - ramp(104, 38));
        st.pose[a.i] = { pose: lerpPose(Z.flare_w, Z.flare_h, ramp(18, 22) * (1 - ramp(98, 34))), oy: lift, atlasFrame: t < 22 ? 20 : t < 106 ? 48 : 63 };
        st.pose[d.i] = {
          pose: lerpPose(Z.dizzy1, Z.vicShock, ramp(44, 18)),
          post: t >= 66 ? { tint: [[255, 220, 120], 0.85], dissolve: ramp(76, 36), fromTop: true } : null,
        };
        st.front = () => {
          if (t === 64) this.pendingHdFx.push({ kind: 'hd_supernova_blast', x: d.x, y: 0, t: 0, dur: 50 });
          if (t >= 64 && t < 110 && t % 2 === 0) this.spark(d.x, 30, '#fff29e', 3.6, 14);
        };
        st.hd = (c, cam) => {
          if (t < 24 || t >= 106) return;
          const sx = (d.x - cam) * 4, sy = (gy - 42) * 4;
          const r = (t < 64 ? 12 + ramp(24, 40) * 58 : 70 + ramp(64, 18) * 140) * (1 - ramp(90, 16));
          if (r <= 1) return;
          c.save();
          const grad = c.createRadialGradient(sx, sy, 2, sx, sy, r);
          grad.addColorStop(0, 'rgba(255,255,235,0.96)');
          grad.addColorStop(0.45, 'rgba(255,205,72,0.75)');
          grad.addColorStop(1, 'rgba(255,96,24,0)');
          c.fillStyle = grad;
          c.beginPath(); c.arc(sx, sy, r, 0, Math.PI * 2); c.fill();
          c.restore();
        };
      } else {
        // «Ураган і зріз»: гладкий HD-смерч + подвійний тепловий розріз строго з очей #44!
        st.pose[a.i] = { pose: lerpPose(Z.wind_w, Z.wind_h, ramp(12, 20) * (1 - ramp(102, 34))), atlasFrame: t < 64 ? 45 : t < 112 ? 44 : 64 };
        st.pose[d.i] = {
          pose: lerpPose(Z.dizzy2, Z.airHit, ramp(32, 24)),
          oy: ramp(34, 42) * 54,
          ox: Math.sin(t * 0.36) * 14 * ramp(34, 24),
          post: t >= 74 ? { tint: [[140, 238, 255], 0.72], dissolve: ramp(84, 32), fromTop: false } : null,
        };
        st.front = () => {
          if (t === 68) this.pendingHdFx.push({ kind: 'impact', x: d.x, y: 34 + st.pose[d.i].oy, dir: a.face, heavy: true, col: '#ff5262', t: 0, dur: 12 });
          if (t >= 68 && t < 104 && t % 4 === 0) this.spark(d.x, 34 + st.pose[d.i].oy, '#ff7878', 3.0, 12);
        };
        st.hd = (c, cam) => {
          if (t >= 26 && t < 108) {
            this.drawHdFxItem(c, { kind: 'hd_wind_funnel', x: d.x, y: 0, dir: 1, scale: 1.5, h: 250, wTop: 92, wBot: 22, age: t - 26, t: 0, dur: 1 }, cam, gy);
          }
          if (t < 64 || t >= 108) return;
          const ax = a.x - cam, ay = gy;
          this.drawDualHeatVision(c, {
            xL: ax + a.face * eyes44.xL, yL: ay - eyes44.y, xR: ax + a.face * eyes44.xR, yR: ay - eyes44.y,
            tx: d.x - cam, ty: gy - 36 - st.pose[d.i].oy, fade: 1 - ramp(94, 14), pulse: 1.0, hit: true, t,
          });
        };
      }
      return st;
    }

    // Мері Ембрі (ch === 3)
    if (variant === 0) {
      // «Фура Лос-Анджелеса» (Hancock 2008): Мері сама піднімає фуру над головою, злітає й жбурляє її прямо в суперника!
      const hitT = 66;
      const liftK = t < 16 ? 0 : t < 40 ? ease((t - 16) / 24) : t < 74 ? 1 : t < 96 ? 1 - ease((t - 74) / 22) : 0;
      const maryOy = liftK * 22;
      const maryFrame = t < 16 ? 23 : t < 48 ? 46 : t < 78 ? 45 : t < 96 ? 23 : 62;
      const truckImg = this.atlases['mary-embrey']?.truckImg;
      if (t === hitT) { this.shake = Math.max(this.shake, 10.0); this.flash = Math.max(this.flash, 5); }
      st.pose[a.i] = {
        pose: lerpPose(Z.stormbolt_w, Z.wall_h, ramp(44, 14) * (1 - ramp(98, 28))),
        oy: maryOy,
        atlasFrame: maryFrame,
      };
      const smashed = t >= hitT;
      st.pose[d.i] = {
        pose: smashed ? Z.down : Z.dizzy1,
        oy: 0,
        scale: smashed ? 0.72 : 1,
        atlasFrame: smashed ? 27 : 59,
        post: smashed ? { tint: [[255, 190, 120], 0.58], dissolve: ramp(84, 30), fromTop: false } : null,
      };
      st.front = (g, cam) => {
        if (t >= hitT && t < hitT + 30) {
          this.spark(d.x, 12, '#ffe09e', 4.0, 18);
          this.propDebris('brick', d.x, 6, -a.face, 2);
        }
      };
      st.hd = (c, cam) => {
        if (t < 8 || t >= 126) return;
        const alpha = t < 16 ? ramp(8, 8) : t > 102 ? 1 - ramp(102, 24) : 1;
        const ax = (a.x - cam) * 4;
        const dx = (d.x - cam) * 4;
        const gyPx = (gy + 4) * 4;
        const dir = a.face; // +1: Мері ліворуч дивиться праворуч; -1: навпаки
        const tp = this.atlases['mary-embrey']?.truckParts;

        // Позиція, кут і масштаб модульної фури (компактно під HP-баром, щоб видно і всю фуру, і всю Мері!)
        const tScale = 0.80;
        const tw = 528 * tScale; // ~422 px
        const th = 202 * tScale; // ~162 px
        let cx, cy, ang;
        const holdX = ax + dir * 48;
        const holdY = gyPx - maryOy * 4 - 248 - th * 0.50;
        const startGroundX = ax + dir * 56;
        const startGroundY = gyPx - th * 0.50;
        const impactX = dx - dir * 18;
        const impactY = gyPx - 78;

        if (t < 16) {
          const p = ease(t / 16);
          cx = startGroundX;
          cy = startGroundY - p * 45;
          ang = -0.05 * p;
        } else if (t < 40) {
          const p = ease((t - 16) / 24);
          cx = startGroundX + (holdX - startGroundX) * p;
          cy = (startGroundY - 45) + (holdY - (startGroundY - 45)) * p;
          ang = -0.05 - 0.14 * p;
        } else if (t < 48) {
          const p = ease((t - 40) / 8);
          cx = holdX + Math.sin(t * 2.1) * 3;
          cy = holdY - p * 8;
          ang = -0.19 + 0.35 * p;
        } else if (t < hitT) {
          const p = clamp01((t - 48) / (hitT - 48));
          const acc = Math.pow(p, 1.55);
          cx = (holdX + dir * 65 * p) + (impactX - holdX - dir * 65) * acc;
          cy = (holdY - 8) + (impactY - (holdY - 8)) * acc - Math.sin(p * Math.PI) * 30;
          ang = 0.16 + 0.24 * p;
        } else {
          cx = impactX;
          cy = impactY;
          ang = 0.06;
        }
        const groundY = gyPx - 6;

        // Контактна тінь фури на землі
        const heightFrac = clamp01((impactY - cy) / 360);
        const shRx = (tw * 0.48) * (1 - heightFrac * 0.35);
        const shAlpha = (0.48 - heightFrac * 0.22) * alpha;
        c.save();
        c.fillStyle = `rgba(8,5,18,${Math.max(0, shAlpha).toFixed(3)})`;
        c.beginPath(); c.ellipse(cx, groundY, Math.max(40, shRx), 16, 0, 0, Math.PI * 2); c.fill();
        c.restore();

        // Лінії швидкості під час падіння (t = 48..66)
        if (t >= 48 && t < hitT + 4) {
          c.save();
          c.strokeStyle = `rgba(255,235,180,${(0.55 * alpha).toFixed(3)})`;
          c.lineWidth = 3;
          c.lineCap = 'round';
          for (let k = -2; k <= 2; k++) {
            const lx = cx + k * 46 - dir * 50;
            const ly = cy - 40 + k * 14;
            c.beginPath();
            c.moveTo(lx, ly);
            c.lineTo(lx - dir * 95, ly - 110);
            c.stroke();
          }
          c.restore();
        }

        // Тріщини в бетоні під місцем удару (t >= hitT)
        if (t >= hitT && t < 130) {
          const ca = (t > 106 ? 1 - ramp(106, 24) : 1) * 0.88;
          c.save();
          c.globalAlpha = Math.max(0, ca);
          c.strokeStyle = '#090812';
          c.lineWidth = 3.2;
          c.lineJoin = 'round';
          for (const seg of [
            [[-16, -2], [-68, 8], [-125, 2], [-185, 12]],
            [[-10, 4], [-42, 22], [-96, 30]],
            [[8, -2], [62, 10], [118, 4], [178, 16]],
            [[14, 4], [52, 24], [108, 32]],
            [[-4, 0], [0, 18], [12, 34]],
          ]) {
            c.beginPath();
            c.moveTo(dx + seg[0][0], groundY + seg[0][1]);
            for (let s = 1; s < seg.length; s++) c.lineTo(dx + seg[s][0], groundY + seg[s][1]);
            c.stroke();
          }
          c.restore();
        }

        const splitT = hitT + 3;
        if (tp) {
          const { img: pImg, meta: pMeta } = tp;
          // Конічний промінь фар перед ударом
          if (t >= 46 && t < splitT + 2) {
            c.save();
            c.globalAlpha = Math.max(0, alpha);
            c.translate(cx, cy);
            c.scale(dir, 1);
            c.rotate(ang);
            const hl = c.createRadialGradient(232 * tScale, 42 * tScale, 6, 310 * tScale, 52 * tScale, 150);
            hl.addColorStop(0, 'rgba(255,250,210,0.56)');
            hl.addColorStop(1, 'rgba(255,220,120,0)');
            c.fillStyle = hl;
            c.beginPath();
            c.moveTo(234 * tScale, 32 * tScale);
            c.lineTo(420 * tScale, -16 * tScale);
            c.lineTo(420 * tScale, 118 * tScale);
            c.lineTo(234 * tScale, 56 * tScale);
            c.closePath();
            c.fill();
            c.restore();
          }

          if (t < splitT) {
            // ЦІЛА модульна фура з усіх 12 шарів (із жорстким сплющенням на t=66..69)
            const squashDt = t >= hitT ? (t - hitT) / 3 : 0;
            const sx = t >= hitT ? 1 + 0.12 * Math.sin(squashDt * Math.PI) : 1;
            const sy = t >= hitT ? 1 - 0.24 * Math.sin(squashDt * Math.PI) : 1;
            c.save();
            c.globalAlpha = Math.max(0, alpha);
            c.translate(cx, cy + (t >= hitT ? 24 * (1 - sy) : 0));
            c.scale(dir * sx, sy);
            c.rotate(ang);
            for (const item of pMeta.assembly) {
              const pr = pMeta.parts[item.name];
              const lx = item.x * tScale, ly = item.y * tScale;
              const lw = item.w * tScale, lh = item.h * tScale;
              if (item.name === 'wheel' && t >= 46) {
                // Колеса обертаються в польоті!
                c.save();
                c.translate(lx + lw / 2, ly + lh / 2);
                c.rotate((t - 46) * 0.28);
                c.drawImage(pImg, pr.x, pr.y, pr.w, pr.h, -lw / 2, -lh / 2, lw, lh);
                c.restore();
              } else {
                c.drawImage(pImg, pr.x, pr.y, pr.w, pr.h, lx, ly, lw, lh);
              }
            }
            c.restore();
          } else {
            // КОЖЕН ОКРЕМИЙ ШАР розлітається з власною фізикою, обертанням та відскоком!
            const dt = t - splitT;
            const grav = 0.56;
            // Індивідуальні [vx, vy, angularVel] для кожного з 12 елементів assembly (за порядком z)
            const explodeVec = [
              [-0.6,  -3.2, -0.012], // 0: chassis_frame (важка рама лишається низько біля кратера)
              [-4.2,  -7.8, -0.022], // 1: trailer_box (білий причіп перекидається ліворуч)
              [ 3.1, -10.8,  0.026], // 2: cab_body (червона кабіна підлітає вгору-праворуч)
              [ 6.2, -13.6,  0.048], // 3: hood_grille (капот злітає високо з обертанням!)
              [ 4.4,  -6.8,  0.065], // 4: fuel_tank (хромований паливний бак летить низько)
              [ 1.6, -16.8, -0.088], // 5: exhaust_stack (вихлопна труба свічкою у небо!)
              [ 8.8,  -9.4,  0.072], // 6: bumper (хромований бампер вистрілює вперед)
              [-8.4,  -9.6, -0.24],  // 7: wheel rear 1
              [-5.8, -12.4, -0.20],  // 8: wheel rear 2
              [-2.8,  -8.6,  0.18],  // 9: wheel mid 1
              [ 5.4, -10.2,  0.22],  // 10: wheel mid 2
              [ 9.6,  -8.8,  0.28],  // 11: wheel front
            ];
            for (let i = 0; i < pMeta.assembly.length; i++) {
              const item = pMeta.assembly[i];
              const pr = pMeta.parts[item.name];
              const [vx, vy, av] = explodeVec[i] || [0, -8, 0.03];
              const lw = item.w * tScale, lh = item.h * tScale;
              // Стартовий центр деталі з урахуванням повороту фури в момент розлому
              const locX = (item.x + item.w / 2) * tScale;
              const locY = (item.y + item.h / 2) * tScale;
              const px0 = impactX + dir * locX;
              const py0 = impactY + locY;
              const px = px0 + dir * vx * dt;
              const rawPy = py0 + vy * dt + 0.5 * grav * dt * dt;
              let bounceAng = av * dt;
              // Враховуємо реальну повернуту напіввисоту AABB, щоб кути причепа/кабіни не провалювались під бетон!
              const halfH = Math.abs(Math.sin(bounceAng)) * (lw / 2) + Math.abs(Math.cos(bounceAng)) * (lh / 2);
              const floorLim = groundY - halfH;
              let py = rawPy;
              if (rawPy > floorLim) {
                const over = rawPy - floorLim;
                py = floorLim - Math.min(over * 0.24, 16) * Math.exp(-dt * 0.08);
                if (item.name === 'wheel') bounceAng = av * dt * 1.15;
              }
              // Локальна тінь під великими уламками й колесами
              const ea = (t > 106 ? 1 - ramp(106, 20) : 1) * alpha;
              if (item.name === 'trailer_box' || item.name === 'cab_body' || item.name === 'wheel') {
                c.save();
                c.fillStyle = `rgba(8,5,18,${(0.26 * ea).toFixed(3)})`;
                c.beginPath(); c.ellipse(px, groundY, lw * 0.36, 7, 0, 0, Math.PI * 2); c.fill();
                c.restore();
              }
              c.save();
              c.globalAlpha = Math.max(0, ea);
              c.translate(px, py);
              c.scale(dir, 1);
              c.rotate(bounceAng);
              c.drawImage(pImg, pr.x, pr.y, pr.w, pr.h, -lw / 2, -lh / 2, lw, lh);
              c.restore();
            }
          }
        } else if (truckImg) {
          c.save();
          c.globalAlpha = Math.max(0, alpha);
          c.translate(cx, cy);
          c.scale(dir, 1);
          c.rotate(ang);
          c.drawImage(truckImg, -tw / 2, -th / 2, tw, th);
          c.restore();
        }

        // Ударна хвиля, клуби диму, вогняний вибух та іскри (t >= hitT)
        if (t >= hitT && t < 126) {
          const dt = t - hitT;
          const bt = clamp01(dt / 44);
          const ba = (1 - bt) * 0.92;
          if (dt < 40) {
            const wt = dt / 40;
            c.save();
            c.strokeStyle = `rgba(255,225,150,${((1 - wt) * 0.88).toFixed(3)})`;
            c.lineWidth = Math.max(2, 12 * (1 - wt));
            c.beginPath();
            c.ellipse(dx, groundY, 64 + wt * 360, 14 + wt * 52, 0, 0, Math.PI * 2);
            c.stroke();
            c.restore();
          }
          for (let i = 0; i < 10; i++) {
            const sdt = dt - i * 2.0;
            if (sdt <= 0 || sdt > 50) continue;
            const sp = sdt / 50;
            const sx = dx + ((i % 2 ? 1 : -1) * (14 + i * 14) * (0.4 + sp * 1.4));
            const sy = groundY - 26 - sp * (115 + (i % 3) * 34);
            const sr = (28 + (i % 4) * 12) * (0.55 + sp * 1.15);
            const sa = (1 - sp) * (i % 3 === 0 ? 0.50 : 0.34);
            c.save();
            const sg = c.createRadialGradient(sx, sy, sr * 0.15, sx, sy, sr);
            sg.addColorStop(0, `rgba(52,42,50,${sa.toFixed(3)})`);
            sg.addColorStop(0.65, `rgba(34,26,38,${(sa * 0.72).toFixed(3)})`);
            sg.addColorStop(1, 'rgba(20,16,24,0)');
            c.fillStyle = sg;
            c.beginPath(); c.arc(sx, sy, sr, 0, Math.PI * 2); c.fill();
            c.restore();
          }
          if (dt < 40) {
            const br = 68 + Math.sin((dt / 40) * Math.PI) * 170;
            const bg = c.createRadialGradient(dx, groundY - 46, 10, dx, groundY - 46, br);
            bg.addColorStop(0, `rgba(255,255,238,${ba.toFixed(3)})`);
            bg.addColorStop(0.32, `rgba(255,198,62,${(ba * 0.88).toFixed(3)})`);
            bg.addColorStop(0.68, `rgba(255,78,20,${(ba * 0.52).toFixed(3)})`);
            bg.addColorStop(1, 'rgba(255,48,8,0)');
            c.save();
            c.fillStyle = bg;
            c.beginPath(); c.arc(dx, groundY - 46, br, 0, Math.PI * 2); c.fill();
            c.restore();
          }
          if (dt >= 3) {
            const sdt = dt - 3;
            for (let i = 0; i < 16; i++) {
              const vx = ((i % 2 ? 1 : -1) * (3.2 + (i * 1.37) % 8.5)) * dir;
              const vy = -(9.0 + (i * 2.13) % 10.5);
              const ex = dx + vx * sdt;
              const ey = (groundY - 40) + vy * sdt + 0.44 * sdt * sdt;
              if (ey > groundY) continue;
              const ea = (t > 100 ? 1 - ramp(100, 22) : 1) * 0.92;
              c.save();
              c.globalAlpha = Math.max(0, ea);
              c.fillStyle = i % 3 === 0 ? '#fff6c8' : '#ff9836';
              c.beginPath(); c.arc(ex, ey, 2.8 + (i % 3) * 1.2, 0, Math.PI * 2); c.fill();
              c.restore();
            }
          }
        }
      };
    } else if (variant === 1) {
      // «Грозовий фронт»: гладкі грозові хмари + потрійний удар HD-блискавок (без піксельного storm_cloud!)
      st.pose[a.i] = { pose: lerpPose(Z.stormbolt_w, Z.flare_h, ramp(14, 24) * (1 - ramp(102, 34))), atlasFrame: t < 20 ? 44 : t < 112 ? 46 : 63 };
      st.pose[d.i] = {
        pose: t % 12 < 6 ? Z.vicShock : Z.vicShock2,
        post: t >= 40 ? { sil: t % 6 < 3 ? [220, 246, 255] : [45, 75, 135], dissolve: ramp(82, 32), fromTop: true } : null,
      };
      st.front = () => {
        if (t >= 38 && t < 102 && t % 4 === 0) this.spark(d.x, 28, '#c2eeff', 3.4, 14);
      };
      st.hd = (c, cam) => {
        if (t >= 20 && t < 116) {
          this.drawHdFxItem(c, { kind: 'hd_storm_cloud', x: d.x, y: 128, scale: 1.28, seed: t, t: t - 20, dur: 96 }, cam, gy);
        }
        if (t >= 36 && t < 104) {
          const phase = (t - 36) % 22;
          if (phase < 16) {
            this.drawHdFxItem(c, { kind: 'hd_lightning_bolt', x: d.x, y: 0, h: 128, scale: 1.25, seed: Math.floor((t - 36) / 22) * 7 + (t % 5), t: phase, dur: 16 }, cam, gy);
          }
          if (t >= 60 && t < 96 && (t - 60) % 18 < 12) {
            this.drawHdFxItem(c, { kind: 'hd_lightning_bolt', x: d.x - 22, y: 0, h: 124, scale: 0.72, seed: t + 11, t: (t - 60) % 18, dur: 12 }, cam, gy);
            this.drawHdFxItem(c, { kind: 'hd_lightning_bolt', x: d.x + 22, y: 0, h: 124, scale: 0.72, seed: t + 23, t: (t - 60) % 18, dur: 12 }, cam, gy);
          }
        }
      };
    } else {
      // «Пролом крізь стіну»: потужний удар у видимий край екрану + гладкий HD-вибух бетонних плит!
      const punch = ramp(28, 12), fly = clamp01((t - 40) / 28);
      const wallShift = a.face * Math.min(74, Math.max(44, (VIEW_W * 0.42)));
      const hitX = Math.max(30, Math.min(STAGE_W - 30, d.x + wallShift));
      if (t === 68) { this.shake = Math.max(this.shake, 7.0); this.flash = Math.max(this.flash, 3); }
      st.pose[a.i] = { pose: lerpPose(Z.wall_w, Z.wall_h, punch * (1 - ramp(98, 38))), atlasFrame: t < 32 ? 55 : t < 98 ? 45 : 64 };
      st.pose[d.i] = {
        pose: lerpPose(Z.dizzy1, Z.airHit, fly),
        ox: (hitX - d.x) * fly,
        oy: Math.sin(fly * Math.PI) * 26,
        post: t >= 68 ? { tint: [[255, 178, 92], 0.75], dissolve: ramp(84, 32), fromTop: false } : null,
      };
      st.front = () => {
        if (t >= 68 && t < 94 && t % 3 === 0) this.spark(hitX, 26, '#ffe09e', 3.4, 14);
      };
      st.hd = (c, cam) => {
        if (t >= 68 && t < 118) {
          const clampedX = Math.max(cam + 32, Math.min(cam + VIEW_W - 32, hitX));
          this.drawHdFxItem(c, { kind: 'hd_wall_shatter', x: clampedX, y: 26, dir: a.face, t: t - 68, dur: 50 }, cam, gy);
        }
      };
    }
    return st;
  }

  alternateFinisher(S, st, a, d, gy = FLOOR_Y) {
    const { t, variant } = S.fin, Z = POSES;
    const ramp = (start, length) => ease((t - start) / length);
    const attack = ramp(38, 18);
    const vanish = ramp(86, 24);
    const ice = a.ch === 0 && variant === 1;
    const sun = a.ch === 0 && variant === 2;
    const meteor = a.ch === 1 && variant === 1;
    const storm = a.ch === 1 && variant === 2;
    const tint = ice ? [136, 230, 255] : sun ? [255, 211, 105] : meteor ? [255, 130, 58] : [180, 215, 255];
    const color = `rgb(${tint.join(',')})`;
    // Без фонової заливки/тонування на фаталіті (чистий фон арени + локальні світлові плями й VFX).
    st.dark = 0;

    // Асиметрична траєкторія «Падіння метеора»: 12..34 зліт поза екран (oy=265), 34..48 пауза у стратосфері, 48..67 метеоритне пікірування.
    const meteorOy = !meteor ? 0
      : t < 12 ? 0
      : t < 34 ? ease((t - 12) / 22) * 265
      : t < 48 ? 265
      : t < 67 ? (1 - Math.pow(clamp01((t - 48) / 19), 1.4)) * 265
      : 0;
    const meteorOx = !meteor ? 0
      : t < 12 ? 0
      : (d.x - a.x - a.face * 22) * ease((t - 12) / 55);

    const windup = ice ? Z.finBeam : sun ? Z.sun : meteor ? Z.upper_h : Z.ram_h;
    const attFrame = ice ? (t < 38 ? 17 : t < 108 ? 45 : 62)
      : sun ? (t < 40 ? 20 : t < 108 ? 47 : 63)
      : meteor ? (t < 14 ? 23 : t < 48 ? 20 : t < 67 ? 77 : t < 112 ? 34 : 79)
      : (t < 20 ? 23 : t < 38 ? 54 : t < 108 ? 47 : 80);
    const vicFrame = ice ? (t < 42 ? 58 : 26)
      : meteor ? (t < 67 ? 59 : 27)
      : (t < 42 ? (d.ch ? 58 : 59) : (d.ch ? 56 : 57));

    if (meteor && t === 67) { this.shake = Math.max(this.shake, 6.5); this.flash = Math.max(this.flash, 3); if (S.arena === 0) { this.addSurfaceDecal(d.x, 'scorch', 28); this.addSurfaceDecal(d.x, 'crack', 26); this.kickRoofDebris(d.x, 12); this.triggerPuddleRipples(d.x, 1.4); } }
    if (sun && t === 45 && S.arena === 0) { this.addSurfaceDecal(d.x, 'scorch', 26); this.triggerPuddleRipples(d.x, 1.15); }

    st.pose[a.i] = {
      pose: lerpPose(windup, a.ch ? Z.stormWin : Z.sun, ramp(111, 32)),
      oy: meteor ? meteorOy : sun ? ramp(10, 30) * (1 - ramp(95, 40)) * 25 : 0,
      ox: meteor ? meteorOx : 0,
      atlasFrame: attFrame,
    };
    st.pose[d.i] = {
      pose: lerpPose(Z.dizzy1, ice ? Z.vicLift : Z.airHit, attack),
      oy: storm ? ramp(40, 48) * 64 : sun ? attack * 13 : 0,
      ox: storm ? Math.sin(t * .34) * 16 * attack : 0,
      atlasFrame: vicFrame,
      post: meteor
        ? (t < 67 ? null : t < 75 ? { tint: [[255, 232, 185], 0.72] } : { tint: [[255, 112, 42], 0.78], dissolve: ramp(84, 24), fromTop: false })
        : ice
          ? (t < 46 ? null : { tint: [tint, ramp(46, 18) * 0.46], dissolve: ramp(92, 24), fromTop: true })
          : (t < 48 ? null : { tint: [tint, attack * .85], dissolve: vanish, fromTop: storm }),
    };

    st.back = () => {};

    st.front = (g, cam) => {
      const x = d.x - cam, y = gy - 34 - st.pose[d.i].oy;
      g.fillStyle = color;
      if (ice && t >= 38 && t < 118) {
        if (t === 90) {
          this.pendingHdFx.push({ kind: 'ice_shards', x: d.x - d.face * 8, y: 0, t: 0, dur: 28 });
          this.pendingHdFx.push({ kind: 'shockwave', x: d.x - d.face * 8, y: 0, t: 0, dur: 18, col: '#c8f4ff', r: 38 });
        }
        if (t >= 90 && t < 104) this.dirSpark(d.x - d.face * 8, 28, a.face, '#c8f4ff', 2.6, 12);
      }
      if (sun && t >= 40 && t < 114) {
        if (t === 45) this.pendingHdFx.push({ kind: 'shockwave', x: d.x, y: 0, t: 0, dur: 22, col: '#ffe27a', r: 44 });
        if (t % 3 === 0 && t < 108) this.dirSpark(d.x, 12, (t % 6 ? 1 : -1), '#ffe89c', 2.4, 14);
      }
      if (meteor) {
        if (t === 12) this.pendingHdFx.push({ kind: 'shockwave', x: a.x, y: 0, t: 0, dur: 16, col: '#f2e0c8', r: 34 });
        if (t >= 48 && t < 68) {
          this.spark(a.x + meteorOx, meteorOy + 28, t % 2 ? '#ff6a2a' : '#ffe89c', 3.4, 14);
        }
        if (t === 67) {
          this.pendingHdFx.push({ kind: 'hd_meteor_blast', x: d.x, y: 0, t: 0, dur: 46 });
        }
        if (t >= 67 && t < 105) this.spark(d.x, 8, t % 2 ? '#ff6a2a' : '#fff0a8', 3.8, 16);
      }
      if (storm && t >= 34 && t < 120) {
        if (t === 44) this.pendingHdFx.push({ kind: 'hd_quake_burst', x: d.x, y: 0, r: 58, col: 'rgba(155, 224, 255, 0.90)', t: 0, dur: 24 });
        if (t >= 44 && t < 106 && t % 12 === 0) {
          this.pendingHdFx.push({ kind: 'hd_bolt_arc', x0: d.x + ((t % 24) ? -14 : 14), y0: 152, x1: d.x + st.pose[d.i].ox, y1: 12, col: '#9ee8ff', seed: t, t: 0, dur: 11 });
        }
      }
      if (!meteor && !ice && !sun && !storm && t >= 66 && t < 116) {
        this.spark(d.x, gy - y, color, 3, 12);
      }
    };

    st.hd = (c, cam) => {
      const S4 = 4;
      const x = (d.x - cam) * S4;
      if (ice && t >= 38 && t < 96) {
        const isSm25 = ROSTER[S.sel[a.i].c].atlas === 'superman-2025';
        const [mxOff, myOff] = isSm25 ? [3.45, 46.55] : [7.0, 47.5];
        this.drawHdFxItem(c, { kind: 'frost_cone', x: a.x + a.face * mxOff, y: myOff, dir: a.face, ex: true, seed: t, t: 0, dur: 1 }, cam, gy);
      }
      if (sun && t >= 40 && t < 114) {
        const reach = ramp(39, 6), fade = 1 - ramp(105, 9);
        this.drawHdFxItem(c, { kind: 'sun_strike_beam', x: d.x, y: 0, reach, fade, t: 0, dur: 1 }, cam, gy);
      }
      if (ice && t >= 40 && t < 104) {
        // Повнорозмірна багатогранна крижана брила з наростаючими тріщинами (t=60..89) та холодним туманом біля підошви
        const grow = ramp(40, 20);
        const shatterFade = t >= 90 ? 1 - ramp(90, 14) : 1;
        const crackAmt = t >= 58 ? clamp01((t - 58) / 31) : 0;
        const cx = (d.x - cam - d.face * 8) * S4;
        const baseY = (gy + 2) * S4;
        const fullH = 66 * S4 * grow;
        const hw = 25 * S4; // ширина 50u = 200px, покриває [-27..+11] + запас
        c.save();
        c.globalAlpha = Math.max(0, shatterFade);
        // Морозний туман біля поверхні
        const fm = c.createRadialGradient(cx, baseY - 6, 8, cx, baseY - 6, 165);
        fm.addColorStop(0, 'rgba(196, 244, 255, 0.36)');
        fm.addColorStop(1, 'rgba(130, 224, 255, 0)');
        c.fillStyle = fm;
        c.beginPath(); c.ellipse(cx, baseY - 6, 165, 28, 0, 0, Math.PI * 2); c.fill();
        c.beginPath();
        c.moveTo(cx - hw * 0.84, baseY);
        c.lineTo(cx - hw, baseY - fullH * 0.58);
        c.lineTo(cx - hw * 0.42, baseY - fullH * 0.94);
        c.lineTo(cx + hw * 0.08, baseY - fullH);
        c.lineTo(cx + hw * 0.88, baseY - fullH * 0.78);
        c.lineTo(cx + hw, baseY - fullH * 0.32);
        c.lineTo(cx + hw * 0.82, baseY);
        c.closePath();
        const grad = c.createLinearGradient(cx - hw, baseY - fullH, cx + hw, baseY);
        grad.addColorStop(0, 'rgba(232, 252, 255, 0.38)');
        grad.addColorStop(0.42, 'rgba(124, 228, 255, 0.14)');
        grad.addColorStop(1, 'rgba(48, 158, 228, 0.34)');
        c.fillStyle = grad;
        c.fill();
        c.lineWidth = 3.2;
        c.strokeStyle = 'rgba(236, 253, 255, 0.92)';
        c.stroke();
        // Внутрішні грані та діагональний блиск кристалу
        c.strokeStyle = 'rgba(255, 255, 255, 0.52)';
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(cx - hw * 0.42, baseY - fullH * 0.94); c.lineTo(cx - hw * 0.12, baseY - fullH * 0.35); c.lineTo(cx - hw * 0.84, baseY);
        c.moveTo(cx + hw * 0.08, baseY - fullH); c.lineTo(cx + hw * 0.25, baseY - fullH * 0.45); c.lineTo(cx + hw * 0.82, baseY);
        c.moveTo(cx - hw * 0.12, baseY - fullH * 0.35); c.lineTo(cx + hw * 0.25, baseY - fullH * 0.45);
        c.stroke();
        // Прогресивні тріщини перед розльотом уламків (t=58..89)
        if (crackAmt > 0.04) {
          c.strokeStyle = `rgba(255, 255, 255, ${(0.40 + crackAmt * 0.56).toFixed(2)})`;
          c.lineWidth = 1.3 + crackAmt * 1.1;
          c.beginPath();
          c.moveTo(cx - hw * 0.12, baseY - fullH * 0.35);
          c.lineTo(cx - hw * 0.48 * crackAmt, baseY - fullH * (0.28 + 0.18 * crackAmt));
          c.lineTo(cx - hw * 0.78 * crackAmt, baseY - fullH * (0.42 + 0.06 * crackAmt));
          c.moveTo(cx + hw * 0.25, baseY - fullH * 0.45);
          c.lineTo(cx + hw * (0.25 + 0.44 * crackAmt), baseY - fullH * (0.58 + 0.08 * crackAmt));
          c.moveTo(cx + hw * 0.05, baseY - fullH * 0.62);
          c.lineTo(cx - hw * 0.34 * crackAmt, baseY - fullH * 0.76);
          c.stroke();
        }
        c.restore();
      }
      if (meteor && t >= 46 && t < 68) {
        // Вогняно-плазмова оболонка входження в атмосферу навколо падаючого Хенкока
        const mx = (a.x - cam + meteorOx) * S4;
        const my = (gy - meteorOy - 16) * S4;
        c.save();
        c.translate(mx, my - 10);
        c.scale(0.68, 1.18);
        const flame = c.createRadialGradient(0, 12, 6, 0, 0, 108);
        flame.addColorStop(0, 'rgba(255, 250, 210, 0.92)');
        flame.addColorStop(0.35, 'rgba(255, 128, 36, 0.68)');
        flame.addColorStop(0.7, 'rgba(255, 42, 24, 0.24)');
        flame.addColorStop(1, 'rgba(255, 24, 16, 0)');
        c.fillStyle = flame;
        c.beginPath(); c.arc(0, 0, 108, 0, Math.PI * 2); c.fill();
        c.restore();
      }
      if (storm && t >= 34 && t < 118) {
        // Гладкий об'ємний HD-смерч + м'яка грозова хмара (БЕЗ піксельного storm_cloud / lightning_strike!)
        const env = ramp(34, 10) * (1 - ramp(104, 14));
        const baseY = (gy + 2) * S4, topY = 92;
        c.save();
        c.globalAlpha = Math.max(0, env);
        // М'яка грозова хмара зверху з плавними градієнтними шарами
        for (const [ox, oy, rx, ry, al] of [[-95, 16, 130, 52, 0.72], [0, 0, 175, 62, 0.86], [92, 18, 125, 48, 0.72], [-42, 26, 95, 36, 0.62], [44, 24, 98, 38, 0.62]]) {
          const cg = c.createRadialGradient(x + ox, topY + oy, 12, x + ox, topY + oy, rx);
          cg.addColorStop(0, `rgba(26, 36, 58, ${al})`);
          cg.addColorStop(0.65, `rgba(38, 52, 82, ${(al * 0.62).toFixed(2)})`);
          cg.addColorStop(1, 'rgba(38, 52, 82, 0)');
          c.fillStyle = cg;
          c.beginPath(); c.ellipse(x + ox, topY + oy, rx, ry, 0, 0, Math.PI * 2); c.fill();
        }
        c.restore();
        c.save();
        c.globalAlpha = Math.max(0, env);
        // Напівпрозорий конус смерчу
        const cone = c.createLinearGradient(x, baseY, x, topY);
        cone.addColorStop(0, 'rgba(130, 210, 255, 0.24)');
        cone.addColorStop(0.5, 'rgba(84, 146, 224, 0.28)');
        cone.addColorStop(1, 'rgba(42, 66, 118, 0.36)');
        c.fillStyle = cone;
        c.beginPath();
        c.moveTo(x - 36, baseY);
        c.quadraticCurveTo(x - 54, (baseY + topY) * 0.55, x - 140, topY);
        c.lineTo(x + 140, topY);
        c.quadraticCurveTo(x + 54, (baseY + topY) * 0.55, x + 36, baseY);
        c.closePath();
        c.fill();
        // Обертові вихрові кільця вітру всередині смерчу
        for (let k = 0; k < 7; k++) {
          const prog = (k / 7 + (t * 0.032)) % 1;
          const ryPos = baseY - prog * (baseY - topY - 24);
          const rx = 28 + Math.pow(prog, 1.3) * 112;
          const ry = 8 + prog * 18;
          const sway = Math.sin(t * 0.28 + k) * (8 + prog * 12);
          c.strokeStyle = k % 2 ? 'rgba(195, 240, 255, 0.62)' : 'rgba(105, 178, 255, 0.45)';
          c.lineWidth = 2.6 + prog * 2.2;
          c.beginPath();
          c.ellipse(x + sway, ryPos, rx, ry, 0, Math.PI * 0.08, Math.PI * 0.92);
          c.stroke();
          c.strokeStyle = 'rgba(220, 248, 255, 0.22)';
          c.beginPath();
          c.ellipse(x + sway, ryPos, rx, ry, 0, Math.PI * 1.1, Math.PI * 1.9);
          c.stroke();
        }
        c.restore();
      }
    };
    return st;
  }

  // ---------- екран вибору ----------
  drawSelectSprites(g, S) {
    g.fillStyle = 'rgba(10,6,26,0.6)'; g.fillRect(0, 0, VIEW_W, VIEW_H);
    for (let i = 0; i < 2; i++) {
      const s = S.sel[i], sp = this.spr[i], cx = i ? 240 : 80;
      const slot = ROSTER[s.c], col = colors(slot);
      g.fillStyle = 'rgba(20,14,44,0.85)'; g.fillRect(cx - 52, 30, 104, 112);
      g.fillStyle = s.ok ? col[1] : col[0]; g.fillRect(cx - 52, 30, 104, 2); g.fillRect(cx - 52, 140, 104, 2); g.fillRect(cx - 52, 30, 2, 112); g.fillRect(cx + 50, 30, 2, 112);
      const f = { i, ch: slot.ch, st: s.ok ? 'win' : 'stand', t: s.ok ? S.pt + 14 : 0, vx: 0, face: i ? -1 : 1, air: false, stop: 0 };
      const pose = fighterPose(f,this.time), alt = i === 1 && S.sel[0].c === S.sel[1].c;
      sp.buf.clear();
      const atlas = this.atlases[slot.atlas];
      if (isHdAtlas(slot.atlas) && atlas) {
        const id = slot.atlas === 'supergirl-2026'
          ? supergirl2026Frame(f, this.time)
          : maryEmbreyFrame(f, this.time);
        this.pendingDrawSelect.push({
          type: 'hd', atlas, id, x: cx * SCALE, y: 135 * SCALE, face: i ? -1 : 1, scale: s.ok ? 1.31 : 1.46, alt,
        });
      } else {
        if (slot.atlas === 'hancock-street' && atlas) drawStreetHancock(sp.buf, atlas, f, pose, this.time, alt);
        else if (slot.atlas === 'superman-2025' && atlas) drawSuperman2025(sp.buf, atlas, f, pose, this.time, alt);
        else drawChar(sp.buf, slot.ch, solve(pose, BODY[slot.ch]), alt, this.time, f);
        sp.img.data.set(sp.buf.d); sp.x.putImageData(sp.img, 0, 0);
        this.pendingDrawSelect.push({
          type: 'low', sp, x: cx, y: 135, face: i ? -1 : 1, scale: s.ok ? 1.31 : 1.46,
        });
      }
    }
  }

  drawSelectHud(c, S, meta) {
    // Заголовок вибору в стилі SF6 Street Ink
    c.save();
    c.translate(640, 58);
    c.transform(1, 0, -0.14, 1, 0, 0);
    c.fillStyle = '#090812';
    c.fillRect(-230, -34, 460, 50);
    c.strokeStyle = '#00e5ff';
    c.lineWidth = 3;
    c.strokeRect(-230, -34, 460, 50);
    c.restore();
    this.text(c, 'ОБЕРИ ГЕРОЯ', 640, 74, 42, '#ffffff', 'center');

    for (let i = 0; i < 2; i++) {
      const s = S.sel[i], C = ROSTER[s.c], cx = i ? 960 : 320, col = colors(C);
      const accent = i ? '#ff2a7a' : '#00e5ff';
      const who = meta.labels ? meta.labels[i] : 'ГРАВЕЦЬ ' + (i + 1);

      c.save();
      c.translate(cx, 138);
      c.transform(1, 0, -0.14, 1, 0, 0);
      c.fillStyle = '#090812';
      c.fillRect(-110, -18, 220, 28);
      c.fillStyle = accent;
      c.fillRect(i ? 104 : -110, -18, 6, 28);
      c.restore();
      this.text(c, who, cx, 145, 20, accent, 'center');

      this.text(c, (s.ok ? '' : '◄  ') + C.name + (s.ok ? '' : '  ►'), cx, 608, 40, col[0], 'center');
      const title = C.atlas && !this.atlases[C.atlas] ? (this.atlasErrors.has(C.atlas) ? 'Спрайти недоступні' : 'Завантаження…') : C.title;
      this.text(c, title, cx, 640, 20, '#e8e2ff', 'center');
      for (let n = 0; n < ROSTER.length; n++) {
        c.save();
        c.translate(cx + (n - (ROSTER.length - 1) / 2) * 24, 654);
        c.transform(1, 0, -0.22, 1, 0, 0);
        c.fillStyle = n === s.c ? accent : '#4a4068';
        c.fillRect(-9, -3, 18, 6);
        c.restore();
      }
      if (s.ok) this.text(c, 'ГОТОВИЙ!', cx, 196, 30, '#ffe27a', 'center');
    }

    // Діагональний мазок під центральним VS
    c.save();
    c.strokeStyle = '#ff2a7a';
    c.lineWidth = 10;
    c.beginPath(); c.moveTo(596, 390); c.lineTo(684, 314); c.stroke();
    c.restore();
    this.text(c, 'VS', 640, 372, 66, '#ffffff', 'center');
    this.text(c, ARENAS[S.arena].name.toUpperCase(), 640, 412, 18, '#ffe27a', 'center');
    if (ARENAS.length > 1 && meta.mode !== 'demo' && !S.sel[0].ok) {
      const arenaHint = meta.me === 1 ? 'Арену обирає хост' : meta.inputDevice === 'pad' ? 'RB — змінити арену' : 'E — змінити арену';
      this.text(c, arenaHint, 640, 437, 16, '#e8e2ff', 'center');
    }
    if (S.sel[0].ok && S.sel[1].ok) this.text(c, 'Починаємо…', 640, 692, 26, '#00e5ff', 'center');
    else if (meta.hint) this.text(c, meta.hint, 640, 692, 20, '#cfc6ee', 'center');
  }

  // ---------- HUD (Street Fighter 6 Urban Street Ink, плавний HD) ----------
  text(c, str, x, y, size, color, align = 'left', stroke = true, italic = false) {
    c.font = `${italic ? 'italic ' : ''}900 ${size}px ${FONT}`;
    c.textAlign = align;
    c.textBaseline = 'alphabetic';
    if (stroke) {
      c.lineJoin = 'round';
      c.lineCap = 'round';
      c.lineWidth = Math.max(3.5, size / 5.8);
      c.strokeStyle = 'rgba(7, 6, 13, 0.92)';
      c.strokeText(str, x, y);
    }
    c.fillStyle = color;
    c.fillText(str, x, y);
  }

  skewRect(c, x, y, w, h, skew, fill, stroke = null, lw = 2) {
    c.beginPath();
    c.moveTo(x + skew, y);
    c.lineTo(x + w + skew, y);
    c.lineTo(x + w, y + h);
    c.lineTo(x, y + h);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.lineJoin = 'round'; c.lineWidth = lw; c.strokeStyle = stroke; c.stroke(); }
  }

  drawPortraitBadge(c, slotIdx, i, accent, secondary, lowHp = false) {
    // Гострокутний трикутний щит як на [Image #2]: контур й патьоки малюються ПІД портретом, а голова чисто виступає поверх верхнього краю!
    const dir = i ? -1 : 1;
    const outerX = i ? 1252 : 28;
    const topY = 26;
    const innerX = outerX + dir * 134;
    const innerY = 48;
    const tipX = outerX + dir * 64;
    const tipY = 122;

    c.save();
    // Пульсуюче тривожне свічення при критичному здоров'ї (<= 25 HP)
    const dangerPulse = lowHp ? (0.55 + 0.45 * Math.sin(this.time * 0.24)) : 0;
    const mist = c.createRadialGradient(tipX, tipY - 12, 8, tipX, tipY - 12, lowHp ? 82 : 74);
    if (lowHp) {
      mist.addColorStop(0, `rgba(255, 42, 68, ${(0.52 * dangerPulse + 0.16).toFixed(2)})`);
      mist.addColorStop(0.55, 'rgba(255, 22, 48, 0.22)');
    } else {
      mist.addColorStop(0, i ? 'rgba(255, 224, 102, 0.42)' : 'rgba(0, 229, 255, 0.40)');
      mist.addColorStop(0.55, i ? 'rgba(255, 42, 122, 0.24)' : 'rgba(255, 224, 102, 0.20)');
    }
    mist.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = mist;
    c.fillRect(Math.min(outerX, innerX) - 24, 0, 185, 165);

    // Кольоровий фон трикутника
    c.beginPath();
    c.moveTo(outerX, topY);
    c.lineTo(innerX, innerY);
    c.lineTo(tipX, tipY);
    c.closePath();
    const bgGrad = c.createLinearGradient(outerX, topY, tipX, tipY);
    bgGrad.addColorStop(0, accent);
    bgGrad.addColorStop(1, i ? '#7c1244' : '#094e72');
    c.fillStyle = bgGrad;
    c.fill();

    // Краплі фарби, що стікають прямо з нижніх ребер трикутника (без зависання в повітрі)
    const edgePt = (ax, ay, bx, by, t) => [ax + (bx - ax) * t, ay + (by - ay) * t];
    const [d1x, d1y] = edgePt(outerX, topY, tipX, tipY, 0.56);
    const [d2x, d2y] = edgePt(tipX, tipY, innerX, innerY, 0.14);
    const [d3x, d3y] = edgePt(tipX, tipY, innerX, innerY, 0.26);
    for (const [bx, by, len, w, col] of [
      [d1x, d1y, 26, 3.2, accent],
      [d2x, d2y, 24, 3.4, secondary],
      [d3x, d3y, 15, 2.5, secondary],
    ]) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.lineCap = 'round';
      c.beginPath(); c.moveTo(bx, by - 1); c.lineTo(bx, by + len); c.stroke();
    }

    // Товста чорнильна рамка трикутника МАЛЮЄТЬСЯ ДО портрета — верхня лінія не ріже голову/шапку!
    c.beginPath();
    c.moveTo(outerX, topY);
    c.lineTo(innerX, innerY);
    c.lineTo(tipX, tipY);
    c.closePath();
    c.lineJoin = 'miter';
    c.lineWidth = 6.5;
    c.strokeStyle = '#07060d';
    c.stroke();
    c.lineWidth = 1.8;
    c.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    c.stroke();

    // Портрет обрізається лише по нижній V-воронці (трохи всередину, щоб видно контур знизу), а верх вільно виступає
    if (this.portraits) {
      c.save();
      c.beginPath();
      c.moveTo(outerX - dir * 18, -32);
      c.lineTo(innerX + dir * 18, -32);
      c.lineTo(innerX - dir * 4, innerY - 1);
      c.lineTo(tipX, tipY - 3);
      c.lineTo(outerX + dir * 4, topY + 1);
      c.closePath();
      c.clip();

      // slotIdx 0 = Супермен 2025 (дивиться праворуч), slotIdx 1 = Хенкок 4 (дивиться ліворуч)
      const portraitFace = (slotIdx === 1 ? -1 : 1) * (i ? -1 : 1);
      c.translate(tipX + dir * 2, tipY - 5);
      c.scale(portraitFace, 1);
      c.drawImage(this.portraits, slotIdx * 256, 0, 256, 256, -56, -110, 112, 112);
      c.restore();
    }
    c.restore();
  }

  drawHud(c, S, meta) {
    const F = S.F; if (!F) return;
    // Під час кінематографічного фаталіті м'яко приглушуємо бойовий HUD, залишаючи банери яскравими
    const hudAlpha = S.ph === 'finisher' && !S.fin.done ? 0.22 : (S.fin.done ? 0.38 : 1);
    c.save();
    c.globalAlpha = hudAlpha;
    const BW = 412, BH = 21, BY = 45;
    for (let i = 0; i < 2; i++) {
      const f = F[i], slotIdx = S.sel[i].c, C = ROSTER[slotIdx];
      const accent = i ? '#ff2a7a' : '#00e5ff';
      const secondary = i ? '#ffe066' : '#ffe066';
      if (this.hpLag[i] < f.hp) this.hpLag[i] = f.hp; else this.hpLag[i] += (f.hp - this.hpLag[i]) * 0.06;

      // Чорнильна підкладка за ім'ям, HP і DRIVE (як у макеті Image #1)
      const x0 = i ? 702 : 166;
      const skew = i ? -12 : 12;
      c.save();
      this.skewRect(c, x0 - (i ? 12 : 24), 18, BW + 36, 76, skew * 0.9, 'rgba(7, 6, 13, 0.78)');
      c.restore();

      const lag = (this.hpLag[i] / 100) * BW;
      const hp = (f.hp / 100) * BW;

      // Рамка і фон шкали здоров'я
      this.skewRect(c, x0 - 3, BY - 3, BW + 6, BH + 6, skew, '#090812', 'rgba(255,255,255,0.45)', 1.5);
      this.skewRect(c, x0, BY, BW, BH, skew, 'rgba(42, 16, 36, 0.92)');

      // Плавний білий слід шкоди + яскравий градієнт здоров'я
      const lagX = i ? x0 : x0 + BW - lag;
      this.skewRect(c, lagX, BY, lag, BH, skew, '#fff3d6');
      const hpX = i ? x0 : x0 + BW - hp;
      const hpGrad = c.createLinearGradient(x0, BY, x0 + BW, BY);
      if (f.hp <= 25) {
        hpGrad.addColorStop(0, '#ff1844'); hpGrad.addColorStop(1, '#ff7733');
      } else if (i === 0) {
        hpGrad.addColorStop(0, '#00e5ff'); hpGrad.addColorStop(0.45, '#59e8b8'); hpGrad.addColorStop(1, '#ffd24a');
      } else {
        hpGrad.addColorStop(0, '#ffd24a'); hpGrad.addColorStop(0.42, '#ff6d3a'); hpGrad.addColorStop(1, '#ff1c6b');
      }
      this.skewRect(c, hpX, BY, hp, BH, skew, hpGrad);
      if (hp > 6) this.skewRect(c, hpX + 3, BY + 2, hp - 6, 4, skew, 'rgba(255,255,255,0.34)');

      // Ім'я бійця поверх чорної смуги
      const you = meta.me === i ? ' (ВИ)' : '';
      this.text(c, C.name + you, i ? x0 + BW - 22 : x0 + 22, 37, 20, '#ffffff', i ? 'right' : 'left');

      // Реальна детермінована шкала ЗАРЯД (5 сегментів по 100 одиниць, EX/Drive = 2 сегменти, Ультра = 5)
      const driveSegs = 5, segW = 34, segH = 9, segGap = 5;
      const meter = f.meter || 0;
      const fullSegs = Math.floor(meter / 100);
      if (fullSegs > Math.floor((this.lastMeter[i] || 0) / 100)) this.meterFlash[i] = 16;
      this.lastMeter[i] = meter;
      if (this.meterFlash[i] > 0) this.meterFlash[i]--;
      const segPulse = this.meterFlash[i] > 0 ? this.meterFlash[i] / 16 : 0;
      const ultraReady = meter >= 500;
      const driveReady = meter >= 200;
      const driveLabelX = i ? x0 + BW - 14 : x0 + 14;
      const chargeLabel = ultraReady ? 'УЛЬТРА!' : driveReady ? 'ЗАРЯД+' : 'ЗАРЯД';
      const glowK = ultraReady ? 0.55 + 0.45 * Math.sin(this.time * 0.09) : 0;
      const chargeCol = segPulse > 0.35 ? '#ffe066' : ultraReady ? (glowK > 0.4 ? '#ffe88a' : '#ffcf48') : accent;
      c.font = `900 12px ${FONT}`;
      const minLabelGap = Math.ceil(Math.max(c.measureText('УЛЬТРА!').width, c.measureText('ЗАРЯД+').width)) + 26;
      this.text(c, chargeLabel, driveLabelX, BY + BH + 16, 12, chargeCol, i ? 'right' : 'left');
      for (let d = 0; d < driveSegs; d++) {
        const sx = i
          ? x0 + BW - minLabelGap - (d + 1) * segW - d * segGap
          : x0 + minLabelGap + d * (segW + segGap);
        const frac = Math.max(0, Math.min(1, (meter - d * 100) / 100));
        const fillCol = (d === fullSegs - 1 && segPulse > 0.15) ? '#ffffff' : ultraReady ? '#ffe066' : driveReady ? '#2ee8ff' : (i ? '#ff4a8a' : '#25b8e8');
        this.skewRect(c, sx, BY + BH + 7, segW, segH, skew * 0.55, 'rgba(22, 18, 38, 0.9)', fullSegs >= d + 1 ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.28)', 1.2);
        if (frac > 0.02) {
          this.skewRect(c, i ? sx + segW * (1 - frac) : sx, BY + BH + 7, segW * frac, segH, skew * 0.55, fillCol);
        }
      }

      // Медальйони раундів біля центру + лічильник максимального/поточного комбо
      for (let k = 0; k < WINS_NEEDED; k++) {
        const wx = i ? x0 + 38 + k * 24 : x0 + BW - 58 - k * 24;
        const won = S.wins[i] > k;
        this.skewRect(c, wx, BY + BH + 25, 18, 10, skew * 0.5, won ? '#ffe066' : 'rgba(26, 22, 46, 0.9)', won ? '#ff2a7a' : 'rgba(255,255,255,0.3)', 1.5);
      }
      // Бейдж лічильника комбо показуємо лише коли немає великого графіті-бейжда (усуваємо дубль «КОМБО ×5» + «5 УДАРІВ»)
      const mc = this.maxCombo[i];
      const liveN = this.combo[i]?.n || 0;
      if (liveN < 2 && mc >= 2) {
        const comboBadgeX = i ? x0 + 106 : x0 + BW - 106;
        c.save();
        this.skewRect(c, comboBadgeX - 46, BY + BH + 22, 92, 16, skew * 0.5, 'rgba(10, 9, 20, 0.88)', accent, 1.3);
        this.text(c, `МАКС ×${mc}`, comboBadgeX, BY + BH + 34, 11, '#e6e0ff', 'center', false, true);
        c.restore();
      }

      // Рахунок раундів біля центрального таймера (як `1` на Image #1)
      this.skewRect(c, i ? x0 + 4 : x0 + BW - 26, BY + BH + 22, 22, 18, skew * 0.4, '#090812', 'rgba(255,255,255,0.35)', 1.2);
      this.text(c, String(S.wins[i]), i ? x0 + 15 : x0 + BW - 15, BY + BH + 36, 14, '#ffffff', 'center', false);

      // Портрет малюється поверх країв смуги HP для живого багатошарового ефекту
      this.drawPortraitBadge(c, slotIdx, i, accent, secondary, f.hp <= 25);

      // Назва спецприйому з єдиним плавним таймінгом появи (6f), утримання (32f) і згасання (14f)
      const p = this.pop[i];
      if (p) {
        if (++p.t > 52) this.pop[i] = null;
        else {
          const fadeIn = p.t < 6 ? ease(p.t / 6) : 1;
          const fadeOut = p.t > 38 ? (52 - p.t) / 14 : 1;
          const alpha = fadeIn * fadeOut;
          const slide = p.t < 6 ? (1 - fadeIn) * (i ? 18 : -18) : 0;
          const label = p.text.toUpperCase();
          c.save();
          c.globalAlpha = alpha;
          c.font = `900 18px ${FONT}`;
          const tw = Math.min(340, c.measureText(label).width + 24);
          const bx = (i ? x0 + BW - 42 - tw : x0 + 42) + slide;
          this.skewRect(c, bx, 108, tw, 26, -8, 'rgba(10, 8, 22, 0.80)', 'rgba(255, 226, 122, 0.48)', 1.2);
          this.text(c, label, bx + tw / 2, 126, 18, '#ffe27a', 'center', false, true);
          c.restore();
        }
      }

      // Великий SF6 графіті-бейдж комбо (`4 УДАРИ!`)
      const cb = this.combo[i];
      if (cb) {
        if (++cb.t > 105) this.combo[i] = null;
        else {
          const popScale = cb.t < 7 ? 1 + (7 - cb.t) * 0.05 : 1;
          const slide = cb.t < 8 ? (1 - ease(cb.t / 8)) * (i ? 42 : -42) : 0;
          const a = cb.t > 84 ? (105 - cb.t) / 21 : 1;
          const bx = (i ? 1152 : 128) + slide;
          c.save();
          c.globalAlpha = a;
          c.translate(bx, 236);
          c.rotate(i ? 0.06 : -0.06);
          c.scale(popScale, popScale);
          // Графіті-мазок за плашкою
          const splat = c.createRadialGradient(0, 0, 12, 0, 0, 110);
          splat.addColorStop(0, i ? 'rgba(255, 42, 122, 0.55)' : 'rgba(0, 229, 255, 0.55)');
          splat.addColorStop(1, 'rgba(0, 0, 0, 0)');
          c.fillStyle = splat;
          c.fillRect(-115, -55, 230, 110);
          this.skewRect(c, -96, -34, 192, 66, -12, 'rgba(9, 8, 18, 0.90)', accent, 2.5);
          this.text(c, String(cb.n), -58, 14, 52, '#ffe066', 'center', true, true);
          this.text(c, cb.n < 5 ? 'УДАРИ' : 'УДАРІВ', 22, -4, 22, '#ffffff', 'center', true, true);
          this.text(c, `${cb.dmg}% ШКОДИ`, 22, 19, 14, accent, 'center', false, true);
          c.restore();
        }
      }
    }

    // Центральний трафаретний таймер + червоний мазок + бейдж раунду
    const sec = Math.max(0, Math.ceil(S.timer / 60));
    c.save();
    const timerMist = c.createRadialGradient(640, 52, 6, 640, 52, 62);
    timerMist.addColorStop(0, 'rgba(255, 224, 102, 0.34)');
    timerMist.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = timerMist;
    c.fillRect(574, 0, 132, 114);
    c.fillStyle = '#e81e54';
    c.beginPath(); c.moveTo(598, 88); c.lineTo(676, 16); c.lineTo(686, 26); c.lineTo(608, 94); c.closePath(); c.fill();
    this.skewRect(c, 598, 25, 84, 56, -9, 'rgba(9, 8, 18, 0.94)', 'rgba(255, 255, 255, 0.45)', 2);
    if (S.training) {
      this.text(c, '∞', 640, 69, 44, '#00e5ff', 'center');
      this.text(c, 'ТРЕНАЖЕР', 640, 96, 11.5, '#ffe27a', 'center');
    } else {
      this.text(c, String(sec).padStart(2, '0'), 640, 68, 42, sec <= 10 ? '#ff3a66' : '#ffffff', 'center');
      this.text(c, `РАУНД ${S.round}`, 640, 96, 12, '#ffe27a', 'center');
    }
    c.restore();

    // Історія вводу ліворуч (режим «Тренування»)
    if (meta.showHistory && meta.inputHistory?.length) {
      c.save();
      const list = meta.inputHistory.slice(0, 9);
      this.skewRect(c, 18, 152, 148, 22 + list.length * 24, -6, 'rgba(9, 8, 18, 0.78)', 'rgba(0, 229, 255, 0.35)', 1.5);
      this.text(c, 'ВВІД', 30, 170, 12, '#00e5ff', 'left', false);
      list.forEach((item, idx) => {
        const ry = 194 + idx * 24;
        this.text(c, item.dir || '·', 30, ry, 15, '#ffe066', 'left', false);
        this.text(c, item.act || '', 58, ry, 14, item.color || '#ffffff', 'left', false);
        if (item.frames > 1) this.text(c, `${item.frames}f`, 154, ry, 11.5, '#a79cd0', 'right', false);
      });
      c.restore();
    }

    if (meta.ping != null) this.text(c, `пінг ${meta.ping} мс`, 640, 122, 14, '#a79cd0', 'center');

    // Візуальні інтро-плашки героїв перед «РАУНД 1»
    if (S.ph === 'intro' && S.round === 1 && !S.training && S.pt < 86) {
      const slideIn = ease(S.pt / 14);
      const slideOut = S.pt > 68 ? ease((S.pt - 68) / 18) : 0;
      const alpha = 1 - slideOut;
      if (alpha > 0.02) {
        for (let i = 0; i < 2; i++) {
          const ch = F[i].ch;
          const accents = ['#00e5ff', '#ff9c54', '#66d9ff', '#ffe066'];
          const accent = accents[ch] || '#00e5ff';
          const title = ROSTER[S.sel[i].c].name;
          const subtitle = CHARS[ch].title.toUpperCase();
          const dir = i ? 1 : -1;
          const off = ((1 - slideIn) + slideOut) * 320 * dir;
          const bx = (i ? 954 : 326) + off;
          c.save();
          c.globalAlpha = alpha;
          this.skewRect(c, bx - 150, 174, 300, 56, i ? -12 : 12, 'rgba(9, 8, 18, 0.88)', accent, 2.2);
          this.text(c, title, bx, 200, 24, '#ffffff', 'center', true, true);
          this.text(c, subtitle, bx, 221, 13, accent, 'center', false);
          c.restore();
        }
      }
    }

    // Нижня напівпрозора панель підказок (предмет або керування)
    if (S.ph === 'fight' && meta.mode !== 'demo') {
      const arena = ARENAS[S.arena];
      const items = arenaProps(arena);
      let nearItem = null;
      for (const f of F) {
        if (meta.me >= 0 && meta.me !== f.i) continue;
        for (let idx = 0; idx < items.length; idx++) {
          if (S.props[idx] && Math.abs(f.x - items[idx].x) <= PROP_RANGE) {
            nearItem = items[idx];
            break;
          }
        }
        if (nearItem) break;
      }
      const isPad = meta.inputDevice === 'pad';
      const activeIdx = meta.me >= 0 ? meta.me : 0;
      const activeMeter = F[activeIdx]?.meter || 0;
      const meterHint = activeMeter >= 500
        ? (isPad ? ' · A+B УЛЬТРА!' : meta.mode === 'local' ? ' · K+H УЛЬТРА!' : ' · K+L УЛЬТРА!')
        : activeMeter >= 200
          ? (isPad ? ' · X+A DRIVE' : meta.mode === 'local' ? ' · P+K DRIVE' : ' · J+K DRIVE')
          : '';
      const stripLabel = nearItem
        ? `${nearItem.name.toUpperCase()} · ${isPad ? 'RB / VIEW — КИНУТИ' : (meta.mode === 'local' ? 'E / PgDn' : 'E') + ' — КИНУТИ'}`
        : isPad
          ? `X / A / B · LB ЗАХВАТ · RT БЛОК · RB ОБ’ЄКТ${meterHint}`
          : (meta.mode === 'local' ? `P · K · H · U ЗАХВАТ · БЛОК · E ОБ’ЄКТ${meterHint}` : `J / K / L · U ЗАХВАТ · ↓→ P ЗІР · E ОБ’ЄКТ${meterHint}`);
      const stripColor = nearItem ? (nearItem.color || '#ffe27a') : '#dcd6f7';
      const stripCx = S.training ? 445 : 640;
      const parts = stripLabel.split(' · ').map((s) => s.trim()).filter(Boolean);
      c.save();
      c.font = `800 12.5px ${FONT}`;
      const widths = parts.map((p) => c.measureText(p).width + 18);
      const totalW = Math.min(720, widths.reduce((a, b) => a + b, 0) + Math.max(0, parts.length - 1) * 8 + 16);
      let cursorX = stripCx - totalW / 2 + 8;
      this.skewRect(c, stripCx - totalW / 2, 682, totalW, 28, -8, 'rgba(9, 8, 18, 0.76)', nearItem ? stripColor : 'rgba(255, 255, 255, 0.16)', 1.3);
      for (let pi = 0; pi < parts.length; pi++) {
        const pw = widths[pi];
        this.skewRect(c, cursorX, 687, pw, 18, -5, 'rgba(255, 255, 255, 0.08)', 'rgba(255, 255, 255, 0.22)', 1.0);
        this.text(c, parts[pi], cursorX + pw / 2 - 2, 700, 12, stripColor, 'center', false);
        cursorX += pw + 8;
      }
      c.restore();
    }

    // Відновлюємо повну прозорість для банерів фаталіті та перемоги
    c.restore();

    // Банери бою
    const b = this.banner;
    if (b) {
      if (++b.t > b.dur || (b.finishHint && S.ph !== 'finish')) this.banner = null;
      else {
        const s = b.t < 8 ? 1.6 - 0.6 * ease(b.t / 8) : 1, a = b.dur - b.t < 10 ? (b.dur - b.t) / 10 : 1;
        c.globalAlpha = a;
        if (b.finishHint) {
          const blink = Math.floor(b.t / 14) % 2;
          this.text(c, b.text, 640, 210, Math.round(84 * s), blink ? '#ff2a7a' : '#ffffff', 'center');
          const h = b.finishHint, me = meta.me == null || meta.me < 0 || meta.me === h.w || meta.mode !== 'online';
          if (me) {
            const isPad = meta.inputDevice === 'pad';
            const keys = isPad ? ['B', 'A', 'X'] : (meta.mode === 'local' && h.w === 1 ? ['Num3 /', 'Num4 ;', 'Num5 ′'] : ['L', 'H', 'J']);
            const moves = FINISHERS[F[h.w].ch].map((fin, i) => keys[i] + ' — ' + fin.name);
            this.text(c, moves.join('   ·   '), 640, 262, 21, '#ffe27a', 'center');
            this.text(c, isPad ? 'Клавіатура: L / H / J' : 'Геймпад Xbox: B / A / X', 640, 319, 18, '#e8e2ff', 'center');
          }
          const left = Math.max(0, 1 - S.pt / FINISH_TIME);
          this.skewRect(c, 440, 280, 400, 14, -6, '#090812', '#00e5ff', 1.5);
          this.skewRect(c, 443, 283, 394 * left, 8, -4, '#ff2a7a');
        } else {
          this.text(c, b.text, 640, 330, Math.round(110 * s), b.color, 'center');
          if (b.sub) this.text(c, b.sub, 640, 384, 34, '#ffffff', 'center');
        }
        c.globalAlpha = 1;
      }
    }
    if (S.ph === 'finisher' || (S.ph === 'matchEnd' && S.fin.done)) {
      const fin = FINISHERS[S.F[S.fin.by].ch][S.fin.variant];
      if (S.ph === 'matchEnd' || S.fin.t >= fin.gone) {
        this.text(c, 'ФАТАЛІТІ', 640, 206, 78, '#ff2a7a', 'center');
        this.text(c, '«' + fin.name + '»', 640, 254, 36, '#ffe27a', 'center');
      }
    }
    if (S.ph === 'matchEnd' && S.win >= 0) {
      const C = ROSTER[S.sel[S.win].c];
      this.text(c, C.name + ' ПЕРЕМАГАЄ', 640, 326, 47, colors(C)[0], 'center');
      const ready = S.training ? S.pt > 60 : S.pt > 100;
      if (ready && Math.floor(S.pt / 30) % 2) {
        this.text(c, meta.rematchHint || (S.training ? 'J — продовжити тренування' : 'Удар рукою — реванш'), S.training ? 445 : 640, 682, S.training ? 24 : 30, '#ffffff', 'center');
      }
    }
  }
}
