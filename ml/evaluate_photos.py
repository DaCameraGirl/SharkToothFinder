"""
Offline Evaluation Runner for Owner Beach Photographs (e.g., December 4, 2026 set).
Reads real images from a directory, extracts coastal color/edge/region statistics,
and outputs an honest JSON report without fabricating accuracy metrics.
"""

import argparse
import json
from pathlib import Path
from typing import Any, Dict, List

import numpy as np
from PIL import Image


SUPPORTED_EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def analyze_image_surface(path: Path, max_dim: int = 320) -> Dict[str, Any]:
    with Image.open(path) as img:
        rgb = img.convert("RGB")
        w, h = rgb.size
        scale = min(1.0, max_dim / max(w, h, 1))
        nw, nh = max(16, int(w * scale)), max(16, int(h * scale))
        resized = rgb.resize((nw, nh), Image.Resampling.BILINEAR)
        arr = np.asarray(resized, dtype=np.float32)

    luma = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    max_c = np.max(arr, axis=2)
    min_c = np.min(arr, axis=2)
    sat = np.where(max_c > 1.0, (max_c - min_c) / max_c, 0.0)

    glare_ratio = float(np.mean((luma > 218.0) & (sat < 0.2)))
    dark_enamel_ratio = float(np.mean((luma < 105.0) & (sat < 0.35)))
    mean_luma = float(np.mean(luma))

    return {
        "file": path.name,
        "originalSize": [w, h],
        "analyzedSize": [nw, nh],
        "meanLuminance": round(mean_luma, 2),
        "specularGlareRatio": round(glare_ratio, 4),
        "darkMineralizedCandidateRatio": round(dark_enamel_ratio, 4),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate real beach photographs.")
    parser.add_argument(
        "--photos-dir",
        type=Path,
        default=Path("ml/datasets/raw/dec04_2026"),
        help="Directory containing beach photographs",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=Path("ml/artifacts/photo_eval_report.json"),
        help="Output JSON report path",
    )
    args = parser.parse_args()

    if not args.photos_dir.exists():
        report = {
            "status": "awaiting_photos",
            "photosDir": str(args.photos_dir),
            "imagesEvaluated": 0,
            "accuracy": None,
            "note": "No photos directory found yet. Place December 4, 2026 beach photos in this folder to run evaluation.",
            "results": [],
        }
    else:
        images: List[Path] = sorted(
            p for p in args.photos_dir.iterdir() if p.suffix.lower() in SUPPORTED_EXTS
        )
        results = [analyze_image_surface(p) for p in images]
        report = {
            "status": "evaluated" if results else "no_supported_images",
            "photosDir": str(args.photos_dir),
            "imagesEvaluated": len(results),
            "accuracy": None,
            "note": "Surface telemetry computed from real images. Ground-truth labels required to compute precision/recall.",
            "results": results,
        }

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Wrote evaluation report to {args.out} (images={report['imagesEvaluated']})")


if __name__ == "__main__":
    main()
