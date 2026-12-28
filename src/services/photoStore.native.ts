import { Directory, File, Paths } from 'expo-file-system';
import { cropImage, deleteTempFile } from '@/services/pixelReader.native';

const SCHEME = 'photo:';

function photoDirectory(): Directory {
  const dir = new Directory(Paths.document, 'finds');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

/**
 * Copies a photo out of the purgeable cache. Only the file name is stored,
 * because iOS changes the app's absolute path when the app is updated.
 */
export async function persistPhoto(uri: string, id: string): Promise<string> {
  const name = `${id}.jpg`;
  await new File(uri).copy(new File(photoDirectory(), name));
  return `${SCHEME}${name}`;
}

export function resolvePhotoUri(ref: string | null): string | null {
  if (!ref) return null;
  return ref.startsWith(SCHEME) ? new File(photoDirectory(), ref.slice(SCHEME.length)).uri : ref;
}

export function deletePhoto(ref: string | null): void {
  if (!ref?.startsWith(SCHEME)) return;
  const file = new File(photoDirectory(), ref.slice(SCHEME.length));
  if (file.exists) file.delete();
}

/** The stored photo as JPEG base64, or null when it is missing. */
export async function readPhotoBase64(ref: string | null): Promise<string | null> {
  const uri = resolvePhotoUri(ref);
  if (!uri || !new File(uri).exists) return null;
  const data = await new File(uri).base64();
  if (data.startsWith('/9j/')) return data;
  // Some imported photos are PNG or HEIC whatever their name says.
  const jpeg = await cropImage(uri, { x: 0, y: 0, width: 1, height: 1 }, 4096);
  try {
    return await new File(jpeg).base64();
  } finally {
    deleteTempFile(jpeg);
  }
}

/** A smaller copy for a report, as a data URI. Full photos of a whole collection would not fit in memory. */
export async function reportPhoto(ref: string | null): Promise<string | null> {
  const uri = resolvePhotoUri(ref);
  if (!uri || !new File(uri).exists) return null;
  const small = await cropImage(uri, { x: 0, y: 0, width: 1, height: 1 }, 900);
  try {
    return `data:image/jpeg;base64,${await new File(small).base64()}`;
  } finally {
    deleteTempFile(small);
  }
}

export async function writePhotoBase64(id: string, data: string): Promise<string> {
  const name = `${id}.jpg`;
  await new File(photoDirectory(), name).write(data, { encoding: 'base64' });
  return `${SCHEME}${name}`;
}
