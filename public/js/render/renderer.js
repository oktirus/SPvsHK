// Рендерер: арена 320x180 та спрайти з масштабом DETAIL на полотні 1280x720, поверх — HUD і написи.
import { VIEW_W, VIEW_H, STAGE_W, FLOOR_Y, INTRO_FIGHT, FINISH_TIME, WINS_NEEDED } from '../sim/core.js';
import { CHARS, ROSTER, FINISHERS } from '../sim/data.js';
import { ARENAS, PROP_RANGE, arenaProps } from '../sim/arenas.js';
import { DETAIL, PixBuf, SPR_W, SPR_H, SPR_OX, SPR_OY } from './pixel.js';
import { POSES, BODY, fighterPose, lerpPose, solve } from './rig.js';
import { impactEvent, stagePositions, stagePose } from './motion.js';
import { drawChar, UI_COLORS } from './characters.js';
import { buildStage, drawStage, drawProp, drawProps, drawPropBreak, loadRooftopArt } from './stage.js';
import { drawStreetHancock, loadStreetHancock } from './hancock-street-atlas.js';
import { drawSuperman2025, loadSuperman2025 } from './superman-2025-atlas.js';

const SCALE = 6;
const UI_SCALE = SCALE / 4; // Логічний HUD 1280×720 рендериться у чіткому 1920×1080 зі згладжуванням
const streetColors = ['#ff9c54','#ffe6b8'];
const superman2025Colors = ['#5ec2ff','#ffe27a'];
const colors = slot => slot.atlas === 'superman-2025' ? superman2025Colors : slot.atlas === 'hancock-street' ? streetColors : UI_COLORS[slot.ch];
const atlasLoaders = { 'hancock-street': loadStreetHancock, 'superman-2025': loadSuperman2025 };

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
    this.time = 0; this.parts = []; this.vfx = []; this.propBreaks = []; this.shake = 0; this.flash = 0; this.camX = (STAGE_W - VIEW_W) / 2;
    this.banner = null; this.hpLag = [100, 100]; this.pop = [null, null]; this.combo = [null, null]; this.maxCombo = [0, 0];
    this.previous = [null, null];
    this.rigMotion = [{}, {}];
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
    for (const event of S.ev) {
      const e = impactEvent(event,S.F,pos);
      switch (e.e) {
        case 'hit': {
          const n = e.heavy ? 16 : 9;
          for (let i = 0; i < n; i++) this.spark(e.x, e.y, i % 3 ? '#ffe27a' : '#ffffff', e.heavy ? 3.2 : 2.2, 10 + (i % 6));
          if (e.heavy) {
            for (let i = 0; i < 6; i++) this.spark(e.x, e.y, '#ff8a3a', 1.6, 16);
            this.spawnVfx('crit_hit', e.x, e.y, e.x >= (pos[e.i] ?? e.x) ? 1 : -1, 0.72);
          }
          if (S.F?.[1 - e.i]?.frozen) {
            this.spawnVfx('freeze_ice', pos[1 - e.i], 0, S.F[1 - e.i].face || 1, 0.92);
          }
          this.shake = Math.max(this.shake, e.heavy ? 3.5 : 2); if (e.heavy) this.flash = Math.max(this.flash, 1);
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
        case 'fall': case 'slam': {
          const f = S.F[e.i]; this.dust(pos[f.i], 8);
          if (e.e === 'slam') this.spawnVfx('ground_slam', pos[f.i], 0, f.face || 1, 0.65);
          this.shake = Math.max(this.shake, e.e === 'slam' ? 3 : 2); break;
        }
        case 'dash': this.dust(pos[e.i], 4); break;
        case 'grab':
          for (let i = 0; i < 12; i++) this.spark(e.x, e.y, i % 2 ? '#ffe27a' : '#ff4d88', 2.8, 12);
          this.spawnVfx('crit_hit', e.x, e.y, 1, 0.55);
          this.shake = Math.max(this.shake, 2.5);
          this.pop[e.i] = { text: e.ch === 0 ? 'КРИПТОНСЬКИЙ ПРЕС' : 'ВУЛИЧНА РОЗПРАВА', t: 0 };
          break;
        case 'beam': {
          const f = S.F?.[e.i];
          if (f && pos) this.spawnVfx('zap_hit', pos[f.i] + f.face * 8, this.fighterHeight(S, f) + 49, f.face, 0.45, 5);
          break;
        }
        case 'prop_hit': {
          this.propBreaks.push({ k: e.k, x: e.x, y: e.y, dir: e.dir || 1, t: 0, dur: 34 });
          if (e.k === 'tank') {
            this.spawnVfx('plasma_blast', e.x, e.y + 8, e.dir || 1, 0.75);
            for (let i = 0; i < 24; i++) this.spark(e.x, e.y, i % 3 === 0 ? '#fff4b0' : i % 2 ? '#ff6a2a' : '#ff3a3a', 3.6, 15 + (i % 7));
            this.shake = Math.max(this.shake, 4.6); this.flash = Math.max(this.flash, 2);
          } else if (e.k === 'hydrant') {
            for (let i = 0; i < 24; i++) this.spark(e.x, e.y + 4, i % 3 === 0 ? '#ffffff' : i % 2 ? '#8ff4ff' : '#3ac6ff', 3.6, 16 + (i % 7));
            this.shake = Math.max(this.shake, 4.2);
          } else if (e.k === 'scooter') {
            this.spawnVfx('zap_hit', e.x, e.y + 2, e.dir || 1, 0.72);
            for (let i = 0; i < 16; i++) this.spark(e.x, e.y, i % 2 ? '#ffe066' : '#7ae9ff', 3.1, 13 + (i % 6));
            this.shake = Math.max(this.shake, 3.4);
          } else if (e.k === 'ac' || e.k === 'barrel' || e.k === 'bench') {
            this.spawnVfx('ground_slam', e.x, 0, e.dir || 1, 0.48);
            const pCol = e.k === 'bench' ? ['#e5a964', '#8e5a34'] : ['#b8e2ff', '#ffd27a'];
            for (let i = 0; i < 14; i++) this.spark(e.x, e.y, pCol[i % 2], 2.8, 12 + (i % 6));
            this.shake = Math.max(this.shake, 3.2);
          } else {
            this.dust(e.x, 8);
            const dCol = e.k === 'trashbin' ? ['#7ed09e', '#dce6ec'] : ['#f39b72', '#d8b4a0'];
            for (let i = 0; i < 10; i++) this.spark(e.x, e.y, dCol[i % 2], 2.2, 11 + (i % 5));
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
        case 'ko': this.banner = { text: e.w < 0 ? 'НІЧИЯ' : 'НОКАУТ', t: 0, dur: 150, color: '#ff4a4a' }; this.shake = 6; this.flash = 4; break;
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
    for (const p of this.parts) { p.x += p.vx; p.y += p.vy; p.vy -= p.g; if (p.y < 0 && p.g > 0) { p.y = 0; p.vy *= -0.4; } }
    if (this.flash > 0) this.flash -= 1;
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
    const g = this.lx, t = this.time;
    g.imageSmoothingEnabled = false;
    const F = S.F;
    // камера
    if (F) {
      const mid = (F[0].x + F[1].x) / 2, target = Math.max(0, Math.min(STAGE_W - VIEW_W, mid - VIEW_W / 2));
      this.camX += (target - this.camX) * 0.18;
    } else this.camX += ((STAGE_W - VIEW_W) / 2 + Math.sin(t * 0.004) * 60 - this.camX) * 0.05;
    const cam = this.camX;
    const gy = this.groundY(S);
    drawStage(g, this.stages[S.arena], cam, t, this.rooftopArt);
    if (S.ph === 'fight' || S.ph === 'intro') drawProps(g, S, cam, t, this.rooftopArt);

    const fin = F && (S.ph === 'finisher' || S.fin.done) ? this.finisherState(S, gy) : null;
    if (fin && fin.dark > 0) { g.fillStyle = `rgba(8,6,24,${fin.dark})`; g.fillRect(0, 0, VIEW_W, VIEW_H); }
    if (fin && fin.back) fin.back(g, cam);

    if (F) {
      const pos = fin ? F.map(f=>f.x) : stagePositions(F);
      const gap = Math.abs(pos[1]-pos[0]);
      if (!fin) for (const f of F) {
        this.previous[f.i] = stagePose(f,F[1-f.i],pos[f.i],gap,t,this.previous[f.i]);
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
      // герої: той, хто атакує, малюється поверх
      const order = F[0].st === 'atk' && F[1].st !== 'atk' ? [1, 0] : [0, 1];
      const heatOrigins = [];
      for (const i of order) heatOrigins[i] = this.drawFighter(g, S, F[i], cam, fin, pos[i], gap, gy);
      // снаряди
      for (const p of S.pr) {
        if (p.prop) drawProp(g, ARENAS[S.arena], p.x - cam, gy - p.y, true, this.rooftopArt, p.k, p.t, Math.sign(p.vx) || 1);
        else this.drawProj(g, p, cam, heatOrigins[p.o], gy);
      }
      // повноекранні промені теплового зору (z_spear)
      this.drawBeams(S, g, cam, pos, heatOrigins, gy);
    }
    // 2-фазна анімація руйнування / вибуху предметів поверх контакту
    this.propBreaks = this.propBreaks.filter((b) => ++b.t < b.dur);
    for (const b of this.propBreaks) drawPropBreak(g, b, cam, gy, this.rooftopArt);
    // pixelfx-ефекти поверх контакту
    this.vfx = this.vfx.filter((v) => {
      const fi = Math.floor(v.t);
      this.drawVfxSprite(g, v.key, fi, v.x - cam, gy - v.y, v.face, v.scale);
      v.t += v.fps / 60;
      return v.t < v.len;
    });
    if (fin && fin.front) fin.front(g, cam);

    // частинки
    this.parts = this.parts.filter((p) => --p.life > 0);
    for (const p of this.parts) {
      p.x += p.vx; p.y += p.vy; p.vy -= p.g; if (p.y < 0 && p.g > 0) { p.y = 0; p.vy *= -0.4; }
      g.fillStyle = p.color; g.globalAlpha = p.life / p.max > 0.4 ? 1 : 0.55;
      g.fillRect(Math.round(p.x - cam), Math.round(gy - p.y), p.s, p.s);
    }
    g.globalAlpha = 1;
    if (this.flash > 0) { g.fillStyle = `rgba(255,255,255,${Math.min(0.8, this.flash * 0.22)})`; g.fillRect(0, 0, VIEW_W, VIEW_H); this.flash -= 1; }

    if (S.ph === 'select') this.drawSelectSprites(g, S);

    // масштабування піксельного поля без згладжування, а весь HUD — плавно у 1920×1080 HD
    const c = this.ctx;
    c.imageSmoothingEnabled = false;
    let ox = 0, oy = 0;
    if (this.shake > 0.3) { ox = Math.round((Math.random() - 0.5) * this.shake) * SCALE; oy = Math.round((Math.random() - 0.5) * this.shake) * SCALE; this.shake *= 0.82; } else this.shake = 0;
    c.fillStyle = '#07060d'; c.fillRect(0, 0, this.cv.width, this.cv.height);
    c.drawImage(this.low, ox, oy, VIEW_W * SCALE, VIEW_H * SCALE);

    c.save();
    c.scale(UI_SCALE, UI_SCALE);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    if (this.pendingHdBeams.length || (fin && fin.hd)) {
      c.save();
      c.translate(ox / UI_SCALE, oy / UI_SCALE);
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
    if (atlasId === 'hancock-street' && atlas) {
      drawStreetHancock(buf, atlas, f, pose, sp.clothTick, alt, gap, this.previous[f.i]?.landed, fin?.pose[f.i]?.atlasFrame, S.fin?.variant || 0);
    } else if (atlasId === 'superman-2025' && atlas) {
      drawSuperman2025(buf, atlas, f, pose, sp.clothTick, alt, gap, S.fin?.variant || 0, this.previous[f.i]?.landed, fin?.pose[f.i]?.atlasFrame);
    } else drawChar(buf, f.ch, J, alt, sp.clothTick, f);
    if (post) {
      if (post.tint) buf.tint(post.tint[0], post.tint[1]);
      if (post.sil) buf.silhouette(post.sil);
      if (post.dissolve) buf.dissolve(post.dissolve, post.fromTop);
    }
    // спалах білим на кадрах hitstop для того, хто отримав удар
    if (f.stop > 0 && (f.st === 'hit' || f.st === 'air_hit' || f.st === 'dizzy') && f.stop % 2) buf.tint([255, 244, 212], 0.24);
    if (f.st === 'atk' && f.armorUsed === false && CHARS[f.ch].moves[f.mv].armor && f.t >= CHARS[f.ch].moves[f.mv].armor[0] && f.t < CHARS[f.ch].moves[f.mv].armor[1] && this.time % 4 < 2) buf.tint([143, 244, 255], 0.35);
    sp.img.data.set(buf.d); sp.x.putImageData(sp.img, 0, 0);
    const frame = fin?.pose[f.i];
    const x = worldX - cam + (frame?.ox || 0);
    const y = gy - this.fighterHeight(S, f) - oy;
    this.blit(g, sp, x, y, f.face, frame?.scale || 1);
    if (f.st === 'atk' && f.mv === 'z_frost' && f.t >= 16 && f.t < 26) {
      const [mouthX, mouthY] = atlasId === 'superman-2025' ? [7.4, 47.0] : [J.head[0] + 4, J.head[1] - 2];
      const mx = x + f.face * mouthX, my = y - mouthY;
      const fi = Math.floor(((f.t - 16) * 0.8)) % 8;
      if (!this.drawVfxSprite(g, 'frost_breath', fi, mx, my, f.face, 0.48)) {
        for (let i = 0; i < 90; i++) {
          const k = ((i * 23 + f.t * 9) % 90) / 90;
          g.fillStyle = i % 3 ? '#80e8ffbf' : '#ffffff';
          g.fillRect(mx + f.face * 34 * k, my + k * (7 + 11 * Math.sin(i * 22)), 2, 1.5);
        }
      }
    }
    if (f.st === 'grab_att' && atlasId === 'superman-2025' && f.t >= 22 && f.t <= 37) {
      const sx = Math.round(x * DETAIL) / DETAIL, sy = Math.round(y * DETAIL) / DETAIL;
      this.pendingHdBeams.push({
        xL: sx + f.face * 1.15, yL: sy - 51.4,
        xR: sx + f.face * 2.88, yR: sy - 51.4,
        tx: sx + f.face * 18, ty: sy - 46.0,
        fade: 1, pulse: 0.86, eyeScale: 0.95, hit: true, t: this.time,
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
      const m = CHARS[f.ch].moves[f.mv], age = f.t - m.su;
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
          pulse: 0.92 + 0.12 * Math.sin(age * 0.9),
          eyeScale: 1.0,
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
        case 'ram': case 'comet':
          if (!this.drawVfxSprite(g, 'haste_trail', age % 6, x, gy - f.y, f.face, 0.85)) {
            for (let i = 0; i < 6; i++) {
              g.fillStyle = i % 2 ? '#fff3dcaf' : '#b3dcff99';
              g.fillRect(Math.round(x - f.face * (8 + (i * 7 + age) % 14)), y - 10 - i * 5, -f.face * (8 + i * 3), 1);
            }
          }
          if (m.a === 'ram') this.dust(pos[f.i], 1);
          break;
        case 'burst':
          if (!this.drawVfxSprite(g, 'thunderclap', Math.min(8, Math.floor(age * 1.1)), x, gy, f.face, 0.55)) {
            this.ring(g, x, y - 32, 11 + age * 2, 1.25);
            this.ring(g, x, y - 32, 6 + age * 2, 1.25);
          }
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

  // Постановка змінює тільки координати рендера. Стан бою спільний для обох клієнтів.
  finisherState(S, gy = FLOOR_Y) {
    const w = S.fin.by, a = S.F[w], d = S.F[1 - w], t = S.fin.t, Z = POSES;
    const st = { pose: [null, null], dark: 0 };
    if (S.fin.done) {
      // Безшовно фіксуємо фінальну позицію та переможну позу (35) після фаталіті — без мигання в стійку 12, ковзання чи телепорту.
      const finalOx = a.ch === 1 && S.fin.variant === 0 ? d.x - a.x - 18 * a.face
        : a.ch === 1 && S.fin.variant === 1 ? d.x - a.x - 22 * a.face
        : 0;
      st.pose[w] = { pose: a.ch ? Z.stormWin : Z.sun, ox: finalOx, atlasFrame: 35 };
      return st;
    }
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
      if (slot.atlas === 'hancock-street' && atlas) drawStreetHancock(sp.buf, atlas, f, pose, this.time, alt);
      else if (slot.atlas === 'superman-2025' && atlas) drawSuperman2025(sp.buf, atlas, f, pose, this.time, alt);
      else drawChar(sp.buf, slot.ch, solve(pose, BODY[slot.ch]), alt, this.time, f);
      sp.img.data.set(sp.buf.d); sp.x.putImageData(sp.img, 0, 0);
      this.blit(g, sp, cx, 135, i ? -1 : 1, s.ok ? 1.31 : 1.46);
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

      // Мітка ЗАРЯД + 5 гладких сегментів
      const driveSegs = 5, segW = 34, segH = 9, segGap = 5;
      const momentum = Math.min(5, (f.cHits || 0) * 0.75 + (f.st === 'atk' ? 1.8 : 0) + S.wins[i] * 0.8 + 2.1);
      const driveLabelX = i ? x0 + BW - 14 : x0 + 14;
      this.text(c, 'ЗАРЯД', driveLabelX, BY + BH + 16, 12, accent, i ? 'right' : 'left');
      for (let d = 0; d < driveSegs; d++) {
        const sx = i
          ? x0 + BW - 64 - (d + 1) * segW - d * segGap
          : x0 + 64 + d * (segW + segGap);
        const filled = momentum > d + 0.4;
        const segCol = !filled ? 'rgba(22, 18, 38, 0.9)' : (i === 1 && d === 2 ? '#ff2a7a' : '#2ee8ff');
        this.skewRect(c, sx, BY + BH + 7, segW, segH, skew * 0.55, segCol, 'rgba(255,255,255,0.38)', 1.2);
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
    this.text(c, String(sec).padStart(2, '0'), 640, 71, 48, sec <= 10 ? '#ff3a66' : '#ffffff', 'center');
    this.text(c, `РАУНД ${S.round}`, 640, 102, 13, '#ffe27a', 'center');
    c.restore();

    if (meta.ping != null) this.text(c, `пінг ${meta.ping} мс`, 640, 122, 14, '#a79cd0', 'center');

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
      const stripLabel = nearItem
        ? `${nearItem.name.toUpperCase()} · ${isPad ? 'RB / VIEW — КИНУТИ' : (meta.mode === 'local' ? 'E / PgDn' : 'E') + ' — КИНУТИ'}`
        : isPad
          ? 'X / A / B · LB ЗАХВАТ · RT БЛОК · RB ОБ’ЄКТ'
          : (meta.mode === 'local' ? 'P · K · H · U ЗАХВАТ · БЛОК · E ОБ’ЄКТ' : 'J / K / L · U ЗАХВАТ · ↓→ P ТЕПЛОВИЙ ЗІР · E ОБ’ЄКТ');
      const stripColor = nearItem ? (nearItem.color || '#ffe27a') : '#dcd6f7';
      c.save();
      this.skewRect(c, 370, 676, 540, 28, -8, 'rgba(9, 8, 18, 0.80)', nearItem ? stripColor : 'rgba(255, 255, 255, 0.18)', 1.5);
      this.text(c, stripLabel, 640, 695, 13.5, stripColor, 'center', false);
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
      if (S.pt > 100 && Math.floor(S.pt / 30) % 2) this.text(c, meta.rematchHint || 'Удар рукою — реванш', 640, 682, 30, '#ffffff', 'center');
    }
  }
}
