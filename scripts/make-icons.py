"""Draws the app icons from one vector shape. Usage: python scripts/make-icons.py (needs Playwright)"""
import pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
# A broad tooth, point down, with a notched two-lobed root. Drawn in a 1024 square.
ROOT_PART = 'M226 408 C206 330 228 258 292 240 C366 222 420 372 512 372 C604 372 658 222 732 240 C796 258 818 330 798 408 L764 446 C666 424 588 458 512 502 C436 458 358 424 260 446 Z'
CROWN = 'M262 440 C360 418 440 452 512 492 C584 452 664 418 762 440 C716 560 604 660 528 822 C521 836 503 836 496 822 C420 660 308 560 262 440 Z'
SHINE = 'M352 476 C400 474 440 490 474 508 C470 590 482 680 504 762 C462 664 396 580 352 476 Z'
C = 'M{0} {1} v{2} M{0} {1} h{3}'
CORNERS = ' '.join(C.format(*v) for v in ((168, 168, 130, 130), (856, 168, 130, -130), (168, 856, -130, 130), (856, 856, -130, -130)))


def svg(size, background, scale=1.0, mono=False):
    fill = (lambda c: '#ffffff') if mono else (lambda c: c)
    bg = '<rect width="1024" height="1024" fill="url(#sea)"/>' if background else ''
    shine = '' if mono else f'<path d="{SHINE}" fill="#fff8e8" opacity=".55"/>'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 1024 1024">
<defs><linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f4a63"/><stop offset="1" stop-color="#06202e"/></linearGradient></defs>
{bg}<g transform="translate(512 512) scale({scale}) translate(-512 -512)">
<path d="{CORNERS}" fill="none" stroke="{fill('#4fc9c0')}" stroke-width="34" stroke-linecap="round"/>
<path d="{ROOT_PART}" fill="{fill('#c99a3f')}"/><path d="{CROWN}" fill="{fill('#ead9b8')}"/>{shine}</g></svg>'''


FEATURE = f'''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="500" viewBox="0 0 1024 500">
<defs><linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f4a63"/><stop offset="1" stop-color="#06202e"/></linearGradient></defs>
<rect width="1024" height="500" fill="url(#sea)"/><g transform="translate(610 45) scale(.4)">
<path d="{CORNERS}" fill="none" stroke="#4fc9c0" stroke-width="34" stroke-linecap="round"/>
<path d="{ROOT_PART}" fill="#c99a3f"/><path d="{CROWN}" fill="#ead9b8"/><path d="{SHINE}" fill="#fff8e8" opacity=".55"/></g>
<g font-family="Segoe UI, Arial, sans-serif" fill="#f8fafc"><text x="72" y="215" font-size="58" font-weight="800">Shark Tooth</text>
<text x="72" y="282" font-size="58" font-weight="800">Finder</text><text x="72" y="342" font-size="29" fill="#ead9b8">Spot the tooth among the shells</text></g></svg>'''

JOBS = {
    'assets/brand/icon.png': (1024, svg(1024, True)),
    'assets/brand/android-foreground.png': (1024, svg(1024, False, 0.62)),
    'assets/brand/android-monochrome.png': (1024, svg(1024, False, 0.62, True)),
    'assets/brand/splash.png': (512, svg(512, False)),
    'assets/brand/favicon.png': (64, svg(64, True)),
    'site/img/icon.png': (192, svg(192, True)),
    'store/google-icon-512.png': (512, svg(512, True)),
    'store/google-feature-1024x500.png': ((1024, 500), FEATURE),
}
with sync_playwright() as p:
    browser = p.chromium.launch()
    for name, (size, drawing) in JOBS.items():
        width, height = size if isinstance(size, tuple) else (size, size)
        page = browser.new_page(viewport={'width': width, 'height': height})
        page.set_content(f'<style>body{{margin:0}}svg{{display:block}}</style>{drawing}')
        page.screenshot(path=str(ROOT / name), omit_background='#sea)' not in drawing.split('</defs>')[1])
        page.close()
    browser.close()
from PIL import Image
icon = ROOT / 'assets/brand/icon.png'
Image.open(icon).convert('RGB').save(icon)  # Apple does not accept transparency
