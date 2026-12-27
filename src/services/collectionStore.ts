import AsyncStorage from '@react-native-async-storage/async-storage';
import { CollectionEntry } from '@/types/domain';

const COLLECTION_KEY = '@sharktoothfinder/collection_v1';
const RECOVERY_KEY = '@sharktoothfinder/collection_v1_unreadable';

/**
 * Reads the collection. A storage failure throws, so a caller can never mistake
 * it for an empty collection and overwrite the user's finds. Unparseable data is
 * set aside under a recovery key before an empty collection is returned.
 */
export async function loadCollection(): Promise<CollectionEntry[]> {
  const raw = await AsyncStorage.getItem(COLLECTION_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) return parsed as CollectionEntry[];
  } catch {
    // Handled below together with valid JSON of the wrong shape.
  }
  await AsyncStorage.setItem(RECOVERY_KEY, raw);
  return [];
}

export async function saveCollection(entries: CollectionEntry[]): Promise<void> {
  await AsyncStorage.setItem(COLLECTION_KEY, JSON.stringify(entries));
}

let pending: Promise<unknown> = Promise.resolve();

/** Runs changes one at a time so two quick saves cannot drop each other. */
function updateCollection(
  change: (existing: CollectionEntry[]) => CollectionEntry[]
): Promise<CollectionEntry[]> {
  const run = pending.then(async () => {
    const next = change(await loadCollection());
    await saveCollection(next);
    return next;
  });
  pending = run.catch(() => undefined);
  return run;
}

export async function upsertCollectionEntry(
  entry: CollectionEntry
): Promise<CollectionEntry[]> {
  return updateCollection((existing) =>
    existing.some((item) => item.id === entry.id)
      ? existing.map((item) => (item.id === entry.id ? entry : item))
      : [entry, ...existing]
  );
}

export async function deleteCollectionEntry(id: string): Promise<CollectionEntry[]> {
  return updateCollection((existing) => existing.filter((item) => item.id !== id));
}

/** Adds finds that are not here yet. Existing finds always win. */
export async function addMissingEntries(entries: CollectionEntry[]): Promise<CollectionEntry[]> {
  return updateCollection((existing) => {
    const have = new Set(existing.map((e) => e.id));
    return [...existing, ...entries.filter((e) => !have.has(e.id))];
  });
}
