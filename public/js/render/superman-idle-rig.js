// Сумісна обгортка для Супермена 2025 над спільним LBS-рушієм lbs-idle-core.js + lbs-idle-configs.js.
import { loadLbsIdleRig, drawLbsIdleRig, LBS_IDLE_CELL, LBS_IDLE_ANCHOR_X, LBS_IDLE_ANCHOR_Y } from './lbs-idle-core.js';
import { LBS_IDLE_CONFIGS } from './lbs-idle-configs.js';

export const SM_IDLE_CELL = LBS_IDLE_CELL;
export const SM_IDLE_ANCHOR_X = LBS_IDLE_ANCHOR_X;
export const SM_IDLE_ANCHOR_Y = LBS_IDLE_ANCHOR_Y;

export function loadSupermanIdleRig() {
  return loadLbsIdleRig(LBS_IDLE_CONFIGS['superman-2025']);
}

export function drawSupermanIdleRig(ctx, rig, xPx, yPx, face = 1, tick = 0, alt = false, post = null) {
  return drawLbsIdleRig(ctx, rig, xPx, yPx, face, tick, alt, post);
}
