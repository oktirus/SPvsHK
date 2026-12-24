// Q-2: спільний хелпер таблиць переходу поз і кліпів (замінює дублювання у майбутніх/нових атласах).
export const sampleFrames = (frames, t, length) =>
  frames[Math.min(frames.length - 1, Math.floor((t * frames.length) / Math.max(1, length)))];

export function resolveClipFrame(clip, f, moveDef) {
  const [wind, contact, recover] = clip || [[12], 28, [12]];
  if (f.rt >= 0) return sampleFrames(recover, f.rt, moveDef.rc);
  if (f.t < moveDef.su) return sampleFrames(wind, f.t, moveDef.su);
  if (moveDef.untilLand || f.t < moveDef.su + moveDef.ac + (moveDef.proj ? 4 : 0)) return contact;
  return sampleFrames(recover, f.t - moveDef.su - moveDef.ac, moveDef.rc || 6);
}

// Єдина таблиця переходів станів (M-3)
export const SHARED_TRANSITIONS = {
  'crouch->stand': { id: 17, ticks: 3 },
  'block->stand': { id: 14, ticks: 2 },
  'land->stand': { id: 17, ticks: 2 },
  'dash->stand': { id: 14, ticks: 2 },
};
