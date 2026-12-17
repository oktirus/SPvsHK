"""python tools/superman_compare.py FRAME_DIR [PREVIOUS_FRAME_DIR] with Pillow and FFmpeg."""
from pathlib import Path
import sys
import subprocess
from PIL import Image, ImageDraw, ImageFont

docs = Path(__file__).resolve().parents[1] / 'docs'
source = Image.open(docs / 'superman-3d-atlas.png').convert('RGBA')
frames = []
for i in range(1, 193):
    frame = Image.open(Path(sys.argv[1]) / f'rig-{i}.png').convert('RGBA')
    x, y, right, bottom = frame.getbbox()
    assert min(x, y, 512-right, 512-bottom) > 4, i
    frames.append(frame)

def old(n):
    x, y = n%8*512, n//8*512
    return source.crop((x, y, x+512, y+512))

font = ImageFont.truetype('C:/Windows/Fonts/bahnschrift.ttf', 24)
small = ImageFont.truetype('C:/Windows/Fonts/bahnschrift.ttf', 19)
bg = Image.new('RGB', (1024, 608))
d = ImageDraw.Draw(bg)
for y in range(608):
    k = int(16+53*y/520) if y < 519 else 23
    d.line((0, y, 1024, y), fill=(k, k+10, k+24))
for x, label, color in [(256, 'ДО', '#aebbd1'), (768, 'ПІСЛЯ', '#73f2df')]:
    d.text((x, 44), label, font=font, fill=color, anchor='mm')
    d.ellipse((x-108, 510, x+129, 530), fill='#0e1522')
d.line((512, 24, 512, 537), fill='#4b5b70')

def compare(t, zoom=False):
    img = bg.copy()
    n = t//4%24
    if 46 <= t < 136:
        n = 24 + int((t-46)*26/44)%26
    if 152 <= t < 166:
        n = 50+t-152
    for x, frame in [(0, old(n)), (512, frames[t])]:
        if zoom:
            frame = frame.crop((216, 26, 472, 282)).resize((512, 512), Image.Resampling.LANCZOS)
        img.paste(frame, (x, 58), frame)
    label = 'ДЖЕБ   /   ¼ ШВИДКОСТІ' if zoom else 'СТІЙКА    •    БОЙОВИЙ КРОК    •    ДЖЕБ'
    ImageDraw.Draw(img).text((512, 567), label, font=small, fill='#e2e6ef', anchor='mm')
    return img

if len(sys.argv)>2:
    previous = Image.open(Path(sys.argv[2]) / 'rig-158.png').convert('RGBA')
    panel = Image.new('RGB', (1200, 344), '#222e3c')
    draw = ImageDraw.Draw(panel)
    for i, (label, sprite) in enumerate(zip(
            ['ПЕРШИЙ ПРОТОТИП', 'СКЕЛЕТ ДО ПРАВКИ', 'ПЛЕЧЕ ПІСЛЯ ПРАВКИ'],
            [old(55), previous, frames[157]])):
        x = i * 400
        draw.text((x+200, 30), label, font=small, fill='#e2e6ef', anchor='mm')
        sprite = sprite.crop((199, 48, 473, 243)).resize((392, 279), Image.Resampling.LANCZOS)
        panel.paste(sprite, (x+4, 53), sprite)
        if i:
            draw.line((x, 54, x, 328), fill='#4b5b70')
    panel.save(docs / 'superman-rig.png')
else:
    compare(157).save(docs / 'superman-rig.png')
cmd = ['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1024x608',
       '-r','60','-i','-','-c:v','libx264','-crf','15','-pix_fmt','yuv420p',
       '-movflags','+faststart', str(docs / 'superman-rig.mp4')]
with subprocess.Popen(cmd, stdin=subprocess.PIPE) as process:
    for t in list(range(192))*2:
        process.stdin.write(compare(t).tobytes())
    for t in range(138, 186):
        data = compare(t, True).tobytes()
        for _ in range(4):
            process.stdin.write(data)
    process.stdin.close()
    assert process.wait() == 0
