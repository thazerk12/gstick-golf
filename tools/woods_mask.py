"""Round 20: the real woods round a course, from Meta / WRI global canopy height (1 m, CC BY 4.0), as a bit mask in the course's
scenery file (`woodsMask`). game.js surroundBuild plants its woods where the mask says woods (instead of a made-up noise field),
and scatterBeyond keeps its back trees out of open ground the mask covers.

  python3 tools/woods_mask.py KEY [KEY ...] [--ref DIR] [--cell 8] [--h 4] [--share 0.5]

Reads DIR/<key>/chm.npy and meta.json written by test/kit/look_ref.py (2 m cells, north row first, -pad .. size + pad).
Mask: cell metres (default 8), a cell is woods when at least `share` of it has canopy over `h` m. Bits row-major, south row first,
from (e0, n0) in the course's map frame (metres east / north of the survey's south-west corner), base64.
"""
import sys, os, json, base64
import numpy as np

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))

def load_scenery(key):
    p = os.path.join(REPO, 'scenery', key + '.js'); s = open(p, encoding='utf-8').read()
    a = s.index('const d = ') + len('const d = '); b = s.index(';\n  if (typeof module', a)
    return p, s, a, b, json.loads(s[a:b])

def save_scenery(p, s, a, b, d):
    open(p, 'w', encoding='utf-8').write(s[:a] + json.dumps(d, ensure_ascii=False, separators=(',', ':')) + s[b:])

def mask(key, ref, cell=8, h=4.0, share=0.5):
    chm = np.load(os.path.join(ref, key, 'chm.npy')).astype(np.float32)
    G = json.load(open(os.path.join(ref, key, 'meta.json')))['grid']
    k = int(cell // G['cell']); n = G['n'] // k * k
    c = np.nan_to_num(chm[:n, :n], nan=0.0)[::-1]   # south row first
    w = (c > h).reshape(n // k, k, n // k, k).mean(axis=(1, 3)) >= share
    bits = np.packbits(w.astype(np.uint8).ravel(), bitorder='little')
    return {'src': 'Meta/WRI global canopy height 1 m (CC BY 4.0): canopy > %g m on %d%% of a cell' % (h, round(share * 100)),
            'e0': -G['pad'], 'n0': -G['pad'], 'cell': cell, 'nx': n // k, 'ny': n // k, 'b': base64.b64encode(bits.tobytes()).decode()}, float(w.mean())

if __name__ == '__main__':
    a = sys.argv[1:]; opt = lambda k, d: type(d)(a[a.index(k) + 1]) if k in a else d
    ref = opt('--ref', '/mnt/project-files/gstick-golf/round-20/eyes/refcache'); cell = opt('--cell', 8); h = opt('--h', 4.0); share = opt('--share', 0.5)
    keys = [x for i, x in enumerate(a) if not x.startswith('--') and (i == 0 or not a[i - 1].startswith('--'))]
    for key in keys:
        p, s, i, j, d = load_scenery(key)
        m, frac = mask(key, ref, cell, h, share); d['woodsMask'] = m; save_scenery(p, s, i, j, d)
        print(key, 'woods %.2f of %dx%d cells, %d bytes' % (frac, m['nx'], m['ny'], len(m['b'])))
