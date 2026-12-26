import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CollectionEntry } from '@/types/domain';

const store = new Map<string, string>();
let failReads = false;

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => {
      if (failReads) throw new Error('disk error');
      await new Promise((r) => setTimeout(r, 1));
      return store.get(k) ?? null;
    },
    setItem: async (k: string, v: string) => {
      await new Promise((r) => setTimeout(r, 1));
      store.set(k, v);
    },
  },
}));

const { deleteCollectionEntry, loadCollection, upsertCollectionEntry } = await import(
  '@/services/collectionStore'
);
const KEY = '@sharktoothfinder/collection_v1';
const entry = (id: string, notes = '') => ({ id, notes }) as CollectionEntry;

describe('collectionStore', () => {
  beforeEach(() => {
    store.clear();
    failReads = false;
  });

  it('keeps both finds when two saves overlap', async () => {
    await Promise.all([upsertCollectionEntry(entry('a')), upsertCollectionEntry(entry('b'))]);
    expect((await loadCollection()).map((e) => e.id).sort()).toEqual(['a', 'b']);
  });

  it('updates in place and deletes', async () => {
    await upsertCollectionEntry(entry('a'));
    await upsertCollectionEntry(entry('b'));
    await upsertCollectionEntry(entry('a', 'edited'));
    expect((await loadCollection()).find((e) => e.id === 'a')?.notes).toBe('edited');
    expect((await deleteCollectionEntry('a')).map((e) => e.id)).toEqual(['b']);
  });

  it('never overwrites finds when storage cannot be read', async () => {
    await upsertCollectionEntry(entry('a'));
    failReads = true;
    await expect(upsertCollectionEntry(entry('b'))).rejects.toThrow('disk error');
    failReads = false;
    expect((await loadCollection()).map((e) => e.id)).toEqual(['a']);
    await upsertCollectionEntry(entry('c'));
    expect(await loadCollection()).toHaveLength(2);
  });

  it('sets unreadable data aside instead of losing it', async () => {
    store.set(KEY, '[{"id":"a"');
    await upsertCollectionEntry(entry('b'));
    expect(store.get(`${KEY}_unreadable`)).toBe('[{"id":"a"');
  });
});
