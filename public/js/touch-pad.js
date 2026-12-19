// Сенсорний мобільний геймпад у стандартній розкладці Xbox (мультитач через PointerEvent).
// Логіка обчислення 8-напрямкової хрестовини / віртуального стіка ізольована без DOM для тестів у Node.
import { BTN } from './sim/core.js';

/**
 * Перетворює вектор зміщення пальця на віртуальному стіку у 8-напрямкову бітову маску BTN.
 * Повертає { mask, nx, ny } з урахуванням мертвої зони та пріоритету діагоналей.
 */
export function stickToMask(dx, dy, radius = 56, deadzone = 0.24) {
  const r = Math.max(1, radius);
  const dist = Math.hypot(dx, dy);
  const clamped = Math.min(r, dist);
  const nx = dist > 0 ? (dx / dist) * (clamped / r) : 0;
  const ny = dist > 0 ? (dy / dist) * (clamped / r) : 0;
  if (dist < r * deadzone) return { mask: 0, nx, ny };

  const deg = (Math.atan2(dy, dx) * 180) / Math.PI; // -180..180; 0 праворуч, -90 угору
  let mask = 0;
  if (deg >= -157.5 && deg <= -22.5) mask |= BTN.U;
  else if (deg >= 22.5 && deg <= 157.5) mask |= BTN.D;
  if (deg >= -67.5 && deg <= 67.5) mask |= BTN.R;
  else if (deg >= 112.5 || deg <= -112.5) mask |= BTN.L;
  return { mask, nx, ny };
}

/**
 * Повертає маску кнопок Xbox залежно від поточної фази гри (меню/вибір vs бій).
 */
export function touchButtonsToMask(activeIds, phase = 'fight') {
  const isMenuPhase = phase === 'select' || phase === 'matchEnd';
  let b = 0;
  for (const id of activeIds) {
    if (isMenuPhase) {
      if (id === 'A' || id === 'X') b |= BTN.P;
      else if (id === 'B') b |= BTN.K;
      else if (id === 'Y') b |= BTN.H;
      else if (id === 'RB') b |= BTN.USE;
    } else {
      if (id === 'X') b |= BTN.P | BTN.FIN_J;
      else if (id === 'A') b |= BTN.K | BTN.FIN_H;
      else if (id === 'B' || id === 'Y') b |= BTN.H;
      else if (id === 'LB') b |= BTN.GRAB;
      else if (id === 'RT' || id === 'LT') b |= BTN.B;
      else if (id === 'RB') b |= BTN.USE;
    }
  }
  return b;
}

/**
 * Контролер мультитач-вводу для #xboxTouchPad у браузері.
 */
export function createTouchPad(root, { onActivate, onMenu } = {}) {
  const stickZone = root.querySelector('[data-stick]');
  const nub = root.querySelector('.xb-nub');
  const btnEls = [...root.querySelectorAll('[data-xb]')];
  const pointers = new Map(); // pointerId -> { kind: 'stick' | 'btn' | 'menu', id, mask }
  const tapIds = new Set();
  let stickMask = 0;
  let tapDirs = 0;
  let lastDir = 0;

  const updateStickVisual = (nx = 0, ny = 0, active = false) => {
    if (!nub || !stickZone) return;
    const maxShift = Math.max(16, stickZone.clientWidth * 0.28);
    nub.style.transform = `translate(${(nx * maxShift).toFixed(1)}px, ${(ny * maxShift).toFixed(1)}px)`;
    stickZone.classList.toggle('active', active);
  };

  const syncButtons = () => {
    const heldIds = new Set();
    for (const entry of pointers.values()) {
      if (entry.kind === 'btn' && entry.id) heldIds.add(entry.id);
    }
    for (const el of btnEls) el.classList.toggle('active', heldIds.has(el.dataset.xb));
  };

  const updateStickFromEvent = (e) => {
    if (!stickZone) return;
    const rect = stickZone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = Math.max(32, rect.width / 2);
    const { mask, nx, ny } = stickToMask(e.clientX - cx, e.clientY - cy, radius);
    const added = mask & ~lastDir;
    lastDir = mask;
    stickMask = mask;
    if (added) tapDirs |= added;
    updateStickVisual(nx, ny, true);
  };

  const releasePointer = (pointerId) => {
    const entry = pointers.get(pointerId);
    if (!entry) return;
    pointers.delete(pointerId);
    if (entry.kind === 'stick') {
      const stillStick = [...pointers.values()].some((p) => p.kind === 'stick');
      if (!stillStick) {
        stickMask = 0;
        lastDir = 0;
        updateStickVisual(0, 0, false);
      }
    } else if (entry.kind === 'btn') {
      syncButtons();
    }
  };

  const capturePointer = (el, id) => {
    try { el?.setPointerCapture?.(id); } catch { /* синтетичні події не мають активного pointerId */ }
  };

  const onPointerDown = (e) => {
    if (!root.contains(e.target)) return;
    e.preventDefault();
    onActivate?.();

    const menuBtn = e.target.closest?.('[data-xb-menu]');
    if (menuBtn) {
      pointers.set(e.pointerId, { kind: 'menu' });
      capturePointer(menuBtn, e.pointerId);
      menuBtn.classList.add('active');
      onMenu?.();
      return;
    }

    const btn = e.target.closest?.('[data-xb]');
    if (btn) {
      const id = btn.dataset.xb;
      pointers.set(e.pointerId, { kind: 'btn', id });
      capturePointer(btn, e.pointerId);
      tapIds.add(id);
      syncButtons();
      return;
    }

    if (stickZone && (e.target === stickZone || stickZone.contains(e.target))) {
      pointers.set(e.pointerId, { kind: 'stick' });
      capturePointer(stickZone, e.pointerId);
      updateStickFromEvent(e);
    }
  };

  const onPointerMove = (e) => {
    const entry = pointers.get(e.pointerId);
    if (!entry || entry.kind !== 'stick') return;
    e.preventDefault();
    updateStickFromEvent(e);
  };

  const onPointerEnd = (e) => {
    const menuBtn = e.target?.closest?.('[data-xb-menu]');
    if (menuBtn) menuBtn.classList.remove('active');
    else root.querySelector('[data-xb-menu]')?.classList.remove('active');
    releasePointer(e.pointerId);
  };

  root.addEventListener('pointerdown', onPointerDown, { passive: false });
  root.addEventListener('pointermove', onPointerMove, { passive: false });
  root.addEventListener('pointerup', onPointerEnd);
  root.addEventListener('pointercancel', onPointerEnd);
  window.addEventListener('pointerup', onPointerEnd);
  window.addEventListener('pointercancel', onPointerEnd);
  window.addEventListener('blur', clear);

  function clear() {
    pointers.clear();
    tapIds.clear();
    stickMask = 0;
    tapDirs = 0;
    lastDir = 0;
    updateStickVisual(0, 0, false);
    syncButtons();
    root.querySelector('[data-xb-menu]')?.classList.remove('active');
  }

  function sample(phase = 'fight') {
    const activeIds = new Set(tapIds);
    for (const entry of pointers.values()) {
      if (entry.kind === 'btn' && entry.id) activeIds.add(entry.id);
    }
    const btnMask = touchButtonsToMask(activeIds, phase);
    const mask = stickMask | tapDirs | btnMask;
    tapIds.clear();
    tapDirs = 0;
    if ((mask & BTN.L) && (mask & BTN.R)) return mask & ~(BTN.L | BTN.R);
    if ((mask & BTN.U) && (mask & BTN.D)) return mask & ~BTN.U;
    return mask;
  }

  return {
    sample,
    clear,
    activeCount: () => pointers.size,
  };
}
