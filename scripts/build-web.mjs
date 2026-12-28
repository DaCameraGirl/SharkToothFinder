// Builds the web version for its address on GitHub Pages. It can be installed on Windows, Mac
// and Chromebooks from the browser, and works without a network after the first visit.
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { buildMode, WEB_FOLDERS } from './build-mode.js';
import './copy-web-runtime.mjs';

const base = process.env.WEB_BASE_URL ?? '/SharkToothFinder';
// Only `dist` is ever published, so an open build can never land there.
const mode = buildMode(process.env.EXPO_PUBLIC_BILLING);
const out = WEB_FOLDERS[mode];
rmSync(out, { recursive: true, force: true });
execSync(`npx expo export --platform web --output-dir ${out}`, {
  stdio: 'inherit',
  env: { ...process.env, WEB_BASE_URL: base },
});

copyFileSync('assets/brand/icon.png', join(out, 'app-icon.png'));
const size = readFileSync('assets/brand/icon.png').readUInt32BE(16);
writeFileSync(
  join(out, 'app.webmanifest'),
  JSON.stringify({
    id: `${base}/`,
    name: 'Shark Tooth Finder',
    short_name: 'ToothFinder',
    description: mode === 'closed' ? 'A private record of your fossil shark tooth finds.' : 'Marks likely fossil shark teeth on the surface of the sand.',
    start_url: `${base}/`,
    scope: `${base}/`,
    display: 'standalone',
    background_color: '#071821',
    theme_color: '#071821',
    icons: [{ src: `${base}/app-icon.png`, sizes: `${size}x${size}`, type: 'image/png' }],
  })
);
writeFileSync(
  join(out, 'offline.js'),
  `if ('serviceWorker' in navigator) navigator.serviceWorker.register('${base}/worker.js').catch(() => undefined);\n`
);
const index = join(out, 'index.html');
writeFileSync(
  index,
  readFileSync(index, 'utf8').replace(
    '</head>',
    `<link rel="manifest" href="${base}/app.webmanifest"/><link rel="apple-touch-icon" href="${base}/app-icon.png"/><script src="${base}/offline.js" defer></script></head>`
  )
);

const walk = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
const files = walk(out).filter((f) => !f.endsWith('metadata.json')).sort();
const hash = createHash('sha256');
for (const f of files) hash.update(readFileSync(f));
const urls = files.map((f) => `${base}/${relative(out, f).split(sep).join('/')}`.replace(/\/index\.html$/, '/'));
writeFileSync(
  join(out, 'worker.js'),
  `// Keeps this version of the app for use without a network. A newer version takes over once every window is closed.
const CACHE = 'stf-${hash.digest('hex').slice(0, 16)}';
const FILES = ${JSON.stringify(urls)};
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((u) => new Request(u, { cache: 'reload' }))))));
self.addEventListener('activate', (e) =>
  e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith('stf-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
);
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? '${base}/' : url.pathname;
  e.respondWith(caches.open(CACHE).then((c) => c.match(key)).then((hit) => hit ?? fetch(e.request)));
});
`
);
console.log(`Web build (${mode}) in ${out}, ${files.length} files kept for offline use`);
