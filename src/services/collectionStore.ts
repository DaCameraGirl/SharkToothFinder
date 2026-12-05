import AsyncStorage from '@react-native-async-storage/async-storage';
import { CollectionEntry } from '@/types/domain';

const COLLECTION_KEY = '@sharktoothfinder/collection_v1';

export async function loadCollection(): Promise<CollectionEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(COLLECTION_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as CollectionEntry[]) : [];
  } catch {
    return [];
  }
}

export async function saveCollection(entries: CollectionEntry[]): Promise<void> {
  await AsyncStorage.setItem(COLLECTION_KEY, JSON.stringify(entries));
}

export async function upsertCollectionEntry(
  entry: CollectionEntry
): Promise<CollectionEntry[]> {
  const existing = await loadCollection();
  const idx = existing.findIndex((item) => item.id === entry.id);
  const next =
    idx >= 0
      ? existing.map((item, i) => (i === idx ? entry : item))
      : [entry, ...existing];
  await saveCollection(next);
  return next;
}

export async function deleteCollectionEntry(id: string): Promise<CollectionEntry[]> {
  const existing = await loadCollection();
  const next = existing.filter((item) => item.id !== id);
  await saveCollection(next);
  return next;
}
