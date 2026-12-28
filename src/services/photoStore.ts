import { cropImage } from '@/services/pixelReader';

/**
 * Web implementation: a blob: URL dies on reload, so the photo itself is stored
 * as a bounded data URI. Older entries keep whatever URI they were saved with.
 */
export async function persistPhoto(uri: string, _id: string): Promise<string> {
  return cropImage(uri, { x: 0, y: 0, width: 1, height: 1 }, 1024);
}

export function resolvePhotoUri(ref: string | null): string | null {
  return ref;
}

export function deletePhoto(_ref: string | null): void {
  // The data URI is removed together with its collection entry.
}

const PREFIX = 'data:image/jpeg;base64,';

/** The stored photo as JPEG base64, or null when it is missing. */
export async function readPhotoBase64(ref: string | null): Promise<string | null> {
  return ref?.startsWith(PREFIX) ? ref.slice(PREFIX.length) : null;
}

/** A smaller copy for a report, as a data URI. */
export async function reportPhoto(ref: string | null): Promise<string | null> {
  return ref ? cropImage(ref, { x: 0, y: 0, width: 1, height: 1 }, 900) : null;
}

export async function writePhotoBase64(_id: string, data: string): Promise<string> {
  return PREFIX + data;
}
