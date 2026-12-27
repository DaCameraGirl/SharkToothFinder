"""Numbered contact sheets for reviewing photos. Usage: sheet.py <folder> <out-prefix> [cols rows cell]"""
import pathlib, sys
from PIL import Image, ImageDraw

src, prefix = pathlib.Path(sys.argv[1]), sys.argv[2]
cols, rows, cell = (int(a) for a in (sys.argv[3:6] or (10, 8, 150)))
files = sorted(src.glob('*.jpg'))
for s in range(0, len(files), cols * rows):
    sheet = Image.new('RGB', (cols * cell, rows * cell), 'white')
    d = ImageDraw.Draw(sheet)
    for i, f in enumerate(files[s:s + cols * rows]):
        im = Image.open(f); im.draft('RGB', (cell * 2, cell * 2)); im = im.convert('RGB'); im.thumbnail((cell - 2, cell - 2))
        x, y = i % cols * cell, i // cols * cell
        sheet.paste(im, (x, y)); d.rectangle((x, y, x + 26, y + 11), fill='black'); d.text((x + 2, y), str(s + i), fill='yellow')
    sheet.save(f'{prefix}_{s // (cols * rows)}.jpg', quality=85)
print(len(files))
