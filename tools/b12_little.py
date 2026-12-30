#!/usr/bin/env python3
"""Beta 1.2: Taylor's Little Course notes for holes 1 and 6 (Dec 29, 2026), applied to scenery/little-course.js.

  "The first hole at the little course also is not really that uphill. It's pretty flat."
  "Hole 6 should be downhill with a pond to the left, a bunker to the right, and a pretty wide open fairway with trees running up
   the left side. The distance, I think, and everything is fine, but there should be a pretty big pond to the left. Not huge, but
   like a pond, definitely to the left. And there's a tree line. Behind the pond as well."

Adds to the file's `terrain` (entries whose note starts "Beta 1.2:") and to `holeEdits` "1" / "6" (keys it owns: hole 6's addTrees,
removeTrees, addBunkers, addWater, addFair). Rerunnable: it first drops what it wrote before. Hole lines, lengths and every other
hole are left alone. Note: tools/r33_marks.py rebuilds `terrain` from scratch; rerun this after it if it is ever run again.
  python3 tools/b12_little.py           # write
  python3 tools/b12_little.py --check   # print what would change
"""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from r33_marks import REPO, load_js, set_key, course, line_d, inside, along, length

KEY = 'little-course'
TAG = 'Beta 1.2:'


def ellipse(cx, cy, a, b, rot=0, k=20, wob=0.0):
    out = []; c, s = math.cos(rot), math.sin(rot)
    for i in range(k):
        t = 2 * math.pi * i / k; r = 1 + wob * math.sin(3 * t + 0.7)
        u, v = a * r * math.cos(t), b * r * math.sin(t)
        out += [round(cx + u * c - v * s, 1), round(cy + u * s + v * c, 1)]
    return out


def build():
    D = course(KEY); f = os.path.join(REPO, 'scenery', KEY + '.js'); t, _, _, S = load_js(f)
    H = lambda n: D['holes'][n - 1]['line']; G = lambda n: D['greens'][n - 1]
    pt = lambda n, s: [round(v, 1) for v in along(H(n), s)[0]]
    share_tee = {2: (7,), 7: (2,)}

    def keeps(n):
        """what an edit on hole n leaves as the survey has it: other greens, other surfaces, water, other tees, and a 10 m strip
        down every other hole's line of play (past shared tees) plus the ground each other tee's golfer and camera stand on"""
        keep = [g for i, g in enumerate(D['greens']) if i != n - 1] + D['others'] + D['water'] + [p for p in D['tees'] if line_d((p[0], p[1]), H(n)[:4]) > 15]
        greens_k = list(keep)
        for k in range(1, len(D['holes']) + 1):
            if k == n or k in share_tee.get(n, ()): continue
            Lk = H(k); Lt = length(Lk); left, right = [], []; s_ = 0
            while s_ <= Lt:
                (px, py), _, (nx, ny) = along(Lk, s_); left += [round(px + nx * 5, 1), round(py + ny * 5, 1)]; right = [round(px - nx * 5, 1), round(py - ny * 5, 1)] + right; s_ += 6
            keep.append(left + right)
            (tx, ty), (ux, uy), (vx, vy) = along(Lk, 0)
            keep.append([v for a_, b_ in ((-20, -8), (8, -8), (8, 8), (-20, 8)) for v in (round(tx + ux * a_ + vx * b_, 1), round(ty + uy * a_ + vy * b_, 1))])
            if min(line_d((G(n)[i], G(n)[i + 1]), Lk) for i in range(0, len(G(n)), 2)) > 8 and not any(inside((Lk[i], Lk[i + 1]), G(n)) for i in range(0, len(Lk), 2)):
                greens_k.append(left + right)
        return keep, greens_k

    terrain = [q for q in S.get('terrain', []) if not str(q.get('note', '')).startswith(TAG)]
    he = json.loads(json.dumps(S.get('holeEdits', {})))

    # ---- hole 1: "not really that uphill. It's pretty flat." Survey: tee 213.5 m, green 211.3 m (2.2 m down). The green end is
    # raised 5.0 m on a plateau (about 2.8 m up from the tee). The ramp starts 72 m out, past where hole 3's line crosses, so hole
    # 3's approach keeps its ground; the green's plateau eases out over 16 m (nothing else within 40 m of it)
    keep, greens_k = keeps(1); n = 1; dh = 5.0
    (fx, fy) = min(((G(n)[i], G(n)[i + 1]) for i in range(0, len(G(n)), 2)), key=lambda q: math.hypot(q[0] - H(n)[0], q[1] - H(n)[1]))
    terrain.append({'note': TAG + ' Little Course 1 clearly uphill', 'group': 'b12-1', 'p': pt(n, 72) + [round(fx, 1), round(fy, 1)], 'dh': 0, 'dh1': dh, 'w': 16, 'fall': 14, 'keep': keep})
    terrain.append({'note': TAG + ' Little Course 1 clearly uphill (green)', 'group': 'b12-1', 'poly': G(n), 'dh': dh, 'w': 5, 'fall': 16, 'keep': greens_k})

    # ---- hole 6: "should be downhill". Survey: tee 209.0 m, green 211.2 m (2.2 m up). The tee is raised 4.5 m (an elevated tee,
    # as the course's research lists), easing down the line of play to nothing 55 m out, so it plays about 2.3 m downhill
    keep, _ = keeps(6); n = 6; dh = 4.5
    tee6 = next(p for p in D['tees'] if inside((H(6)[0], H(6)[1]), p))
    terrain.append({'note': TAG + ' Little Course 6 downhill (elevated tee)', 'group': 'b12-6', 'poly': tee6, 'dh': dh, 'w': 0, 'fall': 12, 'keep': keep})
    terrain.append({'note': TAG + ' Little Course 6 downhill', 'group': 'b12-6', 'p': pt(n, 0) + pt(n, 55), 'dh': dh, 'dh1': 0, 'w': 24, 'fall': 12, 'keep': keep})

    h6 = he.setdefault('6', {})
    # "a pretty big pond to the left. Not huge": about 27 x 18 m, left of the green's front half, 5 m off the green's edge, on the
    # flat ground there (211.1-211.5 m), clear of hole 5's green and bunkers and 6 m from the clubhouse's wing behind it
    POND6 = ellipse(405.5, 313.0, 13.5, 9.0, rot=0.15, k=22, wob=0.05)
    h6['addWater'] = [{'p': POND6}]
    # trees whose trunk would stand in the pond (or on its bank) come out
    rm = []
    trees = D['trees'] + [T for h in he.values() for T in h.get('addTrees', [])]
    from r33_marks import poly_d
    for T in trees:
        if poly_d((T[0], T[1]), POND6) < 1.5: rm.append([round(T[0], 1), round(T[1], 1), 1.0])
    h6['removeTrees'] = rm
    # "a tree line. Behind the pond": round its far side as the tee sees it, 4-8 m off its bank: west of it, then along its north
    # side (between it and the clubhouse's wing) to the green, joining the two hardwoods already there
    behind = [(386.0, 313.5, 13.5, 4.0), (389.0, 321.0, 12.5, 3.6), (408.0, 327.5, 13.0, 3.8), (416.5, 329.0, 14.0, 4.2), (421.0, 339.0, 12.0, 3.8)]
    # "trees running up the left side": from beside the tee to the pond (south of hole 5's green), then past the pond to the back
    left = [(421.0, 246.5, 12.0, 3.6), (413.0, 251.0, 13.0, 4.0), (418.5, 349.0, 12.5, 3.9), (421.5, 360.0, 13.5, 4.2)]
    h6['addTrees'] = [[e, n_, h, r, round(h * 0.24, 1)] for e, n_, h, r in behind + left]
    # "a bunker to the right": right of the green's front lobe, 3.5 m off its edge
    h6['addBunkers'] = [ellipse(452.6, 322.0, 3.2, 7.0, rot=0.12, k=16, wob=0.06)]
    # "a pretty wide open fairway": 21-26 m wide from below the tee to the green (there was none: rough to the green's fringe)
    h6['addFair'] = [[432.0, 252.0, 430.8, 262.0, 431.8, 272.0, 433.0, 284.0, 431.0, 294.0, 428.5, 301.5, 431.0, 305.0, 437.0, 305.5,
                      443.0, 306.0, 450.0, 303.0, 455.0, 296.0, 457.0, 286.0, 456.0, 272.0, 452.0, 260.0, 446.0, 252.5, 439.0, 249.5]]
    return f, t, terrain, he


if __name__ == '__main__':
    f, t, terrain, he = build()
    if '--check' in sys.argv:
        print('terrain', [q['note'] for q in terrain if q['note'].startswith(TAG)])
        print('hole 6', {k: len(v) for k, v in he['6'].items()}, 'removeTrees', he['6']['removeTrees'])
    else:
        t = set_key(t, 'terrain', terrain); t = set_key(t, 'holeEdits', he)
        open(f, 'w', encoding='utf-8').write(t); print('wrote', f)
