"""Build the website into web-dist. Plain files, no scripts, no trackers. Usage: python site/build.py

web-dist is committed, because the hosting platform copies that folder from main. Never edit it by hand.
"""
import pathlib, shutil

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parent / 'web-dist'
WEB_APP = 'https://dacameragirl.github.io/SharkToothFinder/'
POLICY = "default-src 'none'; img-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'"
ISSUES = 'https://github.com/DaCameraGirl/SharkToothFinder/issues'


def page(title, description, body):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="{POLICY}">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{description}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{description}">
<meta name="theme-color" content="#06202e">
<link rel="icon" href="/img/icon.png">
<link rel="stylesheet" href="/style.css">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header><div class="wrap"><a class="name" href="/">Shark Tooth Finder</a>
<nav aria-label="Main"><a href="/#how">How it works</a><a href="/support">Support</a></nav></div></header>
<main id="main">
{body}
</main>
<footer><div class="wrap"><span>© 2026 DaCameraGirl Studios<br>Created by Angela Hudson Nelson, Founder &amp; Creator, DaCameraGirl Studios</span>
<nav aria-label="Legal"><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/support">Support</a></nav></div></footer>
</body>
</html>
'''


HOME = '''
<div class="hero">
  <div class="hero-text">
    <h1>Spot the tooth among the shells</h1>
    <p>Shark Tooth Finder looks at the sand with your phone's camera and marks things that look like fossil shark teeth. Then you decide.</p>
    <p class="status">Still being built. It is not in the App Store or on Google Play yet.</p>
    <p class="status">Scanning needs a Plus or Pro membership, and so does saving new finds. Memberships are not on sale yet. <a href="/terms">Planned prices</a></p>
  </div>
  <figure class="sand found-wrap"><div class="found"><img src="/img/tooth.png" width="247" height="457" alt="A black fossil shark tooth with a two-lobed root"><span class="tag">Likely tooth</span></div></figure>
</div>
<section id="how"><div class="wrap">
  <h2>From the sand to your collection</h2>
  <div class="steps">
    <figure><img src="/img/scan.png" width="390" height="844" loading="lazy" alt="Scanner screen with a box around a tooth"><figcaption><h3>Scan</h3><p>Hold the phone about a hand's length above the sand and walk slowly. Or open a photo you already took.</p></figcaption></figure>
    <figure><img src="/img/check.png" width="390" height="844" loading="lazy" alt="Closer look at a marked tooth"><figcaption><h3>Check</h3><p>Tap a box to look closer. Measure the tooth against a coin in the same photo.</p></figcaption></figure>
    <figure><img src="/img/finds.png" width="390" height="844" loading="lazy" alt="List of saved finds"><figcaption><h3>Keep</h3><p>Save it with the date, notes and tags. Search your finds and back them up to a file you control.</p></figcaption></figure>
  </div>
  <p class="note">Screens from a test version, showing a museum tooth on a plain background.</p>
</div></section>
<section class="limits"><div class="wrap">
  <h2>What to expect</h2>
  <div class="pair">
    <div><h3>What it does</h3><ul>
      <li>Marks teeth that are on the surface or partly showing.</li>
      <li>Works without a signal, because the scanning happens on your phone.</li>
      <li>Keeps photos, notes and locations on your phone.</li>
    </ul></div>
    <div><h3>What it can't do</h3><ul>
      <li>See through sand. No phone camera can find a fully buried tooth.</li>
      <li>Find every tooth. It misses some, and it sometimes marks shells and stones.</li>
      <li>Identify a species for certain, or tell you how old a tooth is.</li>
    </ul></div>
  </div>
</div></section>
'''.replace('<figure class="sand found-wrap"><div class="found">', '<div class="sand"><figure class="found">').replace('<span class="tag">Likely tooth</span></div></figure>', '<figcaption>Likely tooth</figcaption></figure></div>')

PRIVACY = '''
<div class="doc"><div class="wrap">
<h1>Privacy</h1>
<p>Last changed December 27, 2026.</p>
<p>Shark Tooth Finder has no account, no ads and no tracking. We do not receive your photos, your finds or your location.</p>
<h2>Camera and photos</h2>
<p>Pictures are examined on your device. When you save a find, its photo is stored on your device. The app opens only the photos you choose.</p>
<h2>Location</h2>
<p>Location is off until you turn it on in the scanner. When it is on, the place is saved with each find on your device. You can remove it from any find. The map shows rough places unless you ask for exact ones.</p>
<h2>Reports and exports</h2>
<p>Reports, tables and data files are made on your device and go only where you send them. Places are left out unless you add them, and a place you protect is never included.</p>
<h2>Memberships</h2>
<p>Memberships are not on sale yet. When they are, Apple or Google handles the payment. The app learns from them only which membership is active. We do not receive your payment details.</p>
<h2>Backups</h2>
<p>A backup is a file you create and keep wherever you like. It includes exact locations, also protected ones, only if you turn that on. Anyone who has the file can read it.</p>
<h2>Your phone's own backup</h2>
<p>Apple or Google may include app data in the backup of your phone, depending on your settings with them.</p>
<h2>Deleting your data</h2>
<p>Delete a find in the app to delete its photo and notes. Removing the app removes everything it stored.</p>
<h2>This website</h2>
<p>This site sets no cookies and has no analytics. The server and our network provider, Cloudflare, process your IP address to deliver the pages and to stop attacks.</p>
<h2>Children</h2>
<p>The app collects no personal information from anyone, including children.</p>
<h2>Questions</h2>
<p>See <a href="/support">Support</a>. If the app ever starts sending data anywhere, this page will change first.</p>
</div></div>'''

TERMS = '''
<div class="doc"><div class="wrap">
<h1>Terms of use</h1>
<p>Last changed December 28, 2026.</p>
<h2>Results are suggestions</h2>
<p>The app marks things that look like shark teeth. It misses teeth and it makes mistakes. Suggested types, sizes and ages are for comparison only. Do not rely on them to buy, sell, date or value a fossil.</p>
<h2>Your safety</h2>
<p>Watch the water, the tide and where you walk. Do not use the scanner where looking at a screen puts you at risk.</p>
<h2>Collecting rules</h2>
<p>Some beaches, parks and countries do not allow fossil collecting, or require a permit. Knowing and following those rules is up to you.</p>
<h2>Your finds and backups</h2>
<p>Your photos and notes belong to you. They are stored on your device, and we have no copy. Make backups if they matter to you.</p>
<h2>Plus and Pro</h2>
<p>Memberships are not on sale yet. These terms apply once they are.</p>
<p>Plus costs $4.99 a month or $39.99 a year. Pro costs $9.99 a month or $79.99 a year. These are prices in the United States. The app shows the price in your store before you buy.</p>
<p>A membership renews every month or year until you cancel in your App Store or Google Play account. To stop a renewal, cancel at least two days before the renewal date, because the store may charge you that early. You keep the membership until the end of the time you paid for. The store tells you before a price goes up, and asks you to agree where that is required.</p>
<p>New subscribers can try a yearly plan free for seven days. The store decides who can have a trial and charges the yearly price when it ends. To pay nothing, cancel at least a day before the trial ends. If you cancel a trial, the membership may stop right away.</p>
<p>Apple and Google handle refunds under their own rules.</p>
<p>If a membership ends, everything you saved stays on your device. You can still open, edit, export and back it up. New scans and the paid tools stop.</p>
<h2>No warranty</h2>
<p>The app is provided as it is, without a promise that it will be free of errors, as far as the law allows. Nothing here takes away rights that the law gives you as a consumer.</p>
<h2>Changes</h2>
<p>If these terms change, the date at the top changes too.</p>
</div></div>'''

SUPPORT = f'''
<div class="doc"><div class="wrap">
<h1>Support</h1>
<h2>It marks shells and stones</h2>
<p>In the scanner, tap Tune and set Boxes shown to Fewer.</p>
<h2>It misses teeth</h2>
<p>Hold the phone closer and keep it still for a moment. Very small teeth, and teeth the color of the sand, are the hardest. A buried tooth cannot be found, because the camera sees only the surface. A photo is examined in more detail than the live camera.</p>
<h2>A measurement looks wrong</h2>
<p>Lay the coin flat, as high as the tooth, and point the camera straight down. In Analyze, which is part of Pro, check every point and drag the ones that are off. If you have calipers, enter what they say.</p>
<h2>I am getting a new phone</h2>
<p>On the old phone, open My finds, tap Backup, then Make a backup. Save the file somewhere you can reach from the new phone, then tap Restore a backup there.</p>
<h2>The camera stays black</h2>
<p>Close other apps that use the camera. If you said no to camera access before, the scanner shows a button that opens your settings.</p>
<h2>My finds are in the web version</h2>
<p>Finds you saved in the <a href="{WEB_APP}">web version</a> are still there, in the same browser. You can open, edit, export and back them up. Scanning and the other Plus and Pro tools are locked there, because memberships are not on sale yet.</p>
<h2>Something else</h2>
<p><a href="{ISSUES}">Report a problem</a> on our project page. That page is public, so do not post locations or private photos.</p>
</div></div>'''

if __name__ == '__main__':
    shutil.rmtree(OUT, ignore_errors=True)
    shutil.copytree(HERE / 'img', OUT / 'img')
    (OUT / 'style.css').write_text((HERE / 'style.css').read_text(encoding='utf8'), encoding='utf8', newline='\n')
    pages = {
        'index': ('Shark Tooth Finder', 'A phone app that marks likely fossil shark teeth on the surface of the sand.', HOME),
        'privacy': ('Privacy, Shark Tooth Finder', 'Photos, finds and locations stay on your device.', PRIVACY),
        'terms': ('Terms of use, Shark Tooth Finder', 'Terms for using Shark Tooth Finder.', TERMS),
        'support': ('Support, Shark Tooth Finder', 'Help with Shark Tooth Finder.', SUPPORT),
    }
    for name, (title, description, body) in pages.items():
        folder = OUT if name == 'index' else OUT / name  # /privacy is served from privacy/index.html
        folder.mkdir(exist_ok=True)
        (folder / 'index.html').write_text(page(title, description, body), encoding='utf8', newline='\n')
    (OUT / 'robots.txt').write_text('User-agent: *\nAllow: /\n', newline='\n')
    print(sorted(p.name for p in OUT.iterdir()))
