"""Second batch of finder photos (collected 2026-12-27). Writes them into finder_labels.json.

Boxes were proposed by model 2.1.0 and every one was checked by eye. FIX holds boxes redrawn by hand, and SKIP
photos that show no certain, clearly visible shark tooth. Photos the model missed were kept, not dropped.
Usage: label_finder2.py <pick.json> <props.json>
"""
import json, sys, collections
from synth import CACHE, HERE

SKIP = {84, 802, 803, 804, 1251, 1865, 2467, 2888, 3450, 3451, 3452, 3627, 3877, 3878, 4594, 4618}
MANY = {83: 2, 158: 2, 159: 2, 772: 6, 773: 6, 774: 6}
FIX = {364: (.324, .29, .654, .77), 1078: (.47, .404, .542, .535), 1571: (.318, .306, .657, .682), 1572: (.305, .245, .661, .704),
       1632: (.098, .127, .776, .704), 1636: (.256, .108, .774, .643), 1994: (.293, .141, .85, .593), 1995: (.105, .13, .72, 1),
       1996: (.016, .034, .908, .621), 4540: (.076, .223, .915, .745)}
SAND = {549, 550, 927}
# New test photographers, chosen before any new model existed.
TEST = {574660, 454247, 1360960, 285603, 2637528, 3732493, 289392, 6295544, 1835990, 829489, 4873, 8338015, 478188, 491114}

picks = {int(k): v for k, v in json.load(open(sys.argv[1]))['T'].items()}
props = {int(k): v for k, v in json.load(open(sys.argv[2])).items()}
meta = {r['id']: r for r in json.loads((CACHE / 'field2.json').read_text(encoding='utf8'))}
path = HERE / 'curation' / 'finder_labels.json'
rows = [r for r in json.loads(path.read_text(encoding='utf8')) if r['folder'] != 'finds2']
old_split = {}
for r in rows:
    # The first test photos were scored for model 2.1.0. They can no longer be a test: beach ones help choose the next model, the rest train it.
    if r['split'] == 'test':
        r['split'] = 'val' if r['setting'] == 'beach' else 'train'
beach = {r['group'] for r in rows if r['setting'] == 'beach'}
for r in rows:
    if r['group'] in beach:
        r['split'] = 'val'
    old_split[r['group']] = r['split']
for k, i in picks.items():
    if k in SKIP:
        continue
    r = meta[i]
    user = '_'.join(r['group'].split('_')[:3])
    boxes = [FIX[k]] if k in FIX else [props[k][2]] if k == 365 else props[k][:MANY.get(k, 1)]
    split = old_split.get(user) or ('test' if int(user.split('_')[2]) in TEST else 'train')
    rows.append({'id': i, 'folder': 'finds2', 'split': split, 'setting': 'beach' if k in SAND else 'finder', 'group': user,
                 'teeth': [[round(b[0], 4), round(b[1], 4), round(b[2] - b[0], 4), round(b[3] - b[1], 4)] for b in boxes],
                 'image': r['url'], 'source': r['source'], 'license': r['license'], 'by': r['by']})
path.write_text(json.dumps(rows, indent=1, ensure_ascii=False), encoding='utf8')
by = collections.defaultdict(set)
for r in rows:
    by[r['group']].add(r['split'])
assert all(len(v) == 1 for v in by.values()), 'a photographer is in two splits'
print(collections.Counter((r['split'], r['setting']) for r in rows), collections.Counter(s for r in rows for s in [r['split']] * len(r['teeth'])))
