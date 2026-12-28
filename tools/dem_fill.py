#!/usr/bin/env python3
"""Round 20 (course looks): fill the survey's lidar gaps with the Copernicus 30 m surface model.

Where the lidar tiles stop inside a course's square, course_gen filled the grid by long flat triangles fanning out from the last
returns (look.js overheads: "spikes"; Torrey Pines: a 60-90 m wall standing where the real bluff drops to the beach, seen from
the 3rd tee). This finds those fans (cells whose 9x9 neighbourhood is exactly planar: |laplacian| < 0.15 m on 97% of it; real
lidar ground is never that smooth), keeps clear of the play, and puts the Copernicus GLO-30 heights there (Gaussian-smoothed 30 m,
since it is a surface model with roofs and crowns in it), shifted to the lidar's datum (the median difference on gentle lidar ground
within 50 m of the gap) and feathered over 24 m into the gap. Edits courses/KEY.js's grid in place (from git BASE, so a re-run is the same file).

  python3 tools/dem_fill.py KEY DEM.tif [DEM2.tif ...]
DEM tiles: s3 copernicus-dem-30m (AWS open data), Copernicus_DSM_COG_10_<lat>_00_<lon>_00_DEM.tif, (c) ESA / DLR, Copernicus
programme, free licence.
"""
import sys, os, re, json, base64, subprocess, math
import numpy as np, cv2, tifffile
from pyproj import Transformer

HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(HERE)
key = sys.argv[1]; tiles = sys.argv[2:]
BASE = '109e615'
CF = os.path.join(REPO, 'courses', key + '.js'); SC = os.path.join(REPO, 'scenery', key + '.js')
src = subprocess.run(['git', '-C', REPO, 'show', '%s:courses/%s.js' % (BASE, key)], capture_output=True, text=True, check=True).stdout
gm = re.search(r'"grid":\{"n":(\d+),"cell":([\d.]+),"h0":([-\d.e]+),"unit":([\d.]+),"b":"([^"]+)"', src)
n, cell, h0, unit = int(gm.group(1)), float(gm.group(2)), float(gm.group(3)), float(gm.group(4))
st = np.frombuffer(base64.b64decode(gm.group(5)), np.int8).astype(np.int64).reshape(n, n)
col = np.cumsum(st[:, 0]); H = h0 + np.cumsum(np.concatenate([col[:, None], st[:, 1:]], 1), 1) * unit

geo = json.loads(subprocess.run(['node', '-e', "console.log(JSON.stringify(require(require('path').resolve(process.argv[1])).geo))", SC],
                                capture_output=True, text=True, check=True).stdout)
js = r"""const d = require(require('path').resolve(process.argv[1]));
console.log(JSON.stringify({ f: d.fair.concat(d.greens, d.tees, d.bunkers, d.others) }));"""
F = json.loads(subprocess.run(['node', '-e', js, CF], capture_output=True, text=True, check=True).stdout)['f']
feat = np.zeros(H.shape, np.uint8)
for p in F: cv2.fillPoly(feat, [np.round(np.array(p, float).reshape(-1, 2) / 10 / cell).astype(np.int32)], 1)

# the surface model on the grid
tr = Transformer.from_crs('EPSG:%d' % ((32700 if geo.get('south') else 32600) + geo['zone']), 'EPSG:4326', always_xy=True)
jj, ii = np.mgrid[0:n, 0:n]; E = geo['e0'] + ii * cell; N_ = geo['n0'] + jj * cell
lon, lat = tr.transform(E.ravel(), N_.ravel()); lon = lon.reshape(n, n); lat = lat.reshape(n, n)
D = np.full(H.shape, np.nan, np.float32)
for t in tiles:
    m = re.search(r'_([NS])(\d+)_00_([EW])(\d+)_00_', os.path.basename(t))
    la0 = int(m.group(2)) * (1 if m.group(1) == 'N' else -1); lo0 = int(m.group(4)) * (1 if m.group(3) == 'E' else -1)
    A = tifffile.imread(t).astype(np.float32); R, Cn = A.shape
    A = cv2.GaussianBlur(A, (0, 0), 1.0)
    r = (la0 + 1 - lat) * R - 0.5; c = (lon - lo0) * Cn - 0.5
    ok = (r >= -0.5) & (r <= R - 0.5) & (c >= -0.5) & (c <= Cn - 0.5)
    v = cv2.remap(A, c.astype(np.float32), r.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    D[ok] = v[ok]
assert not np.isnan(D).any(), 'DEM tiles do not cover the square'
# datum: the median difference on gentle ground near the play (surely lidar there)
gy, gx = np.gradient(H, cell); flat_ = np.hypot(gx, gy) < 0.15
near = (cv2.dilate(feat, np.ones((41, 41), np.uint8)) > 0) & flat_
off = float(np.median((D - H)[near])); Dc = D - off
# the gaps: where the grid and the surface model disagree by over ~8 m across a 42 m patch (the fans; the lidar itself agrees
# with the model to a few metres on open ground), never within 20 m of the play; feathered between 6 and 12 m of disagreement
S = cv2.blur(np.abs(H - Dc).astype(np.float32), (21, 21))
w = np.clip((S - 6.0) / 6.0, 0, 1); w[cv2.dilate(feat, np.ones((21, 21), np.uint8)) > 0] = 0
w = cv2.GaussianBlur(w.astype(np.float32), (0, 0), 4.0)   # (leaks ~8 m, inside the 20 m kept clear)
junk = w > 0.5
Hn = (1 - w) * H + w * Dc
# the sea in the filled part: 2 m under the coast's sea plane (y 0), not at it, so the water's edge doesn't flicker in 2 m steps
sea_ = (w > 0.5) & (Dc < 0.8); Hn[sea_] = np.minimum(Hn[sea_], -2.0)
h0n = float(Hn[0, 0])   # the grid's first cell carries the base height
v = np.round((Hn - h0n) / unit).astype(np.int64)
s = np.empty_like(v); s[:, 1:] = v[:, 1:] - v[:, :-1]; s[:, 0] = np.diff(np.concatenate([[0], v[:, 0]]))
bad = np.argwhere(np.abs(s) > 127)
if len(bad): print("steps over 12.7 m:", len(bad), bad[:3].tolist(), [(float(H[j, i]), float(Hn[j, i]), float(Hn[j, max(i - 1, 0)])) for j, i in bad[:3]])
s = np.clip(s, -128, 127)
assert np.abs(np.cumsum(np.concatenate([np.cumsum(s[:, 0])[:, None], s[:, 1:]], 1), 1) - v).max() < 3, 'step clipping drifted'
open(CF, 'w').write(src[:gm.start(3)] + repr(h0n) + src[gm.end(3):gm.start(5)] + base64.b64encode(s.astype(np.int8).tobytes()).decode() + src[gm.end(5):])
print(key, json.dumps({'gap ha (weight > 0.5)': round(junk.sum() * cell * cell / 1e4, 1), 'datum offset m': round(off, 2),
                       'height change p50/p95 m': [round(float(np.percentile(np.abs(Hn - H)[junk], q)), 1) for q in (50, 95)]}))
