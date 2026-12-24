import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { MARY_LIMBS } from '../public/js/render/mary-embrey-atlas.js';

test('Усі координати MARY_LIMBS реально лежать на непрозорих пікселях mary-embrey-hd.webp', () => {
  const payload = JSON.stringify({ limbs: MARY_LIMBS });
  const py = `
import json, sys
from pathlib import Path
from PIL import Image

data = json.loads(sys.stdin.read())
im0 = Image.open(r'public/sprites/mary-embrey-hd.webp').convert('RGBA')
im1 = Image.open(r'public/sprites/mary-embrey-hd-ext.webp').convert('RGBA')
pages = [im0, im1]
meta = json.loads(Path(r'public/sprites/mary-embrey-hd.json').read_text(encoding='utf-8'))
by_idx = {p['index']: p for p in meta['poses'].values()}
CELL = 432
errors = []

for k, pt in data['limbs'].items():
    idx = int(k)
    p = by_idx[idx]
    apx, apy = p['anchor']
    px = round(apx + pt[0] * 6.0)
    py = round(apy - pt[1] * 6.0)
    if not (0 <= px < CELL and 0 <= py < CELL):
        errors.append(f'#{idx} out of cell: ({px},{py})')
        continue
    im = pages[p.get('page', 0)]
    a = im.getpixel((p['col']*CELL + px, p['row']*CELL + py))[3]
    if a < 100:
        errors.append(f'#{idx} transparent pixel ({px},{py}) alpha={a}')

if errors:
    print('\\n'.join(errors))
    sys.exit(1)
print(f'OK {len(data["limbs"])} limbs')
`;
  const res = spawnSync('python', ['-c', py], { input: payload, encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr || res.stdout);
});
