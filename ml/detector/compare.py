"""Score two detectors on the same photos, which neither was trained on.

Usage: compare.py <old.pt> <new.pt> [--split val] [--old 0.5] [--new 0.5] [--live] [--out report.json]
Teeth are grouped by size and by how light they are, tooth-free photos by what they show. --live reads each photo
the way live scanning does: once at 320 pixels, and for the new detector also the middle at double detail.
"""
import argparse, json, pathlib, time
import cv2
import numpy as np
import torch
from torchvision.ops import nms
from evaluate import detect, iou, sets
from net import ToothNet, decode, load
from synth import CACHE

ap = argparse.ArgumentParser()
ap.add_argument('old'); ap.add_argument('new'); ap.add_argument('--split', default='val'); ap.add_argument('--live', action='store_true')
ap.add_argument('--old', dest='old_at', type=float, default=0.5); ap.add_argument('--new', dest='new_at', type=float, default=0.5); ap.add_argument('--out')
a = ap.parse_args()
torch.set_num_threads(3)
PLANTS = ('Zostera', 'Sargassum', 'Macrocystis', 'Fucus', 'Arundo', 'Laminaria', 'Ulva')
ANIMALS = ('Limulus', 'Carcinus', 'Callinectes', 'Mellita', 'Planes', 'Menippe', 'Anemonia', 'Jellyella', 'Necydalis', 'Coryphantha')
RAYS = ('Raja', 'Rostroraja', 'Myliobatis', 'Dipturus', 'Scyliorhinus', 'Leucoraja', 'Amblyraja', 'Rhinoptera', 'Aetobatus')
taxon = {r['id']: r.get('taxon') or '' for r in json.loads((CACHE / 'negatives.json').read_text(encoding='utf8'))}


def subject(path):
    t = taxon.get(path.stem, '')
    return 'seaweed and plants' if t.startswith(PLANTS) else 'crabs and other animals' if t.startswith(ANIMALS) else 'ray and skate egg cases or plates' if t.startswith(RAYS) else 'shells and the rest'


def groups(path, t):
    im = cv2.imread(str(path), 0)
    H, W = im.shape
    x, y, w, h = t
    mid = im[int((y + h * 0.3) * H):int((y + h * 0.7) * H) + 1, int((x + w * 0.3) * W):int((x + w * 0.7) * W) + 1]
    light, size = float(np.median(mid)), max(w, h)
    return ['size: ' + ('small, under 10% of the photo' if size < 0.1 else 'medium, 10 to 30%' if size < 0.3 else 'large, over 30%'),
            'shade: ' + ('dark' if light < 80 else 'light' if light > 150 else 'between')]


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


nets = {n: load(p, ToothNet()).eval() for n, p in (('old', a.old), ('new', a.new))}
at = {'old': a.old_at, 'new': a.new_at}
items = [(k, p, t) for k, v in sets().items() if k.startswith(a.split + '_') or k == 'seen_owner_beach' for p, t in v if p.exists()]
teeth, false, ms = {}, {}, {'old': [], 'new': []}
only = {'old': 0, 'new': 0, 'both': 0, 'neither': 0}
for k, p, truth in items:
    hit = {}
    for n, net in nets.items():
        t0 = time.perf_counter()
        d = [b for b in (live(net, p, n == 'new') if a.live else detect(net, p)) if b[4] >= at[n]]
        ms[n].append((time.perf_counter() - t0) * 1000)
        hit[n] = [any(iou(b, t) >= 0.4 for b in d) for t in truth]
        extra = sum(all(iou(b, t) < 0.4 for t in truth) for b in d)
        name = 'the December 4 beach' if k == 'seen_owner_beach' else subject(p) if not truth else 'photos with teeth'
        for g in {name, 'the December 4 beach' if k == 'seen_owner_beach' else 'all tooth-free photos' if not truth else name}:
            c = false.setdefault(g, {'photos': 0, 'old': 0, 'new': 0})
            c[n] += extra; c['photos'] += n == 'new'
    for i, t in enumerate(truth):
        o, w = hit['old'][i], hit['new'][i]
        only['both' if o and w else 'old' if o else 'new' if w else 'neither'] += 1
        for g in ['all', 'on sand' if k.endswith('beach') else 'in hands and collections'] + groups(p, t):
            c = teeth.setdefault(g, {'teeth': 0, 'old': 0, 'new': 0})
            c['teeth'] += 1; c['old'] += o; c['new'] += w
out = {'split': a.split, 'mode': 'live' if a.live else 'photo', 'score': at, 'teeth found': dict(sorted(teeth.items())),
       'found by': only, 'false marks': dict(sorted(false.items())), 'ms per photo, median': {n: round(float(np.median(v))) for n, v in ms.items()}}
print(json.dumps(out, indent=1))
if a.out:
    pathlib.Path(a.out).write_text(json.dumps(out, indent=1))
