import { beforeEach, describe, expect, it, vi } from 'vitest';

/** A tiny phone storage. `failAt` stops the n-th change, like a battery that dies. */
const disk = vi.hoisted(() => ({ files: new Map<string, string>(), old: null as string | null, changes: 0, failAt: 0 }));
const change = () => {
  disk.changes++;
  if (disk.changes === disk.failAt) throw new Error('power lost');
};

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => disk.old, removeItem: async () => void (disk.old = null) } }));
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
    expect(disk.old).toBeNull(); // deleted finds must not live on there
  });

  it('opens the spare when the file is empty or cut off, and never replaces the spare with it', async () => {
    for (const damaged of ['', '[1,', '{}']) {
      disk.files.clear();
      await writeCollectionText('[1]');
      await writeCollectionText('[1,2]');
      const [main] = [...disk.files.keys()].filter((k) => k.endsWith('finds.json'));
      disk.files.set(main!, damaged);
      expect(await readCollectionText()).toBe('[1]');
      await writeCollectionText('[1,3]');
      expect(await readCollectionText()).toBe('[1,3]');
      disk.files.delete(main!);
      expect(await readCollectionText()).toBe('[1]');
    }
  });

  it('still hands over damaged text when nothing better is left, so it can be set aside', async () => {
    await writeCollectionText('[1,');
    expect(await readCollectionText()).toBe('[1,');
  });

  it('loses at most the last change, wherever the power goes', async () => {
    for (let failAt = 1; failAt <= 7; failAt++) {
      disk.files.clear();
      disk.failAt = 0;
      await writeCollectionText('[1]');
      await writeCollectionText('[2]');
      Object.assign(disk, { changes: 0, failAt });
      const done = await writeCollectionText('[3]').then(() => true, () => false);
      expect(['[2]', '[3]'], `stopped at change ${failAt}`).toContain(await readCollectionText());
      if (done) expect(await readCollectionText()).toBe('[3]');
      disk.failAt = 0;
      await writeCollectionText('[4]');
      expect(await readCollectionText()).toBe('[4]');
    }
  });
});
