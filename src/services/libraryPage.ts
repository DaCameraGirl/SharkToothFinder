import { LIBRARY_LIMITS, SourceKey, SOURCES, TOOTH_PARTS, TOOTH_TYPES, toothType } from '@/data/toothTypes';
import { CREATOR } from '@/services/exportData';
import { escapeHtml as h } from '@/services/report';

const KEYS = Object.keys(SOURCES) as SourceKey[];
const ref = (s: SourceKey) => `<sup>${KEYS.indexOf(s) + 1}</sup>`;
const fact = (label: string, f: { text: string; source: SourceKey } | null) => `<p><b>${label}.</b> ${f ? `${h(f.text)}${ref(f.source)}` : 'No sourced figure.'}</p>`;

/** The library as a page for printing or saving, with numbered sources. */
export function buildLibraryPage(nowIso: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Shark tooth reference</title><style>
@page{size:letter;margin:16mm 15mm}body{font:10.5pt/1.45 -apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#10242e;margin:0}
h1{font-size:22pt;margin:0 0 4px}h2{font-size:14pt;margin:0;color:#0f766e}h3{font-size:12pt}p{margin:3px 0}section{border-top:1px solid #c5d2d8;padding:10px 0;break-inside:avoid;page-break-inside:avoid}
i,.soft{color:#4b616c}li{margin:2px 0;overflow-wrap:anywhere}sup{font-size:7.5pt}</style></head><body>
<h1>Shark tooth reference</h1><p class="soft">From Shark Tooth Finder, ${nowIso.slice(0, 10)}. Small numbers point to the sources at the end.</p>
${LIBRARY_LIMITS.slice(0, 3).map((l) => `<p>${h(l)}</p>`).join('')}
${TOOTH_TYPES.map((t) => `<section><h2>${h(t.name)}</h2><p><i>${h(t.scientific)}</i></p><p>${h(t.summary)}</p><ul>${t.features.map((f) => `<li>${h(f.text)}${ref(f.source)}</li>`).join('')}</ul>
${fact('Size', t.size)}${fact('Period', t.period)}${fact('Where', t.places)}
${t.confusedWith.map((c) => `<p><b>Not ${h(toothType(c.typeId)!.name.toLowerCase())}?</b> ${h(c.how)}${ref(c.source)}</p>`).join('')}</section>`).join('')}
<section><h3>Parts of a tooth</h3>${TOOTH_PARTS.map((p) => `<p><b>${h(p.term)}.</b> ${h(p.meaning)}</p>`).join('')}</section>
<section><h3>Sources</h3><ol>${KEYS.map((k) => `<li>${h(SOURCES[k].title)}. ${h(SOURCES[k].url)}</li>`).join('')}</ol></section>
<p class="soft">${h(CREATOR)}.</p></body></html>`;
}
