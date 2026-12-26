// Рендерер: арена 320x180 та спрайти з масштабом DETAIL на полотні 1280x720, поверх — HUD і написи.
import { VIEW_W, VIEW_H, STAGE_W, FLOOR_Y, INTRO_FIGHT, FINISH_TIME, WINS_NEEDED, debugBoxes, mv as simMv } from '../sim/core.js';
import { CHARS, ROSTER, FINISHERS } from '../sim/data.js';
import { ARENAS, PROP_RANGE, arenaProps } from '../sim/arenas.js';
import { DETAIL, PixBuf, SPR_W, SPR_H, SPR_OX, SPR_OY } from './pixel.js';
import { POSES, BODY, fighterPose, lerpPose, solve } from './rig.js';
import { impactEvent, stagePositions, stagePose } from './motion.js';
import { drawChar, UI_COLORS } from './characters.js';
import { buildStage, drawStage, drawProp, drawProps, drawPropBreak, drawHydrantSpill, loadRooftopArt, ROOFTOP_PUDDLES } from './stage.js';
import { drawStreetHancock, loadStreetHancock, loadStreetHancockHd, streetHancockFrame, hkStrikePoint, hkRetreat } from './hancock-street-atlas.js';
import { drawSuperman2025, loadSuperman2025, loadSuperman2025Hd, superman2025Frame, sm25StrikePoint, sm25LimbPoint, sm25Retreat, SM25_EYES } from './superman-2025-atlas.js';
import { createCapeState, updateCapeTrail, shouldShowCapeTrail, drawSupermanCapeTrail } from './superman-cape-trail.js';
import { loadAllIdleRigs, drawLbsIdleRig, LBS_IDLE_CELL, LBS_IDLE_ANCHOR_X, LBS_IDLE_ANCHOR_Y } from './lbs-idle-configs.js';
import { drawHdFighter, ensureAltSrc } from './hd-atlas.js';
import { loadSupergirl2026, supergirl2026Frame, SG26_EYES, SG26_MOUTH, sg26StrikePoint } from './supergirl-2026-atlas.js';
import { loadMaryEmbrey, maryEmbreyFrame, maryStrikePoint } from './mary-embrey-atlas.js';
import { updateCamera } from './camera.js';
import { drawHdFxItem as _drawHdFxItem } from './fx-hd.js';
import { introState as _introState, finisherState as _finisherState, newFighterFinisher as _newFighterFinisher, alternateFinisher as _alternateFinisher } from './finishers.js';
import { drawSelectSprites as _drawSelectSprites, drawSelectHud as _drawSelectHud, text as _text, skewRect as _skewRect, drawPortraitBadge as _drawPortraitBadge, drawHud as _drawHud } from './hud.js';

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
  'hancock-street': loadStreetHancockHd,
  'superman-2025': loadSuperman2025Hd,
  'supergirl-2026': loadSupergirl2026,
  'mary-embrey': loadMaryEmbrey,
};
const isHdAtlas = id => id === 'supergirl-2026' || id === 'mary-embrey' || id === 'superman-2025' || id === 'hancock-street';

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
  if (f.st === 'atk' && f.air && CHARS[f.ch].moves[f.mv]?.a === 'airP') rot = f.face * 0.35;
  // 2d) У «Криптоніанській каруселі» (захват Супергьорл) жертва злегка відхиляється у повітрі й перекидається, а не стоїть стовпом на спині
  if (f.st === 'grab_vic' && vic && vic.ch === 2 && vic.st === 'grab_att' && vic.t >= 18 && vic.t <= 48) {
    const p = (vic.t - 18) / 30;
    rot = -f.face * (0.48 + p * 0.95);
    visLift += 6 + Math.sin(p * Math.PI) * 8;
  }
  // 2e) У «Грозовому вихорі» (захват Мері Ембрі) жертва закручується у смерчі та різко падає об бетон
  if (f.st === 'grab_vic' && vic && vic.ch === 3 && vic.st === 'grab_att' && vic.t >= 14 && vic.t <= 45) {
    if (vic.t < 39) {
      rot = -f.face * (0.28 + Math.sin((vic.t - 14) * 0.52) * 0.42);
    } else {
      const k = (vic.t - 39) / 6;
      rot = -f.face * (0.45 + k * 0.85);
    }
  }
  if (f.st === 'dash' && f.dd < 0 && f.t < 11) visLift += 5 * Math.sin(Math.PI * f.t / 11);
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
    this.atlases = {};
    this.atlasErrors = new Set();
    this.idleRigs = {};
    this.vfxAtlas = null;
    this.portraits = null;
    this.loadDone = 0;
    this.loadTotal = 3 + Object.keys(atlasLoaders).length;
    this.loadFailed = new Set();
    this.onLoadProgress = null;
    loadAllIdleRigs((id, rig) => { this.idleRigs[id] = rig; });
    this._startAssetLoads();
    this.reset();
  }

  // U-5: відстеження прогресу завантаження ресурсів і повторна спроба для невдалих файлів
  getLoadState() {
    const total = Math.max(1, this.loadTotal);
    const done = Math.min(total, this.loadDone);
    const failed = [...this.loadFailed];
    return {
      done,
      total,
      pct: Math.round((done / total) * 100),
      ready: done >= total && failed.length === 0,
      failed,
    };
  }

  _trackLoad(key, promise, onOk) {
    promise.then((res) => {
      this.loadFailed.delete(key);
      onOk(res);
    }).catch((err) => {
      this.loadFailed.add(key);
      if (key.startsWith('atlas:')) this.atlasErrors.add(key.slice(6));
      console.error('Не вдалося завантажити ресурс', key, err);
    }).finally(() => {
      this.loadDone++;
      if (this.onLoadProgress) this.onLoadProgress(this.getLoadState());
    });
  }

  _startAssetLoads(onlyKeys = null) {
    const want = (k) => !onlyKeys || onlyKeys.includes(k);
    if (want('rooftopArt')) this._trackLoad('rooftopArt', loadRooftopArt(), (art) => { this.rooftopArt = art; });
    if (want('vfxAtlas')) this._trackLoad('vfxAtlas', loadVfxAtlas(), (v) => { this.vfxAtlas = v; });
    if (want('portraits')) this._trackLoad('portraits', loadPortraits(), (img) => { this.portraits = img; });
    for (const [id, load] of Object.entries(atlasLoaders)) {
      const key = `atlas:${id}`;
      if (want(key)) {
        this.atlasErrors.delete(id);
        this._trackLoad(key, load(), (atlas) => { this.atlases[id] = atlas; });
      }
    }
  }

  retryFailedLoads() {
    const keys = [...this.loadFailed];
    if (!keys.length) return;
    this.loadDone = Math.max(0, this.loadDone - keys.length);
    this.loadFailed.clear();
    if (this.onLoadProgress) this.onLoadProgress(this.getLoadState());
    this._startAssetLoads(keys);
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
    this.throwAt = [-99, -99];
    this.smCapeState = [createCapeState(), createCapeState()];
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
          this.pendingHdFx.push({ kind: 'impact', x: e.x, y: e.y, dir: 1, heavy: false, t: 0, dur: 9, col: '#8ff4ff' });
          this.shake = Math.max(this.shake, 3);
          break;
        case 'clash':
          for (let i = 0; i < 14; i++) this.spark(e.x, e.y, i % 2 ? '#8ff4ff' : '#ffe27a', 2.6, 14);
          this.pendingHdFx.push({ kind: 'impact', x: e.x, y: e.y, dir: 1, heavy: true, t: 0, dur: 11, col: '#ffe27a' });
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
          const grabNames = ['КРИПТОНСЬКИЙ ПРЕС', 'У НЕБО!', 'КРИПТОНІАНСЬКА КАРУСЕЛЬ', 'ГРОЗОВИЙ ВИХОР'];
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
          this.throwAt[e.i] = this.time;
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
            this.pendingHdFx.push({ kind: 'hd_plasma_burst', x: e.x, y: e.y + 8, t: 0, dur: 18, col: '#ff6a2a', r: 42 });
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
            this.pendingHdFx.push({ kind: 'impact', x: e.x, y: e.y + 2, dir: e.dir || 1, heavy: false, t: 0, dur: 10, col: '#7ae9ff' });
            for (let i = 0; i < 16; i++) this.spark(e.x, e.y, i % 2 ? '#ffe066' : '#7ae9ff', 3.1, 13 + (i % 6));
            this.shake = Math.max(this.shake, 3.4);
          } else if (e.k === 'ac' || e.k === 'barrel' || e.k === 'bench') {
            this.pendingHdFx.push({ kind: 'hd_quake_burst', x: e.x, y: 0, t: 0, dur: 18, col: e.k === 'bench' ? '#e5a964' : '#ffd27a', r: 34 });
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
  drawHdFxItem(c, fx, cam, gy) { return _drawHdFxItem.call(this, c, fx, cam, gy); }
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
  // Малюємо кожну калюжу через окремий малий offscreen-буфер (puddleCv), щоб повністю уникнути
  // бага Chromium/Skia, де clip()+scale(y<0) на головному 1080p полотні обнуляв фон поза еліпсом.
  drawPuddleReflections(c, S, cam, gy, fin) {
    if (S.arena !== 0) return;
    const S4 = 4;
    const items = this.pendingDrawFighters;
    const beamGlows = this.pendingHdBeams;
    if (!this.puddleCv) {
      this.puddleCv = document.createElement('canvas');
      this.puddleCx = this.puddleCv.getContext('2d');
    }
    const pcv = this.puddleCv;
    const pc = this.puddleCx;
    for (const pd of ROOFTOP_PUDDLES) {
      const px = (pd.x - cam) * S4;
      const py = (gy + pd.yOff) * S4;
      const rx = pd.rx * S4;
      const ry = pd.ry * S4;
      if (px + rx < -40 || px - rx > 1320) continue;

      const bw = Math.ceil(rx * 2 + 8);
      const bh = Math.ceil(ry * 2 + 8);
      if (pcv.width < bw) pcv.width = bw;
      if (pcv.height < bh) pcv.height = bh;
      const ox = bw * 0.5, oy = bh * 0.5;
      pc.setTransform(1, 0, 0, 1, 0, 0);
      pc.globalCompositeOperation = 'source-over';
      pc.globalAlpha = 1;
      pc.clearRect(0, 0, bw, bh);

      pc.save();
      pc.beginPath();
      pc.ellipse(ox, oy, rx, ry, 0, 0, Math.PI * 2);
      pc.clip();

      // Перевернуте сплющене відображення бійців, що стоять поряд із калюжею
      const wave = Math.sin(this.time * 0.11 + pd.x * 0.05) * 1.4;
      for (const item of items) {
        const isHiRes = item.type === 'hd' || item.type === 'lbs-idle';
        const ix = (isHiRes ? item.x / SCALE : item.x) * S4;
        if (Math.abs(ix - px) > rx + 65) continue;
        pc.save();
        pc.globalAlpha = 0.22;
        pc.translate(ox + (ix - px) + wave, oy - 2);
        pc.scale(item.face * (item.scale || 1), -0.26 * (item.scale || 1));
        if (item.type === 'hd') {
          const cellW = item.atlas?.cellW || 432, cellH = item.atlas?.cellH || 432;
          const cols = item.atlas?.cols || 8;
          const [apx, apy] = item.atlas?.anchors?.[item.id] || item.atlas?.defaultAnchor || [cellW * 0.5, cellH * 0.92];
          const page = item.atlas?.pages ? item.atlas.pages.find((p) => item.id >= p.start && item.id < p.start + p.count) : null;
          const localId = page ? item.id - page.start : item.id;
          const sx = (localId % cols) * cellW, sy = Math.floor(localId / cols) * cellH;
          const src = item.alt ? ensureAltSrc(item.atlas, page) : (page ? page.img : item.atlas?.img);
          if (src) pc.drawImage(src, sx, sy, cellW, cellH, -apx * (4 / SCALE), -apy * (4 / SCALE), cellW * (4 / SCALE), cellH * (4 / SCALE));
        } else if (item.type === 'lbs-idle') {
          const src = item.alt ? item.rig?.altBody : item.rig?.body;
          if (src) pc.drawImage(src, -LBS_IDLE_ANCHOR_X * (4 / SCALE), -LBS_IDLE_ANCHOR_Y * (4 / SCALE), LBS_IDLE_CELL * (4 / SCALE), LBS_IDLE_CELL * (4 / SCALE));
        } else {
          pc.scale(S4 / DETAIL, S4 / DETAIL);
          pc.drawImage(item.sp.c, -SPR_OX, -SPR_OY);
        }
        pc.restore();
      }

      // Кольорові бліки променів (тепловий зір / заморозка / сонце) у воді калюжі
      if (beamGlows.length || (S.ph === 'finisher' && S.F[S.fin.by]?.ch === 0)) {
        const isIce = S.ph === 'finisher' && S.fin.variant === 1;
        const isSun = S.ph === 'finisher' && S.fin.variant === 2;
        const col = isIce ? 'rgba(130, 232, 255, 0.34)' : isSun ? 'rgba(255, 224, 118, 0.38)' : 'rgba(255, 62, 72, 0.30)';
        const gg = pc.createRadialGradient(ox, oy, 2, ox, oy, rx * 0.9);
        gg.addColorStop(0, col);
        gg.addColorStop(1, 'rgba(0,0,0,0)');
        pc.fillStyle = gg;
        pc.fillRect(ox - rx, oy - ry, rx * 2, ry * 2);
      }

      // Круги на воді від приземлень/ударів/ривків поруч із калюжею
      for (const rp of this.puddleRipples) {
        if (Math.abs(rp.px - pd.x) > 1) continue;
        const k = rp.t / rp.dur;
        pc.globalAlpha = (1 - k) * 0.58 * rp.k;
        pc.strokeStyle = '#e8f6ff';
        pc.lineWidth = Math.max(0.9, 2.2 * (1 - k));
        pc.beginPath();
        pc.ellipse(ox, oy, rx * (0.2 + k * 0.85), ry * (0.25 + k * 0.78), 0, 0, Math.PI * 2);
        pc.stroke();
      }
      pc.restore();

      c.drawImage(pcv, 0, 0, bw, bh, px - ox, py - oy, bw, bh);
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
    this.lastMeta = meta;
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
    // F-3: одразу після зникнення жертви вмикаємо переможну позу й легке осідання пилу (без довгого статичного хвоста)
    if (fin && S.ph === 'finisher' && !S.fin.done) {
      const winner = F[S.fin.by];
      const v = S.fin.variant || 0;
      const finMeta = winner && FINISHERS[winner.ch]?.[v];
      if (finMeta && S.fin.t >= finMeta.gone) {
        const winFrame = winner.ch === 0 ? (61 + v) : winner.ch === 1 ? ([78, 79, 80][v] ?? 78) : ([62, 63, 64][v] ?? 62);
        const cur = fin.pose[winner.i] || (fin.pose[winner.i] = {});
        cur.atlasFrame = winFrame;
        if ((S.fin.t - finMeta.gone) % 9 === 0) {
          const victim = F[1 - S.fin.by];
          if (victim) this.spark(victim.x, 4, 'rgba(220,210,196,0.65)', 1.2, 4);
        }
      }
    }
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
        if (f.st === 'walk' || (f.st === 'dash' && f.dd > 0)) {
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
      const lead = (f) => ['atk', 'drive', 'grab_att', 'ultra_att'].includes(f.st);
      const order = lead(F[0]) && !lead(F[1]) ? [1, 0] : [0, 1];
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
    // V-6: приглушений локальний спалах замість забілювання екрану, з повагою до reducedFx / prefers-reduced-motion
    if (this.flash > 0) {
      const reduced = !!this.lastMeta?.reducedFx;
      const a = reduced ? Math.min(0.12, this.flash * 0.04) : Math.min(0.32, this.flash * 0.08);
      gx.fillStyle = `rgba(255,255,255,${a})`;
      gx.fillRect(0, 0, VIEW_W, VIEW_H);
      this.flash -= 1;
    }

    if (S.ph === 'select') this.drawSelectSprites(g, S);

    const { ox, oy, z, dw, dh, zx, zy } = updateCamera.call(this, S, F, cam, gy, fin, SCALE);
    const c = this.ctx;
    c.imageSmoothingEnabled = false;
    c.fillStyle = '#07060d'; c.fillRect(0, 0, this.cv.width, this.cv.height);
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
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
      // V-8: легкий атмосферний серпанок між фоном і бійцями — піднімає контраст темних силуетів Хенкока й Мері
      if (S.ph !== 'select') {
        const outW = VIEW_W * SCALE, outH = VIEW_H * SCALE;
        c.save();
        const hz = c.createLinearGradient(0, outH * 0.34, 0, outH * 0.90);
        if (S.arena === 1) {
          hz.addColorStop(0, 'rgba(218, 232, 255, 0)');
          hz.addColorStop(0.55, 'rgba(255, 224, 196, 0.08)');
          hz.addColorStop(1, 'rgba(255, 224, 196, 0)');
        } else {
          hz.addColorStop(0, 'rgba(255, 200, 160, 0)');
          hz.addColorStop(0.58, 'rgba(255, 206, 172, 0.09)');
          hz.addColorStop(1, 'rgba(255, 206, 172, 0)');
        }
        c.fillStyle = hz;
        c.fillRect(0, outH * 0.34, outW, outH * 0.56);
        c.restore();
      }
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
            if (item.capeTrail) drawSupermanCapeTrail(c, { ...item.capeTrail, x: 0, y: 0 });
            drawHdFighter(c, item.atlas, item.id, 0, 0, item.face, item.scale, item.alt, item.post, item.sx || 1, item.sy || 1);
            c.restore();
          } else {
            if (item.capeTrail) drawSupermanCapeTrail(c, item.capeTrail);
            drawHdFighter(c, item.atlas, item.id, item.x, item.y, item.face, item.scale, item.alt, item.post, item.sx || 1, item.sy || 1);
          }
        } else if (item.type === 'lbs-idle') {
          drawLbsIdleRig(c, item.rig, item.x, item.y, item.face, item.tick, item.alt, item.post, item.scale || 1);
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
      const score = `Супермен і Супергьорл ${superman} : ${hancock} Хенкок і Мері   ·   У кімнаті ${roomSuperman} : ${roomHancock}` +
        (meta.scorePending ? '   ·   очікує збереження' : '');
      this.text(c, score, 640, S.ph === 'select' ? 104 : 138, 19, '#ffe27a', 'center');
    }
    this.finPrev = S.ph === 'finisher' ? S.fin.t : null;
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
      const opStorm = (op.ch === 3 && op.st === 'atk' && op.mv === 'm_bolt' && op.t >= 14 && op.t < 26 && Math.abs(f.x - op.x) < 115)
        || (op.ch === 3 && op.st === 'grab_att' && op.t >= 16 && op.t <= 42)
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
    if (atlasId === 'supergirl-2026' || atlasId === 'mary-embrey' || atlasId === 'superman-2025' || atlasId === 'hancock-street') {
      const isMary = atlasId === 'mary-embrey';
      const isSm = atlasId === 'superman-2025';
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
        } else if (isSm) {
          this.pendingHdBackFx.push({ kind: 'aura', x: worldX, y: f.y + 32, rx: 92, ry: 140, inner: 'rgba(255, 220, 110, 0.42)', mid: 'rgba(255, 110, 72, 0.16)', ring: 'rgba(255, 232, 130, 0.58)', t: 0, dur: 1 });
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

    const thrown = this.time - this.throwAt[f.i];
    const throwing = !fin && thrown < 14 && ['stand', 'walk', 'crouch'].includes(f.st);
    const frame = fin?.pose[f.i] || (throwing ? { atlasFrame: thrown < 3 ? [55, 53, 55, 55][f.ch] : thrown < 11 ? [53, 51, 53, 53][f.ch] : 14 } : undefined);
    const x = worldX - cam + (frame?.ox || 0);
    const y = gy - this.fighterHeight(S, f) - oy;
    const prevSt = this.previous[f.i];
    const smBrake = this.walkTrack[f.i]?.brake || 0;
    const idleRig = this.idleRigs[atlasId];
    const lbsIdleActive = !!idleRig
      && f.st === 'stand'
      && !fin && !throwing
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
      const yOff = idleRig.cfg.yOffset || 0;
      if (atlasId === 'superman-2025') updateCapeTrail(this.smCapeState[f.i], f, worldX, sp.clothTick, false);
      this.pendingDrawFighters.push({
        type: 'lbs-idle',
        rig: idleRig,
        x: hdActive ? x * SCALE : (Math.round((x + recoilX) * DETAIL) / DETAIL) * SCALE,
        y: hdActive ? y * SCALE + (atlasId === 'superman-2025' ? yOff : 0) : (Math.round((y - visLift) * DETAIL) / DETAIL) * SCALE + yOff,
        face: f.face,
        tick: sp.clothTick,
        alt,
        post: hdPost,
      });
    } else if (hdActive) {
      const braking = f.st === 'stand' && smBrake > 4;
      // M-3: спільна таблиця перехідних поз (crouch→stand #17, block→stand #14, land→stand #17)
      let transId = null;
      if (prevSt && prevSt.prevKind && prevSt.prevKind !== f.st) {
        if (f.st === 'stand' && prevSt.prevKind === 'crouch') prevSt.trans = { id: 17, t: 3 };
        else if (f.st === 'stand' && prevSt.prevKind === 'block') prevSt.trans = { id: 14, t: 2 };
      }
      if (prevSt && f.st === 'stand' && prevSt.landed && f.t < 2) transId = 17;
      else if (prevSt && prevSt.trans && prevSt.trans.t > 0 && f.st === 'stand') {
        transId = prevSt.trans.id;
        prevSt.trans.t--;
      }
      if (prevSt) prevSt.prevKind = f.st;
      const id = hkGrabFrame ?? frame?.atlasFrame ?? transId ?? (atlasId === 'superman-2025'
        ? superman2025Frame(f, sp.clothTick, prevSt?.landed, S.fin?.variant || 0, braking)
        : atlasId === 'hancock-street'
          ? streetHancockFrame(f, sp.clothTick, this.previous[f.i]?.landed, S.fin?.variant || 0, braking)
          : atlasId === 'supergirl-2026'
            ? supergirl2026Frame(f, sp.clothTick, this.previous[f.i]?.landed, S.fin?.variant || 0, braking)
            : maryEmbreyFrame(f, sp.clothTick, this.previous[f.i]?.landed, S.fin?.variant || 0, braking));
      const { rot: hdRot, visLift: hdLift, recoilX: hdRecoil, sx: hdSx, sy: hdSy } = fighterVisualTransform(atlasId, f, S.F[1 - f.i], worldX, prevSt, smBrake);
      // M-4: живе мікродихання для статичних поз (присід, блок, запаморочення, перемога)
      let breathSy = 1, breathSx = 1, hitShakeX = 0;
      if (f.st === 'crouch' || f.st === 'block' || f.st === 'dizzy' || f.st === 'win') {
        const rate = f.st === 'dizzy' ? 0.14 : 0.055;
        const amp = f.st === 'dizzy' ? 0.012 : 0.0055;
        const w = Math.sin(this.time * rate + f.i * 1.9);
        breathSy = 1 + w * amp;
        breathSx = 1 - w * amp * 0.5;
      }
      // M-8: коротке стискання на розвороті (2–3 тіки при зміні face)
      if (prevSt && prevSt.face && prevSt.face !== f.face) prevSt.turnT = 3;
      if (prevSt) prevSt.face = f.face;
      if (prevSt && prevSt.turnT > 0) {
        breathSx *= 0.88 + (3 - prevSt.turnT) * 0.04;
        prevSt.turnT--;
      }
      // M-7: тремтіння жертви ±1.5 px під час hitstop (посилює відчуття ваги удару без зайвих спалахів)
      if (f.stop > 0 && (f.st === 'hit' || f.st === 'air_hit' || f.st === 'bstun')) {
        hitShakeX = (f.stop % 2 === 0 ? 1 : -1) * Math.min(1.6, f.stop * 0.28);
      }
      const smRet = atlasId === 'superman-2025'
        ? -Math.max(0, Math.min(1, (44 - gap) / 10)) * sm25Retreat(id) * f.face
        : atlasId === 'hancock-street'
          ? -Math.max(0, Math.min(1, (44 - gap) / 10)) * hkRetreat(id) * f.face
          : 0;
      const dxPx = (x + hdRecoil + hitShakeX + smRet) * SCALE;
      const dyPx = (y - hdLift) * SCALE;
      let capeTrail = null;
      if (atlasId === 'superman-2025') {
        const cs = updateCapeTrail(this.smCapeState[f.i], f, worldX, sp.clothTick, braking);
        const capeImg = this.idleRigs['superman-2025']?.cape;
        if (capeImg && shouldShowCapeTrail(f, hdPost, id)) {
          capeTrail = {
            img: capeImg,
            x: dxPx,
            y: dyPx,
            face: f.face,
            scale: frame?.scale || 1,
            lagX: cs.lagX,
            lagY: cs.lagY,
            turnSnap: cs.turnSnap,
            time: sp.clothTick,
            crouch: f.st === 'crouch' || f.st === 'block' && f.bc,
          };
        }
      }
      this.pendingDrawFighters.push({
        type: 'hd', atlas, id, x: dxPx, y: dyPx, face: f.face, scale: frame?.scale || 1, alt, post: hdPost, rot: hdRot, sx: hdSx * breathSx, sy: hdSy * breathSy, capeTrail,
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
    if (f.ch === 3 && f.st === 'grab_att') {
      // «Грозовий вихор» Мері Ембрі: смерч підіймає жертву, грозова хмара й блискавка зверху, ударна хвиля на t=46
      const op = S.F[1 - f.i];
      if (op) {
        const lx = op.x, ly = op.y;
        if (f.t >= 14 && f.t <= 44) {
          transientHdFx.push({ kind: 'hd_wind_funnel', x: lx, y: 0, dir: f.face, scale: 0.92, h: Math.max(70, ly * 2.1 + 78), wTop: 58, wBot: 18, age: f.t, t: 0, dur: 1 });
        }
        if (f.t >= 16 && f.t <= 42) {
          transientHdFx.push({ kind: 'hd_storm_cloud', x: lx, y: 118, scale: 1.02, seed: 31 + f.i, t: f.t - 16, dur: 28 });
        }
        if (f.t >= 21 && f.t <= 36) {
          transientHdFx.push({ kind: 'hd_lightning_bolt', x: lx, y: Math.max(12, ly), h: Math.max(46, 118 - ly), scale: 1.32, seed: Math.floor(f.t / 3) * 11, t: (f.t - 21) % 8, dur: 14 });
        }
        if (f.t === 46) {
          this.pendingHdFx.push({ kind: 'hd_quake_burst', x: lx, y: 0, r: 58, col: 'rgba(155, 224, 255, 0.92)', t: 0, dur: 22 });
          this.pendingHdFx.push({ kind: 'shockwave', x: lx, y: 0, t: 0, dur: 18, col: '#cfe8ff', r: 46 });
          if (S.arena === 0) { this.addSurfaceDecal(lx, 'crack', 22); this.triggerPuddleRipples(lx, 1.25); }
          this.shake = Math.max(this.shake, 5.2);
          this.flash = Math.max(this.flash, 2);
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
      if (f.st !== 'atk') { if (this.fxPrev) this.fxPrev[f.i] = null; continue; }
      const m=simMv(f), age=f.t-m.su;
      const fp = this.fxPrev?.[f.i], once = age >= 0 && !(fp && fp.mv === f.mv && f.t >= fp.t && fp.t - m.su >= 0);
      (this.fxPrev ??= [])[f.i] = { mv: f.mv, t: f.t };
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
      if (!once && (age<0 || age>=m.ac || f.rt>=0)) continue;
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
          if (m.a === 'crossup' && once) this.pendingHdFx.push({ kind: 'shockwave', x: pos[f.i], y: f.y + 30, t: 0, dur: 12, col: '#ffe27a', r: 24 });
          break;
        case 'burst': case 'flare':
          if (m.a === 'flare') {
            // Радіальний «Сонячний спалах» від грудей і піднятих рук (#48) замість овалів на колінах!
            if (once) this.pendingHdFx.push({ kind: 'hd_solar_flare', x: pos[f.i], y: f.y + 34, r: 175, rays: 12, seed: 1, t: 0, dur: 18 });
            if (age % 2 === 0) this.spark(pos[f.i] + (age % 4 ? 14 : -14), f.y + 28, '#ffe89c', 2.8, 10);
          } else {
            if (once) this.pendingHdFx.push({ kind: 'hd_quake_burst', x: pos[f.i], y: 0, r: 54, col: 'rgba(155, 228, 255, 0.90)', t: 0, dur: 16 });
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
          if (once) {
            // H-5: ураганний подих стартує точно на висоті рота SG26_MOUTH[45], а не стегон
            const mp = f.ch === 2 ? SG26_MOUTH[45] : { x: 6, y: 44 };
            this.pendingHdFx.push({ kind: 'hd_wind_funnel', x: pos[f.i] + f.face * (mp.x + 12), y: f.y + mp.y - 2, dir: f.face, scale: 0.62, h: 82, wTop: 34, wBot: 10, age: 0, t: 0, dur: 14 });
          }
          break;
        case 'wall':
          if (once) this.pendingHdFx.push({ kind: 'shockwave', x: pos[f.i] + f.face * 14, y: 0, t: 0, dur: 14, col: '#f4dcc0', r: 28 });
          this.dust(pos[f.i], 2);
          break;
        case 'stormbolt': {
          // H-5: хмара з'являється на замаху (age === 0), а блискавка б'є після неї (на контактному тіку)
          const bx = pos[f.i] + f.face * 50;
          if (age === 0) {
            this.pendingHdFx.push({ kind: 'hd_storm_cloud', x: bx, y: 112, scale: 0.92, seed: this.time, t: 0, dur: 32 });
          }
          if (once) {
            this.pendingHdFx.push({ kind: 'hd_lightning_bolt', x: bx, y: 0, h: 112, scale: 0.90, seed: this.time, t: 0, dur: 18 });
            this.pendingHdFx.push({ kind: 'shockwave', x: bx, y: 0, t: 0, dur: 16, col: '#b8f2ff', r: 34 });
          }
          if (age % 2 === 0) this.spark(bx, 18, '#a4e8ff', 2.8, 10);
          break;
        }
        case 'pull':
          if (once) this.pendingHdFx.push({ kind: 'shockwave', x: pos[f.i] + f.face * 14, y: 28, t: 0, dur: 12, col: '#9ee8ff', r: 22 });
          break;
        case 'slam':
          if (once) this.pendingHdFx.push({ kind: 'shockwave', x: pos[f.i] + f.face * 15, y: 0, t: 0, dur: 16, col: '#f4dcc0', r: 30 });
          this.dust(pos[f.i] + f.face * 15, 10);
          break;
        case 'drop': case 'dive': case 'zenith':
          if (m.a === 'dive') {
            transientHdFx.push({ kind: 'mach_cone', x: pos[f.i] + f.face * 6, y: f.y + 18, dir: f.face, ang: f.face * 0.68, ex: !!f.ex, seed: age, t: 0, dur: 1 });
          } else if (isSm25 && m.a === 'zenith') {
            if (once) this.pendingHdFx.push({ kind: 'shockwave', x: pos[f.i], y: 0, t: 0, dur: 16, col: f.ex ? '#ffe066' : '#e8f4ff', r: 34 });
            transientHdFx.push({ kind: 'zenith_column', x: pos[f.i], y: f.y, h: 64, w: 22, t: 0, dur: 1 });
          } else {
            if (m.a === 'zenith' && once) this.pendingHdFx.push({ kind: 'shockwave', x: pos[f.i], y: 0, t: 0, dur: 14, col: '#f2e0c8', r: 30 });
            transientHdFx.push({ kind: 'zenith_column', x: pos[f.i], y: f.y + 16, h: 68, w: 22, t: 0, dur: 1 });
          }
          break;
      }
    }
  }

  // Бойове інтро перед «РАУНД 1»: приземлення Супермена й розминка Хенкока без втручання в симуляцію.
  finHit(t, n) { const p = this.finPrev == null || this.finPrev > t ? -1 : this.finPrev; return t >= n && p < n; }
  introState(S) { return _introState.call(this, S); }
  finisherState(S, gy = FLOOR_Y) { return _finisherState.call(this, S, gy); }
  newFighterFinisher(S, st, a, d, gy = FLOOR_Y) { return _newFighterFinisher.call(this, S, st, a, d, gy); }
  alternateFinisher(S, st, a, d, gy = FLOOR_Y) { return _alternateFinisher.call(this, S, st, a, d, gy); }
  // ---------- екран вибору ----------
  drawSelectSprites(g, S) { return _drawSelectSprites.call(this, g, S); }
  drawSelectHud(c, S, meta) { return _drawSelectHud.call(this, c, S, meta); }
  text(c, str, x, y, size, color, align = 'left', stroke = true, italic = false) { return _text.call(this, c, str, x, y, size, color, align, stroke, italic); }
  skewRect(c, x, y, w, h, skew, fill, stroke = null, lw = 2) { return _skewRect.call(this, c, x, y, w, h, skew, fill, stroke, lw); }
  drawPortraitBadge(c, slotIdx, i, accent, secondary, lowHp = false) { return _drawPortraitBadge.call(this, c, slotIdx, i, accent, secondary, lowHp); }
  drawHud(c, S, meta) { return _drawHud.call(this, c, S, meta); }
}
