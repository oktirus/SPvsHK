// Точка входу: меню, режими (проти комп'ютера / удвох / тренування / онлайн), ігровий цикл 60 Гц.
import { newSession, step, hashState, BTN, enableTraining, resetTraining } from './sim/core.js';
import { CHARS, ROSTER, COMBOS, FINISHERS } from './sim/data.js';
import { UI_COLORS } from './render/characters.js';
import { Renderer, motionText } from './render/renderer.js';
import { formatSpecialInput, formatNotation, renderXboxPillsHtml, formatHistoryAction } from './render/control-labels.js';
import { Lockstep } from './net/lockstep.js';
import { makeAI } from './ai.js';
import { initAudio, playEvents, setMuted, isMuted, setVolumes, getVolumes, startMusic, setMusicArena, sfx, audioStatus } from './audio.js';
import { createTouchPad } from './touch-pad.js';

const $ = (id) => document.getElementById(id);
const TICK = 1000 / 60;

// ---------- керування ----------
const KEYS = {
  solo: { U: ['KeyW', 'ArrowUp'], D: ['KeyS', 'ArrowDown'], L: ['KeyA', 'ArrowLeft'], R: ['KeyD', 'ArrowRight'], P: ['KeyJ'], K: ['KeyK'], H: ['KeyL'], B: ['Space', 'KeyI'], USE: ['KeyE'], FIN_H: ['KeyH'], FIN_J: ['KeyJ'], GRAB: ['KeyU'] },
  p1: { U: ['KeyW'], D: ['KeyS'], L: ['KeyA'], R: ['KeyD'], P: ['KeyF'], K: ['KeyG'], H: ['KeyH', 'KeyL'], B: ['KeyR', 'KeyT'], USE: ['KeyE'], FIN_H: ['KeyH'], FIN_J: ['KeyJ'], GRAB: ['KeyU'] },
  p2: { U: ['ArrowUp'], D: ['ArrowDown'], L: ['ArrowLeft'], R: ['ArrowRight'], P: ['Numpad1', 'Comma'], K: ['Numpad2', 'Period'], H: ['Numpad3', 'Slash'], B: ['Numpad0', 'ShiftRight', 'KeyM'], USE: ['PageDown'], FIN_H: ['Numpad4', 'Semicolon'], FIN_J: ['Numpad5', 'Quote'], GRAB: ['NumpadAdd', 'Backslash'] },
};
const GAME_CODES = new Set(Object.values(KEYS).flatMap((m) => Object.values(m).flat()));
const down = new Set();
// Короткий тап між двома кадрами зберігається до найближчої вибірки вводу.
const taps = new Set();
function clearKeys() { down.clear(); taps.clear(); }

function setInputDevice(dev) {
  if (app.inputDevice === dev) return;
  app.inputDevice = dev;
  const hint = $('hint');
  if (hint) hint.textContent = dev === 'pad' ? 'Menu — меню' : 'Esc — меню';
  if ($('moves') && !$('moves').classList.contains('hidden')) buildMoves();
}

function keyBits(map) {
  let b = 0;
  for (const k in map) if (map[k].some((c) => down.has(c) || taps.has(c))) b |= BTN[k];
  if (b & BTN.L && b & BTN.R) b &= ~(BTN.L | BTN.R); // протилежні напрямки гасять одне одного
  if (b & BTN.U && b & BTN.D) b &= ~BTN.U;
  return b;
}

const padPrevMenu = { mask: 0 };

// Автоматичний пошук підключених геймпадів (Xbox на Windows/Bluetooth часто опиняється в слоті 1/2/3, а не 0!)
function getConnectedPads() {
  if (!navigator.getGamepads) return [];
  const list = [];
  for (const gp of navigator.getGamepads()) {
    if (gp && gp.connected) list.push(gp);
  }
  // Віддаємо перевагу standard / Xbox / XInput контролерам
  list.sort((a, b) => {
    const as = (a.mapping === 'standard' ? 2 : 0) + (/xbox|xinput|microsoft|045e/i.test(a.id) ? 1 : 0);
    const bs = (b.mapping === 'standard' ? 2 : 0) + (/xbox|xinput|microsoft|045e/i.test(b.id) ? 1 : 0);
    return bs - as || a.index - b.index;
  });
  return list;
}

function getPadAt(logicalIdx) {
  const pads = getConnectedPads();
  return pads[logicalIdx] || null;
}

function readPadDirs(gp, dz = 0.38) {
  const btn = (i) => {
    const o = gp.buttons[i];
    return !!(o && (o.pressed || o.value > 0.35));
  };
  const ax = gp.axes || [];
  let b = 0;
  if (btn(12) || (ax[1] || 0) < -dz) b |= BTN.U;
  if (btn(13) || (ax[1] || 0) > dz) b |= BTN.D;
  if (btn(14) || (ax[0] || 0) < -dz) b |= BTN.L;
  if (btn(15) || (ax[0] || 0) > dz) b |= BTN.R;
  // Нестандартний D-pad hat на деяких Bluetooth/DirectInput драйверах Xbox (axes[9])
  if (gp.mapping !== 'standard' && ax.length > 9) {
    const h = ax[9];
    if (h >= -1.05 && h <= 1.05) {
      if (h < -0.6 || h > 0.85) b |= BTN.U;
      if (h > -0.15 && h < 0.45) b |= BTN.D;
      if (h > 0.25 && h < 0.9) b |= BTN.L;
      if (h > -0.85 && h < -0.15) b |= BTN.R;
    }
  }
  return { b, btn, ax };
}

function padBits(idx, ph = 'fight') {
  const gp = getPadAt(idx);
  if (!gp) return 0;
  const { b: dirs, btn, ax } = readPadDirs(gp, 0.38);
  const moved = Math.abs(ax[0] || 0) > 0.38 || Math.abs(ax[1] || 0) > 0.38 || gp.buttons.some((o) => o && (o.pressed || o.value > 0.35));
  if (moved) setInputDevice('pad');

  let b = dirs;
  if (ph === 'select' || ph === 'matchEnd') {
    // На Xbox у виборі героя та реванші: A / X — підтвердити, B — скасувати вибір, RB/View — змінити арену.
    if (btn(0) || btn(2)) b |= BTN.P;
    if (btn(1)) b |= BTN.K;
    if (btn(3)) b |= BTN.H;
    if (btn(5) || btn(8)) b |= BTN.USE;
  } else {
    if (btn(2)) b |= BTN.P | BTN.FIN_J;       // Xbox X — удар рукою / 3-є фаталіті
    if (btn(0)) b |= BTN.K | BTN.FIN_H;       // Xbox A — удар ногою / 2-е фаталіті
    if (btn(1) || btn(3)) b |= BTN.H;         // Xbox B / Y — сильний удар / 1-е фаталіті
    if (btn(4)) b |= BTN.GRAB;                // Xbox LB — Захват (як у Mortal Kombat)
    if (btn(6) || btn(7)) b |= BTN.B;         // Xbox LT / RT — Блок
    if (btn(5) || btn(8)) b |= BTN.USE;       // Xbox RB / View — Об'єкт арени
  }
  if (b & BTN.U && b & BTN.D) b &= ~BTN.U;
  return b;
}

let lastPadConnected = false;
function syncPadPresence() {
  const pads = getConnectedPads();
  const connected = pads.length > 0;
  if (connected && !lastPadConnected) {
    lastPadConnected = true;
    setInputDevice('pad');
  } else if (!connected && lastPadConnected) {
    lastPadConnected = false;
    setInputDevice('kbd');
  }
  return pads[0] || null;
}

function pollGamepadSystem() {
  const gp = syncPadPresence();
  if (!gp) { padPrevMenu.mask = 0; return; }
  const { b: dirs, btn, ax } = readPadDirs(gp, 0.5);
  const cur =
    ((dirs & BTN.U) ? 1 : 0) |
    ((dirs & BTN.D) ? 2 : 0) |
    (btn(0) || btn(2) ? 4 : 0) |
    (btn(1) ? 8 : 0) |
    (btn(9) || btn(16) ? 16 : 0);
  const pressed = cur & ~padPrevMenu.mask;
  padPrevMenu.mask = cur;
  if (!pressed) return;
  setInputDevice('pad');

  const openOverlay = [...document.querySelectorAll('.overlay')].find((o) => !o.classList.contains('hidden'));
  if (openOverlay) {
    // U-6: лівий стік плавно прокручує довгий список «Прийоми та керування»
    if (openOverlay.id === 'moves' && Math.abs(ax[1] || 0) > 0.35) {
      openOverlay.scrollTop += (ax[1] || 0) * 18;
    }
    const btns = [...openOverlay.querySelectorAll('button')].filter((x) => !x.closest('.hidden'));
    if (!btns.length) return;
    let idx = btns.indexOf(document.activeElement);
    if (idx < 0) idx = 0;
    if (pressed & 1) { idx = (idx - 1 + btns.length) % btns.length; btns[idx].focus(); sfx('ui'); }
    else if (pressed & 2) { idx = (idx + 1) % btns.length; btns[idx].focus(); sfx('ui'); }
    else if (pressed & 4) { btns[idx].click(); }
    else if (pressed & 24) {
      if (openOverlay.id === 'pause') { resumeGame(); sfx('ui'); }
      else if (openOverlay.id === 'moves' && movesReturnTo === 'pause') { openPause(); sfx('ui'); }
      else if (openOverlay.id !== 'menu') { toMenu(); sfx('ui'); }
    }
  } else if (pressed & 16) {
    openPause(); sfx('ui');
  }
}

function showPadToast(text) {
  let el = document.getElementById('padToast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'padToast';
    el.style.cssText = 'position:fixed;top:14px;right:14px;z-index:9999;padding:8px 14px;border-radius:10px;background:rgba(12,18,28,0.88);border:1px solid rgba(0,229,255,0.55);color:#dffaff;font:700 13px/1.2 system-ui,sans-serif;pointer-events:none;transition:opacity 0.25s;';
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.style.opacity = '1';
  clearTimeout(showPadToast._t);
  showPadToast._t = setTimeout(() => { el.style.opacity = '0'; }, 3200);
}
window.addEventListener('gamepadconnected', (e) => {
  lastPadConnected = true;
  setInputDevice('pad');
  const rawName = (e.gamepad?.id || '').replace(/\s*\(.*$/, '').trim();
  const name = rawName ? rawName.slice(0, 28) : 'Xbox геймпад';
  showPadToast(`🎮 Підключено: ${name} (слот ${e.gamepad.index})`);
});
window.addEventListener('gamepaddisconnected', (e) => {
  const hasAny = getConnectedPads().length > 0;
  lastPadConnected = hasAny;
  if (!hasAny) setInputDevice('kbd');
  showPadToast(`🎮 Відключено геймпад (слот ${e.gamepad.index})`);
});

// ---------- стан застосунку ----------
const renderer = new Renderer($('game'));
let pendingStart = null;

function syncLoadingOverlay(st = renderer.getLoadState()) {
  const fill = $('loadFill'), txt = $('loadingText'), row = $('loadRetryRow');
  if (fill) fill.style.width = `${st.pct}%`;
  if (txt) {
    txt.textContent = st.failed.length
      ? `Не вдалося завантажити ресурсів: ${st.failed.length}`
      : `Завантаження ресурсів: ${st.done}/${st.total} (${st.pct}%)`;
    txt.classList.toggle('err', st.failed.length > 0);
  }
  if (row) row.classList.toggle('hidden', st.failed.length === 0);
  if (st.ready && pendingStart) {
    const go = pendingStart; pendingStart = null;
    go();
  }
}
renderer.onLoadProgress = syncLoadingOverlay;

function ensureLoadedThen(fn) {
  const st = renderer.getLoadState();
  if (st.ready) { fn(); return; }
  pendingStart = fn;
  syncLoadingOverlay(st);
  show('loading');
}
const DUMMY_MODES = ['stand', 'block_stand', 'block_crouch', 'auto_block', 'jump'];
const DUMMY_LABELS = {
  stand: 'Стоїть',
  block_stand: 'Стоячий блок',
  block_crouch: 'Сидячий блок',
  auto_block: 'Блок після 1-го',
  jump: 'Стрибає',
};

const TOUCH_LABELS = { auto: 'авто', on: 'увімкнено', off: 'вимкнено' };
const coarsePointer = () => Boolean(window.matchMedia?.('(pointer: coarse)').matches);

const SETTINGS_KEY = 'svh_settings_v1';
const AI_LEVELS = [
  { skill: 0.35, label: 'легка' },
  { skill: 0.60, label: 'середня' },
  { skill: 0.90, label: 'важка' },
];
const TP_SIZES = [0.85, 1.0, 1.15];
const TP_ALPHAS = [0.55, 0.78, 1.0];
const prefersReduced = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

function loadSettings() {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {}; } catch { return {}; }
}
const saved = loadSettings();

const app = {
  mode: 'demo',        // demo | cpu | local | training | online
  paused: false,
  S: newSession(), ai: [makeAI(0, 7), makeAI(1, 99)],
  net: null,           // { ws, ls, me, ping, started }
  acc: 0, last: performance.now(), sound: false,
  inputDevice: 'kbd',
  touchCfg: ['auto', 'on', 'off'].includes(saved.touchCfg) ? saved.touchCfg : 'auto',
  touchScale: TP_SIZES.includes(saved.touchScale) ? saved.touchScale : 1.0,
  touchOpacity: TP_ALPHAS.includes(saved.touchOpacity) ? saved.touchOpacity : 1.0,
  touchSeen: coarsePointer(),
  reducedFx: typeof saved.reducedFx === 'boolean' ? saved.reducedFx : prefersReduced(),
  aiLevelIdx: Number.isInteger(saved.aiLevelIdx) && saved.aiLevelIdx >= 0 && saved.aiLevelIdx < AI_LEVELS.length ? saved.aiLevelIdx : 1,
  rotateDismissed: false,
  audioStatus,
  trainingCfg: {
    dummy: DUMMY_MODES.includes(saved.trainingCfg?.dummy) ? saved.trainingCfg.dummy : 'stand',
    regenMeter: saved.trainingCfg?.regenMeter ?? true,
    showBoxes: saved.trainingCfg?.showBoxes ?? true,
    showHistory: saved.trainingCfg?.showHistory ?? true,
    fatality: false,
  },
  inputHistory: [],
};
let movesReturnTo = 'menu';
if (saved.muted) setMuted(true);
setVolumes({
  bgm: typeof saved.bgmVol === 'number' ? saved.bgmVol : 1,
  voice: typeof saved.voiceVol === 'number' ? saved.voiceVol : 1,
  sfx: typeof saved.sfxVol === 'number' ? saved.sfxVol : 1,
});
function saveSettings() {
  try {
    const v = getVolumes();
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      muted: isMuted(), bgmVol: v.bgm, voiceVol: v.voice, sfxVol: v.sfx,
      touchCfg: app.touchCfg, touchScale: app.touchScale, touchOpacity: app.touchOpacity,
      reducedFx: app.reducedFx, aiLevelIdx: app.aiLevelIdx,
      trainingCfg: {
        dummy: app.trainingCfg.dummy, regenMeter: app.trainingCfg.regenMeter,
        showBoxes: app.trainingCfg.showBoxes, showHistory: app.trainingCfg.showHistory,
      },
    }));
  } catch { /* приватний режим або квота */ }
}
function syncSettingsUI() {
  const mTxt = isMuted() ? 'вимкнено' : 'увімкнено';
  if ($('mute')) $('mute').textContent = mTxt;
  if ($('mutePause')) $('mutePause').textContent = mTxt;
  if ($('aiSkill')) $('aiSkill').textContent = AI_LEVELS[app.aiLevelIdx].label;
  const fxTxt = app.reducedFx ? 'менше' : 'повні';
  if ($('fxToggle')) $('fxToggle').textContent = fxTxt;
  if ($('fxTogglePause')) $('fxTogglePause').textContent = fxTxt;
  if ($('touchSize')) $('touchSize').textContent = `${Math.round(app.touchScale * 100)}%`;
  if ($('touchAlpha')) $('touchAlpha').textContent = `${Math.round(app.touchOpacity * 100)}%`;
  const v = getVolumes();
  if ($('volBgm')) $('volBgm').value = String(Math.round(v.bgm * 100));
  if ($('volVoice')) $('volVoice').value = String(Math.round(v.voice * 100));
  if ($('volSfx')) $('volSfx').value = String(Math.round(v.sfx * 100));
  document.documentElement.style.setProperty('--tp-scale', String(app.touchScale));
  document.documentElement.style.setProperty('--tp-opacity', String(app.touchOpacity));
}
let lastHistKey = '';
window.__game = app; // зручно для налагодження й автотестів у браузері

const validScore = value => Array.isArray(value) && value.length === 2 &&
  value.every(n => Number.isSafeInteger(n) && n >= 0);
let scoreVersion = 0;

function showScore(data) {
  if (!validScore(data?.total)) return;
  scoreVersion++;
  app.onlineTotal = data.total;
  app.scorePending = data.pending === true;
  const [superman, hancock] = data.total;
  $('onlineScore').textContent = `Перемоги онлайн · Супермен ${superman} : ${hancock} Хенкок` +
    (app.scorePending ? ' · очікує збереження' : '');
}

async function refreshScore() {
  const version = scoreVersion;
  try {
    const response = await fetch(new URL('api/score', document.baseURI), {
      cache: 'no-store', signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('Score unavailable');
    const score = await response.json();
    if (version === scoreVersion) showScore(score);
  } catch {
    if (version !== scoreVersion) return;
    const lastScore = app.onlineTotal;
    $('onlineScore').textContent = lastScore
      ? `Останній рахунок · Супермен ${lastScore[0]} : ${lastScore[1]} Хенкок`
      : 'Рахунок онлайн тимчасово недоступний';
  }
}

function applyRoomScore(n, score) {
  if (!validScore(score?.room) || !validScore(score.total)) return;
  n.score = score.room;
  showScore(score);
}

const touchPad = createTouchPad($('xboxTouchPad'), {
  onActivate: () => {
    app.touchSeen = true;
    setInputDevice('pad');
    initAudio();
    startMusic(app.S?.arena ?? 0);
  },
  onMenu: () => {
    if (app.mode !== 'demo') openPause();
    else if ($('menu').classList.contains('hidden')) toMenu();
    sfx('ui');
  },
});

function isTouchPadVisible() {
  const overlayOpen = [...document.querySelectorAll('.overlay')].some((o) => !o.classList.contains('hidden'));
  if (overlayOpen || app.mode === 'demo') return false;
  if (app.touchCfg === 'on') return true;
  if (app.touchCfg === 'off') return false;
  return app.touchSeen || coarsePointer();
}

function syncTouchPad() {
  const showPad = isTouchPadVisible();
  const padEl = $('xboxTouchPad');
  if (padEl) padEl.classList.toggle('hidden', !showPad);
  document.body.classList.toggle('touch-pad', showPad);
  if (showPad) setInputDevice('pad');
  else touchPad.clear();
  const toggleBtn = $('touchToggle');
  if (toggleBtn) toggleBtn.textContent = TOUCH_LABELS[app.touchCfg];
  const overlayOpen = [...document.querySelectorAll('.overlay')].some((o) => !o.classList.contains('hidden'));
  $('hint')?.classList.toggle('hidden', overlayOpen || showPad);
  // U-2: підказка повороту в портретному режимі на мобільних екранах під час гри
  const portraitMobile = window.innerHeight > window.innerWidth && window.innerWidth <= 720 && app.mode !== 'demo' && !overlayOpen;
  $('rotateHint')?.classList.toggle('hidden', !portraitMobile || app.rotateDismissed);
}

function syncPracticeBar() {
  const bar = $('practiceBar');
  if (!bar) return;
  const vis = app.mode === 'training' && app.S?.ph !== 'select' && $('menu').classList.contains('hidden');
  bar.classList.toggle('hidden', !vis);
  if (!vis) return;
  const c = app.trainingCfg;
  const q = (p) => bar.querySelector(`[data-prac="${p}"]`);
  q('dummy').textContent = `Манекен: ${DUMMY_LABELS[c.dummy]}`;
  q('dummy').classList.toggle('on', c.dummy !== 'stand');
  const oppSlot = app.S.sel?.[1]?.c ?? 1;
  q('opp').textContent = `Манекен: ${ROSTER[oppSlot]?.name || 'ХЕНКОК'}`;
  q('meter').textContent = `ЗАРЯД: ${c.regenMeter ? 'Авто 5/5' : 'Звичайне'}`;
  q('meter').classList.toggle('on', c.regenMeter);
  q('boxes').textContent = `Хітбокси: ${c.showBoxes ? 'УВІМК' : 'ВИМК'}`;
  q('boxes').classList.toggle('on', c.showBoxes);
  q('hist').textContent = `Ввід: ${c.showHistory ? 'УВІМК' : 'ВИМК'}`;
  q('hist').classList.toggle('on', c.showHistory);
  q('fatality').textContent = `Фаталіті: ${c.fatality ? '1 HP' : 'ВИМК'}`;
  q('fatality').classList.toggle('warn', c.fatality);
}

function startDemo() {
  app.mode = 'demo'; app.S = newSession(); app.ai = [makeAI(0, (Math.random() * 1e9) | 0), makeAI(1, (Math.random() * 1e9) | 0)];
  app.sound = false; setMusicArena(app.S.arena); renderer.reset(); syncPracticeBar();
}

function startLocal(mode) {
  ensureLoadedThen(() => {
    closeNet();
    app.mode = mode; app.paused = false; app.S = newSession();
    const skill = AI_LEVELS[app.aiLevelIdx].skill;
    app.ai = [null, makeAI(1, (Math.random() * 1e9) | 0, skill)];
    app.inputHistory = []; lastHistKey = '';
    if (mode === 'training') {
      enableTraining(app.S, { regenMeter: app.trainingCfg.regenMeter, autoHeal: true, fatality: app.trainingCfg.fatality });
    }
    app.sound = true; app.acc = 0; setMusicArena(app.S.arena); renderer.reset();
    show(null);
    syncPracticeBar();
  });
}

function openPause() {
  if (app.mode === 'demo') { toMenu(); return; }
  app.paused = app.mode !== 'online';
  $('quitConfirm')?.classList.add('hidden');
  $('pauseNote')?.classList.toggle('hidden', app.mode !== 'online');
  syncSettingsUI();
syncPadPresence();
  clearKeys();
  touchPad.clear();
  show('pause');
}

function resumeGame() {
  app.paused = false;
  app.last = performance.now();
  show(null);
}

function show(id) {
  for (const o of document.querySelectorAll('.overlay')) o.classList.toggle('hidden', o.id !== id);
  $('hint').classList.toggle('hidden', id !== null);
  syncTouchPad();
  syncPracticeBar();
  if (id) { const b = $(id).querySelector('button, input'); if (b) b.focus({ preventScroll: true }); $(id).scrollTop = 0; } else $('game').focus();
}

function notice(title, text) { $('noticeTitle').textContent = title; $('noticeText').textContent = text; show('notice'); }

function toMenu() { pendingStart = null; app.paused = false; taps.clear(); touchPad.clear(); closeNet(); startDemo(); show('menu'); refreshScore(); syncSettingsUI();
syncPadPresence(); }

// ---------- онлайн ----------
function closeNet() {
  const n = app.net; app.net = null;
  if (n) { clearInterval(n.pingTimer); clearTimeout(n.goTimer); n.ws.onclose = n.ws.onmessage = n.ws.onerror = null; try { n.ws.close(); } catch { /* вже закрито */ } }
}

function openNet(onOpen) {
  closeNet();
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  let ws;
  // шлях відносно сторінки: працює і в корені (/ws), і під префіксом проксі (/svh/ws)
  const dir = location.pathname.replace(/[^/]*$/, '');
  try { ws = new WebSocket(`${proto}://${location.host}${dir}ws`); } catch { notice('Немає з’єднання', 'Не вдалося відкрити WebSocket. Гру треба запускати через сервер (npm start).'); return null; }
  const n = { ws, ls: null, me: -1, score: [0, 0], ping: null, started: false, rtts: [], pingTimer: null, goTimer: null };
  app.net = n;
  const send = (m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
  n.send = send;
  ws.onopen = onOpen;
  ws.onerror = () => { if (app.net === n && !n.started) setStatus('Не вдалося з’єднатися із сервером', true); };
  ws.onclose = () => {
    if (app.net !== n) return;
    const was = n.started; closeNet();
    if (was) { startDemo(); notice('З’єднання розірвано', 'Зв’язок із сервером втрачено. Матч завершено.'); }
    else setStatus('З’єднання із сервером закрито', true);
  };
  ws.onmessage = (ev) => {
    if (app.net !== n || typeof ev.data !== 'string' || ev.data.length > 256) return;
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (!m || typeof m !== 'object') return;
    switch (m.t) {
      case 'created': $('roomCode').textContent = String(m.code).slice(0, 5); {
        const link = `${location.origin}${location.pathname}?room=${encodeURIComponent(m.code)}`; $('roomLink').textContent = link;
      } break;
      case 'error': setStatus(String(m.msg || 'Помилка').slice(0, 120), true); break;
      case 'start':
        if (n.me >= 0 || (m.idx !== 0 && m.idx !== 1) || !/^[0-9a-f-]{36}$/.test(m.id)) break;
        applyRoomScore(n, m.score);
        n.me = m.idx; setStatus('Суперника знайдено, синхронізація…');
        n.pingTimer = setInterval(() => send({ t: 'ping', ts: Math.round(performance.now()) }), n.started ? 2000 : 80);
        if (n.me === 0) n.goTimer = setTimeout(() => { // хост вимірює пінг і призначає затримку вводу
          const r = n.rtts.slice().sort((a, b) => a - b), rtt = r.length ? r[r.length >> 1] : 80;
          const d = Math.max(3, Math.min(10, Math.ceil(rtt / 2 / TICK) + 2));
          send({ t: 'go', d }); beginOnline(n, d);
        }, 600);
        break;
      case 'score': if (n.me >= 0) applyRoomScore(n, m); break;
      case 'go': if (n.me === 1 && !n.started && Number.isInteger(m.d)) beginOnline(n, Math.max(3, Math.min(10, m.d))); break;
      case 'ping': if (Number.isInteger(m.ts)) send({ t: 'pong', ts: m.ts }); break;
      case 'pong': if (Number.isInteger(m.ts)) { const rtt = Math.max(0, Math.round(performance.now()) - m.ts); if (rtt < 5000) { n.rtts.push(rtt); if (n.rtts.length > 9) n.rtts.shift(); n.ping = rtt; } } break;
      case 'left': if (n.started || n.me >= 0) { closeNet(); startDemo(); notice('Суперник вийшов', 'Другий гравець залишив матч.'); } break;
      case 'i': case 'h': case 'd': if (n.ls) n.ls.recv(m); break;
      default: break;
    }
  };
  return n;
}

function beginOnline(n, delay) {
  n.started = true;
  clearInterval(n.pingTimer);
  n.pingTimer = setInterval(() => n.send({ t: 'ping', ts: Math.round(performance.now()) }), 2000);
  app.mode = 'online'; app.S = newSession(); app.sound = true; app.acc = 0; setMusicArena(app.S.arena); renderer.reset();
  let lastRound = app.S.round;
  n.ls = new Lockstep({
    me: n.me, delay, send: n.send, S: app.S, step, hash: hashState,
    onStep: (S) => {
      renderer.handleEvents(S);
      if (app.sound) playEvents(S, CHARS);
      // N-4: переузгодження online delay між раундами на основі свіжих RTT
      if (n.me === 0 && S.ph === 'intro' && S.round !== lastRound) {
        lastRound = S.round;
        const r = n.rtts.slice().sort((a, b) => a - b);
        if (r.length) {
          const d = Math.max(3, Math.min(10, Math.ceil(r[r.length >> 1] / 2 / TICK) + 2));
          const f = n.ls.simF + 24;
          if (n.ls.proposeDelay(f, d)) n.send({ t: 'd', f, d });
        }
      }
    },
    onDesync: (f) => { closeNet(); startDemo(); notice('Розсинхронізація', `Стан гри у гравців розійшовся (кадр ${f}). Матч зупинено — створіть кімнату ще раз.`); },
  });
  n.ls.start();
  show(null);
}

function setStatus(text, err = false) {
  for (const id of ['hostStatus', 'joinStatus']) { const el = $(id); el.textContent = text; el.classList.toggle('err', err); }
}

function hostRoom() {
  $('lobbyTitle').textContent = 'Онлайн: ваша кімната';
  $('hostBox').classList.remove('hidden'); $('joinBox').classList.add('hidden');
  $('roomCode').textContent = '·····'; $('roomLink').textContent = ''; setStatus('Чекаємо на суперника…');
  show('lobby');
  const n = openNet(() => n && n.send({ t: 'create' }));
}

function joinRoom(code) {
  $('lobbyTitle').textContent = 'Онлайн: приєднатися';
  $('joinBox').classList.remove('hidden'); $('hostBox').classList.add('hidden'); setStatus('');
  show('lobby');
  if (code) { $('codeInput').value = code; doJoin(); } else $('codeInput').focus();
}

function doJoin() {
  const code = $('codeInput').value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  $('codeInput').value = code;
  if (code.length !== 5) { setStatus('Код складається з 5 символів', true); return; }
  setStatus('З’єднання…');
  const n = openNet(() => n && n.send({ t: 'join', code }));
}

// ---------- довідка про прийоми ----------
function buildMoves(forceLayout = null) {
  const pads = getConnectedPads();
  const padConnected = pads.length > 0;
  const isPad = forceLayout ? forceLayout === 'pad' : (app.inputDevice === 'pad' || padConnected);
  const padName = padConnected ? ((pads[0].id || '').replace(/\s*\(.*$/, '').trim().slice(0, 28) || 'Xbox геймпад') : null;
  const fmt = (s) => isPad ? renderXboxPillsHtml(s) : s;
  const keyRow = (name, solo, p1, p2, pad) => isPad
    ? `<tr><td>${name}</td><td class="k pad-col">${renderXboxPillsHtml(pad)}</td><td class="k">${solo}</td><td class="k">${p1}</td><td class="k">${p2}</td></tr>`
    : `<tr><td>${name}</td><td class="k">${solo}</td><td class="k">${p1}</td><td class="k">${p2}</td><td class="k">${pad}</td></tr>`;
  const modeStatus = isPad
    ? (padConnected ? `🎮 Підключено: <strong>${padName}</strong> — показано розкладку <strong>Xbox</strong>` : '🎮 Показано розкладку <strong>Xbox</strong>')
    : (padConnected ? `⌨️ Розкладка: <strong>Клавіатура</strong> (геймпад ${padName} підключено)` : '⌨️ Активна розкладка: <strong>Клавіатура</strong>');
  let h = `<div class="moves-mode-bar${isPad ? ' pad-on' : ''}">
    <span>${modeStatus}</span>
    <div class="moves-mode-tabs">
      <button type="button" data-moves-layout="pad" class="${isPad ? 'active pad' : ''}">Xbox геймпад</button>
      <button type="button" data-moves-layout="kbd" class="${!isPad ? 'active' : ''}">Клавіатура</button>
    </div>
  </div>`;
  const colsHeader = isPad
    ? `<tr><th>Дія</th><th class="pad-col">Xbox геймпад</th><th>Сам / онлайн</th><th>Удвох: P1</th><th>Удвох: P2</th></tr>`
    : `<tr><th>Дія</th><th>Сам / онлайн</th><th>Удвох: гравець 1</th><th>Удвох: гравець 2</th><th>Xbox геймпад</th></tr>`;
  h += `<h3>${isPad ? 'Керування Xbox геймпадом' : 'Клавіші та геймпад Xbox'}</h3><div class="table-wrap"><table class="keys-table">${colsHeader}
    ${keyRow('Рух / стрибок / присід', 'W A S D або стрілки', 'W A S D', 'стрілки', 'Стік / Хрестовина')}
    ${keyRow(isPad ? 'Удар рукою' : 'P — удар рукою', 'J', 'F', 'Num1 або ,', 'X')}
    ${keyRow(isPad ? 'Удар ногою' : 'K — удар ногою', 'K', 'G', 'Num2 або .', 'A')}
    ${keyRow(isPad ? 'Сильний удар' : 'H — сильний удар', 'L', 'H', 'Num3 або /', 'B або Y')}
    ${keyRow('Спецзахват (як у MK)', 'U', 'U', 'Num+ або \\', 'LB')}
    ${keyRow('EX-спецприйом (2 ЗАРЯДИ)', 'Спец + 2 кнопки', 'Спец + 2 кнопки', 'Спец + 2 кнопки', 'Спец + 2 кнопки')}
    ${keyRow('Drive-прорив (2 ЗАРЯДИ)', 'J + K', 'F + G', ', + . або Num1+2', 'X + A')}
    ${keyRow('Ультра-атака (5 ЗАРЯДІВ)', 'K + L', 'G + H', '. + / або Num2+3', 'A + B')}
    ${keyRow('Блок (тримати)', 'Пробіл або I', 'R або T', 'Num0, правий Shift або M', 'RT або LT')}
    ${keyRow('Об’єкт арени', 'E', 'E', 'Page Down', 'RB або View')}
    ${keyRow('Фаталіті після «ДОБИЙ!»', 'L / H / J', 'L / H / J', 'Num3 / Num4 / Num5', 'B / A / X')}
  </table></div>
  <p>Блок стоячи тримає середні та верхні удари, блок у присіді (↓ + блок) — середні й нижні. Удари в стрибку блокуються лише стоячи, підсічка — лише сидячи.
  <strong>Спецзахват (${isPad ? renderXboxPillsHtml('LB') : 'U / Xbox LB'})</strong> — підійдіть упритул і натисніть, щоб запустити скриптовану MK-сцену захвату (пробиває стоячий блок; сидячий блок — промах).
  <strong>ЗАРЯД (5 сегментів):</strong> за <strong>2</strong> сегменти — <strong>EX</strong> (спецприйом + дві кнопки атаки) або <strong>Drive-прорив (${isPad ? renderXboxPillsHtml('X + A') : 'P+K'})</strong> із бронею, що трощить будь-який блок; за повні <strong>5</strong> — <strong>Ультра-атака (${isPad ? renderXboxPillsHtml('A + B') : 'K+H'})</strong> на 26% шкоди.
  Ривок / біг — двічі швидко → або ← (утримуйте для тривалого бігу). Звичайний кидок — впритул ${fmt(isPad ? '→ + B' : '→ + H')}. Після влучання кнопки з’єднуються в ланцюжки, а ланцюжок можна завершити спецприйомом.
  <strong>Фаталіті</strong> — одне натискання з будь-якої відстані (${isPad ? renderXboxPillsHtml('B / A / X') : 'L / H / J; на Xbox — B / A / X'}).</p>
  <p>Підійдіть до підсвіченого об’єкта на арені й натисніть ${isPad ? renderXboxPillsHtml('RB або View') : 'E, Page Down чи Xbox RB / View'}. Кожен об’єкт можна використати один раз за раунд (на екрані вибору ${isPad ? renderXboxPillsHtml('RB') : 'E / RB'} перемикає арену).</p>
  <p><strong>4 унікальні герої:</strong> Супермен, Хенкок, Супергьорл і Мері Ембрі мають власні наземні й повітряні прийоми, характеристики, спецзахвати, Ультра-атаки та по 3 фаталіті.</p><div class="cols">`;
  CHARS.forEach((C, ci) => {
    h += `<div><h3 style="color:${UI_COLORS[ci][0]}">${C.name} — ${C.title}</h3><div class="table-wrap"><table><tr><th>Спецприйом</th><th>Ввід${isPad ? ' (Xbox)' : ''}</th></tr>`;
    for (const sp of C.specials) {
      const m = C.moves[sp.mv];
      h += `<tr><td>${m.n}</td><td class="k">${fmt(formatSpecialInput(sp, motionText, isPad))}</td></tr>`;
    }
    h += `<tr><td>Аперкот (підкидає)</td><td class="k">${fmt(isPad ? '↓ + B' : '↓ + H')}</td></tr><tr><td>Підсічка (нижній)</td><td class="k">${fmt(isPad ? '↓ + A' : '↓ + K')}</td></tr>`;
    const finKeys = isPad ? ['B', 'A', 'X'] : ['L', 'H', 'J'];
    FINISHERS[ci].forEach((fin, i) => { h += `<tr><td>Фаталіті «${fin.name}»</td><td class="k">${fmt(finKeys[i])}</td></tr>`; });
    h += '</table></div>';
    h += `<div class="table-wrap"><table><tr><th>Комбінація</th><th>Ввід${isPad ? ' (Xbox)' : ''}</th><th>Удари</th></tr>`;
    for (const c of COMBOS[ci]) h += `<tr><td>${c.name}</td><td class="k">${fmt(formatNotation(c.notation, isPad))}</td><td>${c.hits}</td></tr>`;
    h += `</table></div></div>`;
  });
  h += `</div><p class="small">Стрілки вказано для героя, що дивиться праворуч; якщо герой дивиться ліворуч — напрямки дзеркальні.</p>`;
  $('movesBody').innerHTML = h;
}

// ---------- ігровий цикл ----------
function metaFor() {
  const isPad = app.inputDevice === 'pad';
  const m = { mode: app.mode, me: -1, waiting: false, ping: null, inputDevice: app.inputDevice, reducedFx: app.reducedFx, paused: app.paused };
  if (app.mode === 'cpu') {
    m.labels = ['ВИ', 'КОМП’ЮТЕР'];
    m.hint = isPad ? '◄ ► / Стік — вибір героя · A / X — підтвердити' : 'A / D — вибір героя · J — підтвердити';
    m.me = 0;
    m.rematchHint = isPad ? 'A / X — реванш · Menu — меню' : 'J — реванш · Esc — меню';
  } else if (app.mode === 'local') {
    m.labels = ['ГРАВЕЦЬ 1', 'ГРАВЕЦЬ 2'];
    m.hint = isPad ? '◄ ► / Стік — герой · A / X — підтвердити' : 'Гравець 1: A / D і F · Гравець 2: ← / → і Num1 (або кома)';
    m.rematchHint = isPad ? 'A / X — реванш · Menu — меню' : 'Удар рукою — реванш · Esc — меню';
  } else if (app.mode === 'training') {
    m.labels = ['ВИ (ТРЕНАЖЕР)', 'МАНЕКЕН'];
    m.hint = isPad ? '◄ ► — герой · RB — арена · A / X — старт' : 'A / D — герой · E — арена · J — старт';
    m.rematchHint = isPad ? 'A / X — ще раз · Menu — меню' : 'J або Backspace — заново · Esc — меню';
    m.me = 0;
    m.showBoxes = app.trainingCfg.showBoxes;
    m.showHistory = app.trainingCfg.showHistory;
    m.inputHistory = app.inputHistory;
  } else if (app.mode === 'online' && app.net) {
    m.me = app.net.me; m.labels = app.net.me === 0 ? ['ВИ', 'СУПЕРНИК'] : ['СУПЕРНИК', 'ВИ'];
    m.hint = isPad ? '◄ ► / Стік — вибір героя · A / X — підтвердити' : 'A / D — вибір героя · J — підтвердити';
    m.rematchHint = isPad ? 'A / X — реванш · Menu — вийти' : 'J — реванш · Esc — вийти';
    m.score = app.net.score; m.total = app.onlineTotal; m.scorePending = app.scorePending;
    m.ping = app.net.ping; m.waiting = app.net.ls && app.net.ls.stall > 45;
  } else { m.labels = ['КОМП’ЮТЕР', 'КОМП’ЮТЕР']; m.rematchHint = ' '; } // демо за меню: без підказки про реванш
  return m;
}

function trainingDummyBits(S) {
  if (!S.F || S.ph !== 'fight') return 0;
  const dummy = S.F[1], p1 = S.F[0];
  switch (app.trainingCfg.dummy) {
    case 'block_stand': return BTN.B;
    case 'block_crouch': return BTN.D | BTN.B;
    case 'auto_block': {
      const hitOnce = dummy.cHits > 0 || dummy.st === 'hit' || dummy.st === 'air_hit' || dummy.st === 'bstun';
      if (!hitOnce) return 0;
      const isLow = p1.st === 'atk' && CHARS[p1.ch].moves[p1.mv]?.lvl === 'l';
      return isLow ? (BTN.D | BTN.B) : BTN.B;
    }
    case 'jump': return dummy.air ? 0 : BTN.U;
    default: return 0;
  }
}

function recordInputHistory(S, mask) {
  if (app.mode !== 'training' || S.ph !== 'fight') return;
  const dirCode = (mask & (BTN.U | BTN.D | BTN.L | BTN.R));
  const actCode = (mask & (BTN.P | BTN.K | BTN.H | BTN.GRAB | BTN.B | BTN.USE));
  if (!dirCode && !actCode) { lastHistKey = ''; return; }
  const dirMap = {
    1: '↑', 2: '↓', 4: '←', 8: '→', 9: '↗', 5: '↖', 10: '↘', 6: '↙',
  };
  const dir = dirMap[dirCode] || '';
  const { text: act, color } = formatHistoryAction(actCode, BTN, app.inputDevice === 'pad');
  const key = `${dir}|${act}`;
  if (key === lastHistKey && app.inputHistory.length) {
    app.inputHistory[0].frames++;
  } else {
    lastHistKey = key;
    app.inputHistory.unshift({ dir, act, color, frames: 1 });
    if (app.inputHistory.length > 10) app.inputHistory.length = 10;
  }
}

function tick() {
  if (app.paused) return;
  const S = app.S;
  const touchInput = touchPad.sample(S.ph);
  if (app.mode === 'online') {
    const ls = app.net?.ls;
    if (ls) {
      const before = ls.localF;
      // Коли меню паузи відкрито поверх онлайну — не надсилаємо клавіш
      const localMask = $('pause')?.classList.contains('hidden') ? (keyBits(KEYS.solo) | padBits(0, S.ph) | touchInput) : 0;
      ls.tick(localMask);
      if (ls.localF !== before) taps.clear();
    }
    return;
  }
  let a, b;
  const prevPh = S.ph;
  if (app.mode === 'demo') { a = app.ai[0](S); b = app.ai[1](S); if (S.ph === 'matchEnd' && S.pt > 240) { startDemo(); return; } }
  else if (app.mode === 'cpu') { a = keyBits(KEYS.solo) | padBits(0, S.ph) | touchInput; b = app.ai[1](S); }
  else if (app.mode === 'training') {
    a = keyBits(KEYS.solo) | padBits(0, S.ph) | touchInput;
    b = trainingDummyBits(S);
    recordInputHistory(S, a);
  } else { a = keyBits(KEYS.p1) | padBits(0, S.ph) | touchInput; b = keyBits(KEYS.p2) | padBits(1, S.ph); }
  taps.clear();
  step(S, a, b);
  if (S.ph !== prevPh && app.mode === 'training') syncPracticeBar();
  renderer.handleEvents(S);
  if (app.sound) playEvents(S, CHARS);
}

// Просуває симуляцію на стільки тіків по 1/60 с, скільки минуло реального часу.
function pump(now) {
  let dt = now - app.last; app.last = now;
  if (dt > 250) dt = 250; // довга пауза — не намагаємося «наздогнати» хвилини
  app.acc += dt;
  let n = 0;
  while (app.acc >= TICK - 1 && n < 5) { tick(); app.acc -= TICK; n++; }
  if (n === 5) app.acc = 0;
  return n;
}

const DEBUG_MODE = new URLSearchParams(location.search).has('debug');
let debugEl = null;
function formatMask(mask) {
  const tags = [];
  if (mask & BTN.U) tags.push('U');
  if (mask & BTN.D) tags.push('D');
  if (mask & BTN.L) tags.push('L');
  if (mask & BTN.R) tags.push('R');
  if (mask & BTN.P) tags.push('P');
  if (mask & BTN.K) tags.push('K');
  if (mask & BTN.H) tags.push('H');
  if (mask & BTN.B) tags.push('BLK');
  if (mask & BTN.GRAB) tags.push('GRAB');
  if (mask & BTN.USE) tags.push('USE');
  return tags.length ? tags.join('+') : '—';
}
function updateDebugOverlay() {
  if (!DEBUG_MODE) return;
  if (!debugEl) {
    debugEl = document.createElement('pre');
    debugEl.id = 'debugPadHud';
    debugEl.style.cssText = 'position:fixed;left:12px;top:12px;z-index:9998;margin:0;padding:8px 11px;border-radius:10px;background:rgba(8,12,20,0.84);border:1px solid rgba(0,229,255,0.45);color:#cfefff;font:600 12px/1.35 ui-monospace,Consolas,monospace;pointer-events:none;white-space:pre-wrap;max-width:460px;';
    document.body.appendChild(debugEl);
  }
  const pads = getConnectedPads();
  const S = app.S;
  const f0 = S?.F?.[0];
  const lines = [
    `DEBUG · mode=${app.mode} ph=${S?.ph || '-'} dev=${app.inputDevice}` +
      (f0 ? ` · P1 st=${f0.st} run=${!!f0.running} x=${Math.round(f0.x)}` : ''),
  ];
  if (!pads.length) {
    lines.push('PAD: не знайдено (натисніть будь-яку кнопку на геймпаді)');
  } else {
    for (let i = 0; i < pads.length; i++) {
      const gp = pads[i];
      const btns = [];
      for (let b = 0; b < gp.buttons.length; b++) {
        const o = gp.buttons[b];
        if (o && (o.pressed || o.value > 0.15)) btns.push(`B${b}:${o.value.toFixed(1)}`);
      }
      const axes = gp.axes.map((v, k) => `${k}:${v.toFixed(2)}`).join(' ');
      const mask = padBits(i, S?.ph || 'fight');
      lines.push(`PAD[${i}] slot=${gp.index} map="${gp.mapping || 'non-std'}"`);
      lines.push(`  id: ${gp.id}`);
      lines.push(`  btns: ${btns.length ? btns.join(' ') : '—'}`);
      lines.push(`  axes: ${axes || '—'}`);
      lines.push(`  game: ${formatMask(mask)} (0x${mask.toString(16)})`);
    }
  }
  debugEl.textContent = lines.join('\n');
}

function frame(now) {
  requestAnimationFrame(frame);
  pollGamepadSystem();
  const n = pump(now);
  // Малюємо лише коли минув хоча б один тік 60 Гц: на моніторах 120/144 Гц анімації й банери не прискорюються.
  if (n > 0) renderer.draw(app.S, metaFor(), n);
  if (DEBUG_MODE) updateDebugOverlay();
}

// У прихованій вкладці браузер зупиняє requestAnimationFrame і гальмує звичайні таймери,
// а таймери Web Worker — ні. Тому онлайн-матч у фоні «тікає» від воркера, щоб суперник не зависав.
try {
  const src = 'setInterval(() => postMessage(0), 16);';
  const bg = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  bg.onmessage = () => { if (document.hidden && app.mode === 'online') pump(performance.now()); };
} catch { /* без воркера гра працює, лише стає на паузу у фоновій вкладці */ }

// ---------- події інтерфейсу ----------
window.addEventListener('keydown', (e) => {
  const typing = e.target instanceof HTMLInputElement;
  if (e.code === 'Escape') {
    setInputDevice('kbd');
    const pauseOpen = !$('pause')?.classList.contains('hidden');
    const movesOpen = !$('moves')?.classList.contains('hidden');
    if (pauseOpen) resumeGame();
    else if (movesOpen && movesReturnTo === 'pause') openPause();
    else if (app.mode !== 'demo') openPause();
    else if ($('menu').classList.contains('hidden')) toMenu();
    e.preventDefault();
    return;
  }
  if (app.mode === 'training' && e.code === 'Backspace' && !typing && $('menu').classList.contains('hidden')) {
    resetTraining(app.S, app.trainingCfg.fatality);
    app.inputHistory = []; lastHistKey = ''; renderer.reset();
    e.preventDefault(); return;
  }
  if (typing) { if (e.code === 'Enter') doJoin(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return; // не перехоплюємо Ctrl+R тощо
  if (GAME_CODES.has(e.code)) { setInputDevice('kbd'); down.add(e.code);
    if (app.mode !== 'demo') {
      initAudio(); startMusic(app.S?.arena ?? 0);
      if (!e.repeat) taps.add(e.code);
      e.preventDefault();
    } }
});
window.addEventListener('keyup', (e) => down.delete(e.code));
window.addEventListener('blur', clearKeys);
document.addEventListener('visibilitychange', () => { if (document.hidden) clearKeys(); });

document.addEventListener('pointerenter', (e) => {
  const b = e.target.closest?.('.overlay button:not(.link)');
  if (b && audioStatus().ready) sfx('ui');
}, true);

document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  initAudio(); startMusic(app.S?.arena ?? 0);
  const act = b.dataset.act;
  const prac = b.dataset.prac;
  if (prac && app.mode === 'training') {
    const c = app.trainingCfg;
    if (prac === 'dummy') c.dummy = DUMMY_MODES[(DUMMY_MODES.indexOf(c.dummy) + 1) % DUMMY_MODES.length];
    else if (prac === 'opp') {
      app.S.sel[1].c = (app.S.sel[1].c + 1) % ROSTER.length;
      resetTraining(app.S, c.fatality); renderer.reset();
    } else if (prac === 'meter') {
      c.regenMeter = !c.regenMeter;
      if (app.S.training) {
        app.S.training.regenMeter = c.regenMeter;
        if (app.S.F) app.S.F.forEach((f) => { f.meter = c.regenMeter ? 500 : 0; });
      }
    } else if (prac === 'boxes') c.showBoxes = !c.showBoxes;
    else if (prac === 'hist') c.showHistory = !c.showHistory;
    else if (prac === 'fatality') {
      c.fatality = !c.fatality;
      resetTraining(app.S, c.fatality); renderer.reset();
    } else if (prac === 'reset') {
      resetTraining(app.S, c.fatality); app.inputHistory = []; lastHistKey = ''; renderer.reset();
    }
    syncPracticeBar();
    $('game').focus();
    return;
  }
  const layoutSwitch = b.dataset.movesLayout;
  if (layoutSwitch === 'pad' || layoutSwitch === 'kbd') {
    sfx('ui');
    buildMoves(layoutSwitch);
    return;
  }
  const confirmBtn = act === 'cpu' || act === 'local' || act === 'training' || act === 'host' || act === 'join' || act === 'moves' || b.id === 'joinGo';
  sfx(confirmBtn ? 'ok' : 'ui');
  switch (act) {
    case 'cpu': startLocal('cpu'); break;
    case 'local': startLocal('local'); break;
    case 'training': startLocal('training'); break;
    case 'host': hostRoom(); break;
    case 'join': joinRoom(''); break;
    case 'moves': movesReturnTo = 'menu'; buildMoves(); show('moves'); break;
    case 'movesFromPause': movesReturnTo = 'pause'; buildMoves(); show('moves'); break;
    case 'movesBack': if (movesReturnTo === 'pause') openPause(); else toMenu(); break;
    case 'resume': resumeGame(); break;
    case 'quitAsk': $('quitConfirm')?.classList.remove('hidden'); $('quitConfirm')?.querySelector('button')?.focus(); break;
    case 'quitCancel': $('quitConfirm')?.classList.add('hidden'); break;
    case 'quitYes': toMenu(); break;
    case 'back': toMenu(); break;
    default: break;
  }
  if (b.id === 'joinGo') doJoin();
  if (b.id === 'loadRetry') { renderer.retryFailedLoads(); syncLoadingOverlay(); }
  if (b.id === 'mute' || b.id === 'mutePause') { setMuted(!isMuted()); syncSettingsUI();
syncPadPresence(); saveSettings(); }
  if (b.id === 'fxToggle' || b.id === 'fxTogglePause') { app.reducedFx = !app.reducedFx; syncSettingsUI();
syncPadPresence(); saveSettings(); }
  if (b.id === 'aiSkill') { app.aiLevelIdx = (app.aiLevelIdx + 1) % AI_LEVELS.length; syncSettingsUI();
syncPadPresence(); saveSettings(); }
  if (b.id === 'touchSize') { app.touchScale = TP_SIZES[(TP_SIZES.indexOf(app.touchScale) + 1) % TP_SIZES.length]; syncSettingsUI();
syncPadPresence(); saveSettings(); }
  if (b.id === 'touchAlpha') { app.touchOpacity = TP_ALPHAS[(TP_ALPHAS.indexOf(app.touchOpacity) + 1) % TP_ALPHAS.length]; syncSettingsUI();
syncPadPresence(); saveSettings(); }
  if (b.id === 'touchToggle') {
    const order = ['auto', 'on', 'off'];
    app.touchCfg = order[(order.indexOf(app.touchCfg) + 1) % order.length];
    syncTouchPad(); saveSettings();
  }
  if (b.id === 'rotateDismiss') { app.rotateDismissed = true; syncTouchPad(); }
  if (b.id === 'fsBtn') {
    document.documentElement.requestFullscreen?.().catch(() => {});
    screen.orientation?.lock?.('landscape').catch(() => {});
    app.rotateDismissed = true;
    syncTouchPad();
  }
  if (b.id === 'copyLink') {
    const url = $('roomLink').textContent;
    const fallbackCopy = () => {
      try {
        const range = document.createRange();
        range.selectNodeContents($('roomLink'));
        const sel = window.getSelection();
        sel.removeAllRanges(); sel.addRange(range);
        const ok = document.execCommand?.('copy');
        b.textContent = ok ? 'скопійовано' : 'виділено (Ctrl+C)';
      } catch {
        b.textContent = 'скопіюйте вручну';
      }
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(() => { b.textContent = 'скопійовано'; }, fallbackCopy);
    else fallbackCopy();
  }
});

document.addEventListener('input', (e) => {
  const id = e.target?.id;
  if (id === 'volBgm') { setVolumes({ bgm: Number(e.target.value) / 100 }); saveSettings(); }
  else if (id === 'volVoice') { setVolumes({ voice: Number(e.target.value) / 100 }); saveSettings(); }
  else if (id === 'volSfx') { setVolumes({ sfx: Number(e.target.value) / 100 }); saveSettings(); }
});

syncSettingsUI();
syncPadPresence();

window.addEventListener('touchstart', () => {
  if (!app.touchSeen) { app.touchSeen = true; syncTouchPad(); }
}, { passive: true, once: true });
window.addEventListener('resize', syncTouchPad);

startDemo();
refreshScore();
setInterval(() => {
  if (!$('menu').classList.contains('hidden') && !document.hidden) refreshScore();
}, 10000);
show('menu');
const room = new URLSearchParams(location.search).get('room');
if (room && /^[A-Za-z0-9]{5}$/.test(room)) joinRoom(room.toUpperCase());
requestAnimationFrame(frame);
