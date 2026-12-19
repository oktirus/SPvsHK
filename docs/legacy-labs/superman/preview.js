import { BTN, newSession, step } from '../../js/sim/core.js';
import { fighterPose } from '../../js/render/rig.js';
import { PixBuf, SPR_OX, SPR_OY } from '../../js/render/pixel.js';
import { drawSuperman, loadSuperman } from '../../js/render/superman.js';

const { U, D, L, R, P, K, B } = BTN;
const sequences = {
  idle: [[0, 90]],
  walk: [[0, 10], [R, 68], [0, 18]],
  jab: [[0, 16], [P, 1], [0, 32], [P, 1], [0, 32]],
  kick: [[0, 16], [K, 1], [0, 53]],
  jump: [[0, 10], [U, 1], [0, 64]],
  flight: [[0, 10], [L, 2], [0, 2], [R, 2], [R | K, 1], [0, 62]],
  beam: [[0, 10], [D, 2], [D | R, 2], [R | P, 1], [0, 59]],
  block: [[0, 12], [B, 25], [D | B, 25], [0, 14]],
};

function record(sequence) {
  const state = newSession();
  step(state, 0, 0);
  step(state, P, P);
  while (state.ph !== 'fight') step(state, 0, 0);
  state.F[0].x = 200;
  state.F[1].x = 460;
  const frames = [];
  for (const [input, duration] of sequence) {
    for (let i = 0; i < duration; i++) {
      step(state, input, 0);
      const fighter = { ...state.F[0] };
      frames.push({ fighter, pose: fighterPose(fighter, frames.length) });
    }
  }
  return frames;
}

const clips = Object.fromEntries(Object.entries(sequences).map(([id, seq]) => [id, record(seq)]));
const $ = id => document.getElementById(id);
const action = $('action'), toggle = $('toggle'), slow = $('slow'), checker = $('checker'), slider = $('frame');
const status = $('status');
const models = ['ideogram', 'qwen'];
const WIDTH = 432, HEIGHT = 322, FLOOR = 275, ZOOM = 1.06;
const buf = new PixBuf();
const sprite = document.createElement('canvas');
sprite.width = buf.w;
sprite.height = buf.h;
const pixels = sprite.getContext('2d');
const image = pixels.createImageData(buf.w, buf.h);

function background(ctx, scroll) {
  ctx.fillStyle = '#283748';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  if (checker.checked) {
    ctx.fillStyle = '#506075';
    for (let y = 0; y < HEIGHT; y += 16) {
      for (let x = y % 32; x < WIDTH; x += 32) ctx.fillRect(x, y, 16, 16);
    }
  } else {
    ctx.fillStyle = '#1a2431';
    ctx.fillRect(0, FLOOR, WIDTH, HEIGHT - FLOOR);
    ctx.fillStyle = '#66798e';
    ctx.fillRect(0, FLOOR, WIDTH, 2);
    for (let x = 8 - scroll % 42; x < WIDTH; x += 42) ctx.fillRect(x, FLOOR + 15, 13, 2);
  }
}

let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
let start = performance.now(), index = 0;

function syncToggle() {
  toggle.textContent = paused ? 'Відтворити' : 'Пауза';
}

function init(atlases) {
  const contexts = models.map(id => $(id).getContext('2d'));
  const speed = () => slow.checked ? 30 : 60;
  function tick(now) {
    const clip = clips[action.value];
    const next = paused ? index : Math.floor((now - start) * speed() / 1000) % clip.length;
    if (next !== index || dirty) {
      dirty = false;
      index = next;
      slider.value = index;
      status.textContent = `Кадр ${index + 1} / ${clip.length}`;
      const { fighter, pose } = clip[index];
      const worldX = fighter.x - 200;
      const x = Math.round(WIDTH / 2 - 38 + Math.min(64, worldX * .55));
      const y = Math.round(FLOOR - fighter.y * 1.7);
      for (const [i, ctx] of contexts.entries()) {
        background(ctx, Math.round(worldX * 3));
        buf.clear();
        drawSuperman(buf, atlases[i], fighter, pose, index, false);
        image.data.set(buf.d);
        pixels.putImageData(image, 0, 0);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sprite, Math.round(x - SPR_OX * ZOOM), Math.round(y - SPR_OY * ZOOM), buf.w * ZOOM, buf.h * ZOOM);
      }
    }
    requestAnimationFrame(tick);
  }

  let dirty = true;
  function resumeFromFrame() { start = performance.now() - index * 1000 / speed(); }
  action.addEventListener('change', () => {
    index = 0;
    slider.max = clips[action.value].length - 1;
    resumeFromFrame();
    dirty = true;
  });
  toggle.addEventListener('click', () => {
    paused = !paused;
    resumeFromFrame();
    syncToggle();
  });
  slow.addEventListener('change', resumeFromFrame);
  checker.addEventListener('change', () => { dirty = true; });
  slider.addEventListener('input', () => {
    paused = true;
    index = Number(slider.value);
    syncToggle();
    dirty = true;
  });
  slider.max = clips[action.value].length - 1;
  for (const control of [action, toggle, slow, checker, slider]) control.disabled = false;
  status.setAttribute('aria-live', 'off');
  syncToggle();
  resumeFromFrame();
  requestAnimationFrame(tick);
}

Promise.all(models.map(loadSuperman)).then(init).catch(err => {
  status.textContent = 'Не вдалося завантажити спрайти.';
  console.error(err);
});
