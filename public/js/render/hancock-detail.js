import { DETAIL, SPR_OX, SPR_OY, hex, mix } from './pixel.js';

// Форма й реакція матеріалу на світло окремі, як у pixelcore.
// Контур і координати суглобів надходять із наявного рендера.
const LIGHT = [-.43, .65, .63];
const LEATHER = { ambient: .29, diffuse: .51, shine: .14, gloss: 13 };
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const materials = new WeakMap();

function leatherTones(ramp) {
  if (!materials.has(ramp)) {
    materials.set(ramp, [ramp[0], ramp[1], mix(ramp[2], ramp[3], .2), mix(ramp[2], ramp[3], .67),
      mix(ramp[3], ramp[4], .20)]);
  }
  return materials.get(ramp);
}

function litPanel(buffer, origin, axis, shape, form, ramp) {
  const tones = leatherTones(ramp);
  const [ux, uy] = axis;
  const world = shape.map(([x, y]) => [origin[0] + x * uy + y * ux, origin[1] - x * ux + y * uy]);
  buffer.poly(world, (column, row) => {
    if (!buffer.d[(row * buffer.w + column) * 4 + 3]) return null;
    const dx = (column + .5 - SPR_OX) / DETAIL - origin[0];
    const dy = (SPR_OY - row - .5) / DETAIL - origin[1];
    const [across, along, front] = form(dx * uy - dy * ux, dx * ux + dy * uy);
    const nx = across * uy + along * ux, ny = -across * ux + along * uy;
    const diffuse = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + front * LIGHT[2]);
    const shine = Math.max(0, nx * -.23 + ny * .37 + front * .90) ** LEATHER.gloss;
    const intensity = LEATHER.ambient + diffuse * LEATHER.diffuse + shine * LEATHER.shine;
    const index = clamp(Math.floor(intensity * tones.length), 1, tones.length - 1);
    return tones[index];
  });
}

export function lightHancockShoulder(buffer, joint, up, ramp) {
  const cap = [[-2.95,-.68],[-2.98,1.04],[-1.53,2.54],[.68,2.81],[2.41,1.49],[2.33,.42],[.82,-.27],[-1.08,-.55]];
  litPanel(buffer, joint, up, cap, (x, y) => {
    const nx = (x + .25) / 3.38, ny = (y - .52) / 3.28;
    return [nx, ny, Math.sqrt(Math.max(.06, 1 - nx * nx - ny * ny))];
  }, ramp);
}

export function lightHancockSleeve(buffer, from, to, radius, ramp, lower = false) {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  const length = Math.hypot(dx, dy);
  if (length < .5) return;
  const end = radius * (lower ? .55 : .63);
  const shape = [[-.48*radius,1],[-.87*radius,length*.3],[-.54*radius,length*.67],[-.70*end,length*.87],
    [.64*end,length*.82],[.71*radius,length*.43],[.59*radius,length*.22],[.33*radius,1.2]];
  litPanel(buffer, from, [dx / length, dy / length], shape, (x, y) => {
    const t = clamp(y / length, 0, 1);
    const width = radius * (1 - (lower ? .36 : .25) * t);
    // Дві широкі складки змінюють нахил, тож світло не тягнеться смугою.
    const crease = .16 * Math.sin(t * Math.PI * 2.6 + x / radius);
    const nx = clamp(x / width + crease, -.98, .98);
    const ny = .19 * Math.sin(t * Math.PI * 4 - x / radius);
    return [nx, ny, Math.sqrt(Math.max(.04, 1 - nx * nx - ny * ny))];
  }, ramp);
}

// Construct: авторські вікна в координатах голови, один знак на клітинку.
// Кластери задають оправу, дві площини лінзи та нерівний край щетини.
const LENS = [
  '.........KKKVKK.',
  '....KKKKKKVLMMKK',
  'KKKKVVKVLLMMDKKK',
  '.....KKVMDDDK.K.',
  '......KDDDDK....',
  '.......KKKK.....',
];
const BEARD = [
  '.....ss...',
  '..ss.s....',
  '..s..s.s..',
  '...sss.s..',
  '....ss....',
];
const CHEEK = [
  '..pp...',
  '.pphh..',
  '..pph..',
  '...p...',
];
const GLASS = {
  K: hex('#110f18'),
  V: hex('#333a47'),
  D: hex('#202330'),
  M: hex('#617184'),
  L: hex('#a4a6a0'),
};

function detailWindow(pen, rows, palette, left, top, size) {
  for (const [row, pixels] of rows.entries()) {
    for (let column = 0; column < pixels.length;) {
      const key = pixels[column], start = column++;
      while (pixels[column] === key) column++;
      if (!palette[key]) continue;
      const x = left + start * size, xEnd = left + column * size, y = top - row * size;
      pen(palette[key], x,y, xEnd,y, xEnd,y-size, x,y-size);
    }
  }
}

export function constructHancockFace(buffer, pen, skin) {
  const clipped = (color, ...coords) => pen((x, y) => buffer.d[(y * buffer.w + x) * 4 + 3] ? color : null, ...coords);
  detailWindow(clipped, LENS, GLASS, -3.02, 1.67, .445);
  detailWindow(clipped, CHEEK, { p: skin[2], h: mix(skin[2], skin[3], .31) }, -.18, -.67, .38);
  detailWindow(clipped, BEARD, { s: skin[0] }, -.94, -1.36, .40);
}
