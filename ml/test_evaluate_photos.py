"""Unit tests for offline full-resolution photo evaluation and unverified gallery generation."""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image, ImageDraw


def make_synthetic_beach_photo(
    path: Path,
    width: int,
    height: int,
    teeth: list[tuple[int, int, int, int]],
) -> None:
    """Create a synthetic sand-colored beach photo with dark triangular shark teeth."""
    img = Image.new("RGB", (width, height), (212, 195, 164))
    draw = ImageDraw.Draw(img)
    for cx, top_y, half_w, tooth_h in teeth:
        draw.polygon(
            [
                (cx, top_y),
                (cx - half_w, top_y + tooth_h),
                (cx + half_w, top_y + tooth_h),
            ],
            fill=(28, 30, 36),
        )
    # Attach dummy EXIF bytes to verify EXIF stripping
    exif = img.getexif()
    exif[271] = "TestCamera"
    img.save(path, format="JPEG", exif=exif)


class TestEvaluatePhotos(unittest.TestCase):
    def test_full_res_and_unverified_gallery_without_annotations(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            photo_a = tmp_dir / "beach_a.jpg"
            photo_b = tmp_dir / "beach_b.jpg"
            # >1280px resolution to verify no downscaling occurs
            make_synthetic_beach_photo(photo_a, 2400, 1600, [(600, 500, 26, 48)])
            # Two nearby teeth near a 320px tile seam (x=305 and x=375)
            make_synthetic_beach_photo(photo_b, 800, 600, [(305, 240, 20, 40), (375, 240, 20, 40)])

            report_path = tmp_dir / "report.json"
            gallery_path = tmp_dir / "gallery.html"

            proc = subprocess.run(
                [
                    sys.executable,
                    "ml/evaluate_photos.py",
                    "--photos",
                    str(photo_a),
                    str(photo_b),
                    "--out",
                    str(report_path),
                    "--gallery-out",
                    str(gallery_path),
                ],
                capture_output=True,
                text=True,
                check=True,
            )
            self.assertIn("images=2", proc.stdout)

            report = json.loads(report_path.read_text(encoding="utf-8"))
            self.assertEqual(report["status"], "evaluated")
            self.assertTrue(report["exifStripped"])
            self.assertEqual(report["imagesEvaluated"], 2)
            # Metrics must remain null without verified ground-truth annotations
            self.assertIsNone(report["metrics"]["precision"])
            self.assertIsNone(report["metrics"]["recall"])
            self.assertIsNone(report["metrics"]["f1"])

            by_file = {r["file"]: r for r in report["results"]}
            self.assertEqual(by_file["beach_a.jpg"]["originalSize"], [2400, 1600])
            self.assertEqual(by_file["beach_a.jpg"]["analyzedSize"], [2400, 1600])
            self.assertGreaterEqual(by_file["beach_a.jpg"]["candidatesDetected"], 1)
            # Distinct nearby teeth must not be suppressed across overlapping tiles
            self.assertGreaterEqual(by_file["beach_b.jpg"]["candidatesDetected"], 2)

            self.assertTrue(gallery_path.exists())
            gallery_html = gallery_path.read_text(encoding="utf-8")
            self.assertIn("unverified", gallery_html)
            self.assertIn("data:image/png;base64,", gallery_html)


if __name__ == "__main__":
    unittest.main()
