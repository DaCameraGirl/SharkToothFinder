// Puts the ONNX Runtime files and the detector where the web app serves them.
import { copyFileSync, mkdirSync } from 'node:fs';

mkdirSync('public/ort', { recursive: true });
for (const file of ['ort.wasm.min.js', 'ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.mjs']) {
  copyFileSync(`node_modules/onnxruntime-web/dist/${file}`, `public/ort/${file}`);
}
copyFileSync('assets/model/tooth-detector.onnx', 'public/ort/tooth-detector.onnx');
