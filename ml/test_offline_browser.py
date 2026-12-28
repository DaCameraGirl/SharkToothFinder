"""The installed web app without a network: it must open and mark a tooth."""

import functools
import json
import socketserver
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

from test_mobile_browser import BasePathHandler, make_synthetic_photo


def main() -> None:
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(BasePathHandler, directory=str(Path("dist-private").resolve())))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{httpd.server_address[1]}/SharkToothFinder/"
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 1280, "height": 800})
        page = context.new_page()
        page.set_default_timeout(20000)
        page.goto(url)
        manifest = json.loads(context.request.get(url + "app.webmanifest").text())
        assert manifest["display"] == "standalone" and context.request.get(url + "app-icon.png").ok
        page.evaluate("() => navigator.serviceWorker.ready")
        page.wait_for_function("() => navigator.serviceWorker.controller")
        httpd.shutdown()
        httpd.server_close()
        context.set_offline(True)
        page.reload()
        page.get_by_text("Got it").click()
        page.get_by_text("Ready, works offline").wait_for()
        photo = Path(tmp) / "tooth.png"
        make_synthetic_photo(photo, 1000, 800, [(500, 250, 300)])
        with page.expect_file_chooser() as fc:
            page.get_by_text("Photo", exact=True).click()
        fc.value.set_files(str(photo))
        page.get_by_test_id("mark-T-01").first.wait_for()
        browser.close()
    print("Offline web app passed: opened and marked a tooth with the server gone")


if __name__ == "__main__":
    main()
