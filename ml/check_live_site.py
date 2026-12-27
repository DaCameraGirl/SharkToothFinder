"""Compares the public website with web-dist, and checks HTTPS, missing pages and security headers.

Usage: python ml/check_live_site.py [https://sharktoothfinder.compassultra.com]
"""
import http.client, pathlib, ssl, sys
from urllib.parse import urlsplit

DIST = pathlib.Path(__file__).resolve().parent.parent / 'web-dist'
host = urlsplit(sys.argv[1] if len(sys.argv) > 1 else 'https://sharktoothfinder.compassultra.com').netloc
problems = []


def get(path, secure=True):
    kind = http.client.HTTPSConnection if secure else http.client.HTTPConnection
    c = kind(host, timeout=20, **({'context': ssl.create_default_context()} if secure else {}))
    c.request('GET', path, headers={'User-Agent': 'site-check', 'Accept-Encoding': 'identity'})
    r = c.getresponse()
    return r.status, dict((k.lower(), v) for k, v in r.getheaders()), r.read()


for f in sorted(p for p in DIST.rglob('*') if p.is_file()):
    path = '/' + f.relative_to(DIST).as_posix()
    path = path.removesuffix('/index.html') or '/'
    status, headers, body = get('/' if path == '/index.html' else path)
    same = body.replace(b'\r\n', b'\n') == f.read_bytes().replace(b'\r\n', b'\n')
    print(status, 'same' if same else 'DIFFERENT', path, headers.get('content-type'))
    if status != 200 or not same:
        problems.append(path)
for path in ('/no-such-page', '/.git/config', '/.env'):
    status = get(path)[0]
    print(status, path)
    if status != 404:
        problems.append(f'{path} gave {status}')
status, headers, _ = get('/', secure=False)
print('http gives', status, headers.get('location'))
if not (status in (301, 302, 307, 308) and headers.get('location', '').startswith('https://')):
    problems.append('http does not lead to https')
headers, body = get('/')[1:]
for name, wanted in (('x-content-type-options', 'nosniff'), ('x-frame-options', 'deny'), ('strict-transport-security', 'max-age=')):
    value = headers.get(name, 'missing')
    print(f'{name}: {value}')
    if wanted not in value.lower():
        problems.append(f'{name} is {value}')
if b'cloudflareinsights' in body:
    problems.append('Cloudflare adds an analytics script, and the privacy page says there is none')
print('PROBLEMS: ' + ', '.join(problems) if problems else 'Live website OK')
sys.exit(bool(problems))
