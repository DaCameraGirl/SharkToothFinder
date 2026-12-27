"""Cut teeth out of labeled training photos with GrabCut, for pasting onto real sand. Usage: cut_finds.py <review-sheet.jpg> [--held-out]
Look at the sheet, then list the good ones in curation/find_teeth.json.
--held-out cuts from the photographers never used in training instead, only for conditions.py (curation/held_out_teeth.json)."""
import json, sys
import cv2
import numpy as np
from synth import CACHE, HERE

held_out = '--held-out' in sys.argv
out = CACHE / ('cut_held_out' if held_out else 'cut_finds'); out.mkdir(exist_ok=True)
tiles = []
for r in json.loads((HERE / 'curation' / 'finder_labels.json').read_text(encoding='utf8')):
    if (r['split'] == 'train') == held_out:
        continue
    im = cv2.imread(str(CACHE / r['folder'] / f"{r['id']}.jpg"))
    H, W = im.shape[:2]
    for n, (x, y, w, h) in enumerate(r['teeth']):
        x, y, w, h = x * W, y * H, w * W, h * H
        if max(w, h) < 60:
            continue
        p = 0.3 * max(w, h)
        x0, y0, x1, y1 = [int(v) for v in (max(0, x - p), max(0, y - p), min(W, x + w + p), min(H, y + h + p))]
        c = im[y0:y1, x0:x1]
        k = 260 / max(c.shape[:2])
        c = cv2.resize(c, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR)
        g = 0.03 * max(w, h)
        rect = [int(v * k) for v in (max(1, x - x0 - g), max(1, y - y0 - g), w + 2 * g, h + 2 * g)]
        m = np.zeros(c.shape[:2], np.uint8)
        try:
            cv2.grabCut(c, m, rect, np.zeros((1, 65)), np.zeros((1, 65)), 5, cv2.GC_INIT_WITH_RECT)
        except cv2.error:
            continue
        m = ((m == 1) | (m == 3)).astype(np.uint8)
        m = cv2.morphologyEx(cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)), cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
        cs = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0]
        if not cs:
            continue
        b = max(cs, key=cv2.contourArea)
        bx, by, bw, bh = cv2.boundingRect(b)
        if cv2.contourArea(b) < 0.25 * w * h * k * k:
            continue
        a = np.zeros(c.shape[:2], np.uint8)
        cv2.drawContours(a, [b], -1, 255, -1)
        a = cv2.GaussianBlur(a, (3, 3), 0)
        name = f"{r['id']}@{n}.png"
        cv2.imwrite(str(out / name), np.dstack([c, a])[by:by + bh, bx:bx + bw])
        f = a[..., None] / 255
        t = np.full((150, 150, 3), 90, np.uint8)
        v = (c * f + np.array([60, 200, 60]) * (1 - f)).astype(np.uint8)[by:by + bh, bx:bx + bw]
        q = 132 / max(v.shape[:2]); v = cv2.resize(v, None, fx=q, fy=q)
        t[16:16 + v.shape[0], :v.shape[1]] = v
        cv2.putText(t, str(len(tiles)), (2, 12), 0, 0.45, (255, 255, 255), 1)
        tiles.append((name, t))
json.dump([n for n, _ in tiles], open(out / 'order.json', 'w'))
t = [x for _, x in tiles]; t += [np.zeros_like(t[0])] * (-len(t) % 14)
cv2.imwrite(sys.argv[1], np.vstack([np.hstack(t[i:i + 14]) for i in range(0, len(t), 14)]))
print(len(tiles))
