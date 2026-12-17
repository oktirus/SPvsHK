"""Pack the Blender clips for the Canvas renderer. Requires Pillow with WebP."""
from pathlib import Path
from hashlib import sha256
import json
import sys
from PIL import Image

directory = Path(sys.argv[2])
output = Path(sys.argv[3]) if len(sys.argv)>3 else Path(__file__).resolve().parents[1] / 'public/sprites'
output.mkdir(parents=True, exist_ok=True)
shots = json.loads(Path(sys.argv[1]).read_text())
metadata = json.loads((directory / 'sockets.json').read_text())
origin_x, origin_y = metadata['origin']
limit = 2048
frames = [None] * len(shots['frames'])
images = []
sprites = {}
aliases = []
for i in range(len(frames)):
    with Image.open(directory / f'{i:04}.png') as image:
        box = image.getbbox()
        left, top, right, bottom = box
        if left < 2 or top < 2 or image.width-right < 2 or image.height-bottom < 2:
            raise ValueError(f'Frame {i} touches the edge of the camera: {box}')
        sprite = image.crop(box)
        fingerprint = (sprite.size, sha256(sprite.tobytes()).digest())
        if fingerprint in sprites:
            aliases.append((i,sprites[fingerprint],left-origin_x,top-origin_y))
        else:
            sprites[fingerprint]=i
            images.append((i,sprite,left-origin_x,top-origin_y))

pages = []
atlas = Image.new('RGBA', (limit, limit))
x = y = row_height = used_width = 0

def flush():
    result = atlas.crop((0, 0, used_width, y+row_height))
    filename = f'superman-rig-{len(pages)}.webp'
    result.save(output / filename, quality=88, method=4)
    pages.append([filename, *result.size])

# Similar heights share a shelf. Two transparent pixels separate neighboring sprites.
for i, image, offset_x, offset_y in sorted(images, key=lambda item: -item[1].height):
    w, h = image.size
    if x+w > limit:
        y += row_height + 2
        x = row_height = 0
    if y+h > limit:
        # This shelf has not received any images yet.
        y -= 2
        flush()
        atlas = Image.new('RGBA', (limit, limit))
        x = y = row_height = used_width = 0
    atlas.paste(image, (x,y))
    frames[i] = [len(pages),x,y,w,h,offset_x,offset_y,*metadata['sockets'][str(i)]]
    used_width = max(used_width,x+w)
    x += w+2
    row_height = max(row_height,h)
flush()
for i,source,dx,dy in aliases:
    frames[i] = [*frames[source][:5],dx,dy,*metadata['sockets'][str(i)]]
(output / 'superman-rig.json').write_text(json.dumps({
    'pages': pages, 'frames': frames, 'clips': shots['clips'],
}, separators=(',', ':')), encoding='utf-8')
print(f'{len(frames)} frames ({len(images)} distinct sprites), {len(shots["clips"])} clips, {len(pages)} pages')
