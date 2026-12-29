#!/usr/bin/env python3
"""Round 33: top-down before / after picture of a course's cart paths.

  python3 tools/r33_cartpaths.py KEY --check --out=/tmp/r33     # the new paths, not written
  python3 tools/r33_cartpaths_view.py KEY /tmp/r33/KEY.json out.png [--holes 1,2,3] [--px 1400] [--box E,N,SIZE]
      [--before-repo DIR] [--debug]

Before = the scenery file's current paths and carts; after = the JSON's. Paths white, carts blue, lines of play yellow with
the hole numbers, roads dark grey.
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from r33_cartpaths import Course, poly_len  # noqa: E402

FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'


def panel(co, paths, carts, box, px, title):
    x0, y0, x1, y1 = box; sc = px / max(x1 - x0, y1 - y0)
    W, H = int((x1 - x0) * sc), int((y1 - y0) * sc) + 40
    im = Image.new('RGB', (W, H), (96, 128, 74)); d = ImageDraw.Draw(im)
    T = lambda e, n: ((e - x0) * sc, (y1 - n) * sc + 40)
    try:
        f = ImageFont.truetype(FONT, max(12, int(px / 70))); ft = ImageFont.truetype(FONT, 24)
    except Exception:
        f = ft = ImageFont.load_default()

    def poly(P, fill, out=None):
        pts = [T(x, y) for x, y in P]
        if len(pts) > 2: d.polygon(pts, fill=fill, outline=out)
    D = co.D
    for P in D['woods']: poly(P, (78, 108, 64))
    for P in D['fair']: poly(P, (140, 196, 98))
    for P in D['others']: poly(P, (110, 226, 118), (30, 100, 30))
    for P in D['tees']: poly(P, (160, 214, 112), (50, 90, 40))
    for P in D['greens']: poly(P, (110, 226, 118), (30, 100, 30))
    for P in co.bunkers: poly(P, (238, 228, 196))
    for P in co.water: poly(P, (58, 116, 168))
    for P in co.foot: poly(P, (150, 86, 70))
    for r in co.roads:
        p = r['p']; pts = [T(p[i], p[i + 1]) for i in range(0, len(p) - 1, 2)]
        d.line(pts, fill=(64, 64, 66), width=max(1, int(r.get('w', 6) * sc)))
    for b in co.bridges:
        p = b['p']; pts = [T(p[i], p[i + 1]) for i in range(0, len(p) - 1, 2)]
        d.line(pts, fill=(150, 70, 60), width=max(2, int(b.get('w', 3) * sc)))
    for (e, n, r) in co.trees:
        x, y = T(e, n); rr = max(1, r * sc * 0.8); d.ellipse([x - rr, y - rr, x + rr, y + rr], outline=(40, 70, 40))
    w = max(2, int(round((co.S.get('pathStyle') or {}).get('w', 2.4) * sc)))
    for P in paths:
        pts = [T(P[i], P[i + 1]) for i in range(0, len(P) - 1, 2)]
        if len(pts) >= 2: d.line(pts, fill=(255, 255, 255), width=w, joint='curve')
        for q in (pts[0], pts[-1]): d.ellipse([q[0] - w / 2, q[1] - w / 2, q[0] + w / 2, q[1] + w / 2], fill=(255, 255, 255))
    for c in carts:
        x, y = T(c[0], c[1]); a = math.radians(c[2]); ux, uy = math.sin(a), -math.cos(a); L = max(2.5, 1.3 * sc)
        d.line([(x - ux * L, y - uy * L), (x + ux * L, y + uy * L)], fill=(30, 60, 230), width=max(3, int(1.2 * sc)))
    for h, L in enumerate(co.holes):
        pts = [T(L[i], L[i + 1]) for i in range(0, len(L) - 1, 2)]
        d.line(pts, fill=(250, 230, 40), width=1)
        x, y = pts[0]; s = str(h + 1); tw = d.textlength(s, font=f)
        d.rectangle([x - tw / 2 - 3, y - f.size / 2 - 2, x + tw / 2 + 3, y + f.size / 2 + 2], fill=(20, 20, 20))
        d.text((x - tw / 2, y - f.size / 2 - 1), s, font=f, fill=(255, 235, 60))
        gx, gy = pts[-1]; d.ellipse([gx - 3, gy - 3, gx + 3, gy + 3], fill=(200, 20, 20))
    n = len(paths); L = sum(poly_len(P) for P in paths)
    d.rectangle([0, 0, W, 40], fill=(25, 28, 25))
    d.text((10, 8), '%s  %s: %d paths, %.1f km, %d carts' % (co.key, title, n, L / 1000, len(carts)), font=ft, fill=(255, 255, 255))
    return im


def main():
    key, res, out = sys.argv[1:4]
    holes = None; px = 1400
    a = sys.argv[4:]
    for i, v in enumerate(a):
        if v == '--holes': holes = [int(x) for x in a[i + 1].split(',')]
        if v == '--px': px = int(a[i + 1])
    co = Course(key); R = json.load(open(res))
    before = co.S.get('paths') or []; cb = co.S.get('carts') or []
    for i, v in enumerate(a):
        if v == '--before-repo':   # the paths and carts as another checkout has them (e.g. main before this round)
            from r33_cartpaths import split_js
            B = json.loads(split_js(open(os.path.join(a[i + 1], 'scenery', key + '.js'), encoding='utf-8').read())[1])
            before = B.get('paths') or []; cb = B.get('carts') or []
    xs, ys = [], []
    for h, L in enumerate(co.holes):
        if holes and h + 1 not in holes: continue
        xs += L[0::2]; ys += L[1::2]
    pad = 70 if holes else 110
    x0, x1, y0, y1 = min(xs) - pad, max(xs) + pad, min(ys) - pad, max(ys) + pad
    s = max(x1 - x0, y1 - y0); cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    box = (cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2)
    for i, v in enumerate(a):
        if v == '--box':
            cx, cy, s = [float(x) for x in a[i + 1].split(',')]; box = (cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2)
    A = panel(co, before, cb, box, px, 'before'); B = panel(co, R['paths'], R['carts'], box, px, 'after')
    if '--debug' in a:
        d = ImageDraw.Draw(B); x0, y0, x1, y1 = box; sc = px / max(x1 - x0, y1 - y0)
        for x, y in R.get('badPts', []):
            X, Y = (x - x0) * sc, (y1 - y) * sc + 40; d.ellipse([X - 4, Y - 4, X + 4, Y + 4], outline=(255, 0, 0), width=2)
        for h, (ta, ga) in R.get('anchors', {}).items():
            for c, col in ((ta, (0, 255, 255)), (ga, (255, 128, 0))):
                if not c: continue
                X, Y = ((c[0] + 0.5) * 2 - x0) * sc, (y1 - (c[1] + 0.5) * 2) * sc + 40; d.rectangle([X - 4, Y - 4, X + 4, Y + 4], outline=col, width=2)
        for x, y, r in R.get('kinks', []):
            X, Y = (x - x0) * sc, (y1 - y) * sc + 40; d.ellipse([X - 6, Y - 6, X + 6, Y + 6], outline=(255, 0, 255), width=2)
    im = Image.new('RGB', (A.width + B.width + 12, max(A.height, B.height)), (255, 255, 255))
    im.paste(A, (0, 0)); im.paste(B, (A.width + 12, 0)); im.save(out); print(out, im.size)


if __name__ == '__main__':
    main()
