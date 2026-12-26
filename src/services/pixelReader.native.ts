import { AlphaType, ColorType, Skia } from '@shopify/react-native-skia';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { BoundingBox, ImageFrame } from '@/types/domain';

/**
 * iOS and Android implementation. The operating system applies EXIF rotation and
 * does the resize, so a full camera image never has to be held in JavaScript.
 */

export function deleteTempFile(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Cache files are also cleaned by the system; failing to delete one is harmless.
  }
}

async function renderScaled(
  uri: string,
  maxDim: number | undefined,
  region?: BoundingBox
): Promise<string> {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  const context = ImageManipulator.manipulate(original);
  let width = original.width;
  let height = original.height;
  if (region) {
    const originX = Math.min(width - 1, Math.max(0, Math.floor(region.x * width)));
    const originY = Math.min(height - 1, Math.max(0, Math.floor(region.y * height)));
    const cropW = Math.min(width - originX, Math.max(1, Math.round(region.width * width)));
    const cropH = Math.min(height - originY, Math.max(1, Math.round(region.height * height)));
    context.crop({ originX, originY, width: cropW, height: cropH });
    width = cropW;
    height = cropH;
  }
  if (maxDim && Math.max(width, height) > maxDim) {
    context.resize(width >= height ? { width: maxDim } : { height: maxDim });
  }
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.92 });
  rendered.release();
  context.release();
  original.release();
  return saved.uri;
}

/** Decodes an image to RGBA, scaled so its longest side is at most `maxDim`. */
export async function readImageFrame(uri: string, maxDim?: number): Promise<ImageFrame> {
  const scaledUri = await renderScaled(uri, maxDim);
  try {
    const encoded = await Skia.Data.fromURI(scaledUri);
    const image = Skia.Image.MakeImageFromEncoded(encoded);
    if (!image) throw new Error('This image could not be opened.');
    const width = image.width();
    const height = image.height();
    const pixels = image.readPixels(0, 0, {
      width,
      height,
      colorType: ColorType.RGBA_8888,
      alphaType: AlphaType.Unpremul,
    });
    image.dispose();
    encoded.dispose();
    if (!(pixels instanceof Uint8Array)) {
      throw new Error('This image could not be read.');
    }
    return {
      width,
      height,
      data: new Uint8ClampedArray(pixels.buffer as ArrayBuffer, pixels.byteOffset, pixels.byteLength),
      timestampMs: Date.now(),
    };
  } finally {
    deleteTempFile(scaledUri);
  }
}

/** Crops a normalized region, scaled so its longest side is at most `maxDim`. */
export async function cropImage(
  uri: string,
  region: BoundingBox,
  maxDim: number
): Promise<string> {
  return renderScaled(uri, maxDim, region);
}
