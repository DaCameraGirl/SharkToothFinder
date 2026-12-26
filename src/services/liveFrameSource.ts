import type { CameraView } from 'expo-camera';
import { ImageFrame } from '@/types/domain';

export interface LiveFrame {
  frame: ImageFrame;
  /** Image the frame came from, for inspecting or saving a live detection. */
  stillUri: string;
  /** The preview is flipped on screen. The frame and still never are. */
  mirrored: boolean;
}

const STILL_MAX_DIM = 1280;

/** Web implementation: reads the preview's <video> element. */
export async function captureLiveFrame(
  _camera: CameraView | null,
  maxDim: number
): Promise<LiveFrame | null> {
  const video = document.querySelector('video');
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null;

  const draw = (limit: number) => {
    const scale = Math.min(1, limit / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(16, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(16, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('This browser cannot read camera pixels.');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return { canvas, ctx };
  };

  const small = draw(maxDim);
  const still = draw(STILL_MAX_DIM);
  const { width, height } = small.canvas;
  return {
    frame: {
      width,
      height,
      data: small.ctx.getImageData(0, 0, width, height).data,
      timestampMs: Date.now(),
    },
    stillUri: still.canvas.toDataURL('image/jpeg', 0.85),
    mirrored: new DOMMatrix(getComputedStyle(video).transform).a < 0,
  };
}

export function releaseStill(_uri: string): void {
  // Data URIs are garbage collected.
}
