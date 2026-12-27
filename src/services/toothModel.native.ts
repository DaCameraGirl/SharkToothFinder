import { Asset } from 'expo-asset';
import { MODEL_INPUT, ModelOutput } from '@/cv/neuralGeometry';

/** iOS and Android implementation. The model ships inside the app, so no network is needed. */

export type RunModel = (input: Float32Array) => Promise<ModelOutput>;

let loading: Promise<RunModel> | null = null;

async function load(): Promise<RunModel> {
  // Importing this package starts its native code. Doing that here keeps a failure
  // from closing the whole app at launch.
  const { InferenceSession, Tensor } =
    require('onnxruntime-react-native') as typeof import('onnxruntime-react-native');
  const asset = Asset.fromModule(require('../../assets/model/tooth-detector.onnx'));
  await asset.downloadAsync();
  if (!asset.localUri) throw new Error('The detector could not be opened.');
  const session = await InferenceSession.create(asset.localUri, {
    executionProviders: ['cpu'],
    graphOptimizationLevel: 'all',
  });
  return async (input) => {
    const out = await session.run({
      image: new Tensor('float32', input, [1, 3, MODEL_INPUT, MODEL_INPUT]),
    });
    return { heat: out.heat!.data as Float32Array, box: out.box!.data as Float32Array };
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
