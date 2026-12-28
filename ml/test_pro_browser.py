"""Pro tools in a browser: analyze, identify, record, filter, insights, map, library, exports and report.

Usage: test_pro_browser.py [screenshot folder]. Uses made-up finds and drawings only.
"""

import base64
import functools
import io
import json
import re
import socketserver
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

from test_collection_browser import KEY, old_find
from test_mobile_browser import BasePathHandler, make_synthetic_photo, sand_with_teeth


def photo(box: tuple[int, int, int]) -> str:
    out = io.BytesIO()
    sand_with_teeth(400, 300, [box]).save(out, "JPEG")
    return "data:image/jpeg;base64," + base64.b64encode(out.getvalue()).decode()


def place(lat: float, lon: float) -> dict:
    return {"latitude": lat, "longitude": lon, "accuracyMeters": 5, "capturedAtIso": "2026-11-02T15:00:00.000Z"}


def main() -> None:
    handler = functools.partial(BasePathHandler, directory=str(Path("dist-private").resolve()))
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{httpd.server_address[1]}/SharkToothFinder/"
    shots = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    errors: list[str] = []

    base = old_find()
    finds = [
        base | {"id": "find_a", "title": "Pier tooth", "location": place(27.07123, -82.45123), "discoveredOn": "2026-11-02"},
        base | {"id": "find_b", "title": "Second tooth", "location": place(27.07125, -82.45125), "discoveredOn": "2026-11-02", "photoUri": photo((90, 60, 120))},
        base | {"id": "find_c", "title": "Secret tooth", "location": place(27.55555, -82.66666), "discoveredOn": "2026-09-01", "estimatedLengthMm": 61, "specimen": {"placeProtected": True}},
    ]

    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True).new_page()
        page.set_default_timeout(15000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        button = lambda name: page.get_by_role("button", name=name, exact=True)
        close = lambda: button("Close").last.click()  # the window on top
        stored = lambda: {f["id"]: f for f in json.loads(page.evaluate(f"() => localStorage.getItem('{KEY}')"))}

        def shot(name: str) -> None:
            if shots:
                page.wait_for_timeout(500)  # screens slide in
                page.screenshot(path=str(shots / f"{name}.png"))

        page.goto(url)
        page.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, json.dumps(finds)])
        page.reload()
        button("Got it").click()
        button("My finds").click()

        # A place protected on the screen but not saved yet must stay out as well
        page.get_by_label("Open Pier tooth").click()
        page.get_by_label("Protect this place").click()
        button("Report or export this find").click()
        button("Exact places").click()
        page.get_by_text("One protected place stays out of the file.").wait_for()
        with page.expect_download() as got:
            button("Save a table (CSV)").click()
        assert "27.07" not in Path(got.value.path()).read_text(encoding="utf8"), "an unsaved protected place was exported"
        close()
        close()

        # Analyze: place the points, move one, correct the result
        page.get_by_label("Open Pier tooth").click()
        button("Analyze").click()
        area = page.get_by_label("Photo to analyze")
        for x, y in ((60, 60), (160, 60), (200, 30), (150, 150), (250, 150), (145, 220), (255, 220)):
            area.click(position={"x": x, "y": y})
        page.get_by_text("About 46.1 mm").or_(page.get_by_text(re.compile(r"46\.1 mm"))).first.wait_for()  # 190 points high, coin 24.26 mm in 100 points
        shot("analyze")
        box = area.bounding_box()
        page.mouse.move(box["x"] + 200, box["y"] + 30)
        page.mouse.down()
        page.mouse.move(box["x"] + 200, box["y"] + 50, steps=4)
        page.mouse.up()
        page.get_by_text(re.compile(r"41\.2 mm")).first.wait_for()
        button("Tip").nth(-1).click()  # the last one marks the tip as missing
        page.get_by_text(re.compile("at least")).first.wait_for()
        button("Tip").nth(-1).click()

        # The first guess finds the drawn tooth by itself
        button("Guess the tooth points").click()
        w, h = box["width"], box["height"]
        area.click(position={"x": w * 0.18, "y": h * 0.05})
        page.get_by_text("Now tap the opposite corner.").wait_for()
        area.click(position={"x": w * 0.82, "y": h * 0.95})
        page.get_by_text("This is a first guess.").wait_for()
        shot("analyze-guess")
        page.get_by_label("Length checked by hand, in mm").fill("44.5")
        button("Keep this measurement").click()
        assert page.get_by_label("Length in mm").input_value() == "44.5"

        # Identify: too little gives no answer, enough gives types to compare with reasons, never a percentage
        button("Identify").click()
        page.get_by_text("Not enough to go on yet").wait_for()
        answer = lambda question, name: page.get_by_label(question, exact=True).get_by_role("button", name=name, exact=True).click()
        answer("Is there a glossy crown and a duller root?", "Yes")
        answer("How do the cutting edges feel and look?", "Fine, even saw teeth")
        answer("Are there extra points beside the main one?", "None")
        answer("On the back, is there a darker band between crown and root?", "Yes, shaped like a wide V")
        answer("On the back of the root, is there a groove down the middle?", "No, or barely")
        answer("Seen from the side, how thick is it?", "Thick and heavy")
        page.get_by_text("Compare it with Megalodon").wait_for()
        page.get_by_text("not a confirmed identification").wait_for()
        assert not re.search(r"\d\s?%", page.inner_text("body")), "the identifier shows a percentage"
        page.get_by_text("Compare it with Megalodon").scroll_into_view_if_needed()
        shot("identify")
        button("Read about Megalodon").click()
        page.get_by_text("What to look for").wait_for()
        shot("library-type")
        close()
        button("Keep in history").click()

        # Record with number, category, condition, one more photo and an expert opinion
        extra = Path(tmp) / "back.png"
        make_synthetic_photo(extra, 400, 300, [(200, 60, 150)])
        button("Collector record").click()
        button("Use STF-0001").click()
        page.get_by_label("Category", exact=True).fill("Pier")
        button("Good").click()
        button("Small chips").click()
        page.get_by_label("Geologic age", exact=True).fill("Miocene, from the dig leader")
        with page.expect_file_chooser() as fc:
            button("Add photos").click()
        fc.value.set_files(str(extra))
        page.get_by_label("Caption of photo 1").fill("Back <b>side</b>")
        button("Expert opinion").click()
        page.get_by_label("What it is thought to be").fill("Megalodon, seen at a museum day")
        shot("record")
        button("Keep this record").click()
        page.get_by_text("STF-0001").wait_for()
        button("Save changes").click()
        page.get_by_label("Open Pier tooth").wait_for()
        s = stored()["find_a"]["specimen"]
        assert (s["catalogNumber"], s["category"], s["condition"], s["completeness"]) == ("STF-0001", "Pier", "good", "nearly")
        assert len(s["photos"]) == 1 and len(s["measurements"]) == 1 and [i["method"] for i in s["identifications"]] == ["assistant", "expert"]
        assert stored()["find_a"]["estimatedLengthMm"] == 44.5 and stored()["find_a"]["verifiedByUser"] is False
        page.reload()
        assert stored()["find_a"]["specimen"] == s

        # A number that is taken is pointed out
        button("My finds").click()
        page.get_by_label("Open Second tooth").click()
        button("Collector record").click()
        button("Use STF-0002").wait_for()
        page.get_by_label("Collection number").fill("stf-0001")
        page.get_by_text("already has this number").wait_for()
        button("Cancel").click()
        close()

        # Search and filters reach the record
        page.get_by_label("Search").fill("museum day")
        page.get_by_text("1 find shown").wait_for()
        page.get_by_label("Search").fill("")
        button("Filters").click()
        button("No category").click()
        assert page.get_by_label("Open Pier tooth").count() == 0 and page.get_by_label("Open Second tooth").count() == 1
        shot("filters")
        button("Clear filters").click()
        page.get_by_label("Open Pier tooth").wait_for()

        button("Insights").click()
        page.get_by_text("Finds per month").wait_for()
        page.get_by_label("2026-10, 0 finds").wait_for()  # a month without finds stays visible
        shot("insights")
        page.get_by_text("What your records contain").scroll_into_view_if_needed()
        shot("insights-bars")
        button("Tables").click()
        page.get_by_text("2026-11").first.wait_for()
        close()

        # Annotated comparison
        button("Compare two").click()
        page.get_by_label("Pick Pier tooth").click()
        page.get_by_label("Pick Second tooth").click()
        page.get_by_text("Length, checked by hand: 44.5 mm").wait_for()
        button("Marks").wait_for()
        shot("compare-marks")
        close()
        button("Compare two").click()

        # Exports: exact places on request, the protected one never
        button("Report and export").click()
        button("Exact places").click()
        page.get_by_text("One protected place stays out of the file.").wait_for()
        for name in ("Save a table (CSV)", "Save all data (JSON)"):
            with page.expect_download() as d:
                button(name).click()
            text = Path(d.value.path()).read_text(encoding="utf-8")
            assert "27.07123" in text and "27.55555" not in text and "82.66666" not in text, name
        page.get_by_label("Collector", exact=True).fill("Sam")
        button("Make the PDF").click()
        page.get_by_text("The report is ready.").wait_for()
        shot("export")
        html = page.locator("#print-page").get_attribute("srcdoc")
        assert "27.55555" not in html and "27.07123" in html and "Collection of Sam" in html
        assert "Back &lt;b&gt;side" in html and "Founder &amp; Creator, DaCameraGirl Studios" in html
        report = browser.new_page()
        report.set_content(html)
        pdf = report.pdf(prefer_css_page_size=True)
        assert pdf[:4] == b"%PDF" and len(pdf) > 20000
        if shots:
            (shots / "report.pdf").write_bytes(pdf)
            report.set_viewport_size({"width": 816, "height": 1056})
            report.screenshot(path=str(shots / "report.png"), full_page=True)
        report.close()
        close()

        # Map: the two near finds become one mark
        button("Map").click()
        page.locator("svg text", has_text=re.compile("^2$")).click()
        button("Look closer at these 2 finds").click()
        button("Back to the whole map").wait_for()
        assert page.get_by_text("Secret tooth").count() == 0
        button("Back to the whole map").click()
        page.get_by_text("Protected, stays out of reports and exports").wait_for()
        button("Map tools").click()
        button("Color by category").click()
        page.get_by_text("Other, unknown or mixed").wait_for()
        page.get_by_text("Where I found them").scroll_into_view_if_needed()
        shot("map")
        page.get_by_label("Search the map").fill("secret")
        assert page.get_by_text("Pier tooth").count() == 0

        # Library: search, and save as a PDF
        button("Guide").click()
        button("Open the library").click()
        shot("library")
        page.get_by_label("Search the library").fill("lemon")
        page.get_by_label(re.compile("^Lemon shark")).wait_for()
        button("Save the library as a PDF").click()
        page.get_by_text("The reference is ready to keep or print.").wait_for()
        library = page.locator("#print-page").get_attribute("srcdoc")
        assert "10.26879/1529" in library and "Megalodon" in library
        if shots:
            view = browser.new_page()
            view.set_content(library)
            (shots / "library.pdf").write_bytes(view.pdf(prefer_css_page_size=True))
        browser.close()
    httpd.shutdown()
    assert not errors, errors
    print("Pro journey passed: analyze, identify, record, filters, insights, compare, exports, report, map, library")


if __name__ == "__main__":
    main()
