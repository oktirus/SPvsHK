import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARS, ROSTER, COMBOS } from '../public/js/sim/data.js';
import { BTN, step } from '../public/js/sim/core.js';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { PixBuf, SPR_OY } from '../public/js/render/pixel.js';
import { drawJavaHancock, javaFrame, javaPlacement } from '../public/js/render/hancock-java.js';
import { extendJavaAtlas, origin } from '../public/js/render/hancock-java-combat.js';
import { fightSession, runSeq } from './helpers.js';

const slot = ROSTER.findIndex(c=>c.atlas==='hancock-java');
test('Хенкок 3 зберігає збіг бою, комбо та трьох добивань з оригіналом',()=>{
  if (slot < 0) return;
  assert.equal(ROSTER[slot].ch,1);
  assert.deepEqual(fightSession(slot,slot).F.map(f=>f.ch),[1,1]);
  for (const {seq} of COMBOS[1]) {
    const base=fightSession(1,0), java=fightSession(slot,0);
    for (const s of [base,java]) s.F[1].x=s.F[0].x+22;
    runSeq(base,seq,0,s=>{
      step(java,...s.prev);
      assert.deepEqual(java.F,s.F);
      assert.deepEqual(java.pr,s.pr);
      assert.deepEqual(java.ev,s.ev);
    });
  }
  for (const [variant,key] of [BTN.H,BTN.FIN_H,BTN.FIN_J].entries()) {
    const base=fightSession(1,0), java=fightSession(slot,0);
    for (const s of [base,java]) {
      s.wins[0]=1; s.F[1].x=s.F[0].x+22; s.F[1].hp=1;
    }
    for (let t=0;t<210;t++) {
      const input=t===0 ? BTN.P : base.ph==='finish' ? key : 0;
      step(base,input,0); step(java,input,0);
      assert.deepEqual(java.F,base.F);
      assert.deepEqual(java.fin,base.fin);
    }
    assert.equal(java.fin.variant,variant);
    assert.ok(java.fin.done);
  }
});

const read=suffix=>readFileSync(new URL('../docs/legacy-sprites/hancock-java'+suffix,import.meta.url));
const {RP10,RP16}=JSON.parse(read('.json'));

test('Java ME: обидва PNG та таблиці областей точно відповідають збірці a11',()=>{
  for (const [suffix,hash] of [
    ['-RP10.png','07c8b306d8c0200ca7495953aa97bfeb6048e612d62741d8d6d4ccfcefb3cd0c'],
    ['-RP16.png','10d7ced9c0e6e873770bf3d412ecf21db06ef5e09415d2936234ee07c1e1aed6'],
  ]) {
    const png=read(suffix);
    assert.equal(createHash('sha256').update(png).digest('hex'),hash);
    for (const [x,y,w,h] of suffix==='-RP10.png'?RP10:RP16) {
      assert.ok(x>=0 && y>=0 && w>0 && h>0 && x+w<=png.readUInt32BE(16) && y+h<=png.readUInt32BE(20));
    }
  }
  assert.equal(RP10.length,46);
  assert.equal(RP16.length,12);
  const canonical=JSON.stringify({RP10,RP16});
  assert.equal(createHash('sha256').update(canonical).digest('hex'),'cb24edcc51ba85df654b00eb22150680f726638973bab637a40ce726e352d243');
});

// Окремі синтетичні буфери повторюють розкладку PNG після декодування.
function testAtlas() {
  const pack=(rects,stride,h)=>{
    const pixels=new Uint32Array(stride*h).fill(0xff354d44);
    return rects.map(([x,y,w,h])=>({pixels,stride,w,h,offset:y*stride+x}));
  };
  return [...pack(RP10,208,550),...pack(RP16,76,186)];
}

test('Java ME: тінь RP16 зникає, пікселі взуття і висота опори зберігаються',()=>{
  const atlas=testAtlas();
  for (const r of atlas.slice(46)) {
    const bottom=r.offset+(r.h-1)*r.stride;
    r.pixels.fill(0xff527d94,bottom,bottom+r.w);
    r.pixels[bottom-r.stride]=0xff527d94;
    r.pixels[bottom-r.stride+1]=0xff527d93;
  }
  extendJavaAtlas(atlas);
  for (const [i,r] of atlas.slice(46).entries()) {
    const bottom=r.offset+(r.h-1)*r.stride;
    assert.equal(r.h,RP16[i][3]-1);
    assert.equal(r.pixels[bottom],0);
    assert.equal(r.pixels[bottom+1],0xff527d93);
    assert.equal(javaPlacement({st:'win'},46+i)[1],SPR_OY);
  }
});

test('Java ME: 17 різних контактів, кулаки й стопи в межах удару',()=>{
  const atlas=extendJavaAtlas(testAtlas());
  const contacts=new Set();
  for (const [mv,m] of Object.entries(CHARS[1].moves)) {
    const id=javaFrame({st:'atk',mv,t:m.su,rt:-1});
    assert.ok(!contacts.has(id),mv);
    contacts.add(id);
    if (!m.hb || typeof id==='number') continue;
    const [x,y,w,h]=m.hb, r=atlas[id];
    const reaches=r.pixels.some((color,i)=>{
      const u=i%r.w-origin,v=r.h-1-Math.floor(i/r.w);
      return color && u>=x+w-6 && u<x+w && v>=y && v<y+h;
    });
    assert.ok(reaches,mv);
  }
  assert.equal(contacts.size,17);
});

test('Java ME: усі стани, 17 прийомів і три добивання вміщуються у буфер',()=>{
  const atlas=extendJavaAtlas(testAtlas());
  const buf=new PixBuf(), base=fightSession(slot,0).F[0];
  const checked=new Set();
  function check(f,fin,landed) {
    const id=javaFrame(f,fin,landed);
    assert.ok(atlas[id] && !(id>=17 && id<=20),'Невідомий кадр або предмет '+id);
    const {w,h}=atlas[id];
    const [x,y,k]=javaPlacement(f,id);
    assert.ok(x>=0 && x+w*k<=buf.w && y<=buf.h && y-h*k>=0,'Обрізаний кадр '+id);
    if (['stand','walk','block','crouch'].includes(f.st)) assert.equal(y,SPR_OY);
    if (checked.has(id)) return;
    checked.add(id);
    // Унікальне число на кожну точку виявить навіть один зміщений рядок.
    const stride=w+3,offset=5;
    const pixels=Uint32Array.from({length:stride*h+offset},(_,i)=>0xff000000+i);
    buf.clear();
    drawJavaHancock(buf,{[id]:{pixels,offset,stride,w,h}},f,fin,landed);
    const out=new Uint32Array(buf.d.buffer);
    for (let v=0;v<h*k;v++) for (let u=0;u<w*k;u++)
      assert.equal(out[(y-h*k+v)*buf.w+x+u],pixels[offset+Math.floor(v/k)*stride+Math.floor(u/k)]);
  }
  for (const [mv,m] of Object.entries(CHARS[1].moves)) {
    const f={...base,mv,st:'atk',air:!!m.air,t:m.su};
    assert.notEqual(javaFrame(f),javaFrame({...f,t:m.su-1}),mv);
    for (let t=0;t<m.su+m.ac+m.rc;t++) check({...f,t});
    if (m.untilLand) for (let rt=0;rt<m.rc;rt++) check({...f,rt});
  }
  for (const st of ['stand','walk','dash','block','bstun','crouch','jump','hit','air_hit','down','ko','getup','dizzy','win','fin_att','fin_vic'])
    for (let t=0;t<190;t++) for (const d of [-1,0,1])
      check({...base,st,t,vx:d,vy:7-t*.42,dd:d,bc:d<0,lowHit:d<0},{t,variant:d+1},d>0);
});
