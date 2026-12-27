"""Collect openly licensed (CC0 or CC BY) photo metadata and images.

Sources: GBIF fossil shark specimens, iNaturalist shark tooth finds, and iNaturalist beach
shells and debris as negatives. Images go to the Git-ignored cache; only metadata is shareable.
Usage: python ml/detector/collect.py meta | images
"""
import collections, concurrent.futures as cf, io, json, pathlib, random, sys, time, urllib.parse, urllib.request
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[1] / 'datasets' / 'cache' / 'detector'
UA = {'User-Agent': 'fossil-detector-research/1.0'}
OPEN = ('cc0', 'cc-by')
NEG_TAXA = ['Donax', 'Anadara', 'Crassostrea virginica', 'Atrina', 'Mercenaria', 'Dinocardium robustum',
            'Argopecten', 'Busycon', 'Oliva sayana', 'Mytilus edulis', 'Mellita', 'Sargassum',
            'Zostera marina', 'Spisula solidissima', 'Ensis', 'Crepidula fornicata', 'Neverita duplicata',
            'Limulus polyphemus', 'Mytilus californianus', 'Cerastoderma edule']

# Blade-toothed sharks. Crushing teeth and fin spines (Ptychodus, Hybodus) look nothing like beach finds.
BLADE_GENERA = set('''Squalicorax Lamna Otodus Scapanorhynchus Cretoxyrhina Isurus Carcharias Odontaspis Carcharocles
Carcharodon Cosmopolitodus Carcharhinus Galeocerdo Hemipristis Negaprion Physogaleus Sphyrna Rhizoprionodon Notorynchus
Hexanchus Cretolamna Cretalamna Striatolamia Alopias Sylvestrilamia Brachycarcharias Archaeolamna Cardabiodon Dallasiella
Leptostyrax Protolamna Cretodus Hypotodus Jaekelotodus Palaeocarcharodon Parotodus Serratolamna Pseudocorax Galeorhinus
Abdounia Mitsukurina Anomotodon Macrorhizodus Trigonotodus Paraisurus Eostriatolamia Carcharoides Xiphodolamia
Isurolamna Prionace Palaeohypotodus Haimirichia'''.split())


def commercial_ok(row):
    """The photo's own license must be CC0 or CC BY. A CC0 record can carry a non-commercial photo."""
    lic, host = row['license'] or '', row['url'].split('/')[2]
    return ('/licenses/by/' in lic or 'publicdomain/zero' in lic) and host not in ('localhost', 'commons.wikimedia.org')


def get(url, tries=3):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40).read()
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(2 * (i + 1))


# The Natural History Museum London is left out: nearly all of its shark media are register pages, not teeth.
GBIF_INSTITUTIONS = ['YPM', 'USNM', 'FHSM', 'UCMP', 'NMMNHS', 'MNHN', 'MNHNL', 'VMNH', 'UMU', 'NRM', 'PRI', 'MCZ', 'UOMNH', 'UCM', 'TMM']


def gbif():
    """Every photo of a blade-toothed fossil shark from collections that photograph the specimen."""
    def page(job):
        inst, lic, off = job
        q = urllib.parse.urlencode({'mediaType': 'StillImage', 'basisOfRecord': 'FOSSIL_SPECIMEN', 'classKey': 121,
                                    'institutionCode': inst, 'limit': 300, 'offset': off, 'license': lic})
        return json.loads(get('https://api.gbif.org/v1/occurrence/search?' + q))['results']
    jobs = [(i, lic, off) for i in GBIF_INSTITUTIONS for lic in ('CC0_1_0', 'CC_BY_4_0') for off in (0, 300)]
    with cf.ThreadPoolExecutor(4) as ex:
        records = [r for p in ex.map(page, jobs) for r in p]
    rows = []
    for r in records:
        for n, m in enumerate([m for m in r.get('media', []) if m.get('identifier')][:3]):
            row = {'id': f"gbif_{r['key']}_{n}", 'group': f"gbif_{r['key']}", 'url': m['identifier'],
                   'taxon': r.get('genus') or r.get('family'), 'species': r.get('species'),
                   'license': m.get('license') or r.get('license'), 'by': m.get('rightsHolder') or r.get('institutionCode'),
                   'institution': r.get('institutionCode'), 'source': f"https://www.gbif.org/occurrence/{r['key']}"}
            if row['taxon'] in BLADE_GENERA and commercial_ok(row):
                rows.append(row)
    return rows


def inat(params, kind, limit):
    q = urllib.parse.urlencode({**params, 'photo_license': 'cc0,cc-by', 'photos': 'true', 'per_page': min(200, limit)})
    rows, page = [], 1
    while len(rows) < limit:
        res = json.loads(get(f'https://api.inaturalist.org/v1/observations?{q}&page={page}'))['results']
        for o in res:
            for p in o['photos'][:3 if kind == 'field' else 1]:
                if p.get('license_code') in OPEN:
                    rows.append({'id': f"inat_{p['id']}", 'group': f"inat_user_{o['user']['id']}_{o['observed_on']}",
                                 'url': p['url'].replace('/square.', '/large.'), 'taxon': (o.get('taxon') or {}).get('name'),
                                 'license': p['license_code'], 'by': p.get('attribution'), 'source': o['uri'],
                                 'note': (o.get('description') or '')[:160], 'kind': kind})
        if len(res) < 200:
            break
        page += 1
        time.sleep(1)
    return rows[:limit]


def meta():
    ROOT.mkdir(parents=True, exist_ok=True)
    fossils = gbif()
    field = []
    for q in ('shark tooth', 'shark teeth', 'megalodon', 'fossil shark'):
        field += inat({'q': q}, 'field', 900)
        time.sleep(1)
    neg = []
    for t in NEG_TAXA:
        neg += inat({'taxon_name': t, 'quality_grade': 'research', 'order_by': 'votes'}, 'negative', 60)
        time.sleep(1)
    for name, rows in (('teeth', fossils), ('field', field), ('negatives', neg)):
        rows = list({r['id']: r for r in rows}.values())
        (ROOT / f'{name}.json').write_text(json.dumps(rows, indent=1), encoding='utf8')
        print(name, len(rows), collections.Counter(r['taxon'] for r in rows).most_common(12))


def images():
    def one(job):
        name, r = job
        out = ROOT / name / f"{r['id']}.jpg"
        if out.exists():
            return 1
        try:
            im = Image.open(io.BytesIO(get(r['url'], 2)))
            im.draft('RGB', (2048, 2048))
            im = im.convert('RGB')
            im.thumbnail((1600, 1600))
            out.parent.mkdir(exist_ok=True)
            im.save(out, quality=90)
            return 1
        except Exception:
            return 0
    for name in sys.argv[2:] or ('field', 'negatives', 'teeth'):
        rows = json.loads((ROOT / f'{name}.json').read_text(encoding='utf8'))
        with cf.ThreadPoolExecutor(10) as ex:
            ok = sum(ex.map(one, [(name, r) for r in rows]))
        print(name, ok, 'of', len(rows), flush=True)


if __name__ == '__main__':
    {'meta': meta, 'images': images}[sys.argv[1]]()
