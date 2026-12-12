import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARS } from '../public/js/sim/data.js';
import { fighterPose, solve, BODY } from '../public/js/render/rig.js';
import { PixBuf } from '../public/js/render/pixel.js';
import { drawChar } from '../public/js/render/characters.js';

test('Під час ходьби опорна стопа не ковзає в обох напрямках', () => {
  for (const [ch,c] of CHARS.entries()) {
    for (const vx of [c.walkF,-c.walkB]) {
      let prev;
      for (let t=0; t<90; t++) {
        const f = { ch, i:ch, st:'walk', face:1, vx, t };
        const J = solve(fighterPose(f,t), BODY[ch]);
        assert.equal(Math.min(J.ftF[1],J.ftB[1]),0, c.name);
        for (const foot of ['ftF','ftB']) {
          if (prev && !prev[foot][1] && !J[foot][1])
            assert.ok(Math.abs(J[foot][0]-prev[foot][0]+vx)<1e-6, [ch,vx,t,foot].join('/'));
        }
        prev = J;
      }
    }
  }
});

test('Ударна кінцівка досягає зони контакту в перший активний кадр', () => {
  const limb = { jab:'haF', cjab:'haF', cross:'haB', body:'haB', hook:'haB', upper:'haB',
    kickF:'ftF', kickR:'ftB', knee:'knF', sweep:'ftF', airP:'haF', airK:'ftF', hammer:'haB' };
  for (const [ch,c] of CHARS.entries()) {
    for (const [mv,m] of Object.entries(c.moves)) {
      if (!limb[m.a]) continue;
      const f = { i:ch, ch, st:'atk', mv, t:m.su, rt:-1 };
      const J = solve(fighterPose(f,f.t),BODY[ch]);
      const [x,y] = J[limb[m.a]], [left,bottom,w,h] = m.hb;
      assert.ok(x>=left && x<=left+w && y>=bottom && y<=bottom+h, mv);
      if (m.a==='jab') assert.ok(Math.hypot(x-J.shF[0],y-J.shF[1]) > .96*(BODY[ch].uArm+BODY[ch].fArm),mv);
    }
  }
});

test('Довжина кінцівок зберігається на всіх фазах прийому', () => {
  for (const [ch,c] of CHARS.entries()) {
    const body = BODY[ch];
    for (const [mv,m] of Object.entries(c.moves)) {
      const check = (a,b,len) => assert.ok(Math.abs(Math.hypot(a[0]-b[0],a[1]-b[1])-len)<1e-6,mv);
      for (let t=0; t<m.su+m.ac+m.rc; t++) {
        const J = solve(fighterPose({i:ch,ch,st:'atk',mv,t,rt:-1},t),body);
        for (const side of ['F','B']) {
          const sign = side==='F' ? 1 : -1;
          const hip = [J.hip[0]+sign*J.footUp[1], J.hip[1]-sign*J.footUp[0]];
          check(hip,J['kn'+side],body.thigh);
          check(J['kn'+side],J['ft'+side],body.shin);
          check(J['sh'+side],J['el'+side],body.uArm);
          check(J['el'+side],J['ha'+side],body.fArm);
        }
      }
    }
  }
});

test('Перекид залежить від напрямку, завершується до посадки і переривається ударом', () => {
  for (const [ch,c] of CHARS.entries()) {
    for (const face of [1,-1]) for (const dir of [-1,0,1]) {
      const jump = t => fighterPose({ ch,i:ch,st:'jump',t,face,vx:dir*face*c.jumpVx,vy:c.jumpVy-.42*t },t);
      assert.equal(Math.sign(jump(14).rot),dir);
      assert.equal(jump(31).rot,0);
      for (const [mv,m] of Object.entries(c.moves)) {
        if (!m.air) continue;
        const f = { i:ch,ch,st:'atk',mv,t:m.su,rt:-1 };
        for (const t of [6,14,20,26])
          assert.deepEqual(fighterPose(f,0,jump(t)), fighterPose(f,0),mv);
      }
    }
  }
});

test('Усі прийоми мають скінченні координати та вміщаються в буфер спрайта', () => {
  const b = new PixBuf();
  for (const [ch, c] of CHARS.entries()) {
    for (const [mv, m] of Object.entries(c.moves)) {
      for (const t of [1, Math.ceil(m.su/2), m.su, m.su + m.ac - 1, m.su + m.ac + Math.floor(m.rc/2)]) {
        const f = { i: 0, ch, mv, t, st: 'atk', vx: 4, rt: -1 };
        const J = solve(fighterPose(f,t), BODY[ch]);
        assert.ok(Object.values(J).flat().every(Number.isFinite), mv);
        b.clear();
        drawChar(b,ch,J,false,t,f);
        assert.ok(b.d.some(v => v), mv);
        for (let x=0; x<b.w; x++) {
          assert.equal(b.d[x*4+3] + b.d[((b.h-1)*b.w+x)*4+3], 0, mv);
        }
        for (let y=0; y<b.h; y++) {
          assert.equal(b.d[y*b.w*4+3] + b.d[(y+1)*b.w*4-1], 0, mv);
        }
      }
    }
  }
});
