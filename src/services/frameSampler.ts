import { Platform } from 'react-native';
import { ImageFrame } from '@/types/domain';

/**
 * Samples an RGBA ImageFrame from a web Image/URI or Video element at a bounded
 * analysis resolution (maxWidth x maxHeight) to keep CPU & memory usage low.
 */
export async function sampleImageUriToFrame(
  uri: string,
  maxDim = 240
): Promise<ImageFrame | null> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return null;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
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
