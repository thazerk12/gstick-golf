#!/usr/bin/env python3
"""Round 20: the woods the survey's tree list missed, from Meta / WRI's 1 m global canopy height (CC BY 4.0).

The course tools kept one tree per 7 m local peak of the lidar canopy, only within 150 m of the holes, and on Augusta that is
about a third of the real canopy (look.js truth: 8% of the surveyed square under drawn crowns, 26% under real canopy). This finds
the crowns of the canopy height model (as cached by test/kit/look_ref.py) that no surveyed tree stands on, away from the play
(fairways, greens, tees and bunkers with a margin, water, buildings, roads, cart paths), and writes them as one list of
[e, n, h, r, base] (m, map frame) for the scenery file's holeEdits (engine.js sceneryApply adds them to the course's trees, so
they get a kit from the file's rules, collision, and the far-tree drawing like any surveyed tree).

usage: python3 tools/canopy_fill.py KEY COURSE_JS SCENERY_JS REFCACHE_DIR [--band M] [--margin M] [--hmin M] > out.json
  --band: only within this many m of a hole's line of play (default 170: the surveyed trees reach 150; past that the game's
          own woods fill carries the land); --margin: metres kept clear round fairways, greens and tees (default 12).
"""
import sys, json, subprocess, math, argparse
import numpy as np
from scipy import ndimage as nd
from PIL import Image, ImageDraw

ap = argparse.ArgumentParser()
ap.add_argument('key'); ap.add_argument('course'); ap.add_argument('scenery'); ap.add_argument('ref')
ap.add_argument('--band', type=float, default=170); ap.add_argument('--margin', type=float, default=12)
ap.add_argument('--hmin', type=float, default=8); ap.add_argument('--spacing', type=float, default=0.85)
a = ap.parse_args()

js = r"""
const P = require('path'), d = require(P.resolve(process.argv[1])), S = require(P.resolve(process.argv[2]));
const b = (s) => new Uint8Array(Buffer.from(s, 'base64'));
const t16 = new Uint16Array(b(d.trees).buffer.slice(0)), tb = b(d.treeBase), T = [];
for (let i = 0; i < tb.length; i++) { const k = t16[i * 3 + 2]; T.push([t16[i * 3] / 10, t16[i * 3 + 1] / 10, (k & 255) / 5, (k >> 8) / 10]); }
const dm = (L) => L.map((p) => p.map((v) => v / 10));
console.log(JSON.stringify({ size: d.grid.n * d.grid.cell, T, lines: d.holes.map((h) => h.line),
  feat: dm(d.fair.concat(d.greens, d.tees, d.others || [])), bunk: dm(d.bunkers), water: dm(d.water.map((w) => w.p)),
  structures: S.structures || [], paths: S.paths || [], edits: S.holeEdits || {} }));
"""
D = json.loads(subprocess.run(['node', '-e', js, a.course, a.scenery], capture_output=True, text=True, check=True).stdout)
SZ = D['size']
meta = json.load(open(a.ref + '/meta.json'))['grid']
chm = np.load(a.ref + '/chm.npy').astype(np.float32); n = meta['n']; c = meta['cell']; W0, S0 = meta['west'], meta['south']
# raster (row 0 = north) -> map frame
def px(e, nn): return ((e - W0) / c, (n - 1) - (nn - S0) / c + 1 - 1)

# the mask of where no tree goes, drawn at the CHM's cell size
img = Image.new('L', (n, n), 0); dr = ImageDraw.Draw(img)
def poly(p, buf):
    pts = [((p[i] - W0) / c, (n) - (p[i + 1] - S0) / c) for i in range(0, len(p) - 1, 2)]
    if len(pts) >= 3: dr.polygon(pts, fill=255)
    if buf > 0 and len(pts) >= 2: dr.line(pts + [pts[0]], fill=255, width=max(1, int(round(2 * buf / c))), joint='curve')
def line(p, w):
    pts = [((p[i] - W0) / c, (n) - (p[i + 1] - S0) / c) for i in range(0, len(p) - 1, 2)]
    if len(pts) >= 2: dr.line(pts, fill=255, width=max(1, int(round(w / c))), joint='curve')
for p in D['feat']: poly(p, a.margin)
for p in D['bunk']: poly(p, 4)
for p in D['water']: poly(p, 3)
for s in D['structures']:
    k = s.get('kind')
    if k == 'road' and s.get('p'): line(s['p'], (s.get('w') or 7) + 6)
    elif k in ('houses', 'town') and s.get('p'): line(s['p'], 30)
    elif s.get('p') and len(s['p']) >= 6: poly(s['p'], 3)
    elif s.get('p') and len(s['p']) == 4: line(s['p'], (s.get('w') or 3) + 6)
    elif s.get('e') is not None:
        r = max(s.get('w') or 8, s.get('d') or 8) / 2 + 4; x, y = (s['e'] - W0) / c, n - (s['n'] - S0) / c
        dr.ellipse([x - r / c, y - r / c, x + r / c, y + r / c], fill=255)
for p in D['paths']:
    if p and len(p) >= 4: line(p, 6)
try:
    for f in json.load(open(a.ref + '/bld.json')): poly(f['p'], 2)
except Exception: pass
block = np.array(img) > 0
# within the band round the holes, inside the surveyed square
band = Image.new('L', (n, n), 0); bd = ImageDraw.Draw(band)
for L in D['lines']:
    pts = [((L[i] - W0) / c, n - (L[i + 1] - S0) / c) for i in range(0, len(L) - 1, 2)]
    bd.line(pts, fill=255, width=int(2 * a.band / c), joint='curve')
    for q in (pts[0], pts[-1]): r = a.band / c; bd.ellipse([q[0] - r, q[1] - r, q[0] + r, q[1] + r], fill=255)
inb = np.array(band) > 0
E = W0 + (np.arange(n) + 0.5) * c; N = S0 + (n - np.arange(n) - 0.5) * c
inside = (E[None, :] > 3) & (E[None, :] < SZ - 3) & (N[:, None] > 3) & (N[:, None] < SZ - 3)

sm = nd.gaussian_filter(chm, 0.8)
# the crowns the game already draws (engine kitShape: a pine's crown is at most a quarter of its height and 5 m; broadleaves their
# surveyed width), on the same grid
EE, NN = np.meshgrid(E, N)
drawn = np.zeros((n, n), bool)
T = np.array([t for t in D['T']] + [[t[0], t[1], t[2], t[3]] for h in D['edits'].values() if isinstance(h, dict) for t in h.get('addTrees', [])], dtype=float).reshape(-1, 4)
for e, nn_, h, r in T:
    rr = min(r, h * 0.24, 5) if h > 13 or h > r * 4 else r
    ci, rj = int((e - W0) / c), int(n - (nn_ - S0) / c); R = int(math.ceil(rr / c)) + 1
    y0, y1, x0, x1 = max(0, rj - R), min(n, rj + R + 1), max(0, ci - R), min(n, ci + R + 1)
    drawn[y0:y1, x0:x1] |= (EE[y0:y1, x0:x1] - e) ** 2 + (NN[y0:y1, x0:x1] - nn_) ** 2 < rr * rr
# where real canopy stands (CHM over hmin) with no drawn crown, in the band, inside the square, not blocked: fill it with crowns,
# a Poisson-disc of ~spacing m, each crown's top the CHM's height there
want = (sm >= a.hmin) & ~nd.binary_dilation(drawn, iterations=1) & inb & inside & ~block
sys.stderr.write('canopy %.1f ha, drawn %.1f ha, to fill %.1f ha\n' % (((sm >= a.hmin) & inb & inside).sum() * c * c / 1e4, (drawn & inb & inside).sum() * c * c / 1e4, want.sum() * c * c / 1e4))
def h01(x, y): v = math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - math.floor(v)
J, I = np.nonzero(want); o = np.argsort([h01(float(i), float(j)) for j, i in zip(J, I)]); J, I = J[o], I[o]
from scipy.spatial import cKDTree
kt = cKDTree(T[:, :2]) if len(T) else None
grid = {}
for e, nn_, h, r in T:
    rr = min(r, h * 0.24, 5) if h > 13 or h > r * 4 else r; grid.setdefault((int(e // 12), int(nn_ // 12)), []).append((e, nn_, 0, rr))
out = []
for j, i in zip(J, I):
    e, nn = float(E[i]) + (h01(i, j) - 0.5) * c, float(N[j]) + (h01(j, i) - 0.5) * c
    # the height: the surveyed trees round it (the canopy model reads ~1/3 low under tall pines), else the model's
    near = kt.query_ball_point([e, nn], 45) if kt is not None else []
    hs = sorted(T[q, 2] for q in near)
    h = float(hs[len(hs) // 2] * (0.8 + 0.35 * h01(nn, e)) if len(hs) >= 3 else min(sm[j, i] * 1.6, 30))
    r = float(np.clip(h * 0.24 * (0.8 + 0.45 * h01(e, nn)), 3, 6.5))   # some broad enough for the hardwood rules
    rd = min(r, h * 0.24, 5) if h > 13 or h > r * 4 else r   # the crown as drawn
    gx, gy = int(e // 12), int(nn // 12); ok = True
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for u in grid.get((gx + dx, gy + dy), ()):
                if math.hypot(u[0] - e, u[1] - nn) < a.spacing * (u[3] + rd): ok = False
    if not ok: continue
    t = [round(e, 1), round(nn, 1), round(h, 1), round(r, 1), round(h * (0.45 + 0.15 * h01(nn, e)), 1)]
    out.append(t); grid.setdefault((gx, gy), []).append((e, nn, 0, rd))
keep = out
keep.sort(key=lambda t: (t[1], t[0]))
sys.stderr.write('%s: %d canopy trees added (surveyed %d); heights p10/50/90 %s\n' % (a.key, len(keep), len(D['T']), np.percentile([t[2] for t in keep], [10, 50, 90]).round(1) if keep else '-'))
print(json.dumps(keep, separators=(',', ':')))
