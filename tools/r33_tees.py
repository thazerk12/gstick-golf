#!/usr/bin/env python3
"""Round 33: tee pad audit for every real course (Taylor, Dec 29: "are there any T boxes in any of the courses that are obsolete or
unnecessary to see? ... if they're actual T boxes we'll use for other holes, then I don't want to get rid of them").

Every tee pad (polygon in courses/<key>.js `tees`, from OpenStreetMap) is sorted into
  (a) used   - the tee a hole in the game plays from (the pad at or round holes[i].line[0]);
  (b) kept   - a real back or forward tee of a hole in the game: of this course, or of its sister course on the same ground
               (Legends North / Legends South / The Little Course; Torrey North / Torrey South; Royal Melbourne West / Composite),
               a pad behind or ahead of that hole's start on its line, or one forming that hole's tee complex with such a pad;
  (c) remove - a pad no hole in the game plays from (another course's hole, a practice tee, a pad by a green no game hole uses)
               or a map artefact (a sliver, a tiny or huge pad, a pad inside a green or a fairway that is no hole's tee).
When unsure it keeps. Writes only the `tees` key of scenery/<key>.js: {"remove": [[e, n], ...], "kept": N, "note": "..."}; the
engine drops each pad whose vertex-average middle is within 4 m of a listed point (engine.js sceneryApply, "round 33: tee pads").
Reads the pads from courses/<key>.js every time, never from an earlier result, so it is rerunnable on any branch.
  python3 tools/r33_tees.py                    # all 16 courses: write + table
  python3 tools/r33_tees.py --check            # table only, write nothing
  python3 tools/r33_tees.py --courses a,b      # some courses
  python3 tools/r33_tees.py --draw DIR         # also a top-down before/after picture per course: DIR/<key>-tees.png
"""
import json, math, os, subprocess, sys
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(REPO, 'tools'))
from r33_marks import set_key, load_js   # noqa: E402

COURSES = ['augusta', 'little-course', 'legends-north', 'legends-south', 'franklin-bridge', 'pebble-beach', 'cypress-point',
           'torrey-south', 'torrey-north', 'santaluz', 'sage-valley', 'sawgrass-stadium', 'grey-oaks-palm', 'old-course',
           'royal-melbourne-west', 'royal-melbourne-composite']
SISTERS = {'legends-north': ['legends-south', 'little-course'], 'legends-south': ['legends-north', 'little-course'],
           'little-course': ['legends-north', 'legends-south'], 'torrey-north': ['torrey-south'], 'torrey-south': ['torrey-north'],
           'royal-melbourne-west': ['royal-melbourne-composite'], 'royal-melbourne-composite': ['royal-melbourne-west']}
NAMES = {'legends-north': 'Legends North', 'legends-south': 'Legends South', 'little-course': 'Little Course', 'torrey-north': 'Torrey North',
         'torrey-south': 'Torrey South', 'royal-melbourne-west': 'RM West', 'royal-melbourne-composite': 'RM Composite'}

# Hand checks after looking at every picture (round-33/tees/<key>-tees.png). Each entry is a pad's vertex-average middle (map metres,
# matched within 3 m) and what it is; these overrule the rules below.
#   'keep': a real tee of a game hole the rules miss (or one we are not sure of: when unsure, keep)
#   'remove': a pad the rules would keep that is no game hole's tee
OVERRIDES = {
    'sawgrass-stadium': {(176.3, 1205.4): ('remove', "a column of tees 55 m west of Stadium 4's, parallel to it: Dye's Valley course"),
                         (175.3, 1169.0): ('remove', "a column of tees 55 m west of Stadium 4's, parallel to it: Dye's Valley course"),
                         (919.4, 929.8): ('keep', "small pad by 16's tee line (unsure, kept)")},
    'cypress-point': {(466.5, 807.8): ('keep', "beside 16's tee, a forward tee on another angle (unsure, kept)"),
                      (739.1, 857.5): ('keep', "beside 1's forward tees (unsure, kept)")},
    'santaluz': {(1822.2, 1043.5): ('keep', "end of 18's row of tees"), (1371.4, 847.7): ('keep', "end of 16's row of tees")},
    'pebble-beach': {(870.9, 1469.3): ('keep', "just off 3's row of tees (unsure, kept)")},
    'sage-valley': {(735.4, 1287.0): ('keep', "on 8's line at the fairway's start: a forward tee (unsure, kept)"),
                    (617.1, 1987.5): ('keep', "by 4's line: a forward tee (unsure, kept)")},
    'torrey-north': {(1037.3, 670.4): ('remove', "practice ground: a pair of pads with a chipping green, mid-way along 9 and 57 m off it"),
                     (1066.6, 678.5): ('remove', "practice ground: a pair of pads with a chipping green, mid-way along 9 and 57 m off it")},
}

# ---------------------------------------------------------------------------------------------------------------- data
NODE = r'''
global.window=global;const d=require(process.argv[1]);const P=(a)=>a.map(v=>v/10);
process.stdout.write(JSON.stringify({holes:d.holes.map(h=>({par:h.par,card:h.card,line:h.line})),teesDm:d.tees,greens:d.greens.map(P),fair:d.fair.map(P)}));
'''

def course(key):
    f = os.path.join(REPO, 'augusta.js' if key == 'augusta' else 'courses/%s.js' % key)
    out = subprocess.run(['node', '-e', NODE, f], capture_output=True, text=True, check=True).stdout
    D = json.loads(out)
    D['tees'] = [[v / 10 for v in t] for t in D['teesDm']]
    S = load_js(os.path.join(REPO, 'scenery/%s.js' % key))[3]
    D['geo'] = S.get('geo')
    return D

# ------------------------------------------------------------------------------------------------------------ geometry
def mid(t):   # the engine's middle: the average of the polygon's vertices (engine.js, "round 33: tee pads")
    n = len(t) // 2
    return (sum(t[0::2]) / n, sum(t[1::2]) / n)

def mid_dm(tdm):   # exactly as the engine computes it from the decimetre data
    n = len(tdm) // 2
    return (sum(tdm[0::2]) / (n * 10), sum(tdm[1::2]) / (n * 10))

def area(t):
    a = 0
    for i in range(0, len(t), 2):
        j = (i + 2) % len(t); a += t[i] * t[j + 1] - t[j] * t[i + 1]
    return abs(a) / 2

def perim(t):
    return sum(math.hypot(t[(i + 2) % len(t)] - t[i], t[(i + 3) % len(t)] - t[i + 1]) for i in range(0, len(t), 2))

def inside(t, x, y):
    c = False; n = len(t)
    for i in range(0, n, 2):
        j = (i + 2) % n; xi, yi, xj, yj = t[i], t[i + 1], t[j], t[j + 1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi: c = not c
    return c

def seg_d(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay; l2 = dx * dx + dy * dy
    u = 0 if l2 == 0 else max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / l2))
    return math.hypot(px - ax - u * dx, py - ay - u * dy)

def poly_d(t, x, y):   # 0 inside, else distance to the edge
    if inside(t, x, y): return 0.0
    return min(seg_d(x, y, t[i], t[i + 1], t[(i + 2) % len(t)], t[(i + 3) % len(t)]) for i in range(0, len(t), 2))

def poly_poly_d(a, b):
    if inside(a, b[0], b[1]) or inside(b, a[0], a[1]): return 0.0
    return min(min(poly_d(a, b[i], b[i + 1]) for i in range(0, len(b), 2)), min(poly_d(b, a[i], a[i + 1]) for i in range(0, len(a), 2)))

def width(t):   # mean width: twice the area over the perimeter (a 10 x 30 m pad is 7.5)
    p = perim(t); return 2 * area(t) / p if p else 0

# ---------------------------------------------------------------------------------------------------------------- holes
def hole_frames(key, D, cache):
    """the game's holes on this map: this course's own, then the sister courses' moved into this map's frame (shared geo origin)"""
    out = []
    srcs = [(key, D, 0.0, 0.0)]
    for s in SISTERS.get(key, []):
        E = cache[s] if s in cache else cache.setdefault(s, course(s))
        dx, dy = E['geo']['e0'] - D['geo']['e0'], E['geo']['n0'] - D['geo']['n0']
        srcs.append((s, E, dx, dy))
    for k, E, dx, dy in srcs:
        for i, h in enumerate(E['holes']):
            L = h['line']; pts = [(L[j] + dx, L[j + 1] + dy) for j in range(0, len(L), 2)]
            # the tee shot's way: from the start to the line 40 m on (or the green on a short line)
            s = pts[0]; far = pts[-1]; acc = 0
            for a, b in zip(pts, pts[1:]):
                acc += math.dist(a, b)
                if acc >= 40: far = b; break
            ux, uy = far[0] - s[0], far[1] - s[1]; l = math.hypot(ux, uy) or 1
            out.append({'course': k, 'n': i + 1, 'own': k == key, 'pts': pts, 's': s, 'u': (ux / l, uy / l), 'par': h['par'],
                        'label': ('%d' % (i + 1)) if k == key else '%s %d' % (NAMES.get(k, k), i + 1)})
    return out

def along_lat(H, c):
    rx, ry = c[0] - H['s'][0], c[1] - H['s'][1]; ux, uy = H['u']
    return rx * ux + ry * uy, abs(rx * uy - ry * ux)

def line_len(H):
    return sum(math.dist(a, b) for a, b in zip(H['pts'], H['pts'][1:]))

def line_d(H, c, upto=110):   # distance to the hole's line within its first `upto` metres, and how far along it the nearest point is
    best = (1e9, 0); acc = 0; pts = H['pts']
    for a, b in zip(pts, pts[1:]):
        L = math.dist(a, b)
        if acc > upto: break
        d = seg_d(c[0], c[1], a[0], a[1], b[0], b[1])
        if d < best[0]:
            dx, dy = b[0] - a[0], b[1] - a[1]; l2 = dx * dx + dy * dy or 1
            u = max(0, min(1, ((c[0] - a[0]) * dx + (c[1] - a[1]) * dy) / l2)); best = (d, acc + u * L)
        acc += L
    return best

# ------------------------------------------------------------------------------------------------------------- classify
BACK, AHEAD, LAT = 130.0, 80.0, 25.0     # a back tee up to 130 m behind the start (25 m off the line, more the further back), a forward
                                         # tee up to 80 m ahead within 25 m of the line (or, on a long hole, up to 55% of it within 30 m)
# land where every hole is in the game (all of The Legends Club: North, South and The Little Course; all of Torrey Pines): a real tee
# there always belongs to a game hole, so a pad near any game hole's line (60 m) or tee (170 m) is kept (not the practice ground's)
WHOLE = {'legends-north', 'legends-south', 'little-course', 'torrey-north', 'torrey-south'}

def classify(key, D, cache):
    tees = D['tees']; n = len(tees); M = [mid(t) for t in tees]
    holes = hole_frames(key, D, cache)
    own = [H for H in holes if H['own']]
    cls = [None] * n; why = [''] * n; who = [None] * n
    nostart = []
    # (a) the pad each game hole plays from
    for H in own:
        s = H['s']; hit = [i for i in range(n) if inside(tees[i], *s)]
        if not hit:
            d = sorted((poly_d(tees[i], *s), i) for i in range(n))
            if d and d[0][0] < 10: hit = [d[0][1]]
            else: nostart.append((H['n'], round(d[0][0], 1) if d else None))
        for i in hit:
            cls[i] = 'a'; who[i] = H; why[i] = 'hole %d tee' % H['n'] if not why[i] else why[i] + ' + %d' % H['n']
    # a sister course's playing tee is a real tee of a game hole too
    for H in holes:
        if H['own']: continue
        for i in range(n):
            if cls[i] is None and (inside(tees[i], *H['s']) or poly_d(tees[i], *H['s']) < 6):
                cls[i] = 'b'; who[i] = H; why[i] = '%s tee' % H['label']
    # map artefacts first (a playing tee is never one)
    art = [None] * n
    for i in range(n):
        if cls[i]: continue
        t = tees[i]; A = area(t); W = width(t)
        if any(inside(g, *M[i]) for g in D['greens']): art[i] = 'inside a green'
        elif W < 1.6 and A >= 12: art[i] = 'sliver (%.1f m wide)' % W
        elif A > 4000: art[i] = 'huge (%.0f m2)' % A
    # (b) back and forward tees: on a game hole's line, behind or ahead of its start
    def fits(H, c):
        al, la = along_lat(H, c)
        if -BACK <= al <= 0 and la <= LAT + 0.2 * -al: return 'back %.0f m' % -al
        if al > 0:
            far = max(AHEAD, min(0.55 * line_len(H), 260)); d, pos = line_d(H, c, far)
            if (d <= LAT and pos <= AHEAD) or (d <= 30 and pos <= far): return 'forward %.0f m' % pos
        return None
    for i in range(n):
        if cls[i] or art[i]: continue
        best = None
        for H in holes:
            f = fits(H, M[i])
            if f:
                d = math.dist(M[i], H['s'])
                if best is None or d < best[0]: best = (d, H, f)
        if best: cls[i] = 'b'; who[i] = best[1]; why[i] = '%s %s' % (best[1]['label'], best[2])
    # tee complexes: a pad near (within 20 m of) a hole's tee pad and not far off its line belongs to that hole too
    grew = True
    while grew:
        grew = False
        for i in range(n):
            if cls[i] or art[i]: continue
            for j in range(n):
                if cls[j] not in ('a', 'b') or who[j] is None: continue
                dd = poly_poly_d(tees[i], tees[j])
                if dd > 20: continue
                al, la = along_lat(who[j], M[i])
                if dd <= 8 or (-BACK - 30 <= al <= AHEAD + 20 and la <= 45):   # touching (8 m) always; nearer 20 m if not far off the line
                    cls[i] = 'b'; who[i] = who[j]; why[i] = '%s tee complex' % who[j]['label']; grew = True; break
    # when unsure, keep: a pad beside a game hole's start (45 m: a tee set off to the side), or right on a game hole's line in its first
    # three quarters (15 m: a far forward tee on a long hole)
    for i in range(n):
        if cls[i] or art[i]: continue
        near = [(math.dist(M[i], H['s']), H) for H in holes] + [(poly_poly_d(tees[i], tees[j]) + 1e-6, who[j]) for j in range(n) if cls[j] == 'a']
        d, H = min(near, key=lambda x: x[0])
        if d <= 45: cls[i] = 'b'; who[i] = H; why[i] = '%s tee set off to the side (%.0f m from its tee; unsure, kept)' % (H['label'], d); continue
        d, H = min(((line_d(H, M[i], 0.75 * line_len(H)), H) for H in holes), key=lambda x: x[0][0])
        if d[0] <= 15 and not any(inside(f, *M[i]) for f in D['fair']):
            cls[i] = 'b'; who[i] = H; why[i] = '%s far forward tee on its line (%.0f m on; unsure, kept)' % (H['label'], d[1])
    # land where every hole is in the game: a pad near a game hole's line is one of its tees, off the line (doglegs, angled tees)
    if key in WHOLE:
        for i in range(n):
            if cls[i] or art[i]: continue
            d, H = min(((line_d(H, M[i], 0.7 * line_len(H))[0], H) for H in holes), key=lambda x: x[0])
            if d <= 60: cls[i] = 'b'; who[i] = H; why[i] = '%s off-line tee (%.0f m off its line; all holes here are in the game)' % (H['label'], d); continue
            d, H = min(((math.dist(M[i], H['s']), H) for H in holes), key=lambda x: x[0])
            if d <= 170 and not any(inside(f, *M[i]) for f in D['fair']):
                cls[i] = 'b'; who[i] = H; why[i] = 'a tee on land where all holes are in the game (%.0f m from %s tee)' % (d, H['label'])
    # in a fairway and no hole's tee, or a tiny pad (a tee mapped as a point) no hole plays from: an artefact
    for i in range(n):
        if cls[i] or art[i]: continue
        if any(inside(f, *M[i]) for f in D['fair']): art[i] = 'inside a fairway, no game hole starts near'
        elif area(tees[i]) < 12: art[i] = 'tiny (%.0f m2), no game hole starts near' % area(tees[i])
    for i in range(n):   # a tiny pad that is a real tee of a game hole stays, marked so it can be drawn at a tee's size later
        if cls[i] == 'b' and area(tees[i]) < 12: why[i] += ' [tiny: %.0f m2, a tee mapped as a point]' % area(tees[i])
    # the rest: no hole in the game plays from it
    for i in range(n):
        if cls[i]: continue
        cls[i] = 'c'
        if art[i]: why[i] = 'artefact: ' + art[i]
        else:
            d, H = min(((math.dist(M[i], H['s']), H) for H in holes), key=lambda x: x[0])
            g = min((math.dist(M[i], (H2['pts'][-1])) for H2 in holes), default=1e9)
            why[i] = 'no game hole plays from here (nearest game tee: %s, %.0f m%s)' % (H['label'], d, '; by a green' if g < 60 else '')
    # hand checks
    for (e, nn), (what, note) in OVERRIDES.get(key, {}).items():
        for i in range(n):
            if math.dist(M[i], (e, nn)) < 3:
                if what == 'keep' and cls[i] == 'c': cls[i] = 'b'; why[i] = 'hand check: ' + note
                elif what == 'remove' and cls[i] == 'b': cls[i] = 'c'; why[i] = 'hand check: ' + note
    return {'cls': cls, 'why': why, 'mid': M, 'holes': holes, 'nostart': nostart}

def result(key, D, R):
    tees = D['teesDm']; cls = R['cls']
    rm = []; kept_mids = [mid_dm(tees[i]) for i in range(len(tees)) if cls[i] != 'c']
    conflicts = 0
    for i in range(len(tees)):
        if cls[i] != 'c': continue
        e, n = mid_dm(tees[i])
        # the engine drops every pad within 4 m of a point: never list one that would take a kept pad with it
        if any(math.hypot(e - k[0], n - k[1]) < 4.5 for k in kept_mids): conflicts += 1; cls[i] = 'b'; R['why'][i] = 'kept: too close to a kept pad to remove alone'; continue
        rm.append([round(e, 1), round(n, 1)])
    kept = sum(1 for c in cls if c != 'c')
    note = ('round 33 tee audit (tools/r33_tees.py): %d of %d pads kept (%d played from, %d real back/forward tees of game holes), '
            '%d removed (no game hole plays from them, or map artefacts)') % (kept, len(tees), cls.count('a'), cls.count('b'), len(rm))
    return {'remove': rm, 'kept': kept, 'note': note}

# ---------------------------------------------------------------------------------------------------------------- draw
def draw(key, D, R, path):
    from PIL import Image, ImageDraw
    tees = D['tees']; holes = R['holes']
    xs = [v for t in tees for v in t[0::2]] + [p[0] for H in holes if H['own'] for p in H['pts']]
    ys = [v for t in tees for v in t[1::2]] + [p[1] for H in holes if H['own'] for p in H['pts']]
    x0, x1, y0, y1 = min(xs) - 40, max(xs) + 40, min(ys) - 40, max(ys) + 40
    sc = min(1500 / (x1 - x0), 1900 / (y1 - y0), 2.2)
    Wp, Hp = int((x1 - x0) * sc), int((y1 - y0) * sc)
    im = Image.new('RGB', (Wp * 2 + 20, Hp + 40), (255, 255, 255)); dr = ImageDraw.Draw(im)
    col = {'a': (30, 90, 220), 'b': (20, 160, 60), 'c': (225, 30, 30)}
    for panel in (0, 1):
        ox = panel * (Wp + 20)
        T = lambda e, n: (ox + (e - x0) * sc, 40 + (y1 - n) * sc)
        dr.rectangle([ox, 40, ox + Wp, 40 + Hp], fill=(118, 150, 92))
        def poly(p, fill, out=None, w=1):
            pts = [T(p[i], p[i + 1]) for i in range(0, len(p), 2)]
            if len(pts) > 2: dr.polygon(pts, fill=fill, outline=out, width=w)
        for f in D['fair']: poly(f, (150, 200, 105))
        for g in D['greens']: poly(g, (95, 225, 110), (20, 90, 20))
        for H in holes:
            pts = [T(*p) for p in H['pts']]
            dr.line(pts, fill=(255, 235, 0) if H['own'] else (205, 205, 205), width=2 if H['own'] else 1)
            dr.text((pts[0][0] + 4, pts[0][1] - 12), H['label'] if H['own'] else H['label'], fill=(0, 0, 0) if H['own'] else (60, 60, 60))
            if H['own']: dr.text((pts[-1][0] + 3, pts[-1][1]), 'G%d' % H['n'], fill=(110, 0, 0))
        for i, t in enumerate(tees):
            c = R['cls'][i]
            if panel == 0: poly(t, (170, 225, 120), (30, 70, 30))
            elif c == 'c':
                poly(t, None, col['c'], 2); x, y = T(*R['mid'][i]); dr.line([x - 5, y - 5, x + 5, y + 5], fill=col['c'], width=2); dr.line([x - 5, y + 5, x + 5, y - 5], fill=col['c'], width=2)
            else: poly(t, col[c], (0, 0, 0))
        dr.text((ox + 6, 6), '%s  %s' % (key, 'BEFORE: every pad drawn as a tee' if panel == 0 else
                                         'AFTER: blue = played from, green = real back/forward tee kept, red X = removed'), fill=(0, 0, 0))
    im.save(path)

# ------------------------------------------------------------------------------------------------------------------ main
def main():
    args = sys.argv[1:]; check = '--check' in args
    keys = COURSES; drawdir = None
    if '--courses' in args: keys = args[args.index('--courses') + 1].split(',')
    if '--draw' in args: drawdir = args[args.index('--draw') + 1]; os.makedirs(drawdir, exist_ok=True)
    cache = {}; total = [0, 0, 0, 0]
    for key in keys:
        D = cache[key] if key in cache else cache.setdefault(key, course(key))
        R = classify(key, D, cache); res = result(key, D, R); cls = R['cls']
        print('\n== %s: %d pads, (a) %d played from, (b) %d alternates kept, (c) %d removed' % (key, len(cls), cls.count('a'), cls.count('b'), cls.count('c')))
        for h, d in R['nostart']: print('   ! hole %d starts on no pad (nearest %s m)' % (h, d))
        for i in range(len(cls)):
            if cls[i] == 'c': print('   (c) %7.1f %7.1f  %s' % (R['mid'][i][0], R['mid'][i][1], R['why'][i]))
        if '-v' in args:
            for i in range(len(cls)):
                if cls[i] != 'c': print('   (%s) %7.1f %7.1f  %s' % (cls[i], R['mid'][i][0], R['mid'][i][1], R['why'][i]))
        for j, v in enumerate([len(cls), cls.count('a'), cls.count('b'), cls.count('c')]): total[j] += v
        if drawdir: draw(key, D, R, os.path.join(drawdir, '%s-tees.png' % key))
        if not check:
            p = os.path.join(REPO, 'scenery/%s.js' % key); t = open(p, encoding='utf-8').read()
            t2 = set_key(t, 'tees', res)
            if t2 != t: open(p, 'w', encoding='utf-8').write(t2)
    print('\nall: %d pads, %d played from, %d alternates kept, %d removed' % tuple(total))

if __name__ == '__main__':
    main()
