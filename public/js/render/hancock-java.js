import { extendJavaAtlas, tween, origin } from './hancock-java-combat.js';
import { CHARS } from '../sim/data.js';
import { DETAIL, SPR_OX, SPR_OY } from './pixel.js';

const bonus = 46; // RP16[0] починається після 46 областей RP10
const low = bonus+2, stand = bonus+3, reach = bonus+4, lift = bonus+5, win = bonus+6;
const run = [2,7,3,4,0,1]; // RP10, послідовність 1
const glide = [29,26,34];
const rush = [21,22,31];
const rise = [27,28,30,33];

function sample(ids,t,len) {
  return ids[Math.min(ids.length-1,Math.floor(Math.max(0,t)*ids.length/Math.max(1,len)))];
}

// Підготовка, контакт і повернення відтворюються за годинником симуляції.
const rest = tween('breath','ready');
const guard = tween('ready','guard');
const duck = tween('breath','duck');
const prep=(...names)=>tween(...names).slice(0,-1);
const attacks = {
  h_p:     [prep('ready','load','jab'), ['jab'], tween('jab','ready').slice(1)],
  h_p2:    [prep('jab','charge','body'), ['body'], tween('body','charge','ready')],
  h_h:     [prep('ready','load','wind','hook'), ['hook',...prep('hook','through')], tween('through','charge','breath','ready')],
  h_h2:    [prep('charge','high','hammer'), prep('hammer','low'), tween('low','charge','breath','ready')],
  h_k:     [prep('ready','chamber','boot'), ['boot'], tween('boot','chamber','breath','ready')],
  h_k2:    [prep('chamber','knee'), ['knee'], tween('knee','chamber','ready')],
  h_cp:    [prep('duck','cover','poke'), ['poke'], tween('poke','duck')],
  h_ck:    [prep('duck','coil','sweep'), ['sweep'], tween('sweep','coil','duck','breath')],
  h_ch:    [prep('duck','scoop','upper'), tween('upper','peak'), tween('peak','upper','guard','breath','ready')],
  h_jp:    [[28,...prep('tuck','dive')], tween('dive','strike'), [28]],
  h_jk:    [[28,...prep('tuck','flying')], tween('flying','heel'), [28]],
  h_throw: [prep('ready','grab'), ['grab'], [...tween('grab','release'),reach,'grab','guard','ready']],
  h_toss:  [prep('ready','duck','under'), ['under'], [...tween('under','release','hoist'),lift,reach,'guard','ready']],
  h_bolt:  [prep('ready','high','hammer','slam'), ['slam'], ['slam',...tween('slam','duck','breath','ready')]],
  h_ram:   [[2,7,8], rush, [32,23,27,28,6,'breath','ready']],
  h_drop:  [['duck',28,9,'tuck'], tween('plunge','land'), tween('land','duck','breath','ready')],
  h_burst: [tween('ready','charge'), tween('burst','sprawl'), tween('sprawl','burst','guard','ready')],
};

function attackFrame(f) {
  const m=CHARS[1].moves[f.mv], [wind,hit,back]=attacks[f.mv];
  if (f.rt>=0) return sample(back,f.rt,m.rc);
  if (f.mv==='h_drop' && f.t<m.su)
    return wind[f.t<4 ? 0 : f.t<6 ? 1 : f.t<m.tp.f ? 2 : 3];
  if (f.t<m.su) return sample(wind,f.t,m.su);
  const age=f.t-m.su;
  if (m.untilLand) return sample(hit,age,9);
  if (age<m.ac) return sample(hit,age,m.ac);
  return sample(back,age-m.ac,m.rc);
}

function finishFrame(t,variant) {
  if (variant===1) {
    if (t<10) return sample([stand,bonus,low],t,10);
    if (t<42) return sample([9,10,...rise],t-10,32);
    if (t<68) return sample([28,27,37,37],t-42,26);
    if (t<110) return sample([low,bonus+1,bonus,stand],t-68,42);
  } else if (variant===2) {
    if (t<42) return sample([stand,bonus,low,reach],t,42);
    if (t<110) return sample([lift,win,lift,reach],t-42,68);
  } else {
    if (t<24) return sample([stand,1,2,6],t,24);
    if (t<44) return sample([8,...glide,...rush],t-24,20);
    if (t<64) return sample([27,28,low,reach,lift],t-44,20);
    if (t<110) return sample([win,lift,reach,stand],t-64,46);
  }
  return win;
}

export function javaFrame(f,fin,landed=false) {
  const t=f.t;
  switch (f.st) {
    case 'stand':
      if (landed && t<7) return sample(duck,6-t,7);
      return sample(rest,Math.abs((t%48)-24),25);
    case 'walk': {
      const i=Math.floor(t*Math.abs(f.vx)/4)%run.length;
      return run[f.vx*f.face<0 ? run.length-1-i : i];
    }
    case 'dash': return f.dd<0 ? sample([5,33,30,28,6,1],t,18) :
      sample([2,7,8,...glide,27,28,1],t,16);
    case 'jump':
      if (t<5) return sample([6,28],t,5);
      if (f.vy<-3) return sample([27,28,6],t-24,10);
      if (f.vx) return sample([10,8,...glide,23,27],t-5,20);
      return sample([30,33,30,28],t-5,20);
    case 'crouch': return sample(duck,t,4);
    case 'block': case 'bstun': return f.bc ? 'cover' : f.st==='bstun' ? 'recoil' : sample(guard,t,3);
    case 'atk': return attackFrame(f);
    case 'hit': return f.lowHit ? 'scoop' : 'brace';
    case 'air_hit': return f.vy>0 ? 30 : f.y>16 ? 27 : 37;
    case 'down': case 'ko': return 36;
    case 'getup': return sample([36,37,low,bonus+1,bonus,stand],t,14);
    case 'dizzy': return sample([bonus+7,bonus+8,bonus+9,bonus+8],t%66,66);
    case 'win': return sample([stand,reach,lift,win],t,15);
    case 'fin_att': return finishFrame(fin?.t ?? t,fin?.variant ?? 0);
    case 'fin_vic': return t<45 ? bonus+8 : t<63 ? 28 : 37;
    default: return stand;
  }
}

const asset=name=>new URL('../../sprites/hancock-java'+name,import.meta.url);
export async function loadJavaHancock() {
  const response=await fetch(asset('.json'));
  if (!response.ok) throw Error('Hancock Java ME: '+response.status);
  const regions=await response.json();
  const sources=await Promise.all(['RP10','RP16'].map(async pack=>{
    const image=new Image();
    image.src=asset('-'+pack+'.png').href;
    await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=image.naturalWidth;
    canvas.height=image.naturalHeight;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(image,0,0);
    const pixels=new Uint32Array(ctx.getImageData(0,0,canvas.width,canvas.height).data.buffer);
    return regions[pack].map(([x,y,w,h])=>{
      if (x<0 || y<0 || w<=0 || h<=0 || x+w>canvas.width || y+h>canvas.height)
        throw Error('Hancock Java ME: '+pack);
      return {pixels,stride:canvas.width,offset:y*canvas.width+x,w,h};
    });
  }));
  if (sources[0].length!==bonus || sources[1].length!==12) throw Error('Hancock Java ME: atlas');
  return extendJavaAtlas(sources.flat());
}

// Точка під тазом у координатах області. Для поз у польоті — висота
// нижнього краю над стопами.
const pivotX = [
  16,10,10,30,23,10,13,31,29,17,26,10,31,30,23,16,10,
  null,null,null,null,35,40,35,35,35,35,24,15,35,13,39,35,13,35,35,35,30,35,31,
  24,16,12,12,16,10,11,12,13,11,8,12,9,11,11,11,11,12,
];
export function javaPlacement(f,id) {
  if (typeof id==='string') return [SPR_OX-origin*DETAIL,SPR_OY,DETAIL];
  const scale=id>=bonus ? 5 : id===9 ? 3 : DETAIL;
  let y=0;
  if (id>=21 && id<=39 && !['ko','down','getup','air_hit'].includes(f.st))
    y=[28,30,33].includes(id) ? 1 : id===27 ? 6 : id===37 ? 0 : 14;
  if (id===8 || id===10) y=6;
  return [SPR_OX-pivotX[id]*scale, SPR_OY-y*DETAIL, scale];
}

export function drawJavaHancock(buf,atlas,f,fin,landed=false) {
  const id=javaFrame(f,fin,landed);
  const {pixels,stride,offset,w,h}=atlas[id];
  const [x,bottom,scale]=javaPlacement(f,id);
  const out=new Uint32Array(buf.d.buffer);
  for (let v=0;v<h;v++) {
    const dst=(bottom+(v-h)*scale)*buf.w+x;
    const src=offset+v*stride;
    for (let u=0;u<w;u++) {
      const start=dst+u*scale;
      out.fill(pixels[src+u],start,start+scale);
    }
    for (let k=1;k<scale;k++) out.copyWithin(dst+k*buf.w,dst,dst+w*scale);
  }
}
