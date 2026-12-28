import { resolvePhotoUri } from '@/services/photoStore';
import { readImageFrame } from '@/services/pixelReader';
import { groupSimilar, photoFingerprint } from '@/services/similarPhotos';
import { CollectionEntry } from '@/types/domain';

/** Reads the photos one at a time, because each one is decoded in memory. */
export async function findRepeats(entries: CollectionEntry[]): Promise<{ groups: string[][]; unread: number }> {
  const prints = [];
  let unread = 0;
  for (const e of entries) {
    const uri = resolvePhotoUri(e.photoUri);
    try {
      if (!uri) throw new Error('No photo');
      prints.push({ id: e.id, print: photoFingerprint(await readImageFrame(uri, 48)) });
    } catch {
      unread += 1;
    }
  }
  return { groups: groupSimilar(prints), unread };
}
