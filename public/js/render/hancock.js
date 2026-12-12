// Хенкок 2. Нумерація поз зліва направо, від нуля, 8 × 6.
import { CHARS } from '../sim/data.js';
import { DETAIL, SPR_OX, SPR_OY } from './pixel.js';

const CELL = 181, COLUMNS = 8;
// Точка опори кожної пози в комірці. Масштаб спільний, а при ударах
// центр ваги зміщується відносно опорної ноги.
const anchors = [
  [91,162],[93,162],[91,162],[85,162],[91,162],[86,162],[83,154],[91,162],
  [91,161],[88,144],[87,142],[85,157],[81,161],[82,155],[77,147],[84,150],
  [90,162],[72,162],[70,157],[91,162],[64,161],[92,171],[68,158],[74,172],
  [80,163],[72,163],[73,163],[70,148],[67,145],[82,145],[80,154],[73,138],
  [78,158],[76,162],[80,153],[82,168],[84,170],[73,149],[82,158],[74,153],
  [91,159],[81,158],[92,160],[86,150],[96,137],[105,117],[91,158],[91,161],
];

// Замах, контакт, повернення. Тривалість фаз задає звичайний Хенкок.
const clips = {
  h_p:     [[16],      17, [16,0]],
  h_p2:    [[16,32],   18, [32,1]],
  h_h:     [[1,19,16], 20, [32,16,1]],
  h_h2:    [[32,33,21],22, [34,11,1]],
  h_k:     [[1,24,26], 25, [26,24,1]],
  h_k2:    [[1,24],    26, [24,11,1]],
  h_cp:    [[10,29],   27, [29,10]],
  h_ck:    [[11,10],   28, [10,9,10]],
  h_ch:    [[10,29],   33, [23,35,16,1]],
  h_jp:    [[13,30],   31, [30,13]],
  h_jk:    [[13,14],   15, [14,13]],
  h_throw: [[1,32],    33, [35,32,1]],
  h_toss:  [[11,34,32],33, [35,33,32,1]],
  h_bolt:  [[19,36,21],37, [37,34,11,1]],
  h_ram:   [[1,38,6],  39, [6,38,11,1]],
  h_drop:  [[11,12,13],31, [37,34,11,1]],
  h_burst: [[19,40],   41, [41,32,16,1]],
};

const sample = (frames, t, length) =>
  frames[Math.min(frames.length-1, Math.floor(t*frames.length/length))];

function attack(f) {
  const m = CHARS[f.ch].moves[f.mv];
  const [wind,contact,recover] = clips[f.mv];
  if (f.rt>=0) return sample(recover,f.rt,m.rc);
  if (f.mv==='h_drop' && f.t<8) return f.t<4 ? 11 : 12;
  if (f.t<m.su) return sample(wind,f.t,m.su);
  if (m.a==='upper' && f.t>=m.su+2 && f.t<m.su+m.ac) return 23;
  if (m.untilLand || f.t<m.su+m.ac) return contact;
  return sample(recover,f.t-m.su-m.ac,m.rc || 6);
}

export function hancockFrame(f, time, landed=false) {
  const t = f.t;
  switch (f.st) {
    case 'stand':
      if (landed && t<6) return t<3 ? 11 : 1;
      return [0,16,1,16][Math.floor(time/10)%4];
    case 'walk': {
      const step = Math.floor(t*Math.abs(f.vx)/6)%4;
      return 2+(f.vx*f.face>0 ? step : (4-step)%4);
    }
    case 'dash': return f.dd<0 ? (t<11 ? 7 : 0) : (t<4 ? 38 : t<11 ? 6 : 11);
    case 'block': case 'bstun': return f.bc ? 9 : 8;
    case 'crouch': return t<3 ? 11 : 10;
    case 'jump': return t<5 || f.vy<-4 ? 12 : f.vx && t>=8 && t<=24 ? 14 : 13;
    case 'atk': return attack(f);
    case 'hit': return t===0 ? 16 : f.stun<5 && !f.frozen ? 1 : f.lowHit ? 43 : 42;
    case 'air_hit': return t===0 && !f.y ? 42 : f.vy<0 && f.y<14 ? 45 : 44;
    case 'down': case 'ko': return 45;
    case 'getup': return sample([45,34,10,11,1],t,14);
    case 'dizzy': return t%60<32 ? 46 : 43;
    case 'win': return t<6 ? 40 : 47;
    case 'fin_att':
      if (t<42) return t<12 ? 38 : 39;
      if (t<64) return t<56 ? 29 : 22;
      return t<105 ? 23 : t<126 ? 35 : 47;
    case 'fin_vic': return t<56 ? 46 : t<64 ? 42 : 44;
    default: return 0;
  }
}

export async function loadHancock() {
  const img = new Image();
  img.src = new URL('../../sprites/hancock-2.png', import.meta.url).href;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  if (canvas.width!==COLUMNS*CELL || canvas.height!==6*CELL) throw Error('Невірний розмір атласу Хенкока');
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img,0,0);
  return new Uint32Array(ctx.getImageData(0,0,canvas.width,canvas.height).data.buffer);
}

// Копіюємо кадр у спільний RGBA-буфер. Дзеркалення, замороження,
// спалахи і розчинення під час фаталіті лишаються спільними.
export function drawHancock(buf, atlas, f, pose, time, alt, gap=Infinity, landed=false, frame) {
  const id = frame ?? hancockFrame(f,time,landed);
  const [ax,ay] = anchors[id];
  const stride = CELL*COLUMNS;
  const src = Math.floor(id/COLUMNS)*CELL*stride+(id%COLUMNS)*CELL;
  const dst = new Uint32Array(buf.d.buffer);
  const scale = DETAIL/2.42;
  const spin = f.st==='jump' || (f.st==='atk' && f.air) ? pose.rot : 0;
  const rad = spin*Math.PI/180, cos = Math.cos(rad), sin = Math.sin(rad);
  const lift = [13,14,30,44].includes(id) ? 6 : [15,31].includes(id) ? 4 : 0;
  // На близькій відстані прибираємо руку в захист, а центр випадів
  // зміщуємо так, щоб кулак чи чобіт не проходив за спину суперника.
  const near = Math.max(0,Math.min(1,(44-gap)/10));
  const retreat = [25,28,15].includes(id) ? 6 : [20,39].includes(id) ? 4 :
    [0,1,2,4,16,17,18,27].includes(id) ? 2 : 0;
  const reach = f.st==='atk' && (id===33 || (id===26 && f.mv==='h_k2')) ? 3 : 0;
  const dx = SPR_OX + Math.round((reach-near*retreat)*DETAIL);
  const dy = SPR_OY + 2 - lift*DETAIL;
  const pivot = spin ? 22*DETAIL : 0;
  for (let y=0; y<buf.h; y++) {
    const v = y-dy+pivot;
    let sx = ax + (-dx*cos+v*sin)/scale;
    let sy = ay + (dx*sin+v*cos-pivot)/scale;
    if (!spin && (sy<0 || sy>=CELL)) continue;
    for (let x=0; x<buf.w; x++, sx+=cos/scale, sy-=sin/scale) {
      if (sx>=0 && sx<CELL && sy>=0 && sy<CELL)
        dst[y*buf.w+x] = atlas[src+(sy|0)*stride+(sx|0)];
    }
  }
  if (alt) buf.tint([105,171,255],.28);
}
