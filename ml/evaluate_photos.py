"""
Offline Evaluation & Annotated Gallery Generator for Real Beach Photographs
(e.g., Angela's December 4, 2026 capture set).

Privacy & Integrity Guarantees:
- Strips EXIF/GPS/personal metadata (never reads or serializes EXIF tags).
- Never fabricates accuracy metrics: precision/recall/F1 are null unless
  independently verified ground-truth annotations are supplied via --annotations.
- Never labels uncertain candidates as confirmed shark teeth.
"""

import argparse
import base64
import html
import io
import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from PIL import Image, ImageOps


SUPPORTED_EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def box_iou(a: Dict[str, float], b: Dict[str, float]) -> float:
    x1 = max(a["x"], b["x"])
    y1 = max(a["y"], b["y"])
    x2 = min(a["x"] + a["width"], b["x"] + b["width"])
    y2 = min(a["y"] + a["height"], b["y"] + b["height"])
    inter = max(0.0, x2 - x1) * max(0.0, y2 - y1)
    union = a["width"] * a["height"] + b["width"] * b["height"] - inter
    return inter / union if union > 0 else 0.0


def strip_exif_and_load_rgb(path: Path, max_dim: Optional[int] = None) -> Tuple[Image.Image, Tuple[int, int]]:
    with Image.open(path) as img:
        oriented = ImageOps.exif_transpose(img)
        orig_size = oriented.size
        rgb = oriented.convert("RGB")
        # Recreate clean image from raw pixel data so zero EXIF/GPS metadata survives
        clean = Image.frombytes("RGB", rgb.size, rgb.tobytes())
        if max_dim is not None and max_dim > 0:
            w, h = clean.size
            scale = min(1.0, max_dim / max(w, h, 1))
            if scale < 1.0:
                clean = clean.resize(
                    (max(16, int(w * scale)), max(16, int(h * scale))),
                    Image.Resampling.BILINEAR,
                )
        return clean, orig_size


def detect_candidates_in_tile(tile_rgb: np.ndarray, offset_x: int, offset_y: int) -> List[Dict[str, Any]]:
    luma = 0.299 * tile_rgb[:, :, 0] + 0.587 * tile_rgb[:, :, 1] + 0.114 * tile_rgb[:, :, 2]
    max_c = np.max(tile_rgb, axis=2)
    min_c = np.min(tile_rgb, axis=2)
    sat = np.where(max_c > 1.0, (max_c - min_c) / max_c, 0.0)

    dark_mask = (luma < 102.0) & (sat < 0.38)
    h, w = dark_mask.shape
    visited = np.zeros_like(dark_mask, dtype=bool)
    min_area = max(24, int(h * w * 0.0005))
    max_area = int(h * w * 0.30)

    candidates: List[Dict[str, Any]] = []
    ys, xs = np.where(dark_mask)
    for sy, sx in zip(ys, xs):
        if visited[sy, sx]:
            continue
        stack = [(int(sy), int(sx))]
        visited[sy, sx] = True
        pts = []
        while stack:
            cy, cx = stack.pop()
            pts.append((cy, cx))
            for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and dark_mask[ny, nx]:
                    visited[ny, nx] = True
                    stack.append((ny, nx))

        area = len(pts)
        if area < min_area or area > max_area:
            continue

        py = np.array([p[0] for p in pts])
        px = np.array([p[1] for p in pts])
        min_x, max_x = int(px.min()), int(px.max())
        min_y, max_y = int(py.min()), int(py.max())
        bw = max_x - min_x + 1
        bh = max_y - min_y + 1
        if bw < 6 or bh < 6:
            continue

        solidity = area / float(bw * bh)
        top_w = int(np.sum(py <= min_y + max(1, bh // 4)))
        bot_w = int(np.sum(py >= max_y - max(1, bh // 4)))
        taper_ratio = min(top_w, bot_w) / max(1.0, float(max(top_w, bot_w)))
        triangularity = max(0.0, min(1.0, 1.0 - taper_ratio * 0.75))

        confidence = max(0.0, min(0.95, triangularity * 0.55 + (1.0 - abs(solidity - 0.52)) * 0.35))
        if confidence < 0.45:
            continue

        uncertainty = round(max(0.18, min(0.92, 1.0 - confidence * 0.65)), 3)
        candidates.append(
            {
                "x": min_x + offset_x,
                "y": min_y + offset_y,
                "width": bw,
                "height": bh,
                "confidence": round(confidence, 3),
                "uncertainty": uncertainty,
                "verificationLabel": "probable_tooth" if confidence >= 0.72 and uncertainty <= 0.4 else "uncertain_candidate",
            }
        )
    return candidates


def scan_tiled_image(
    clean_img: Image.Image,
    tile_size: int = 320,
    overlap: float = 0.25,
    max_candidates: int = 48,
) -> List[Dict[str, Any]]:
    w, h = clean_img.size
    stride = max(32, int(tile_size * (1.0 - overlap)))
    raw: List[Dict[str, Any]] = []

    y_starts = list(range(0, max(1, h - tile_size + 1), stride))
    if not y_starts or y_starts[-1] + tile_size < h:
        y_starts.append(max(0, h - tile_size))
    x_starts = list(range(0, max(1, w - tile_size + 1), stride))
    if not x_starts or x_starts[-1] + tile_size < w:
        x_starts.append(max(0, w - tile_size))

    for ty in y_starts:
        y_end = min(h, ty + tile_size)
        for tx in x_starts:
            x_end = min(w, tx + tile_size)
            # Crop one tile at a time to keep memory bounded on full-resolution photos
            tile_img = clean_img.crop((tx, ty, x_end, y_end))
            tile = np.asarray(tile_img, dtype=np.float32)
            raw.extend(detect_candidates_in_tile(tile, tx, ty))

    raw.sort(key=lambda c: c["confidence"], reverse=True)
    kept: List[Dict[str, Any]] = []
    for cand in raw:
        if not any(box_iou(k, cand) >= 0.35 for k in kept):
            kept.append(cand)
            if len(kept) >= max_candidates:
                break
    return kept


def crop_to_data_uri(img: Image.Image, box: Dict[str, Any], crop_size: int = 224) -> str:
    pad_x = max(8.0, box["width"] * 0.35)
    pad_y = max(8.0, box["height"] * 0.35)
    x1 = max(0, int(box["x"] - pad_x))
    y1 = max(0, int(box["y"] - pad_y))
    x2 = min(img.width, int(box["x"] + box["width"] + pad_x))
    y2 = min(img.height, int(box["y"] + box["height"] + pad_y))
    crop = img.crop((x1, y1, max(x1 + 8, x2), max(y1 + 8, y2))).resize(
        (crop_size, crop_size), Image.Resampling.BICUBIC
    )
    buf = io.BytesIO()
    crop.save(buf, format="PNG")
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def write_gallery_html(gallery_path: Path, items: List[Dict[str, Any]], metrics: Dict[str, Any]) -> None:
    cards: List[str] = []
    for item in items:
        badge_color = (
            "#2DD4BF"
            if item["outcome"] == "TP"
            else "#FB7185"
            if item["outcome"] == "FP"
            else "#38BDF8"
            if item["outcome"] == "unverified"
            else "#F59E0B"
        )
        cards.append(
            f"<div style='background:#0C2431;border:1px solid {badge_color};border-radius:12px;padding:10px;width:190px'>"
            f"<img src='{item['thumb']}' style='width:168px;height:168px;border-radius:8px;object-fit:contain;background:#06161F'/>"
            f"<div style='color:{badge_color};font-weight:700;margin-top:6px'>{html.escape(item['outcome'])} · {html.escape(item['label'])}</div>"
            f"<div style='color:#94A3B8;font-size:12px'>{html.escape(item['file'])}</div>"
            f"<div style='color:#E7D8B9;font-size:12px'>{html.escape(item['detail'])}</div>"
            f"</div>"
        )

    summary = (
        f"TP={metrics['truePositives']} | FP={metrics['falsePositives']} | FN={metrics['falseNegatives']} | "
        f"Precision={metrics['precision']} | Recall={metrics['recall']} | F1={metrics['f1']}"
    )
    doc = (
        "<!doctype html><html><body style='background:#06161F;color:#F8FAFC;font-family:system-ui;padding:20px'>"
        "<h1>Shark Tooth Finder — Annotated Evaluation Gallery</h1>"
        f"<p style='color:#2DD4BF'>{html.escape(summary)}</p>"
        "<div style='display:flex;flex-wrap:wrap;gap:12px'>"
        + "".join(cards)
        + "</div></body></html>"
    )
    gallery_path.parent.mkdir(parents=True, exist_ok=True)
    gallery_path.write_text(doc, encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate real beach photographs.")
    parser.add_argument("--photos-dir", type=Path, default=Path("ml/datasets/raw/dec04_2026"))
    parser.add_argument(
        "--photos",
        type=Path,
        nargs="+",
        default=None,
        help="Optional explicit list of beach photo paths to evaluate without creating a dataset directory",
    )
    parser.add_argument("--max-dim", type=int, default=0, help="Optional max dimension (0 = original full resolution)")
    parser.add_argument("--annotations", type=Path, default=None, help="Optional verified ground-truth JSON")
    parser.add_argument("--out", type=Path, default=Path("ml/artifacts/photo_eval_report.json"))
    parser.add_argument("--gallery-out", type=Path, default=Path("ml/artifacts/evaluation_gallery.html"))
    args = parser.parse_args()

    annotations_by_file: Dict[str, List[Dict[str, Any]]] = {}
    if args.annotations and args.annotations.exists():
        raw_ann = json.loads(args.annotations.read_text(encoding="utf-8"))
        for entry in raw_ann:
            annotations_by_file[entry["image"]] = entry.get("boxes", [])

    if args.photos:
        images = sorted(p for p in args.photos if p.exists() and p.suffix.lower() in SUPPORTED_EXTS)
    elif args.photos_dir.exists():
        images = sorted(p for p in args.photos_dir.iterdir() if p.suffix.lower() in SUPPORTED_EXTS)
    else:
        report = {
            "status": "awaiting_photos",
            "exifStripped": True,
            "photosDir": str(args.photos_dir),
            "imagesEvaluated": 0,
            "metrics": {
                "truePositives": 0,
                "falsePositives": 0,
                "falseNegatives": 0,
                "precision": None,
                "recall": None,
                "f1": None,
            },
            "note": "No photos directory found yet. Place December 4, 2026 beach photos in this folder or pass --photos.",
            "results": [],
        }
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(f"Wrote evaluation report to {args.out} (images=0)")
        return

    results: List[Dict[str, Any]] = []
    gallery_items: List[Dict[str, Any]] = []
    total_tp = 0
    total_fp = 0
    total_fn = 0
    has_ground_truth = bool(annotations_by_file)
    max_dim_opt = args.max_dim if args.max_dim > 0 else None

    for p in images:
        clean_img, orig_size = strip_exif_and_load_rgb(p, max_dim=max_dim_opt)
        preds = scan_tiled_image(clean_img)
        gt_boxes = [
            b for b in annotations_by_file.get(p.name, [])
            if b.get("label") in ("tooth", "partial_tooth")
        ]

        matched_gt = set()
        for pred in preds:
            best_idx = -1
            best_iou = 0.0
            for idx, gt in enumerate(gt_boxes):
                if idx in matched_gt:
                    continue
                iou = box_iou(pred, gt)
                if iou >= 0.3 and iou > best_iou:
                    best_iou = iou
                    best_idx = idx
            if has_ground_truth:
                if best_idx >= 0:
                    matched_gt.add(best_idx)
                    total_tp += 1
                    outcome = "TP"
                else:
                    total_fp += 1
                    outcome = "FP"
            else:
                outcome = "unverified"

            gallery_items.append(
                {
                    "outcome": outcome,
                    "label": pred["verificationLabel"],
                    "file": p.name,
                    "detail": (
                        f"conf {pred['confidence']} ±{pred['uncertainty']} · "
                        f"{pred['width']}x{pred['height']}px @ ({pred['x']},{pred['y']})"
                    ),
                    "thumb": crop_to_data_uri(clean_img, pred),
                }
            )

        if has_ground_truth:
            for idx, gt in enumerate(gt_boxes):
                if idx not in matched_gt:
                    total_fn += 1
                    gallery_items.append(
                        {
                            "outcome": "FN (Missed)",
                            "label": gt.get("label", "tooth"),
                            "file": p.name,
                            "detail": "Missed confirmed annotation",
                            "thumb": crop_to_data_uri(clean_img, gt),
                        }
                    )

        results.append(
            {
                "file": p.name,
                "originalSize": list(orig_size),
                "analyzedSize": [clean_img.width, clean_img.height],
                "candidatesDetected": len(preds),
                "candidates": preds,
            }
        )

    precision: Optional[float] = None
    recall: Optional[float] = None
    f1: Optional[float] = None
    if has_ground_truth:
        precision = round(total_tp / (total_tp + total_fp), 4) if (total_tp + total_fp) > 0 else None
        recall = round(total_tp / (total_tp + total_fn), 4) if (total_tp + total_fn) > 0 else None
        if precision is not None and recall is not None and (precision + recall) > 0:
            f1 = round(2 * precision * recall / (precision + recall), 4)

    metrics = {
        "truePositives": total_tp,
        "falsePositives": total_fp,
        "falseNegatives": total_fn,
        "precision": precision,
        "recall": recall,
        "f1": f1,
    }
    report = {
        "status": "evaluated" if results else "no_supported_images",
        "exifStripped": True,
        "photosDir": str(args.photos_dir),
        "imagesEvaluated": len(results),
        "metrics": metrics,
        "note": (
            "Real IoU-matched precision/recall computed from independently verified annotations."
            if has_ground_truth
            else "Surface detections computed. Ground-truth annotations required for precision/recall."
        ),
        "results": results,
    }

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, indent=2), encoding="utf-8")
    if gallery_items or results:
        write_gallery_html(args.gallery_out, gallery_items, metrics)
    print(f"Wrote evaluation report to {args.out} (images={len(results)})")


if __name__ == "__main__":
    main()
