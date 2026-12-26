import * as DocumentPicker from 'expo-document-picker';

/** Web implementation: a normal download and a file chooser. */

export async function saveBackupFile(name: string, lines: AsyncIterable<string>): Promise<void> {
  const parts: string[] = [];
  for await (const line of lines) parts.push(line);
  const url = URL.createObjectURL(new Blob(parts, { type: 'application/octet-stream' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Lets the user pick a file and passes its text on. Returns false if they cancelled. */
export async function readBackupFile(onChunk: (text: string) => Promise<void>): Promise<boolean> {
  const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', base64: false });
  const file = picked.assets?.[0]?.file;
  if (!file) return false;
  await onChunk(await file.text());
  return true;
}
