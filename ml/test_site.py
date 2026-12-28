"""Website check: pages load, links work, nothing is loaded from elsewhere, and layouts fit phones and desktops."""
import functools, http.server, pathlib, re, socketserver, sys, threading
from playwright.sync_api import sync_playwright

CREDIT = 'Created by Angela Hudson Nelson, Founder & Creator, DaCameraGirl Studios'
DIST = pathlib.Path(__file__).resolve().parent.parent / 'web-dist'


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        found = pathlib.Path(super().translate_path(path))
        return str(found if found.is_file() else found / 'index.html')  # the same rule as the hosting platform

    def log_message(self, *args):
        pass


httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Handler, directory=str(DIST)))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{httpd.server_address[1]}'
shots = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
problems = []

# The wording must match the app: locked tools, the approved prices, and no promise about buried teeth.
text = {n: re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', (DIST / n / 'index.html').read_text(encoding='utf8'))) for n in ('', 'terms', 'support')}
plans = (DIST.parent / 'src/data/plans.ts').read_text(encoding='utf8')
prices = re.findall(r"^  (plus|pro): '(\$[\d.]+ a month or \$[\d.]+ a year)'", plans, re.M)
if len(prices) != 2:
    problems.append('the prices in src/data/plans.ts were not found')
for tier, price in prices:
    if f'{tier.title()} costs {price}' not in text['terms']:
        problems.append(f'/terms does not give the price of {tier} as the app does')
if 'Scanning needs a Plus or Pro membership' not in text[''] or 'not on sale yet' not in text['']:
    problems.append('/ does not say that scanning needs a membership that is not on sale yet')
rules = re.findall(r"^  (trial|renewal|price): '([^']+)'", plans, re.M)
if len(rules) != 3:
    problems.append('the cancellation rules in src/data/plans.ts were not found')
for name, rule in rules:
    if rule not in text['terms']:
        problems.append(f'/terms does not state the {name} rule as the app does')
if 'web test version' in text['support'] or 'deeply buried' in text['support']:
    problems.append('/support offers the locked web scanner, or suggests that buried teeth can be found')

with sync_playwright() as p:
    browser = p.chromium.launch()
    for width in (360, 1280):
        page = browser.new_page(viewport={'width': width, 'height': 860})
        page.on('request', lambda r: r.url.startswith(base) or problems.append(f'outside request {r.url}'))
        page.on('console', lambda m: m.type != 'error' or problems.append(f'console: {m.text}'))
        page.on('response', lambda r: r.status < 400 or problems.append(f'{r.status} {r.url}'))
        for path in ('/', '/privacy', '/terms', '/support'):
            page.goto(base + path, wait_until='networkidle')
            if page.evaluate('document.documentElement.scrollWidth > innerWidth'):
                problems.append(f'{path} is too wide at {width}')
            if page.locator('h1').count() != 1 or page.locator('img:not([alt])').count():
                problems.append(f'{path} heading or image text missing')
            if CREDIT not in page.locator('footer').inner_text() or 'Software Studios' in page.content():
                problems.append(f'{path} creator credit is missing or uses the old studio name')
            for href in page.eval_on_selector_all('a', 'a => a.map(x => x.getAttribute("href"))'):
                if href.startswith('/') and not (DIST / re.sub(r'#.*', '', href).strip('/') / 'index.html').exists():
                    problems.append(f'{path} broken link {href}')
            if shots:
                page.screenshot(path=str(shots / f"site{path.strip('/') or 'home'}_{width}.png"), full_page=True)
    if browser.new_page().goto(base + '/no-such-page').status != 404:
        problems.append('a missing page does not say so')
    browser.close()
print('\n'.join(sorted(set(problems))) or 'Website OK')
sys.exit(bool(problems))
