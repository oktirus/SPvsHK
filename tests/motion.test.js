import test from 'node:test';
import assert from 'node:assert/strict';
import { fightSession, bits } from './helpers.js';
import { step, hashState, MIN_X, MAX_X } from '../public/js/sim/core.js';
import { COMBOS } from '../public/js/sim/data.js';
import { stagePositions, stagePose, impactEvent } from '../public/js/render/motion.js';
import { solve, BODY } from '../public/js/render/rig.js';
import { drawChar } from '../public/js/render/characters.js';
import { PixBuf, DETAIL, SPR_OX } from '../public/js/render/pixel.js';

test('Зближення симетричне й плавне, бійці не виходять за межі арени', () => {
  for (const ch of [0,1]) {
    const [a,b] = fightSession(ch,1-ch).F;
    for (const offset of [MIN_X,260,MAX_X-60]) {
      let last;
      for (let d=19; d<=60; d++) {
        a.x=offset; b.x=offset+d;
        const [left,right] = stagePositions([a,b]);
        assert.deepEqual(stagePositions([b,a]),[right,left]);
        assert.ok(left>=MIN_X && right<=MAX_X && right-left>=34-1e-6);
        if (last) assert.ok(right-left>=last && right-left-last<=1.001);
        last=right-left;
      }
    }
    b.x=MAX_X; a.x=b.x-19;
    assert.deepEqual(stagePositions([a,b]),[MAX_X-34,MAX_X]);
    a.y=70;
    assert.deepEqual(stagePositions([a,b]),[a.x,b.x]);
  }
});

// Пікселі обох непрозорих масок у спільній системі координат.
// Другий боєць дивиться ліворуч, тому його спрайт віддзеркалено.
function overlap([a,b], [left,right], fighters) {
  const dx = Math.round(right*DETAIL)-Math.round(left*DETAIL);
  const dy = Math.round(fighters[1].y*DETAIL)-Math.round(fighters[0].y*DETAIL);
  let count=0;
  for (let y=Math.max(0,-dy); y<Math.min(a.h,b.h-dy); y++) {
    for (let x=Math.max(0,dx); x<a.w; x++) {
      const mirror = 2*SPR_OX+dx-x-1;
      if (a.d[4*(y*a.w+x)+3] && b.d[4*((y+dy)*b.w+mirror)+3]) count++;
    }
  }
  return count;
}

test('При максимальному зближенні руки та взуття вільні у стійці, присіданні й блоці', () => {
  const buffers = [new PixBuf(),new PixBuf()];
  for (const ch of [0,1]) for (const ch2 of [0,1]) {
    const F = fightSession(ch,ch2).F;
    F[1].x = F[0].x+18+ch+ch2;
    const pos = stagePositions(F);
    for (const st of ['stand','crouch','block']) for (const bc of [false,true]) {
      for (const f of F) {
        Object.assign(f,{st,bc,t:12});
        const frame = stagePose(f,F[1-f.i],pos[f.i],pos[1]-pos[0],12);
        const b = buffers[f.i];
        b.clear();
        drawChar(b,f.ch,solve(frame.pose,BODY[f.ch]),false,12,f);
      }
      assert.equal(overlap(buffers,pos,F),0,[ch,ch2,st,bc].join('/'));
    }
  }
});

test('Сценарій motion.mp4 — контакт на ударі, фіксація пози і безперервні переходи', () => {
  const inputs = [[],[]];
  function add(i,t,seq) {
    for (const [tok,n] of seq) for (let j=0; j<n; j++) inputs[i][t++]=bits(tok,1-2*i);
  }
  add(0,40,[['F',22]]); add(1,40,[['F',24]]);
  add(0,74,COMBOS[0][5].seq);
  add(0,210,[['F',27]]); add(1,245,COMBOS[1][3].seq);
  add(0,380,[['F',30]]); add(1,374,[['F',30]]);
  add(0,414,[['K',2]]); add(1,410,[['G',26],['',6],['UF',2],['',22],['K',2]]);
  add(0,500,[['DH',2]]);

  const S=fightSession(), prev=[], buffers=[new PixBuf(),new PixBuf()];
  const contacts = new Set([106,121,132,146,252,265,281,420,473,506]);
  let jumps=0, total=0;
  for (let t=0; t<600; t++) {
    step(S,inputs[0][t],inputs[1][t]);
    const before = hashState(S), pos = stagePositions(S.F);
    for (const f of S.F) {
      const i=f.i, last=prev[i];
      const frame=stagePose(f,S.F[1-i],pos[i],pos[1]-pos[0],t+1,last);
      const J=solve(frame.pose,BODY[f.ch]);
      if (last) {
        if (last.stop>0 && last.t===f.t) assert.deepEqual(frame.pose,last.pose);
        for (const k of ['haF','haB','ftF','ftB','knF','knB','elF','elB']) {
          const distance=Math.hypot(J[k][0]-last.J[k][0],J[k][1]-last.J[k][1]);
          assert.ok(distance<18,`кадр ${t}, ${k}, зміщення ${distance}`);
          if (distance>12) jumps++;
        }
      }
      prev[i]={...frame,J};
      buffers[i].clear();
      drawChar(buffers[i],f.ch,J,false,t+1,f);
    }
    for (const e of S.ev) {
      const event=impactEvent(e,S.F,pos);
      if (e.e==='hit' || e.e==='block') assert.ok(Number.isFinite(event.x+event.y));
    }
    const pixels=overlap(buffers,pos,S.F);
    if (contacts.has(t)) assert.ok(pixels>0 && pixels<500,`кадр ${t}, контакт ${pixels} px`);
    if (t>=175 && t<=177) assert.ok(pixels<75,`кадр ${t}, перетин після аперкоту ${pixels} px`);
    total+=pixels;
    assert.equal(hashState(S),before);
  }
  assert.ok(jumps<16 && total<40000,`стрибки координат ${jumps}, накладання ${total}`);
  if (process.env.MOTION_REPORT) console.log({jumps,total});
});
