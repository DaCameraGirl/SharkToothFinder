/**
 * Runs the app's own photo scan over the benchmark photos.
 * Usage: npm run benchmark [-- --old] [-- --json out.json]
 * `--old` measures the original rule-based detector for comparison.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import * as ort from 'onnxruntime-web';
import { NeuralToothDetector } from '@/cv/neuralDetector';
import { MODEL_INPUT } from '@/cv/neuralGeometry';
import { scanFullResolutionTiled } from '@/cv/tiledScanner';
import { ENHANCEMENT_PRESETS } from '@/cv/visualEnhancement';
import { BoundingBox } from '@/types/domain';

interface Photo {
  id: string;
  image: string;
  teeth: BoundingBox[];
}

const CACHE = 'ml/datasets/cache/benchmark';
const old = process.argv.includes('--old');
const THRESHOLDS = old ? [0.34, 0.42, 0.55, 0.65, 0.75] : [0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.7];
const MATCH_IOU = 0.3;

function iou(a: BoundingBox, b: BoundingBox): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / (a.width * a.height + b.width * b.height - w * h);
}

async function load(photo: Photo): Promise<Buffer> {
  const file = `${CACHE}/${photo.id}.jpg`;
  if (!existsSync(file)) {
    mkdirSync(CACHE, { recursive: true });
    const res = await fetch(photo.image, { headers: { 'User-Agent': 'fossil-detector-eval/1.0' } });
    if (!res.ok) throw new Error(`${photo.id}: HTTP ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    await new Promise((r) => setTimeout(r, 500));
  }
  return readFileSync(file);
}

const { photos } = JSON.parse(readFileSync('ml/benchmark/photos.json', 'utf8')) as { photos: Photo[] };
ort.env.wasm.numThreads = 1; // As in the browser.
const session = old ? null : await ort.InferenceSession.create(new Uint8Array(readFileSync('assets/model/tooth-detector.onnx')));
const detector = new NeuralToothDetector(async () => async (input) => {
  const out = await session!.run({ image: new ort.Tensor('float32', input, [1, 3, MODEL_INPUT, MODEL_INPUT]) });
  return { heat: out.heat!.data as Float32Array, box: out.box!.data as Float32Array };
});
const scans = [];
let ms = 0;
for (const photo of photos) {
  const { width, height, data } = jpeg.decode(await load(photo), { useTArray: true, maxMemoryUsageInMB: 256 });
  const frame = { width, height, data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength), timestampMs: 0 };
  const options = { minConfidence: THRESHOLDS[0]!, maxCandidates: 200 };
  const result = old
    ? scanFullResolutionTiled(frame, ENHANCEMENT_PRESETS.shell_bed, options)
    : (await detector.scanPhoto(frame, options))!;
  ms += result.processingTimeMs;
  scans.push({ photo, found: result.candidates.map((c) => ({ box: c.normalizedBbox, score: c.confidence })) });
}

const teeth = photos.reduce((n, p) => n + p.teeth.length, 0);
const negatives = photos.filter((p) => p.teeth.length === 0).length;
const rows = THRESHOLDS.map((threshold) => {
  let hits = 0;
  let falseOnNegatives = 0;
  let cleanNegatives = 0;
  for (const { photo, found } of scans) {
    const kept = found.filter((f) => f.score >= threshold);
    hits += photo.teeth.filter((t) => kept.some((f) => iou(f.box, t) >= MATCH_IOU)).length;
    if (photo.teeth.length === 0) {
      falseOnNegatives += kept.length;
      if (kept.length === 0) cleanNegatives++;
    }
  }
  return {
    threshold,
    teethFound: `${hits}/${teeth}`,
    falsePerNegativePhoto: Number((falseOnNegatives / negatives).toFixed(1)),
    negativePhotosClean: `${cleanNegatives}/${negatives}`,
  };
});
console.table(rows);
console.log(`${photos.length} photos, ${(ms / photos.length).toFixed(0)} ms each on this computer`);
const out = process.argv.indexOf('--json');
if (out > 0) writeFileSync(process.argv[out + 1]!, JSON.stringify({ rows, scans }, null, 1));
