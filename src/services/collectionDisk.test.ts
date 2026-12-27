import { beforeEach, describe, expect, it, vi } from 'vitest';

/** A tiny phone storage. `failAt` stops the n-th change, like a battery that dies. */
const disk = vi.hoisted(() => ({ files: new Map<string, string>(), old: null as string | null, changes: 0, failAt: 0 }));
const change = () => {
  disk.changes++;
  if (disk.changes === disk.failAt) throw new Error('power lost');
};

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => disk.old } }));
vi.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(...parts: Array<string | { uri: string }>) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    get exists() { return disk.files.has(this.uri); }
    create() { change(); disk.files.set(this.uri, ''); }
    delete() { change(); disk.files.delete(this.uri); }
    async text() { return disk.files.get(this.uri)!; }
    async write(t: string) { change(); disk.files.set(this.uri, t); }
    async move(to: File) {
      if (to.exists) throw new Error('already there');
      change();
      disk.files.set(to.uri, disk.files.get(this.uri)!);
      disk.files.delete(this.uri);
    }
  }
  return { File, Directory: class extends File { get exists() { return true; } }, Paths: { document: 'doc' } };
});

import { readCollectionText, writeCollectionText } from '@/services/collectionDisk.native';

describe('collection file on phones', () => {
  beforeEach(() => {
    disk.files.clear();
    Object.assign(disk, { old: null, changes: 0, failAt: 0 });
  });

  it('starts empty, then takes over the finds of version 1.0 once', async () => {
    expect(await readCollectionText()).toBeNull();
    disk.old = '[1]';
    expect(await readCollectionText()).toBe('[1]');
    await writeCollectionText('[1,2]');
    expect(await readCollectionText()).toBe('[1,2]');
  });

  it('loses at most the last change, wherever the power goes', async () => {
    for (let failAt = 1; failAt <= 7; failAt++) {
      disk.files.clear();
      disk.failAt = 0;
      await writeCollectionText('one');
      await writeCollectionText('two');
      Object.assign(disk, { changes: 0, failAt });
      const done = await writeCollectionText('three').then(() => true, () => false);
      expect(['two', 'three'], `stopped at change ${failAt}`).toContain(await readCollectionText());
      if (done) expect(await readCollectionText()).toBe('three');
      disk.failAt = 0;
      await writeCollectionText('four');
      expect(await readCollectionText()).toBe('four');
    }
  });
});
