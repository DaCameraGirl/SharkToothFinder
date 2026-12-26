import type { CameraView } from 'expo-camera';
import { deleteTempFile, readImageFrame } from '@/services/pixelReader.native';
import { ImageFrame } from '@/types/domain';

export interface LiveFrame {
  frame: ImageFrame;
  /** Image the frame came from, for inspecting or saving a live detection. */
  stillUri: string;
  /** The preview is flipped on screen. The frame and still never are. */
  mirrored: boolean;
}

/** iOS and Android implementation: silent stills from the active camera session. */
export async function captureLiveFrame(
  camera: CameraView | null,
  maxDim: number
): Promise<LiveFrame | null> {
  if (!camera) return null;
  const picture = await camera.takePictureAsync({
    quality: 0.6,
    exif: false,
    shutterSound: false,
  });
  if (!picture) return null;
  try {
    const frame = await readImageFrame(picture.uri, maxDim);
    return { frame, stillUri: picture.uri, mirrored: false };
  } catch (error) {
    deleteTempFile(picture.uri);
    throw error;
  }
}

export function releaseStill(uri: string): void {
  deleteTempFile(uri);
}
