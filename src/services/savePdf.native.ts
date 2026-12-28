import { File } from 'expo-file-system';
import * as Print from 'expo-print';
import { fresh, share } from '@/services/shareFiles.native';
import { withLimit } from '@/services/timeLimit';

/** iOS and Android implementation. Part of Pro, so only the paid tools import it. */

/** expo-print never answers when the web engine that draws the page freezes or is closed by the phone. */
const PDF_LIMIT_MS = 180_000;

export async function savePdf(name: string, html: string): Promise<void> {
  const work = Print.printToFileAsync({ html, margins: { top: 45, right: 42, bottom: 45, left: 42 } });
  const { uri } = await withLimit(work, PDF_LIMIT_MS, (late) => new File(late.uri).delete());
  const made = new File(uri);
  await made.move(fresh(`${name}.pdf`));
  await share(made, 'application/pdf', 'Save your PDF');
}
