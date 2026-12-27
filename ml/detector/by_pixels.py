"""How large must a tooth be, in pixels, before the network sees it? Real labeled photos are shrunk to each size.

Usage: by_pixels.py <checkpoint.pt> [val|test] [score]
"""
import json, sys
import cv2
import numpy as np
import torch
from torchvision.ops import nms
from evaluate import iou
from net import ToothNet, decode, load
from synth import CACHE, HERE

torch.set_num_threads(3)
net = load(sys.argv[1], ToothNet()).eval()
split, need = (sys.argv[2:] + ['val'])[0], float((sys.argv[3:] + ['0.5'])[0])
rows = [r for r in json.loads((HERE / 'curation' / 'finder_labels.json').read_text(encoding='utf8')) if r['split'] == split]
photos = [(cv2.imread(str(CACHE / r['folder'] / f"{r['id']}.jpg")), r['teeth']) for r in rows]
print('tooth size', 'found', 'other marks per photo', sep='\t')
for px in (16, 20, 24, 32, 48, 80, 140):
    hit = total = extra = 0
    for im, teeth in photos:
        H, W = im.shape[:2]
        k = min(1, px / np.median([max(t[2] * W, t[3] * H) for t in teeth]))
        w, h = max(16, round(W * k)), max(16, round(H * k))
        s = cv2.copyMakeBorder(cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA), 0, -h % 32, 0, -w % 32, cv2.BORDER_CONSTANT, value=(128, 128, 128))
        with torch.inference_mode():
            heat, box = net(torch.from_numpy(s[..., ::-1].copy()).permute(2, 0, 1)[None].float() / 255)
        d = decode(heat[0, 0], box[0], need) / torch.tensor([w, h, w, h, 1.0])
        d = d[nms(d[:, :4], d[:, 4], 0.4)].tolist()
        total += len(teeth)
        hit += sum(any(iou(x, t) >= 0.4 for x in d) for t in teeth)
        extra += sum(all(iou(x, t) < 0.4 for t in teeth) for x in d)
    print(px, f'{hit}/{total}', round(extra / len(photos), 2), sep='\t')
