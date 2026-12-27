"""Membership journey against a pretend store. No real store or money is involved.

Usage: test_membership_browser.py <normal build folder> <billing test build folder> [screenshot folder]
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

NAME = "com.dacameragirl.sharktoothfinder"


def serve(folder: str) -> str:
    handler = functools.partial(BasePathHandler, directory=str(Path(folder).resolve()))
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{httpd.server_address[1]}/SharkToothFinder/"


def main() -> None:
    normal, billing = serve(sys.argv[1]), serve(sys.argv[2])
    shots = Path(sys.argv[3]) if len(sys.argv) > 3 else None
    errors: list[str] = []
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        browser = p.chromium.launch()
        photo = Path(tmp) / "tooth.png"
        make_synthetic_photo(photo, 1000, 800, [(500, 250, 300)])
        recorded = {"specimen": {"catalogNumber": "STF-0007", "formation": "Peace River"}}
        seeds = [old_find() | {"id": f"find_{i}", "title": f"Find {i}"} | (recorded if i == 0 else {}) for i in range(3)]

        def start(url: str):
            page = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True).new_page()
            page.set_default_timeout(20000)
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(url)
            page.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, json.dumps(seeds)])
            page.reload()
            page.get_by_text("Before your first scan").wait_for()
            return page

        def button(page, name: str):
            return page.get_by_role("button", name=name, exact=True)

        def save_a_find(page) -> None:
            button(page, "Scanner").click()
            with page.expect_file_chooser() as fc:
                page.get_by_text("Photo", exact=True).click()
            fc.value.set_files(str(photo))
            page.get_by_test_id("mark-T-01").first.click()
            page.get_by_text("Save to my finds").click()
            page.get_by_text("Saved").wait_for()

        def shot(page, name: str) -> None:
            if shots:
                page.wait_for_timeout(500)  # screens slide in
                page.screenshot(path=str(shots / f"{name}.png"))

        count = lambda page: len(json.loads(page.evaluate(f"() => localStorage.getItem('{KEY}')")))
        mode = lambda page, m: page.evaluate("m => localStorage.setItem('pretend-store/mode', m)", m)
        owned = lambda page: json.loads(page.evaluate("() => localStorage.getItem('pretend-store') ?? '[]'"))

        # A normal build sells nothing, says so, and locks nothing.
        page = start(normal)
        page.get_by_text("nothing is for sale").wait_for()
        shot(page, "intro-preview")
        button(page, "Got it").click()
        save_a_find(page)
        assert count(page) == 4
        button(page, "Plans").click()
        page.get_by_text("nothing is for sale").wait_for()
        assert page.get_by_text("TEST").count() == 0 and button(page, "Restore purchases").count() == 0, "a normal build offers a purchase"
        shot(page, "plans-preview")

        # Without a membership: plans, terms and saved finds are open before anything is bought. New scans are not.
        page = start(billing)
        page.get_by_text("Scanning needs a membership. Plus:").wait_for()
        shot(page, "intro-test-store")
        button(page, "Compare Plus and Pro").click()
        page.get_by_text("TEST 39.99 per year").first.wait_for()
        page.get_by_text("7 days free, then TEST 39.99 per year").wait_for()
        page.get_by_text("7 days free, then TEST 79.99 per year").wait_for()
        page.get_by_text("Renews every year at this price until you cancel").first.wait_for()
        for link in ("Privacy policy", "Terms"):
            page.get_by_role("button", name=link).first.wait_for()
        shot(page, "plans-yearly")
        button(page, "Monthly").click()
        page.get_by_text("TEST 4.99 per month").first.wait_for()
        assert page.get_by_text("days free, then").count() == 0, "a trial is shown on a monthly plan"
        button(page, "Close").click()
        button(page, "Got it").click()
        page.get_by_text("Scanning needs a membership", exact=True).wait_for()
        assert page.get_by_text("Photo", exact=True).count() == 0
        shot(page, "scan-locked")

        def old_finds_open(page) -> None:
            """Everything that was saved can be opened, changed, exported and backed up."""
            button(page, "My finds").click()
            page.get_by_label("Open Find 0").click()
            page.get_by_text("STF-0007").wait_for()
            page.get_by_text("Formation: Peace River").wait_for()
            page.get_by_text("Collector records are part of Pro").wait_for()
            page.get_by_label("Notes", exact=True).fill("still mine")
            button(page, "Save changes").click()
            page.get_by_label("Open Find 0").wait_for()
            stored = json.loads(page.evaluate(f"() => localStorage.getItem('{KEY}')"))
            assert next(f for f in stored if f["id"] == "find_0")["specimen"] == recorded["specimen"], "an edit without Pro lost the record"
            with page.expect_download():
                button(page, "Backup").click()
                button(page, "Make a backup").click()
            button(page, "Hide backup").click()
            button(page, "Report and export").click()
            page.get_by_text("PDF reports are part of Pro").wait_for()
            for name in ("Save a table (CSV)", "Save all data (JSON)"):
                with page.expect_download() as d:
                    button(page, name).click()
                assert "STF-0007" in Path(d.value.path()).read_text(encoding="utf-8")
            button(page, "Close").click()
            button(page, "Insights").click()
            page.get_by_text("Insights are part of Pro").wait_for()
            button(page, "Close").click()

        old_finds_open(page)
        button(page, "Compare two").click()
        page.get_by_text("Comparing needs a membership").wait_for()

        # Buying Plus
        button(page, "Plans").click()
        plus = button(page, "Try Plus free for 7 days")
        plus.wait_for()
        for m, says in (("cancel", "Nothing was bought."), ("pending", "Waiting for the store"), ("offline", "The store did not respond")):
            mode(page, m)
            plus.click()
            page.get_by_text(says).wait_for()
            assert plus.is_visible(), f"{m} must not turn Plus on"
        mode(page, "ok")
        plus.click()
        page.get_by_text("Thank you. Plus is on.").wait_for()
        button(page, "Manage or cancel").wait_for()
        assert page.get_by_text("days free, then").count() == 0, "a used trial is offered again"
        shot(page, "plans-plus")
        button(page, "Close").click()
        save_a_find(page)
        assert count(page) == 4
        button(page, "Guide").click()
        page.get_by_text("The reference library is part of Pro").wait_for()

        # Upgrade at once, downgrade later
        button(page, "Plans").click()
        button(page, "Change to Pro, yearly").click()
        page.get_by_text("Thank you. Pro is on.").wait_for()
        assert [o["productId"] for o in owned(page)] == [f"{NAME}.pro.yearly"], "an upgrade must replace the old plan"
        button(page, "Close").click()
        button(page, "Open the library").click()
        page.get_by_text("Megalodon").first.wait_for()
        button(page, "Close").click()
        button(page, "Plans").click()
        button(page, "Monthly").click()
        page.get_by_text("Your current plan runs to the end of the time you paid for.").first.wait_for()
        button(page, "Change to Plus, monthly").click()
        page.get_by_text("Your change is planned. Pro stays on").wait_for()
        button(page, "Close").click()
        button(page, "Open the library").wait_for()

        # No signal: the membership stays on.
        mode(page, "offline")
        page.reload()
        save_a_find(page)
        assert count(page) == 5

        # Refunded: new scans stop, everything saved stays.
        mode(page, "ok")
        page.evaluate("() => localStorage.setItem('pretend-store', '[]')")
        page.reload()
        page.get_by_text("Scanning needs a membership", exact=True).wait_for()
        shot(page, "refunded")
        assert count(page) == 5
        old_finds_open(page)
        button(page, "Plans").click()
        button(page, "Restore purchases").click()
        page.get_by_text("No active membership was found").wait_for()

        # Bought on another phone: restoring brings it back. A forged or ended purchase does not.
        def put(**change) -> None:
            now = page.evaluate("() => Date.now()")
            one = {"productId": f"{NAME}.pro.yearly", "transactionId": "t", "pending": False, "verified": True, "revoked": False, "expiresMs": now + 9e8, "renews": True}
            page.evaluate("v => localStorage.setItem('pretend-store', v)", json.dumps([one | change]))

        for bad in ({"verified": False}, {"expiresMs": 1}, {"revoked": True}, {"productId": "other.app.pro"}):
            put(**bad)
            page.get_by_text("No active membership was found").wait_for()
            button(page, "Restore purchases").click()
            page.wait_for_timeout(200)
            page.get_by_text("No active membership was found").wait_for()
        put()
        button(page, "Restore purchases").click()
        page.get_by_text("Pro is on.").wait_for()
        browser.close()
    assert not errors, errors
    print("Membership journey passed with a pretend store")


if __name__ == "__main__":
    main()
