import { BoundingBox, ImageFrame } from '@/types/domain';

/** Web implementation. `pixelReader.native.ts` is the iOS and Android one. */

function loadImage(uri: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('This image could not be opened.'));
    img.src = uri;
  });
}

function drawToCanvas(
  source: CanvasImageSource,
  crop: BoundingBox,
  width: number,
  height: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('This browser cannot read image pixels.');
  ctx.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
  return { canvas, ctx };
}

/** Decodes an image to RGBA, scaled so its longest side is at most `maxDim`. */
export async function readImageFrame(uri: string, maxDim?: number): Promise<ImageFrame> {
  const img = await loadImage(uri);
  const scale = maxDim ? Math.min(1, maxDim / Math.max(img.width, img.height, 1)) : 1;
  const width = Math.max(16, Math.round(img.width * scale));
  const height = Math.max(16, Math.round(img.height * scale));
  const { ctx } = drawToCanvas(
    img,
    { x: 0, y: 0, width: img.width, height: img.height },
    width,
    height
  );
  return {
    width,
    height,
    data: ctx.getImageData(0, 0, width, height).data,
    timestampMs: Date.now(),
  };
}

/** Crops a normalized region, scaled so its longest side is at most `maxDim`. */
export async function cropImage(
  uri: string,
  region: BoundingBox,
  maxDim: number
): Promise<string> {
  const img = await loadImage(uri);
  const crop = {
    x: region.x * img.width,
    y: region.y * img.height,
    width: Math.max(1, region.width * img.width),
    height: Math.max(1, region.height * img.height),
  };
  const scale = Math.min(4, maxDim / Math.max(crop.width, crop.height));
  const { canvas } = drawToCanvas(
    img,
    crop,
    Math.max(1, Math.round(crop.width * scale)),
    Math.max(1, Math.round(crop.height * scale))
  );
  return canvas.toDataURL('image/jpeg', 0.9);
}
