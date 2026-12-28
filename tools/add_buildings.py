"""Round 20: real buildings round a course that the scenery file doesn't draw yet, from Overture Maps buildings (OpenStreetMap,
Microsoft, Google ...; cached by test/kit/look_ref.py as bld.json), added to scenery/<key>.js as plain `footprint` structures.

  python3 tools/add_buildings.py KEY --wall #hex[,#hex..] --roof #hex[,#hex..] [--ref DIR] [--min 30] [--line 25] [--margin 0]
         [--skip e0,n0,e1,n1 ...] [--dry]

Skips buildings already drawn (centre inside an existing footprint, building, shelter or house row band, or a `town` block),
buildings within --line m of a hole's line of play (so nothing new stands in play), outside the surveyed square (+ margin),
and inside any --skip box (e.g. Taylor's "no houses on Franklin Bridge 2"). Heights: Overture's own, else 6.5 m (one
storey + roof) under 250 m2, 8 m under 1200 m2, 10 m over. Roofs: hip under 400 m2, flat above. Each gets "src":"overture".
"""
import sys, os, json, math, hashlib
sys.path.insert(0, os.path.dirname(__file__))
from woods_mask import load_scenery, save_scenery, REPO

def inside(px, py, p):
    c = False; n = len(p) // 2
    for i in range(n):
        x1, y1, x2, y2 = p[2 * i], p[2 * i + 1], p[2 * ((i + 1) % n)], p[2 * ((i + 1) % n) + 1]
        if (y1 > py) != (y2 > py) and px < (x2 - x1) * (py - y1) / (y2 - y1) + x1: c = not c
    return c

def seg_d(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay; L = dx * dx + dy * dy or 1; t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / L))
    return math.hypot(px - ax - t * dx, py - ay - t * dy)

def line_d(px, py, l):
    return min(seg_d(px, py, l[i], l[i + 1], l[i + 2], l[i + 3]) for i in range(0, len(l) - 2, 2))

def main():
    a = sys.argv[1:]
    def opt(k, d):
        return a[a.index(k) + 1] if k in a else d
    key = a[0]; ref = opt('--ref', '/mnt/project-files/gstick-golf/round-20/eyes/refcache')
    walls = opt('--wall', '#b06a4e').split(','); roofs = opt('--roof', '#4a4b4c').split(',')
    amin = float(opt('--min', 30)); lmin = float(opt('--line', 25)); margin = float(opt('--margin', 0))
    skips = [list(map(float, a[i + 1].split(','))) for i, x in enumerate(a) if x == '--skip']
    p, s, i0, i1, d = load_scenery(key)
    D = json.loads(__import__('subprocess').check_output(['node', '-e', 'const d=require(process.argv[1]);console.log(JSON.stringify({n:d.grid.n*d.grid.cell,holes:d.holes.map(h=>h.line)}))',
        os.path.join(REPO, 'augusta.js' if key == 'augusta' else 'courses/%s.js' % key)]))
    size = D['n']
    have_poly, have_pts = [], []
    for st in d.get('structures', []):
        k = st.get('kind')
        if st.get('src') == 'overture': continue
        if st.get('p') and k in ('footprint', 'town', 'plaza') and len(st['p']) >= 6: have_poly.append(st['p'])
        if k in ('houses', 'town') and st.get('p'): have_pts.append((st['p'], (st.get('depth') or 20) + 12))
        if st.get('e') is not None: have_pts.append(([st['e'], st['n'], st['e'] + 0.01, st['n']], max(st.get('w') or 8, st.get('d') or 8) / 2 + 6))
    added = []; skipped = {}
    for b in json.load(open(os.path.join(ref, key, 'bld.json'))):
        q = b['p']; n = len(q) // 2; ce = sum(q[0::2]) / n; cn = sum(q[1::2]) / n; area = b.get('area') or 0
        why = None
        if area < amin: why = 'small'
        elif not (-margin <= ce <= size + margin and -margin <= cn <= size + margin): why = 'outside'
        elif any(x0 <= ce <= x1 and y0 <= cn <= y1 for x0, y0, x1, y1 in skips): why = 'skip box'
        elif any(inside(ce, cn, P) for P in have_poly): why = 'drawn'
        elif any(line_d(ce, cn, L) < w for L, w in have_pts): why = 'drawn'
        elif min(line_d(ce, cn, l) for l in D['holes']) < lmin: why = 'near play'
        if why: skipped[why] = skipped.get(why, 0) + 1; continue
        h = b.get('h') or (6.5 if area < 250 else 8 if area < 1200 else 10)
        hh = int(hashlib.md5(('%.1f,%.1f' % (ce, cn)).encode()).hexdigest()[:6], 16)
        st = {'kind': 'footprint', 'src': 'overture', 'p': [round(v, 1) for v in q[:-2] if True] if q[:2] == q[-2:] else [round(v, 1) for v in q],
              'h': round(min(h, 30), 1), 'roof': 'hip' if area < 400 else 'flat', 'roofH': round(min(3.2, 1.2 + math.sqrt(area) * 0.08), 1) if area < 400 else 0,
              'colours': {'wall': walls[hh % len(walls)], 'roof': roofs[(hh >> 4) % len(roofs)], 'trim': '#ece8dc'}}
        added.append(st)
    print(key, 'add', len(added), 'skipped', skipped)
    if '--dry' not in a:
        d['structures'] = [x for x in d['structures'] if x.get('src') != 'overture'] + added
        save_scenery(p, s, i0, i1, d)

main()
