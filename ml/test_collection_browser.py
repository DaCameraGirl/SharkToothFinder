"""Collection journey in a browser: edit a find, search, back up, delete, restore, reload.

Starts from a find saved by an older version of the app, so it also proves that old finds still open.
"""

import base64
import functools
import io
import json
import socketserver
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

from test_mobile_browser import BasePathHandler, sand_with_teeth

KEY = "@sharktoothfinder/collection_v1"


def old_find() -> dict:
    photo = io.BytesIO()
    sand_with_teeth(400, 300, [(200, 40, 220)]).save(photo, "JPEG")
    return {
        "id": "find_old-1",
        "createdAtIso": "2026-11-02T15:00:00.000Z",
        "updatedAtIso": "2026-11-02T15:00:00.000Z",
        "title": "Old find",
        "speciesId": "isurus_hastalis",
        "speciesName": "Broad-Tooth Mako",
        "confidence": 0.6,
        "uncertainty": 0.2,
        "exposureState": "surface",
        "morphometrics": None,
        "notes": "",
        "photoUri": "data:image/jpeg;base64," + base64.b64encode(photo.getvalue()).decode(),
        "location": {"latitude": 30.12345, "longitude": -81.3, "accuracyMeters": 5, "capturedAtIso": "2026-11-02T15:00:00.000Z"},
        "beachZone": "shell_hash",
        "estimatedLengthMm": None,
        "verifiedByUser": False,
    }


def main() -> None:
    handler = functools.partial(BasePathHandler, directory=str(Path("dist-private").resolve()))
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{httpd.server_address[1]}/SharkToothFinder/"
    shots = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    errors: list[str] = []

    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True).new_page()
        page.set_default_timeout(15000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        shot = lambda name: shots and page.screenshot(path=str(shots / f"{name}.png"))
        stored = lambda: json.loads(page.evaluate(f"() => localStorage.getItem('{KEY}')"))
        page.goto(url)
        page.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, json.dumps([old_find()])])
        page.reload()
        page.get_by_text("Got it").click()
        page.get_by_role("button", name="My finds").click()

        page.get_by_text("Not confirmed, compare with Broad-Tooth Mako").wait_for()

        # Edit, including a length measured from a coin
        page.get_by_label("Open Old find").click()
        page.get_by_label("Name", exact=True).fill("Pier tooth")
        page.get_by_label("Notes").fill("Größe 3, near the pier")
        page.get_by_label("Tags").fill("pier, black")
        page.get_by_text("Measure with a coin in the photo").click()
        area = page.get_by_label("Photo to measure")
        area.scroll_into_view_if_needed()
        for x, y in ((60, 100), (180, 100), (200, 80), (200, 320)):
            area.click(position={"x": x, "y": y})
        page.get_by_text("About 48.5 mm").wait_for()  # 240 points against a 24.26 mm quarter 120 points wide
        shot("measure")
        page.get_by_text("Use this length").click()
        shot("editor")
        page.get_by_label("Date found").fill("2026-02-30")
        page.get_by_text("Save changes").click()
        page.get_by_text("Enter the date as").wait_for()
        page.get_by_label("Date found").fill("2026-10-31")
        page.get_by_text("Save changes").click()
        page.get_by_label("Open Pier tooth").wait_for()
        page.get_by_label("Add to favorites").click()
        page.get_by_label("Remove from favorites").wait_for()
        edited = stored()[0]
        assert (edited["discoveredOn"], edited["estimatedLengthMm"], edited["lengthSource"]) == ("2026-10-31", 48.5, "photo_scale")

        page.get_by_label("Search").fill("nothing like this")
        page.get_by_text("Nothing matches").wait_for()
        page.get_by_label("Search").fill("PIER")
        page.get_by_label("Open Pier tooth").wait_for()
        shot("collection")

        # Backup without and with locations
        page.get_by_text("Backup", exact=True).click()
        files = []
        for name in ("private", "full"):
            with page.expect_download() as d:
                page.get_by_text("Make a backup").click()
            files.append(Path(tmp) / f"{name}.stfbackup")
            d.value.save_as(files[-1])
            page.get_by_text("Backup made with 1 find").wait_for()
            page.get_by_label("Include exact locations").click()
        shot("backup")
        assert "30.12345" not in files[0].read_text() and "30.12345" in files[1].read_text()

        def restore(path: Path, says: str) -> None:
            with page.expect_file_chooser() as fc:
                page.get_by_text("Restore a backup").click()
            fc.value.set_files(str(path))
            page.get_by_text(says).wait_for()

        restore(files[1], "0 finds added, 1 already here.")
        page.get_by_label("Open Pier tooth").click()
        page.get_by_text("Delete this find").click()
        page.get_by_text("Keep it").click()
        assert len(stored()) == 1
        page.get_by_text("Delete this find").click()
        page.get_by_text("Delete find", exact=True).click()
        page.get_by_text("No finds yet").wait_for()
        assert stored() == []

        junk = Path(tmp) / "junk.stfbackup"
        junk.write_text("not a backup")
        restore(junk, "This is not a Shark Tooth Finder backup.")
        restore(files[1], "1 find added, 0 already here.")
        page.reload()
        after = stored()

        # Repeats and comparing: the same photo saved twice and a different one
        other = io.BytesIO()
        sand_with_teeth(400, 300, [(90, 170, 90)]).save(other, "JPEG")
        first = old_find()
        extra = {"id": "find_c", "title": "Different", "photoUri": "data:image/jpeg;base64," + base64.b64encode(other.getvalue()).decode()}
        three = [first, first | {"id": "find_b", "title": "Copy"}, first | extra]
        page.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, json.dumps(three)])
        page.reload()
        page.get_by_role("button", name="My finds").click()
        page.get_by_label("Open Different").wait_for()
        page.get_by_text("Look for repeats").click()
        page.get_by_text("These photos look alike.").wait_for()
        assert page.get_by_label("Open Different").count() == 0 and page.get_by_label("Open Copy").count() == 1
        page.get_by_text("Compare two").click()
        page.get_by_label("Pick Old find").click()
        page.get_by_label("Pick Copy").click()
        page.get_by_text("Zoom both").wait_for()
        page.get_by_role("button", name="2x").click()
        for name in ("Old find", "Copy"):
            page.get_by_label(f"Photo of {name}").wait_for()
        shot("compare")
        page.get_by_role("button", name="Close").click()
        page.get_by_text("Look for repeats").click()
        page.get_by_label("Pick Different").wait_for()
        assert len(stored()) == 3
        browser.close()
    httpd.shutdown()

    assert after == [edited | {"favorite": True, "updatedAtIso": after[0]["updatedAtIso"]}], "restored find differs"
    assert not errors, errors
    print("Collection journey passed: edit, measure, search, backup, delete, restore, repeats, compare")


if __name__ == "__main__":
    main()
