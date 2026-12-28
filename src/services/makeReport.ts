import { PlaceChoice } from '@/services/exportData';
import { reportPhoto } from '@/services/photoStore';
import { buildReport, reportPhotos } from '@/services/report';
import { savePdf } from '@/services/shareFiles';
import { CollectionEntry } from '@/types/domain';

/** Makes the PDF report and offers it for saving. Returns what to tell the user. */
export async function makeReport(
  entries: CollectionEntry[],
  options: { title: string; collector: string; places: PlaceChoice; includeNotes: boolean; day: string }
): Promise<string> {
  const { day, ...content } = options;
  const photos = new Map<string, string>();
  let unread = 0;
  const chosen = reportPhotos(entries);
  for (const p of chosen.photos) {
    const small = await reportPhoto(p.uri).catch(() => null);
    if (small) photos.set(p.key, small);
    else unread++;
  }
  await savePdf(`shark-tooth-report-${day}`, buildReport(entries, photos, { ...content, nowIso: new Date().toISOString() }));
  return `The report is ready.${chosen.firstOnly ? ' It has only the first photo of each find, because there are many. Filter My finds first to get them all.' : ''}${unread ? ` ${unread} of the photos could not be read and are not in it.` : ''}`;
}
