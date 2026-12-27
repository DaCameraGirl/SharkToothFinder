import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** iOS and Android implementation. Works in pieces so memory use stays small. */

export async function saveBackupFile(name: string, lines: AsyncIterable<string>): Promise<void> {
  // Sharing can end before the other app has read the file, so it is not deleted afterwards.
  // Only the newest backup is kept here, and the system may clear this folder.
  const folder = new Directory(Paths.cache, 'backup');
  if (folder.exists) folder.delete();
  folder.create({ intermediates: true });
  const file = new File(folder, name);
  file.create();
  try {
    for await (const line of lines) await file.write(line, { append: true });
    if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
    await Sharing.shareAsync(file.uri, { mimeType: 'application/octet-stream', dialogTitle: 'Save your backup' });
  } catch (error) {
    if (file.exists) file.delete();
    throw error;
  }
}

const CHUNK = 256 * 1024;

/** Lets the user pick a file and passes its text on. Returns false if they cancelled. */
export async function readBackupFile(onChunk: (text: string) => Promise<void>): Promise<boolean> {
  const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  const asset = picked.assets?.[0];
  if (!asset) return false;
  const file = new File(asset.uri);
  const handle = file.open(FileMode.ReadOnly);
  try {
    for (;;) {
      const bytes = await handle.readBytes(CHUNK);
      if (bytes.length === 0) return true;
      let text = '';
      for (let i = 0; i < bytes.length; i += 8192) {
        text += String.fromCharCode(...bytes.subarray(i, i + 8192));
      }
      await onChunk(text);
    }
  } finally {
    handle.close();
    if (file.exists) file.delete();
  }
}
