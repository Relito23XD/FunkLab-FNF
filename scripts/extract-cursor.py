"""Extract the top-left white arrow from the supplied 256px cursor sheet.
Usage: python scripts/extract-cursor.py /path/to/sheet.png
Requires Pillow. Outputs a transparent PNG and a browser-sized copy, not the sheet.
"""
import sys
from pathlib import Path
from collections import deque
from PIL import Image, ImageFilter

source = Image.open(sys.argv[1]).convert('RGBA')
if source.size != (256, 256):
    raise ValueError('Expected the supplied 256 × 256 cursor sheet.')
# No neighbouring plus, hourglass, text caret or hand enters this crop.
arrow = source.crop((0, 0, 85, 85))
white = Image.new('L', arrow.size)
# Isolate the connected white artwork, rather than keeping the gray checkerboard.
seen = set()
queue = deque([(10, 10)])
while queue:
    x, y = queue.popleft()
    if (x, y) in seen or not (0 <= x < 85 and 0 <= y < 85):
        continue
    seen.add((x, y))
    if min(arrow.getpixel((x, y))[:3]) < 128:
        continue
    white.putpixel((x, y), 255)
    queue.extend([(x-1, y), (x+1, y), (x, y-1), (x, y+1)])
# Restore a clean black outline around the original raster silhouette. The low
# resolution sheet has checkerboard bleed in its soft edge; don't copy that halo.
alpha = white.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(0.35))
clean = Image.new('RGBA', arrow.size)
for y in range(85):
    for x in range(85):
        r, g, b, _ = arrow.getpixel((x, y))
        if max(r, g, b) < 90:
            r = g = b = 0
        clean.putpixel((x, y), (r, g, b, alpha.getpixel((x, y))))
full = Image.new('RGBA', (93, 93))
full.paste(clean, (4, 4))
folder = Path(__file__).resolve().parents[1] / 'public' / 'cursors'
folder.mkdir(parents=True, exist_ok=True)
full.save(folder / 'fnf-arrow.png', optimize=True)
full.resize((32, 32), Image.Resampling.LANCZOS).save(folder / 'fnf-arrow-32.png', optimize=True)
