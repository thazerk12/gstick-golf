#!/usr/bin/env python3
"""Round 33: Taylor's Mark it batch 1 (Dec 28) applied to The Little Course and Franklin Bridge's scenery files.

Writes only these keys of scenery/<key>.js: `terrain` (ground reshaping, see scenery/FORMAT.md), `holeEdits` (trees, bunkers,
ponds), `structures` (Little Course 2's broken building) and `paint` (the grey pad left of Little Course 6). Every number here comes
from a Mark it note's spot (map metres) or the course data; see round-33/REPORT and FEEDBACK F-047. Rerunnable: it rebuilds these
edits from the file as it was on main (git show main:scenery/<key>.js), so running it twice changes nothing.
  python3 tools/r33_marks.py            # both courses
  python3 tools/r33_marks.py --check    # print what would change
"""
import json, math, os, re, subprocess, sys, random
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def load_js(path_or_text, text=False):
    t = path_or_text if text else open(path_or_text, encoding='utf-8').read()
    a = t.index('const d = ') + len('const d = '); b = t.index(';\n  if (typeof module')
    return t, a, b, json.loads(t[a:b])

def set_key(t, key, value):
    """replace (or add, before the object's closing brace) one top-level key's value in the file text; other bytes untouched"""
    a = t.index('const d = ') + len('const d = '); b = t.index(';\n  if (typeof module')
    body = t[a:b]; dec = json.JSONDecoder(); i = 1; depth_key = None
    # walk the top-level keys
    while i < len(body) - 1:
        if body[i] in ', \n': i += 1; continue
        k, j = dec.raw_decode(body, i); assert body[j] == ':'
        v, e = dec.raw_decode(body, j + 1)
        if k == key:
            new = body[:j + 1] + json.dumps(value, separators=(',', ':'), ensure_ascii=False) + body[e:]
            return t[:a] + new + t[b:]
        i = e
    new = body[:-1] + ',' + json.dumps(key) + ':' + json.dumps(value, separators=(',', ':'), ensure_ascii=False) + '}'
    return t[:a] + new + t[b:]

def main_text(key):
    return subprocess.run(['git', 'show', 'main:scenery/%s.js' % key], cwd=REPO, capture_output=True, text=True, check=True).stdout

def course(key):
    """the course's data in metres (node helper: decodes trees)"""
    js = r'''
global.window=global;const d=require(process.argv[1]);const b=(s)=>new Uint8Array(Buffer.from(s,'base64'));
const t16=new Uint16Array(b(d.trees).buffer.slice(0)),tb=b(d.treeBase),trees=[];
for(let i=0;i<tb.length;i++){const k=t16[i*3+2];trees.push([t16[i*3]/10,t16[i*3+1]/10,(k&255)/5,(k>>8)/10,tb[i]/5]);}
const P=(a)=>a.map(v=>v/10);
console.log(JSON.stringify({holes:d.holes,greens:d.greens.map(P),fair:d.fair.map(P),tees:d.tees.map(P),bunkers:d.bunkers.map(P),water:d.water.map(w=>P(w.p)),others:d.others.map(P),trees}));'''
    out = subprocess.run(['node', '-e', js, os.path.join(REPO, 'courses', key + '.js')], capture_output=True, text=True, check=True).stdout
    return json.loads(out)

# ---------- geometry ----------
def seg_d(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay; l2 = dx * dx + dy * dy or 1
    t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / l2)); return math.hypot(px - ax - t * dx, py - ay - t * dy)
def line_d(p, L):
    return min(seg_d(p[0], p[1], L[i], L[i + 1], L[i + 2], L[i + 3]) for i in range(0, len(L) - 2, 2))
def inside(p, P):
    x, y = p; c = False; n = len(P) // 2
    for i in range(n):
        ax, ay, bx, by = P[2 * i], P[2 * i + 1], P[2 * ((i + 1) % n)], P[2 * ((i + 1) % n) + 1]
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax: c = not c
    return c
def poly_d(p, P):   # signed: negative inside
    d = min(seg_d(p[0], p[1], P[i], P[i + 1], P[(i + 2) % len(P)], P[(i + 3) % len(P)]) for i in range(0, len(P), 2))
    return -d if inside(p, P) else d
def along(L, s):
    """point, unit direction and left normal at distance s along a polyline"""
    acc = 0
    for i in range(0, len(L) - 2, 2):
        ax, ay, bx, by = L[i:i + 4]; l = math.hypot(bx - ax, by - ay)
        if acc + l >= s or i == len(L) - 4:
            t = (s - acc) / (l or 1); dx, dy = (bx - ax) / l, (by - ay) / l
            return (ax + dx * l * t, ay + dy * l * t), (dx, dy), (-dy, dx)
        acc += l
def length(L): return sum(math.hypot(L[i + 2] - L[i], L[i + 3] - L[i + 1]) for i in range(0, len(L) - 2, 2))

def tree_line(D, S, hole, s0, s1, off, side, step, h, r, base_k, seed, avoid_holes=(), clear=None, keep=(), road_gap=2.5, hole_gap=14):
    """trees along one side of a hole's line of play (side +1 left, -1 right, as the player sees it), off = (lo, hi) m from the
    line, every `step` m, kept clear of greens, tees, bunkers, water, fairways, roads, cart paths, buildings, other holes and
    existing crowns"""
    rnd = random.Random(seed); L = D['holes'][hole - 1]['line']; out = []
    roads = [s for s in S.get('structures', []) if s['kind'] == 'road']
    paths = S.get('paths', [])
    existing = [t[:4] for t in D['trees']] + [t[:4] for k in keep for t in k]
    s = s0
    while s <= s1:
        (px, py), _, (nx, ny) = along(L, s)
        o = rnd.uniform(*off); hh = rnd.uniform(*h); rr = rnd.uniform(*r)
        q = (px + nx * side * o + rnd.uniform(-1.5, 1.5), py + ny * side * o + rnd.uniform(-1.5, 1.5))
        ok = all(poly_d(q, g) > 7 for g in D['greens']) and all(poly_d(q, g) > 3 for g in D['tees']) \
            and all(poly_d(q, g) > 3 for g in D['bunkers']) and all(poly_d(q, g) > 2 for g in D['water']) \
            and all(poly_d(q, g) > 1.5 for g in D['fair']) and all(poly_d(q, g) > 5 for g in D['others']) \
            and all(line_d(q, R['p']) > R.get('w', 6) / 2 + road_gap for R in roads) and all(line_d(q, P) > 3 for P in paths if len(P) >= 4) \
            and all(line_d(q, D['holes'][k - 1]['line']) > hole_gap for k in avoid_holes) \
            and all(math.hypot(q[0] - t[0], q[1] - t[1]) > 0.75 * (rr + t[3]) for t in existing + out) \
            and (clear is None or clear(q))
        if ok: out.append([round(q[0], 1), round(q[1], 1), round(hh, 1), round(rr, 1), round(hh * base_k, 1)])
        s += step
    return out

def offset_line(L, s0, s1, off, side, step=5):
    pts = []
    s = s0
    while s <= s1 + 1e-6:
        (px, py), _, (nx, ny) = along(L, s); pts += [round(px + nx * side * off, 1), round(py + ny * side * off, 1)]; s += step
    return pts

# ---------- The Little Course ----------
def little():
    key = 'little-course'; D = course(key); t = main_text(key); _, _, _, S0 = load_js(t, True)
    # the new cart paths (this round's tool) are what the file on this branch holds: trees keep clear of them
    _, _, _, Scur = load_js(os.path.join(REPO, 'scenery', key + '.js'))
    S = dict(S0); S['paths'] = Scur.get('paths', [])
    H = lambda n: D['holes'][n - 1]['line']
    tee = lambda n: H(n)[0:2]; grn = lambda n: H(n)[-2:]
    pt = lambda n, s: [round(v, 1) for v in along(H(n), s)[0]]
    # The 2018 lidar under the Little Course predates the course, and the holes sit close together (holes 2 and 7 share a tee, hole 2
    # passes 11 m from the 3rd and 5th tees), so each change is a ramp along the back part of its own hole only, narrow (flat 8 m
    # either side of the line, easing out over 12 m) so neighbouring tees and greens keep their survey heights
    terrain = []
    POND7 = [503.5, 373.0, 499.0, 374.2, 494.5, 375.6, 490.0, 376.8, 486.0, 378.3, 482.0, 379.7, 479.4, 381.3, 478.6, 383.1, 479.6, 384.7,
             481.8, 385.4, 484.0, 384.9, 486.2, 383.3, 488.0, 381.0, 490.0, 380.3, 492.5, 380.2, 495.2, 380.5, 497.6, 381.3, 500.0, 381.0,
             502.6, 379.4, 504.2, 376.8]
    G = lambda n: D['greens'][n - 1]
    share_tee = {2: (7,), 7: (2,)}
    def hole_slope(n, s0, dh, note, extra_keep=(), fall=9, also=()):
        """a ramp along hole n's own line from s0 m (no change) to its green (dh), and the green on a plateau at dh, in one group so
        they don't add up; every other green (and its 6 m surround) is kept as the survey has it"""
        keep = [g for i, g in enumerate(D['greens']) if i != n - 1] + D['others'] + D['water'] + [t for t in D['tees'] if line_d((t[0], t[1]), H(n)[:4]) > 15] + list(extra_keep); greens_k = list(keep)
        # and every other hole's line of play (a 10 m strip down it), past its first 25 m where tees are shared
        for k in range(1, len(D['holes']) + 1):
            if k == n or k in share_tee.get(n, ()): continue
            Lk = D['holes'][k - 1]['line']; Lt = length(Lk); left, right = [], []
            s_ = 0
            while s_ <= Lt:
                (px, py), _, (nx, ny) = along(Lk, s_); left += [round(px + nx * 5, 1), round(py + ny * 5, 1)]; right = [round(px - nx * 5, 1), round(py - ny * 5, 1)] + right; s_ += 6
            keep.append(left + right)
            # and the ground the golfer and the camera stand on at that hole's tee: 20 m behind it to 8 m in front, 8 m either side
            # (Little Course 5's tee sits 6 m off hole 2's line: hole 2's ramp had put a 2 m bank behind it that hid the ball)
            (tx, ty), (ux, uy), (vx, vy) = along(Lk, 0)
            keep.append([v for a_, b_ in ((-20, -8), (8, -8), (8, 8), (-20, 8)) for v in (round(tx + ux * a_ + vx * b_, 1), round(ty + uy * a_ + vy * b_, 1))])
            if min(line_d((G(n)[i], G(n)[i + 1]), Lk) for i in range(0, len(G(n)), 2)) > 8 and not any(inside((Lk[i], Lk[i + 1]), G(n)) for i in range(0, len(Lk), 2)):
                greens_k.append(left + right)   # a line that doesn't cross this green: its plateau eases out round it too
        (fx, fy) = min(((G(n)[i], G(n)[i + 1]) for i in range(0, len(G(n)), 2)), key=lambda q: math.hypot(q[0] - tee(n)[0], q[1] - tee(n)[1]))
        terrain.append({'note': note, 'group': n, 'p': pt(n, s0) + [round(fx, 1), round(fy, 1)], 'dh': 0, 'dh1': dh, 'w': 16, 'fall': max(12, fall), 'keep': keep})
        terrain.append({'note': note + ' (green)', 'group': n, 'poly': G(n), 'dh': dh, 'w': 5, 'fall': fall, 'keep': greens_k})
        for P in also: terrain.append({'note': note + ' (beside the green)', 'group': n, 'poly': P, 'dh': dh, 'w': 4, 'fall': fall, 'keep': greens_k})
    # #1 hole 2 "should be slightly uphill from tee box to green" (survey: 3.8 m down): hole 2's green end raised 4.8 m (1 m up).
    # #16 hole 7 "should be downhill" (survey: 1.3 m down): hole 7's green lowered 1 m (2.3 m down). The two share a tee, hole 7
    # plays over the 6th green and its new pond sits between its green and a practice green, so neither moves more than that
    hole_slope(2, 55, 4.8, 'Mark it 1: Little Course 2 slightly uphill', fall=22)
    hole_slope(7, 100, -1.0, 'Mark it 16: Little Course 7 downhill', fall=9, also=[POND7])
    # #2 hole 3 "should also be slightly uphill": already 3.2 m up in the survey; 1.5 m more at the green so it reads from the tee
    hole_slope(3, 50, 1.5, 'Mark it 2: Little Course 3 slightly uphill')
    # #4 hole 5 "is slightly uphill": flat in the survey (0.3 m down); the green end raised 1.8 m
    hole_slope(5, 40, 1.8, 'Mark it 4: Little Course 5 slightly uphill')
    he = json.loads(json.dumps(S0.get('holeEdits', {})))
    # #3 hole 4 "a tree that hangs high in front of bunker. Still an accessible shot": round 20 placed it (339.8, 484.5) but the
    # engine's clear-the-tee rule removed it on this 74 m hole (fixed in engine.js); its crown now starts 6.5 m up
    for T in he['4']['addTrees']:
        if abs(T[0] - 339.8) < 0.5 and abs(T[1] - 484.5) < 0.5: T[4] = 6.5
    # #5 hole 5 "denser trees here lining the left side" and #14 "a few more trees running up right side of this fairway"
    he.setdefault('5', {})
    he['5']['addTrees'] = tree_line(D, S, 5, 22, 105, (9, 14), +1, 6.5, (11, 15), (3.4, 4.4), 0.24, 51, avoid_holes=(3, 6), road_gap=1.5) + \
        tree_line(D, S, 5, 35, 100, (14, 19), -1, 11, (11, 16), (3.8, 5.0), 0.24, 52, avoid_holes=(6,))
    # #6, #7 hole 7 "The pond should be where this marker is" / "Pond should also extend to here": a pond left of the 7th green,
    # between its fringe and the two bunkers by it, from the first mark to the second (its own level, a grass strip from the
    # big pond east)
    he.setdefault('7', {})
    he['7']['addWater'] = [{'p': POND7}]
    # #8 hole 8 "Trees should be dense here running up the entire left side of fairway and ending a bit before the green": a
    # dense line on the left, from near the tee to about 35 m short of the green, stopped where hole 2 crosses it
    he.setdefault('8', {})
    he['8']['addTrees'] = tree_line(D, S, 8, 20, length(H(8)) - 35, (11, 18), +1, 6, (12, 17), (3.6, 5.0), 0.24, 81, avoid_holes=(2, 7, 1), road_gap=1.5, hole_gap=12)
    # #9 hole 8 "There should be a bunker near here": a bunker 10 m short of the green front, on the line, laid across it
    (cx, cy), (dx, dy), (nx, ny) = along(H(8), 126.5)
    bk = []
    for k in range(16):
        a = 2 * math.pi * k / 16; u = 5.2 * math.cos(a) * (1 + 0.08 * math.sin(2 * a)); v = 2.6 * math.sin(a) * (1 + 0.15 * math.cos(a))
        bk += [round(cx + nx * u + dx * v, 1), round(cy + ny * u + dy * v, 1)]
    he['8']['addBunkers'] = [bk]
    # #15 hole 6 "Why is there concrete to the left": the grey pad by the drive left of the 6th green (no cart path there now)
    paint = [P for P in S0.get('paint', []) if not (P.get('colour') == '#6e7073' and abs(P['p'][0] - 408) < 2 and abs(P['p'][1] - 330) < 2)]
    # #13 hole 2 "The building back here looks messed up": two buildings drawn in the same place 520 m behind the 2nd green (a
    # hand-drawn brick wing inside the real outline): one building, the real outline, in the brick and slate of the research
    st = []
    for s in S0['structures']:
        if s['kind'] == 'footprint' and s.get('p', [])[:4] == [96, -59, 100, -62]: continue
        if s['kind'] == 'footprint' and s.get('src') == 'overture' and abs(s['p'][0] - 95.9) < 0.2 and abs(s['p'][1] + 33.2) < 0.2:
            s = dict(s); s['colours'] = {'wall': '#a14c35', 'roof': '#3f4239', 'trim': '#f5f2ea'}
        st.append(s)
    return key, {'terrain': terrain, 'holeEdits': he, 'paint': paint, 'structures': st}

# ---------- Franklin Bridge ----------
def franklin():
    key = 'franklin-bridge'; D = course(key); t = main_text(key); _, _, _, S0 = load_js(t, True)
    _, _, _, Scur = load_js(os.path.join(REPO, 'scenery', key + '.js'))
    S = dict(S0); S['paths'] = Scur.get('paths', [])
    L = D['holes'][1]['line']
    he = json.loads(json.dumps(S0.get('holeEdits', {})))
    keep = [he.get('canopy', {}).get('addTrees', [])]
    # #10 hole 2 "Dense trees should come closer to fairway (out to here)": the left woods (along the river) filled in, with crowns
    # starting low, from the river bank out to the mark (about 60 m off the line), from 230 m to 330 m down the hole
    he.setdefault('2', {})
    fill = []
    for i, (lo, hi) in enumerate(((47, 52), (52, 57), (57, 62))):
        fill += tree_line(D, S, 2, 225, 335, (lo, hi), +1, 7.5, (13, 19), (4.0, 5.6), 0.22, 210 + i, keep=keep + [fill])
    he['2']['addTrees'] = fill
    # #11 hole 2 "This should be a plateau mound that runs along the fairway": a flat-topped mound 1.8 m high, right of the
    # fairway through the mark, 90 m long
    mound = offset_line(L, 295, 385, 28.5, -1)
    terrain = [{'note': 'Mark it 11: Franklin Bridge 2 plateau mound', 'p': mound, 'dh': 1.8, 'w': 9, 'fall': 7}]
    return key, {'terrain': terrain, 'holeEdits': he}

if __name__ == '__main__':
    check = '--check' in sys.argv
    for key, keys in (little(), franklin()):
        f = os.path.join(REPO, 'scenery', key + '.js'); t = open(f, encoding='utf-8').read()
        for k, v in keys.items(): t = set_key(t, k, v)
        if check:
            print(key, {k: (len(v) if isinstance(v, list) else list(v)) for k, v in keys.items()})
            for h, e in keys['holeEdits'].items(): print('  hole', h, {a: len(b) for a, b in e.items()})
        else:
            open(f, 'w', encoding='utf-8').write(t); print('wrote', f)
