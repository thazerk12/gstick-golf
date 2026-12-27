"""Reference ("truth") data for test/kit/look.js: what each real course looks like from above, from public sources.

  python3 test/kit/look_ref.py CACHE_DIR [key1,key2 ...] [--only s2,chm,bld,osm]

Writes, per course, CACHE_DIR/<key>/ on the course's own map grid (local e, n metres as in scenery/<key>.js `geo`; 2 m cells,
north row first, from -PAD to size + PAD on both axes):
  s2.png      Sentinel-2 L2A true colour (TCI, 10 m, resampled to 2 m), the clearest growing-season scene found (meta.json says which)
  chm.npy     canopy height (m, float16): Meta / WRI 1 m global canopy height map (dataforgood-fb-data), resampled
  bld.json    Overture buildings (OpenStreetMap, Microsoft, Google ...): [{ p: [e, n, ...], h, name, area }]
  osm.json    Overture base land_use / water inside the area (golf fairway, green, tee, bunker, rough, water, wood, grass ...):
              [{ cls, sub, p: [[e, n, ...], ...holes], name }]
  meta.json   grid, sources, scene ids and dates, cloud share
Sources reached: Overture (overturemaps-us-west-2), Sentinel-2 COGs (sentinel-cogs, AWS open data), Meta canopy height
(dataforgood-fb-data). Nothing is fetched outside those three buckets. Big data stays in CACHE_DIR, never in git.
"""
import sys, os, json, re, io, time, math, subprocess
import numpy as np
from concurrent.futures import ThreadPoolExecutor

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
PAD, CELL = 500, 2
OVR = 'https://overturemaps-us-west-2.s3.amazonaws.com/'
OVR_REL = 'release/2026-12-16.0'
S2B = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/'
CHM = 'https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/'

def courses():
    js = r'''
const fs=require('fs'),path=require('path');global.window=global;const out={};
const R=process.argv[1];
for(const f of fs.readdirSync(path.join(R,'scenery'))){ if(!f.endsWith('.js')) continue; const d=require(path.join(R,'scenery',f)); const S=d&&d.key?d:null; if(!S||!S.geo) continue;
  const df=S.key==='augusta'?path.join(R,'augusta.js'):path.join(R,'courses',S.key+'.js'); const D=require(df); out[S.key]={geo:S.geo,size:D.grid.n*D.grid.cell}; }
console.log(JSON.stringify(out));'''
    return json.loads(subprocess.check_output(['node', '-e', js, REPO]))

def grid_of(c):
    s = c['size']; n = int((s + 2 * PAD) / CELL)
    g = c['geo']; e0, n0 = g['e0'] - PAD, g['n0'] - PAD   # UTM of the grid's south-west corner
    epsg = (32700 if g['south'] else 32600) + g['zone']
    return dict(n=n, cell=CELL, pad=PAD, e0=e0, n0=n0, epsg=epsg, size=s, west=-PAD, south=-PAD)

def transform_of(G):
    from rasterio.transform import from_origin
    return from_origin(G['e0'], G['n0'] + G['n'] * CELL, CELL, CELL)

def ll_box(G, extra=0):
    import pyproj
    T = pyproj.Transformer.from_crs(G['epsg'], 4326, always_xy=True).transform
    xs, ys = [], []
    for e in (G['e0'] - extra, G['e0'] + G['n'] * CELL + extra):
        for n in (G['n0'] - extra, G['n0'] + G['n'] * CELL + extra):
            lo, la = T(e, n); xs.append(lo); ys.append(la)
    return min(xs), min(ys), max(xs), max(ys)

# ---------------- Sentinel-2 ----------------
def s2(key, c, G, out):
    import mgrs, rasterio, requests
    from rasterio.warp import reproject, Resampling
    from rasterio.windows import from_bounds
    lat, lon = c['geo']['lat'], c['geo']['lon']
    tile = mgrs.MGRS().toMGRS(lat, lon, MGRSPrecision=0)
    zone, band, sq = tile[:2].lstrip('0'), tile[2], tile[3:5]
    south = lat < 0
    months = [11, 12, 1, 2, 3] if south else [5, 6, 7, 8, 9]
    S = requests.Session(); items = []
    for y in (2025, 2024, 2023):
        for m in months:
            yy = y + (1 if south and m < 6 else 0)
            x = S.get(S2B + f'?list-type=2&prefix=sentinel-s2-l2a-cogs/{zone}/{band}/{sq}/{yy}/{m}/&delimiter=/', timeout=60).text
            items += re.findall(r'<Prefix>(sentinel-s2-l2a-cogs/[^<]+/)</Prefix>', x)
    def meta(p):
        nm = p.rstrip('/').split('/')[-1]
        try:
            j = S.get(S2B + p + nm + '.json', timeout=60).json(); pr = j.get('properties', {})
            return (pr.get('eo:cloud_cover', 100), pr.get('s2:nodata_pixel_percentage', 100), p, pr.get('datetime'))
        except Exception: return (100, 100, p, None)
    with ThreadPoolExecutor(8) as ex: M = list(ex.map(meta, items))
    M = sorted([m for m in M if m[0] < 20], key=lambda m: m[0])
    tr = transform_of(G); dst_crs = f'EPSG:{G["epsg"]}'; nn = G['n']
    os.environ.setdefault('GDAL_HTTP_MULTIRANGE', 'YES'); os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')
    os.environ.setdefault('CPL_VSIL_CURL_ALLOWED_EXTENSIONS', '.tif'); os.environ.setdefault('CURL_CA_BUNDLE', os.path.expanduser('~/.ccr/ca-bundle.crt'))
    best = None
    for cc, nd_, p, dt in M[:12]:
        try:
            # cloud and shadow share inside our window from the scene classification (SCL 20 m): 3 shadow, 8-10 cloud, 0 nodata
            scl = np.zeros((nn, nn), 'u1')
            with rasterio.open('/vsicurl/' + S2B + p + 'SCL.tif') as s:
                reproject(rasterio.band(s, 1), scl, dst_transform=tr, dst_crs=dst_crs, resampling=Resampling.nearest)
            bad = np.isin(scl, [0, 1, 3, 8, 9, 10]).mean()
            if best is None or bad < best[0]: best = (bad, p, dt, cc)
            if bad < 0.01: break
        except Exception as e:
            print(key, 's2 scl', p, e, flush=True)
    if not best: print(key, 'no sentinel-2 scene'); return None
    bad, p, dt, cc = best
    rgb = np.zeros((3, nn, nn), 'u1')
    with rasterio.open('/vsicurl/' + S2B + p + 'TCI.tif') as s:
        for b in range(3): reproject(rasterio.band(s, b + 1), rgb[b], dst_transform=tr, dst_crs=dst_crs, resampling=Resampling.bilinear)
    from PIL import Image
    Image.fromarray(np.moveaxis(rgb, 0, 2)).save(os.path.join(out, 's2.png'))
    return dict(scene=p.rstrip('/').split('/')[-1], date=dt, tile_cloud=cc, window_bad=round(float(bad), 4), source='Copernicus Sentinel-2 L2A (ESA), AWS open data sentinel-cogs')

# ---------------- canopy height ----------------
def quadkeys(lo0, la0, lo1, la1, z=9):
    def tile(lo, la):
        s = math.sin(la * math.pi / 180); x = (lo + 180) / 360; y = 0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)
        return int(x * 2 ** z), int(y * 2 ** z)
    x0, y1 = tile(lo0, la0); x1, y0 = tile(lo1, la1); out = []
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            q = ''
            for i in range(z, 0, -1):
                d = 0; m = 1 << (i - 1)
                if x & m: d += 1
                if y & m: d += 2
                q += str(d)
            out.append(q)
    return out

def chm(key, c, G, out):
    import rasterio
    from rasterio.warp import reproject, Resampling
    os.environ.setdefault('CURL_CA_BUNDLE', os.path.expanduser('~/.ccr/ca-bundle.crt'))
    tr = transform_of(G); nn = G['n']; acc = np.full((nn, nn), np.nan, 'f4'); used = []
    for q in quadkeys(*ll_box(G)):
        tmp = np.full((nn, nn), np.nan, 'f4')
        try:
            with rasterio.open('/vsicurl/' + CHM + q + '.tif') as s:
                reproject(rasterio.band(s, 1), tmp, dst_transform=tr, dst_crs=f'EPSG:{G["epsg"]}', resampling=Resampling.average, src_nodata=s.nodata, dst_nodata=np.nan)
            m = np.isfinite(tmp); acc[m] = tmp[m]; used.append(q)
        except Exception as e: print(key, 'chm', q, e, flush=True)
    np.save(os.path.join(out, 'chm.npy'), acc.astype('f2'))
    return dict(tiles=used, covered=round(float(np.isfinite(acc).mean()), 3), source='Meta / WRI global canopy height 1 m (CC BY 4.0), dataforgood-fb-data')

# ---------------- Overture (buildings, land use, water) ----------------
class RR(io.RawIOBase):
    S = None
    def __init__(s, u, n): s.u = u; s.n = n; s.p = 0
    def readable(s): return True
    def seekable(s): return True
    def tell(s): return s.p
    def seek(s, o, w=0): s.p = o if w == 0 else s.p + o if w == 1 else s.n + o; return s.p
    def read(s, k=-1):
        if k < 0: k = s.n - s.p
        if k == 0: return b''
        for a in range(6):
            try:
                r = RR.S.get(s.u, headers={'Range': f'bytes={s.p}-{s.p + k - 1}'}, timeout=120)
                if r.status_code == 206: break
            except Exception: time.sleep(2)
        s.p += len(r.content); return r.content
    def readinto(s, b): d = s.read(len(b)); b[:len(d)] = d; return len(d)

def overture(boxes, theme, typ, cols):
    import requests, pyarrow.parquet as pq, shapely
    RR.S = requests.Session()
    keys = []; tok = None
    while True:
        u = OVR + f'?list-type=2&prefix={OVR_REL}/theme={theme}/type={typ}/' + ('&continuation-token=' + requests.utils.quote(tok, safe='') if tok else '')
        x = RR.S.get(u, timeout=60).text
        keys += [(k, int(n)) for k, n in re.findall(r'<Key>([^<]+)</Key>.*?<Size>(\d+)</Size>', x)]
        m = re.search(r'<NextContinuationToken>([^<]+)</NextContinuationToken>', x)
        if not m: break
        tok = m.group(1)
    ov = lambda b, x0, y0, x1, y1: x0 < b[2] and x1 > b[0] and y0 < b[3] and y1 > b[1]
    def one(a):
        k, n = a; out = []
        try:
            f = pq.ParquetFile(RR(OVR + k, n)); md = f.metadata
            if not md.num_row_groups: return out
            names = [md.row_group(0).column(i).path_in_schema for i in range(md.num_columns)]; ix = {c: i for i, c in enumerate(names)}
            for g in range(md.num_row_groups):
                rg = md.row_group(g); st = lambda c: rg.column(ix[c]).statistics
                x0, x1, y0, y1 = st('bbox.xmin').min, st('bbox.xmax').max, st('bbox.ymin').min, st('bbox.ymax').max
                hit = [nm for nm, b in boxes.items() if ov(b, x0, y0, x1, y1)]
                if not hit: continue
                t = f.read_row_group(g, columns=[c for c in cols if c in f.schema_arrow.names])
                for r in t.to_pylist():
                    b = r['bbox']
                    for nm in hit:
                        if ov(boxes[nm], b['xmin'], b['ymin'], b['xmax'], b['ymax']):
                            r2 = dict(r); r2['geometry'] = shapely.from_wkb(r['geometry']); r2['bbox'] = None; r2['_area'] = nm; out.append(r2)
        except Exception as e: print('overture', k, e, flush=True)
        return out
    with ThreadPoolExecutor(10) as p: res = [r for o in p.map(one, keys) for r in o]
    print(theme, typ, len(keys), 'files', len(res), 'features', flush=True)
    return res

def local_rings(geom, G):
    """shapely geometry (lon/lat) -> list of polygons, each a list of rings [e, n, ...] in course-local metres"""
    import pyproj, shapely
    T = pyproj.Transformer.from_crs(4326, G['epsg'], always_xy=True).transform
    g = shapely.ops.transform(T, geom)
    ox, oy = G['e0'] + PAD, G['n0'] + PAD
    polys = []
    for p in getattr(g, 'geoms', [g]):
        if p.geom_type != 'Polygon': continue
        rings = [p.exterior] + list(p.interiors)
        polys.append([[round(v, 1) for xy in r.coords for v in (xy[0] - ox, xy[1] - oy)] for r in rings])
    return polys

def main():
    import shapely.ops  # noqa
    a = sys.argv[1:]; cache = a[0]; only = None; keys = None
    if '--only' in a: only = a[a.index('--only') + 1].split(','); a = a[:a.index('--only')] + a[a.index('--only') + 2:]
    if len(a) > 1: keys = a[1].split(',')
    C = courses(); keys = keys or sorted(C)
    os.makedirs(cache, exist_ok=True)
    Gs = {k: grid_of(C[k]) for k in keys}
    metas = {}
    for k in keys:
        d = os.path.join(cache, k); os.makedirs(d, exist_ok=True)
        mp = os.path.join(d, 'meta.json'); metas[k] = json.load(open(mp)) if os.path.exists(mp) else {}
        metas[k]['grid'] = Gs[k]; metas[k]['geo'] = C[k]['geo']
    for k in keys:
        d = os.path.join(cache, k)
        if not only or 's2' in only:
            try: metas[k]['s2'] = s2(k, C[k], Gs[k], d)
            except Exception as e: print(k, 's2 failed', e, flush=True)
        if not only or 'chm' in only:
            try: metas[k]['chm'] = chm(k, C[k], Gs[k], d)
            except Exception as e: print(k, 'chm failed', e, flush=True)
        json.dump(metas[k], open(os.path.join(d, 'meta.json'), 'w'), indent=1); print(k, 'rasters done', flush=True)
    boxes = {k: ll_box(Gs[k], 50) for k in keys}
    if not only or 'bld' in only:
        res = overture(boxes, 'buildings', 'building', ['id', 'bbox', 'geometry', 'names', 'height', 'num_floors', 'class'])
        for k in keys:
            out = []
            for r in res:
                if r['_area'] != k: continue
                for P in local_rings(r['geometry'], Gs[k]):
                    import shapely
                    a_ = shapely.Polygon(np.array(P[0]).reshape(-1, 2)).area if len(P[0]) >= 6 else 0
                    out.append(dict(p=P[0], h=r.get('height'), floors=r.get('num_floors'), cls=r.get('class'), name=(r.get('names') or {}).get('primary'), area=round(a_)))
            json.dump(out, open(os.path.join(cache, k, 'bld.json'), 'w')); metas[k]['bld'] = dict(n=len(out), source='Overture Maps buildings ' + OVR_REL)
    if not only or 'osm' in only:
        res = overture(boxes, 'base', 'land_use', ['id', 'bbox', 'geometry', 'subtype', 'class', 'names']) + \
              overture(boxes, 'base', 'water', ['id', 'bbox', 'geometry', 'subtype', 'class', 'names']) + \
              overture(boxes, 'base', 'land_cover', ['id', 'bbox', 'geometry', 'subtype'])
        for k in keys:
            out = []
            for r in res:
                if r['_area'] != k: continue
                for P in local_rings(r['geometry'], Gs[k]):
                    out.append(dict(cls=r.get('class') or r.get('subtype'), sub=r.get('subtype'), p=P, name=(r.get('names') or {}).get('primary')))
            json.dump(out, open(os.path.join(cache, k, 'osm.json'), 'w')); metas[k]['osm'] = dict(n=len(out), source='Overture Maps base (OpenStreetMap, ESA WorldCover land cover) ' + OVR_REL)
    for k in keys: json.dump(metas[k], open(os.path.join(cache, k, 'meta.json'), 'w'), indent=1)

if __name__ == '__main__':
    main()
