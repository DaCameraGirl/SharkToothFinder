"""Photos with a 0-100 grid for reading box coordinates. Usage: gridsheet.py <out-prefix> <cols> <rows> <cell> <file> ..."""
import sys
from PIL import Image, ImageDraw
prefix, cols, rows, cell = sys.argv[1], *map(int, sys.argv[2:5])
files = sys.argv[5:]
for s in range(0, len(files), cols * rows):
    sheet = Image.new('RGB', (cols * cell, rows * cell), 'white'); d = ImageDraw.Draw(sheet)
    for i, spec in enumerate(files[s:s + cols * rows]):
        name, f = spec.split('=', 1)
        im = Image.open(f).convert('RGB'); im.thumbnail((cell - 14, cell - 16), 3)
        x, y = i % cols * cell + 12, i // cols * cell + 14; sheet.paste(im, (x, y)); w, h = im.size
        for t in range(0, 101, 10):
            c = (255, 0, 0) if t == 50 else (0, 255, 255)
            d.line((x + w * t / 100, y, x + w * t / 100, y + h), fill=c); d.line((x, y + h * t / 100, x + w, y + h * t / 100), fill=c)
            if t % 20 == 0:
                d.text((x + w * t / 100 - 5, y - 11), str(t), fill='blue'); d.text((x - 12, y + h * t / 100 - 5), str(t), fill='blue')
        d.rectangle((x, y, x + 8 * len(name), y + 11), fill='black'); d.text((x + 2, y), name, fill='yellow')
    sheet.save(f'{prefix}_{s // (cols * rows)}.jpg', quality=88)
