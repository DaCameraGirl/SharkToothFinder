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

/** Power lost at the wrong moment can leave a file that exists but is empty or cut off. */
function isCollection(text: string | null): text is string {
  try {
    return Array.isArray(JSON.parse(text ?? ''));
  } catch {
    return false;
  }
}

export async function readCollectionText(): Promise<string | null> {
  let damaged: string | null = null;
  for (const file of [current(), spare()]) {
    if (!file.exists) continue;
    const text = await file.text();
    if (isCollection(text)) return text;
    damaged ||= text;
  }
  // First start after an update from 1.0, or nothing better is left.
  const old = await AsyncStorage.getItem(OLD_KEY);
  return isCollection(old) ? old : damaged || old;
}

let oldRemoved = false;
/** The entry of version 1.0 would otherwise keep finds, with their places, that were deleted since. */
async function removeOld(saved: string): Promise<void> {
  if (oldRemoved || (await current().text()) !== saved) return;
  await AsyncStorage.removeItem(OLD_KEY);
  oldRemoved = true;
}

export async function writeCollectionText(text: string): Promise<void> {
  const next = incoming();
  if (next.exists) next.delete();
  next.create();
  await next.write(text);
  const now = current();
  if (now.exists) {
    const before = await now.text();
    if (isCollection(before)) {
      const old = spare();
      if (old.exists) old.delete();
      await now.move(spare());
    } else {
      // A damaged file must not take the place of a good spare.
      if (before) await setAsideCollectionText(before);
      now.delete();
    }
  }
  await incoming().move(current());
  // The find is saved already, so a failure here is tried again with the next save.
  await removeOld(text).catch(() => undefined);
}

export async function setAsideCollectionText(text: string): Promise<void> {
  const file = new File(folder(), 'finds.unreadable.json');
  if (file.exists) file.delete();
  file.create();
  await file.write(text);
}
