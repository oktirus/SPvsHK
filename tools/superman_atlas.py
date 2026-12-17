"""python tools/superman_atlas.py FRAME_DIR (requires Pillow and FFmpeg)."""
from pathlib import Path
import subprocess
import sys
from PIL import Image, ImageDraw, ImageFont

root = Path(sys.argv[1])
out = Path(__file__).resolve().parents[1] / 'docs'
frames = []
atlas = Image.new('RGBA', (4096, 4096))
for n in range(64):
    frame = Image.open(root / f'svh13-{n}.png').convert('RGBA')
    assert frame.size == (512, 512)
    x0, y0, x1, y1 = frame.getbbox()
    assert min(x0, y0, 512-x1, 512-y1) > 6 and 458 <= y1 <= 465, (n, frame.getbbox())
    atlas.paste(frame, (512*(n%8), 512*(n//8)))
    frames.append(frame)
atlas.save(out / 'superman-3d-atlas.png')

bg = Image.new('RGB', (1536, 640))
d = ImageDraw.Draw(bg)
for y in range(640):
    v = int(18+42*y/555) if y < 555 else 23
    d.line((0, y, 1536, y), fill=(v, v+11, v+26))
font = ImageFont.truetype('C:/Windows/Fonts/bahnschrift.ttf', 25)
for i, title in enumerate(['СТІЙКА', 'БОЙОВИЙ КРОК', 'ДЖЕБ']):
    x = 256 + i*512
    d.text((x, 49), title, font=font, anchor='mm', fill='#ecf4ff')
    d.line((x-18, 77, x+18, 77), fill='#fa655a', width=3)
    d.ellipse((x-116, 546, x+136, 567), fill='#0b1320')
    if i:
        d.line((x-256, 34, x-256, 602), fill='#51657b')

def compose(ids):
    img = bg.copy()
    for i, n in enumerate(ids):
        img.paste(frames[n], (i*512, 95), frames[n])
    return img

compose([0, 24+12, 55]).save(out / 'superman-3d-preview.png')
args = ['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
        '-s', '1536x640', '-r', '60', '-i', '-', '-c:v', 'libx264', '-crf', '16',
        '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(out / 'superman-3d-preview.mp4')]
with subprocess.Popen(args, stdin=subprocess.PIPE) as proc:
    for tick in range(360):
        j = tick%60 - 17 if tick < 180 else (tick-180)//4 - 14
        img = compose([tick//4%24, 24+tick//2%26, 50+j if 0 <= j < 14 else 0])
        proc.stdin.write(img.tobytes())
    proc.stdin.close()
    assert proc.wait() == 0
