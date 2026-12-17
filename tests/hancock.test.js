import test from 'node:test';
import assert from 'node:assert/strict';
import { BTN, newSession, step } from '../public/js/sim/core.js';
import { CHARS, COMBOS, ROSTER } from '../public/js/sim/data.js';
import { hancockFrame } from '../public/js/render/hancock.js';
import { fightSession, runSeq } from './helpers.js';

test('Обидва гравці можуть вибрати Хенкока 2, підтвердити й змінити вибір', () => {
  const slot = ROSTER.findIndex((r) => r.atlas === 'hancock');
  if (slot < 0) return;
  const s = newSession();
  const tap = (a,b) => { step(s,a,b); step(s,0,0); };
  step(s,0,0);
  tap(BTN.R,BTN.R);
  tap(BTN.R,0);
  assert.deepEqual(s.sel.map(p=>p.c),[2,2]);
  assert.equal(ROSTER[2].name,'ХЕНКОК 2');
  tap(BTN.P,0);
  tap(BTN.R,BTN.R);
  assert.deepEqual(s.sel.map(p=>p.c),[2,3]);
  tap(BTN.K,BTN.L);
  tap(BTN.L,0);
  assert.deepEqual(s.sel.map(p=>p.c),[1,2]);
  assert.deepEqual(fightSession(2,2).F.map(f=>f.ch),[1,1]);
});

test('Заміна оформлення не змінює жоден кадр бою, комбо або добивання', () => {
  const slot = ROSTER.findIndex((r) => r.atlas === 'hancock');
  if (slot < 0) return;
  assert.equal(ROSTER[2].ch,ROSTER[1].ch);
  const actions = [
    ...COMBOS[1].map(c=>c.seq),
    ...CHARS[1].specials.map(sp=>[[sp.motion[0],2],['',2],[sp.motion[1],2],[sp.btn,2],['',105]]),
    ...['P','K','H','DP','DK','DH','FH'].map(b=>[[b,2],['',65]]),
    ...['P','K'].map(b=>[['UF',2],['',17],[b,2],['',65]]),
  ];
  const moves = new Set();
  for (const seq of actions) {
    const base = fightSession(1,1), sprite = fightSession(2,1);
    for (const s of [base,sprite]) {
      s.F[0].x=260; s.F[1].x=282;
    }
    runSeq(base,seq,0,s=>{
      step(sprite,...s.prev);
      for (const e of s.ev) if (e.e==='move') moves.add(e.id);
      assert.deepEqual(sprite.F,s.F);
      assert.deepEqual(sprite.pr,s.pr);
      assert.deepEqual(sprite.ev,s.ev);
    });
  }
  assert.deepEqual([...moves].sort(),Object.keys(CHARS[1].moves).sort());
  const a = fightSession(1,0), b = fightSession(2,0);
  for (const s of [a,b]) {
    s.wins[0]=1; s.F[0].x=260; s.F[1].x=282; s.F[1].hp=1;
  }
  for (let t=0;t<210;t++) {
    const input = t===0 ? BTN.P : a.ph==='finish' ? BTN.H : 0;
    step(a,input,0); step(b,input,0);
    assert.deepEqual(a.F,b.F);
    assert.deepEqual(a.fin,b.fin);
    assert.equal(a.ph,b.ph);
  }
  assert.equal(b.ph,'matchEnd');
  assert.equal(b.fin.done,true);
  assert.equal(b.sel[b.win].c,2);
});

test('Атлас Хенкока 2 містить послідовності для всіх прийомів і станів', () => {
  const frames = new Set();
  function sample(f) {
    const frame = hancockFrame({ch:1,face:1,rt:-1,...f},f.t);
    assert.ok(Number.isInteger(frame) && frame>=0 && frame<48);
    frames.add(frame);
    return frame;
  }
  for (const [mv,m] of Object.entries(CHARS[1].moves)) {
    const attack = t=>sample({st:'atk',mv,t});
    for (let t=0;t<m.su+m.ac+m.rc;t++) attack(t);
    assert.notEqual(attack(m.su-1),attack(m.su),mv);
    if (m.untilLand) for (let rt=0;rt<m.rc;rt++) sample({st:'atk',mv,t:50,rt});
  }
  for (const st of ['stand','walk','dash','crouch','block','jump','hit','air_hit','down','getup','dizzy','win','fin_att','fin_vic']) {
    for (let t=0;t<165;t++) for (const d of [-1,1])
      sample({st,t,dd:d,vx:d,vy:1,bc:d<0,lowHit:d<0,stun:8});
  }
  assert.equal(frames.size,48);
});
