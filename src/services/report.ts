import { findDay } from '@/services/collectionQuery';
import { CREATOR, PlaceChoice, sharedPlace } from '@/services/exportData';
import { categoryName, COMPLETENESS_LABELS, computeRecord, CONDITION_LABELS, latestMeasurement, measurementCautions, measurementLines, METHOD_LABELS, NO_CATEGORY, NOT_IDENTIFIED, photosOf, typeName, ZONE_LABELS } from '@/services/specimen';
import { insights } from '@/services/analytics';
import { CollectionEntry, IdentificationRecord, MeasurementRecord } from '@/types/domain';

export interface ReportOptions {
  title: string;
  collector: string;
  places: PlaceChoice;
  includeNotes: boolean;
  nowIso: string;
}

/** Everything typed by a person goes through this, so a note can never become part of the page. */
export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const text = (s: string) => escapeHtml(s).replace(/\n/g, '<br>');

const LINES: Array<[string, string, string]> = [
  ['scaleA', 'scaleB', '#b45309'],
  ['scaleC', 'scaleD', '#b45309'],
  ['crownA', 'crownB', '#0f766e'],
  ['rootA', 'rootB', '#0f766e'],
];

/** Draws the marked points over the photo, at the photo's own proportions. */
function marks(m: MeasurementRecord): string {
  const w = 1000 * m.aspect;
  const at = (k: string) => (m.points[k] ? ([m.points[k]!.x * w, m.points[k]!.y * 1000] as const) : null);
  const line = (a: string, b: string, color: string) => {
    const [p, q] = [at(a), at(b)];
    return p && q ? `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="${color}" stroke-width="7"/>` : '';
  };
  const [tip, a, b] = [at('tip'), at('rootA'), at('rootB')];
  const far = tip && a && b ? (Math.hypot(tip[0] - a[0], tip[1] - a[1]) >= Math.hypot(tip[0] - b[0], tip[1] - b[1]) ? 'rootA' : 'rootB') : 'rootA';
  return `<svg viewBox="0 0 ${w} 1000" preserveAspectRatio="none">${LINES.map((l) => line(...l)).join('')}${line('tip', far, '#be123c')}</svg>`;
}

const row = (label: string, value: string) => (value ? `<tr><th>${label}</th><td>${value}</td></tr>` : '');

function identification(e: CollectionEntry, history: IdentificationRecord[], withNotes: boolean): string {
  const own = typeName(e);
  const basis = own === NOT_IDENTIFIED ? 'Not identified' : `${escapeHtml(own)}, confirmed by the collector`;
  // Newest first, and all of them, so a reader sees how the opinion came about.
  const lines = [...history].reverse().map((i) => {
    const types = escapeHtml(i.types.join(', '));
    const found = i.outcome === 'not_a_tooth' ? 'Probably not a shark tooth' : !types || i.outcome === 'inconclusive' ? 'Inconclusive' : i.method === 'assistant' ? `Types to compare: ${types}` : types;
    return `<br><span class="soft">${METHOD_LABELS[i.method]}, ${i.atIso.slice(0, 10)}. ${found}.${i.note && withNotes ? ` ${text(i.note)}` : ''}</span>`;
  });
  return basis + lines.join('');
}

/** Key of a photo in the map given to `buildReport`. The first photo of a find has an empty id. */
export const photoKey = (entryId: string, photoId: string) => `${entryId}/${photoId}`;

/** A phone builds the whole PDF in memory. */
export const MOST_PHOTOS_IN_PDF = 150;
/** Every photo, or only the first of each find when there are too many. */
export function reportPhotos(entries: CollectionEntry[]): { photos: Array<{ key: string; uri: string }>; firstOnly: boolean } {
  const of = (e: CollectionEntry) => photosOf(e).map((p) => ({ key: photoKey(e.id, p.id), uri: p.uri }));
  const all = entries.flatMap(of);
  const firstOnly = all.length > MOST_PHOTOS_IN_PDF;
  return { photos: firstOnly ? entries.flatMap((e) => of(e).slice(0, 1)) : all, firstOnly };
}

function specimen(e: CollectionEntry, photos: ReadonlyMap<string, string>, o: ReportOptions): string {
  const s = e.specimen ?? {};
  const m = latestMeasurement(e);
  const place = sharedPlace(e, o.places);
  const where = place
    ? `${place.latitude}, ${place.longitude}${place.rough ? ' (rounded to about 1 km)' : ''}`
    : e.location && o.places !== 'none'
      ? 'Withheld by the collector'
      : '';
  // The length in the collection counts. It gets its own line unless the analysis below says the same.
  const analyzed = m ? (m.correctedLengthMm ?? computeRecord(m)?.length.value ?? null) : null;
  const own = m && (e.estimatedLengthMm === null || e.estimatedLengthMm === analyzed)
    ? ''
    : row('Length', e.estimatedLengthMm === null ? 'Not measured' : `${e.estimatedLengthMm} mm, ${e.lengthSource === 'photo_scale' ? 'estimated from a coin in the photo' : 'entered by the collector'}`);
  const lengths = own + (m ? measurementLines(m).map((l) => row(l.label, escapeHtml(l.text))).join('') : '');
  const figures = photosOf(e).flatMap((p) => {
    const src = photos.get(photoKey(e.id, p.id));
    if (!src) return [];
    const marked = m && (m.photoId ?? '') === p.id ? marks(m) : '';
    return [`<div class="frame"><img src="${escapeHtml(src)}" alt="">${marked}</div>${p.caption ? `<p class="soft">${escapeHtml(p.caption)}</p>` : ''}`];
  });
  return `<section class="find">
<h2>${s.catalogNumber ? `<span class="no">${escapeHtml(s.catalogNumber)}</span> ` : ''}${escapeHtml(e.title)}</h2>
<div class="cols">
<div class="photo">${figures[0] ?? '<p class="soft">No photo</p>'}</div>
<table>
${row('Date found', findDay(e))}
${row('Identification', identification(e, s.identifications ?? [], o.includeNotes))}
${lengths}
${row('Condition', s.condition ? CONDITION_LABELS[s.condition] : '')}
${row('Completeness', s.completeness ? COMPLETENESS_LABELS[s.completeness] : '')}
${row('Category', categoryName(e) === NO_CATEGORY ? '' : escapeHtml(categoryName(e)))}
${row('Formation', escapeHtml(s.formation ?? ''))}
${row('Geologic age', s.geologicAge ? `${escapeHtml(s.geologicAge)} (recorded by the collector)` : '')}
${row('Beach zone', e.beachZone ? ZONE_LABELS[e.beachZone] : '')}
${row('Place', where)}
${row('Tags', escapeHtml((e.tags ?? []).join(', ')))}
</table>
</div>
${figures.length > 1 ? `<div class="more">${figures.slice(1).map((f) => `<div>${f}</div>`).join('')}</div>` : ''}
${m ? `<p class="soft">${escapeHtml(measurementCautions(m).join(' '))}</p>` : ''}
${s.geologyNotes && o.includeNotes ? `<p><b>Geology.</b> ${text(s.geologyNotes)}</p>` : ''}
${e.notes && o.includeNotes ? `<p><b>Notes.</b> ${text(e.notes)}</p>` : ''}
</section>`;
}

const STYLE = `
@page{size:letter;margin:16mm 15mm}
*{box-sizing:border-box}
body{font:10.5pt/1.45 -apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#10242e;margin:0}
header{border-bottom:3px solid #0f766e;padding-bottom:10px;margin-bottom:16px}
h1{font-size:23pt;line-height:1.15;margin:0 0 4px}
h2{font-size:13.5pt;margin:0 0 8px}
h3{font-size:11pt;margin:0 0 4px}
.soft{color:#4b616c;font-size:9.5pt}
.sum{display:flex;gap:28px;margin:0 0 18px}
.sum b{display:block;font-size:17pt;line-height:1.2}
.find{border-top:1px solid #c5d2d8;padding:14px 0 10px;page-break-inside:avoid;break-inside:avoid}
.no{color:#0f766e}
.cols{display:flex;gap:16px;align-items:flex-start}
.photo{width:38%;flex:none}
.more{display:flex;flex-wrap:wrap;gap:10px;margin-top:10px}
.more>div{width:23%}
.frame{position:relative;display:block}
.frame img{width:100%;display:block;border-radius:4px}
.frame svg{position:absolute;left:0;top:0;width:100%;height:100%}
table{border-collapse:collapse;flex:1}
th{text-align:left;font-weight:600;vertical-align:top;padding:2px 12px 2px 0;width:38%}
td{padding:2px 0;vertical-align:top;overflow-wrap:anywhere}
.limits{border-top:1px solid #c5d2d8;margin-top:12px;padding-top:10px;page-break-inside:avoid;break-inside:avoid}
footer{margin-top:14px;font-size:9pt;color:#4b616c}`;

/** The whole report as one page of HTML, which the phone or browser turns into a PDF. */
export function buildReport(entries: CollectionEntry[], photos: ReadonlyMap<string, string>, o: ReportOptions): string {
  const sum = insights(entries);
  const withheld = o.places === 'none' ? 0 : entries.filter((e) => e.location && !sharedPlace(e, o.places)).length;
  const figure = (n: number, label: string) => `<div><b>${n}</b>${label}</div>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(o.title)}</title><style>${STYLE}</style></head><body>
<header><h1>${escapeHtml(o.title)}</h1><div class="soft">${o.collector ? `Collection of ${escapeHtml(o.collector)}. ` : ''}Report made on ${o.nowIso.slice(0, 10)}.</div></header>
<div class="sum">${figure(sum.total, sum.total === 1 ? 'find' : 'finds')}${figure(sum.identified, 'identified')}${figure(sum.measured, 'measured')}${figure(sum.trips.length, sum.trips.length === 1 ? 'trip' : 'trips')}</div>
${entries.map((e) => specimen(e, photos, o)).join('\n')}
<section class="limits"><h3>How to read this report</h3>
<p>Identifications are the collector's own or suggestions for comparison. A single tooth often cannot settle the species, and nothing here is a professional determination or a valuation. Sizes taken from photos depend on a flat object of known size beside the tooth and a camera pointing straight down. Geologic ages are as recorded by the collector and cannot be read from a photo.${withheld ? ` ${withheld === 1 ? 'One place was' : `${withheld} places were`} withheld by the collector.` : ''}</p></section>
<footer>The records and photos in this report belong to the collector.<br>Made with Shark Tooth Finder. ${escapeHtml(CREATOR)}.</footer>
</body></html>`;
}
