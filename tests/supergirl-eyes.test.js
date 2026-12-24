import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { SG26_EYES, SG26_MOUTH, SG26_LIMBS } from '../public/js/render/supergirl-2026-atlas.js';

// Перевірка реальних RGBA-пікселів у public/sprites/supergirl-2026-hd.webp через Pillow (Node не декодує WebP нативно).
test('Усі координати SG26_EYES (#44, #47), SG26_MOUTH (#45) та SG26_LIMBS реально лежать на зіницях/губах/непрозорих пікселях', () => {
  const webpPath = 'public/sprites/supergirl-2026-hd.webp';
  const jsonPath = 'public/sprites/supergirl-2026-hd.json';
  assert.ok(fs.existsSync(webpPath), 'supergirl-2026-hd.webp must exist');
  assert.ok(fs.existsSync(jsonPath), 'supergirl-2026-hd.json must exist');

  const payload = JSON.stringify({ eyes: SG26_EYES, mouth: SG26_MOUTH, limbs: SG26_LIMBS });
  const py = `
import json, sys
from PIL import Image
data = json.loads(sys.argv[1])
meta = json.load(open('${jsonPath}', encoding='utf-8'))
im0 = Image.open('${webpPath}').convert('RGBA')
im1 = Image.open('public/sprites/supergirl-2026-hd-ext.webp').convert('RGBA')
pages = [im0, im1]
cw, ch = meta['cell']; cols = meta['cols']
by_idx = {v['index']: v for v in meta['poses'].values()}
errs = []
def sample(idx, ux, uy):
    info = by_idx[idx]
    ax, ay = info['anchor']
    px = round(ax + ux * 6.0)
    py = round(ay - uy * 6.0)
    im = pages[info.get('page', 0)]
    c, r = info['col'], info['row']
    cell = im.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
    return px, py, cell.getpixel((px, py))
for k, e in data['eyes'].items():
    idx = int(k)
    for side in ('xL', 'xR'):
        px, py, rgba = sample(idx, e[side], e['y'])
        lum = (rgba[0] + rgba[1] + rgba[2]) / 3
        if rgba[3] < 200 or lum > 150:
            errs.append(f'eye #{idx} {side} ({px},{py}) expected opaque dark iris, got {rgba}')
for k, m in data['mouth'].items():
    idx = int(k)
    px, py, rgba = sample(idx, m['x'], m['y'])
    if rgba[3] < 200:
        errs.append(f'mouth #{idx} ({px},{py}) transparent {rgba}')
for k, pt in data['limbs'].items():
    idx = int(k)
    px, py, rgba = sample(idx, pt[0], pt[1])
    if rgba[3] < 24:
        errs.append(f'limb #{idx} ({px},{py}) transparent {rgba}')
print(json.dumps(errs))
`;
  const out = execFileSync('python', ['-c', py, payload], { encoding: 'utf-8' });
  const errs = JSON.parse(out.trim());
  assert.deepEqual(errs, [], `Supergirl anchor errors: ${errs.join('; ')}`);
});
