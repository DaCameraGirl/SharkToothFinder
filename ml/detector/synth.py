"""Training samples: real tooth cutouts pasted onto real beach photos, next to shell and debris cutouts pasted the same way."""
import json, pathlib, zlib
import cv2
import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
CACHE = HERE.parent / 'datasets' / 'cache' / 'detector'


def negative_split(group):
    k = zlib.crc32(group.encode()) % 10
    return 'test' if k == 0 else 'val' if k == 1 else 'train'


def negatives(split):
    rows = json.loads((CACHE / 'negatives.json').read_text(encoding='utf8'))
    user = lambda r: '_'.join(r['group'].split('_')[:3])
    return [r['id'] for r in rows if negative_split(user(r)) == split and (CACHE / 'negatives' / f"{r['id']}.jpg").exists()]


class Synth:
    def __init__(self, size=256):
        self.size = size
        ids = negatives('train')
        self.bg = []
        for i in ids:
            im = cv2.imread(str(CACHE / 'negatives' / f'{i}.jpg'))
            k = 760 / max(im.shape[:2])
            im = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA) if k < 1 else im
            self.bg.append(cv2.imencode('.jpg', im, [1, 92])[1])
        keep = set(ids)
        self.teeth = []
        self.trays = len(json.loads((HERE / 'curation' / 'tray_teeth.json').read_text()))
        for folder, f in (('cut_trays', 'tray_teeth'), ('cut_specimens', 'specimen_teeth')):
            for n in json.loads((HERE / 'curation' / f'{f}.json').read_text()):
                self.teeth.append(self._load(CACHE / folder / n, 200))
        # Places in the training photos where an earlier model saw teeth that are not there (made by mine.py).
        self.hard = [np.fromfile(p, np.uint8) for p in sorted((CACHE / 'hard').glob('*.jpg'))]
        self.debris = [self._load(p, 200) for p in sorted((CACHE / 'cut_debris').glob('*.png')) if p.name.split('@')[0] in keep]

    @staticmethod
    def _load(path, cap):
        im = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
        im = cv2.copyMakeBorder(im, 3, 3, 3, 3, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0))
        im[..., 3] = cv2.erode(im[..., 3], np.ones((3, 3), np.uint8))  # trim the pale rim left by the white tray
        k = cap / max(im.shape[:2])
        return cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA) if k < 1 else im

    def tooth(self, r, size):
        """A third from the trays of small worn teeth, the rest from the more detailed museum specimens.
        Large teeth are always museum specimens, because the tray photos are too coarse to enlarge."""
        return self.teeth[r.integers(self.trays) if size < 70 and r.random() < 0.4 else r.integers(self.trays, len(self.teeth))]

    def background(self, r):
        if self.hard and r.random() < 0.3:
            im = cv2.imdecode(self.hard[r.integers(len(self.hard))], 1)
            side = int(self.size * r.uniform(1.0, 1.3))
            y, x = r.integers(im.shape[0] - side + 1), r.integers(im.shape[1] - side + 1)
            im = cv2.resize(im[y:y + side, x:x + side], (self.size, self.size), interpolation=cv2.INTER_AREA)
            im = np.rot90(im, r.integers(4))
            return (im[:, ::-1] if r.random() < 0.5 else im).copy()
        im = cv2.imdecode(self.bg[r.integers(len(self.bg))], 1)
        if r.random() < 0.2:
            return self.smooth(im, r)
        h, w = im.shape[:2]
        side = int(min(h, w) * r.uniform(0.3, 1.0))
        y, x = r.integers(h - side + 1), r.integers(w - side + 1)
        im = cv2.resize(im[y:y + side, x:x + side], (self.size, self.size), interpolation=cv2.INTER_AREA if side > self.size else cv2.INTER_LINEAR)
        im = np.rot90(im, r.integers(4))
        return (im[:, ::-1] if r.random() < 0.5 else im).copy()

    def smooth(self, im, r):
        """Close-up surfaces such as a palm, a board or flat sand: soft shading, one main color, fine grain."""
        n = self.size
        soft = cv2.resize(cv2.GaussianBlur(cv2.resize(im, (48, 48), interpolation=cv2.INTER_AREA), (0, 0), r.uniform(2, 8)), (n, n), interpolation=cv2.INTER_CUBIC).astype(np.float32)
        if r.random() < 0.6:  # skin tones from light to dark, in blue green red order
            t = r.uniform(0.25, 1)
            tone = np.array([170, 190, 235]) * t * r.uniform(0.9, 1.05, 3) - np.array([25, 20, 0]) * (1 - t)
            soft = soft - soft.mean((0, 1)) + tone
        grain = cv2.resize(r.normal(0, 1, (n // 2, n // int(r.integers(2, 12)))).astype(np.float32), (n, n), interpolation=cv2.INTER_LINEAR)
        for _ in range(int(r.integers(0, 7))):  # creases or board lines
            a, b = r.integers(0, n, 2), r.integers(0, n, 2)
            cv2.line(grain, tuple(map(int, a)), tuple(map(int, b)), float(r.uniform(-6, 0)), int(r.integers(1, 4)))
        grain = cv2.GaussianBlur(grain, (0, 0), 1)
        return np.clip(soft + grain[..., None] * r.uniform(1, 8), 0, 255).astype(np.uint8)

    def polygon(self, r):
        """Triangular or angular debris with real beach texture."""
        n, s = r.integers(3, 6), 120
        a = np.sort(r.uniform(0, 2 * np.pi, n))
        rad = r.uniform(0.55, 1, n) * s / 2
        pts = np.stack([s / 2 + rad * np.cos(a), s / 2 + rad * np.sin(a)], 1).astype(np.int32)
        m = np.zeros((s, s), np.uint8)
        cv2.fillPoly(m, [pts], 255)
        m = (cv2.GaussianBlur(m, (0, 0), r.uniform(1, 6)) > 127).astype(np.uint8) * 255
        tex = cv2.resize(self.background(r)[:r.integers(30, 200), :r.integers(30, 200)], (s, s)).astype(np.float32)
        tex = tex * 0.5 + tex.mean((0, 1)) * 0.5
        return np.dstack([np.clip(tex * r.uniform(0.2, 1.3), 0, 255).astype(np.uint8), m])

    def transform(self, rgba, r, long_side):
        h, w = rgba.shape[:2]
        k = long_side / max(h, w)
        m = cv2.getRotationMatrix2D((w / 2, h / 2), r.uniform(0, 360), k)
        m[:, :2] = m[:, :2] @ np.array([[r.uniform(0.75, 1.1), r.uniform(-0.2, 0.2)], [0, r.uniform(0.85, 1.1)]])
        if r.random() < 0.5:
            m[:, 0] *= -1
        c = np.array([[0, 0], [w, 0], [w, h], [0, h]], float) @ m[:, :2].T
        lo, hi = c.min(0), c.max(0)
        m[:, 2] = -lo
        size = tuple(np.maximum(np.ceil(hi - lo).astype(int), 2))
        pre = rgba.astype(np.float32)
        pre[..., :3] *= pre[..., 3:] / 255
        if k < 0.6:
            pre = cv2.GaussianBlur(pre, (0, 0), 0.4 / k)
        o = cv2.warpAffine(pre, m, size, flags=cv2.INTER_LINEAR)
        alpha = np.clip(o[..., 3], 0, 255)
        rgb = np.where(alpha[..., None] > 4, o[..., :3] / np.maximum(alpha[..., None], 1) * 255, 0)
        return rgb, alpha / 255

    def recolor(self, rgb, a, bg_mean, r):
        px = rgb[a > 0.5]
        if len(px) < 5:
            return rgb
        g = rgb.mean(2, keepdims=True)
        rgb = g + (rgb - g) * r.uniform(0.2, 1.2)
        mean = px.mean()
        # Trays are lit from behind, so contrast is softened and overall lightness spans black to bone.
        target = r.choice([r.uniform(18, 70), r.uniform(60, 130), r.uniform(120, 215)], p=[0.45, 0.35, 0.2])
        bg = bg_mean.mean()
        if abs(target - bg) < 25:  # keep a labeled tooth visible to a person
            target = bg + (25 if (target > bg and bg < 190) or bg < 50 else -25) * r.uniform(1, 2)
        rgb = (rgb - mean) * r.uniform(0.6, 1.1) + target
        tint = bg_mean / max(bg_mean.mean(), 1)
        return np.clip(rgb * (1 + (tint - 1) * r.uniform(0.2, 1.0)), 0, 255)

    def bury(self, a, r):
        h, w = a.shape
        t = r.uniform(0, 2 * np.pi)
        yy, xx = np.mgrid[:h, :w]
        d = (xx - w / 2) * np.cos(t) + (yy - h / 2) * np.sin(t)
        rough = cv2.resize(r.normal(0, 1, (max(2, h // 6), max(2, w // 6))).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
        d = d + rough * max(h, w) * 0.06
        cut = np.quantile(d[a > 0.5], r.uniform(0.1, 0.45)) if (a > 0.5).any() else 0
        return a * np.clip((d - cut) / 1.2 + 0.5, 0, 1)

    def paste(self, img, rgba, r, long_side, used, tooth):
        rgb, a = self.transform(rgba, r, long_side)
        if r.random() < (0.35 if tooth else 0.2):
            a = self.bury(a, r)
        ys, xs = np.where(a > 0.5)
        if len(ys) < 25:
            return None
        h, w = a.shape
        S = self.size
        for _ in range(12):
            x, y = int(r.integers(-w // 6, max(1 - w // 6, S - w + w // 6) + 1)), int(r.integers(-h // 6, max(1 - h // 6, S - h + h // 6) + 1))
            box = (max(0, x + xs.min()), max(0, y + ys.min()), min(S, x + xs.max() + 1), min(S, y + ys.max() + 1))
            full = (xs.max() - xs.min() + 1) * (ys.max() - ys.min() + 1)
            if (box[2] - box[0]) * (box[3] - box[1]) < 0.6 * full or box[2] <= box[0] or box[3] <= box[1]:
                continue
            if all(min(box[2], u[2]) - max(box[0], u[0]) < 0.12 * (box[2] - box[0]) or min(box[3], u[3]) - max(box[1], u[1]) < 0.12 * (box[3] - box[1]) for u in used):
                break
        else:
            return None
        X0, Y0, X1, Y1 = max(0, x), max(0, y), min(S, x + w), min(S, y + h)
        sx, sy = slice(X0 - x, X1 - x), slice(Y0 - y, Y1 - y)
        reg = img[Y0:Y1, X0:X1]
        rgb = self.recolor(rgb, a, reg.reshape(-1, 3).mean(0), r)
        if r.random() < 0.65:  # contact shadow
            o = r.uniform(0.02, 0.12) * long_side
            t = r.uniform(0, 2 * np.pi)
            sh = cv2.warpAffine(a, np.float32([[1, 0, o * np.cos(t)], [0, 1, o * np.sin(t)]]), (w, h))
            sh = cv2.GaussianBlur(sh, (0, 0), max(0.6, o * 0.6)) * r.uniform(0.2, 0.6)
            reg *= 1 - sh[sy, sx, None]
        if r.random() < 0.5:
            a = cv2.GaussianBlur(a, (0, 0), r.uniform(0.3, 0.9))
        al = a[sy, sx, None]
        reg[:] = reg * (1 - al) + rgb[sy, sx] * al
        used.append(box)
        return box

    def sample(self, seed):
        r = np.random.default_rng(seed)
        img = self.background(r).astype(np.float32)
        used, boxes = [], []
        if r.random() < 0.3:  # shell hash: many small fragments, as on a shelly beach
            unit = r.uniform(8, 26)
            for _ in range(int(r.integers(12, 45))):
                src = self.polygon(r) if r.random() < 0.15 else self.debris[r.integers(len(self.debris))]
                self.paste(img, src, r, float(np.clip(unit * r.lognormal(0, 0.4), 6, 60)), [], False)
        n = r.choice([0, 1, 2, 3, 4], p=[0.3, 0.4, 0.15, 0.1, 0.05])
        jobs = [True] * n + [False] * int(r.integers(0, 6))
        r.shuffle(jobs)
        base = r.uniform(110, 210) if r.random() < 0.3 else np.exp(r.uniform(np.log(18), np.log(170)))
        for tooth in jobs:
            size = float(np.clip(base * r.uniform(0.6, 1.5), 13, 215))
            src = self.tooth(r, size) if tooth else self.polygon(r) if r.random() < 0.3 else self.debris[r.integers(len(self.debris))]
            b = self.paste(img, src, r, size, used, tooth)
            if tooth and b:
                boxes.append(b)
        img = np.clip((img - 128) * r.uniform(0.7, 1.25) + 128 + r.uniform(-35, 35), 0, 255) * r.uniform(0.9, 1.1, 3)
        if r.random() < 0.35:
            img = cv2.GaussianBlur(img, (0, 0), r.uniform(0.4, 1.3))
        img = np.clip(img + r.normal(0, r.uniform(0, 7), img.shape), 0, 255).astype(np.uint8)
        if r.random() < 0.6:
            img = cv2.imdecode(cv2.imencode('.jpg', img, [1, int(r.integers(45, 95))])[1], 1)
        return img[..., ::-1].copy(), np.array(boxes, np.float32).reshape(-1, 4)


if __name__ == '__main__':
    import sys, time
    s = Synth()
    print(len(s.bg), 'backgrounds', len(s.teeth), 'teeth', len(s.debris), 'debris')
    t = time.time()
    tiles = []
    for i in range(48):
        im, b = s.sample(i)
        im = im[..., ::-1].copy()
        for x1, y1, x2, y2 in b.astype(int):
            cv2.rectangle(im, (x1, y1), (x2, y2), (0, 255, 0), 1)
        tiles.append(im)
    print((time.time() - t) / 48 * 1000, 'ms each')
    cv2.imwrite(sys.argv[1], np.vstack([np.hstack(tiles[i:i + 8]) for i in range(0, 48, 8)]))
