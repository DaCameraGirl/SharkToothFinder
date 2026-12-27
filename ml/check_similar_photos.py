"""How well similarPhotos.ts tells a re-saved photo from a different one, on real tooth photos (repeats its math). Usage: python ml/check_similar_photos.py"""
import json,cv2,numpy as np,itertools
rows=json.load(open('ml/detector/curation/finder_labels.json',encoding='utf8'));C='ml/datasets/cache/detector/'
def fp(im):
    k=48/max(im.shape[:2]); im=cv2.resize(im,(max(16,round(im.shape[1]*k)),max(16,round(im.shape[0]*k))),interpolation=cv2.INTER_AREA)
    g=im.astype(np.float32)@np.array([.11,.59,.3],np.float32); h,w=g.shape; Y=(np.arange(h)*16//h); X=(np.arange(w)*16//w)
    s=np.zeros((16,16));n=np.zeros((16,16)); np.add.at(s,(Y[:,None],X[None]),g); np.add.at(n,(Y[:,None],X[None]),1); c=s/np.maximum(n,1); c-=c.mean(); q=np.sqrt((c**2).sum())
    return None if q<32 else (c/q).ravel()
A=[];B=[];name=[];r=np.random.default_rng(0)
for x in rows:
    im=cv2.imread(f"{C}{x['folder']}/{x['id']}.jpg"); H,W=im.shape[:2]
    for t in x['teeth'][:2]:   # the app saves crops around a mark, so test crops
        def crop(p,dx=0,dy=0):
            a,b=int((t[0]+dx-p*t[2])*W),int((t[1]+dy-p*t[3])*H); c=im[max(0,b):int((t[1]+dy+(1+p)*t[3])*H),max(0,a):int((t[0]+dx+(1+p)*t[2])*W)]
            return c if min(c.shape[:2])>=8 else None
        c=crop(.35); d=crop(.35+r.uniform(-.06,.06),r.uniform(-.04,.04)*t[2],r.uniform(-.04,.04)*t[3])
        if c is None or d is None: continue
        d=cv2.imdecode(cv2.imencode('.jpg',np.clip(d*.85+5,0,255).astype(np.uint8),[1,55])[1],1)
        a,b=fp(c),fp(d)
        if a is None or b is None: print('flat',x['id']); continue
        A.append(a);B.append(b);name.append((x['id'],x['group']))
A=np.array(A);B=np.array(B); same=(A*B).sum(1); S=A@A.T; iu=np.triu_indices(len(A),1); d=S[iu]
print(len(A),'same photo again: percentiles 1 5 50',np.percentile(same,[1,5,50]).round(3))
for th in (.9,.93,.95,.97,.98): print(th,'recognized',(same>=th).mean().round(3),'wrong pairs',int((d>=th).sum()),'of',len(d))
for k in np.argsort(-d)[:12]: print(d[k].round(3),name[iu[0][k]],name[iu[1][k]])
