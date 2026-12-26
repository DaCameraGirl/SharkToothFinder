"""Website check: pages load, links work, nothing is loaded from elsewhere, and layouts fit phones and desktops."""
import functools, http.server, pathlib, re, socketserver, sys, threading
from playwright.sync_api import sync_playwright

DIST = pathlib.Path(__file__).resolve().parent.parent / 'site' / 'dist'


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        found = pathlib.Path(super().translate_path(path))
        return str(found if found.exists() or found.suffix else found.with_suffix('.html'))

    def log_message(self, *args):
        pass


httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Handler, directory=str(DIST)))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{httpd.server_address[1]}'
shots = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
problems = []
with sync_playwright() as p:
    browser = p.chromium.launch()
    for width in (360, 1280):
        page = browser.new_page(viewport={'width': width, 'height': 860})
        page.on('request', lambda r: r.url.startswith(base) or problems.append(f'outside request {r.url}'))
        page.on('response', lambda r: r.status < 400 or problems.append(f'{r.status} {r.url}'))
        for path in ('/', '/privacy', '/terms', '/support'):
            page.goto(base + path, wait_until='networkidle')
            if page.evaluate('document.documentElement.scrollWidth > innerWidth'):
                problems.append(f'{path} is too wide at {width}')
            if page.locator('h1').count() != 1 or page.locator('img:not([alt])').count():
                problems.append(f'{path} heading or image text missing')
            for href in page.eval_on_selector_all('a', 'a => a.map(x => x.getAttribute("href"))'):
                if href.startswith('/') and not (DIST / (re.sub(r'#.*', '', href).strip('/') or 'index')).with_suffix('.html').exists():
                    problems.append(f'{path} broken link {href}')
            if shots:
                page.screenshot(path=str(shots / f"site{path.strip('/') or 'home'}_{width}.png"), full_page=True)
    browser.close()
print('\n'.join(sorted(set(problems))) or 'Website OK')
sys.exit(bool(problems))
