"""Automated mobile viewport & simulated camera browser verification for SharkToothFinder."""

import functools
import http.server
import json
import socketserver
import tempfile
import threading
from pathlib import Path

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright


class BasePathHandler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path: str) -> str:
        prefix = "/SharkToothFinder"
        if path.startswith(prefix):
            path = path[len(prefix) :] or "/"
        return super().translate_path(path)

    def log_message(self, format: str, *args) -> None:
        pass


def sand_with_teeth(width: int, height: int, teeth: list[tuple[int, int, int]]) -> Image.Image:
    """Real museum tooth (see ml/fixtures/README.md) on grainy sand. Each tooth is centre x, top, height."""
    grain = np.random.default_rng(7).normal(0, 7, (height, width, 1))
    img = Image.fromarray(np.clip(np.array([206, 190, 160]) + grain, 0, 255).astype("uint8"))
    tooth = Image.open(Path(__file__).parent / "fixtures" / "fossil-tooth.png").convert("RGBA")
    for cx, top, tall in teeth:
        piece = tooth.resize((round(tooth.width * tall / tooth.height), tall), Image.LANCZOS)
        img.paste(piece, (cx - piece.width // 2, top), piece)
    return img


def make_synthetic_photo(path: Path, width: int, height: int, teeth: list[tuple[int, int, int]]) -> None:
    sand_with_teeth(width, height, teeth).save(path, format="PNG")


def run_tests() -> None:
    dist_dir = Path("dist-private").resolve()
    if not dist_dir.exists():
        raise RuntimeError(f"dist directory not found at {dist_dir}")

    handler = functools.partial(BasePathHandler, directory=str(dist_dir))
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()

    results = {
        "mode": "automated_mobile_viewport_and_simulated_camera",
        "viewport": "390x844",
        "pageLoaded": False,
        "cameraPermissionAndSimulatedStream": False,
        "multiPhotoUpload": False,
        "batchFilmstripAndOverlays": False,
        "loupeMagnification": False,
        "collectionWorkflow": False,
        "damagedPhotoExplained": False,
        "privacyLink": False,
        "consoleErrors": [],
    }

    try:
        with tempfile.TemporaryDirectory() as tmp:
            p1 = Path(tmp) / "beach_1.png"
            p2 = Path(tmp) / "beach_2.png"
            make_synthetic_photo(p1, 1400, 900, [(500, 330, 230)])
            make_synthetic_photo(p2, 1400, 900, [(850, 370, 220)])

            with sync_playwright() as p:
                browser = p.chromium.launch(
                    headless=True,
                    args=[
                        "--use-fake-ui-for-media-stream",
                        "--use-fake-device-for-media-stream",
                    ],
                )
                context = browser.new_context(
                    viewport={"width": 390, "height": 844},
                    has_touch=True,
                    is_mobile=True,
                    permissions=["camera"],
                )
                page = context.new_page()
                page.on("pageerror", lambda err: results["consoleErrors"].append(str(err)))

                url = f"http://127.0.0.1:{port}/SharkToothFinder/"
                page.goto(url, wait_until="networkidle", timeout=30000)
                page.wait_for_timeout(600)
                page.get_by_text("Got it").click()
                results["pageLoaded"] = page.get_by_role("button", name="Start Scan").is_visible(timeout=10000)

                # 1. Test camera permission + simulated live scan toggle
                if page.locator("text=Enable Camera").is_visible():
                    try:
                        page.locator("text=Enable Camera").click(timeout=3000)
                        page.wait_for_timeout(600)
                    except Exception:
                        pass

                page.get_by_role("button", name="Start Scan").click()
                page.wait_for_timeout(600)
                has_pause = page.get_by_role("button", name="Pause Scan").is_visible()
                has_video = page.locator("video").count() > 0
                results["cameraPermissionAndSimulatedStream"] = bool(has_pause or has_video)
                if has_pause:
                    page.get_by_role("button", name="Pause Scan").click()

                # 2. Test multi-photo upload (Photo button -> file chooser with 2 adjacent photos)
                with page.expect_file_chooser(timeout=10000) as fc_info:
                    page.get_by_text("Photo", exact=True).click()
                fc = fc_info.value
                fc.set_files([str(p1), str(p2)])

                # Wait for tiled scan + cross-image deduplication status
                page.locator("text=2 photos:").wait_for(timeout=90000)
                results["multiPhotoUpload"] = True

                # 3. Verify batch filmstrip & detection overlay badge (T-01)
                overlay_badge = page.get_by_test_id("mark-T-01").first
                overlay_badge.wait_for(timeout=10000)
                results["batchFilmstripAndOverlays"] = overlay_badge.is_visible()

                # 4. Open LoupeModal magnification & save to collection
                overlay_badge.click()
                page.locator("text=Save to my finds").wait_for(timeout=10000)
                if page.locator("text=4x").is_visible():
                    page.locator("text=4x").click()
                results["loupeMagnification"] = True

                # A quick second tap must not save the find twice.
                page.locator("text=Save to my finds").dblclick()
                page.wait_for_timeout(500)

                # 5. Navigate to Collection tab and verify saved entry
                page.get_by_role("button", name="My finds").click()
                page.wait_for_timeout(600)
                body_text = page.locator("body").inner_text()
                results["collectionWorkflow"] = "1 find on 1 day" in body_text and "Find from" in body_text

                # 6. The privacy policy can be reached inside the app
                page.get_by_role("button", name="Guide").click()
                results["privacyLink"] = page.get_by_role("link", name="Privacy policy").count() == 1

                # 7. A damaged photo is explained, and the next photo still works
                page.get_by_role("button", name="Scanner").click()
                broken = Path(tmp) / "broken.jpg"
                broken.write_bytes(b"\xff\xd8\xff\xe0 this is not a picture")
                for photo, answer in ((broken, "No photo could be analyzed"), (p1, "1 possible tooth")):
                    with page.expect_file_chooser(timeout=10000) as fc_info:
                        page.get_by_text("Photo", exact=True).click()
                    fc_info.value.set_files([str(photo)])
                    page.get_by_text(answer).wait_for(timeout=90000)
                results["damagedPhotoExplained"] = True

                browser.close()
    finally:
        httpd.shutdown()

    print(json.dumps(results, indent=2))
    all_ok = all(
        [
            results["pageLoaded"],
            results["cameraPermissionAndSimulatedStream"],
            results["multiPhotoUpload"],
            results["batchFilmstripAndOverlays"],
            results["loupeMagnification"],
            results["collectionWorkflow"],
            results["damagedPhotoExplained"],
            results["privacyLink"],
        ]
    )
    if not all_ok:
        raise SystemExit(1)


if __name__ == "__main__":
    run_tests()
