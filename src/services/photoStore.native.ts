import { Directory, File, Paths } from 'expo-file-system';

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
