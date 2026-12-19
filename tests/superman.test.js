import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { CHARS, COMBOS, FINISHERS, ROSTER } from '../public/js/sim/data.js';
import { SUPERMAN_POSES, supermanFrame } from '../public/js/render/superman.js';
import { rigSpriteFrame, supermanRigHeight } from '../public/js/render/superman-rig.js';
import { stagePose } from '../public/js/render/motion.js';
import { BTN, step } from '../public/js/sim/core.js';
import { fightSession, runSeq } from './helpers.js';

test('Спрайтові Супермени використовують оригінальну симуляцію', () => {
  const variants = ['ideogram', 'qwen', 'superman-rig'].map(id => ROSTER.findIndex(slot => slot.atlas === id)).filter(slot => slot >= 0);
  for (const slot of variants) {
    for (const { seq } of COMBOS[0]) {
      const base = fightSession(0, 0);
      const sprite = fightSession(slot, slot);
      assert.deepEqual(sprite.sel.map(p => p.c), [slot, slot]);
      for (const s of [base, sprite]) {
        s.F[0].x = 260;
        s.F[1].x = 282;
      }
      runSeq(base, seq, 0, s => {
        step(sprite, ...s.prev);
        assert.deepEqual(sprite.F, s.F);
        assert.deepEqual(sprite.pr, s.pr);
        assert.deepEqual(sprite.ev, s.ev);
      });
    }
  }
});

test('Атлас Супермена 3D покриває прийоми, приземлення та добивання', () => {
  const atlasUrl = new URL('../docs/legacy-sprites/superman-rig.json', import.meta.url);
  const atlas = JSON.parse(readFileSync(atlasUrl, 'utf8'));
  for (const [file] of atlas.pages) assert.ok(existsSync(new URL(file, atlasUrl)), file);
  for (const [page, x, y, w, h] of atlas.frames) {
    const [, width, height] = atlas.pages[page];
    assert.ok(w > 0 && h > 0 && x+w <= width && y+h <= height);
  }
  for (const [id, clip] of Object.entries(atlas.clips)) {
    assert.equal(clip.frames[0][0],0,id);
    assert.equal(clip.frames.at(-1)[0],clip.length-1,id);
    for (const [i,[tick,frame]] of clip.frames.entries()) {
      assert.ok(atlas.frames[frame],id);
      if (i) assert.ok(tick > clip.frames[i-1][0] && tick-clip.frames[i-1][0] <= 2,id);
    }
  }
  for (const [mv, move] of Object.entries(CHARS[0].moves)) {
    const f = { st:'atk', mv, rt:-1, t:move.su };
    assert.notEqual(rigSpriteFrame(atlas, f, 0), rigSpriteFrame(atlas, { ...f, t:move.su-1 }, 0), mv);
    if (move.untilLand) assert.ok(rigSpriteFrame(atlas, { ...f, rt:0 }, 0), mv);
  }
  for (const [i, fin] of FINISHERS[0].entries()) {
    assert.ok(rigSpriteFrame(atlas, { st:'fin_att', t:fin.len-1 }, 0, i));
  }
});

test('Супермен 3D починає крок і повертається в стійку з поточної фази кроку', () => {
  const url = new URL('../docs/legacy-sprites/superman-rig.json', import.meta.url);
  const atlas = JSON.parse(readFileSync(url, 'utf8'));
  const key = (name,i=0) => atlas.frames[atlas.clips[name].frames[i][1]];
  const memory = {};
  const f = {st:'walk',t:1,vx:1.4,face:1};
  assert.equal(rigSpriteFrame(atlas,f,1,0,false,0,memory),key('walkEnter',1));
  f.t = 14;
  rigSpriteFrame(atlas,f,14,0,false,0,memory);
  Object.assign(f,{st:'stand',t:1,vx:0});
  assert.equal(rigSpriteFrame(atlas,f,15,0,false,0,memory),key('walkExit20'));
  f.t = 9;
  assert.notEqual(rigSpriteFrame(atlas,f,23,0,false,0,memory),key('walkExit20'));
});

test('Перекид із переходом за спину суперника програє приземлення', () => {
  const atlas = JSON.parse(readFileSync(new URL('../docs/legacy-sprites/superman-rig.json',import.meta.url)));
  const s = fightSession(5,1);
  const [f,o] = s.F;
  f.x = 255;
  o.x = 277;
  let prev;
  const memory = {};
  const landing = [];
  for (let t=0;t<50;t++) {
    step(s,t===0 ? BTN.U|BTN.R : 0,0);
    const landedFacingAway = prev?.air && !f.air && prev.face !== f.face;
    prev = stagePose(f,o,f.x,Math.abs(f.x-o.x),t,prev);
    const frame = rigSpriteFrame(atlas,f,t,0,prev.landed,prev.pose.rot,memory);
    if (landedFacingAway || landing.length && landing.length < 9) landing.push(frame);
  }
  assert.deepEqual(landing,atlas.clips.turnLand.frames.map(([,index])=>atlas.frames[index]));
  assert.equal(memory.turnLanding,false);
});

test('Пікірування з різних висот послідовно добирає пози до контакту з підлогою', () => {
  const atlas = JSON.parse(readFileSync(new URL('../docs/legacy-sprites/superman-rig.json',import.meta.url)));
  for (const [delay,id] of [[0,'shortDive'],[2,'shortDive'],[12,'z_dive'],[15,'z_dive'],[32,'shortDive']]) {
    const s = fightSession(0,1);
    const [f,o] = s.F;
    f.x=255;
    o.x=325;
    const clip = atlas.clips[id];
    const book = new Map(clip.frames.map(([tick,i])=>[atlas.frames[i],tick]));
    const rendered=[];
    let landing;
    runSeq(s,[['U',1],['',delay],['DH',1],['',50]],0,()=>{
      if (f.st!=='atk'||f.mv!=='z_dive') return;
      const frame=rigSpriteFrame(atlas,f,0);
      if (f.rt<0) rendered.push(book.get(frame));
      if (f.rt===0) landing=frame;
    });
    assert.equal(landing,atlas.frames[atlas.clips.z_dive_land.frames[0][1]]);
    assert.ok(rendered.at(-1)>=clip.length-3);
    assert.ok(rendered.every((t,i)=>i===0||(t>=rendered[i-1]&&t-rendered[i-1]<=3)),rendered.join(', '));
  }
});

test('Висота спрайта надзвукового польоту наростає до початку атаки', () => {
  const [takeoff,descent,height] = CHARS[0].moves.z_comet.hover;
  const f = {st:'atk',mv:'z_comet',y:0};
  const path = [];
  for (let t=takeoff-4;t<descent;t++) path.push(supermanRigHeight({...f,t,y:t>=takeoff?height:0}));
  assert.equal(path[0],0);
  assert.equal(path.at(-1),height);
  assert.ok(path.every((h,i)=>i===0||(h>=path[i-1]&&h-path[i-1]<2)));
  const landing = Array.from({length:8},(_,i)=>supermanRigHeight({...f,t:descent+i,y:0}));
  assert.ok(landing.every((h,i)=>i===0||(h<=landing[i-1]&&landing[i-1]-h<2)));
  assert.equal(landing.at(-1),0);
});

test('Кожний прийом Супермена перемикає спрайт у кадрі початку дії', () => {
  for (const [mv, move] of Object.entries(CHARS[0].moves)) {
    const f = { st: 'atk', mv, rt: -1 };
    const windup = supermanFrame({ ...f, t: move.su - 1 });
    const contact = supermanFrame({ ...f, t: move.su });
    assert.ok(SUPERMAN_POSES.includes(windup));
    assert.ok(SUPERMAN_POSES.includes(contact));
    assert.notEqual(contact, windup, mv);
  }
});
