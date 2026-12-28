#!/usr/bin/env python3
"""Round 20 (course looks): the coast on the cliff courses (and the walls by the water), from the survey's own heights and Sentinel-2.

  python3 tools/r20_coast.py KEY [REFCACHE]      (after tools/r20_scenery.py KEY, which rebuilds the scenery file from its base)

1. Lidar holes in the sea: where the survey had no returns over the water it was filled by long flat triangles, 0.5-10 m up, so
   bits of "land" stood in the sea (Stillwater Cove, right of Pebble's 6th). Cells in the course's `junk` boxes that Sentinel-2
   shows as dark water go down to the sea's level.
2. Beaches: low ground (0.45-3 m) that Sentinel-2 shows as bright sand next to the land was at or under the game's sea plane
   (theme coast y ~1.3, and everything under coast h 1.8 painted as water): it is raised to 1.9 m and painted sand.
3. Cliffs: steep ground (over CLIFF deg) within 80 m of the sea is painted rock (the research's brown-ochre faces), with a strip of
   golden native grass on the brink, kept off fairways, greens, tees and bunkers.
4. Pebble's 18th seawall: its line followed the foot of the bank, so each 4 m box stood at its own ground height and the top
   stepped up and down above the fairway. It now follows the 1.6 m contour (the wall's foot in the sea, its top 3 m up, below
   the fairway's edge), so the top runs level.
5. The horizon rings' sea (tools/far_sea.js) on the bearings the research gives.
The course file always starts from git BASE (re-runs give the same file). Paint and walls are tagged r20c and replaced on a re-run.
"""
import sys, os, json, re, math, subprocess, base64
import numpy as np, cv2
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(HERE)
key = sys.argv[1]; REF = sys.argv[2] if len(sys.argv) > 2 else '/mnt/project-files/gstick-golf/round-20/eyes/refcache'
BASE = '109e615'
CF = os.path.join(REPO, 'courses', key + '.js'); SC = os.path.join(REPO, 'scenery', key + '.js')

CFG = {
    'pebble-beach': dict(sea=0.3, junk=[(600, 1000, 700, 1110, 10), (1000, 1070, 690, 1000, 1.8)], cliff=32, rock='#8a6a48', rock2='#6f5a45', native='#a7a462',
                         sand='#efe3c4', seawall='The seawall on 18', farSea=(140, 260, 1.6)),
    'sawgrass-stadium': dict(sea=None, bulkheads=('Timber bulkhead', '17 island green bulkhead', 'Tree island bulkhead'),
                             lowStructs=dict(greens=(16, 17, 18), r=130, h=4.5), dropNear=dict(green=17, r=90)),
    # Torrey Pines: run after tools/dem_fill.py (the lidar gaps west of the course filled from the 30 m model: the beach and the
    # bluff's foot); sandstone bluffs (research: buff #dccaa6 faces, a red-brown top band #a8683f), Torrey Pines State Beach sand
    'torrey-south': dict(sea=0.0, junk=[], cliff=35, rock='#d6c39d', rock2='#a8683f', sand='#e2d4b0', fromFile=True, beachLift=None, farSea=(180, 340, 1.6)),
    'torrey-north': dict(sea=0.0, junk=[], cliff=35, rock='#d6c39d', rock2='#a8683f', sand='#e2d4b0', fromFile=True, beachLift=None, farSea=(180, 340, 1.6)),
    'cypress-point': dict(sea=0.35, junk=[(0, 230, 870, 1270, 12)], cliff=32, rock='#9a8f80', rock2='#77705f', native='#b3a56e', sand='#f3ead2', farSea=(220, 10, 1.5)),
}[key]

# ---- the course file, from BASE ----
src = open(CF).read() if CFG.get('fromFile') else \
    subprocess.run(['git', '-C', REPO, 'show', '%s:courses/%s.js' % (BASE, key)], capture_output=True, text=True, check=True).stdout
gm = re.search(r'"grid":\{"n":(\d+),"cell":([\d.]+),"h0":([-\d.e]+),"unit":([\d.]+),"b":"([^"]+)"', src)
n, cell, h0, unit = int(gm.group(1)), float(gm.group(2)), float(gm.group(3)), float(gm.group(4))
st = np.frombuffer(base64.b64decode(gm.group(5)), np.int8).astype(np.int64).reshape(n, n)
col = np.cumsum(st[:, 0]); V = np.cumsum(np.concatenate([col[:, None], st[:, 1:]], 1), 1)   # V[j, i]: j north from the south edge
H = h0 + V * unit

def encode(Hn):
    v = np.round((Hn - h0) / unit).astype(np.int64)
    s = np.empty_like(v); s[:, 1:] = v[:, 1:] - v[:, :-1]; s[:, 0] = np.diff(np.concatenate([[0], v[:, 0]]))
    assert s.min() >= -128 and s.max() <= 127, 'step out of range'
    return base64.b64encode(s.astype(np.int8).tobytes()).decode()

js = r"""const d = require(require('path').resolve(process.argv[1]));
console.log(JSON.stringify({ f: d.fair.concat(d.greens, d.tees, d.bunkers, d.others) }));"""
F = json.loads(subprocess.run(['node', '-e', js, CF], capture_output=True, text=True, check=True).stdout)['f']
feat = np.zeros(H.shape, np.uint8)
for p in F: cv2.fillPoly(feat, [np.round(np.array(p, float).reshape(-1, 2) / 10 / cell).astype(np.int32)], 1)

# Sentinel-2 on the course grid (look_ref.py's grid has a `pad` m margin, 2 m cells, north up)
meta = json.load(open(os.path.join(REF, key, 'meta.json')))['grid']; pad = int(meta['pad'] / meta['cell'])
S = np.asarray(Image.open(os.path.join(REF, key, 's2.png')).convert('RGB')).astype(int); M = S.shape[0]
jj, ii = np.mgrid[0:n, 0:n]; S2 = S[M - 1 - (jj + pad), ii + pad]; br = S2.sum(2)

Hn = H.copy(); C = CFG; rep = {}
SEA = C.get('sea') is not None
junk = beach = cliff = brink = np.zeros(H.shape, bool)
if SEA:
    # 1. lidar holes in the sea
    junk = np.zeros(H.shape, bool)
    for e0, e1, n0, n1, hx in C['junk']:   # dark water under hx m (the fill's triangles), and anything under 1.8 m
        b = np.zeros(H.shape, bool); b[int(n0 / cell):int(n1 / cell), int(e0 / cell):int(e1 / cell)] = True
        junk |= b & (((br < 90) & (H < hx)) | (H < 1.8))
    Hn[junk] = np.minimum(Hn[junk], C['sea']); rep['sea cells flattened'] = int((junk & (H > C['sea'] + 0.15)).sum())
    # 2. beaches
    land = (Hn >= 2.5).astype(np.uint8); nearland = cv2.dilate(land, np.ones((31, 31), np.uint8)) > 0
    beach = (Hn >= 0.45) & (Hn < (3.0 if C.get('beachLift', 1.9) else 8.0)) & (br > 300) & (S2[..., 0] >= S2[..., 2]) & nearland & (feat == 0)
    beach = cv2.morphologyEx(beach.astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2), np.uint8)) > 0
    if C.get('beachLift', 1.9): Hn[beach] = np.maximum(Hn[beach], C.get('beachLift', 1.9))
    rep['beach ha'] = round(beach.sum() * cell * cell / 1e4, 2)
    # 3. cliffs (from the fixed heights)
    gy, gx = np.gradient(Hn, cell); sl = np.degrees(np.arctan(np.hypot(gx, gy)))
    sea = (Hn < 0.45).astype(np.uint8); nearsea = cv2.dilate(sea, np.ones((81, 81), np.uint8)) > 0
    featm = cv2.dilate(feat, np.ones((3, 3), np.uint8)) > 0
    cliff = ((sl > C['cliff']) & (Hn > 0.8) & nearsea & ~featm).astype(np.uint8)
    cliff = cv2.morphologyEx(cliff, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    cliff = cv2.morphologyEx(cliff, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8)) > 0
    # the brink: up to 6 m inland of a cliff top, higher than the cliff's foot, off the play
    featw = cv2.dilate(feat, np.ones((5, 5), np.uint8)) > 0
    brink = (cv2.dilate(cliff.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0) & ~cliff & (Hn > 4) & ~featw & (sl < C['cliff'])
    rep['cliff ha'] = round(cliff.sum() * cell * cell / 1e4, 2); rep['brink ha'] = round(brink.sum() * cell * cell / 1e4, 2)

def polys(mask, eps=0.6, amin=3):
    cs, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE); out = []
    for c in cs:
        if cv2.contourArea(c) < amin: continue
        a = cv2.approxPolyDP(c, eps, True).reshape(-1, 2)
        if len(a) < 3: continue
        out.append([round(float(v) * cell + cell / 2, 1) for xy in a for v in xy])   # (i, j) cell -> (e, n) m
    return out

if SEA: open(CF, 'w').write(src[:gm.start(5)] + encode(Hn) + src[gm.end(5):])

# ---- the scenery file ----
ss = open(SC).read(); m = re.search(r'const d = (\{.*\});\n  if \(typeof module', ss, re.S); d = json.loads(m.group(1))
d['paint'] = [p for p in d.get('paint', []) if p.get('r20c') is None]
P = []
if C.get('brink'): P += [dict(p=q, colour=C['native'], r20c=1) for q in polys(brink, 0.8, 4)]   # off: flat golden patches read as bare ground in the rough
P += [dict(p=q, colour=C['rock'], edge=C['rock2'], r20c=1) for q in polys(cliff)]
P += [dict(p=q, colour=C['sand'], r20c=1) for q in polys(beach, 0.6, 2)]
d['paint'] = P + d['paint']   # under the round 18 paint (paths, parking, beds)
rep['paint polys'] = len(P)
if C.get('seawall'):
    w = next(s for s in d['structures'] if s.get('name') == C['seawall'])
    p0 = w['p']; L = []
    def hh(e, nn):
        i, j = int(round(e / cell)), int(round(nn / cell)); return Hn[min(max(j, 0), n - 1), min(max(i, 0), n - 1)]
    for k in range(0, len(p0) - 2, 2):   # densify to ~5 m, then put each point just off the bank's foot, on the flat sea floor
        e, nn, de, dn = p0[k], p0[k + 1], p0[k + 2] - p0[k], p0[k + 3] - p0[k + 1]; Lk = math.hypot(de, dn); ue, un = de / Lk, dn / Lk
        for t in np.arange(0, Lk, 5.0):
            pe, pn = e + ue * t, nn + un * t; best = None
            for s in np.arange(-24, 24.1, 0.5):   # left normal (-un, ue) points to the sea on this line: walk out from the land
                qe, qn = pe - un * s, pn + ue * s
                if hh(qe, qn) >= 0.5: best = None
                elif best is None: best = (qe - un * 1.5, qn + ue * 1.5)
            L.append(best or (pe, pn))
    A = np.array(L); B = A.copy()
    for k in range(1, len(A) - 1): B[k] = (A[k - 1] + 2 * A[k] + A[k + 1]) / 4
    B = np.concatenate([[p0[:2]], B[1:]])   # starts at the tee end as before
    for it in range(3):   # then any point the smoothing pulled onto the rocks goes on out to the sea floor (and the 4 m steps' middles)
        D = np.vstack([B, (B[1:] + B[:-1]) / 2]); bad = 0
        for k in range(1, len(B)):
            nx, ny = B[min(k + 1, len(B) - 1)] - B[k - 1]; ln = math.hypot(nx, ny) or 1; sx, sy = -ny / ln, nx / ln   # left = seaward
            for q in (B[k], (B[k] + B[k - 1]) / 2):
                if hh(*q) >= 0.5:
                    bad += 1
                    for s in np.arange(0.5, 16, 0.5):
                        if hh(q[0] + sx * s, q[1] + sy * s) < 0.5: B[k] += (sx * (s + 1), sy * (s + 1)); break
                    break
        if not bad: break
    # the box stands on the ground under the line's middle: on the sea floor (0.3 m) its top is level, 4.5 m up, under the
    # fairway's edge (5.5-8.7 m), the grass bank above it as on the real 18th
    w['p'] = [round(float(v), 1) for xy in B for v in xy]; w['h'] = 4.2; w['colour'] = '#a89d88'
    rep['seawall on the sea floor'] = '%d of %d' % (sum(hh(x, y) < 0.6 for x, y in B), len(B))
def hh(e, nn):
    i, j = int(round(e / cell)), int(round(nn / cell)); return Hn[min(max(j, 0), n - 1), min(max(i, 0), n - 1)]
for w in [w for w in d['structures'] if w.get('kind') == 'wall' and w.get('name') in C.get('bulkheads', ())]:
    # 6. timber bulkheads (Sawgrass): each 4 m box stands on the ground under its middle, and the lines ran along the bank, so the
    #    cap stepped 0.5-1.3 m up and down. Each point moves to the nearest flat water surface (the lidar's lake top, the lowest
    #    ground within 12 m) and 0.4 m on into the lake, so the cap runs level, h above the water
    p0 = w['p']; L = []
    for k in range(0, len(p0) - 2, 2):
        e, nn, de, dn = p0[k], p0[k + 1], p0[k + 2] - p0[k], p0[k + 3] - p0[k + 1]; Lk = math.hypot(de, dn) or 1
        for t in np.arange(0, Lk, 3.0): L.append((e + de * t / Lk, nn + dn * t / Lk))
    L.append((p0[-2], p0[-1])); A = np.array(L); off = np.zeros(len(A))
    for k in range(len(A)):
        a0, a1 = A[max(k - 1, 0)], A[min(k + 1, len(A) - 1)]; t = a1 - a0; t = t / (np.hypot(*t) or 1); nv = np.array([-t[1], t[0]])
        lo = min(hh(A[k][0] + dx, A[k][1] + dy) for dx in range(-10, 11, 2) for dy in range(-10, 11, 2))
        best = 0.0
        for sgn in (1, -1):   # the nearer side where the ground is the lake's flat top
            for r in np.arange(0, 10.1, 0.5):
                q = A[k] + nv * sgn * r
                if hh(*q) <= lo + 0.12:
                    if best == 0.0 or r < abs(best): best = sgn * (r + 0.4)
                    break
        off[k] = best
    # a running median then mean along the line, so the wall moves out smoothly and doesn't zig-zag
    om = np.array([np.median(off[max(0, k - 3):k + 4]) for k in range(len(off))]); om = np.array([om[max(0, k - 2):k + 3].mean() for k in range(len(om))])
    out = []
    for k in range(len(A)):
        a0, a1 = A[max(k - 1, 0)], A[min(k + 1, len(A) - 1)]; t = a1 - a0; t = t / (np.hypot(*t) or 1); nv = np.array([-t[1], t[0]])
        out.append(tuple(A[k] + nv * om[k]))
    w['p'] = [round(float(v), 1) for xy in out for v in xy]
    rep.setdefault('bulkhead pts levelled', 0); rep['bulkhead pts levelled'] += len(out)
if C.get('lowStructs'):   # 7. unnamed buildings round the stadium greens (Overture: no height): single storey, not 7 m houses
    LS = C['lowStructs']; js2 = "const d=require(require('path').resolve(process.argv[1]));console.log(JSON.stringify(d.holes.map(h=>h.line.slice(-2))))"
    G = json.loads(subprocess.run(['node', '-e', js2, CF], capture_output=True, text=True, check=True).stdout); k2 = 0
    for st_ in d['structures']:
        if st_.get('kind') != 'footprint' or st_.get('name'): continue
        q = st_['p']; ce = (sum(q[0::2]) / (len(q) / 2), sum(q[1::2]) / (len(q) / 2))
        if any(math.hypot(ce[0] - G[g - 1][0], ce[1] - G[g - 1][1]) < LS['r'] for g in LS['greens']) and st_.get('h', 0) > LS['h']:
            st_['h'] = LS['h']; st_['roofH'] = min(st_.get('roofH', 2), 1.6); k2 += 1
    rep['low buildings'] = k2
if C.get('dropNear'):   # unnamed footprints right behind the 17th's island: the photos from the tee show the mound, pines and palms there
    DN = C['dropNear']; g = G[DN['green'] - 1]; n0_ = len(d['structures'])
    def far_(st_):
        if st_.get('kind') != 'footprint' or st_.get('name'): return True
        q = st_['p']; return math.hypot(sum(q[0::2]) / (len(q) / 2) - g[0], sum(q[1::2]) / (len(q) / 2) - g[1]) >= DN['r']
    d['structures'] = [st_ for st_ in d['structures'] if far_(st_)]; rep['buildings dropped'] = n0_ - len(d['structures'])
ss = ss[:m.start(1)] + json.dumps(d, separators=(',', ':')) + ss[m.end(1):]
open(SC, 'w').write(ss)
if C.get('farSea'):   # 5. the horizon rings' near-shore sea (research: the 30 m tiles give it as ~1 m, so it was drawn as low land)
    a = C['farSea']; rep['far sea'] = subprocess.run(['node', os.path.join(HERE, 'far_sea.js'), key] + [str(v) for v in a], capture_output=True, text=True, check=True).stdout.strip()
print(key, json.dumps(rep))
