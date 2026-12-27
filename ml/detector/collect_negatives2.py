"""Second batch of tooth-free beach photos and look-alikes (ray egg cases, ray plates), from photographers not in the first batch.
Usage: collect_negatives2.py <folder with pick.json>
"""
import json, sys, io, time, concurrent.futures as cf
import collect
from PIL import Image
R=collect.ROOT; old=json.loads((R/'negatives.json').read_text(encoding='utf8')); old=[r for r in old if r.get('batch')!=2]
U=lambda r:'_'.join(r['group'].split('_')[:3]); users={U(r) for r in old}
f2={r['id']:r for r in json.loads((R/'field2.json').read_text(encoding='utf8'))}
new=[]
for t in ['Tellinidae','Patella vulgata','Ostrea edulis','Fucus','Littorina littorea','Arctica islandica','Pectinidae','Carcinus maenas','Cerithiidae','Arcidae','Lucinidae','Cardita','Naticidae','Rapana venosa','Echinoidea','Sepia officinalis','Noetia ponderosa','Barnea','Scaphopoda','Terebridae','Conidae','Callinectes sapidus']:
    try: new+=collect.inat({'taxon_name':t,'quality_grade':'research','order_by':'created_at'},'negative',45)
    except Exception as e: print(t,e)
    time.sleep(.6)
new+=[f2[i] for i in json.load(open(sys.argv[1]+'/pick.json'))['N']]
new=[dict(r,batch=2) for r in {r['id']:r for r in new}.values() if U(r) not in users]
def one(r):
    out=R/'negatives'/f"{r['id']}.jpg"
    if out.exists(): return 1
    try:
        im=Image.open(io.BytesIO(collect.get(r['url'],2))).convert('RGB'); im.thumbnail((1600,1600)); im.save(out,quality=90); return 1
    except Exception: return 0
with cf.ThreadPoolExecutor(8) as ex: print(sum(ex.map(one,new)),'of',len(new))
(R/'negatives.json').write_text(json.dumps(old+new,indent=1),encoding='utf8')
