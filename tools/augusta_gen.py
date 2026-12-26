"""Builds augusta.js (the real 18 holes) from public survey data. Only needed to regenerate it: the game ships the result.

  python3 tools/augusta_gen.py DIR

DIR holds what tools/augusta_fetch.py downloaded: dem.npy (USGS 3DEP 1 m bare-earth lidar DEM, GA_Statewide_2018, NAD83/UTM 17N, origin
404150 E 3706450 N, north row first), pts.npz (the same survey's point cloud) and F.pkl (OpenStreetMap features via Overture Maps).
Nothing here is drawn from memory except CARD (par and scorecard yardage).
"""
import sys, pickle, base64, json, heapq
import numpy as np
from scipy import ndimage as nd
from shapely.geometry import Polygon, Point, LineString, box
from shapely.ops import unary_union
import shapely
from rasterio.features import rasterize
from rasterio.transform import from_origin

D = sys.argv[1].rstrip('/') + '/'
E0, N0, SZ = 404150, 3706450, 1500
F = pickle.load(open(D + 'F.pkl', 'rb'))
dem = np.load(D + 'dem.npy')[::-1].astype('f8')          # row j = N0 + j + .5
dem0 = dem.copy()
CARD = [(4,445),(5,585),(4,350),(3,240),(4,495),(3,180),(4,450),(5,570),(4,460),(4,495),(4,520),(3,155),(5,545),(4,440),(5,550),(3,170),(4,440),(4,465)]
loc = lambda g: shapely.transform(g, lambda a: a - [E0, N0])
polys = lambda g: [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > 1]
for f in F: f['g'] = loc(f['g'])
win = box(0, 0, SZ, SZ)
sel = lambda *c: [f for f in F if f['c'] in c and f['g'].intersects(win) and f['g'].geom_type in ('Polygon', 'MultiPolygon')]
def hole_of(f):
    d = (f['tags'].get('description') or f['tags'].get('desc') or '')
    return int(d.split()[1]) if d.startswith('Hole ') and d.split()[1].isdigit() else 0
tee = {hole_of(f): f['g'] for f in sel('tee') if hole_of(f)}
green = {hole_of(f): f['g'] for f in sel('green') if hole_of(f)}
fair = {hole_of(f): f['g'] for f in sel('fairway') if hole_of(f)}
f7 = [f for f in sel('fairway') if f['tags'].get('ref') == '7' and f['g'].area > 5000]; fair[7] = f7[0]['g']
assert sorted(tee) == sorted(green) == list(range(1, 19)), (sorted(tee), sorted(green))
T = from_origin(0, 0, 1, -1)
ras = lambda gs: rasterize([(g, 1) for g in gs], (SZ, SZ), transform=T, all_touched=False).astype(bool)

# ---- tees newer than the 2018 survey: their outlines lie on a raw slope (1 m or more across the pad). Build them level, near the top
for h in range(1, 19):
    m = ras([tee[h]]); lo, hi = np.percentile(dem[m], [2, 98])
    if hi - lo > 1:
        d = nd.distance_transform_edt(~ras([tee[h].buffer(1)])); k = 1 - np.clip(d / 6, 0, 1); k = k * k * (3 - 2 * k)
        dem = dem * (1 - k) + (hi - .1) * k; print(f'tee {h} newer than the survey: {hi - lo:.1f} m of slope levelled')

# ---- lines of play: least-cost route tee -> green, cheap down the middle of the hole's own fairway
def route(h):
    t = tee[h]; r = t.minimum_rotated_rectangle; c = np.array(r.exterior.coords)[:4]
    g = np.array(green[h].centroid.coords[0]); ce = np.array(t.centroid.coords[0])
    if CARD[h-1][0] == 3: aim = g
    else:
        # first aim: the fairway point nearest 200 m out
        ov = np.argwhere(ras([fair[h]]))[:, ::-1] + .5; dd = np.hypot(*(ov - ce).T); m = abs(dd - np.clip(200, dd.min()+5, None)) < 12; aim = ov[m].mean(0)
    # play from 2 m inside the back of the tee
    u = (aim - ce) / np.hypot(*(aim - ce))
    s0 = max(k for k in np.arange(0, 40, .25) if t.contains(Point(ce - u * k)) or k == 0); st = ce - u * max(0, s0 - 2)
    if CARD[h-1][0] == 3: return np.array([st, g])
    k = 4; dt = nd.distance_transform_edt(ras([fair[h]]))[::k, ::k]; n = dt.shape[0]
    cost = np.where(dt > 0, 1 + 3 * np.exp(-dt / 5), 5.0)
    a = tuple((st[::-1] / k).astype(int)); b = tuple((g[::-1] / k).astype(int))
    Q = [(0, a)]; best = {a: 0}; prev = {}
    while Q:
        d, p = heapq.heappop(Q)
        if p == b: break
        if d > best[p]: continue
        for dj in range(-2, 3):
            for di in range(-2, 3):
                q = (p[0] + dj, p[1] + di)
                if (dj or di) and 0 <= q[0] < n and 0 <= q[1] < n:
                    nd_ = d + np.hypot(dj, di) * (cost[p] + cost[q]) / 2
                    if nd_ < best.get(q, 1e9): best[q] = nd_; prev[q] = p; heapq.heappush(Q, (nd_, q))
    P = [b]
    while P[-1] != a: P.append(prev[P[-1]])
    P = np.array(P[::-1])[:, ::-1] * k + k / 2; P[0] = st; P[-1] = g
    L = LineString(P); s = np.linspace(0, L.length, 97); P = np.array([L.interpolate(v).coords[0] for v in s])
    pad = np.r_[2 * P[:1] - P[24:0:-1], P, 2 * P[-1:] - P[-2:-26:-1]]          # reflect, so the ends stay put
    P = nd.gaussian_filter1d(pad, 9, axis=0)[24:-24]; P[0] = st; P[-1] = g
    return P
lines = {h: route(h) for h in range(1, 19)}
plen = lambda p: np.hypot(*np.diff(p, axis=0).T).sum()
# the markers go where the hole plays its scorecard length, as far as the tee's own outline allows (2 m inside its ends)
for h, l in lines.items():
    u = (l[1] - l[0]) / np.hypot(*(l[1] - l[0])); over = plen(l) - CARD[h-1][1] / 1.0936133; L = LineString(l); s = 0
    while s < over and tee[h].buffer(-1).contains(Point(L.interpolate(s + 2).coords[0])): s += .25
    if s: P = [L.interpolate(v).coords[0] for v in np.linspace(s, L.length, len(l))]; lines[h] = np.array(P)

# ---- water
water = [F.index(f) for f in F if f['t'] == 'water' and f['g'].intersects(win) and f['tags'].get('golf') == 'lateral_water_hazard'
         and min(f['g'].distance(LineString(l)) for l in lines.values()) < 90]
W = []
X, Y = np.meshgrid(np.arange(SZ) + .5, np.arange(SZ) + .5)
for i in water:
    g = F[i]['g'].buffer(0).intersection(win); g = max(polys(g), key=lambda p: p.area)
    m = ras([g]); y, x = np.nonzero(m); z = dem[m]
    name = F[i]['tags'].get('description', '')
    creek = i and (g.length ** 2 / g.area > 80)
    if not creek: lev = [[*g.centroid.coords[0], float(np.median(z)) + .1]]
    else:
        # level along the channel: low ground in 8 m cells, smoothed
        lev = []
        for cx, cy in {(int(a // 8), int(b // 8)) for a, b in zip(x, y)}:
            k = (x // 8 == cx) & (y // 8 == cy)
            if k.sum() > 4: lev.append([x[k].mean(), y[k].mean(), float(np.percentile(z[k], 25)) + .12])
        lev = np.array(lev); w = np.exp(-((lev[:, None, :2] - lev[None, :, :2]) ** 2).sum(-1) / (2 * 12 ** 2)); lev[:, 2] = w @ lev[:, 2] / w.sum(1)
        lev = lev.tolist()
    W.append((g, lev)); print('water', i, name, round(g.area), 'creek' if creek else 'pond', len(lev), 'level', round(min(v[2] for v in lev), 2), round(max(v[2] for v in lev), 2))

# ---- which ground is needed: within 175 m of a line of play
need = np.zeros((SZ, SZ), bool); need |= ras([LineString(l).buffer(178) for l in lines.values()])

# ---- heights: 2 m grid of the whole course + 1 m patches at the greens, as cumulative byte steps
def enc(h, unit):                                                     # first column then rows, each step carrying the last one's rounding
    q = np.zeros(h.shape, int); o = np.zeros(h.shape, 'i1'); H = np.round((h - h[0, 0]) / unit).astype(int); clip = 0
    for j in range(h.shape[0]):
        p = 0 if j == 0 else q[j-1, 0]
        for i in range(h.shape[1]):
            d = H[j, i] - p; c = max(-127, min(127, d)); clip += c != d; o[j, i] = c; p += c; q[j, i] = p
    return base64.b64encode(o.tobytes()).decode(), clip, q * unit + h[0, 0]
demS = nd.gaussian_filter(dem, .9)
C2 = 2; coarse = demS[:, :].reshape(SZ // C2, C2, SZ // C2, C2).mean((1, 3))
nn = nd.distance_transform_edt(~need[::C2, ::C2], return_distances=False, return_indices=True); coarse = coarse[nn[0], nn[1]]
cb, clip, back = enc(coarse, .03); print('coarse', coarse.shape, 'clipped', clip, 'max err', abs(back - coarse)[need[::C2, ::C2]].max())
grid = dict(n=SZ // C2, cell=C2, h0=float(coarse[0, 0]), unit=.03, b=cb)
demG = nd.gaussian_filter(dem, 1.5)
patches = []
for h in range(1, 19):
    a, b, c, d = green[h].bounds; i0, j0 = int(a) - 14, int(b) - 14; ni, nj = int(c) + 14 - i0, int(d) + 14 - j0
    p = demG[j0:j0+nj, i0:i0+ni]; s, clip, back = enc(p, .005); assert clip < 40, (h, clip)
    patches.append(dict(x=i0, y=j0, nx=ni, ny=nj, h0=float(p[0, 0]), unit=.005, b=s))
    if clip: print('patch', h, 'clipped', clip, abs(back - p).max())

# ---- trees: crowns from the point cloud's height above ground
Z = np.load(D + 'pts.npz'); P, C = Z['P'], Z['C']
x, y = P[:, 0] - E0, P[:, 1] - N0; ok = (x > 1) & (x < SZ - 1) & (y > 1) & (y < SZ - 1) & np.isin(C, (1, 3, 4, 5)); x, y, z, C = x[ok], y[ok], P[ok, 2], C[ok]
hag = z - dem0[y.astype(int), x.astype(int)]
veg = (C == 5) & (hag > 2.5) & (hag < 50)
xv, yv, hv = x[veg], y[veg], hag[veg]
chm = np.zeros((SZ, SZ)); np.maximum.at(chm, (yv.astype(int), xv.astype(int)), hv)
fill = nd.grey_closing(chm, 3); sm = nd.gaussian_filter(fill, 1.0)
mx = (sm == nd.maximum_filter(sm, size=7)) & (sm > 3)
lab, n = nd.label(mx); pk = np.array(nd.maximum_position(sm, lab, range(1, n + 1))).astype(int)
from scipy.spatial import cKDTree
kt = cKDTree(pk[:, ::-1] + .5); dd, who = kt.query(np.c_[xv, yv], distance_upper_bound=8)
ok = who < n; who, xv, yv, hv = who[ok], xv[ok], yv[ok], hv[ok]
near = unary_union([LineString(l).buffer(150) for l in lines.values()]); nr = ras([near]); order = np.argsort(who); st = np.searchsorted(who[order], range(n + 1))
keep = ras([g for g in green.values()] + [f['g'] for f in sel('fairway')] + [g for g, _ in W])
trees = []
for t in range(n):
    k = order[st[t]:st[t+1]]; j, i = pk[t]
    if len(k) < 6 or not nr[j, i] or keep[j, i]: continue
    H = np.percentile(hv[k], 98); r = np.clip(np.sqrt(np.percentile((xv[k] - i - .5) ** 2 + (yv[k] - j - .5) ** 2, 80)), 1.2, 7); base = np.percentile(hv[k], 12)
    trees.append((i + .5, j + .5, H, r, min(base, .75 * H)))
trees = np.array(trees); print('trees', len(trees), 'height pct', np.percentile(trees[:, 2], [5, 50, 95]).round(1), 'crown', np.percentile(trees[:, 3], [5, 50, 95]).round(1), 'base', np.percentile(trees[:, 4], [5, 50, 95]).round(1))
tb = np.c_[np.round(trees[:, 0] * 10), np.round(trees[:, 1] * 10), np.round(trees[:, 2] * 5) + np.round(trees[:, 3] * 10).astype(int) * 256].astype('<u2')
bb = np.round(trees[:, 4] * 5).astype('u1')

# ---- outlines, 0.1 m
def ring(g, tol): return [int(v) for v in np.round(np.array(g.simplify(tol).exterior.coords)[:-1].ravel() * 10)]
def rings(gs, tol): return [ring(p, tol) for g in gs for p in polys(g.buffer(0))]
inN = lambda g: any(g.distance(LineString(l)) < 135 for l in lines.values())
out = dict(src='USGS 3DEP lidar (2018); (c) OpenStreetMap contributors, ODbL', grid=grid, patches=patches,
    fair=rings([f['g'] for f in sel('fairway') if inN(f['g'])], .25),
    fairHoles=[[int(v) for v in np.round(np.array(r.simplify(.25).coords)[:-1].ravel() * 10)] for f in sel('fairway') if inN(f['g']) for p in polys(f['g']) for r in p.interiors],
    greens=[ring(max(polys(green[h]), key=lambda p: p.area), .08) for h in range(1, 19)],
    others=rings([f['g'] for f in sel('green') if not hole_of(f) and inN(f['g'])], .2),
    tees=rings([f['g'] for f in sel('tee') if inN(f['g'])], .1), bunkers=rings([f['g'] for f in sel('bunker', 'sand') if inN(f['g'])], .1),
    woods=rings([f['g'].intersection(win) for f in sel('wood', 'forest') if inN(f['g'])], .8),
    water=[dict(p=ring(shapely.segmentize(g, 6), .12), lev=[[round(v[0], 1), round(v[1], 1), round(v[2], 2)] for v in lev]) for g, lev in W],
    trees=base64.b64encode(tb.tobytes()).decode(), treeBase=base64.b64encode(bb.tobytes()).decode(),
    holes=[])
own = {h: [i for i, r in enumerate(out['fair']) if h in fair and (lambda q, g: q.intersection(g).area > .8 * q.area)(Polygon(np.array(r).reshape(-1, 2) / 10).buffer(0), unary_union([Polygon(p.exterior) for p in polys(fair[h])]))] for h in range(1, 19)}
print('hole par card | line of play yd  straight yd  diff | tee->green m   fairway polys')
for h in range(1, 19):
    l = lines[h]; par, card = CARD[h-1]
    z = lambda p: dem[int(p[1]), int(p[0])]
    print(f'{h:3d} {par} {card:4d} | {plen(l)*1.0936:6.1f} {np.hypot(*(l[-1]-l[0]))*1.0936:7.1f} {plen(l)*1.0936-card:+6.1f} | {z(l[-1])-z(l[0]):+6.1f} {own[h]}')
    out['holes'].append(dict(par=par, card=card, line=[round(float(v), 1) for v in l.ravel()], fair=own[h]))
js = '// Generated by tools/augusta_gen.py: do not edit. The 18 holes, from USGS 3DEP lidar (2018, public domain) and\n// OpenStreetMap ((c) OpenStreetMap contributors, Open Database License).\n(function (r) { const d = ' + json.dumps(out, separators=(',', ':')) + ';\n  if (typeof module !== \'undefined\' && module.exports) module.exports = d; else r.AugustaData = d;\n})(typeof window !== \'undefined\' ? window : globalThis);\n'
open('augusta.js', 'w').write(js); print('augusta.js', len(js) // 1024, 'KB', {k: len(v) for k, v in out.items() if hasattr(v, '__len__')})
