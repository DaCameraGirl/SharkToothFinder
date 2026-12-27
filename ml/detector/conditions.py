"""Change one thing at a time: size, light, tilt, sand cover, wet or dry sand.

Real teeth and real shell pieces, cut from photos the detector never trained on, are laid on beach photos it never
saw. The same objects keep the same places in every condition, so differences come from the condition.
These are composites. They show what weakens the detector. They are never an accuracy figure for a beach.
Usage: conditions.py <checkpoint.pt> [--at 0.55] [--out report.json] [--sheet examples.jpg]
"""
import argparse, json, pathlib
import cv2
import numpy as np
import torch
from evaluate import detect, iou
from net import ToothNet, load
from synth import CACHE, HERE, negatives

SIDE = 640
BASE = {'size': 110, 'light': 'day', 'tilt': 0, 'covered': 0, 'sand': 'dry'}
TESTS = [('size', v) for v in (24, 32, 48, 80, 110, 160)] + [('light', v) for v in ('day', 'dim', 'harsh', 'low sun', 'glare')] + \
        [('tilt', v) for v in (0, 30, 45, 60)] + [('covered', v) for v in (0, 25, 40, 55)] + [('sand', v) for v in ('dry', 'wet')]


def cutout(path):
    im = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
    im[..., 3] = cv2.erode(im[..., 3], np.ones((3, 3), np.uint8))
    return im


def background(path):
    im = cv2.imread(str(path))
    k = SIDE / min(im.shape[:2])
    return cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR)


def laid(rgba, turn, size, tilt, covered, r):
    """Turned, seen from the side by `tilt` degrees, and with part of its area under sand."""
    h, w = rgba.shape[:2]
    k = size / max(h, w)
    a = np.deg2rad(turn)
    m = k * np.array([[1, 0], [0, np.cos(np.deg2rad(tilt))]]) @ np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]])
    c = np.array([[0, 0], [w, 0], [w, h], [0, h]], float) @ m.T
    lo, hi = c.min(0), c.max(0)
    pre = rgba.astype(np.float32)
    pre[..., :3] *= pre[..., 3:] / 255
    if k < 0.6:
        pre = cv2.GaussianBlur(pre, (0, 0), 0.4 / k)
    o = cv2.warpAffine(pre, np.column_stack([m, -lo]), tuple(np.ceil(hi - lo).astype(int) + 1), flags=cv2.INTER_LINEAR)
    alpha = o[..., 3:] / 255
    rgb = o[..., :3] / np.maximum(alpha, 0.02)
    if covered:
        yy, xx = np.mgrid[:alpha.shape[0], :alpha.shape[1]]
        t = r.uniform(0, 2 * np.pi)
        d = xx * np.cos(t) + yy * np.sin(t) + 0.03 * size * np.sin((yy * np.cos(t) - xx * np.sin(t)) / size * 11)
        cut = np.quantile(d[alpha[..., 0] > 0.5], covered / 100)
        alpha = alpha * np.clip((d - cut) / 1.2 + 0.5, 0, 1)[..., None]
    return rgb, alpha


def scene(rgba, sands, seed, size, light, tilt, covered, sand):
    r = np.random.default_rng(seed)
    im = sands[sand][seed % len(sands[sand])]
    top, left = [(n - SIDE) // 2 for n in im.shape[:2]]
    im = im[top:top + SIDE, left:left + SIDE].astype(np.float32)
    turn = r.uniform(0, 360)
    u, v = r.choice([0.15, 0.85], 2) + r.uniform(-0.02, 0.02, 2)  # near a corner, because these photos have a shell in the middle
    rgb, al = laid(rgba, turn, size, tilt, covered, r)
    h, w = al.shape[:2]
    x, y = int(u * SIDE - w / 2), int(v * SIDE - h / 2)
    full = np.zeros((SIDE, SIDE), np.float32)
    x, y = min(max(x, 0), SIDE - w), min(max(y, 0), SIDE - h)
    full[y:y + h, x:x + w] = al[..., 0]
    if sand == 'wet':
        rgb = np.clip((rgb - 128) * 1.15 + 105, 0, 255)  # wet things look darker and have more contrast
    reach, soft, deep = (0.45, 1.5, 0.6) if light == 'low sun' else (0.05, 3, 0.35)
    s = reach * size
    shadow = cv2.warpAffine(full, np.float32([[1, 0, s], [0, 1, s * 0.4]]), (SIDE, SIDE))
    im *= 1 - cv2.GaussianBlur(shadow, (0, 0), soft)[..., None] * deep
    reg = im[y:y + h, x:x + w]
    reg[:] = reg * (1 - al) + rgb * al
    if light == 'dim':
        im = im * 0.3 + r.normal(0, 7, im.shape)
    elif light == 'harsh':
        im = (im - 128) * 1.35 + 128 + 55
    elif light == 'low sun':
        im = im * np.linspace(1.15, 0.65, SIDE)[None, :, None] * np.array([0.8, 0.97, 1.12])
    elif light == 'glare':
        spots = cv2.GaussianBlur((r.random((SIDE, SIDE)) > 0.9985).astype(np.float32), (0, 0), 7)
        im = im + (spots / spots.max())[..., None] * 230 + 20
    im = np.clip(im, 0, 255).astype(np.uint8)
    ys, xs = np.where(full > 0.5)
    box = [xs.min() / SIDE, ys.min() / SIDE, (xs.max() + 1 - xs.min()) / SIDE, (ys.max() + 1 - ys.min()) / SIDE]
    return cv2.imdecode(cv2.imencode('.jpg', im, [1, 88])[1], 1), box


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('model'); ap.add_argument('--at', type=float, default=0.55); ap.add_argument('--out'); ap.add_argument('--sheet')
    a = ap.parse_args()
    torch.set_num_threads(3)
    net = load(a.model, ToothNet()).eval()
    teeth = [cutout(CACHE / 'cut_held_out' / n) for n in json.loads((HERE / 'curation' / 'held_out_teeth.json').read_text())]
    unseen = set(negatives('val')) | set(negatives('test'))
    pieces = sorted(p for p in (CACHE / 'cut_debris').glob('*.png') if p.name.split('@')[0] in unseen)
    pieces = [cutout(p) for p in np.random.default_rng(1).permutation(pieces)[:len(teeth)]]
    sands = {s: [background(CACHE / 'negatives' / f'{i}.jpg') for i in ids if i in unseen] for s, ids in json.loads((HERE / 'curation' / 'sands.json').read_text()).items()}
    print({k: len(v) for k, v in sands.items()}, 'sand photos,', len(teeth), 'teeth,', len(pieces), 'shell and debris pieces', flush=True)
    done, rows, tiles = {}, [], []
    for name, value in TESTS:
        c = {**BASE, name: value}
        key = json.dumps(c)
        if key not in done:
            hit = {}
            for kind, things in (('teeth', teeth), ('pieces', pieces)):
                hit[kind] = 0
                for n, rgba in enumerate(things):
                    im, box = scene(rgba, sands, n, **c)
                    marks = [d for d in detect(net, im) if d[4] >= a.at]
                    hit[kind] += any(iou(d, box) >= (0.4 if kind == 'teeth' else 0.2) for d in marks)
                    if n == 9:
                        for d in marks:
                            cv2.rectangle(im, *[(int(d[i] * SIDE), int(d[i + 1] * SIDE)) for i in (0, 2)], (0, 230, 0), 3)
                        cv2.putText(im, f'{name} {value}', (12, 40), 0, 1.2, (0, 0, 255), 3)
                        tiles.append(cv2.resize(im, (300, 300), interpolation=cv2.INTER_AREA))
            done[key] = hit
        rows.append({'changed': name, 'to': value, 'teeth found': done[key]['teeth'], 'of': len(teeth), 'pieces marked': done[key]['pieces'], 'of pieces': len(pieces)})
        print(rows[-1], flush=True)
    if a.out:
        pathlib.Path(a.out).write_text(json.dumps(rows, indent=1))
    if a.sheet:
        tiles += [np.zeros_like(tiles[0])] * (-len(tiles) % 8)
        cv2.imwrite(a.sheet, np.vstack([np.hstack(tiles[i:i + 8]) for i in range(0, len(tiles), 8)]))
