"""Collect CC0, public domain and CC BY photos from Openverse (mostly Flickr) into ov_teeth and ov_beach."""
import json, sys, time, urllib.parse
import collect

QUERIES = {
    'ov_teeth': ['shark tooth beach', 'shark teeth beach', 'shark tooth sand', 'fossil shark tooth', 'fossil shark teeth',
                 'shark tooth found', 'shark tooth hunting', 'venice beach shark teeth', 'megalodon tooth', 'sharks teeth'],
    'ov_beach': ['shell hash beach', 'broken shells sand', 'beach pebbles closeup', 'wet sand shells', 'shells on beach closeup',
                 'beach gravel', 'seaweed sand closeup', 'sea glass beach', 'driftwood sand closeup', 'dry sand texture',
                 'beach wrack line', 'black sand pebbles', 'shingle beach stones', 'coquina shells beach'],
}
for name in sys.argv[1:] or QUERIES:
    queries = QUERIES[name]
    out = collect.ROOT / f'{name}.json'
    rows = {r['source']: r for r in json.loads(out.read_text(encoding='utf8'))} if out.exists() else {}
    for q in queries:
        for page in (1, 2):
            url = 'https://api.openverse.org/v1/images/?' + urllib.parse.urlencode(
                {'q': q, 'license': 'by,cc0,pdm', 'page_size': 20, 'page': page})
            try:
                d = json.loads(collect.get(url, 2))
            except Exception as e:
                print(q, page, e, flush=True)
                time.sleep(30)
                break
            for r in d['results']:
                if r.get('source') == 'wikimedia':  # the benchmark already draws on Commons
                    continue
                rows[r['foreign_landing_url']] = {'id': f"ov_{r['id'][:13]}", 'group': f"ov_{r.get('creator')}", 'url': r['url'], 'title': r['title'],
                                 'license': r['license'], 'by': r.get('creator'), 'source': r['foreign_landing_url'], 'query': q}
            if page >= d['page_count']:
                break
            time.sleep(5)  # anonymous rate limit
    out.write_text(json.dumps(list(rows.values()), indent=1), encoding='utf8')
    print(name, len(rows), flush=True)
