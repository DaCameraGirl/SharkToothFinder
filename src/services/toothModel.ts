import Constants from 'expo-constants';
import { MODEL_INPUT, ModelOutput } from '@/cv/neuralGeometry';

/**
 * Web implementation. ONNX Runtime and the model are static files served with
 * the app, so scanning keeps working offline once they are cached.
 * `toothModel.native.ts` is the iOS and Android one.
 */

interface OrtTensor {
  data: Float32Array;
}
interface Ort {
  env: { wasm: { wasmPaths: string; numThreads: number } };
  Tensor: new (type: 'float32', data: Float32Array, dims: number[]) => OrtTensor;
  InferenceSession: {
    create(url: string, options: object): Promise<{
      run(feeds: Record<string, OrtTensor>): Promise<Record<string, OrtTensor>>;
    }>;
  };
}

export type RunModel = (input: Float32Array) => Promise<ModelOutput>;

let loading: Promise<RunModel> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = src;
    el.onload = () => resolve();
    el.onerror = () => {
      el.remove();
      reject(new Error('The detector could not be downloaded. Check your connection and try again.'));
    };
    document.head.appendChild(el);
  });
}

async function load(): Promise<RunModel> {
  const base = `${Constants.expoConfig?.experiments?.baseUrl ?? ''}/ort/`;
  const scope = globalThis as unknown as { ort?: Ort };
  if (!scope.ort) await loadScript(`${base}ort.wasm.min.js`);
  const ort = scope.ort!;
  ort.env.wasm.wasmPaths = base;
  ort.env.wasm.numThreads = 1; // Threads need special server headers.
  const session = await ort.InferenceSession.create(`${base}tooth-detector.onnx`, {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all',
  });
  return async (input) => {
    const out = await session.run({
      image: new ort.Tensor('float32', input, [1, 3, MODEL_INPUT, MODEL_INPUT]),
    });
    return { heat: out.heat!.data, box: out.box!.data };
  };
}

/** Loads once and is shared. A failed load can be tried again. */
export function loadToothModel(): Promise<RunModel> {
  loading ??= load().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}
