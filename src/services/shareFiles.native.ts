import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** iOS and Android implementation: makes the file, then opens the phone's share sheet. */

/** Sharing can end before the other app has read the file, so it stays until the next one is made. */
export function fresh(name: string): File {
  const folder = new Directory(Paths.cache, 'shared');
  if (folder.exists) folder.delete();
  folder.create({ intermediates: true });
  return new File(folder, name);
}

export async function share(file: File, mimeType: string, dialogTitle: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle });
}

export async function saveTextFile(name: string, mime: string, text: string): Promise<void> {
  const file = fresh(name);
  file.create();
  await file.write(text);
  await share(file, mime, 'Save your export');
}
