// Рендерер: арена 320x180 та спрайти з масштабом DETAIL на полотні 1280x720, поверх — HUD і написи.
import { VIEW_W, VIEW_H, STAGE_W, FLOOR_Y, INTRO_FIGHT, FINISH_TIME, WINS_NEEDED } from '../sim/core.js';
import { CHARS, ROSTER, FINISHERS } from '../sim/data.js';
import { ARENAS, PROP_POSITIONS, PROP_RANGE } from '../sim/arenas.js';
import { DETAIL, PixBuf, SPR_W, SPR_H, SPR_OX, SPR_OY } from './pixel.js';
import { POSES, BODY, fighterPose, lerpPose, solve } from './rig.js';
import { impactEvent, stagePositions, stagePose } from './motion.js';
import { drawChar, UI_COLORS } from './characters.js';
import { drawHancock, loadHancock } from './hancock.js';
import { buildStage, drawStage, drawProp, drawProps } from './stage.js';

const SCALE = 4;
const atlasColors = ['#ffd078','#fff1cc'];
const colors = slot => slot.atlas ? atlasColors : UI_COLORS[slot.ch];
const ease = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const FONT = '"Arial Black", "Segoe UI Black", Impact, "DejaVu Sans", sans-serif';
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
    this.hancock = null;
    loadHancock().then(atlas => { this.hancock = atlas; }).catch(err => {
      this.atlasError = true;
      console.error('Не вдалося завантажити Хенкока 2',err);
    });
    this.reset();
  }

  reset() {
    this.time = 0; this.parts = []; this.shake = 0; this.flash = 0; this.camX = (STAGE_W - VIEW_W) / 2;
    this.banner = null; this.hpLag = [100, 100]; this.pop = [null, null]; this.combo = [null, null];
    this.previous = [null, null];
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
          if (e.heavy) for (let i = 0; i < 6; i++) this.spark(e.x, e.y, '#ff8a3a', 1.6, 16);
          this.shake = Math.max(this.shake, e.heavy ? 3.5 : 2); if (e.heavy) this.flash = Math.max(this.flash, 1);
          if (e.n >= 2) this.combo[e.i] = { n: e.n, dmg: e.dmg, t: 0 };
          break;
        }
        case 'block': for (let i = 0; i < 6; i++) this.spark(e.x, e.y, i % 2 ? '#9fd8ff' : '#ffffff', 1.6, 8); break;
        case 'armor': for (let i = 0; i < 10; i++) this.spark(e.x, e.y, '#8ff4ff', 2.4, 10); this.shake = Math.max(this.shake, 3); break;
        case 'clash': for (let i = 0; i < 14; i++) this.spark(e.x, e.y, i % 2 ? '#8ff4ff' : '#ffe27a', 2.6, 14); break;
        case 'fall': case 'slam': {
          const f = S.F[e.i]; this.dust(pos[f.i], 8); this.shake = Math.max(this.shake, e.e === 'slam' ? 3 : 2); break;
        }
        case 'land': case 'jump': case 'dash': this.dust(pos[e.i], 4); break;
        case 'tp': { const f = S.F[e.i]; for (let i = 0; i < 10; i++) this.spark(f.x, f.y + 30, '#8ff4ff', 2, 12); break; }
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
    for (const p of this.parts) { p.x += p.vx; p.y += p.vy; p.vy -= p.g; if (p.y < 0 && p.g > 0) { p.y = 0; p.vy *= -0.4; } }
    if (this.flash > 0) this.flash -= 1;
    this.shake = this.shake > 0.3 ? this.shake * 0.82 : 0;
    if (this.banner) this.banner.t++;
    for (const list of [this.pop, this.combo]) for (const x of list) if (x) x.t++;
  }

  // ---------- головний кадр ----------
  // ticks — скільки тіків симуляції минуло від попереднього малювання (усі таймери ефектів рахуються в тіках).
  draw(S, meta, ticks = 1) {
    for (let k = 1; k < ticks; k++) this.advance();
    this.time++;
    const g = this.lx, t = this.time;
    g.imageSmoothingEnabled = false;
    const F = S.F;
    // камера
    if (F) {
      const mid = (F[0].x + F[1].x) / 2, target = Math.max(0, Math.min(STAGE_W - VIEW_W, mid - VIEW_W / 2));
      this.camX += (target - this.camX) * 0.18;
    } else this.camX += ((STAGE_W - VIEW_W) / 2 + Math.sin(t * 0.004) * 60 - this.camX) * 0.05;
    const cam = this.camX;
    drawStage(g, this.stages[S.arena], cam, t);
    if (S.ph === 'fight' || S.ph === 'intro') drawProps(g, S, cam, t);

    const fin = F && (S.ph === 'finisher' || S.fin.done) ? this.finisherState(S) : null;
    if (fin && fin.dark > 0) { g.fillStyle = `rgba(8,6,24,${fin.dark})`; g.fillRect(0, 0, VIEW_W, VIEW_H); }
    if (fin && fin.back) fin.back(g, cam);

    if (F) {
      const pos = fin ? F.map(f=>f.x) : stagePositions(F);
      const gap = Math.abs(pos[1]-pos[0]);
      if (!fin) for (const f of F) {
        this.previous[f.i] = stagePose(f,F[1-f.i],pos[f.i],gap,t,this.previous[f.i]);
      }
      // тіні
      for (const f of F) {
        if (f.hidden || f.st === 'gone') continue;
        const frame=fin?.pose[f.i];
        if (frame?.scale < .68) continue;
        const w = Math.max(5, 13 - (f.y+(frame?.oy || 0)) * 0.08);
        const footX = pos[f.i] + (frame?.ox || 0);
        g.fillStyle = 'rgba(10,6,20,0.45)';
        g.fillRect(Math.round(footX - cam - w), FLOOR_Y + 1, Math.round(w * 2), 2);
        g.fillRect(Math.round(footX - cam - w + 2), FLOOR_Y + 3, Math.round(w * 2 - 4), 1);
      }
      // сліди спецприйомів
      this.moveFx(S, g, cam, pos);
      // герої: той, хто атакує, малюється поверх
      const order = F[0].st === 'atk' && F[1].st !== 'atk' ? [1, 0] : [0, 1];
      for (const i of order) this.drawFighter(g, S, F[i], cam, fin, pos[i], gap);
      // снаряди
      for (const p of S.pr) {
        if (p.prop) drawProp(g, ARENAS[S.arena], p.x - cam, FLOOR_Y - p.y, true);
        else this.drawProj(g, p, cam);
      }
    }
    if (fin && fin.front) fin.front(g, cam);

    // частинки
    this.parts = this.parts.filter((p) => --p.life > 0);
    for (const p of this.parts) {
      p.x += p.vx; p.y += p.vy; p.vy -= p.g; if (p.y < 0 && p.g > 0) { p.y = 0; p.vy *= -0.4; }
      g.fillStyle = p.color; g.globalAlpha = p.life / p.max > 0.4 ? 1 : 0.55;
      g.fillRect(Math.round(p.x - cam), Math.round(FLOOR_Y - p.y), p.s, p.s);
    }
    g.globalAlpha = 1;
    if (this.flash > 0) { g.fillStyle = `rgba(255,255,255,${Math.min(0.8, this.flash * 0.22)})`; g.fillRect(0, 0, VIEW_W, VIEW_H); this.flash -= 1; }

    if (S.ph === 'select') this.drawSelectSprites(g, S);

    // масштабування на екран
    const c = this.ctx;
    c.imageSmoothingEnabled = false;
    let ox = 0, oy = 0;
    if (this.shake > 0.3) { ox = Math.round((Math.random() - 0.5) * this.shake) * SCALE; oy = Math.round((Math.random() - 0.5) * this.shake) * SCALE; this.shake *= 0.82; } else this.shake = 0;
    c.fillStyle = '#0b0818'; c.fillRect(0, 0, this.cv.width, this.cv.height);
    c.drawImage(this.low, ox, oy, VIEW_W * SCALE, VIEW_H * SCALE);

    if (S.ph === 'select') this.drawSelectHud(c, S, meta);
    else this.drawHud(c, S, meta);
    if (meta.score && meta.total) {
      const [superman, hancock] = meta.total;
      const [roomSuperman, roomHancock] = meta.score;
      const score = `Супермен ${superman} : ${hancock} Хенкок   ·   У кімнаті ${roomSuperman} : ${roomHancock}` +
        (meta.scorePending ? '   ·   очікує збереження' : '');
      this.text(c, score, 640, S.ph === 'select' ? 104 : 140, 21, '#ffe27a', 'center');
    }
    if (meta.waiting) this.text(c, 'Очікування суперника…', 640, 690, 26, '#ffe27a', 'center');
  }

  // ---------- герой ----------
  drawFighter(g, S, f, cam, fin, worldX, gap) {
    if (f.st === 'gone') return;
    const sp = this.spr[f.i], buf = sp.buf, alt = f.i === 1 && S.sel[0].c === S.sel[1].c;
    let pose, oy = 0, post = null;
    if (fin && fin.pose[f.i]) { pose = fin.pose[f.i].pose; oy = fin.pose[f.i].oy || 0; post = fin.pose[f.i].post; }
    else pose = fin ? fighterPose(f,this.time) : this.previous[f.i].pose;
    if (f.hidden) return;
    const J = solve(pose, BODY[f.ch]);
    buf.clear();
    if (f.st === 'hit' && f.frozen) post = { tint: [[123,226,255],.72] };
    if (!f.stop || sp.clothTick == null) sp.clothTick = this.time;
    if (ROSTER[S.sel[f.i].c].atlas && this.hancock) {
      drawHancock(buf,this.hancock,f,pose,sp.clothTick,alt,gap,this.previous[f.i]?.landed,fin?.pose[f.i]?.atlasFrame);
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
    const x=worldX-cam+(frame?.ox || 0), y=FLOOR_Y-f.y-oy;
    this.blit(g, sp, x, y, f.face, frame?.scale || 1);
    if (f.st === 'atk' && f.mv === 'z_frost' && f.t >= 16 && f.t < 26) {
      for (let i=0; i<90; i++) {
        const k = ((i*23+f.t*9)%90)/90;
        g.fillStyle = i%3 ? '#80e8ffbf' : '#ffffff';
        g.fillRect(x+f.face*(J.head[0]+4+34*k),y-J.head[1]+2+k*(7+11*Math.sin(i*22)),2,1.5);
      }
    }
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

  drawProj(g,p,cam) {
    const x = Math.round(p.x-cam), d = Math.sign(p.vx);
    if (p.k === 'heat') {
      const y = FLOOR_Y-p.y;
      this.heat(g,x-d*Math.min(38,6+4*p.t),y,x+d*7,y,1);
      g.fillStyle = '#fff9da'; g.fillRect(x+d*5-1,y-3,2,6);
    } else {
      for (let i=-7;i<=7;i+=2) {
        const h = 2+Math.floor((8-Math.abs(i))*(1+((p.t+i+10)%4)*.25));
        g.fillStyle = '#4b3345'; g.fillRect(x+i,FLOOR_Y-h,3,h);
        g.fillStyle = '#f3b474'; g.fillRect(x+i,FLOOR_Y-h,3,2);
        g.fillStyle = '#b58676'; g.fillRect(x+i-d*4,FLOOR_Y-h-3,2,2);
      }
    }
  }

  moveFx(S,g,cam,pos) {
    for (const f of S.F) {
      if (f.st !== 'atk') continue;
      const m=CHARS[f.ch].moves[f.mv], age=f.t-m.su;
      const x=pos[f.i]-cam, y=FLOOR_Y-f.y;
      if (f.hidden) {
        const target = pos[1-f.i]-cam;
        this.ring(g,target,FLOOR_Y,22-(f.t-8),.2);
        for (let j=-2;j<=2;j++) {
          g.fillStyle='#ffebc191'; g.fillRect(x+j*4,Math.max(0,130-(f.t-8)*16),1,20);
        }
        continue;
      }
      if (age<0 || age>=m.ac || f.rt>=0) continue;
      switch (m.a) {
        case 'ram': case 'comet':
          for (let i=0;i<6;i++) {
            g.fillStyle = i%2 ? '#fff3dcaf' : '#b3dcff99';
            g.fillRect(Math.round(x-f.face*(8+(i*7+age)%14)),y-10-i*5,-f.face*(8+i*3),1);
          }
          if (m.a === 'ram') this.dust(pos[f.i],1);
          break;
        case 'burst':
          this.ring(g,x,y-32,11+age*2,1.25);
          this.ring(g,x,y-32,6+age*2,1.25);
          break;
        case 'slam': this.dust(pos[f.i]+f.face*15,14); break;
        case 'drop': case 'dive': case 'zenith':
          for (let j=-2;j<=2;j++) {
            g.fillStyle='#fff5cb99';
            g.fillRect(x+j*4,y-(m.a==='zenith'? 7:43),1,(m.a==='zenith'?1:-1)*(9+(j*7+age+17)%19));
          }
          break;
      }
    }
  }

  // Постановка змінює тільки координати рендера. Стан бою спільний для обох клієнтів.
  finisherState(S) {
    const w=S.fin.by, a=S.F[w], d=S.F[1-w], t=S.fin.t, Z=POSES;
    const st={ pose:[null,null], dark:0 };
    if (S.fin.done) return st;
    if (S.fin.variant) return this.alternateFinisher(S, st, a, d);
    const ramp=(start,len)=>ease((t-start)/len);
    st.dark=.64*ramp(0,25)*(1-ramp(137,40));
    if (a.ch===0) {
      const lift=19*ramp(0,38)*(1-ramp(133,44));
      const pose=lerpPose(Z.sun,Z.finBeam,ramp(0,35)*(1-ramp(135,40)));
      const head=solve(pose,BODY[0]).head;
      st.pose[w]={ pose, oy:lift };
      st.pose[1-w]={ pose:lerpPose(Z.dizzy1,Z.vicLift,ramp(54,14)), oy:12*ramp(55,32),
        post:t>=91 ? {sil:[255,224,159],dissolve:ramp(98,44),fromTop:true} : null };
      st.front=(g,cam)=>{
        const x=a.x-cam+(head[0]+3)*a.face, y=FLOOR_Y-head[1]-lift;
        if (t>20 && t<142) {
          g.fillStyle='#fe1637'; g.fillRect(x-4,y-1,8,2);
          g.fillStyle='#fff1d6'; g.fillRect(x-1,y-1,3,2);
        }
        if (t>=55 && t<142) {
          const tx=d.x-cam, ty=FLOOR_Y-37-12*ramp(55,32);
          this.heat(g,x,y,tx,ty,1.5+(t%4)*.3);
          this.heat(g,x-a.face*2,y-1,tx,ty-3,1);
          for (let i=0;i<4;i++) this.spark(d.x,FLOOR_Y-ty,i%2?'#ff622e':'#fff49d',3,16);
        }
      };
    } else {
      const rush=ramp(24,20), strike=ramp(56,8), travel=(d.x-a.x-18*a.face)*rush;
      const wind=lerpPose(Z.storm,Z.ram_h,ramp(0,22));
      const swing=lerpPose(lerpPose(wind,Z.upper_w,ramp(42,14)),Z.upper_h,strike);
      st.pose[w]={ pose:lerpPose(swing,Z.stormWin,ramp(105,45)), ox:travel*(1-ramp(113,54)) };
      const fly=clamp01((t-62)/53);
      st.pose[1-w]={pose:lerpPose(Z.dizzy1,Z.airHit,strike),oy:fly*145,ox:a.face*fly*25,scale:1-fly*.91};
      st.front=(g,cam)=>{
        const x=d.x-cam;
        if (t>24 && t<44) this.dust(a.x+travel,3);
        if (t>=62 && t<84) {
          this.ring(g,x,FLOOR_Y-32,5+(t-62)*2.1,.52);
          this.spark(d.x,32,'#fff1bb',3,14);
        }
        if (t>=66 && t<115) {
          g.fillStyle='#ffe4ab99';
          for (let j=-2;j<=2;j++) g.fillRect(x+a.face*fly*25+j*3,FLOOR_Y-fly*145,1,12+(t+j*4)%15);
        }
        if (t>=115 && t<145) {
          const r=12*(1-ramp(115,30));
          g.fillStyle='#fffac8';g.fillRect(x+a.face*25-r,31,2*r,1);g.fillRect(x+a.face*25,31-r,1,2*r);
        }
      };
    }
    return st;
  }

  alternateFinisher(S, st, a, d) {
    const { t, variant } = S.fin, Z = POSES;
    const ramp = (start, length) => ease((t - start) / length);
    const attack = ramp(38, 18);
    const vanish = ramp(86, 24);
    const ice = a.ch === 0 && variant === 1;
    const sun = a.ch === 0 && variant === 2;
    const meteor = a.ch === 1 && variant === 1;
    const storm = a.ch === 1 && variant === 2;
    const tint = ice ? [136, 230, 255] : sun ? [255, 211, 105] : meteor ? [255, 152, 98] : [190, 178, 255];
    const color = `rgb(${tint.join(',')})`;
    st.dark = .72 * ramp(0, 24) * (1 - ramp(118, 42));
    const ascent = ramp(10, 36) * (1 - ramp(54, 13));
    const windup = ice ? Z.finBeam : sun ? Z.sun : meteor ? Z.upper_h : Z.ram_h;
    st.pose[a.i] = {
      pose: lerpPose(windup, a.ch ? Z.stormWin : Z.sun, ramp(111, 32)),
      oy: meteor ? ascent * 117 : sun ? ramp(10, 30) * (1 - ramp(95, 40)) * 25 : 0,
      ox: meteor ? (d.x - a.x - a.face * 20) * ramp(38, 29) : 0,
      atlasFrame: meteor ? (t < 54 ? 13 : t < 70 ? 31 : t < 108 ? 34 : 47) : (t < 39 ? 40 : t < 106 ? 41 : 47),
    };
    st.pose[d.i] = {
      pose: lerpPose(Z.dizzy1, ice ? Z.vicLift : Z.airHit, attack),
      oy: storm ? ramp(45, 47) * 63 : sun ? attack * 13 : 0,
      ox: storm ? Math.sin(t * .23) * 16 * attack : 0,
      atlasFrame: t < 55 ? 46 : ice ? 42 : 44,
      post: t < 48 ? null : { tint: [tint, attack * .85], dissolve: vanish, fromTop: ice || storm },
    };
    st.front = (g, cam) => {
      const x = d.x - cam, y = FLOOR_Y - 34 - st.pose[d.i].oy;
      g.fillStyle = color;
      if (ice && t >= 40 && t < 109) {
        for (let i = 0; i < 26; i++) {
          const flow = ((i * 17 + t * 5) % 100) / 100;
          g.fillRect(a.x - cam + (d.x - a.x) * flow, FLOOR_Y - 42 + ((i * 23) % 24) * flow, 2, 1);
        }
        g.globalAlpha = .36 * attack * (1 - vanish);
        g.fillRect(x - 13, FLOOR_Y - 57, 26, 57);
        g.globalAlpha = 1;
      }
      if (sun && t >= 40 && t < 109) {
        this.heat(g, x - 12, -8, x, y + 12, 3 + attack * 2);
        this.heat(g, x + 10, -8, x, y + 12, 2);
      }
      if (meteor && t >= 53 && t < 80) {
        for (let i = 0; i < 5; i++) g.fillRect(Math.round(x - 18 + i * 7), Math.max(0, FLOOR_Y - st.pose[a.i].oy - 54 - i * 4), 2, 22);
      }
      if (storm && t >= 40 && t < 118) {
        for (let i = 0; i < 5; i++) this.ring(g, x, FLOOR_Y - 9 - i * 14, 14 + i * 4 + (t + i * 4) % 9, .35);
        for (let i = 0; i < 16; i++) g.fillRect(x + Math.sin(i * 2 + t * .19) * (14 + i), FLOOR_Y - ((i * 13 + t * 2) % 92), 3, 1);
      }
      if (t >= 66 && t < 116) {
        this.ring(g, x, meteor ? FLOOR_Y - 2 : y, 4 + (t - 66) * 1.3, .62 * (1 - ramp(84, 32)));
        this.spark(d.x, meteor ? 5 : FLOOR_Y - y, color, 3, 12);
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
      if (slot.atlas && this.hancock) drawHancock(sp.buf,this.hancock,f,pose,this.time,alt);
      else drawChar(sp.buf,slot.ch,solve(pose,BODY[slot.ch]),alt,this.time,f);
      sp.img.data.set(sp.buf.d); sp.x.putImageData(sp.img, 0, 0);
      this.blit(g, sp, cx, 135, i ? -1 : 1, s.ok ? 1.31 : 1.46);
    }
  }

  drawSelectHud(c, S, meta) {
    this.text(c, 'ОБЕРИ ГЕРОЯ', 640, 76, 54, '#ffe27a', 'center');
    for (let i = 0; i < 2; i++) {
      const s = S.sel[i], C = ROSTER[s.c], cx = i ? 960 : 320, col = colors(C);
      const who = meta.labels ? meta.labels[i] : 'ГРАВЕЦЬ ' + (i + 1);
      this.text(c, who, cx, 152, 24, '#cfc6ee', 'center');
      this.text(c, (s.ok ? '' : '◄  ') + C.name + (s.ok ? '' : '  ►'), cx, 608, 42, col[0], 'center');
      const title = C.atlas && !this.hancock ? (this.atlasError ? 'Спрайти недоступні' : 'Завантаження…') : C.title;
      this.text(c, title, cx, 642, 22, '#e8e2ff', 'center');
      for (let n=0; n<ROSTER.length; n++) {
        c.fillStyle = n===s.c ? col[0] : '#635778';
        c.fillRect(cx+(n-(ROSTER.length-1)/2)*24-9,652,18,4);
      }
      if (s.ok) this.text(c, 'ГОТОВИЙ!', cx, 196, 30, col[1], 'center');
    }
    this.text(c, 'VS', 640, 370, 64, '#ff4a6a', 'center');
    this.text(c, ARENAS[S.arena].name, 640, 406, 20, '#ffe27a', 'center');
    if (meta.mode !== 'demo' && !S.sel[0].ok) this.text(c, meta.me === 1 ? 'Арену обирає хост' : 'E — змінити арену', 640, 431, 16, '#e8e2ff', 'center');
    if (S.sel[0].ok && S.sel[1].ok) this.text(c, 'Починаємо…', 640, 690, 28, '#ffffff', 'center');
    else if (meta.hint) this.text(c, meta.hint, 640, 690, 22, '#cfc6ee', 'center');
  }

  // ---------- HUD ----------
  text(c, str, x, y, size, color, align = 'left', stroke = true) {
    c.font = `900 ${size}px ${FONT}`; c.textAlign = align; c.textBaseline = 'alphabetic';
    if (stroke) { c.lineJoin = 'round'; c.lineWidth = Math.max(4, size / 6); c.strokeStyle = '#120c26'; c.strokeText(str, x, y); }
    c.fillStyle = color; c.fillText(str, x, y);
  }

  drawHud(c, S, meta) {
    const F = S.F; if (!F) return;
    const BW = 500, BH = 30, BY = 40;
    for (let i = 0; i < 2; i++) {
      const f = F[i], C = ROSTER[S.sel[i].c], col = colors(C);
      if (this.hpLag[i] < f.hp) this.hpLag[i] = f.hp; else this.hpLag[i] += (f.hp - this.hpLag[i]) * 0.06;
      const x0 = i ? 720 : 60, lag = (this.hpLag[i] / 100) * BW, hp = (f.hp / 100) * BW;
      c.fillStyle = '#120c26'; c.fillRect(x0 - 6, BY - 6, BW + 12, BH + 12);
      c.fillStyle = '#3a1830'; c.fillRect(x0, BY, BW, BH);
      // здоров'я «тане» до зовнішнього краю, залишок притиснутий до центру
      c.fillStyle = '#ffffff'; c.fillRect(i ? x0 : x0 + BW - lag, BY, lag, BH);
      c.fillStyle = f.hp > 50 ? '#ffd23a' : f.hp > 25 ? '#ff9a2a' : '#ff4040'; c.fillRect(i ? x0 : x0 + BW - hp, BY, hp, BH);
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(i ? x0 : x0 + BW - hp, BY + 3, hp, 5);
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(i ? x0 : x0 + BW - hp, BY + BH - 7, hp, 7);
      const you = meta.me === i ? ' (ВИ)' : '';
      this.text(c, C.name + you, i ? x0 + BW : x0, BY + BH + 36, 28, col[0], i ? 'right' : 'left');
      for (let k = 0; k < WINS_NEEDED; k++) {
        const px = i ? x0 + 16 + k * 30 : x0 + BW - 16 - k * 30;
        c.beginPath(); c.arc(px, BY + BH + 26, 10, 0, 7); c.fillStyle = '#120c26'; c.fill();
        c.beginPath(); c.arc(px, BY + BH + 26, 7, 0, 7); c.fillStyle = S.wins[i] > k ? '#ffe27a' : '#4a3a6a'; c.fill();
      }
      // назва спецприйому
      const p = this.pop[i];
      if (p) { if (++p.t > 50) this.pop[i] = null; else { c.globalAlpha = p.t > 38 ? (50 - p.t) / 12 : 1; this.text(c, p.text, i ? x0 + BW : x0, BY + BH + 72, 24, col[1], i ? 'right' : 'left'); c.globalAlpha = 1; } }
      // лічильник комбо показується на боці того, хто б'є
      const cb = this.combo[i];
      if (cb) {
        if (++cb.t > 80) this.combo[i] = null;
        else {
          const s = 1 + Math.max(0, 6 - cb.t) * 0.06, a = cb.t > 62 ? (80 - cb.t) / 18 : 1, x = i ? 1220 : 60, al = i ? 'right' : 'left';
          c.globalAlpha = a;
          this.text(c, cb.n + (cb.n < 5 ? ' УДАРИ' : ' УДАРІВ'), x, 250, Math.round(44 * s), '#ffe27a', al);
          this.text(c, cb.dmg + '% шкоди', x, 286, 24, '#ffffff', al);
          c.globalAlpha = 1;
        }
      }
    }
    // таймер
    const sec = Math.max(0, Math.ceil(S.timer / 60));
    c.fillStyle = '#120c26'; c.fillRect(590, 24, 100, 64);
    this.text(c, String(sec).padStart(2, '0'), 640, 76, 54, sec <= 10 ? '#ff5050' : '#ffffff', 'center');
    if (meta.ping != null) this.text(c, `пінг ${meta.ping} мс`, 640, 112, 16, '#a79cd0', 'center');
    if (S.ph === 'fight' && meta.mode !== 'demo') {
      const arena = ARENAS[S.arena];
      const ready = F.some(f => (meta.me < 0 || meta.me === f.i) && S.props.some((available, i) => available && Math.abs(f.x - PROP_POSITIONS[i]) <= PROP_RANGE));
      if (ready) {
        const keys = meta.mode === 'local' ? 'E / Page Down' : 'E';
        this.text(c, `${arena.prop} · ${keys} / Select`, 640, 648, 24, arena.color, 'center');
      }
    }

    // банери
    const b = this.banner;
    if (b) {
      if (++b.t > b.dur || (b.finishHint && S.ph !== 'finish')) this.banner = null;
      else {
        const s = b.t < 8 ? 1.6 - 0.6 * ease(b.t / 8) : 1, a = b.dur - b.t < 10 ? (b.dur - b.t) / 10 : 1;
        c.globalAlpha = a;
        if (b.finishHint) {
          const blink = Math.floor(b.t / 14) % 2;
          this.text(c, b.text, 640, 210, Math.round(84 * s), blink ? '#ff3a5a' : '#ffffff', 'center');
          const h = b.finishHint, me = meta.me == null || meta.me < 0 || meta.me === h.w || meta.mode !== 'online';
          if (me) {
            const keys = meta.mode === 'local' && h.w === 1 ? ['Num3 /', 'Num4 ;', 'Num5 ′'] : ['L', 'H', 'J'];
            const moves = FINISHERS[F[h.w].ch].map((fin, i) => keys[i] + ' — ' + fin.name);
            this.text(c, moves.join('   ·   '), 640, 262, 21, '#ffe27a', 'center');
            this.text(c, 'Геймпад: B / A / X', 640, 319, 18, '#e8e2ff', 'center');
          }
          const left = Math.max(0, 1 - S.pt / FINISH_TIME);
          c.fillStyle = '#120c26'; c.fillRect(440, 280, 400, 14); c.fillStyle = '#ff3a5a'; c.fillRect(443, 283, 394 * left, 8);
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
        this.text(c, 'ФАТАЛІТІ', 640, 220, 96, '#ff3a5a', 'center');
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
