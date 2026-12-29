#!/usr/bin/env python3
"""Round 33: one clean cart path per hole, for every real course.

Rebuilds the `paths` and `carts` fields of scenery/<key>.js and nothing else (every other byte of the file stays as it was).

  python3 tools/r33_cartpaths.py all            # every course
  python3 tools/r33_cartpaths.py pebble-beach   # one (or several, comma separated)
  python3 tools/r33_cartpaths.py all --check    # compute and report, write nothing
  python3 tools/r33_cartpaths.py all --jobs=4   # parallel

How a route is made (per course):
  * a cost grid at 2 m: greens and practice greens (+~5 m), tees and bunkers (+~3 m), buildings and the edge of the survey
    are walls; water costs a fortune except under a bridge or a real path; fairways, every hole's line of play (falling off
    over 25 m), the front of every tee and the approach to every green, the gaps between tee boxes, slopes, tree trunks,
    walls, flower beds and big waste areas cost extra; private drives are cheap (the part on the drive is cut later, so the
    path joins it); the real cart paths from OpenStreetMap (kept in tools/r33_cartpaths_src/<key>.json, made from the
    scenery file's paths the first time this runs) are cheap, so the route follows them where they exist (a real path may
    cross a waste bunker or a creek).
  * each hole: from the ring of free ground beside (or behind) its tees, along ONE side of the hole (crossing to the other
    side between tee and green is heavily penalised), to the ring beside the back of (or behind) the green, then on to the
    next hole's tees (if under 400 m). Which side, per hole, is chosen by a small dynamic programme over the whole round.
  * the routes are laid one after another; a route is cheap where an earlier one already runs, so they share one path and
    meet at junctions instead of running side by side.
  * each piece is smoothed (moving average, simplified, corners rounded with fillets of up to 10 m radius) and checked
    against the real green, tee, bunker, water and building outlines; where it would touch one, those corners are rounded
    less and, failing that, the piece follows the grid route there.
  * parts that would sit on a road are cut (the path joins the road), pieces under 8 m are dropped.
  * the routes of an overlapping sister course (Legends North / South / Little Course, Torrey North / South, Royal Melbourne
    West / Composite) are added where they keep 32 m from this course's holes, so the neighbour's holes keep their paths.
  * carts: a pair beside the path at each tee and one beside each green, on the side away from play, heading along the path,
    never on a fairway, green, tee, bunker, water or within 10 m (14 m in the landing zone) of any line of play.

Course modes (CFG below): 'route' (the default), 'links' (Old Course, Royal Melbourne: a hole's own route is kept only where
it mostly runs on a real path, plus the walks from green to next tee (under 260 m); one cart a hole), 'little' (the Little
Course, a walking course: the drive, and a short spur only to tees 45 m or more from it; no carts).

Also: --check (write nothing), --out=DIR (each course's result and diagnostics as DIR/<key>.json, for
tools/r33_cartpaths_view.py), --jobs=N.

Deterministic: same inputs, same output. Needs Python 3 with numpy and Pillow.
"""
import json, math, os, re, sys, heapq, hashlib
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, 'tools', 'r33_cartpaths_src')
COURSES = ['augusta', 'little-course', 'legends-north', 'legends-south', 'franklin-bridge', 'pebble-beach', 'cypress-point',
           'torrey-south', 'torrey-north', 'santaluz', 'sage-valley', 'sawgrass-stadium', 'grey-oaks-palm', 'old-course',
           'royal-melbourne-west', 'royal-melbourne-composite']
C = 2.0          # cost grid cell (m)
INF = float('inf')
WASTE = 1500.0   # m2: a bunker this big is a waste area, which a path may cross
OUT_DIR = None   # --out=DIR: also write each course's result as DIR/<key>.json

CFG = {
    'default': dict(mode='route', maxTransfer=400.0, attract=0.35, attract2=0.6, carts=3, fw=7.0, lop=10.0, lopR=25.0,
                    wrongSide=30.0, fillet=10.0, fwWall=150.0),
    'old-course': dict(mode='links', carts=1, attract=0.25, maxTransfer=260.0),
    'royal-melbourne-west': dict(mode='links', carts=1, attract=0.25, maxTransfer=260.0),
    'royal-melbourne-composite': dict(mode='links', carts=1, attract=0.25, maxTransfer=260.0),
    'little-course': dict(mode='little', carts=0),
    # gate round 2 (R2-5): Legends North's routes wove between this course's own (a tangle); keep the neighbour's paths only
    # well clear of this course's holes and paths
    'legends-south': dict(sisterHole=55.0, sisterGap=45.0),
}
SISTERS = {
    'little-course': ['legends-north', 'legends-south'],
    'legends-north': ['legends-south', 'little-course'],
    'legends-south': ['legends-north', 'little-course'],
    'torrey-south': ['torrey-north'], 'torrey-north': ['torrey-south'],
    'royal-melbourne-west': ['royal-melbourne-composite'], 'royal-melbourne-composite': ['royal-melbourne-west'],
}


def cfg(key):
    c = dict(CFG['default']); c.update(CFG.get(key, {})); return c


# ---------------------------------------------------------------------------------------------------------------- files
def split_js(text):
    i = text.index('const d = ') + len('const d = ')
    j = text.index(';\n  if (typeof module')
    return text[:i], text[i:j], text[j:]


def dumps(obj):
    return json.dumps(obj, separators=(',', ':'), ensure_ascii=False)


def course_file(key):
    return os.path.join(ROOT, 'augusta.js' if key == 'augusta' else os.path.join('courses', key + '.js'))


def scenery_file(key):
    return os.path.join(ROOT, 'scenery', key + '.js')


def top_spans(body):
    """the top-level keys of a JSON object text and the [start, end) span of each value"""
    dec = json.JSONDecoder(); ws = ' \t\n\r'
    i = body.index('{') + 1; spans = {}
    while True:
        while body[i] in ws or body[i] == ',': i += 1
        if body[i] == '}': return spans, i
        k, i = dec.raw_decode(body, i)
        while body[i] in ws: i += 1
        assert body[i] == ':'; i += 1
        while body[i] in ws: i += 1
        _, j = dec.raw_decode(body, i); spans[k] = (i, j); i = j


def load_scenery(key):
    text = open(scenery_file(key), encoding='utf-8').read()
    pre, body, post = split_js(text)
    obj = json.loads(body)
    spans, close = top_spans(body)
    if set(spans) != set(obj):
        raise SystemExit('scenery/%s.js: could not find its top-level fields; not touching it' % key)
    return pre, obj, post, body, spans, close


def replace_fields(body, spans, close, new):
    """body with the values of the fields in `new` replaced (added before the closing brace if absent); every other byte kept"""
    edits = []
    for k, v in new.items():
        if k in spans: edits.append((spans[k][0], spans[k][1], dumps(v)))
        else: edits.append((close, close, ',' + dumps(k) + ':' + dumps(v)))
    out = body
    for a, b, s in sorted(edits, reverse=True): out = out[:a] + s + out[b:]
    return out


def source_paths(key, S):
    """The real (OpenStreetMap) cart paths the routes are drawn to: saved once, so a rerun after this tool has replaced the
    scenery's paths still follows the real ones."""
    f = os.path.join(SRC_DIR, key + '.json')
    if os.path.exists(f):
        return json.load(open(f))['paths']
    os.makedirs(SRC_DIR, exist_ok=True)
    P = S.get('paths') or []
    json.dump({'key': key, 'note': 'Cart paths as round 18 took them from OpenStreetMap ((c) OpenStreetMap contributors, '
               'ODbL): what tools/r33_cartpaths.py follows. Made from scenery/%s.js before round 33.' % key, 'paths': P},
              open(f, 'w'), separators=(',', ':'))
    return P


def load_course(key):
    t = open(course_file(key), encoding='utf-8').read()
    _, body, _ = split_js(t)
    d = json.loads(body)
    import base64
    g = d['grid']; n = g['n']
    st = np.frombuffer(base64.b64decode(g['b']), dtype=np.int8).astype(np.int32).reshape(n, n)
    first = np.cumsum(st[:, 0])
    rest = np.concatenate([np.zeros((n, 1), np.int32), np.cumsum(st[:, 1:], axis=1)], axis=1)
    H = g['h0'] + (first[:, None] + rest) * g['unit']
    t16 = np.frombuffer(base64.b64decode(d['trees']), dtype=np.uint16).reshape(-1, 3)
    trees = [(int(a) / 10, int(b) / 10, (int(k) >> 8) / 10) for a, b, k in t16]
    dm = lambda L: [np.array(p, float).reshape(-1, 2) / 10 for p in L]
    return dict(key=key, n=n, cell=g['cell'], H=H, holes=d['holes'], greens=dm(d['greens']), fair=dm(d['fair']),
                tees=dm(d['tees']), bunkers=dm(d['bunkers']), others=dm(d.get('others', [])), woods=dm(d.get('woods', [])),
                water=[np.array(w['p'], float).reshape(-1, 2) / 10 for w in d['water']], trees=trees)


# --------------------------------------------------------------------------------------------------------------- raster
class Raster:
    def __init__(self, size):
        self.N = int(math.ceil(size / C)); self.size = size

    def img(self):
        return Image.new('L', (self.N, self.N), 0)

    def poly(self, polys, mask=None):
        im = self.img(); d = ImageDraw.Draw(im)
        for p in polys:
            if len(p) >= 3: d.polygon([(x / C - 0.5, y / C - 0.5) for x, y in p], fill=1)
        return np.array(im, bool)

    def lines(self, lines, width_m):
        im = self.img(); d = ImageDraw.Draw(im)
        wpx = max(1, int(round(width_m / C)))
        for L in lines:
            pts = [(L[i] / C - 0.5, L[i + 1] / C - 0.5) for i in range(0, len(L) - 1, 2)]
            if len(pts) >= 2: d.line(pts, fill=1, width=wpx)
            for x, y in pts:
                r = wpx / 2; d.ellipse([x - r, y - r, x + r, y + r], fill=1)
        return np.array(im, bool)


def dilate(m, r):
    """binary dilation by a disc of r cells"""
    if r <= 0: return m.copy()
    out = m.copy(); N0, N1 = m.shape
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx * dx + dy * dy > r * r + 0.5 or (dx == 0 and dy == 0): continue
            ys0, ys1 = max(0, dy), N0 + min(0, dy); xs0, xs1 = max(0, dx), N1 + min(0, dx)
            out[ys0:ys1, xs0:xs1] |= m[ys0 - dy:ys1 - dy, xs0 - dx:xs1 - dx]
    return out


def seg_dist(px, py, x0, y0, x1, y1):
    dx, dy = x1 - x0, y1 - y0; l2 = np.maximum(dx * dx + dy * dy, 1e-9)
    u = np.clip(((px - x0) * dx + (py - y0) * dy) / l2, 0, 1)
    return np.hypot(px - (x0 + u * dx), py - (y0 + u * dy)), u


def line_frame(L, px, py):
    """distance, signed lateral (+ right of the direction of play) and distance along the polyline L for points"""
    best = np.full(px.shape, INF); lat = np.zeros(px.shape); along = np.zeros(px.shape); acc = 0.0
    for i in range(0, len(L) - 3, 2):
        x0, y0, x1, y1 = L[i], L[i + 1], L[i + 2], L[i + 3]
        d, u = seg_dist(px, py, x0, y0, x1, y1); sl = math.hypot(x1 - x0, y1 - y0)
        cr = (x1 - x0) * (py - y0) - (y1 - y0) * (px - x0)
        k = d < best
        best = np.where(k, d, best); lat = np.where(k, np.where(cr > 0, -d, d), lat)
        # along: before the first segment / past the last one keep running straight on
        uu = ((px - x0) * (x1 - x0) + (py - y0) * (y1 - y0)) / (sl * sl or 1e-9)
        if i > 0: uu = np.maximum(uu, 0)
        if i < len(L) - 4: uu = np.minimum(uu, 1)
        along = np.where(k, acc + uu * sl, along); acc += sl
    return best, lat, along


def poly_len(L):
    return sum(math.hypot(L[i + 2] - L[i], L[i + 3] - L[i + 1]) for i in range(0, len(L) - 3, 2))


# ----------------------------------------------------------------------------------------------------------- the course
class Course:
    def __init__(self, key):
        self.key = key; self.cfg = cfg(key)
        self.D = D = load_course(key)
        self.pre, self.S, self.post, self.body, self.spans, self.close = load_scenery(key)
        S = self.S
        self.src = source_paths(key, S)
        self.size = D['n'] * D['cell']
        self.R = R = Raster(self.size); N = R.N
        # hole edits: extra bunkers and trees, removed trees
        addB, addT, remT = [], [], []
        for h, E in (S.get('holeEdits') or {}).items():
            if not isinstance(E, dict): continue
            for b in E.get('addBunkers', []) or []: addB.append(np.array(b, float).reshape(-1, 2))
            for t in E.get('addTrees', []) or []: addT.append((t[0], t[1], t[3] if len(t) > 3 else 3))
            for t in E.get('removeTrees', []) or []: remT.append(t)
        self.bunkers = D['bunkers'] + addB
        trees = [t for t in D['trees'] if not any(math.hypot(t[0] - r[0], t[1] - r[1]) < (r[2] if len(r) > 2 else 1.5) for r in remT)]
        self.trees = trees + addT
        self.water = D['water']
        self.holes = [np.asarray(rdp(np.array(h['line'], float).reshape(-1, 2), 0.4)).ravel().tolist() for h in D['holes']]   # lines of play, simplified
        self.par = [h.get('par', 4) for h in D['holes']]
        # structures
        self.roads = [s for s in S.get('structures', []) if s.get('kind') == 'road' and s.get('p') and len(s['p']) >= 4]
        self.bridges = [s for s in S.get('structures', []) if s.get('kind') == 'bridge' and s.get('p')]
        foot = []
        for s in S.get('structures', []):
            k = s.get('kind')
            if k in ('footprint', 'plaza') and s.get('p') and len(s['p']) >= 6 and k == 'footprint':
                foot.append(np.array(s['p'], float).reshape(-1, 2))
            elif k in ('building', 'grandstand', 'shelter') and 'e' in s:
                w, dd, a = s.get('w', 8) / 2, s.get('d', s.get('w', 8)) / 2, math.radians(s.get('rot', 0))
                ca, sa = math.cos(a), math.sin(a)
                pts = [(s['e'] + u * ca + v * sa, s['n'] - u * sa + v * ca) for u, v in ((-w, -dd), (w, -dd), (w, dd), (-w, dd))]
                foot.append(np.array(pts))
            elif k == 'tower' and 'e' in s:
                r = s.get('r', 3) + 1; foot.append(np.array([(s['e'] + r * math.cos(i * 0.785), s['n'] + r * math.sin(i * 0.785)) for i in range(8)]))
        self.foot = foot
        self.walls = [s['p'] for s in S.get('structures', []) if s.get('kind') in ('wall', 'hedge', 'net') and s.get('p')]
        self.build_cost()

    # ------------------------------------------------------------------------------------------------------ cost grid
    def build_cost(self):
        D, R, cf = self.D, self.R, self.cfg; N = R.N
        jj, ii = np.mgrid[0:N, 0:N]
        self.X = (ii + 0.5) * C; self.Y = (jj + 0.5) * C
        green = R.poly(D['greens'] + D['others']); tee = R.poly(D['tees'])   # `others`: practice and other courses' greens
        bunk = R.poly([B for B in self.bunkers if area(B) < WASTE]); waste = R.poly([B for B in self.bunkers if area(B) >= WASTE])
        water = R.poly(self.water); fair = R.poly(D['fair']); woods = R.poly(D['woods'])
        foot = R.poly(self.foot)
        self.m_green, self.m_tee, self.m_bunk, self.m_water, self.m_fair, self.m_foot = green, tee, bunk, water, fair, foot
        src = R.lines(self.src, C) if self.src else np.zeros((N, N), bool)
        src1 = dilate(src, 1); src2 = dilate(src, 2)
        bridge = R.lines([b['p'] for b in self.bridges], 4.0) if self.bridges else np.zeros((N, N), bool)
        road = R.lines([r['p'] for r in self.roads], 6.0) if self.roads else np.zeros((N, N), bool)
        self.m_road_lines = road
        walls = R.lines(self.walls, C) if self.walls else np.zeros((N, N), bool)
        # heights resampled onto this grid
        H = D['H']; n = D['n']; gi = np.clip((self.X / D['cell']).astype(int), 0, n - 1); gj = np.clip((self.Y / D['cell']).astype(int), 0, n - 1)
        Hg = H[gj, gi]; gy, gx = np.gradient(Hg, C); slope = np.hypot(gx, gy)
        # distance to any line of play
        self.dLoP = dl = self.lop_distance()
        cost = np.ones((N, N))
        cost += np.where(fair, cf['fw'], 0)
        cost += np.where(woods, 0.4, 0)
        cost += 8.0 * np.clip(slope - 0.10, 0, 0.5)
        cost += cf['lop'] * np.clip(1 - dl / cf['lopR'], 0, 1) ** 2
        cost += np.where(walls, 60, 0)
        # trunks
        tm = np.zeros((N, N), bool)
        for (e, nn, r) in self.trees:
            i, j = int(e / C), int(nn / C)
            if 0 <= i < N and 0 <= j < N: tm[j, i] = True
        cost += np.where(tm, 40, 0) + np.where(dilate(tm, 1) & ~tm, 4, 0)
        # flower beds
        beds = [np.array(A['p'], float).reshape(-1, 2) for A in self.S.get('paint', []) if self._floral(A.get('colour', ''))]
        if beds: cost += np.where(R.poly(beds), 30, 0)
        # never across the front of a tee: the shot goes there (cross behind the tees instead)
        for h in range(len(self.holes)):
            g = self.hole_geo(h); L = g['L']; tf = float(np.max(g['talong'])); hw = float(np.max(np.abs(g['tlat']))) + 10
            x0, y0 = self.point_at(L, max(tf, 0), 0)
            r = 90; i0, i1 = max(0, int((x0 - r) / C)), min(N, int((x0 + r) / C) + 1); j0, j1 = max(0, int((y0 - r) / C)), min(N, int((y0 + r) / C) + 1)
            _, lat, al = line_frame(L, self.X[j0:j1, i0:i1], self.Y[j0:j1, i0:i1])
            front = (al > tf - 1) & (al < tf + 75) & (np.abs(lat) < hw)
            between = (al > float(np.min(g['talong'])) - 4) & (al <= tf - 1) & (np.abs(lat) < 6)   # the gaps between the tee boxes
            cost[j0:j1, i0:i1] += np.where(front, 40.0, 0) + np.where(between, 60.0, 0)
            # nor across the front of the green (the approach): go round the back
            gf = float(np.min(g['galong'])); gw = float(np.max(np.abs(g['glat']))) + 4
            x0, y0 = self.point_at(L, gf, 0)
            i0, i1 = max(0, int((x0 - r) / C)), min(N, int((x0 + r) / C) + 1); j0, j1 = max(0, int((y0 - r) / C)), min(N, int((y0 + r) / C) + 1)
            _, lat, al = line_frame(L, self.X[j0:j1, i0:i1], self.Y[j0:j1, i0:i1])
            cost[j0:j1, i0:i1] += np.where((al > gf - 45) & (al < gf + 3) & (np.abs(lat) < gw), 30.0, 0)
        # private drives and estate roads (not the public roads with a centre line): a route may run on them (the part on the
        # road is cut later, so the path joins the road) rather than beside them
        lanes = [r['p'] for r in self.roads if r.get('w', 7) < 9 and not r.get('line')]
        if lanes:
            lane = R.lines(lanes, 4.0); band = dilate(lane, 6) & ~dilate(lane, 1)
            cost = np.where(lane, cost * 0.6, np.where(band, cost + 2.0, cost))
        # the real paths pull the route onto them
        cost = np.where(src1, cost * cf['attract'], np.where(src2, cost * cf['attract2'], cost))
        # water: a fortune, except where a bridge or a real path crosses it
        dry = bridge | src1
        wet = water & ~dry
        cost = np.where(dilate(water, 1) & ~water & ~dry, cost + 20, cost)   # keep the path's edge off the shore
        cost = np.where(wet, 400.0, cost)
        # gate round 2 (R2-1): no path across a fairway (Augusta has none; carts cross the grass, not a path). A fairway costs
        # a fortune, real path or not, so a route goes round it and crosses one only where nothing else reaches.
        cost = np.where(fair, cost + cf['fwWall'], cost)
        # walls of the grid
        # room for the path's half-width too; a real path through a waste bunker (Grey Oaks, Sage Valley) is kept
        block = dilate(green, 3) | dilate(tee, 2) | (dilate(bunk, 2) & ~src1) | dilate(foot, 2)
        cost = np.where(bunk & src1, cost + 3, cost)
        cost = np.where(waste, cost + 12, cost)   # a waste area: crossed where it must be
        edge = np.zeros((N, N), bool); m = int(math.ceil(8 / C)); edge[:m, :] = edge[-m:, :] = edge[:, :m] = edge[:, -m:] = True
        self.block = block | edge
        cost = np.where(self.block, INF, cost)
        self.cost = cost
        self.reuse = np.zeros((N, N), bool)

    def dLoP_at(self, Xw, Yw):
        i = np.clip((Xw / C).astype(int), 0, self.R.N - 1); j = np.clip((Yw / C).astype(int), 0, self.R.N - 1)
        return self.dLoP[j, i]

    def lop_distance(self, reach=40.0):
        """distance (m) from every cell to the nearest line of play, exact within the lines' boxes plus `reach`"""
        N = self.R.N; dl = np.full((N, N), INF)
        for L in self.holes:
            xs, ys = L[0::2], L[1::2]
            i0, i1 = max(0, int((min(xs) - reach) / C)), min(N, int((max(xs) + reach) / C) + 1)
            j0, j1 = max(0, int((min(ys) - reach) / C)), min(N, int((max(ys) + reach) / C) + 1)
            if i1 <= i0 or j1 <= j0: continue
            d, _, _ = line_frame(L, self.X[j0:j1, i0:i1], self.Y[j0:j1, i0:i1])
            dl[j0:j1, i0:i1] = np.minimum(dl[j0:j1, i0:i1], d)
        return dl

    @staticmethod
    def _floral(hexc):
        try:
            r, g, b = (int(hexc[i:i + 2], 16) / 255 for i in (1, 3, 5))
        except Exception:
            return False
        mx, mn = max(r, g, b), min(r, g, b); l = (mx + mn) / 2; s = 0 if mx == mn else (mx - mn) / (1 - abs(2 * l - 1) + 1e-9)
        if mx == mn: h = 0
        elif mx == r: h = (60 * ((g - b) / (mx - mn)) + 360) % 360
        elif mx == g: h = 60 * ((b - r) / (mx - mn)) + 120
        else: h = 60 * ((r - g) / (mx - mn)) + 240
        return s > 0.45 and 0.3 < l < 0.85 and (h >= 280 or h <= 62)

    # -------------------------------------------------------------------------------------------------------- anchors
    def hole_geo(self, h):
        L = self.holes[h]; Lx = np.array(L[0::2]); Ly = np.array(L[1::2]); length = poly_len(L)
        g = self.D['greens'][h] if h < len(self.D['greens']) else None
        # the green: the outline holding the line's end, else the nearest
        gi = None
        for k, G in enumerate(self.D['greens']):
            if pip(L[-2], L[-1], G): gi = k; break
        if gi is None:
            gi = int(np.argmin([np.min(np.hypot(G[:, 0] - L[-2], G[:, 1] - L[-1])) for G in self.D['greens']]))
        G = self.D['greens'][gi]
        _, glat, galong = line_frame(L, G[:, 0], G[:, 1])
        # the tees: outlines near the start of the line, along it
        tees = []
        for T in self.D['tees']:
            cx, cy = T[:, 0].mean(), T[:, 1].mean()
            if math.hypot(cx - L[0], cy - L[1]) > 90: continue
            d, lat, al = line_frame(L, np.array([cx]), np.array([cy]))
            if abs(lat[0]) < 28 and -60 < al[0] < min(160, 0.45 * length): tees.append(T)
        if tees:
            TT = np.vstack(tees); _, tlat, talong = line_frame(L, TT[:, 0], TT[:, 1])
        else:
            tlat = np.array([-4.0, 4.0]); talong = np.array([-3.0, 3.0])
        return dict(L=L, len=length, G=G, glat=glat, galong=galong, tlat=tlat, talong=talong, tees=tees)

    def point_at(self, L, along, lat):
        """map-frame point at distance `along` down L, `lat` metres to the right"""
        acc = 0.0
        segs = [(L[i], L[i + 1], L[i + 2], L[i + 3]) for i in range(0, len(L) - 3, 2)]
        for k, (x0, y0, x1, y1) in enumerate(segs):
            sl = math.hypot(x1 - x0, y1 - y0) or 1e-9
            if along <= acc + sl or k == len(segs) - 1:
                u = (along - acc) / sl; ux, uy = (x1 - x0) / sl, (y1 - y0) / sl
                return x0 + ux * u * sl + uy * lat, y0 + uy * u * sl - ux * lat
            acc += sl

    def anchors(self, h, s):
        """(tee cells, green cells) for hole h on side s (+1 right, -1 left): the ring of free cells beside (or behind) the
        tees, and beside the back of (or behind) the green, where a route may start and end"""
        key = (h, s)
        if not hasattr(self, '_rings'): self._rings = {}
        if key in self._rings: return self._rings[key]
        g = self.hole_geo(h); L = g['L']; N = self.R.N
        tb = float(np.min(g['talong'])); tf = float(np.max(g['talong']))
        gb = float(np.max(g['galong'])); gf = float(np.min(g['galong']))

        def ring(polys, centre, dmin, dmax, pen):
            """free cells dmin..dmax m from the outlines, each with the extra cost pen(lat, along, d) of ending there"""
            r = dmax + 40; cx, cy = centre
            i0, i1 = max(0, int((cx - r) / C)), min(N, int((cx + r) / C) + 1); j0, j1 = max(0, int((cy - r) / C)), min(N, int((cy + r) / C) + 1)
            Xw, Yw = self.X[j0:j1, i0:i1], self.Y[j0:j1, i0:i1]
            d = np.full(Xw.shape, INF); inside = np.zeros(Xw.shape, bool)
            for P in polys:
                d = np.minimum(d, poly_edge_dist(Xw, Yw, P)); inside |= pip_many(Xw, Yw, P)
            _, lat, al = line_frame(L, Xw, Yw)
            free = (self.cost[j0:j1, i0:i1] < 50) & ~self.m_water[j0:j1, i0:i1] & ~inside
            m = free & (d >= dmin) & (d <= dmax)
            jj, ii = np.nonzero(m); P = pen(lat, al, d)
            return [(int(i + i0), int(j + j0), float(P[j, i])) for i, j in zip(ii, jj)]
        tees = g['tees'] or [np.array([[L[0] - 3, L[1] - 3], [L[0] + 3, L[1] - 3], [L[0] + 3, L[1] + 3], [L[0] - 3, L[1] + 3]])]
        tc = np.vstack(tees).mean(axis=0)
        T = ring(tees, tc, 3.0, 18.0, lambda lat, al, d: (d - 3) * 3 + np.where(al > tf + 3, 400, np.where(al < tb - 2, 40, np.where(lat * s > 1, 0, 250))))
        G = ring([g['G']], g['G'].mean(axis=0), 4.0, 24.0, lambda lat, al, d: (d - 4) * 3 + np.where(al > gb, 60, np.where(lat * s > -2, np.where(al >= gf + 0.3 * (gb - gf), 0, 30), 250)))
        self._rings[key] = (T or None, G or None)
        return self._rings[key]

    def snap(self, p, rmax=12):
        N = self.R.N; i0, j0 = int(p[0] / C), int(p[1] / C)
        best = None
        for r in range(0, rmax + 1):
            for dj in range(-r, r + 1):
                for di in range(-r, r + 1):
                    if max(abs(di), abs(dj)) != r: continue
                    i, j = i0 + di, j0 + dj
                    if 0 <= i < N and 0 <= j < N and self.cost[j, i] < 50 and not self.m_water[j, i]:
                        d = di * di + dj * dj
                        if best is None or d < best[0]: best = (d, i, j)
            if best: return (best[1], best[2])
        return None

    # ------------------------------------------------------------------------------------------------------ the search
    def search(self, a, b, extra=None, pad=90):
        """cheapest 8-connected cell path from cell a to cell b; extra(Xw, Yw) -> added cost in the window"""
        if not a or not b: return None, INF
        A = [a] if isinstance(a, tuple) else list(a); B = [b] if isinstance(b, tuple) else list(b)
        A = [c if len(c) == 3 else (c[0], c[1], 0.0) for c in A]; B = [c if len(c) == 3 else (c[0], c[1], 0.0) for c in B]
        N = self.R.N; p = int(pad / C)
        xs = [c[0] for c in A + B]; ys = [c[1] for c in A + B]
        i0, i1 = max(0, min(xs) - p), min(N, max(xs) + p + 1)
        j0, j1 = max(0, min(ys) - p), min(N, max(ys) + p + 1)
        W = self.cost[j0:j1, i0:i1].copy()
        if extra is not None: W = W + extra(self.X[j0:j1, i0:i1], self.Y[j0:j1, i0:i1])
        W = np.where(self.reuse[j0:j1, i0:i1], W * 0.3, W)
        nx, ny = i1 - i0, j1 - j0
        cw = W.ravel().tolist()
        tgt = {}
        for c in B: tgt[(c[1] - j0) * nx + (c[0] - i0)] = c[2]
        bx = sum(c[0] for c in B) / len(B) - i0; by = sum(c[1] for c in B) / len(B) - j0
        brad = max(math.hypot(c[0] - i0 - bx, c[1] - j0 - by) for c in B)
        hmin = 0.3 * min(self.cfg['attract'], 1.0) * C * 0.999
        NW = nx * ny; g = [INF] * NW; prev = [-1] * NW; done = bytearray(NW); hq = []
        for c in A:
            sa = (c[1] - j0) * nx + (c[0] - i0)
            if cw[sa] < INF and c[2] < g[sa]: g[sa] = c[2]; hq.append((c[2], sa))
        heapq.heapify(hq); sb = -1
        offs = [(-1, 0, 1.0), (1, 0, 1.0), (0, -1, 1.0), (0, 1, 1.0), (-1, -1, 1.4142), (1, -1, 1.4142), (-1, 1, 1.4142), (1, 1, 1.4142)]
        nb = [(dx + dy * nx, dx, dy, st * C * 0.5) for dx, dy, st in offs]
        hp = heapq.heappush; hpop = heapq.heappop; hyp = math.hypot
        while hq:
            f, u = hpop(hq)
            if u < 0: sb = -u - 1; break          # a finished route (its end's own cost added)
            if done[u]: continue
            if u in tgt: hp(hq, (g[u] + tgt[u], -u - 1))
            done[u] = 1; gu = g[u]; ux = u % nx; uy = u // nx; cu = cw[u]
            inner = 0 < ux < nx - 1 and 0 < uy < ny - 1
            for dv, dx, dy, st in nb:
                if not inner:
                    vx, vy = ux + dx, uy + dy
                    if vx < 0 or vy < 0 or vx >= nx or vy >= ny: continue
                v = u + dv
                if done[v]: continue
                cv = cw[v]
                if cv == INF: continue
                ng = gu + (cu + cv) * st
                if ng < g[v]:
                    g[v] = ng; prev[v] = u
                    hp(hq, (ng + hmin * max(0.0, hyp(v % nx - bx, v // nx - by) - brad), v))
        if sb < 0: return None, INF
        out = []; u = sb
        while u != -1: out.append((u % nx + i0, u // nx + j0)); u = prev[u]
        return out[::-1], g[sb] + tgt[sb]

    def side_extra(self, h, s):
        g = self.hole_geo(h); L = g['L']; length = g['len']; cf = self.cfg
        t0 = np.min(g['talong']) + 4; t1 = np.max(g['galong']) - 2

        def f(Xw, Yw):
            d, lat, al = line_frame(L, Xw, Yw)
            wrong = (lat * s < -3) & (al > t0) & (al < t1)
            far = np.clip(np.abs(lat) - 55, 0, None) * 0.15
            return np.where(wrong, cf['wrongSide'], 0) + far
        return f

    # -------------------------------------------------------------------------------------------------------- routing
    def own_routes(self):
        """the course's own routes: a list of (hole, kind, [(i, j), ...]) cell paths, plus anchors"""
        mode = self.cfg['mode']; nh = len(self.holes)
        if mode == 'little':
            return self.little_routes()
        A = {(h, s): self.anchors(h, s) for h in range(nh) for s in (1, -1)}
        far = lambda a, B: B is None or a is None or min(math.hypot(a[0] - c[0], a[1] - c[1]) for c in B) * C > self.cfg['maxTransfer']
        hp = {}
        for h in range(nh):
            for s in (1, -1):
                T, G = A[(h, s)]
                hp[(h, s)] = self.search(T, G, self.side_extra(h, s))
        xc = {}
        for h in range(nh - 1):
            for s in (1, -1):
                end = hp[(h, s)][0][-1] if hp[(h, s)][0] else None
                for s2 in (1, -1):
                    T2 = A[(h + 1, s2)][0]
                    if end is None or far(end, T2): xc[(h, s, s2)] = 0.0; continue
                    _, c = self.search(end, T2)
                    xc[(h, s, s2)] = c if c < INF else 0.0
        hc = {k: v[1] if v[1] < INF else 1e7 for k, v in hp.items()}
        # dynamic programme over sides
        best = {s: (hc[(0, s)], [s]) for s in (1, -1)}
        for h in range(1, nh):
            nbst = {}
            for s2 in (1, -1):
                cands = [(best[s][0] + xc[(h - 1, s, s2)] + hc[(h, s2)], best[s][1] + [s2]) for s in (1, -1)]
                nbst[s2] = min(cands, key=lambda c: (c[0], c[1]))
            best = nbst
        sides = min(best.values(), key=lambda c: (c[0], c[1]))[1]
        self.sides = sides
        routes = []; self.anchor_of = {}; start = None
        for h in range(nh):
            s = sides[h]; T, G = A[(h, s)]
            path, c = self.search(start or T, G, self.side_extra(h, s))
            if path and mode == 'links' and not self.on_real(path, 0.6):
                self.anchor_of[h] = (path[0], path[-1]); path = None; end = self.anchor_of[h][1]
            elif path:
                routes.append((h, 'hole', path)); self.mark(path); self.anchor_of[h] = (path[0], path[-1]); end = path[-1]
            else:
                self.anchor_of[h] = (None, None); end = None
            start = None
            if h + 1 < nh and end is not None:
                T2 = A[(h + 1, sides[h + 1])][0]
                if not far(end, T2):
                    p2, c2 = self.search(end, T2)
                    if p2 and c2 < 4000:
                        routes.append((h, 'walk', p2)); self.mark(p2); start = p2[-1]
        return routes

    def on_real(self, path, share):
        src = dilate(self.R.lines(self.src, C), 2) if self.src else None
        if src is None: return False
        k = sum(1 for i, j in path if src[j, i])
        return k >= share * len(path)

    def mark(self, path):
        m = np.zeros_like(self.reuse)
        for i, j in path: m[j, i] = True
        self.reuse |= dilate(m, 1)

    def little_routes(self):
        """the Little Course: a walking course; the drive does the work, with a short spur only to the tees and greens far
        from it (not to the public road)"""
        nh = len(self.holes); routes = []; self.anchor_of = {}; self.sides = [1] * nh
        drives = [r['p'] for r in self.roads if r.get('w', 7) < 9 and not r.get('line')]
        if not drives: return routes
        road = self.R.lines(drives, 4.0)
        ry, rx = np.nonzero(road)
        for h in range(nh):
            g = self.hole_geo(h)
            for which in (0,):      # tees only: a green is never far from the drive here
                P = np.vstack(g['tees']) if g['tees'] else g['G']
                cx, cy = P.mean(axis=0)
                d = float(np.min(np.hypot(rx * C + 1 - cx, ry * C + 1 - cy)))
                if d < 45: continue
                cells = []
                for s in (1, -1): cells += self.anchors(h, s)[which] or []
                k = np.hypot(rx * C + 1 - cx, ry * C + 1 - cy) < d + 25
                tgt = [(int(i), int(j)) for i, j in zip(rx[k], ry[k]) if self.cost[j, i] < INF]
                p, c = self.search([(a[0], a[1], a[2]) for a in cells], tgt, pad=30, extra=lambda Xw, Yw: 3 * np.clip(1 - self.dLoP_at(Xw, Yw) / 20, 0, 1) * 10)
                if p and len(p) * C < 120:
                    routes.append((h, 'spur', p)); self.mark(p)
        return routes


def area(P):
    x, y = P[:, 0], P[:, 1]
    return 0.5 * abs(float(np.dot(x, np.roll(y, 1)) - np.dot(y, np.roll(x, 1))))


def pip(x, y, P):
    """point in polygon (P: (k, 2) array)"""
    xs, ys = P[:, 0], P[:, 1]; xj, yj = np.roll(xs, 1), np.roll(ys, 1)
    c = ((ys > y) != (yj > y)) & (x < (xj - xs) * (y - ys) / (yj - ys + 1e-12) + xs)
    return bool(np.count_nonzero(c) % 2)


def pip_many(px, py, P):
    xs, ys = P[:, 0], P[:, 1]; xj, yj = np.roll(xs, 1), np.roll(ys, 1)
    inside = np.zeros(px.shape, bool)
    for k in range(len(xs)):
        c = ((ys[k] > py) != (yj[k] > py)) & (px < (xj[k] - xs[k]) * (py - ys[k]) / (yj[k] - ys[k] + 1e-12) + xs[k])
        inside ^= c
    return inside


def poly_edge_dist(px, py, P):
    d = np.full(px.shape, INF); Q = np.vstack([P, P[:1]])
    for k in range(len(P)):
        dd, _ = seg_dist(px, py, Q[k, 0], Q[k, 1], Q[k + 1, 0], Q[k + 1, 1]); d = np.minimum(d, dd)
    return d


# ------------------------------------------------------------------------------------------------------------ network
def build_network(routes, reuse_mask_shape):
    """lay the routes one after another; where a route runs on cells already used, it joins the network there.
    returns polylines of cells [(i, j), ...] whose ends may be junctions on other polylines"""
    used = {}            # cell -> (polyline index, vertex index)
    polys = []
    ends = {}            # end cell of a polyline -> polyline index (to continue it)

    def near_used(c):
        i, j = c
        if (i, j) in used: return used[(i, j)]
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                if (i + di, j + dj) in used: return used[(i + di, j + dj)]
        return None

    for h, kind, path in routes:
        k = 0; n = len(path)
        while k < n:
            # skip cells on the network
            if near_used(path[k]) is not None:
                k += 1; continue
            # a new run from k-1 (the junction) to the next used cell
            s = k
            while k < n and near_used(path[k]) is None: k += 1
            run = list(path[s:k])
            jA = path[s - 1] if s > 0 else None; jB = path[k] if k < n else None
            if jA is not None and len(run) < 3 and jB is not None: continue     # a wobble between two used cells
            if jA is not None:
                q = near_used(jA); run = [polys[q[0]][q[1]]] + run
            if jB is not None:
                q = near_used(jB); run = run + [polys[q[0]][q[1]]]
            if len(run) < 2: continue
            # continue a polyline that ends where this one starts
            pi = ends.pop(run[0], None)
            if pi is not None:
                base = len(polys[pi]) - 1; polys[pi].extend(run[1:])
                for m, c in enumerate(run[1:]): used.setdefault(c, (pi, base + 1 + m))
                ends[run[-1]] = pi
            else:
                polys.append(run); pi = len(polys) - 1
                for m, c in enumerate(run): used.setdefault(c, (pi, m))
                ends[run[-1]] = pi
    return polys


def rdp(P, eps):
    if len(P) < 3: return P
    P = np.asarray(P); keep = np.zeros(len(P), bool); keep[0] = keep[-1] = True; st = [(0, len(P) - 1)]
    while st:
        a, b = st.pop()
        if b <= a + 1: continue
        x0, y0 = P[a]; x1, y1 = P[b]
        d, _ = seg_dist(P[a + 1:b, 0], P[a + 1:b, 1], x0, y0, x1, y1)
        k = int(np.argmax(d))
        if d[k] > eps: keep[a + 1 + k] = True; st += [(a, a + 1 + k), (a + 1 + k, b)]
    return P[keep]


def moving_avg(P, w):
    P = np.asarray(P, float)
    if len(P) < 3 or w < 2: return P
    out = P.copy()
    for i in range(1, len(P) - 1):
        r = min(w, i, len(P) - 1 - i)
        out[i] = P[i - r:i + r + 1].mean(axis=0)
    return out


def fillet(P, R, step=2.0):
    """round each corner with an arc of radius up to R (one radius, or one per vertex; limited to half the neighbouring
    segments)"""
    P = np.asarray(P, float)
    if len(P) < 3: return P
    out = [P[0]]
    for i in range(1, len(P) - 1):
        Ri = R[i] if hasattr(R, '__len__') else R
        if Ri <= 0.05: out.append(P[i]); continue
        a, b, c = P[i - 1], P[i], P[i + 1]
        u = a - b; v = c - b; lu = np.linalg.norm(u); lv = np.linalg.norm(v)
        if lu < 1e-6 or lv < 1e-6: continue
        u /= lu; v /= lv; cosang = float(np.clip(np.dot(u, v), -1, 1)); ang = math.acos(cosang)   # interior angle
        turn = math.pi - ang
        if turn < 0.02: out.append(b); continue
        t = Ri * math.tan(turn / 2)
        t = min(t, 0.5 * lu if i > 1 else lu * 0.9, 0.5 * lv if i < len(P) - 2 else lv * 0.9)
        r = t / math.tan(turn / 2)
        p1 = b + u * t; p2 = b + v * t
        bis = u + v; bl = np.linalg.norm(bis)
        if bl < 1e-9: out.append(b); continue
        cen = b + bis / bl * (r / math.cos(turn / 2))
        a1 = math.atan2(p1[1] - cen[1], p1[0] - cen[0]); a2 = math.atan2(p2[1] - cen[1], p2[0] - cen[0])
        da = (a2 - a1 + math.pi) % (2 * math.pi) - math.pi
        k = max(1, int(abs(da) * r / step))
        for m in range(k + 1):
            aa = a1 + da * m / k; out.append(cen + r * np.array([math.cos(aa), math.sin(aa)]))
    out.append(P[-1])
    return np.array(out)


def densify(P, step):
    P = np.asarray(P, float); out = [P[0]]
    for i in range(1, len(P)):
        a, b = P[i - 1], P[i]; L = np.linalg.norm(b - a); k = max(1, int(math.ceil(L / step)))
        for m in range(1, k + 1): out.append(a + (b - a) * m / k)
    return np.array(out)


def min_radius(P, where=False, under=6.0):
    """the tightest turn of P (radius in m, measured over 3 m either side); with where, also the points tighter than `under`"""
    P = np.asarray(P, float)
    if len(P) < 3: return (INF, []) if where else INF
    D = densify(P, 1.0); best = INF; at = []
    for i in range(3, len(D) - 3, 1):
        a, b, c = D[i - 3], D[i], D[i + 3]
        A = np.linalg.norm(b - a); B = np.linalg.norm(c - b); Cc = np.linalg.norm(c - a)
        cr = abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
        if cr < 1e-6: continue
        r = A * B * Cc / (2 * cr); best = min(best, r)
        if r < under and (not at or math.hypot(at[-1][0] - b[0], at[-1][1] - b[1]) > 8): at.append([round(float(b[0]), 1), round(float(b[1]), 1), round(r, 1)])
    return (best, at) if where else best


# --------------------------------------------------------------------------------------------------------- finishing
class Finisher:
    def __init__(self, co):
        self.co = co; S = co.S
        self.w = (S.get('pathStyle') or {}).get('w', 2.4)
        hard = [(P, False) for P in co.D['greens'] + co.D['others'] + co.D['tees'] + co.foot] + [(P, True) for P in co.bunkers if area(P) < WASTE]
        self.hard = [(P, P[:, 0].min(), P[:, 0].max(), P[:, 1].min(), P[:, 1].max(), sand) for P, sand in hard if len(P) >= 3]
        self.wet = [(P, P[:, 0].min(), P[:, 0].max(), P[:, 1].min(), P[:, 1].max()) for P in co.water if len(P) >= 3]
        self.okwet = dilate(co.R.lines([b['p'] for b in co.bridges], 4.0), 1) if co.bridges else None
        self.srcw = dilate(co.R.lines(co.src, C), 2) if co.src else None

    def bad(self, P):
        """indices of samples of polyline P whose path edge touches a green, tee, bunker, building or open water"""
        D = densify(P, 0.6); px, py = D[:, 0], D[:, 1]; cl = self.w / 2 + 0.25
        x0, x1, y0, y1 = px.min() - 6, px.max() + 6, py.min() - 6, py.max() + 6
        badm = np.zeros(len(D), bool); wetm = np.zeros(len(D), bool)
        ci = np.clip((px / C).astype(int), 0, self.co.R.N - 1); cj = np.clip((py / C).astype(int), 0, self.co.R.N - 1)
        onreal = self.srcw[cj, ci] if self.srcw is not None else np.zeros(len(D), bool)
        for Q, a, b, c, d, sand in self.hard:
            if b < x0 or a > x1 or d < y0 or c > y1: continue
            m = pip_many(px, py, Q) | (poly_edge_dist(px, py, Q) < cl)
            badm |= (m & ~onreal) if sand else m
        for Q, a, b, c, d in self.wet:
            if b < x0 or a > x1 or d < y0 or c > y1: continue
            inw = pip_many(px, py, Q)
            if inw.any():
                ci = np.clip((px / C).astype(int), 0, self.co.R.N - 1); cj = np.clip((py / C).astype(int), 0, self.co.R.N - 1)
                ok = np.zeros(len(D), bool)
                if self.okwet is not None: ok |= self.okwet[cj, ci]
                if self.srcw is not None: ok |= self.srcw[cj, ci]
                wetm |= inw & ~ok
        self.last_bad = D[badm | wetm]; self.last_wet = D[wetm & ~badm]; self.last_hard = int(badm.sum())
        return int((badm | wetm).sum())

    def smooth(self, cells):
        """moving average, simplify, round the corners; where the result would touch something, round those corners less
        and, failing that, follow the cells more closely there"""
        P = np.array([((i + 0.5) * C, (j + 0.5) * C) for i, j in cells])
        Rmax = self.co.cfg['fillet']
        V = rdp(moving_avg(P, 4), 1.2)
        raw = rdp(P, 0.3)
        best = None
        for it in range(14):
            radii = getattr(self, '_radii', None)
            if radii is None or len(radii) != len(V): radii = np.full(len(V), Rmax)
            Q = rdp(fillet(V, radii), 0.08)
            b = self.bad(Q)
            if best is None or b < best[0]: best = (b, Q, it, self.last_bad, self.last_hard, self.last_wet)
            if b == 0: break
            # the segments of V nearest the bad samples: round their corners less, then follow the cells along them
            segs = set()
            for x, y in self.last_bad:
                d, _ = seg_dist(x, y, V[:-1, 0], V[:-1, 1], V[1:, 0], V[1:, 1]); segs.add(int(np.argmin(d)))
            refine = []
            for k in sorted(segs):
                if max(radii[k], radii[k + 1]) > 1.0:
                    radii[k] *= 0.4; radii[k + 1] *= 0.4
                else:
                    refine.append(k)
            if refine:
                keep = []
                for k in range(len(V)):
                    keep.append((V[k], radii[k]))
                    if k in refine:
                        a, b2 = V[k], V[k + 1]
                        ia = int(np.argmin(np.hypot(raw[:, 0] - a[0], raw[:, 1] - a[1])))
                        ib = int(np.argmin(np.hypot(raw[:, 0] - b2[0], raw[:, 1] - b2[1])))
                        mid = raw[ia + 1:ib] if ia < ib else raw[ib + 1:ia][::-1]
                        if len(mid) == 0:   # the cells themselves
                            Pa = int(np.argmin(np.hypot(P[:, 0] - a[0], P[:, 1] - a[1]))); Pb = int(np.argmin(np.hypot(P[:, 0] - b2[0], P[:, 1] - b2[1])))
                            mid = P[Pa + 1:Pb] if Pa < Pb else P[Pb + 1:Pa][::-1]
                        for q in mid: keep.append((q, 0.0))
                V = np.array([q for q, r in keep]); radii = np.array([r for q, r in keep])
            self._radii = radii
        self._radii = None
        self.bad_pts = best[3]; self.wet_pts = best[5]
        return best[1], best[4], best[2]

    def cut_roads(self, P):
        """split polyline P where it runs on a road"""
        roads = self.co.roads
        if not roads: return [P]
        D = densify(P, 1.0); on = np.zeros(len(D), bool)
        for r in roads:
            p = r['p']; half = r.get('w', 7) / 2 - 0.3
            xs, ys = np.array(p[0::2]), np.array(p[1::2])
            if D[:, 0].max() < xs.min() - 20 or D[:, 0].min() > xs.max() + 20 or D[:, 1].max() < ys.min() - 20 or D[:, 1].min() > ys.max() + 20: continue
            for i in range(len(xs) - 1):
                d, _ = seg_dist(D[:, 0], D[:, 1], xs[i], ys[i], xs[i + 1], ys[i + 1]); on |= d < half
        if not on.any(): return [P]
        out = []; cur = []
        for k in range(len(D)):
            if on[k]:
                if cur: cur.append(D[k]); out.append(np.array(cur)); cur = []
            else:
                if not cur and k > 0: cur.append(D[k - 1])
                cur.append(D[k])
        if cur: out.append(np.array(cur))
        return [rdp(Q, 0.08) for Q in out if poly_len(Q.ravel().tolist()) >= 8]

    def cut_fairways(self, P, minrun=3.0, pad=1.5):
        """gate round 2 (R2-1): split polyline P where it runs across a fairway (a run of 3 m or more, plus 1.5 m each side for
        the path's edge), so a crossing the cost grid could not avoid becomes a gap: carts cross the grass, no path is drawn"""
        D = densify(P, 0.5); px, py = D[:, 0], D[:, 1]; on = np.zeros(len(D), bool)
        for F in self.co.D['fair']:
            if len(F) < 3: continue
            if px.max() < F[:, 0].min() or px.min() > F[:, 0].max() or py.max() < F[:, 1].min() or py.min() > F[:, 1].max(): continue
            on |= pip_many(px, py, F)
        if not on.any(): return [P]
        cut = np.zeros(len(D), bool); k = 0; padn = int(round(pad / 0.5)); runn = int(round(minrun / 0.5))
        while k < len(D):
            if on[k]:
                j = k
                while j + 1 < len(D) and on[j + 1]: j += 1
                if j - k + 1 >= runn: cut[max(0, k - padn):min(len(D), j + 1 + padn)] = True
                k = j + 1
            else: k += 1
        if not cut.any(): return [P]
        out = []; cur = []
        for k in range(len(D)):
            if cut[k]:
                if len(cur) >= 2: out.append(np.array(cur))
                cur = []
            else: cur.append(D[k])
        if len(cur) >= 2: out.append(np.array(cur))
        return [rdp(Q, 0.08) for Q in out if poly_len(Q.ravel().tolist()) >= 8]


def to_flat(P):
    return [round(float(v), 1) for xy in P for v in xy]


# -------------------------------------------------------------------------------------------------------- the course
def compute_own(key, verbose=True):
    co = Course(key)
    routes = co.own_routes()
    polys = build_network(routes, None)
    fin = Finisher(co)
    out = []; stats = dict(bad=0, minR=INF, smoothLevels=[], badPts=[], kinks=[])
    for cells in polys:
        if len(cells) < 2: continue
        Q, b, w = fin.smooth(cells); stats['bad'] += b; stats['smoothLevels'].append(w)
        stats['badPts'] += [[round(float(x), 1), round(float(y), 1)] for x, y in fin.bad_pts[::3]]
        stats['wet'] = stats.get('wet', 0) + len(fin.wet_pts) * 0.6
        if len(fin.wet_pts): stats.setdefault('wetAt', []).append([round(float(v), 1) for v in fin.wet_pts.mean(axis=0)])
        for R in [F for Q2 in fin.cut_roads(Q) for F in fin.cut_fairways(Q2)]:
            if poly_len(R.ravel().tolist()) < 8: continue
            out.append(R); r, at = min_radius(R, True); stats['minR'] = min(stats['minR'], r); stats['kinks'] += at
    return co, routes, out, stats


def utm_shift(a, b):
    """offset to add to course a's map frame to get course b's, or None if they don't share a UTM zone"""
    ga, gb = a.S['geo'], b.S['geo']
    if ga['zone'] != gb['zone'] or ga.get('south') != gb.get('south'): return None
    return ga['e0'] - gb['e0'], ga['n0'] - gb['n0']


def sister_paths(co, own, sisters):
    """the sister courses' own paths, moved into this course's frame, where they keep away from this course's holes"""
    out = []
    ownD = np.vstack([densify(P, 2.0) for P in own]) if own else np.zeros((0, 2))
    for sk, (sco, spaths) in sisters.items():
        sh = utm_shift(sco, co)
        if sh is None: continue
        for P in spaths:
            Q = np.asarray(P) + np.array(sh)
            D = densify(Q, 1.5); px, py = D[:, 0], D[:, 1]
            ok = (px > 6) & (py > 6) & (px < co.size - 6) & (py < co.size - 6)
            dl = np.full(len(D), INF)
            for L in co.holes:
                d, _, _ = line_frame(L, px, py); dl = np.minimum(dl, d)
            ok &= dl > co.cfg.get('sisterHole', 32)
            gap = co.cfg.get('sisterGap', 6)
            if len(ownD):
                for k in range(0, len(D)):
                    if ok[k] and np.min(np.hypot(ownD[:, 0] - px[k], ownD[:, 1] - py[k])) < gap: ok[k] = False
            cur = []
            for k in range(len(D)):
                if ok[k]: cur.append(D[k])
                else:
                    if len(cur) >= 2: out.append(np.array(cur))
                    cur = []
            if len(cur) >= 2: out.append(np.array(cur))
    return [rdp(Q, 0.08) for Q in out if poly_len(Q.ravel().tolist()) >= 80]


def place_carts(co, paths):
    n = co.cfg['carts']
    if n <= 0 or not paths: return []
    w = (co.S.get('pathStyle') or {}).get('w', 2.4); off = w / 2 + 0.75
    D = []; T = []
    for P in paths:
        Q = densify(P, 1.0)
        for k in range(len(Q)):
            a = Q[max(0, k - 2)]; b = Q[min(len(Q) - 1, k + 2)]; t = b - a; l = np.linalg.norm(t)
            D.append(Q[k]); T.append(t / l if l > 1e-6 else np.array([0.0, 1.0]))
    D = np.array(D); T = np.array(T)
    hard = co.D['greens'] + co.D['others'] + co.D['tees'] + co.bunkers + co.foot + co.D['fair'] + co.water
    hardB = [(P, P[:, 0].min() - 3, P[:, 0].max() + 3, P[:, 1].min() - 3, P[:, 1].max() + 3) for P in hard if len(P) >= 3]
    carts = []

    def ok(x, y, h):
        for P, a, b, c, d in hardB:
            if a <= x <= b and c <= y <= d:
                if pip(x, y, P) or poly_edge_dist(np.array([x]), np.array([y]), P)[0] < 1.6: return False
        g = co.hole_geo(h); dd, lat, al = line_frame(g['L'], np.array([x]), np.array([y]))
        if co.dLoP[min(co.R.N - 1, int(y / C)), min(co.R.N - 1, int(x / C))] < 10: return False
        if 150 < al[0] < g['len'] - 60 and dd[0] < 14: return False
        for c in carts:
            if math.hypot(c[0] - x, c[1] - y) < 2.6: return False
        return True

    def put(h, p, count):
        if p is None: return
        x, y = (p[0] + 0.5) * C, (p[1] + 0.5) * C
        d = np.hypot(D[:, 0] - x, D[:, 1] - y); order = np.argsort(d, kind='stable')
        L = co.holes[h]
        placed = 0
        for k in order[:200]:
            if d[k] > 25: break
            q = D[k]; t = T[k]; nrm = np.array([t[1], -t[0]])
            # the side away from the line of play
            s1 = q + nrm * off; s2 = q - nrm * off
            d1, _, _ = line_frame(L, np.array([s1[0]]), np.array([s1[1]])); d2, _, _ = line_frame(L, np.array([s2[0]]), np.array([s2[1]]))
            for side in ((s1, s2) if d1[0] >= d2[0] else (s2, s1)):
                if ok(side[0], side[1], h):
                    hd = (math.degrees(math.atan2(t[0], t[1])) + 360) % 360
                    carts.append([round(float(side[0]), 1), round(float(side[1]), 1), int(round(hd)) % 360]); placed += 1
                    break
            if placed >= count: return

    for h in range(len(co.holes)):
        ta, ga = co.anchor_of.get(h, (None, None))
        if ta is None and ga is None:
            continue
        if n == 1:
            put(h, ta if ta is not None else ga, 1)
        else:
            put(h, ta, 2 if n >= 3 else 1); put(h, ga, 1)
    return carts


def process(keys, write=True, jobs=1, verbose=True):
    need = set(keys)
    for k in keys:
        for s in SISTERS.get(k, []): need.add(s)
    need = [k for k in COURSES if k in need]
    own = {}
    if jobs > 1 and len(need) > 1:
        from multiprocessing import Pool
        with Pool(jobs) as pool:
            res = pool.map(_own_job, need)
        for k, r in zip(need, res): own[k] = r
    else:
        for k in need: own[k] = _own_job(k)
    report = {}
    for k in keys:
        co = Course(k); co.anchor_of = {int(h): tuple(tuple(a) if a else None for a in v) for h, v in own[k]['anchors'].items()}
        mine = [np.array(P) for P in own[k]['paths']]
        sis = {s: (Course(s), own[s]['paths']) for s in SISTERS.get(k, [])}
        extra = sister_paths(co, mine, sis)
        allp = mine + extra
        carts = place_carts(co, mine)
        flat = [to_flat(P) for P in allp if len(P) >= 2]
        before = co.S.get('paths') or []
        report[k] = dict(before_polys=len(before), before_pts=sum(len(p) // 2 for p in before),
                         before_len=round(sum(poly_len(p) for p in before)), after_polys=len(flat),
                         after_pts=sum(len(p) // 2 for p in flat), after_len=round(sum(poly_len(p) for p in flat)),
                         own_polys=len(mine), sister_polys=len(extra), carts_before=len(co.S.get('carts') or []),
                         carts_after=len(carts), bad=own[k]['stats']['bad'], minR=own[k]['stats']['minR'], kinks=len(own[k]['stats']['kinks']), wet_m=own[k]['stats']['wet'], wetAt=own[k]['stats']['wetAt'],
                         sides=own[k]['sides'])
        if verbose: print(k, json.dumps(report[k]))
        if OUT_DIR:
            os.makedirs(OUT_DIR, exist_ok=True)
            json.dump({'key': k, 'paths': flat, 'carts': carts, 'own': len(mine), 'report': report[k],
                       'anchors': own[k]['anchors'], 'sides': own[k]['sides'], 'badPts': own[k]['stats']['badPts'], 'kinks': own[k]['stats']['kinks']}, open(os.path.join(OUT_DIR, k + '.json'), 'w'))
        if write:
            body = replace_fields(co.body, co.spans, co.close, {'paths': flat, 'carts': carts})
            chk = json.loads(body)
            assert chk['paths'] == flat and chk['carts'] == carts and all(chk[k] == co.S[k] for k in co.S if k not in ('paths', 'carts'))
            text = co.pre + body + co.post
            open(scenery_file(k), 'w', encoding='utf-8').write(text)
    return report


def _own_job(k):
    co, routes, paths, stats = compute_own(k)
    anchors = {h: [list(a) if a else None for a in v] for h, v in co.anchor_of.items()}
    return dict(paths=[P.tolist() for P in paths], anchors=anchors, stats=dict(bad=stats['bad'], minR=round(stats['minR'], 1) if stats['minR'] < INF else None, badPts=stats['badPts'], kinks=stats['kinks'], wet=round(stats.get('wet', 0)), wetAt=stats.get('wetAt', [])),
                sides=getattr(co, 'sides', []), routes=[(h, kind, len(p)) for h, kind, p in routes])


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args: print(__doc__); sys.exit(1)
    keys = COURSES if args[0] == 'all' else args[0].split(',')
    jobs = 1
    for a in sys.argv[1:]:
        if a.startswith('--jobs'): jobs = int(a.split('=')[1]) if '=' in a else 4
    for a in sys.argv[1:]:
        if a.startswith('--out='): OUT_DIR = a.split('=', 1)[1]
    rep = process(keys, write='--check' not in sys.argv, jobs=jobs)
    if '--json' in sys.argv: print(json.dumps(rep))
