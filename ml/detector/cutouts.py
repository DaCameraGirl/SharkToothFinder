"""Cut single objects out of plain-background photos into RGBA files for later review.

Usage: python ml/detector/cutouts.py <image-folder> <out-folder> [file-stem ...]
"""
import pathlib, sys
import cv2
import numpy as np


def plain_background_objects(bgr, min_side=22):
    h, w = bgr.shape[:2]
    lab = cv2.cvtColor(cv2.GaussianBlur(bgr, (3, 3), 0), cv2.COLOR_BGR2LAB).astype(np.float32)
    # Background color: the most common coarse color, refined, then a smooth field to follow uneven lighting.
    q = (lab // 12).astype(np.int32)
    keys = q[..., 0] * 10000 + q[..., 1] * 100 + q[..., 2]
    vals, counts = np.unique(keys, return_counts=True)
    near = np.linalg.norm(lab - np.median(lab[keys == vals[counts.argmax()]], axis=0), axis=2) < 30
    if near.mean() < 0.3:
        return []
    weight = near.astype(np.float32)
    k = (0, 0)
    sigma = max(h, w) / 24
    blur = cv2.GaussianBlur(weight, k, sigma) + 1e-3
    field = np.dstack([cv2.GaussianBlur(lab[..., c] * weight, k, sigma) / blur for c in range(3)])
    dist = np.linalg.norm((lab - field) * (0.8, 1.3, 1.3), axis=2)
    noise = np.percentile(dist[near], 90)
    mask = (dist > max(13, noise * 1.6)).astype(np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    found = []
    for c in cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0]:
        x, y, bw, bh = cv2.boundingRect(c)
        area = cv2.contourArea(c)
        solidity = area / max(1, cv2.contourArea(cv2.convexHull(c)))
        if min(bw, bh) < min_side or max(bw, bh) > 0.9 * max(h, w) or max(bw, bh) / min(bw, bh) > 5:
            continue
        if x <= 1 or y <= 1 or x + bw >= w - 1 or y + bh >= h - 1 or solidity < 0.45 or area / (bw * bh) > 0.86:
            continue  # touching the edge, ragged, or a rectangular label
        m = np.zeros((bh, bw), np.uint8)
        cv2.drawContours(m, [c - (x, y)], -1, 255, -1)
        m = cv2.GaussianBlur(cv2.erode(m, np.ones((3, 3), np.uint8)), (3, 3), 0)
        found.append((np.dstack([bgr[y:y + bh, x:x + bw], m]), (x, y, bw, bh)))
    return found


if __name__ == '__main__':
    src, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    total = 0
    for f in sorted(src.glob('*.jpg')):
        if sys.argv[3:] and f.stem not in sys.argv[3:]:
            continue
        img = cv2.imread(str(f))
        k = 1100 / max(img.shape[:2])
        if k < 1:
            img = cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
        for i, (rgba, (x, y, w, h)) in enumerate(plain_background_objects(img)):
            cv2.imwrite(str(out / f'{f.stem}@{x}_{y}_{w}_{h}.png'), rgba)
            total += 1
    print(total)
