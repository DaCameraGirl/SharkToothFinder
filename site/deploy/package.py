"""Build the website and pack it as one checked file. Usage: python site/deploy/package.py <output folder>"""
import gzip, hashlib, io, pathlib, subprocess, sys, tarfile

SITE = pathlib.Path(__file__).resolve().parent.parent
subprocess.run([sys.executable, str(SITE / 'build.py')], check=True)
git = lambda *a: subprocess.run(['git', *a], cwd=SITE, check=True, capture_output=True, text=True).stdout.strip()
name = git('rev-parse', '--short=10', 'HEAD') + ('-draft' if git('status', '--porcelain', '--', '.') else '')
(SITE / 'dist' / 'release.txt').write_text(name, encoding='utf8')
raw = io.BytesIO()
with tarfile.open(fileobj=raw, mode='w') as tar:
    for p in sorted((SITE / 'dist').rglob('*')):
        if p.is_file():
            info = tarfile.TarInfo(p.relative_to(SITE / 'dist').as_posix())
            info.size, info.mode = p.stat().st_size, 0o644
            tar.addfile(info, io.BytesIO(p.read_bytes()))
data = gzip.compress(raw.getvalue(), mtime=0)  # same content always gives the same checksum
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
(out / f'site-{name}.tar.gz').write_bytes(data)
print(name, hashlib.sha256(data).hexdigest(), len(data))
