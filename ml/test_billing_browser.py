"""Plus upgrade journey against a pretend store. No real store or money is involved.

Usage: test_billing_browser.py <normal build folder> <billing test build folder>
"""

import functools
import json
import socketserver
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

from test_collection_browser import KEY, old_find
from test_mobile_browser import BasePathHandler, make_synthetic_photo


def serve(folder: str) -> str:
    handler = functools.partial(BasePathHandler, directory=str(Path(folder).resolve()))
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{httpd.server_address[1]}/SharkToothFinder/"


def main() -> None:
    normal, billing = serve(sys.argv[1]), serve(sys.argv[2])
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        browser = p.chromium.launch()
        photo = Path(tmp) / "tooth.png"
        make_synthetic_photo(photo, 1000, 800, [(500, 250, 300)])

        def start(url: str):
            page = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True).new_page()
            page.set_default_timeout(20000)
            page.goto(url)
            page.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, json.dumps([old_find() | {"id": f"find_{i}"} for i in range(25)])])
            page.reload()
            page.get_by_text("Got it").click()
            return page

        def save_a_find(page) -> None:
            page.get_by_role("button", name="Scanner").click()
            with page.expect_file_chooser() as fc:
                page.get_by_text("Photo", exact=True).click()
            fc.value.set_files(str(photo))
            page.get_by_test_id("mark-T-01").first.click()
            page.get_by_text("Save to my finds").click()

        def count(page) -> int:
            return len(json.loads(page.evaluate(f"() => localStorage.getItem('{KEY}')")))

        store = lambda page, mode: page.evaluate("m => localStorage.setItem('pretend-store/mode', m)", mode)

        # A normal build sells nothing and has no limit.
        page = start(normal)
        assert page.get_by_role("button", name="Plus", exact=True).count() == 0, "a normal build shows Plus"
        save_a_find(page)
        page.get_by_text("Saved").wait_for()
        assert count(page) == 26

        # At the limit a new find is refused, and old ones still open and change.
        page = start(billing)
        save_a_find(page)
        page.get_by_text("the most without Plus").wait_for()
        assert count(page) == 25
        page.get_by_role("button", name="My finds").click()
        page.get_by_label("Add to favorites").first.click()
        page.get_by_label("Remove from favorites").wait_for()

        page.get_by_role("button", name="Plus", exact=True).click()
        yearly = page.get_by_role("button", name="TEST 1 per year")
        yearly.wait_for()
        store(page, "cancel")
        yearly.click()
        page.get_by_text("Nothing was bought.").wait_for()
        store(page, "pending")
        yearly.click()
        page.get_by_text("Waiting for the store").wait_for()
        assert yearly.is_visible(), "a pending purchase must not turn Plus on"
        store(page, "ok")
        yearly.click()
        page.get_by_text("Thank you. Plus is on.").wait_for()
        page.get_by_role("button", name="Manage or cancel").wait_for()
        page.get_by_role("button", name="Close").click()
        save_a_find(page)
        page.get_by_text("Saved").wait_for()
        assert count(page) == 26

        # No signal: Plus stays on.
        store(page, "offline")
        page.reload()
        page.wait_for_timeout(1500)
        save_a_find(page)
        page.get_by_text("Saved").wait_for()
        assert count(page) == 27

        # Refunded: new saves stop, everything saved stays.
        store(page, "ok")
        page.evaluate("() => localStorage.setItem('pretend-store', '[]')")
        page.reload()
        page.wait_for_timeout(1500)
        save_a_find(page)
        page.get_by_text("the most without Plus").wait_for()
        assert count(page) == 27
        page.get_by_role("button", name="Plus", exact=True).click()
        page.get_by_role("button", name="Restore purchases").click()
        page.get_by_text("No purchase was found").wait_for()
        browser.close()
    print("Billing journey passed with a pretend store")


if __name__ == "__main__":
    main()
