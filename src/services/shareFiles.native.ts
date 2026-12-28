import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { withLimit } from '@/services/timeLimit';

/** iOS and Android implementation: makes the file, then opens the phone's share sheet. */

/** Sharing can end before the other app has read the file, so it stays until the next one is made. */
function fresh(name: string): File {
  const folder = new Directory(Paths.cache, 'shared');
  if (folder.exists) folder.delete();
  folder.create({ intermediates: true });
  return new File(folder, name);
}

async function share(file: File, mimeType: string, dialogTitle: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle });
}

export async function saveTextFile(name: string, mime: string, text: string): Promise<void> {
  const file = fresh(name);
  file.create();
  await file.write(text);
  await share(file, mime, 'Save your export');
}

/** expo-print never answers when the web engine that draws the page freezes or is closed by the phone. */
const PDF_LIMIT_MS = 180_000;

export async function savePdf(name: string, html: string): Promise<void> {
  const work = Print.printToFileAsync({ html, margins: { top: 45, right: 42, bottom: 45, left: 42 } });
  const { uri } = await withLimit(work, PDF_LIMIT_MS, (late) => new File(late.uri).delete());
  const made = new File(uri);
  await made.move(fresh(`${name}.pdf`));
  await share(made, 'application/pdf', 'Save your PDF');
}
