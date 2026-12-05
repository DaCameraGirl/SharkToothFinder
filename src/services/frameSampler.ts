import { Platform } from 'react-native';
import { BoundingBox, ImageFrame } from '@/types/domain';

/**
 * Samples an RGBA ImageFrame from a web Image/URI.
 * Preserves original resolution by default unless maxDim is explicitly provided.
 */
export async function sampleImageUriToFrame(
  uri: string,
  maxDim?: number
): Promise<ImageFrame | null> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return null;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const scale =
        maxDim && maxDim > 0
          ? Math.min(1, maxDim / Math.max(img.width, img.height, 1))
          : 1;
      const w = Math.max(16, Math.round(img.width * scale));
      const h = Math.max(16, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      resolve({
        width: w,
        height: h,
        data: imageData.data,
        timestampMs: Date.now(),
      });
    };
    img.onerror = () => resolve(null);
    img.src = uri;
  });
}

/**
 * Samples the active HTMLVideoElement from expo-camera Web into an RGBA ImageFrame.
 */
export function sampleWebVideoElementToFrame(
  maxDim = 200
): ImageFrame | null {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return null;
  }
  const video = document.querySelector('video');
  if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return null;
  }

  const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
  const w = Math.max(16, Math.round(video.videoWidth * scale));
  const h = Math.max(16, Math.round(video.videoHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  return {
    width: w,
    height: h,
    data: imageData.data,
    timestampMs: Date.now(),
  };
}

/**
 * Automatically extracts a magnified crop data URI around a suspected shark tooth
 * bounding box for crisp loupe inspection.
 */
export async function extractMagnifiedPatchUri(
  uri: string,
  normalizedBbox: BoundingBox,
  paddingFraction = 0.35
): Promise<string | null> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return null;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const padX = normalizedBbox.width * paddingFraction;
      const padY = normalizedBbox.height * paddingFraction;
      const nx = Math.max(0, normalizedBbox.x - padX);
      const ny = Math.max(0, normalizedBbox.y - padY);
      const nw = Math.min(1 - nx, normalizedBbox.width + padX * 2);
      const nh = Math.min(1 - ny, normalizedBbox.height + padY * 2);

      const sx = Math.floor(nx * img.width);
      const sy = Math.floor(ny * img.height);
      const sw = Math.max(16, Math.ceil(nw * img.width));
      const sh = Math.max(16, Math.ceil(nh * img.height));

      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, 256, 256);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(null);
    img.src = uri;
  });
}
