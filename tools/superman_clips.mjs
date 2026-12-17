// Produce the Blender shot list from the same frame data and poses as the game.
import { writeFileSync } from 'node:fs';
import { CHARS, FINISHERS } from '../public/js/sim/data.js';
import { BODY, POSES, fighterPose, lerpPose, solve } from '../public/js/render/rig.js';

const clips = {};
const frames = [];
const base = { ch: 0, i: 0, face: 1, vx: 0, vy: 0, y: 0, rt: -1, stun: 14 };
function ease(t) {
  const u = Math.max(0, Math.min(1, t));
  return u*u*(3-2*u);
}
const sequence = (id, length, interval, get, extra = []) => {
  const times = [...new Set([0, length - 1, ...extra,
    ...Array.from({ length: Math.ceil(length / interval) }, (_, i) => i * interval)])].sort((a, b) => a - b);
  clips[id] = { length, frames: times.map(t => {
    const sample = get(t);
    const frame = frames.push(sample.pose ? { ...sample, joints: solve({ ...sample.pose, rot: 0 }, BODY[0]) } : sample) - 1;
    return [t, frame];
  }) };
};
const state = (st, t, options = {}) => fighterPose({ ...base, st, t, ...options }, 0);
const clamp = t => Math.max(0, Math.min(1, t));
const pose = (values, from = POSES.stand) => ({ ...from, ...values });
const guard = pose({ hip:[0,26], hF:[13,48], hB:[4,47], fF:[10,0], fB:[-11,0], lean:6 });
const lowGuard = pose({ hip:[-4,14], hF:[10,31], hB:[5,30], fF:[12,0], fB:[-12,0], lean:19, hd:-9 });
const airborne = pose({ hip:[0,26], hF:[13,44], hB:[6,40], fF:[7,9], fB:[-8,5], lean:9 });
const impactLand = pose({ hip:[-4,12.5], hF:[10,23], hB:[-2,22], fF:[12,0], fB:[-12,0], lean:33, hd:-13 });
const diveImpact = pose({ hip:[-1,18], hF:[14,43],hB:[3,35], fF:[10,1],fB:[-8,2],lean:19,hd:-7,rot:58 },guard);
const landingBrace = pose({ hip:[-1,21], fF:[11,0], fB:[-10,0],hF:[13,35],hB:[4,39],lean:20 },guard);

function posesAt(tick, keys) {
  for (let i = 1; i < keys.length; i++) {
    const [end, target] = keys[i];
    if (tick <= end) {
      const [start, from] = keys[i-1];
      return lerpPose(from, target, ease((tick-start)/(end-start)));
    }
  }
  return keys.at(-1)[1];
}

function attackPose(id, move, t, end) {
  const { su, ac } = move;
  const from = move.air ? airborne : move.crouch ? lowGuard : guard;
  const recover = end-1;
  switch (id) {
    case 'z_p2':
      return posesAt(t, [
        [0,from],[1,pose({ hip:[-1,26], hF:[9,46], hB:[3,45], lean:5 },guard)],
        [2,pose({ hip:[0,26], hF:[13,45], hB:[3,44], lean:8 },guard)],
        [4,pose({ hip:[3,26], hF:[27,44], hB:[5,44], lean:12 },guard)],
        [su,pose({ hip:[5,26], hF:[34,44], hB:[6,44], lean:14,hd:-11 },guard)],
        [su+ac-1,pose({ hip:[5,25], hF:[32,43], hB:[7,45],lean:13,hd:-10 },guard)],
        [12,pose({ hip:[2,25], hF:[21,45], hB:[6,46],lean:10,hd:-5 },guard)],
        [recover,from],
      ]);
    case 'z_h': {
      const swing = posesAt(t, [
        [0,from],[4,pose({ hip:[-2,25], hB:[-6,42], hF:[12,49], lean:1 },guard)],
        [su,pose({ hip:[4,24], hB:[23,43], hF:[9,43], lean:16,hd:-10 },guard)],
        [su+ac-1,pose({ hip:[4,23], hB:[16,45], hF:[11,40], lean:21 },guard)],
        [su+ac+4,pose({ hip:[1,24],hB:[11,39],hF:[11,40],lean:13 },guard)],[recover,from],
      ]);
      const arc = Math.sin(Math.PI*clamp((t-4)/(su-4)));
      swing.hB = [swing.hB[0]+arc*2,swing.hB[1]+arc*4.5];
      return swing;
    }
    case 'z_h2': case 'z_ch': {
      const floor = id==='z_ch' ? lowGuard : guard;
      const load = pose({ hip:[-2,16],hF:[4,22],hB:[8,30], lean:16 },lowGuard);
      const strike = id==='z_h2'
        ? pose({ hip:[5,25], hF:[27,55], hB:[7,36], lean:16,hd:-12 },guard)
        : pose({ hip:[1,25], hF:[19,63], hB:[6,36], lean:0,hd:-3 },guard);
      return posesAt(t, [
        [0,floor],[su-5,load],[su,strike],
        [su+ac-1,pose(id==='z_h2' ? {hF:[21,59],lean:9} : {hF:[16,65],lean:-3},strike)],
        [su+ac+6,pose({ hF:[15,48], hB:[6,36], hip:[1,24] },guard)],
        [recover,from],
      ]);
    }
    case 'z_k': case 'z_k2': {
      const round = id==='z_k2';
      const load = round ? pose({ fB:[8,16], fF:[4,0], lean:-9 },guard)
        : pose({ fF:[12,17], fB:[-7,0], lean:-5 },guard);
      const strike = round ? pose({ fB:[29,38], fF:[4,0], lean:-21,hF:[7,37],hB:[-5,32] },load)
        : pose({ fF:[30,26],fB:[-7,0],lean:-17,hF:[8,38],hB:[1,37] },load);
      const retract = round ? {fB:[10,15], fF:[7,0],lean:-7} : {fF:[15,12], fB:[-8,0],lean:-5};
      return posesAt(t,[[0,guard],[3,load],[su,strike],[su+ac-1,strike],
        [su+ac+Math.round(move.rc*.43),pose(retract,load)],[recover,guard]]);
    }
    case 'z_cp': {
      const strike = pose({hF:[25,29], hB:[6,30], hip:[-1,14],lean:21 },lowGuard);
      return posesAt(t,[[0,lowGuard],[2,pose({hF:[7,28]},lowGuard)],[su,strike],
        [su+ac-1,pose({hF:[22,29]},strike)],[recover,lowGuard]]);
    }
    case 'z_ck': {
      const load = pose({ hip:[-5,13], fF:[12,1], fB:[-10,0], hF:[9,23], hB:[3,24] },lowGuard);
      const reach = pose({ hip:[-3,11], fF:[30,3.5], fB:[-11,0], hF:[8,27], hB:[-6,16], lean:-7 },load);
      return posesAt(t, [[0,from],[su-4,load],[su,reach],
        [su+ac-1,pose({ fF:[27,1.4], hip:[1,11], lean:-16 },reach)],
        [su+ac+9,pose({ fF:[13,2],hF:[9,25],hB:[4,28] },lowGuard)],[recover,from]]);
    }
    case 'z_jp': case 'z_jk': {
      const kick = id==='z_jk';
      const load = pose({ hip:[-1,24], fF:[10,15], fB:[-10,8], hF:[10,40], hB:[2,44] },airborne);
      const strike = kick
        ? pose({ hip:[-3,24], lean:-14, hF:[2,35], hB:[6,41], fF:[28,9], fB:[-13,12] },airborne)
        : pose({ hip:[0,23], lean:19, hd:-12, hF:[29,34], hB:[4,43], fF:[4,9], fB:[-15,8] },airborne);
      return posesAt(t, [[0,state('jump',10)],[2,load],[su,strike],
        [su+4,pose(kick ? {fF:[26,7],fB:[-14,11]} : {hF:[26,35],fB:[-13,10]},strike)],
        [su+ac-1,pose(kick ? {fF:[19,8],fB:[-13,8]} : {hF:[17,37],hB:[5,41]},strike)],
        [recover,landingBrace]]);
    }
    case 'z_throw': {
      const grab = pose({ hip:[3,23],hF:[25,35],hB:[20,43],lean:14 },guard);
      return posesAt(t, [[0,from],[su,grab],[su+1,pose({hF:[27,36],hB:[22,45]},grab)],
        [su+ac+4,pose({ hF:[25,51],hB:[19,56],hip:[2,26],lean:6 },guard)],[recover,from]]);
    }
    case 'z_frost': case 'z_spear': {
      const ice = id==='z_frost';
      const charge = ice ? pose({ hip:[-3,25],hF:[11,34],hB:[0,30],lean:-7,hd:-4 },guard)
        : pose({ hip:[-1,26], hF:[6,42],hB:[0,39],lean:-2,hd:12 },guard);
      const release = ice ? pose({ hip:[3,21],hF:[22,38],hB:[-4,27],lean:25,hd:-17 },guard)
        : pose({ hip:[1,26],hF:[1,30],hB:[-5,31],lean:11,hd:0 },guard);
      return posesAt(t, [[0,from],[su-8,charge],[su,release],
        [su+ac,pose(ice ? { hip:[5,20],hF:[25,34],lean:33,hd:-27 } : {lean:14,hd:-4},release)],
        [su+ac+7,pose({hF:[12,35],hB:[0,34],lean:ice ? 15 : 5,hd:ice ? -10 : 2 },release)],
        [recover,from]]);
    }
    case 'z_comet': {
      const load = pose({hip:[-3,21],lean:24,hF:[9,35],hB:[-5,25]},guard);
      const flight = pose({hip:[0,19],lean:2,hd:-48,rot:76,hF:[9,49],hB:[-2,30],fF:[4,-5],fB:[-3,-6]},guard);
      const stride = pose({hip:[2,23],lean:19,hF:[12,41],hB:[-4,33],fF:[15,0],fB:[-15,0]},guard);
      return posesAt(t,[[0,guard],[5,load],[su,flight],
        [su+5,pose({rot:74,hF:[10,50],fF:[5,-4],fB:[-4,-5]},flight)],
        [su+ac-2,pose({rot:77,hF:[8,49],fF:[3,-6],fB:[-3,-7]},flight)],
        [32,stride],[39,lerpPose(stride,guard,.82)],[recover,guard]]);
    }
    case 'z_zenith': {
      const reach = pose({ hip:[0,26], hF:[17,66],hB:[4,32], fF:[4,2],fB:[-5,0],lean:0,hd:2 },guard);
      return posesAt(t, [[0,guard],[1,pose({ hip:[-3,21], hF:[8,36],hB:[5,39],lean:12 },guard)],
        [su,reach],
        [su+5,pose({ hip:[1,27],hF:[14,65], fF:[6,1],fB:[-7,0],lean:-4 },reach)],
        [su+ac-1,pose({ hF:[11,56],fF:[4,8],fB:[-7,4] },reach)],
        [24,pose({hip:[0,25],hF:[13,51],hB:[5,37],fF:[8,12],fB:[-9,8]},airborne)],
        [30,airborne],[recover,landingBrace]]);
    }
    case 'z_dive': {
      const strike = pose({ hip:[1,23], hF:[12,65],hB:[0,48], fF:[6,0],fB:[-5,0],lean:6,hd:4,rot:105 },guard);
      return posesAt(t, [[0,state('jump',12)],[su+2,strike],
        [12,pose({ hip:[0,22],hF:[12,62],hB:[1,53],fF:[7,2],rot:112 },strike)],
        [recover,diveImpact]]);
    }
    default: return state('atk', t, { mv:id, air:!!move.air });
  }
}
sequence('idle', 96, 2, t => ({ source: 1 + 20*(1-Math.cos(t*Math.PI/48)) }));
sequence('jab', 14, 1, t => ({ source: 153 + t }));
for (const [id, mv] of Object.entries(CHARS[0].moves)) {
  if (id === 'z_p') continue;
  const length = mv.a === 'dive' ? 19 : mv.a === 'zenith' ? 45 :
    mv.su + mv.ac + mv.rc + (mv.air ? 6 : 0);
  const renderedAttack = t => {
    const pose = attackPose(id, mv, t, length);
    const impulse = ease(t/mv.su)*(1-ease((t-mv.su-mv.ac)/8));
    const hookArc = id==='z_h' ? Math.sin(Math.PI*clamp((t-4)/(mv.su-4))) : 0;
    const turn = (id==='z_k2' ? -.25 : id==='z_h' ? -.17 : id==='z_p2' ? .11 : .07)*impulse;
    const curl = mv.grab ? 1-ease(t/3)*(1-ease((t-mv.su-1)/6)) : 1;
    const gain = mv.air || mv.crouch || id==='z_ch' ? 1 : ease(t/4)*(mv.untilLand ? 1 : ease((length-1-t)/6));
    const flying = mv.a==='comet' || mv.a==='dive';
    const cape = impulse*(flying ? .83+.16*Math.sin(t*.45) : .55);
    const armDepthB = id==='z_h' ? .15*hookArc+.08*impulse : mv.grab ? .06*impulse : 0;
    const ground = !mv.air && (mv.a !== 'zenith' || t < mv.su) && !flying;
    const reachB = id==='z_h' ? .045*impulse : 0;
    const extendLegs = mv.a==='dive' ? impulse*(1-ease((t-11)/7)) : mv.a==='zenith' ? impulse*.67 : 0;
    const floorBlend = mv.a==='dive' ? ease((t-13)/5) : mv.a==='comet' ? 1-ease((t-8)/4)+ease((t-23)/5) :
      mv.a==='zenith' ? ease((t-39)/5) : 0;
    return { pose, turn, curl, gain, t, ground, cape, armDepthB, reachB, extendLegs, floorBlend,
      pitchedFloor:mv.a==='dive', bootBend:id==='z_jk' ? .45 : 1 };
  };
  sequence(id,length,1,renderedAttack);
  if (mv.crouch || id==='z_ch') {
    const opening = Math.min(id==='z_ch' ? 5 : 6,mv.su+1);
    sequence(id+'_entry',opening+1,1,t=>({ ...renderedAttack(t), gain:ease(t/opening) }));
  }
  if (mv.untilLand) {
    sequence(id + '_land', mv.rc, 1, t => {
      const dive = mv.a==='dive';
      const keys = [[0,dive ? diveImpact : landingBrace],[dive ? 5 : 4,impactLand],[mv.rc-1,guard]];
      return {pose:posesAt(t,keys),gain:ease((mv.rc-1-t)/6),cape:dive ? .3*(1-ease(t/7)) : 0,
        floorBlend:1,pitchedFloor:dive && t<5,t};
    });
  }
}

for (const [id, sign] of [['walk',1],['back',-1]]) {
  const strideAt = t => {
    const phase=2*Math.PI*t/28;
    const p=state('walk',t,{ vx:sign*26/28 });
    p.hF=[13+1.6*Math.sin(phase),47+.8*Math.sin(phase)];
    p.hB=[4-1.3*Math.sin(phase),46-.7*Math.sin(phase)];
    p.lean=sign>0 ? 10+2*Math.sin(phase) : -5+2*Math.sin(phase);
    p.hip[1]+=1;
    return { pose:p, ground:true, cape:sign>0 ? .28 : -.20, capePhase:phase };
  };
  sequence(id,28,2,strideAt);
  const speed=sign>0 ? CHARS[0].walkF : CHARS[0].walkB;
  sequence(id+'Enter',7,1,t=>({ ...strideAt(t*speed*28/26), gain:ease(t/6) }));
  // Match the last displayed step pose and settle the lifted foot into guard.
  for (const phase of [...Array.from({length:14},(_,i)=>2*i),27]) {
    if (phase >= 16 && phase <= 24) {
      const stride = strideAt(phase);
      sequence(id+'Exit'+phase,9,1,t=>({ ...stride,
        pose:lerpPose(stride.pose,{...stride.pose,hF:guard.hF,hB:guard.hB,lean:guard.lean},ease(t/8)),
        cape:stride.cape*(1-ease(t/8)),capePhase:stride.capePhase+t*.09,gain:1-ease(t/8) }));
    } else sequence(id+'Exit'+phase,9,2,t=>({ ...strideAt(phase), gain:1-ease(t/8) }));
  }
}
for (const [id, dd, length] of [['dash',1,16],['backdash',-1,18]]) {
  const forward = dd > 0;
  const drive = pose({hip:[dd*3,23],lean:forward ? 26 : -9,hd:forward ? -18 : 8,
    hF:[15,43],hB:[3,39],fF:[dd*13,0],fB:[-dd*12,4]},guard);
  const passing = pose({hip:[dd*2,24],fF:[dd*6,5],fB:[-dd*3,0],lean:forward ? 22 : -7},drive);
  const catchStep = pose({fF:[-dd*6,4],fB:[dd*12,0],lean:forward ? 16 : -4},passing);
  sequence(id,length,1,t=>({pose:posesAt(t,[[0,guard],[4,drive],[7,passing],
    [10,catchStep],[length-1,guard]]),gain:ease(t/3)*ease((length-1-t)/4),
    cape:dd*.45*Math.sin(Math.PI*t/(length-1)),ground:true,t}));
}
sequence('crouch',6,1,t => ({ pose:lowGuard, gain:ease(t/5), ground:true, t }));
sequence('standUp',8,1,t=>({pose:lowGuard,gain:1-ease(t/7),ground:true,t}));
sequence('hit',12,1,t => ({ pose:posesAt(t, [
  [0,pose({ lean:-8,hd:-9,hF:[7,39],hB:[1,38] },guard)],
  [3,pose({ hip:[-4,25],lean:-23,hd:-19,hF:[-6,35],hB:[8,40] },guard)], [11,guard],
]),gain:ease((11-t)/4),ground:true,t }));
sequence('dizzy',84,2,t => {
  const phase=2*Math.PI*t/84, swing=Math.sin(phase), bob=Math.cos(phase);
  return { pose:pose({ hip:[swing*3.7,22+bob], lean:15+18*swing,
    hd:11+19*Math.cos(phase-.55)+8*Math.sin(phase*2),
    hF:[9+4*swing,20+bob],hB:[-5+5*swing,20-bob] },guard),
    turn:.07*Math.sin(phase-.7),capePhase:phase,ground:true };
});
sequence('win',21,2,t => ({ pose:posesAt(t, [
  [0,guard],[7,pose({ hF:[17,55],hB:[3,37],lean:1 },guard)],
  [15,pose({ hF:[19,66],hB:[0,31],lean:-2,hd:-4 },guard)],
  [20,pose({ hF:[19,63],hB:[0,31],lean:0,hd:-2 },guard)],
]),gain:ease(t/6),ground:true,t }));
sequence('getup',14,1,t => ({ pose:posesAt(t, [
  [0,POSES.down],[4,pose({ hip:[-5,8],rot:-66,hF:[-2,18],hB:[-9,12],fF:[-1,-9],fB:[-8,-12] },POSES.down)],
  [7,pose({ hip:[-6,10],rot:-51,hF:[7,20],hB:[-7,8],fF:[8,-3],fB:[-5,-4] },lowGuard)],
  [10,pose({ hip:[-5,16],rot:-18,hF:[10,30],hB:[-2,15],fF:[11,0],fB:[-8,0] },lowGuard)],
  [13,guard],
]),gain:ease((13-t)/4),ground:true,flat:1-ease((t-5)/5),support:ease(t/5)*ease((12-t)/5),t }));
for (const [id, st, n, options] of [
  ['block','block',5,{}], ['blockLow','block',5,{ bc: true }],
  ['hitLow','hit',10,{ lowHit: true }], ['jump','jump',13,{}],
]) {
  sequence(id,n,1,t => ({
    pose: state(st,t,id==='hitLow' ? {...options,stun:Math.max(3,n-t)} : options),
    gain: ['block','jump'].includes(id) ? ease(t/4) : 1, ground:id!=='jump', t,
  }));
}
sequence('tuck', 1, 1, () => ({ pose: POSES.tuck }));
sequence('tuckBlend',9,1,t=>({pose:lerpPose(airborne,POSES.tuck,ease(t/8)),t}));
sequence('airHit',15,1,t => ({ pose:posesAt(t, [
  [0,pose({ rot:-24 },POSES.airHit)],[4,pose({ rot:-41, fF:[10,7],fB:[0,0] },POSES.airHit)],
  [10,pose({ hip:[-3,14],rot:-67,hF:[5,31],hB:[-5,21],fF:[7,-7],fB:[-3,-11] },POSES.airHit)],
  [14,POSES.down],
]),floorBlend:ease((t-9)/5),flat:1,cape:.21*(1-ease(t/14)),t }));
sequence('down',1,1,() => ({ pose:POSES.down,ground:true,flat:true }));
const landing = t => ({
  pose:posesAt(t,[[0,landingBrace],[3,impactLand],[8,guard]]),
  gain:ease((8-t)/5),ground:true,t,
});
sequence('land',9,1,landing);
// Sweep through a front view as the fighter turns to face the opponent.
sequence('turnLand',9,1,t=>({
  ...landing(t), yaw:-68*ease(1-Math.abs(t-4)/4),
}));
// A dive initiated just above the floor has only one to four ticks of descent.
// Roll into a shallower strike during the hang so the boots can settle in time.
sequence('shortDive',10,1,t=>({
  pose:posesAt(t,[
    [0,airborne],
    [6,pose({hip:[0,21],hF:[14,55],hB:[1,41],fF:[8,1],fB:[-6,2],rot:78,lean:11},guard)],
    [9,diveImpact],
  ]),
  cape:.7*ease(t/6),extendLegs:.45*ease(t/6)*(1-ease((t-6)/3)),
  floorBlend:ease((t-6)/3),pitchedFloor:true,t,
}));
sequence('victim',39,2,t => ({ pose:posesAt(t, [
  [0,pose({hip:[-2,23], hF:[8,23],hB:[-5,22],lean:14,hd:7},guard)],
  [9,pose({hip:[-3,25], hF:[15,34],hB:[-12,29],lean:-18,hd:-12},guard)],
  [20,pose({hip:[1,24], hF:[18,36],hB:[-16,34],lean:-27,hd:-16},guard)],
  [38,pose({hip:[0,23], hF:[13,26],hB:[-9,24],lean:-19,hd:-12},guard)],
]),t }));
for (const [i, fin] of FINISHERS[0].entries()) {
  const float = pose({ hip:[1,26],fF:[5,1],fB:[-5,0],hF:[8,34],hB:[-6,33],lean:0 },guard);
  const cast = pose({ hip:[3,22],fF:[13,0],hF:[28,39],hB:[-3,28],lean:20,hd:-11 },guard);
  const fist = pose({ hip:[1,25],fF:[8,0],fB:[-9,0],hF:[18,64],hB:[1,36],lean:1,hd:-4 },guard);
  const keys = [
    [[0,guard],[20,pose({ hF:[10,46],hB:[0,45],lean:-7 },float)],[53,float],
      [76,pose({ hip:[2,24],hF:[-2,31],hB:[-13,30],lean:7,hd:5 },float)],
      [110,pose({ hip:[0,25],hF:[-8,27],hB:[-14,32],lean:10,hd:7 },float)],
      [130,pose({ hip:[1,26],hF:[3,39],hB:[-5,35],lean:-4,hd:5 },float)],
      [150,pose({hF:[9,42],hB:[1,41],fF:[8,1],fB:[-8,1],lean:3},float)],[176,guard],[189,guard]],
    [[0,guard],[22,pose({ hip:[-3,24],hF:[8,40],hB:[4,39],lean:-5 },guard)],[43,cast],
      [59,pose({ hF:[24,38],hip:[2,23],lean:17,hd:-8 },cast)],
      [79,pose({ hF:[26,39],hip:[3,21],hB:[-6,31],lean:24,hd:-12 },cast)],
      [98,pose({ hF:[19,38],hip:[-1,24],hB:[0,36],lean:12,hd:-6 },cast)],
      [123,pose({ hip:[0,25],hF:[9,41],hB:[2,39],lean:7 },guard)],[143,guard],[165,guard]],
    [[0,guard],[17,pose({ hF:[12,53],hB:[1,38],lean:-6 },guard)],[42,fist],
      [67,pose({ hip:[0,23],hF:[14,58],hB:[3,34],lean:-3,hd:-9 },fist)],
      [92,pose({ hip:[2,26],hF:[23,63],hB:[-2,33],lean:5,hd:-1 },fist)],
      [112,pose({ hip:[4,24],hF:[23,44],hB:[3,38],lean:12 },guard)],
      [134,pose({ hF:[14,42],hB:[5,42],lean:7 },guard)],
      [155,guard],[167,guard]],
  ][i];
  const breakdowns = [4,5,6,7,8,9,10,11,12,154,156,158,160,162];
  sequence('fin'+i,fin.len,2,t => {
    const p=posesAt(t,keys), breath=Math.sin(t*.12)*ease(t/12)*ease((fin.len-1-t)/12);
    p.hip[1] += breath*.75;
    p.hF[1] += breath*1.5;
    p.hB[1] -= breath*1.15;
    p.hd += breath*2.1;
    const gain=ease(t/15)*ease((fin.len-1-t)/18);
    return { pose:p, gain,turn:i===2 ? -.10*gain : 0,
      cape:.35+Math.sin(t*.09)*.18,ground:i===1,t };
  },[...keys.map(([t])=>t),...breakdowns.filter(t=>t<fin.len)]);
}

sequence('jumpFinish',24,2,t=>({
  pose:posesAt(t,[
    [0,state('jump',12)],
    [7,pose({hip:[0,25], hF:[11,42],hB:[8,39],fF:[10,13],fB:[-9,8],lean:9},airborne)],
    [16,pose({hip:[-1,23],hF:[11,37],hB:[7,39],fF:[11,5],fB:[-11,2],lean:16},airborne)],
    [23,landingBrace],
  ]),t:t+12,cape:.13*Math.sin(t*Math.PI/23),
}));
for (const [id, bc] of [['blockExit',false],['blockLowExit',true]]) {
  sequence(id,7,1,t=>({ pose:state('block',4,{ bc }), gain:1-ease(t/6), ground:true,t }));
}

writeFileSync(process.argv[2], JSON.stringify({ clips, frames }));
