// Puts the ONNX Runtime files and the detector where the web app serves them.
// A closed build has no scanner, so it gets none of them. Everything in public/ is published.
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { buildMode } from './build-mode.js';

const open = buildMode(process.env.EXPO_PUBLIC_BILLING) !== 'closed';
rmSync('public/ort', { recursive: true, force: true });
if (open) mkdirSync('public/ort', { recursive: true });
for (const file of open ? ['ort.wasm.min.js', 'ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.mjs'] : []) {
  copyFileSync(`node_modules/onnxruntime-web/dist/${file}`, `public/ort/${file}`);
}
if (open) copyFileSync('assets/model/tooth-detector.onnx', 'public/ort/tooth-detector.onnx');
