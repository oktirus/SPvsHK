import { BTN, newSession, step } from '../../js/sim/core.js';
import { BODY, solve } from '../../js/render/rig.js';
import { stagePose, stagePositions } from '../../js/render/motion.js';
import { drawChar } from '../../js/render/characters.js';
import { DETAIL, PixBuf, SPR_OX, SPR_OY } from '../../js/render/pixel.js';
import { drawHancockPrototype } from './model.js';

const clipNames = { idle: 'Стійка', walk: 'Хода', jab: 'Джеб' };
const clipLength = { idle: 96, walk: 120, jab: 100 };
const WIDTH = 600, HEIGHT = 410, FLOOR = 356, ZOOM = 5.45;
const compareDetails = new URLSearchParams(location.search).get('compare') === 'details';

function createClip(action) {
  const session = newSession();
  step(session, 0, 0);
  step(session, BTN.R, BTN.L);
  step(session, BTN.P, BTN.P);
  while (session.ph === 'select' || session.ph === 'intro') step(session, 0, 0);
  const [fighter, rival] = session.F;
  fighter.x = action === 'jab' ? 260 : 210;
  rival.x = action === 'jab' ? 288 : 505;
  const origin = fighter.x;
  let previous, contact;
  const frames = [];
  for (let i = 0; i < clipLength[action]; i++) {
    const input = action === 'walk' && i >= 14 && i < 103 ? BTN.R
      : action === 'jab' && (i === 22 || i === 65) ? BTN.P : 0;
    step(session, input, 0);
    const [x, otherX] = stagePositions(session.F);
    previous = stagePose(fighter, rival, x, Math.abs(otherX - x), i, previous);
    if (session.ev.some(event => event.e === 'hit')) contact = i;
    frames.push({
      fighter: { ...fighter }, joints: solve(previous.pose, BODY[1]), x: fighter.x - origin,
      floor: (fighter.x - origin) * ZOOM, contact: contact != null && i - contact < 4,
      target: (otherX - x) * ZOOM, time: i,
    });
  }
  return frames;
}
const clips = Object.fromEntries(Object.keys(clipNames).map(action => [action, createClip(action)]));

const background = document.createElement('canvas');
background.width = WIDTH;
background.height = HEIGHT;
const wallpaper = background.getContext('2d');
const ambient = wallpaper.createLinearGradient(0, 0, 0, FLOOR);
ambient.addColorStop(0, '#292530');
ambient.addColorStop(1, '#5b4a54');
wallpaper.fillStyle = ambient;
wallpaper.fillRect(0, 0, WIDTH, HEIGHT);
for (const [x, y, w, steps] of [[24,140,118,5], [448,98,98,7]]) {
  wallpaper.fillStyle = '#c2a19618';
  wallpaper.fillRect(x, y, w, 3);
  wallpaper.fillRect(x, y + 3, 3, 150);
  wallpaper.fillStyle = '#17141a24';
  for (let i = 0; i < steps; i++) wallpaper.fillRect(x + 6, y + 15 + 15 * i, w - 15, 3);
}
wallpaper.fillStyle = '#2a242c';
wallpaper.fillRect(0, FLOOR, WIDTH, HEIGHT - FLOOR);
wallpaper.fillStyle = '#a584866e';
wallpaper.fillRect(0, FLOOR, WIDTH, 2);
wallpaper.fillStyle = '#19161e';
wallpaper.fillRect(0, FLOOR + 33, WIDTH, 3);

const sprite = new PixBuf();
const stamp = document.createElement('canvas');
stamp.width = sprite.w;
stamp.height = sprite.h;
const stampContext = stamp.getContext('2d');
const pixels = stampContext.createImageData(stamp.width, stamp.height);
const panels = [document.querySelector('#original'), document.querySelector('#prototype')];
const filePanel = document.createElement('canvas');
filePanel.width = WIDTH;
filePanel.height = HEIGHT;

function drawPanel(panel, frame, usePrototype, silhouette = false) {
  const g = panel.getContext('2d');
  const x = Math.round(264 + Math.min(28, frame.x / 4)), y = FLOOR;
  g.drawImage(background, 0, 0);
  g.fillStyle = '#57434a';
  const scroll = frame.floor - (x - 264);
  for (let mark = -36 - (scroll % 112); mark < WIDTH; mark += 112) {
    g.fillRect(Math.round(mark), y + 11, 68, 2);
    g.fillRect(Math.round(mark + 9), y + 14, 32, 1);
  }
  g.fillStyle = '#1b151d89';
  g.fillRect(x - 70, y, 152, 6);
  g.fillRect(x - 52, y + 6, 114, 4);

  sprite.clear();
  if (usePrototype && !compareDetails) drawHancockPrototype(sprite, frame.joints, frame.fighter);
  else drawChar(sprite, 1, frame.joints, false, frame.time, frame.fighter, usePrototype);
  if (silhouette) sprite.silhouette([230, 219, 207]);
  pixels.data.set(sprite.d);
  stampContext.putImageData(pixels, 0, 0);
  const scale = ZOOM / DETAIL;
  g.imageSmoothingEnabled = false;
  g.drawImage(stamp, Math.round(x - SPR_OX * scale), Math.round(y - SPR_OY * scale), stamp.width * scale, stamp.height * scale);
  if (frame.contact) {
    const contactX = Math.round(x + frame.target - 4 * ZOOM);
    const contactY = Math.round(y - 44 * ZOOM);
    g.fillStyle = '#edc68f';
    g.fillRect(contactX, contactY - 9, 2, 18);
    g.fillRect(contactX - 8, contactY, 18, 2);
  }
}

let action = 'idle', position = 0, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let speed = 1, before = performance.now();
const dial = document.querySelector('#frame');
const counter = document.querySelector('#frameNumber');
const playButton = document.querySelector('#play');

if (compareDetails) {
  document.querySelector('header p').textContent = 'Перший Хенкок до й після правок голови, плеча та рукава';
  document.querySelector('[data-action=walk]').hidden = true;
  panels[1].setAttribute('aria-label', 'Перший Хенкок з оновленими деталями');
  panels[1].nextElementSibling.textContent = 'Після правок';
}

function preview() {
  const i = Math.floor(position), frames = clips[action];
  for (const [variant, panel] of panels.entries()) drawPanel(panel, frames[i], variant === 1);
  dial.value = i;
  counter.value = `${i + 1}/${frames.length}`;
}

document.querySelectorAll('[data-action]').forEach(button => button.addEventListener('click', () => {
  action = button.dataset.action;
  position = 0;
  dial.max = clips[action].length - 1;
  document.querySelectorAll('[data-action]').forEach(item => item.setAttribute('aria-pressed', item === button));
  preview();
}));
function updatePlayback() { playButton.textContent = playing ? 'Пауза' : 'Відтворити'; }
playButton.addEventListener('click', () => { playing = !playing; updatePlayback(); });
document.querySelector('#slow').addEventListener('click', event => {
  speed = speed === 1 ? .25 : 1;
  event.currentTarget.setAttribute('aria-pressed', speed !== 1);
});
dial.addEventListener('input', () => {
  playing = false;
  updatePlayback();
  position = Number(dial.value);
  preview();
});
function loop(now) {
  if (playing) {
    const priorFrame = Math.floor(position);
    position = (position + Math.min(40, now - before) * .06 * speed) % clips[action].length;
    if (Math.floor(position) !== priorFrame) preview();
  }
  before = now;
  requestAnimationFrame(loop);
}
updatePlayback();
preview();
requestAnimationFrame(loop);

// Той самий Canvas використовується для контрольних кадрів і відеопорівняння.
export function drawComparison(canvas, action, frameNumber, silhouette = false) {
  canvas.width = 1280; canvas.height = 630;
  const g = canvas.getContext('2d');
  g.fillStyle = '#151218'; g.fillRect(0, 0, 1280, 630);
  g.fillStyle = '#edc68f'; g.font = '700 26px Segoe UI';
  g.fillText('ХЕНКОК / ПОРІВНЯННЯ МОДЕЛЕЙ', 32, 54);
  g.fillStyle = '#f4efe5'; g.font = '700 39px Segoe UI';
  g.fillText(clipNames[action], 32, 109);
  const frame = clips[action][frameNumber];
  const names = ['Перший варіант', compareDetails ? 'Після правок' : 'Новий прототип'];
  for (const [i, name] of names.entries()) {
    const x = 32 + i * 616;
    drawPanel(filePanel, frame, i === 1, silhouette);
    g.drawImage(filePanel, x, 137);
    g.fillStyle = i ? '#edc68f' : '#f4efe5'; g.font = '600 24px Segoe UI';
    g.fillText(name, x + 1, 586);
  }
}

export function clipDetails() {
  return Object.fromEntries(Object.entries(clips).map(([key, frames]) => [key, {
    length: frames.length,
    states: [...new Set(frames.map(frame => frame.fighter.st))],
    contacts: frames.flatMap((frame, i) => frame.contact ? [i] : []),
  }]));
}
