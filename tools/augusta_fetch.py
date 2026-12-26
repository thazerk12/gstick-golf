"""Downloads the public survey data augusta_gen.py works from (about 1.2 GB read, 200 MB kept). usage: python3 tools/augusta_fetch.py DIR
Needs: requests pyarrow shapely rasterio pyproj numpy laspy[lazrs]

  ground   USGS 3DEP 1 m DEM, project GA_Statewide_2018_B18_DRRA (public domain)
  trees    the same survey's point cloud, USGS_LPC on AWS, GA_Statewide_B8_2018 (public domain)
  outlines OpenStreetMap ((c) OpenStreetMap contributors, ODbL) through the Overture Maps base theme, release 2026-12-16.0
"""
import requests, re, io, sys, json, time, pickle
import numpy as np, laspy, rasterio, shapely
import pyarrow.parquet as pq
from concurrent.futures import ThreadPoolExecutor
from pyproj import Transformer
from rasterio.merge import merge
from shapely.ops import transform
D = sys.argv[1].rstrip('/') + '/'

# ---- outlines
B='https://overturemaps-us-west-2.s3.amazonaws.com/'; S=requests.Session()
class R(io.RawIOBase):
    def __init__(s,u,n): s.u=u;s.n=n;s.p=0
    def readable(s): return True
    def seekable(s): return True
    def tell(s): return s.p
    def seek(s,o,w=0): s.p=o if w==0 else s.p+o if w==1 else s.n+o; return s.p
    def read(s,k=-1):
        if k<0:k=s.n-s.p
        if k==0:return b''
        for a in range(4):
            try:
                r=S.get(s.u,headers={'Range':f'bytes={s.p}-{s.p+k-1}'},timeout=60); 
                if r.status_code==206: break
            except Exception as e: time.sleep(1)
        s.p+=len(r.content); return r.content
    def readinto(s,b): d=s.read(len(b)); b[:len(d)]=d; return len(d)
box=(-82.038,33.490,-82.008,33.512)
def one(a):
    k,n=a; f=pq.ParquetFile(R(B+k,n)); out=[]; m=f.metadata; cols=[m.row_group(0).column(i).path_in_schema for i in range(m.num_columns)] if m.num_row_groups else []
    ix={c:i for i,c in enumerate(cols)}
    for g in range(m.num_row_groups):
        rg=m.row_group(g); st=lambda c:rg.column(ix[c]).statistics
        if st('bbox.xmin').min<box[2] and st('bbox.xmax').max>box[0] and st('bbox.ymin').min<box[3] and st('bbox.ymax').max>box[1]:
            t=f.read_row_group(g,columns=[c for c in ['id','bbox','geometry','subtype','class','names','source_tags','sources'] if c in f.schema_arrow.names])
            for r in t.to_pylist():
                b=r['bbox']
                if b['xmin']<box[2] and b['xmax']>box[0] and b['ymin']<box[3] and b['ymax']>box[1]:
                    r['geometry']=shapely.from_wkb(r['geometry']).wkt; r['bbox']=None; out.append(r)
    return out
for t in ['land_use','water','land']:
    x=S.get(B+f'?list-type=2&prefix=release/2026-12-16.0/theme=base/type={t}/').text
    fs=[(k,int(n)) for k,n in re.findall(r'<Key>([^<]+)</Key>.*?<Size>(\d+)</Size>',x)]
    with ThreadPoolExecutor(12) as p: res=[r for o in p.map(one,fs) for r in o]
    json.dump(res,open(D+t+'.json','w'),default=str)
    from collections import Counter; print(t,len(fs),'files',Counter((r['subtype'],r['class']) for r in res).most_common(),flush=True)

# ---- ground
U = 'https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/GA_Statewide_2018_B18_DRRA/TIFF/USGS_1M_17_%s_GA_Statewide_2018_B18_DRRA.tif'
for t in ('x40y370', 'x40y371'): open(D + t + '.tif', 'wb').write(S.get(U % t).content)
ds = [rasterio.open(D + t + '.tif') for t in ('x40y370', 'x40y371')]
np.save(D + 'dem.npy', merge(ds, bounds=(404150, 3706450, 405650, 3707950))[0][0])
T = Transformer.from_crs(4326, ds[0].crs, always_xy=True).transform; F = []
for t in ('land_use', 'water', 'land'):
    for r in json.load(open(D + t + '.json')):
        F.append(dict(t=t, c=r['class'], s=r['subtype'], g=transform(T, shapely.from_wkt(r['geometry'])), n=(r['names'] or {}).get('primary'), tags=dict(r.get('source_tags') or [])))
pickle.dump(F, open(D + 'F.pkl', 'wb'))

# ---- point cloud
U='https://s3-us-west-2.amazonaws.com/usgs-lidar-public/GA_Statewide_B8_2018/'
s=S; e=s.get(U+'ept.json').json(); B=e['bounds']; print(B,e['points'],[d['name'] for d in e['schema']])
T=Transformer.from_crs(26917,3857,always_xy=True); I=Transformer.from_crs(3857,26917,always_xy=True)
xs,ys=T.transform([404250,405500,404250,405500],[3706450,3706450,3707900,3707900]); q=(min(xs),min(ys),max(xs),max(ys))
hit=[]; 
def box(k):
    d,x,y,z=map(int,k.split('-')); w=(B[3]-B[0])/2**d; return B[0]+x*w,B[1]+y*w,B[0]+(x+1)*w,B[1]+(y+1)*w
def ov(k): b=box(k); return b[0]<q[2] and b[2]>q[0] and b[1]<q[3] and b[3]>q[1]
stack=['0-0-0-0']; seen=set()
while stack:
    r=stack.pop(); h=s.get(U+f'ept-hierarchy/{r}.json').json()
    for k,n in h.items():
        if not ov(k): continue
        if n==-1 and k!=r: stack.append(k)
        elif n>0: hit.append((k,n))
hit=dict(hit); print(len(hit),sum(hit.values())/1e6,'M'); sys.stdout.flush()
def get(k):
    for t in range(4):
        try:
            l=laspy.read(io.BytesIO(requests.get(U+f'ept-data/{k}.laz',timeout=120).content)); break
        except Exception as ex: err=ex
    else: print('FAIL',k,err); return None
    x=np.asarray(l.x);y=np.asarray(l.y);m=(x>q[0])&(x<q[2])&(y>q[1])&(y<q[3])
    x,y=I.transform(x[m],y[m]); return np.c_[x,y,np.asarray(l.z)[m]].astype('f8'),np.asarray(l.classification)[m].astype('u1')
with ThreadPoolExecutor(6) as ex: R=[r for r in ex.map(get,hit) if r is not None and len(r[0])]
P=np.concatenate([r[0] for r in R]); C=np.concatenate([r[1] for r in R]); print(P.shape,np.unique(C,return_counts=True),P.min(0),P.max(0))
np.savez(D+'pts.npz',P=P,C=C)
