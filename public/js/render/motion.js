// Координати для малювання. Положення, швидкості та хітбокси симуляції не змінюються.
import { MIN_X, MAX_X } from '../sim/core.js';
import { CHARS } from '../sim/data.js';
import { BODY, POSES, fighterPose, lerpPose, solve } from './rig.js';

const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3-2*t);

export function stagePositions([a,b]) {
  // Під час скриптованих захватів/ульти не розводимо бійців штучним pad — зберігаємо точні піксельні координати контакту.
  if (a.st === 'grab_att' || a.st === 'grab_vic' || b.st === 'grab_att' || b.st === 'grab_vic'
      || a.st === 'ultra_att' || a.st === 'ultra_vic' || b.st === 'ultra_att' || b.st === 'ultra_vic') {
    return [a.x, b.x];
  }
  const dx = b.x-a.x, gap = Math.abs(dx);
  const minimum = CHARS[a.ch].w + CHARS[b.ch].w;
  // М'яко розвести стійки на останньому кроці. Крива дотикається до
  // звичайної траєкторії на дальній межі, тому швидкість змінюється плавно.
  const extra = 34-minimum;
  const near = Math.max(0,1-Math.max(0,gap-minimum)/(2*extra));
  const vertical = 1-smooth((Math.abs(a.y-b.y)-44)/23);
  // Під час перельоту або проходу повз збитого бійця сторони
  // можуть помінятися. Біля нуля не перескакуємо з +pad на -pad.
  const pad = (extra*near*near + Math.max(0,minimum-gap))*vertical*smooth(gap/minimum);
  const sign = Math.sign(dx) || a.face;
  const x0 = a.x-sign*pad/2, x1 = b.x+sign*pad/2;
  const shift = Math.max(0,MIN_X-Math.min(x0,x1)) - Math.max(0,Math.max(x0,x1)-MAX_X);
  return [x0+shift,x1+shift];
}

const strikes = {
  jab:'haF', cjab:'haF', airP:'haF', cross:'haB', hook:'haB', body:'haB',
  hammer:'haF', upper:'haB', zenith:'haB', kickR:'ftB', kickF:'ftF',
  airK:'ftF', sweep:'ftF', knee:'knF', wall:'haB', crossup:'haF', flare:'haF',
};

// Прив'язати іскри до ударної кінцівки, зокрема на ударах по дузі.
export function impactEvent(event, fighters, pos) {
  if (event.x==null || event.i==null || !pos) return event;
  const i = event.i, f = fighters[i], victim = fighters[1-i];
  const joint = f.st==='atk' && f.con && strikes[CHARS[f.ch].moves[f.mv].a];
  if (!joint) return {...event,x:event.x+pos[1-i]-victim.x};
  const gap = Math.abs(pos[1]-pos[0]);
  const pose = fighterPose(f,0,null,gap,victim.st==='bstun');
  const [x,y] = solve(pose,BODY[f.ch])[joint];
  const edge = joint.startsWith('ft') ? 4 : 2;
  return {...event,x:pos[i]+f.face*(x+edge),y:f.y+y+(edge===4 ? 2 : 0)};
}

// Носки виступають на 6.6 одиниці, кулаки — до 3. У стійці лишаємо
// простір для обох. Ударна кінцівка проходить далі до точки контакту.
function guard(p, f, gap) {
  if (p.rot || gap>56 || f.air) return p;
  const a = f.st==='atk' && CHARS[f.ch].moves[f.mv].a;
  const q = {...p};
  for (const k of ['hF','hB','fF','fB']) {
    const foot = k[0]==='f';
    if (foot && a && (p[k][1]>3 || (k==='fF' && a==='sweep'))) continue;
    if (!foot && a) continue;
    const limit = gap/2 - (foot ? 7.2 : 3.5);
    const [x,y] = p[k];
    if (x>limit-1) q[k] = [x>=limit+1 ? limit : x-(x-limit+1)**2/4, y];
  }
  return q;
}

export function stagePose(f, other, x, gap, time, prev) {
  const sameFighter = prev?.fighter===f;
  const same = sameFighter && prev.face===f.face;
  const changed = same && (prev.st!==f.st || prev.mv!==f.mv || prev.t>f.t ||
    (f.st==='block' && prev.bc!==f.bc) || (f.st==='walk' && prev.vx!==f.vx));
  const entry = changed ? prev.pose : same ? prev.entry : null;
  const elapsed = changed ? 1 : same ? prev.elapsed+Math.max(0,f.t-prev.t) : f.t;
  const landed = sameFighter && !f.air && (prev.air || (!changed && prev.landed));
  if (same && !changed && f.t===prev.t && (f.stop || prev.stop))
    return {...prev,x,stop:f.stop};

  const blocked = other.st==='block' || other.st==='bstun';
  let pose = fighterPose(f,time,entry,gap,blocked);
  if (f.st==='bstun' && !f.bc && other.st==='atk' && CHARS[other.ch].moves[other.mv].a==='kickF') {
    // Прийняти прямий удар нижче ліктем, зберігаючи захист голови.
    pose = lerpPose({...pose,lean:14,hip:[-3,22],hB:[15,36],hF:[8,47]},pose,smooth(f.t/7));
  }
  if (entry) {
    if (f.st==='stand' && landed) {
      const u = smooth(elapsed/3);
      pose = elapsed<=3 ? lerpPose(entry,POSES.land,u) :
        lerpPose(POSES.land,pose,smooth((elapsed-3)/5));
    } else if (['walk','stand','block','crouch','dash'].includes(f.st)) {
      pose = lerpPose(entry,pose,smooth(elapsed/(f.st==='dash' ? 3 : 5)));
    } else if (f.st==='hit' || f.st==='air_hit') {
      // На влучанні спочатку реагує корпус. Руки й ноги слідують за ним
      // після зупинки кадру, без миттєвого переходу у горизонтальну позу.
      const from = entry.rot>180 ? {...entry,rot:entry.rot-360} : entry;
      pose = lerpPose(from,pose,.24+.76*smooth(f.t/5));
    }
  }
  pose = guard(pose,f,Math.max(34,gap));
  return {fighter:f,face:f.face,st:f.st,mv:f.mv,t:f.t,air:f.air,bc:f.bc,vx:f.vx,
    stop:f.stop,elapsed,entry,landed,pose,x};
}
