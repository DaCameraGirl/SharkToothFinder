"""Save crops of false alarms on tooth-free training photos, for the next training round. Usage: mine.py <checkpoint.pt>

Running it again after an interruption goes on where it stopped."""
import ctypes, os, pathlib, sys
import cv2
import numpy as np
import torch
from net import ToothNet, decode, load
from synth import CACHE, negatives

if os.name == 'nt':
    ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(), 0x00004000)
torch.set_num_threads(3)
net = ToothNet(); load(sys.argv[1], net); net.eval()
out = CACHE / 'hard'; out.mkdir(exist_ok=True)
SIDE, n = 340, 0
log = pathlib.Path(sys.argv[1]).with_suffix('.mining'); done = set(log.read_text().split()) if log.exists() else set()
with torch.inference_mode():
    for i in negatives('train'):
        if i in done:
            continue
        im = cv2.imread(str(CACHE / 'negatives' / f'{i}.jpg'))
        for s in (448, 1024):
            k = min(1, s / max(im.shape[:2]))
            w, h = round(im.shape[1] * k / 32) * 32, round(im.shape[0] * k / 32) * 32
            small = cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA)
            heat, box = net(torch.from_numpy(small[..., ::-1].copy()).permute(2, 0, 1)[None].float() / 255)
            pad = cv2.copyMakeBorder(small, 0, max(0, SIDE - h), 0, max(0, SIDE - w), cv2.BORDER_REFLECT)
            taken = []
            for x1, y1, x2, y2, _ in decode(heat[0, 0], box[0], 0.25).tolist():
                cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
                if any(abs(cx - a) < 130 and abs(cy - b) < 130 for a, b in taken) or len(taken) >= 3:
                    continue
                taken.append((cx, cy))
                x, y = int(np.clip(cx - SIDE / 2, 0, pad.shape[1] - SIDE)), int(np.clip(cy - SIDE / 2, 0, pad.shape[0] - SIDE))
                cv2.imwrite(str(out / f'{i}_{s}_{len(taken)}.jpg'), pad[y:y + SIDE, x:x + SIDE], [1, 92]); n += 1
        with log.open('a') as f:
            f.write(i + '\n')
print(n, 'hard negatives')
