// Рендерер: арена 320x180 та спрайти з масштабом DETAIL на полотні 1280x720, поверх — HUD і написи.
import { VIEW_W, VIEW_H, STAGE_W, FLOOR_Y, INTRO_FIGHT, FINISH_TIME, WINS_NEEDED, debugBoxes } from '../sim/core.js';
import { CHARS, ROSTER, FINISHERS } from '../sim/data.js';
import { ARENAS, PROP_RANGE, arenaProps } from '../sim/arenas.js';
import { DETAIL, PixBuf, SPR_W, SPR_H, SPR_OX, SPR_OY } from './pixel.js';
import { POSES, BODY, fighterPose, lerpPose, solve } from './rig.js';
import { impactEvent, stagePositions, stagePose } from './motion.js';
import { drawChar, UI_COLORS } from './characters.js';
import { buildStage, drawStage, drawProp, drawProps, drawPropBreak, drawHydrantSpill, loadRooftopArt } from './stage.js';
import { drawStreetHancock, loadStreetHancock } from './hancock-street-atlas.js';
import { drawSuperman2025, loadSuperman2025 } from './superman-2025-atlas.js';
import { drawHdFighter } from './hd-atlas.js';
import { loadSupergirl2026, supergirl2026Frame } from './supergirl-2026-atlas.js';
import { loadMaryEmbrey, maryEmbreyFrame } from './mary-embrey-atlas.js';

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
    this.camX = (STAGE_W - VIEW_W) / 2;
    this.banner = null; this.hpLag = [100, 100]; this.pop = [null, null]; this.combo = [null, null]; this.maxCombo = [0, 0];
    this.previous = [null, null];
    this.rigMotion = [{}, {}];
  }

  focusZoom(mag, wx, wy, cam, gy, hold = 5) {
    if (mag < this.zoom.mag && this.zoom.hold > 0) return;
    const sx = Math.max(36, Math.min(VIEW_W - 36, wx - cam));
    const sy = Math.max(28, Math.min(VIEW_H - 28, gy - wy));
    this.zoom = { mag: Math.max(this.zoom.mag, mag), hold: Math.max(this.zoom.hold, hold), x: sx, y: sy };
  }

  footDust(x, dir = 0, n = 6, color = '#9b86ad') {
    for (let i = 0; i < n; i++) {
      const spread = (Math.random() - 0.5) * 1.1;
      const vx = dir ? dir * (0.45 + Math.random() * 0.95) + spread * 0.35 : spread * 1.45;
      this.parts.push({
        x: x + (Math.random() - 0.5) * 10,
        y: 1 + Math.random() * 1.5,
        vx,
        vy: 0.22 + Math.random() * 0.55,
        g: 0.014,
        life: 14 + (i % 6),
        max: 20,
        color,
        s: i % 3 === 0 ? 2 : 1.5,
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
    const dustCol = S.arena === 1 ? '#b7ad9b' : '#9b86ad';
    for (const event of S.ev) {
      const e = impactEvent(event,S.F,pos);
      switch (e.e) {
        case 'hit': {
          const n = e.heavy ? 16 : 9;
          for (let i = 0; i < n; i++) this.spark(e.x, e.y, i % 3 ? '#ffe27a' : '#ffffff', e.heavy ? 3.2 : 2.2, 10 + (i % 6));
          if (e.heavy) {
            for (let i = 0; i < 6; i++) this.spark(e.x, e.y, '#ff8a3a', 1.6, 16);
            this.spawnVfx('crit_hit', e.x, e.y, e.x >= (pos[e.i] ?? e.x) ? 1 : -1, 0.72);
            this.focusZoom(1.055, e.x, e.y, this.camX, gy, 5);
            if (S.arena === 1) { this.parkPulse = Math.max(this.parkPulse, 52); this.spawnParkLeaves(this.camX, gy, 14, e.x); }
          }
          if (e.ko) this.focusZoom(1.08, e.x, e.y, this.camX, gy, 15);
          if (S.F?.[1 - e.i]?.frozen) {
            this.spawnVfx('freeze_ice', pos[1 - e.i], 0, S.F[1 - e.i].face || 1, 0.92);
          }
          this.shake = Math.max(this.shake, e.heavy ? 3.6 : 2); if (e.heavy) this.flash = Math.max(this.flash, 1);
          if (e.n >= 1) this.maxCombo[e.i] = Math.max(this.maxCombo[e.i], e.n);
          if (e.n >= 2) this.combo[e.i] = { n: e.n, dmg: e.dmg, t: 0 };
          break;
        }
        case 'block': for (let i = 0; i < 6; i++) this.spark(e.x, e.y, i % 2 ? '#9fd8ff' : '#ffffff', 1.6, 8); break;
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
          const f = S.F[e.i]; this.footDust(pos[f.i], 0, e.e === 'slam' ? 10 : 8, dustCol);
          if (e.e === 'slam') {
            this.spawnVfx('ground_slam', pos[f.i], 0, f.face || 1, 0.65);
            if (S.arena === 1) { this.parkPulse = Math.max(this.parkPulse, 56); this.spawnParkLeaves(this.camX, gy, 16, pos[f.i]); }
          }
          this.shake = Math.max(this.shake, e.e === 'slam' ? 3 : 2); break;
        }
        case 'dash': {
          const f = S.F?.[e.i];
          this.footDust(pos[e.i], f ? -f.face * (f.dd < 0 ? -1 : 1) : 0, 6, dustCol);
          break;
        }
        case 'grab': {
          const grabNames = ['КРИПТОНСЬКИЙ ПРЕС', 'ВУЛИЧНА РОЗПРАВА', 'КРИПТОНІАНСЬКА КАРУСЕЛЬ', 'КУХОННИЙ НОКАУТ'];
          for (let i = 0; i < 12; i++) this.spark(e.x, e.y, i % 2 ? '#ffe27a' : '#ff4d88', 2.8, 12);
          this.spawnVfx('crit_hit', e.x, e.y, 1, 0.55);
          this.focusZoom(1.06, e.x, e.y, this.camX, gy, 8);
          this.shake = Math.max(this.shake, 2.5);
          this.pop[e.i] = { text: grabNames[e.ch] || 'ЗАХВАТ', t: 0 };
          break;
        }
        case 'parry':
          for (let i = 0; i < 18; i++) this.spark(e.x, e.y, i % 2 ? '#ffe066' : '#ffffff', 3.4, 14);
          this.spawnVfx('zap_hit', e.x, e.y, 1, 0.85);
          this.focusZoom(1.06, e.x, e.y, this.camX, gy, 7);
          this.flash = Math.max(this.flash, 2);
          this.shake = Math.max(this.shake, 3.8);
          this.pop[e.i] = { text: 'КОНТРУДАР!', t: 0 };
          break;
        case 'wall_bounce':
          for (let i = 0; i < 18; i++) this.spark(e.x, e.y, i % 2 ? '#ffe066' : '#8ff4ff', 3.6, 15);
          this.spawnVfx('ground_slam', e.x, 0, e.dir || 1, 0.68);
          this.focusZoom(1.065, e.x, e.y, this.camX, gy, 8);
          if (S.arena === 1) { this.parkPulse = Math.max(this.parkPulse, 34); this.spawnParkLeaves(this.camX, gy, 6); }
          this.shake = Math.max(this.shake, 4.6);
          this.flash = Math.max(this.flash, 2);
          break;
        case 'ex':
          for (let i = 0; i < 12; i++) this.spark(e.x, e.y, i % 2 ? '#ffe066' : '#ffffff', 2.8, 12);
          this.spawnVfx('zap_hit', e.x, e.y, 1, 0.58);
          break;
        case 'drive': {
          const col = e.i ? '#ff2a7a' : '#00e5ff';
          for (let i = 0; i < 18; i++) this.spark(e.x, e.y, i % 3 ? col : '#ffe066', 3.4, 14);
          this.spawnVfx('zap_hit', e.x, e.y, 1, 0.72);
          this.shake = Math.max(this.shake, 2.2);
          this.pop[e.i] = { text: 'DRIVE-ПРОРИВ', t: 0 };
          break;
        }
        case 'drive_break': {
          const col = e.i ? '#ff2a7a' : '#00e5ff';
          for (let i = 0; i < 24; i++) this.spark(e.x, e.y, i % 2 ? col : '#ffffff', 4.0, 16);
          this.spawnVfx('plasma_blast', e.x, e.y, 1, 0.85);
          this.spawnVfx('crit_hit', e.x, e.y, 1, 0.9);
          this.focusZoom(1.07, e.x, e.y, this.camX, gy, 9);
          if (S.arena === 1) { this.parkPulse = Math.max(this.parkPulse, 36); this.spawnParkLeaves(this.camX, gy, 8); }
          this.shake = Math.max(this.shake, 5.2);
          this.flash = Math.max(this.flash, 2);
          this.pop[e.i] = { text: 'ПРОЛОМ БЛОКУ!', t: 0 };
          break;
        }
        case 'ultra': {
          const ultraNames = ['СИЛА КРИПТОНУ!', 'ГНІВ ЛОС-АНДЖЕЛЕСА!', 'СОНЯЧНА БУРЯ!', 'НЕБЕСНИЙ ГНІВ!'];
          for (let i = 0; i < (e.cinematic ? 28 : 16); i++) this.spark(e.x, e.y, i % 2 ? '#ffe066' : '#ff3a66', 3.8, 16);
          this.spawnVfx('crit_hit', e.x, e.y, 1, e.cinematic ? 0.95 : 0.72);
          this.focusZoom(e.cinematic ? 1.07 : 1.05, e.x, e.y, this.camX, gy, e.cinematic ? 10 : 6);
          if (S.arena === 1) { this.parkPulse = Math.max(this.parkPulse, 40); this.spawnParkLeaves(this.camX, gy, 8); }
          this.flash = Math.max(this.flash, e.cinematic ? 3 : 2);
          this.shake = Math.max(this.shake, e.cinematic ? 5.5 : 3.0);
          if (!e.cinematic) this.pop[e.i] = { text: ultraNames[e.ch] || 'УЛЬТРА!', t: 0 };
          break;
        }
        case 'beam': {
          const f = S.F?.[e.i];
          if (f && pos) this.spawnVfx('zap_hit', pos[f.i] + f.face * 8, this.fighterHeight(S, f) + 49, f.face, 0.45, 5);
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
          this.spawnVfx('zap_hit', f.x, f.y + 34, f.face || 1, 0.78);
          for (let i = 0; i < 10; i++) this.spark(f.x, f.y + 30, '#8ff4ff', 2, 12);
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
    this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 0.6, g: 0.12, life, max: life, color, s: 1 });
  }
  dust(x, n) {
    for (let i = 0; i < n; i++) this.parts.push({ x: x + (Math.random() - 0.5) * 14, y: 1, vx: (Math.random() - 0.5) * 1.6, vy: Math.random() * 0.7, g: -0.01, life: 14, max: 14, color: '#9b86ad', s: 2 });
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
    for (const list of [this.pop, this.combo]) for (const x of list) if (x) x.t++;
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

  // ---------- головний кадр ----------
  // ticks — скільки тіків симуляції минуло від попереднього малювання (усі таймери ефектів рахуються в тіках).
  draw(S, meta, ticks = 1) {
    for (let k = 1; k < ticks; k++) this.advance();
    this.time++;
    this.pendingHdBeams = [];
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
    if (this.parkPulse > 0) this.parkPulse--;
    drawStage(g, this.stages[S.arena], cam, t, this.rooftopArt, this.parkPulse);
    if (S.ph === 'fight' || S.ph === 'intro') drawProps(g, S, cam, t, this.rooftopArt);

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
    if (fin && fin.dark > 0) { g.fillStyle = `rgba(8,6,24,${fin.dark})`; g.fillRect(0, 0, VIEW_W, VIEW_H); }
    if (fin && fin.back) fin.back(g, cam);

    if (F) {
      const pos = S.ph === 'finisher' || S.fin.done ? F.map(f=>f.x) : stagePositions(F);
      const gap = Math.abs(pos[1]-pos[0]);
      if (!fin || S.ph === 'intro') for (const f of F) {
        this.previous[f.i] = stagePose(f,F[1-f.i],pos[f.i],gap,t,this.previous[f.i]);
      }
      if (S.ph === 'intro' && S.round === 1 && !S.training && S.pt === 24) {
        for (const f of F) if (f.ch === 0 || f.ch === 2) {
          this.footDust(pos[f.i], 0, 8, S.arena === 1 ? '#b7ad9b' : '#9b86ad');
          this.shake = Math.max(this.shake, 1.4);
        }
      }
      if (S.ph === 'fight') {
        const slideDust = S.arena === 1 ? '#b7ad9b' : '#9b86ad';
        for (const f of F) {
          if (!f.air && (f.st === 'hit' || f.st === 'down' || f.st === 'ko') && Math.abs(f.push) > 1.15 && t % 2 === 0) {
            this.footDust(pos[f.i], -Math.sign(f.push), 2, slideDust);
          }
        }
      }
      // М'які контактні еліптичні тіні точно під ступнями бійців (без «паріння» у повітрі)
      for (const f of F) {
        if (f.hidden || f.st === 'gone') continue;
        const frame = fin?.pose[f.i];
        if (frame?.scale < .68) continue;
        const h = Math.max(0, this.fighterHeight(S, f) + (frame?.oy || 0));
        const k = Math.max(0.32, 1 - h * 0.0085);
        const prone = f.st === 'down' || f.st === 'ko';
        const rx = (prone ? 24 : 16.5) * k;
        const ry = (prone ? 3.2 : 3.4) * k;
        const footX = pos[f.i] + (frame?.ox || 0) - cam;
        g.fillStyle = `rgba(10, 6, 22, ${(0.28 * k).toFixed(2)})`;
        g.beginPath(); g.ellipse(footX, gy - 0.4, rx * 1.18, ry * 1.15, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = `rgba(8, 4, 18, ${(0.46 * k).toFixed(2)})`;
        g.beginPath(); g.ellipse(footX, gy - 0.7, rx * 0.86, ry * 0.78, 0, 0, Math.PI * 2); g.fill();
      }
      // сліди спецприйомів
      this.moveFx(S, g, cam, pos, gy);
      // герої: збираємо в строгому order (атакуючий поверх), незалежно від HD чи legacy-атласу
      const order = F[0].st === 'atk' && F[1].st !== 'atk' ? [1, 0] : [0, 1];
      const heatOrigins = [];
      for (const i of order) heatOrigins[i] = this.drawFighter(gx, S, F[i], cam, fin, pos[i], gap, gy);
      // снаряди, промені, уламки, VFX, fin.front, частинки й flash завжди поверх ОБИДВОХ бійців у lowFx
      for (const p of S.pr) {
        if (p.prop) {
          drawProp(gx, ARENAS[S.arena], p.x - cam, gy - p.y, true, this.rooftopArt, p.k, p.t, Math.sign(p.vx) || 1);
          if ((p.k === 'bench' || p.k === 'trashbin') && t % 3 === 0) {
            this.propDebris(p.k, p.x, p.y, Math.sign(p.vx) || 1, 1);
          }
        }
        else this.drawProj(gx, p, cam, heatOrigins[p.o], gy);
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

    // частинки
    this.parts = this.parts.filter((p) => --p.life > 0);
    for (const p of this.parts) {
      p.x += p.vx; p.y += p.vy; p.vy -= p.g; if (p.y < 0 && p.g > 0) { p.y = 0; p.vy *= -0.4; }
      gx.fillStyle = p.color; gx.globalAlpha = p.life / p.max > 0.4 ? 1 : 0.55;
      gx.fillRect(Math.round(p.x - cam), Math.round(gy - p.y), p.s, p.s);
    }
    gx.globalAlpha = 1;
    if (this.flash > 0) { gx.fillStyle = `rgba(255,255,255,${Math.min(0.8, this.flash * 0.22)})`; gx.fillRect(0, 0, VIEW_W, VIEW_H); this.flash -= 1; }

    if (S.ph === 'select') this.drawSelectSprites(g, S);

    // Композитинг: фон/тіні (low) -> бійці у строгому спільному order (legacy + HD) -> VFX/снаряди/частинки/flash (lowFx) -> hitboxes -> HD beams/truck -> HUD
    const c = this.ctx;
    c.imageSmoothingEnabled = false;
    let ox = 0, oy = 0;
    if (this.shake > 0.3) { ox = Math.round((Math.random() - 0.5) * this.shake) * SCALE; oy = Math.round((Math.random() - 0.5) * this.shake) * SCALE; this.shake *= 0.82; } else this.shake = 0;
    if (this.zoom.hold > 0) this.zoom.hold--;
    else if (this.zoom.mag > 1.001) this.zoom.mag = 1 + (this.zoom.mag - 1) * 0.84;
    else this.zoom.mag = 1;
    const z = this.zoom.mag;
    const dw = VIEW_W * SCALE * z, dh = VIEW_H * SCALE * z;
    const zx = z > 1.001 ? Math.max(VIEW_W * SCALE - dw, Math.min(0, this.zoom.x * SCALE * (1 - z))) : 0;
    const zy = z > 1.001 ? Math.max(VIEW_H * SCALE - dh, Math.min(0, this.zoom.y * SCALE * (1 - z))) : 0;
    c.fillStyle = '#07060d'; c.fillRect(0, 0, this.cv.width, this.cv.height);
    c.drawImage(this.low, zx + ox, zy + oy, dw, dh);

    if (this.pendingDrawFighters.length || this.pendingDrawSelect.length) {
      c.save();
      c.translate(zx + ox, zy + oy);
      c.scale(z, z);
      for (const item of [...this.pendingDrawFighters, ...this.pendingDrawSelect]) {
        if (item.type === 'hd') {
          drawHdFighter(c, item.atlas, item.id, item.x, item.y, item.face, item.scale, item.alt, item.post);
        } else {
          c.save();
          c.imageSmoothingEnabled = false;
          c.translate((Math.round(item.x * DETAIL) / DETAIL) * SCALE, (Math.round(item.y * DETAIL) / DETAIL) * SCALE);
          c.scale(item.face * item.scale * (SCALE / DETAIL), item.scale * (SCALE / DETAIL));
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
    if (this.pendingHdBeams.length || (fin && fin.hd)) {
      c.save();
      c.translate((zx + ox) / UI_SCALE, (zy + oy) / UI_SCALE);
      c.scale(z, z);
      for (const b of this.pendingHdBeams) this.drawDualHeatVision(c, b);
      if (fin && fin.hd) fin.hd(c, cam);
      c.restore();
    }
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
  drawFighter(g, S, f, cam, fin, worldX, gap, gy = FLOOR_Y) {
    if (f.st === 'gone') return;
    const sp = this.spr[f.i], buf = sp.buf, alt = f.i === 1 && S.sel[0].c === S.sel[1].c;
    let pose, oy = 0, post = null;
    if (fin && fin.pose[f.i]) { pose = fin.pose[f.i].pose; oy = fin.pose[f.i].oy || 0; post = fin.pose[f.i].post; }
    else pose = fin ? fighterPose(f,this.time) : this.previous[f.i].pose;
    if (f.hidden) return;
    const atlasId = ROSTER[S.sel[f.i].c].atlas;
    const J = solve(pose, BODY[f.ch]);
    buf.clear();
    if (f.st === 'hit' && f.frozen) post = { tint: [[123,226,255],.72] };
    if (!f.stop || sp.clothTick == null) sp.clothTick = this.time;
    const atlas = this.atlases[atlasId];
    const hdActive = isHdAtlas(atlasId) && !!atlas;
    let hdPost = post ? { ...post } : null;
    if (f.stop > 0 && (f.st === 'hit' || f.st === 'air_hit' || f.st === 'dizzy') && f.stop % 2) hdPost = { ...(hdPost || {}), tint: hdPost?.tint || [[255, 244, 212], 0.24] };
    if (f.st === 'atk' && f.ex && this.time % 4 < 2) hdPost = { ...(hdPost || {}), tint: [[255, 224, 92], 0.34] };
    if (f.st === 'drive') hdPost = { ...(hdPost || {}), tint: [f.i ? [255, 42, 122] : [0, 229, 255], this.time % 4 < 2 ? 0.44 : 0.24] };
    if (f.st === 'ultra_try' || f.st === 'ultra_att') hdPost = { ...(hdPost || {}), tint: [[255, 232, 140], this.time % 4 < 2 ? 0.38 : 0.18] };
    if (f.st === 'atk' && f.mv === 'm_parry' && f.t >= 3 && f.t <= 23 && this.time % 3 < 2) hdPost = { ...(hdPost || {}), tint: [[255, 224, 110], 0.34] };
    if (f.st === 'atk' && f.armorUsed === false && CHARS[f.ch].moves[f.mv].armor && f.t >= CHARS[f.ch].moves[f.mv].armor[0] && f.t < CHARS[f.ch].moves[f.mv].armor[1] && this.time % 4 < 2) hdPost = { ...(hdPost || {}), tint: [[143, 244, 255], 0.35] };

    const frame = fin?.pose[f.i];
    const x = worldX - cam + (frame?.ox || 0);
    const y = gy - this.fighterHeight(S, f) - oy;
    if (hdActive) {
      const id = frame?.atlasFrame ?? (atlasId === 'supergirl-2026'
        ? supergirl2026Frame(f, sp.clothTick, this.previous[f.i]?.landed, S.fin?.variant || 0)
        : maryEmbreyFrame(f, sp.clothTick, this.previous[f.i]?.landed, S.fin?.variant || 0));
      this.pendingDrawFighters.push({
        type: 'hd', atlas, id, x: x * SCALE, y: y * SCALE, face: f.face, scale: frame?.scale || 1, alt, post: hdPost,
      });
    } else {
      if (atlasId === 'hancock-street' && atlas) {
        drawStreetHancock(buf, atlas, f, pose, sp.clothTick, alt, gap, this.previous[f.i]?.landed, frame?.atlasFrame, S.fin?.variant || 0);
      } else if (atlasId === 'superman-2025' && atlas) {
        drawSuperman2025(buf, atlas, f, pose, sp.clothTick, alt, gap, S.fin?.variant || 0, this.previous[f.i]?.landed, frame?.atlasFrame);
      } else drawChar(buf, f.ch, J, alt, sp.clothTick, f);
      if (post) {
        if (post.tint) buf.tint(post.tint[0], post.tint[1]);
        if (post.sil) buf.silhouette(post.sil);
        if (post.dissolve) buf.dissolve(post.dissolve, post.fromTop);
      }
      // спалах білим на кадрах hitstop для того, хто отримав удар + підсвітка броні/EX/Drive/Ultra
      if (f.stop > 0 && (f.st === 'hit' || f.st === 'air_hit' || f.st === 'dizzy') && f.stop % 2) buf.tint([255, 244, 212], 0.24);
      if (f.st === 'atk' && f.ex && this.time % 4 < 2) buf.tint([255, 224, 92], 0.34);
      if (f.st === 'drive') buf.tint(f.i ? [255, 42, 122] : [0, 229, 255], this.time % 4 < 2 ? 0.44 : 0.24);
      if (f.st === 'ultra_try' || f.st === 'ultra_att') buf.tint([255, 232, 140], this.time % 4 < 2 ? 0.38 : 0.18);
      if (f.st === 'atk' && f.mv === 'm_parry' && f.t >= 3 && f.t <= 23 && this.time % 3 < 2) buf.tint([255, 224, 110], 0.34);
      if (f.st === 'atk' && f.armorUsed === false && CHARS[f.ch].moves[f.mv].armor && f.t >= CHARS[f.ch].moves[f.mv].armor[0] && f.t < CHARS[f.ch].moves[f.mv].armor[1] && this.time % 4 < 2) buf.tint([143, 244, 255], 0.35);
      sp.img.data.set(buf.d); sp.x.putImageData(sp.img, 0, 0);
    }
    if (f.st === 'drive' && f.t < 20) {
      g.save();
      g.strokeStyle = f.i ? 'rgba(255, 42, 122, 0.72)' : 'rgba(0, 229, 255, 0.72)';
      g.lineWidth = 2.4;
      g.beginPath();
      g.arc(x + f.face * 4, y - 30, 12 + f.t * 1.4, -Math.PI * 0.45, Math.PI * 0.45, f.face < 0);
      g.stroke();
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
    if (!hdActive) {
      this.pendingDrawFighters.push({ type: 'low', sp, x, y, face: f.face, scale: frame?.scale || 1 });
    }
    if (f.st === 'atk' && f.mv === 'z_frost') {
      const fStart = f.ex ? 12 : 16;
      if (f.t >= fStart && f.t < fStart + 10) {
        const [mouthX, mouthY] = atlasId === 'superman-2025' ? [7.4, 47.0] : [J.head[0] + 4, J.head[1] - 2];
        const mx = x + f.face * mouthX, my = y - mouthY;
        const fi = Math.floor(((f.t - fStart) * 0.8)) % 8;
        if (!this.drawVfxSprite(g, 'frost_breath', fi, mx, my, f.face, f.ex ? 0.56 : 0.48)) {
          for (let i = 0; i < 90; i++) {
            const k = ((i * 23 + f.t * 9) % 90) / 90;
            g.fillStyle = i % 3 ? '#80e8ffbf' : '#ffffff';
            g.fillRect(mx + f.face * 34 * k, my + k * (7 + 11 * Math.sin(i * 22)), 2, 1.5);
          }
        }
      }
    }
    if ((f.st === 'grab_att' && f.t >= 22 && f.t <= 37 || f.st === 'ultra_att' && f.t >= 22 && f.t <= 42) && atlasId === 'superman-2025') {
      const sx = Math.round(x * DETAIL) / DETAIL, sy = Math.round(y * DETAIL) / DETAIL;
      const isUltra = f.st === 'ultra_att';
      this.pendingHdBeams.push({
        xL: sx + f.face * 1.15, yL: sy - 51.4,
        xR: sx + f.face * 2.88, yR: sy - 51.4,
        tx: sx + f.face * (isUltra ? 20 : 18), ty: sy - (isUltra ? 40 : 46.0),
        fade: 1, pulse: isUltra ? 1.08 : 0.86, eyeScale: isUltra ? 1.15 : 0.95, hit: true, t: this.time,
      });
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

  drawProj(g,p,cam,heatOrigin,gy = FLOOR_Y) {
    const x = Math.round(p.x-cam), d = Math.sign(p.vx);
    if (p.k === 'heat') {
      const y = gy - p.y;
      const [startX, startY] = heatOrigin ?? [x - d * Math.min(38, 6 + 4 * p.t), y];
      this.heat(g, startX, startY, x + d * 7, y, 1);
      g.fillStyle = '#fff9da'; g.fillRect(x + d * 5 - 1, y - 3, 2, 6);
    } else if (p.k === 'wind') {
      const y = gy - p.y, fi = Math.floor(p.t * 0.5) % 15;
      if (!this.drawVfxSprite(g, 'storm_vortex', fi, x, gy - p.y + 18, d, 0.42)) {
        this.ring(g, x, y, 8 + (p.t % 4), 1.4);
      }
      g.fillStyle = '#b8f3ff'; g.fillRect(x + d * 6, y - 6, d * 5, 2);
      g.fillStyle = '#ffffff'; g.fillRect(x + d * 3, y + 3, d * 7, 1.5);
    } else if (p.k === 'pull') {
      const y = gy - p.y, fi = Math.floor(p.t * 0.5) % 9;
      if (!this.drawVfxSprite(g, 'thunderclap', fi, x, y + 14, -d, 0.42)) {
        this.ring(g, x, y, 9 + (p.t % 5), 1.3);
      }
      g.fillStyle = '#ffe066'; g.fillRect(x - d * 4, y - 4, 3, 8);
      g.fillStyle = '#8fd0ff'; g.fillRect(x - d * 7, y - 2, 2, 4);
    } else {
      const fi = Math.floor(p.t * 0.45) % 8;
      if (this.drawVfxSprite(g, 'zap_hit', fi, x, gy - 12, d, 0.34)) {
        for (let i = -5; i <= 5; i += 2) {
          g.fillStyle = '#4b3345'; g.fillRect(x + i, gy - 5, 2, 5);
          g.fillStyle = '#f3b474'; g.fillRect(x + i, gy - 5, 2, 2);
        }
      } else {
        for (let i = -7; i <= 7; i += 2) {
          const h = 2 + Math.floor((8 - Math.abs(i)) * (1 + ((p.t + i + 10) % 4) * .25));
          g.fillStyle = '#4b3345'; g.fillRect(x + i, gy - h, 3, h);
          g.fillStyle = '#f3b474'; g.fillRect(x + i, gy - h, 3, 2);
          g.fillStyle = '#b58676'; g.fillRect(x + i - d * 4, gy - h - 3, 2, 2);
        }
      }
    }
  }

  drawBeams(S, g, cam, pos, heatOrigins, gy = FLOOR_Y) {
    for (const f of S.F) {
      if (f.st !== 'atk' || f.mv !== 'z_spear') continue;
      const m = CHARS[f.ch].moves[f.mv], su = f.ex ? Math.max(4, m.su - 4) : m.su, age = f.t - su;
      if (age < 0 || age >= m.ac) continue;
      const [sx, sy] = heatOrigins[f.i] ?? [pos[f.i] - cam + f.face * 2.4, gy - this.fighterHeight(S, f) - 52];
      const op = S.F[1 - f.i];
      const opX = pos[1 - f.i] - cam;
      const opCrouching = op.st === 'crouch' || (op.st === 'block' && op.bc) || (op.st === 'bstun' && op.bc) || (op.st === 'atk' && CHARS[op.ch].moves[op.mv]?.crouch);
      const inFront = (pos[1 - f.i] - pos[f.i]) * f.face > 0;
      const hitTarget = inFront && !opCrouching && op.st !== 'down' && op.st !== 'gone' && !op.hidden;
      const endX = hitTarget ? opX - f.face * 3 : (f.face > 0 ? VIEW_W + 24 : -24);
      const isSm25 = ROSTER[S.sel[f.i].c].atlas === 'superman-2025';
      if (isSm25) {
        const fx = Math.round((pos[f.i] - cam) * DETAIL) / DETAIL;
        const fy = Math.round((gy - this.fighterHeight(S, f)) * DETAIL) / DETAIL - 51.4;
        this.pendingHdBeams.push({
          xL: fx + f.face * 1.15, yL: fy,
          xR: fx + f.face * 2.88, yR: fy,
          tx: endX, ty: fy,
          fade: 1,
          pulse: (f.ex ? 1.24 : 0.92) + 0.12 * Math.sin(age * 0.9),
          eyeScale: f.ex ? 1.22 : 1.0,
          hit: hitTarget,
          t: this.time,
        });
      } else {
        this.heat(g, sx, sy, endX, sy, 1.35);
      }
      if (hitTarget && age % 2 === 0) {
        if (age % 4 === 0) this.drawVfxSprite(g, 'crit_hit', Math.floor(age * 0.8) % 6, endX, sy, f.face, 0.45);
        for (let i = 0; i < 3; i++) this.spark(pos[1 - f.i], 51, i % 2 ? '#ff3a4a' : '#fff49d', 2.4, 10);
      }
    }
  }

  moveFx(S,g,cam,pos,gy = FLOOR_Y) {
    for (const f of S.F) {
      if (f.st !== 'atk') continue;
      const m=CHARS[f.ch].moves[f.mv], age=f.t-m.su;
      const x=pos[f.i]-cam, y=gy-this.fighterHeight(S,f);
      if (f.hidden) {
        const target = pos[1-f.i]-cam;
        this.ring(g,target,gy,22-(f.t-8),.2);
        for (let j=-2;j<=2;j++) {
          g.fillStyle='#ffebc191'; g.fillRect(x+j*4,Math.max(0,130-(f.t-8)*16),1,20);
        }
        continue;
      }
      if (age<0 || age>=m.ac || f.rt>=0) continue;
      switch (m.a) {
        case 'ram': case 'comet': case 'hover': case 'crossup':
          if (!this.drawVfxSprite(g, 'haste_trail', age % 6, x, gy - f.y, f.face, 0.85)) {
            for (let i = 0; i < 6; i++) {
              g.fillStyle = i % 2 ? '#fff3dcaf' : '#b3dcff99';
              g.fillRect(Math.round(x - f.face * (8 + (i * 7 + age) % 14)), y - 10 - i * 5, -f.face * (8 + i * 3), 1);
            }
          }
          if (m.a === 'ram') this.dust(pos[f.i], 1);
          if (m.a === 'crossup' && age === 0) this.spawnVfx('zap_hit', pos[f.i], f.y + 30, f.face, 0.65);
          break;
        case 'burst': case 'flare':
          if (m.a === 'flare' && age === 0) this.spawnVfx('plasma_blast', pos[f.i], f.y + 30, 1, 0.82);
          if (!this.drawVfxSprite(g, 'thunderclap', Math.min(8, Math.floor(age * 1.1)), x, gy, f.face, 0.55)) {
            this.ring(g, x, y - 32, 11 + age * 2, 1.25);
            this.ring(g, x, y - 32, 6 + age * 2, 1.25);
          }
          break;
        case 'airbeam': {
          const sx = x + f.face * 4, sy = y - 47;
          const tx = sx + f.face * 44, ty = gy - 2;
          this.heat(g, sx, sy, tx, ty, 1.15);
          if (age % 2 === 0) this.spark(pos[f.i] + f.face * 44, 2, '#ff6868', 2.4, 8);
          break;
        }
        case 'wind':
          if (age === 0) this.spawnVfx('storm_vortex', pos[f.i] + f.face * 12, f.y + 26, f.face, 0.48, 8);
          break;
        case 'wall':
          if (age === 0) this.spawnVfx('ground_slam', pos[f.i] + f.face * 14, 0, f.face, 0.48, 7);
          this.dust(pos[f.i], 2);
          break;
        case 'stormbolt': {
          const bx = pos[f.i] + f.face * 50;
          if (age === 0) {
            this.spawnVfx('storm_cloud', bx, 0, 1, 0.85, 10);
            this.spawnVfx('lightning_strike', bx, 0, 1, 0.65, 9);
            this.spawnVfx('thunderclap', bx, 0, 1, 0.55, 8);
          }
          if (age % 2 === 0) this.spark(bx, 18, '#a4e8ff', 2.8, 10);
          break;
        }
        case 'pull':
          if (age === 0) this.spawnVfx('zap_hit', pos[f.i] + f.face * 14, 28, f.face, 0.58, 6);
          break;
        case 'slam':
          if (age === 0) this.spawnVfx('ground_slam', pos[f.i] + f.face * 15, 0, f.face, 0.45, 7);
          this.dust(pos[f.i] + f.face * 15, 14);
          break;
        case 'drop': case 'dive': case 'zenith':
          if (m.a === 'zenith' && age === 0) this.spawnVfx('ground_slam', pos[f.i], 0, f.face, 0.55, 7);
          if (!this.drawVfxSprite(g, 'haste_trail', age % 6, x, gy - f.y, f.face, 0.72)) {
            for (let j = -2; j <= 2; j++) {
              g.fillStyle = '#fff5cb99';
              g.fillRect(x + j * 4, y - (m.a === 'zenith' ? 7 : 43), 1, (m.a === 'zenith' ? 1 : -1) * (9 + (j * 7 + age + 17) % 19));
            }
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
      // Безшовно фіксуємо фінальну позицію та переможну позу (35) після фаталіті — без мигання в стійку 12, ковзання чи телепорту.
      const finalOx = a.ch === 1 && S.fin.variant === 0 ? d.x - a.x - 18 * a.face
        : a.ch === 1 && S.fin.variant === 1 ? d.x - a.x - 22 * a.face
        : 0;
      st.pose[w] = { pose: (a.ch === 1 || a.ch === 3) ? Z.stormWin : Z.sun, ox: finalOx, atlasFrame: 35 };
      return st;
    }
    if (a.ch >= 2) return this.newFighterFinisher(S, st, a, d, gy);
    if (S.fin.variant) return this.alternateFinisher(S, st, a, d, gy);
    const ramp = (start, len) => ease((t - start) / len);
    st.dark = .64 * ramp(0, 25) * (1 - ramp(137, 40));
    if (a.ch === 0) {
      // «Червоне сонце» (Супермен 2025): зліт, субпіксельна прив'язка зіниць #20/#44 до спрайта, подвійний рубіновий HD-лазер.
      const lift = 19 * ramp(0, 38) * (1 - ramp(133, 44));
      const pose = lerpPose(Z.sun, Z.finBeam, ramp(0, 35) * (1 - ramp(135, 40)));
      st.pose[w] = {
        pose, oy: lift,
        atlasFrame: t < 35 ? 20 : t < 136 ? 44 : 35,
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
            if (t % 10 === 0) this.drawVfxSprite(g, 'crit_hit', Math.floor((t - 55) / 3) % 6, bx, by, a.face, 0.56);
            for (let i = 0; i < 4; i++) this.spark(d.x, gy - ty, i % 2 ? '#ff3a4a' : '#fff49d', 3, 16);
          }
        }
      };
      st.hd = (c, cam) => {
        if (t <= 14 || t >= 136) return;
        const isSm25 = ROSTER[S.sel[w].c].atlas === 'superman-2025';
        const isJumpPose = t < 35;
        const ax = Math.round((a.x - cam) * DETAIL) / DETAIL;
        const ay = Math.round((gy - lift) * DETAIL) / DETAIL;
        const [exL, exR, eyL, eyR] = !isSm25 ? [4.2, 5.8, 50, 50]
          : isJumpPose ? [4.00, 6.10, 56.1, 56.2]
          : [1.15, 2.88, 51.4, 51.4];
        const xL = ax + exL * a.face, xR = ax + exR * a.face;
        const yL = ay - eyL, yR = ay - eyR;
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
        atlasFrame: t < 38 ? (Math.floor(t * 0.45) % 12) : t < 46 ? 23 : t < 56 ? 53 : t < 105 ? 30 : 35,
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
        const dirX = -a.face * 0.17, dirY = 0.985;
        const sc = 1 - fly * 0.72;
        c.save();
        c.lineCap = 'round';
        for (let k = -2; k <= 2; k++) {
          const lat = k * 14 * sc;
          const len = (70 + (k % 2 ? 25 : 42)) * sc;
          c.strokeStyle = k === 0 ? 'rgba(255, 250, 220, 0.85)' : 'rgba(130, 224, 255, 0.58)';
          c.lineWidth = (k === 0 ? 4.2 : 2.2) * sc;
          c.beginPath();
          c.moveTo(vx + lat, vy + 8 * sc);
          c.lineTo(vx + lat + dirX * len, vy + dirY * len);
          c.stroke();
        }
        // Конус ударного потоку повітря під жертвою, яка летить угору
        c.strokeStyle = 'rgba(255, 240, 195, 0.52)';
        c.lineWidth = 2.6 * sc;
        c.beginPath();
        c.ellipse(vx, vy + 18 * sc, 28 * sc, 8 * sc, a.face * 0.14, 0, Math.PI * 2);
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
    st.dark = .68 * ramp(0, 22) * (1 - ramp(122, 40));

    if (a.ch === 2) {
      if (variant === 0) {
        // «Остання дочка Криптону»: надзвуковий круговий шквал + діагональний тепловий залп
        const lift = 28 * ramp(0, 28) * (1 - ramp(115, 42));
        const pose = lerpPose(Z.sun, Z.airbeam_h, ramp(18, 22) * (1 - ramp(115, 36)));
        st.pose[a.i] = { pose, oy: lift };
        st.pose[d.i] = {
          pose: lerpPose(Z.dizzy1, Z.airHit, ramp(36, 20)),
          oy: 18 * ramp(36, 30),
          post: t >= 82 ? { sil: [255, 228, 150], dissolve: ramp(88, 42), fromTop: true } : null,
        };
        st.front = (g, cam) => {
          const x = d.x - cam, y = gy - 34 - st.pose[d.i].oy;
          if (t >= 34 && t < 78 && t % 6 === 0) {
            this.drawVfxSprite(g, 'crit_hit', (t / 6) % 6, x + ((t % 12) - 6) * 2, y, a.face, 0.72);
            this.spark(d.x, gy - y, '#ffe066', 3.4, 12);
          }
          if (t >= 78 && t < 120) this.drawVfxSprite(g, 'plasma_blast', Math.min(8, Math.floor((t - 78) * 0.25)), x, y, 1, 0.76);
        };
        st.hd = (c, cam) => {
          if (t < 42 || t >= 118) return;
          const ax = a.x - cam, ay = gy - lift;
          const fade = t < 50 ? ramp(42, 8) : 1 - ramp(106, 12);
          this.drawDualHeatVision(c, {
            xL: ax + a.face * 2, yL: ay - 46, xR: ax + a.face * 3.8, yR: ay - 46,
            tx: d.x - cam, ty: gy - 34 - st.pose[d.i].oy, fade: Math.max(0, fade), pulse: 1.05, hit: t >= 50, t,
          });
        };
      } else if (variant === 1) {
        // «Наднова спалаху»: міні-сонце над головою та спопеляючий вибух
        const lift = 22 * ramp(0, 26) * (1 - ramp(104, 38));
        st.pose[a.i] = { pose: lerpPose(Z.flare_w, Z.flare_h, ramp(18, 22) * (1 - ramp(98, 34))), oy: lift };
        st.pose[d.i] = {
          pose: lerpPose(Z.dizzy1, Z.vicShock, ramp(44, 18)),
          post: t >= 66 ? { tint: [[255, 220, 120], 0.85], dissolve: ramp(76, 36), fromTop: true } : null,
        };
        st.front = (g, cam) => {
          const x = d.x - cam, y = gy - 32;
          if (t >= 64 && t < 114) {
            this.drawVfxSprite(g, 'big_explosion', Math.min(13, Math.floor((t - 64) * 0.3)), x, gy + 2, 1, 0.88);
            this.spark(d.x, 30, '#fff29e', 3.6, 14);
          }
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
        // «Ураган і зріз»: смерч ураганного дихання + тепловий розріз крізь вихор
        st.pose[a.i] = { pose: lerpPose(Z.wind_w, Z.wind_h, ramp(12, 20) * (1 - ramp(102, 34))) };
        st.pose[d.i] = {
          pose: lerpPose(Z.dizzy2, Z.airHit, ramp(32, 24)),
          oy: ramp(34, 42) * 54,
          ox: Math.sin(t * 0.36) * 14 * ramp(34, 24),
          post: t >= 74 ? { tint: [[140, 238, 255], 0.72], dissolve: ramp(84, 32), fromTop: false } : null,
        };
        st.front = (g, cam) => {
          const x = d.x - cam;
          if (t >= 26 && t < 108) this.drawVfxSprite(g, 'storm_vortex', Math.floor((t - 26) * 0.55) % 15, x, gy + 2, 1, 1.32);
          if (t >= 68 && t < 112) this.drawVfxSprite(g, 'crit_hit', Math.min(5, Math.floor((t - 68) * 0.35)), x, gy - 34 - st.pose[d.i].oy, a.face, 0.75);
        };
        st.hd = (c, cam) => {
          if (t < 64 || t >= 108) return;
          const ax = a.x - cam, ay = gy;
          this.drawDualHeatVision(c, {
            xL: ax + a.face * 2, yL: ay - 46, xR: ax + a.face * 3.8, yR: ay - 46,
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
      const maryFrame = t < 16 ? 23 : t < 48 ? 46 : t < 78 ? 45 : t < 96 ? 23 : 35;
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
      // «Грозовий фронт»: потрійний удар небесних блискавок
      st.pose[a.i] = { pose: lerpPose(Z.stormbolt_w, Z.flare_h, ramp(14, 24) * (1 - ramp(102, 34))) };
      st.pose[d.i] = {
        pose: t % 12 < 6 ? Z.vicShock : Z.vicShock2,
        post: t >= 40 ? { sil: t % 6 < 3 ? [220, 246, 255] : [45, 75, 135], dissolve: ramp(82, 32), fromTop: true } : null,
      };
      st.front = (g, cam) => {
        const x = d.x - cam;
        if (t >= 26 && t < 114) {
          this.drawVfxSprite(g, 'storm_cloud', Math.floor((t - 26) * 0.4) % 14, x, gy + 2, 1, 1.12);
          if (t >= 38 && t < 102) this.drawVfxSprite(g, 'lightning_strike', Math.floor((t - 38) * 0.45) % 11, x, gy, 1, 0.78);
          this.drawVfxSprite(g, 'zap_hit', Math.floor(t * 0.5) % 7, x, gy - 28, 1, 0.68);
        }
      };
    } else {
      // «Пролом крізь стіну»: потужний удар у стіну на краю екрану + вибух бетонних уламків
      const punch = ramp(28, 12), fly = clamp01((t - 40) / 28);
      if (t === 68) { this.shake = Math.max(this.shake, 7.0); this.flash = Math.max(this.flash, 3); }
      st.pose[a.i] = { pose: lerpPose(Z.wall_w, Z.wall_h, punch * (1 - ramp(98, 38))) };
      st.pose[d.i] = {
        pose: lerpPose(Z.dizzy1, Z.airHit, fly),
        ox: a.face * fly * 110,
        oy: Math.sin(fly * Math.PI) * 26,
        post: t >= 68 ? { tint: [[255, 178, 92], 0.75], dissolve: ramp(84, 32), fromTop: false } : null,
      };
      st.front = (g, cam) => {
        const wx = d.x - cam + a.face * 110;
        if (t >= 68 && t < 116) {
          this.drawVfxSprite(g, 'big_explosion', Math.min(13, Math.floor((t - 68) * 0.3)), wx, gy - 14, 1, 0.76);
          this.drawVfxSprite(g, 'ground_slam', Math.min(8, Math.floor((t - 68) * 0.45)), wx, gy, 1, 0.72);
          if (t < 94) this.spark(d.x + a.face * 110, 26, '#ffe09e', 3.4, 14);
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
    st.dark = .72 * ramp(0, 24) * (1 - ramp(118, 42));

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
    const attFrame = ice ? (t < 38 ? 17 : t < 108 ? 45 : 35)
      : sun ? (t < 40 ? 20 : t < 108 ? 47 : 35)
      : meteor ? (t < 14 ? 23 : t < 48 ? 20 : t < 67 ? 50 : t < 112 ? 34 : 35)
      : (t < 20 ? 23 : t < 38 ? 54 : t < 108 ? 47 : 35);
    const vicFrame = ice ? (t < 42 ? 58 : 26)
      : meteor ? (t < 67 ? 59 : 27)
      : (t < 42 ? (d.ch ? 58 : 59) : (d.ch ? 56 : 57));

    if (meteor && t === 67) { this.shake = Math.max(this.shake, 6.5); this.flash = Math.max(this.flash, 3); }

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
          ? (t < 46 ? null : { tint: [tint, ramp(46, 18) * 0.78], dissolve: ramp(92, 24), fromTop: true })
          : (t < 48 ? null : { tint: [tint, attack * .85], dissolve: vanish, fromTop: storm }),
    };

    st.back = (g, cam) => {
      if (storm && t >= 34 && t < 120) {
        const x = d.x - cam;
        const fi = Math.floor((t - 34) * 0.5) % 15;
        this.drawVfxSprite(g, 'storm_vortex', fi, x, gy + 2, 1, 1.38);
      }
    };

    st.front = (g, cam) => {
      const x = d.x - cam, y = gy - 34 - st.pose[d.i].oy;
      g.fillStyle = color;
      if (ice && t >= 38 && t < 118) {
        if (t < 96) {
          const isSm25 = ROSTER[S.sel[a.i].c].atlas === 'superman-2025';
          const [mxOff, myOff] = isSm25 ? [9.0, 47.0] : [8, 48];
          const mx = a.x - cam + a.face * mxOff, my = gy - myOff;
          this.drawVfxSprite(g, 'frost_breath', Math.floor((t - 38) * 0.65) % 8, mx, my, a.face, 0.70);
        }
        if (t >= 90) {
          const sIdx = Math.min(10, Math.floor((t - 90) * 0.42));
          this.drawVfxSprite(g, 'ice_shatter', sIdx, x + d.face * 4, gy, 1, 1.15);
          if (t < 104) this.spark(d.x - d.face * 8, 28, '#c8f4ff', 3, 12);
        }
      }
      if (sun && t >= 40 && t < 114) {
        const reach = ramp(39, 6), fade = 1 - ramp(105, 9);
        if (reach >= 0.95) this.drawVfxSprite(g, 'plasma_blast', Math.min(8, Math.floor((t - 45) * 0.25)), x, y, 1, 0.64);
      }
      if (meteor) {
        if (t >= 12 && t < 28) {
          this.drawVfxSprite(g, 'ground_slam', Math.min(8, Math.floor((t - 12) * 0.55)), a.x - cam, gy, a.face, 0.58);
        }
        if (t >= 48 && t < 68) {
          const mx = a.x - cam + meteorOx;
          const my = gy - meteorOy - 14;
          this.drawVfxSprite(g, 'fireball', Math.floor((t - 48) * 0.8) % 12, mx, my, 1, 1.25, Math.PI / 2);
          this.spark(a.x + meteorOx, meteorOy + 28, t % 2 ? '#ff6a2a' : '#ffe89c', 3.4, 14);
        }
        if (t >= 67 && t < 126) {
          const eIdx = Math.min(13, Math.floor((t - 67) * 0.28));
          this.drawVfxSprite(g, 'big_explosion', eIdx, x, gy + 2, 1, 0.82);
          if (t < 92) this.drawVfxSprite(g, 'ground_slam', Math.min(8, Math.floor((t - 67) * 0.4)), x, gy, 1, 0.78);
          if (t < 105) this.spark(d.x, 8, t % 2 ? '#ff6a2a' : '#fff0a8', 3.8, 16);
        }
      }
      if (storm && t >= 34 && t < 120) {
        this.drawVfxSprite(g, 'storm_cloud', Math.floor((t - 34) * 0.4) % 14, x, gy + 2, 1, 1.05);
        if (t >= 44 && t < 106) {
          const lIdx = Math.floor((t - 44) * 0.35) % 11;
          this.drawVfxSprite(g, 'lightning_strike', lIdx, x, gy, 1, 0.68);
        }
        if (t >= 42) {
          this.drawVfxSprite(g, 'thunderclap', Math.floor((t - 42) * 0.35) % 9, x, gy, 1, 0.66);
          this.drawVfxSprite(g, 'zap_hit', Math.floor(t * 0.5) % 7, x + st.pose[d.i].ox, y, 1, 0.62);
        }
      }
      if (!meteor && !ice && t >= 66 && t < 116) {
        this.drawVfxSprite(g, 'crit_hit', Math.min(5, Math.floor((t - 66) * 0.3)), x, y, 1, 0.65);
        this.spark(d.x, gy - y, color, 3, 12);
      }
    };

    st.hd = (c, cam) => {
      const S4 = 4;
      const x = (d.x - cam) * S4;
      if (ice && t >= 40 && t < 104) {
        // Повнорозмірна багатогранна крижана брила: повністю накриває весь силует Хенкока #26 (x_u [-27..+11], h 58u)
        const grow = ramp(40, 20);
        const shatterFade = t >= 90 ? 1 - ramp(90, 14) : 1;
        const cx = (d.x - cam - d.face * 8) * S4;
        const baseY = (gy + 2) * S4;
        const fullH = 66 * S4 * grow;
        const hw = 25 * S4; // ширина 50u = 200px, покриває [-27..+11] + запас
        c.save();
        c.globalAlpha = Math.max(0, shatterFade);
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
        grad.addColorStop(0, 'rgba(220, 250, 255, 0.66)');
        grad.addColorStop(0.45, 'rgba(116, 224, 255, 0.50)');
        grad.addColorStop(1, 'rgba(56, 162, 228, 0.58)');
        c.fillStyle = grad;
        c.fill();
        c.lineWidth = 3.2;
        c.strokeStyle = 'rgba(232, 252, 255, 0.92)';
        c.stroke();
        // Внутрішні грані та діагональний блиск кристалу
        c.strokeStyle = 'rgba(255, 255, 255, 0.52)';
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(cx - hw * 0.42, baseY - fullH * 0.94); c.lineTo(cx - hw * 0.12, baseY - fullH * 0.35); c.lineTo(cx - hw * 0.84, baseY);
        c.moveTo(cx + hw * 0.08, baseY - fullH); c.lineTo(cx + hw * 0.25, baseY - fullH * 0.45); c.lineTo(cx + hw * 0.82, baseY);
        c.moveTo(cx - hw * 0.12, baseY - fullH * 0.35); c.lineTo(cx + hw * 0.25, baseY - fullH * 0.45);
        c.stroke();
        c.restore();
      }
      if (sun && t >= 40 && t < 114) {
        const reach = ramp(39, 6), fade = 1 - ramp(105, 9);
        const endY = Math.max(0, (gy - 28 - st.pose[d.i].oy) * S4 * reach);
        c.save();
        c.globalAlpha = Math.max(0, fade);
        const beamGrad = c.createLinearGradient(x - 42, 0, x + 42, 0);
        beamGrad.addColorStop(0, 'rgba(255, 160, 40, 0)');
        beamGrad.addColorStop(0.25, 'rgba(255, 195, 68, 0.55)');
        beamGrad.addColorStop(0.5, 'rgba(255, 250, 224, 0.95)');
        beamGrad.addColorStop(0.75, 'rgba(255, 195, 68, 0.55)');
        beamGrad.addColorStop(1, 'rgba(255, 160, 40, 0)');
        c.fillStyle = beamGrad;
        c.fillRect(x - 44, 0, 88, endY);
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
        // Жива спіральна воронка смерчу від бетону до грозової хмари
        const env = ramp(34, 10) * (1 - ramp(104, 14));
        const baseY = (gy + 2) * S4, topY = 82;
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

  drawPortraitBadge(c, slotIdx, i, accent, secondary) {
    // Гострокутний трикутний щит як на [Image #2]: контур й патьоки малюються ПІД портретом, а голова чисто виступає поверх верхнього краю!
    const dir = i ? -1 : 1;
    const outerX = i ? 1252 : 28;
    const topY = 26;
    const innerX = outerX + dir * 134;
    const innerY = 48;
    const tipX = outerX + dir * 64;
    const tipY = 122;

    c.save();
    // М'яке світіння спрею позаду рамки
    const mist = c.createRadialGradient(tipX, tipY - 12, 8, tipX, tipY - 12, 74);
    mist.addColorStop(0, i ? 'rgba(255, 224, 102, 0.42)' : 'rgba(0, 229, 255, 0.40)');
    mist.addColorStop(0.55, i ? 'rgba(255, 42, 122, 0.24)' : 'rgba(255, 224, 102, 0.20)');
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
      const ultraReady = meter >= 500;
      const driveReady = meter >= 200;
      const driveLabelX = i ? x0 + BW - 14 : x0 + 14;
      const chargeLabel = ultraReady ? 'УЛЬТРА!' : driveReady ? 'ЗАРЯД+' : 'ЗАРЯД';
      const chargeCol = ultraReady && Math.floor(this.time / 12) % 2 ? '#ffe066' : accent;
      this.text(c, chargeLabel, driveLabelX, BY + BH + 16, 12, chargeCol, i ? 'right' : 'left');
      for (let d = 0; d < driveSegs; d++) {
        const sx = i
          ? x0 + BW - 64 - (d + 1) * segW - d * segGap
          : x0 + 64 + d * (segW + segGap);
        const frac = Math.max(0, Math.min(1, (meter - d * 100) / 100));
        const fillCol = ultraReady ? '#ffe066' : driveReady ? '#2ee8ff' : (i ? '#ff4a8a' : '#25b8e8');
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
      // Бейдж лічильника комбо біля центру / під шкалою
      const mc = this.maxCombo[i];
      const liveN = this.combo[i]?.n || 0;
      const comboLabel = liveN >= 2 ? `КОМБО ×${liveN}` : mc >= 2 ? `МАКС ×${mc}` : 'КОМБО ×0';
      const comboBadgeX = i ? x0 + 106 : x0 + BW - 106;
      c.save();
      this.skewRect(c, comboBadgeX - 46, BY + BH + 22, 92, 16, skew * 0.5, 'rgba(10, 9, 20, 0.88)', liveN >= 2 ? '#ffe066' : accent, 1.3);
      this.text(c, comboLabel, comboBadgeX, BY + BH + 34, 11, liveN >= 2 ? '#ffe066' : '#e6e0ff', 'center', false, true);
      c.restore();

      // Рахунок раундів біля центрального таймера (як `1` на Image #1)
      this.skewRect(c, i ? x0 + 4 : x0 + BW - 26, BY + BH + 22, 22, 18, skew * 0.4, '#090812', 'rgba(255,255,255,0.35)', 1.2);
      this.text(c, String(S.wins[i]), i ? x0 + 15 : x0 + BW - 15, BY + BH + 36, 14, '#ffffff', 'center', false);

      // Портрет малюється поверх країв смуги HP для живого багатошарового ефекту
      this.drawPortraitBadge(c, slotIdx, i, accent, secondary);

      // Назва спецприйому
      const p = this.pop[i];
      if (p) {
        if (++p.t > 50) this.pop[i] = null;
        else {
          c.globalAlpha = p.t > 38 ? (50 - p.t) / 12 : 1;
          this.text(c, p.text.toUpperCase(), i ? x0 + BW - 44 : x0 + 44, 128, 19, '#ffe27a', i ? 'right' : 'left', true, true);
          c.globalAlpha = 1;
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
    this.skewRect(c, 594, 22, 92, 62, -9, 'rgba(9, 8, 18, 0.94)', 'rgba(255, 255, 255, 0.45)', 2);
    if (S.training) {
      this.text(c, '∞', 640, 72, 50, '#00e5ff', 'center');
      this.text(c, 'ТРЕНАЖЕР', 640, 102, 12, '#ffe27a', 'center');
    } else {
      this.text(c, String(sec).padStart(2, '0'), 640, 71, 48, sec <= 10 ? '#ff3a66' : '#ffffff', 'center');
      this.text(c, `РАУНД ${S.round}`, 640, 102, 13, '#ffe27a', 'center');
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
      const stripW = 540;
      const stripCx = S.training ? 445 : 640;
      c.save();
      this.skewRect(c, stripCx - stripW / 2, 676, stripW, 28, -8, 'rgba(9, 8, 18, 0.80)', nearItem ? stripColor : 'rgba(255, 255, 255, 0.18)', 1.5);
      this.text(c, stripLabel, stripCx, 695, 13.5, stripColor, 'center', false);
      c.restore();
    }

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
        this.text(c, 'ФАТАЛІТІ', 640, 220, 96, '#ff2a7a', 'center');
        this.text(c, '«' + fin.name + '»', 640, 276, 44, '#ffe27a', 'center');
      }
    }
    if (S.ph === 'matchEnd' && S.win >= 0) {
      const C = ROSTER[S.sel[S.win].c];
      this.text(c, C.name + ' ПЕРЕМАГАЄ', 640, 352, 61, colors(C)[0], 'center');
      const ready = S.training ? S.pt > 60 : S.pt > 100;
      if (ready && Math.floor(S.pt / 30) % 2) {
        this.text(c, meta.rematchHint || (S.training ? 'J — продовжити тренування' : 'Удар рукою — реванш'), S.training ? 445 : 640, 682, S.training ? 24 : 30, '#ffffff', 'center');
      }
    }
  }
}
