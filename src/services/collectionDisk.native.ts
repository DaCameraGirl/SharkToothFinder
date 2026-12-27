import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';

/**
 * iOS and Android implementation. Version 1.0 kept the whole collection in one entry of the phone's
 * key-value storage. Android cannot read an entry back once it passes about 2 MB, so a large
 * collection would have stopped opening. A file has no such limit.
 *
 * Each save writes a new file completely before it takes the place of the old one, and the old one
 * stays as a spare. A battery that dies in between never costs more than the last change.
 */
const OLD_KEY = '@sharktoothfinder/collection_v1';

function folder(): Directory {
  const dir = new Directory(Paths.document, 'collection');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}
const current = () => new File(folder(), 'finds.json');
const spare = () => new File(folder(), 'finds.previous.json');
const incoming = () => new File(folder(), 'finds.new.json');

export async function readCollectionText(): Promise<string | null> {
  for (const file of [current(), spare()]) {
    if (file.exists) return file.text();
  }
  // First start after an update from 1.0. The old entry is left alone as one more copy.
  return AsyncStorage.getItem(OLD_KEY);
}

export async function writeCollectionText(text: string): Promise<void> {
  const next = incoming();
  if (next.exists) next.delete();
  next.create();
  await next.write(text);
  const now = current();
  if (now.exists) {
    const old = spare();
    if (old.exists) old.delete();
    await now.move(spare());
  }
  await incoming().move(current());
}

export async function setAsideCollectionText(text: string): Promise<void> {
  const file = new File(folder(), 'finds.unreadable.json');
  if (file.exists) file.delete();
  file.create();
  await file.write(text);
}
