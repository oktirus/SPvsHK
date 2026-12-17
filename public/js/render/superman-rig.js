import { CHARS } from '../sim/data.js';
import { DETAIL, SPR_OX, SPR_OY, SPR_W, SPR_H } from './pixel.js';

const manifest = new URL('../../sprites/superman-rig.json', import.meta.url);
const STEP_PERIOD = 28;
const PIXEL_CACHE_SIZE = 18;
const walkingPhase = (tick, speed) => (tick * Math.abs(speed) / 26 % 1) * STEP_PERIOD;
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3-2*t);

export function supermanRigHeight(f) {
  if (f.st !== 'atk' || f.mv !== 'z_comet') return f.y;
  const [takeoff, descent, height] = CHARS[0].moves.z_comet.hover;
  if (f.t < descent) return height*ease((f.t-takeoff+4)/7);
  return Math.max(f.y,height*(1-ease((f.t-descent+1)/7)));
}

// Estimate remaining flight from the current velocity. The result is only
// used to fit the drawn pose to the contact, never to update game physics.
function ticksToGround({ y, vy }) {
  const gravity = .42;
  const fallSpeed = gravity/2-vy;
  return 2*y/(Math.sqrt(fallSpeed*fallSpeed+2*gravity*y)+fallSpeed);
}

export async function loadSupermanRig() {
  const response = await fetch(manifest);
  if (!response.ok) throw new Error(`Атлас Супермена 3D: HTTP ${response.status}`);
  const { pages, frames, clips } = await response.json();
  const images = await Promise.all(pages.map(async ([file, width, height]) => {
    const img = new Image();
    img.src = new URL(file, manifest).href;
    await img.decode();
    if (img.naturalWidth !== width || img.naturalHeight !== height)
      throw new Error(`Невірний розмір атласу: ${file}`);
    return img;
  }));
  const scratch = document.createElement('canvas');
  scratch.width = SPR_W;
  scratch.height = SPR_H;
  return { images, frames, clips, ctx: scratch.getContext('2d', { willReadFrequently: true }) };
}

export function supermanRigClip(f, time, variant = 0, landed = false, rotation = 0) {
  const { st, t } = f;
  switch (st) {
    case 'atk': {
      const animation = CHARS[0].moves[f.mv];
      if (animation.untilLand && f.rt >= 0) return [f.mv + '_land', f.rt];
      return [f.mv === 'z_p' ? 'jab' : f.mv, t];
    }
    case 'walk': {
      return [f.vx * f.face > 0 ? 'walk' : 'back', walkingPhase(t,f.vx)];
    }
    case 'dash': return [f.dd > 0 ? 'dash' : 'backdash', t];
    case 'crouch': return ['crouch', t];
    case 'block': return [f.bc ? 'blockLow' : 'block', t];
    case 'bstun': return [f.bc ? 'blockLow' : 'block', 4];
    case 'jump': return rotation ? ['tuck', 0] : ['jump', f.vy < -3 ? 3 : t];
    case 'hit': return [f.lowHit ? 'hitLow' : 'hit', f.frozen ? 4 : t];
    case 'air_hit': {
      const approach = f.vy < 0 ? 5+9*ease(1-ticksToGround(f)/10) : 5;
      return ['airHit',Math.min(t,approach)];
    }
    case 'down': case 'ko': return ['down', 0];
    case 'getup': return ['getup', t];
    case 'dizzy': return ['dizzy', t % 84];
    case 'win': return ['win', t];
    case 'fin_att': return [`fin${variant}`, t];
    case 'fin_vic': return ['victim', Math.max(0, t-43)];
    default: return landed && t <= 9 ? ['land', Math.max(0,t-1)] : ['idle', time % 96];
  }
}

function rigTransition(atlas, f, memory, landed) {
  if (!memory || !atlas.clips.walkEnter) return null;
  const { st, t } = f;
  if (memory.fighter !== f) {
    memory.fighter = f;
    memory.st = null;
    memory.mv = null;
    memory.exit = null;
    memory.lowBlock = false;
    memory.face = f.face;
    memory.turnLanding = false;
  }
  const previous = memory.st;
  memory.st = st;
  const previousTick = memory.tick;
  memory.tick = t;
  if (st !== 'stand' || !landed || t > 9) memory.turnLanding = false;
  else if (previous !== 'stand') memory.turnLanding = memory.face !== f.face && !!atlas.clips.turnLand;
  memory.face = f.face;
  if (memory.turnLanding) return ['turnLand',Math.max(0,t-1)];
  if (st === 'walk') {
    const direction = f.vx*f.face > 0 ? 'walk' : 'back';
    const phase = Math.floor(walkingPhase(t,f.vx));
    memory.exit = null;
    if (t < 6) {
      memory.step = [direction+'Enter',t];
      return memory.step;
    }
    memory.step = [direction+'Exit'+(phase === 27 ? 27 : phase-phase%2),0];
  } else if (st === 'stand') {
    if (previous === 'walk') memory.exit = memory.step;
    else if ((previous === 'block' || previous === 'bstun') && atlas.clips.blockExit) {
      const block = memory.lowBlock ? 'blockLow' : 'block';
      memory.exit = previous === 'block' && previousTick < 4 && !memory.lowBlock
        ? [block,previousTick] : [block+'Exit',0];
    } else if (previous === 'crouch' || (previous === 'atk' && CHARS[0].moves[memory.mv]?.crouch))
      memory.exit = ['standUp',0];
    if (memory.exit && t < 9) {
      const [id, last] = memory.exit;
      const elapsed = Math.max(0,t-1);
      const reverse = id.endsWith('Enter') || id === 'block';
      return [id, reverse ? Math.max(0,last-elapsed) : elapsed];
    }
    memory.exit = null;
  } else if (st === 'atk') {
    memory.exit = null;
    if (memory.mv !== f.mv || previous !== 'atk') memory.wasLow = previous === 'crouch' || memory.lowBlock;
    memory.mv = f.mv;
    const id = f.mv+'_entry';
    if (!memory.wasLow && atlas.clips[id] && t < atlas.clips[id].length) return [id,t];
  } else memory.exit = null;
  memory.lowBlock = (st === 'block' || st === 'bstun') && f.bc;
  return null;
}

export function rigSpriteFrame(atlas, f, time, variant, landed, rotation, memory) {
  let [id, tick] = rigTransition(atlas,f,memory,landed) ?? supermanRigClip(f,time,variant,landed,rotation);
  if (atlas.clips.tuckBlend) {
    if (id === 'tuck') {
      id = 'tuckBlend';
      tick = Math.max(0,Math.min(8,(f.t-4)*1.6,(30-f.t)*1.6));
    } else if (id === 'jump' && atlas.clips.jumpFinish) {
      id = f.t >= 12 ? 'jumpFinish' : 'jump';
      tick = f.t >= 12 ? f.t-12 : f.t;
    } else if (id === 'z_dive' && f.y > 0) {
      const { su, rise } = CHARS[0].moves.z_dive;
      const elapsed = Math.max(0,f.t-su);
      const duration = elapsed+ticksToGround({y:f.y,vy:elapsed ? f.vy : rise[1]});
      if (atlas.clips.shortDive && duration < 4.5) {
        id = 'shortDive';
        tick = (atlas.clips[id].length-1)*f.t/(su+duration);
      } else if (elapsed) {
        tick = su+(atlas.clips[id].length-1-su)*elapsed/duration;
      }
    } else if ((id === 'z_jp' || id === 'z_jk') && f.vy < 0) {
      const end = atlas.clips[id].length-1;
      const approach = ease(1-ticksToGround(f)/4);
      tick += Math.max(0,end-tick)*approach;
    } else if (id === 'victim') tick = Math.max(0,f.t-34);
  }
  const { frames } = atlas.clips[id];
  let index = 0;
  while (index+1 < frames.length && frames[index+1][0] <= tick) index++;
  return atlas.frames[frames[index][1]];
}

function spritePixels(atlas, frame) {
  const cache = atlas.pixelCache ??= new Map();
  let pixels = cache.get(frame);
  if (pixels) cache.delete(frame);
  else {
    const [page,sx,sy,w,h] = frame;
    const { ctx } = atlas;
    ctx.clearRect(0,0,w,h);
    ctx.drawImage(atlas.images[page],sx,sy,w,h,0,0,w,h);
    pixels = new Uint32Array(ctx.getImageData(0,0,w,h).data.buffer);
    if (cache.size >= PIXEL_CACHE_SIZE) cache.delete(cache.keys().next().value);
  }
  cache.set(frame,pixels);
  return pixels;
}

export function drawSupermanRig(buf, atlas, f, pose, time, alt, variant, landed, memory) {
  const rotation = f.st === 'jump' ? pose.rot : 0;
  const frame = rigSpriteFrame(atlas, f, time, variant, landed, rotation, memory);
  const [page, sx, sy, w, h, dx, dy] = frame;
  const { ctx } = atlas;
  if (rotation) {
    ctx.clearRect(0,0,SPR_W,SPR_H);
    ctx.save();
    ctx.translate(SPR_OX, SPR_OY - 24 * DETAIL);
    ctx.rotate(rotation * Math.PI / 180);
    ctx.translate(-SPR_OX, -SPR_OY + 24 * DETAIL);
    ctx.drawImage(atlas.images[page],sx,sy,w,h,SPR_OX+dx,SPR_OY+dy,w,h);
    ctx.restore();
    buf.d.set(ctx.getImageData(0,0,SPR_W,SPR_H).data);
  } else {
    const target = new Uint32Array(buf.d.buffer);
    const pixels = spritePixels(atlas,frame);
    const x = SPR_OX+dx, y = SPR_OY+dy;
    const start = Math.max(0,-x), end = Math.min(w,SPR_W-x);
    for (let row=Math.max(0,-y); row<Math.min(h,SPR_H-y); row++) {
      target.set(pixels.subarray(row*w+start,row*w+end),(y+row)*SPR_W+x+start);
    }
  }
  if (alt) buf.tint([135, 170, 231], .42);
  return frame;
}
