"""Measure a trained detector on real photos only. Synthetic composites are never scored.

The threshold is chosen on the `val` sets, then everything else is reported once at that threshold.
Usage: python ml/detector/evaluate.py <checkpoint.pt> [--threshold t] [--sets a,b] [--out report.json]
"""
import argparse, json, os, pathlib, time, ctypes
import cv2
import numpy as np
import torch
from torchvision.ops import nms
from net import ToothNet, decode
from synth import CACHE, HERE, negatives

SCALES = (320, 640, 1280)


def sets():
    out = {k: [] for k in ('val_finder', 'val_negative', 'test_beach', 'test_finder', 'test_museum', 'test_specimen_sheet',
                           'test_negative', 'test_negative_benchmark', 'test_owner_beach_scene')}
    for r in json.loads((HERE / 'curation' / 'finder_labels.json').read_text(encoding='utf8')):
        key = 'test_beach' if r['setting'] == 'beach' else f"{r['split']}_finder"
        out[key].append((CACHE / r['folder'] / f"{r['id']}.jpg", r['teeth']))
    for split in ('val', 'test'):
        out[f'{split}_negative'] = [(CACHE / 'negatives' / f'{i}.jpg', []) for i in negatives(split)]
    for p in json.loads((HERE.parent / 'benchmark' / 'photos.json').read_text(encoding='utf8'))['photos']:
        out['test_museum' if p['teeth'] else 'test_negative_benchmark'].append(
            (CACHE.parent / 'benchmark' / f"{p['id']}.jpg", [[t['x'], t['y'], t['width'], t['height']] for t in p['teeth']]))
    rows = CACHE / 'rf100' / 'rows.json'
    if rows.exists():
        for r in json.loads(rows.read_text())[::4]:
            out['test_specimen_sheet'].append((CACHE / 'rf100' / 'img' / f"{r['id']}.jpg", [[b[0] / r['w'], b[1] / r['h'], b[2] / r['w'], b[3] / r['h']] for b in r['boxes']]))
    out['test_owner_beach_scene'] = [(p, []) for p in sorted((HERE.parent / 'datasets' / 'raw' / 'dec04_2026').glob('*.jpeg'))]
    return {k: v for k, v in out.items() if v}


@torch.inference_mode()
def detect(net, path, score_min=0.08, scales=SCALES):
    im = cv2.imread(str(path))[..., ::-1]
    H, W = im.shape[:2]
    found, used = [], set()
    for s in scales:
        k = min(s / max(H, W), 1.0)
        w, h = max(32, round(W * k / 32) * 32), max(32, round(H * k / 32) * 32)
        if (w, h) in used:
            continue
        used.add((w, h))
        x = torch.from_numpy(cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA)).permute(2, 0, 1)[None].float() / 255
        heat, box = net(x)
        found.append(decode(heat[0, 0], box[0], score_min) / torch.tensor([w, h, w, h, 1.0]))
    d = torch.cat(found)
    d[:, :4].clamp_(0, 1)
    d = d[nms(d[:, :4], d[:, 4], 0.4)]
    keep = []
    for b in d:  # drop boxes mostly inside, or mostly containing, a stronger one
        if all(_overlap(b, k) < 0.7 for k in keep):
            keep.append(b)
    return [b.tolist() for b in keep]


def _overlap(a, b):
    w, h = min(a[2], b[2]) - max(a[0], b[0]), min(a[3], b[3]) - max(a[1], b[1])
    return 0 if w <= 0 or h <= 0 else float(w * h / min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1])))


def iou(d, t):
    w, h = min(d[2], t[0] + t[2]) - max(d[0], t[0]), min(d[3], t[1] + t[3]) - max(d[1], t[1])
    return 0 if w <= 0 or h <= 0 else w * h / ((d[2] - d[0]) * (d[3] - d[1]) + t[2] * t[3] - w * h)


def score(results, th):
    teeth = hits = false = clean = shown = 0
    ious, size = [], {'small (<10% of photo)': [0, 0], 'medium (10-30%)': [0, 0], 'large (>30%)': [0, 0]}
    for dets, truth in results:
        dets = [d for d in dets if d[4] >= th]
        left = list(range(len(truth)))
        matched = set()
        for d in dets:
            best = max(left, key=lambda i: iou(d, truth[i]), default=None)
            if best is not None and iou(d, truth[best]) >= 0.4:
                left.remove(best); matched.add(best); ious.append(iou(d, truth[best]))
            else:
                false += 1
        for i, t in enumerate(truth):
            s = max(t[2], t[3])
            b = size['small (<10% of photo)' if s < 0.1 else 'medium (10-30%)' if s < 0.3 else 'large (>30%)']
            b[1] += 1; b[0] += i in matched
        teeth += len(truth); hits += len(matched); shown += len(dets); clean += not dets
    n = len(results)
    r = {'photos': n, 'false_per_photo': round(false / n, 2)}
    if teeth:
        r |= {'teeth': teeth, 'found': hits, 'recall': round(hits / teeth, 3), 'precision': round(hits / max(1, hits + false), 3),
              'mean_iou': round(float(np.mean(ious)), 3) if ious else None, 'by_size': {k: f'{a}/{b}' for k, (a, b) in size.items() if b}}
    else:
        r['photos_without_false_alarm'] = f'{clean}/{n}'
    return r


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('ckpt'); ap.add_argument('--threshold', type=float); ap.add_argument('--sets', default=''); ap.add_argument('--out', default='')
    ap.add_argument('--false-alarms', type=float, default=0.15, help='most false alarms per tooth-free val photo')
    a = ap.parse_args()
    if os.name == 'nt':
        ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(), 0x00004000)
    torch.set_num_threads(3)
    net = ToothNet(); net.load_state_dict(torch.load(a.ckpt, map_location='cpu')); net.eval()
    raw, t0, n = {}, time.time(), 0
    for name, items in sets().items():
        if a.sets and name not in a.sets.split(','):
            continue
        raw[name] = [(detect(net, p), t) for p, t in items if p.exists()]
        n += len(raw[name])
    ms = (time.time() - t0) / max(1, n) * 1000
    th = a.threshold
    if th is None:
        grid = np.arange(0.1, 0.95, 0.01)
        ok = [t for t in grid if score(raw['val_negative'], t)['false_per_photo'] <= a.false_alarms]
        th = float(ok[0]) if ok else 0.94
        for t in (0.2, 0.3, 0.4, 0.5, 0.6):
            v, g = score(raw['val_finder'], t), score(raw['val_negative'], t)
            print(f"val at {t}: recall {v['recall']} precision {v['precision']} false alarms per tooth-free photo {g['false_per_photo']}")
    report = {'threshold': round(th, 2), 'ms_per_photo_all_scales_on_this_computer': round(ms), 'sets': {k: score(v, th) for k, v in raw.items()}}
    print(json.dumps(report, indent=1))
    if a.out:
        pathlib.Path(a.out).write_text(json.dumps(report, indent=1))
        (CACHE / 'runs' / 'detections.json').write_text(json.dumps({k: v for k, v in raw.items()}))
