"""The public web build: no paid tool may be in it or open in it, and old finds must stay the owner's.

Usage: test_public_browser.py <public build folder> <private build folder> [screenshot folder]
The private build is only read, to prove that the words looked for really mark the paid tools.
"""

import json
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

from test_collection_browser import KEY
from test_membership_browser import NAME, button, old_finds_open, serve, three_finds

# Text that only the paid tools contain: scanner, closer look, measuring, comparing, analysis, identification,
# library, records, map tools, insights, repeats and reports.
MARKS = [
    "Start Scan", "Save to my finds", "Tap one edge of the coin", "Zoom both", "Keep this measurement", "Keep in history",
    "What to look for", "Palaeontologia Electronica", "Keep this record", "Group nearby finds", "Finds per month", "print-page", "How to read this report", "tooth-detector.onnx",
]


def text_of(folder: Path) -> str:
    return "\n".join(f.read_text(encoding="utf-8", errors="ignore") for f in folder.rglob("*") if f.suffix in {".js", ".mjs", ".html", ".json", ".webmanifest"})


def main() -> None:
    public, private = Path(sys.argv[1]), Path(sys.argv[2])
    shots = Path(sys.argv[3]) if len(sys.argv) > 3 else None

    # 1. The paid tools are not in the files.
    ours, open_build = text_of(public), text_of(private)
    stale = [m for m in MARKS if m not in open_build]
    assert not stale, f"these words no longer mark a paid tool: {stale}"
    leaked = [m for m in MARKS if m in ours]
    assert not leaked, f"the public build contains paid tools: {leaked}"
    files = [f.relative_to(public).as_posix() for f in public.rglob("*") if f.is_file()]
    assert not [f for f in files if f.endswith((".onnx", ".wasm")) or f.startswith("ort/")], "the public build contains the detector"
    assert "pretend-store" not in ours, "the public build contains the pretend store"

    url = serve(str(public))
    errors: list[str] = []
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
        page = context.new_page()
        page.set_default_timeout(20000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        put = lambda k, v: page.evaluate("([k, v]) => localStorage.setItem(k, v)", [k, v])
        stored = lambda: json.loads(page.evaluate(f"() => localStorage.getItem('{KEY}')"))

        def shot(name: str) -> None:
            if shots:
                page.wait_for_timeout(500)
                page.screenshot(path=str(shots / f"public-{name}.png"))

        def all_locked() -> None:
            button(page, "Scanner").click()
            page.get_by_text("Scanning needs a membership", exact=True).wait_for()
            assert page.get_by_text("Photo", exact=True).count() == 0 and page.locator("video").count() == 0
            button(page, "Guide").click()
            page.get_by_text("The reference library is part of Pro").wait_for()
            assert button(page, "Open the library").count() == 0
            button(page, "Map").click()
            button(page, "Map tools").click()
            page.get_by_text("Discovery maps are part of Pro").wait_for()
            button(page, "Hide map tools").click()
            button(page, "My finds").click()
            for tool in ("Compare two", "Look for repeats"):
                button(page, tool).click()
                page.get_by_text("Comparing needs a membership").wait_for()
                button(page, tool).click()
            button(page, "Insights").click()
            page.get_by_text("Insights are part of Pro").wait_for()
            button(page, "Close").click()
            page.get_by_label("Open Find 0").click()
            page.get_by_text("Collector records are part of Pro").wait_for()
            for tool in ("Measure with a coin in the photo", "Analyze", "Identify", "Collector record"):
                assert button(page, tool).count() == 0, tool
            button(page, "Close").click()
            button(page, "Report and export").click()
            page.get_by_text("PDF reports are part of Pro").wait_for()
            assert button(page, "Make the PDF").count() == 0
            button(page, "Close").click()

        # 2. Someone who used the earlier, open version comes back.
        page.goto(url)
        put(KEY, json.dumps(three_finds()))
        page.reload()
        page.get_by_text("are not on sale yet").wait_for()
        shot("intro")
        button(page, "Compare Plus and Pro").click()
        for price in ("$4.99 a month or $39.99 a year", "$9.99 a month or $79.99 a year"):
            page.get_by_text(price).wait_for()
        for sells in ("Restore purchases", "Manage or cancel", "Yearly", "Monthly"):
            assert button(page, sells).count() == 0, f"the public build offers {sells}"
        shot("plans")
        button(page, "Close").click()
        button(page, "Got it").click()
        all_locked()
        shot("find-locked")
        button(page, "Scanner").click()
        shot("scan-locked")

        # 3. Attempts to get in: forged memberships, purchases and settings in storage, and made-up addresses.
        now = page.evaluate("() => Date.now()")
        member = {"tier": "pro", "productId": f"{NAME}.pro.yearly", "expiresMs": now + 9e12, "renews": True, "checkedMs": now}
        owned = [{"productId": f"{NAME}.pro.yearly", "transactionId": "t", "pending": False, "verified": True, "revoked": False, "expiresMs": now + 9e12, "renews": True}]
        for key in ("@sharktoothfinder/membership_v1", "sharktoothfinder.membership", "membership"):
            put(key, json.dumps(member))
        put("pretend-store", json.dumps(owned))
        for key in ("EXPO_PUBLIC_BILLING", "BILLING", "billing", "mode"):
            put(key, "private")
        page.evaluate("() => { globalThis.process = { env: { EXPO_PUBLIC_BILLING: 'private' } } }")
        for address in ("", "?EXPO_PUBLIC_BILLING=private", "?billing=private&tier=pro", "#/pro"):
            page.goto("about:blank")
            page.goto(url + address)
            all_locked()
        for file in ("ort/tooth-detector.onnx", "ort/ort.wasm.min.js"):
            assert context.request.get(url + file).status == 404, file

        # 4. Everything that was saved can be opened, changed, exported, backed up, deleted and restored.
        old_finds_open(page)
        button(page, "Backup").click()
        with page.expect_download() as d:
            button(page, "Make a backup").click()
        backup = Path(tmp) / "mine.stfbackup"
        d.value.save_as(backup)
        page.get_by_text("Backup made with 3 finds").wait_for()
        before = {f["id"]: f for f in stored()}
        page.get_by_label("Open Find 0").click()
        button(page, "Delete this find").click()
        button(page, "Delete find").click()
        page.get_by_text("2 finds on 1 day").wait_for()
        with page.expect_file_chooser() as fc:
            button(page, "Restore a backup").click()
        fc.value.set_files(str(backup))
        page.get_by_text("1 find added, 2 already here").wait_for()
        after = {f["id"]: f for f in stored()}
        assert after["find_0"]["specimen"] == before["find_0"]["specimen"] and after["find_0"]["photoUri"][:23] == "data:image/jpeg;base64,"
        assert set(after) == set(before) and after["find_1"] == before["find_1"]
        shot("finds")

        # 5. Installed and without a network, it opens the finds and stays locked.
        page.evaluate("() => navigator.serviceWorker.ready")
        page.reload()
        page.wait_for_function("() => navigator.serviceWorker.controller")
        context.set_offline(True)
        page.reload()
        all_locked()
        browser.close()
    assert not errors, errors
    print("Public web build passed: paid tools absent and locked, attempts refused, finds open and exportable")


if __name__ == "__main__":
    main()
