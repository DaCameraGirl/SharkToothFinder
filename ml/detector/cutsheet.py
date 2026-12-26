"""Numbered sheets of cutouts on gray. Usage: cutsheet.py <folder> <out-prefix> [cols rows cell]"""
import pathlib, sys
from PIL import Image, ImageDraw
src, prefix = pathlib.Path(sys.argv[1]), sys.argv[2]
cols, rows, cell = (int(a) for a in (sys.argv[3:6] or (24, 16, 64)))
files = sorted(src.glob('*.png'))
for s in range(0, len(files), cols * rows):
    sheet = Image.new('RGB', (cols * cell, rows * cell), (120, 150, 120)); d = ImageDraw.Draw(sheet)
    for i, f in enumerate(files[s:s + cols * rows]):
        im = Image.open(f); im.thumbnail((cell - 4, cell - 12)); x, y = i % cols * cell, i // cols * cell
        sheet.paste(im, (x, y + 10), im); d.text((x + 1, y - 1), str(s + i), fill='white')
    sheet.save(f'{prefix}_{s // (cols * rows)}.png')
print(len(files))
