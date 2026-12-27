"""Reads a photo the way live scanning does."""
import cv2
import numpy as np
import torch
from torchvision.ops import nms
from net import decode


@torch.inference_mode()
def live(net, path, close):
    im = cv2.imread(str(path))[..., ::-1]
    k = min(1, 640 / max(im.shape[:2]))
    im = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    H, W = im.shape[:2]
    out = []
    for x0, y0, w, h in [(0, 0, W, H)] + ([(W // 4, H // 4, W // 2, H // 2)] if close and min(W, H) >= 240 else []):
        s = min(1, 320 / max(w, h))
        q = np.full((320, 320, 3), 128, np.uint8)
        r = cv2.resize(im[y0:y0 + h, x0:x0 + w], (round(w * s), round(h * s)), interpolation=cv2.INTER_AREA)
        q[:r.shape[0], :r.shape[1]] = r
        heat, box = net(torch.from_numpy(q).permute(2, 0, 1)[None].float() / 255)
        d = decode(heat[0, 0], box[0], 0.15)
        if x0:  # the app drops boxes cut by the edge of the close-up
            m = 5
            d = d[(d[:, 0] > m) & (d[:, 1] > m) & (d[:, 2] < r.shape[1] - m) & (d[:, 3] < r.shape[0] - m)]
        out.append(torch.cat([(d[:, :4] / s + torch.tensor([x0, y0, x0, y0])) / torch.tensor([W, H, W, H]), d[:, 4:]], 1))
    d = torch.cat(out)
    return d[nms(d[:, :4], d[:, 4], 0.4)].tolist()
