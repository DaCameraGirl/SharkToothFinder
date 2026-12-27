"""Write docs/PHOTO_CREDITS.md: every photo used to train or test the detector, with creator, license and source."""
import collections, json, pathlib
from synth import CACHE, HERE

used = {n.split('@')[0] for f in ('tray_teeth', 'specimen_teeth', 'find_teeth') for n in json.loads((HERE / 'curation' / f'{f}.json').read_text())}
used |= {r['id'] for r in json.loads((HERE / 'curation' / 'finder_labels.json').read_text(encoding='utf8'))}
rows, seen = [], set()
for name in ('negatives', 'teeth', 'finds', 'field', 'field2', 'ov_teeth', 'fossils'):
    p = CACHE / f'{name}.json'
    for r in json.loads(p.read_text(encoding='utf8')) if p.exists() else []:
        if r['id'] in seen or not (name == 'negatives' or r['id'] in used):
            continue
        seen.add(r['id']); rows.append(r)
missing = used - seen


def license_name(v):
    v = (v or '').lower()
    return 'CC0' if 'zero' in v or 'cc0' in v or 'pdm' in v or 'publicdomain' in v else 'CC BY' + (' 4.0' if '4.0' in v else '')


by = collections.defaultdict(list)
for r in rows:
    by[(str(r.get('by') or 'Unknown').replace('\n', ' ').strip(), license_name(r.get('license')))].append(r['source'])
out = ['# Photo credits', '', 'Photos used to train and test the detector. They were resized, cropped, and combined with other photos.',
       'The photos are not stored in this repository. Benchmark photos are credited in `ml/benchmark/photos.json`.', '']
for (who, lic), links in sorted(by.items(), key=lambda x: x[0][0].lower()):
    refs = ' '.join(f'[{i}]({u})' for i, u in enumerate(dict.fromkeys(links), 1))
    out.append(f'- {who}, {lic}: {refs}')
(HERE.parent.parent / 'docs' / 'PHOTO_CREDITS.md').write_text('\n'.join(out) + '\n', encoding='utf8')
print(len(rows), 'photos', len(by), 'creators', 'without a source record:', len(missing), sorted(missing)[:5])
print(collections.Counter(license_name(r.get('license')) for r in rows), {str(r.get('license')) for r in rows})
