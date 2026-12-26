"""Live scan check with a SIMULATED camera: a real museum tooth pasted on sand.

Proves that live frames reach the detector, that the box is drawn over the tooth
after the preview is cropped, and that a saved find keeps its photo after a
reload. It does not measure accuracy on real beaches or real phone cameras.
"""

import functools
import io
import json
import socketserver
import sys
import tempfile
import threading
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

from test_mobile_browser import BasePathHandler, sand_with_teeth

W, H = 640, 480
# Off centre, so a box drawn without the crop correction misses it.
TOOTH = (365, 130, 210)  # centre x, top, height


def write_camera_video(path: Path) -> None:
    img = sand_with_teeth(W, H, [TOOTH])
    y, cb, cr = img.convert("YCbCr").split()
    half_size = (W // 2, H // 2)
    frame = y.tobytes() + cb.resize(half_size).tobytes() + cr.resize(half_size).tobytes()
    with path.open("wb") as f:
        f.write(f"YUV4MPEG2 W{W} H{H} F10:1 Ip A1:1 C420jpeg\n".encode())
        for _ in range(10):
            f.write(b"FRAME\n" + frame)


def tooth_centre_on_screen(png: bytes, area: dict) -> tuple[float, float]:
    """Finds the tooth in the actual screenshot, so mirroring or cropping
    of the preview is measured rather than assumed."""
    img = Image.open(io.BytesIO(png)).convert("L")
    # Leave out the camera buttons on the right and the status text below.
    left, top = area["x"] + 12, area["y"] + 12
    right, bottom = area["x"] + area["width"] - 75, area["y"] + area["height"] - 80
    region = img.crop((int(left), int(top), int(right), int(bottom)))
    x0, y0, x1, y1 = region.point(lambda v: 255 if v < 70 else 0).getbbox()
    return int(left) + (x0 + x1) / 2, int(top) + (y0 + y1) / 2


def main() -> None:
    handler = functools.partial(BasePathHandler, directory=str(Path("dist").resolve()))
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{httpd.server_address[1]}/SharkToothFinder/"
    shots = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    errors: list[str] = []

    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        video = Path(tmp) / "camera.y4m"
        write_camera_video(video)
        browser = p.chromium.launch(
            args=[
                "--use-fake-ui-for-media-stream",
                "--use-fake-device-for-media-stream",
                f"--use-file-for-fake-video-capture={video}",
            ]
        )
        page = browser.new_context(
            viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, permissions=["camera"]
        ).new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url, wait_until="networkidle")
        page.wait_for_timeout(1000)
        page.get_by_text("Got it").click()
        page.wait_for_timeout(500)
        view = page.locator("video").bounding_box()
        tooth_x, tooth_y = tooth_centre_on_screen(page.screenshot(), view)
        page.get_by_role("button", name="Start Scan").click()

        target = page.get_by_label("Inspect candidate T-01")
        target.wait_for(timeout=45000)
        page.wait_for_timeout(1500)
        if shots:
            page.screenshot(path=str(shots / "live.png"))

        box = target.bounding_box()
        offset = (
            round(box["x"] + box["width"] / 2 - tooth_x),
            round(box["y"] + box["height"] / 2 - tooth_y),
        )
        tracks = page.get_by_label("Inspect candidate").count()

        target.click()
        page.get_by_text("Save to my finds").wait_for()
        page.wait_for_timeout(400)
        if shots:
            page.screenshot(path=str(shots / "loupe.png"))
        page.get_by_text("Save to my finds").click()
        page.get_by_text("to your finds").wait_for()

        page.reload(wait_until="networkidle")
        saved = json.loads(
            page.evaluate("() => localStorage.getItem('@sharktoothfinder/collection_v1')")
        )
        page.get_by_role("button", name="My finds").click()
        shown = page.get_by_text("1 find on 1 day").is_visible()
        browser.close()
    httpd.shutdown()

    result = {
        "camera": "simulated",
        "boxOffsetPx": offset,
        "tracksShown": tracks,
        "findsAfterReload": len(saved),
        "photoStored": str(saved[0]["photoUri"]).startswith("data:image/jpeg"),
        "locationStoredWithoutOptIn": saved[0]["location"] is not None,
        "collectionShown": shown,
        "pageErrors": errors,
    }
    print(json.dumps(result, indent=2))
    assert max(abs(offset[0]), abs(offset[1])) <= 20, "box is not over the tooth"
    assert tracks == 1, "one tooth should produce one track"
    assert len(saved) == 1 and result["photoStored"] and shown
    assert not result["locationStoredWithoutOptIn"] and not errors


if __name__ == "__main__":
    main()
