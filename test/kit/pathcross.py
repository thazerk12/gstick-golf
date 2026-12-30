#!/usr/bin/env python3
"""Robot check (gate round 2, R2-1): does any cart path run across a fairway?

  python3 test/kit/pathcross.py [all|key,key] [--min=4] [--json] [--from=DIR]

For every course, walks each cart path in scenery/<key>.js every 0.5 m and finds the runs that lie inside a fairway outline
of courses/<key>.js (augusta.js). A run longer than --min metres (default 4) is a crossing; the run's length, middle point and
nearest hole are printed. Exit code 1 if any course has one."""
import json, math, os, sys
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'tools'))
import r33_cartpaths as T


def runs_in(polys, P, step=0.5):
    Q = T.densify(np.asarray(P, float).reshape(-1, 2), step)
    inside = np.zeros(len(Q), bool)
    for F in polys:
        if len(F) < 3: continue
        a, b, c, d = F[:, 0].min(), F[:, 0].max(), F[:, 1].min(), F[:, 1].max()
        m = (Q[:, 0] >= a) & (Q[:, 0] <= b) & (Q[:, 1] >= c) & (Q[:, 1] <= d)
        if m.any():
            idx = np.where(m)[0]
            inside[idx] |= T.pip_many(Q[idx, 0], Q[idx, 1], F)
    out = []; k = 0
    while k < len(Q):
        if inside[k]:
            j = k
            while j + 1 < len(Q) and inside[j + 1]: j += 1
            seg = Q[k:j + 1]
            L = float(np.sum(np.hypot(*np.diff(seg, axis=0).T))) if len(seg) > 1 else 0.0
            out.append((L, seg[len(seg) // 2]))
            k = j + 1
        else: k += 1
    return out


FROM = None   # --from=DIR: check DIR/<key>.json (tools/r33_cartpaths.py --out) instead of the scenery file


def check(key, mn):
    _, S, _, _, _, _ = T.load_scenery(key)
    if FROM: S = json.load(open(os.path.join(FROM, key + '.json')))
    D = T.load_course(key)
    holes = [np.array(h['line'], float).reshape(-1, 2) for h in D['holes']]
    res = []
    for pi, P in enumerate(S.get('paths') or []):
        for L, mid in runs_in(D['fair'], P):
            if L < mn: continue
            best = min(range(len(holes)), key=lambda h: min(np.hypot(*(holes[h] - mid).T)))
            res.append(dict(path=pi, len=round(L, 1), at=[round(float(mid[0]), 1), round(float(mid[1]), 1)], hole=best + 1))
    return res


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    keys = T.COURSES if not args or args[0] == 'all' else args[0].split(',')
    mn = 4.0
    for a in sys.argv[1:]:
        if a.startswith('--min='): mn = float(a.split('=')[1])
        if a.startswith('--from='): FROM = a.split('=', 1)[1]
    allr = {}; bad = 0
    for k in keys:
        r = check(k, mn); allr[k] = r; bad += len(r)
        print('%-26s %s' % (k, 'ok' if not r else '%d crossing(s): ' % len(r) + '; '.join('h%d %.0f m at %s' % (x['hole'], x['len'], x['at']) for x in r)))
    if '--json' in sys.argv: print(json.dumps(allr))
    sys.exit(1 if bad else 0)
