#!/usr/bin/env python3
"""Round 20 (course looks): the data edits to scenery/<key>.js, one repeatable script per course (Augusta National, Sage Valley,
and the later courses below; the coast courses then run tools/r20_coast.py).

  python3 tools/r20_scenery.py KEY [REFCACHE]
REFCACHE: look_ref.py's cache (default /mnt/project-files/gstick-golf/round-20/eyes/refcache); it gives the canopy height model
(tools/canopy_fill.py) and the OpenStreetMap outlines (via Overture) for the Par 3 course. Re-running starts again from the file as it
was at the start of round 20's course looks (git BASE below), so it gives the same file every time.
"""
import sys, json, math, subprocess, os, re

HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(HERE)
key = sys.argv[1]; REF = sys.argv[2] if len(sys.argv) > 2 else '/mnt/project-files/gstick-golf/round-20/eyes/refcache'
SC = os.path.join(REPO, 'scenery', key + '.js')
COURSE = os.path.join(REPO, 'augusta.js' if key == 'augusta' else 'courses/%s.js' % key)

# always from the starting point of round 20 (the file as merged before this round's course looks), so a re-run is the same
BASE = '78f501d'
src = subprocess.run(['git', '-C', REPO, 'show', '%s:scenery/%s.js' % (BASE, key)], capture_output=True, text=True, check=True).stdout
open(SC, 'w').write(src)
m = re.search(r'const d = (\{.*\});\n  if \(typeof module', src, re.S)
d = json.loads(m.group(1))

def h01(x, y):
    v = math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - math.floor(v)

def save():
    js = json.dumps(d, separators=(',', ':'))
    open(SC, 'w').write(src[:m.start(1)] + js + src[m.end(1):])

def course():
    js = r"""const P = require('path'), d = require(P.resolve(process.argv[1]));
    console.log(JSON.stringify({ feat: d.fair.concat(d.greens, d.tees).map((p) => p.map((v) => v / 10)), bunk: d.bunkers.map((p) => p.map((v) => v / 10)),
      water: d.water.map((w) => w.p.map((v) => v / 10)), lines: d.holes.map((h) => h.line), size: d.grid.n * d.grid.cell }));"""
    return json.loads(subprocess.run(['node', '-e', js, COURSE], capture_output=True, text=True, check=True).stdout)

def seg_d(P, x, y):
    b = 1e9
    for i in range(0, len(P), 2):
        j = (i + 2) % len(P); ax, ay, dx, dy = P[i], P[i + 1], P[j] - P[i], P[j + 1] - P[i + 1]
        t = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy or 1); t = max(0, min(1, t))
        b = min(b, math.hypot(x - ax - t * dx, y - ay - t * dy))
    return b

def inside(P, x, y):
    c = False; j = len(P) - 2
    for i in range(0, len(P), 2):
        if (P[i + 1] > y) != (P[j + 1] > y) and x < (P[j] - P[i]) * (y - P[i + 1]) / (P[j + 1] - P[i + 1]) + P[i]: c = not c
        j = i
    return c

def clear_of(C, x, y, feat=4.0, bunk=2.5, water=2.0):
    for P in C['feat']:
        if inside(P, x, y) or seg_d(P, x, y) < feat: return False
    for P in C['bunk']:
        if inside(P, x, y) or seg_d(P, x, y) < bunk: return False
    for P in C['water']:
        if inside(P, x, y) or seg_d(P, x, y) < water: return False
    return True

def canopy(extra=()):
    out = subprocess.run(['python3', os.path.join(HERE, 'canopy_fill.py'), key, COURSE, SC, os.path.join(REF, key)] + list(extra), capture_output=True, text=True, check=True)
    sys.stderr.write(out.stderr); return json.loads(out.stdout)

# azalea colours (scenery research): magenta, hot pink, coral, pale pink, white; each its own height band so a tree rule can give it
# its bloom (the survey's trees are all over 2.6 m, so nothing surveyed falls in these bands)
AZ = [('#e0457b', 1.5), ('#f06ba8', 1.7), ('#f27a6a', 1.9), ('#f7b3c8', 2.1), ('#f3eeee', 2.3)]
def az_rules():
    R = []
    for col, h in AZ:
        c = [int(col[i:i + 2], 16) for i in (1, 3, 5)]; g = (58, 96, 50)
        fol = '#%02x%02x%02x' % tuple(int(c[k] * 0.42 + g[k] * 0.58) for k in range(3))   # the shrub under the blooms: leaves toned toward the bloom
        R.append({'kit': 'gorse', 'when': {'hMin': h - 0.09, 'hMax': h + 0.09}, 'bloom': col, 'foliage': [fol], 'trunk': '#4a3a2c', 'r20': 'azalea'})
    return R

def azaleas_from_beds(C, beds):
    """each flower bed (a flat oval in round 18) as a bank of azalea shrubs standing in it: 1-1.9 m wide mounds ~2.4 m apart"""
    out = []
    for b in beds:
        P = b['p']; xs, ys = P[0::2], P[1::2]; x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        ci = [i for i, (col, h) in enumerate(AZ) if col == b['colour']]
        st = 2.4; y = y0 + st / 2; row = 0
        while y < y1:
            x = x0 + st / 2 + (st / 2 if row & 1 else 0)
            while x < x1:
                jx, jy = x + (h01(x, y) - 0.5) * 1.2, y + (h01(y, x) - 0.5) * 1.2
                if inside(P, jx, jy) and clear_of(C, jx, jy):
                    k = ci[0] if ci and h01(jx * 3, jy) < 0.7 else int(h01(jy, jx * 7) * 4)   # mostly the bed's colour, a few others
                    r = 0.95 + 0.6 * h01(jx * 1.7, jy * 2.3)
                    out.append([round(jx, 1), round(jy, 1), AZ[k][1], round(r, 2), 0])
                x += st
            y += st * 0.87; row += 1
    return out

def beds_to_azaleas(C, remap):
    beds = [p for p in d['paint'] if remap.get(p['colour'], p['colour']) in [c for c, _ in AZ]]
    for p in beds: p['colour'] = remap.get(p['colour'], p['colour'])
    az = azaleas_from_beds(C, beds)
    for p in beds: p['colour'] = '#6a4630'; p['edge'] = '#5a3c2a'
    d['trees'] = az_rules() + d['trees']
    return az

def woods_mask(size, cell=12, hmin=6, share=0.35):
    """where the real canopy stands (Meta / WRI canopy height >= hmin m over share of a cell), as game.js surroundBuild's
    woodsMask: the filled-in woods round the course then follow the real woods instead of a noise field"""
    import numpy as np, base64
    meta = json.load(open(os.path.join(REF, key, 'meta.json')))['grid']
    chm = np.load(os.path.join(REF, key, 'chm.npy')).astype(np.float32); n = meta['n']; c = meta['cell']
    N = int(math.ceil(size / cell)); bits = np.zeros(N * N, np.uint8)
    can = (chm >= hmin)
    for j in range(N):
        for i in range(N):
            e0, e1, n0, n1 = i * cell, (i + 1) * cell, j * cell, (j + 1) * cell
            c0, c1 = int((e0 - meta['west']) / c), int(math.ceil((e1 - meta['west']) / c))
            r0, r1 = int(n - (n1 - meta['south']) / c), int(math.ceil(n - (n0 - meta['south']) / c))
            blk = can[max(0, r0):max(0, r1), max(0, c0):max(0, c1)]
            if blk.size and blk.mean() >= share: bits[j * N + i] = 1
    packed = np.packbits(bits, bitorder='little')
    sys.stderr.write('woods mask: %d x %d cells of %d m, %.0f%% woods\n' % (N, N, cell, 100 * bits.mean()))
    return {'cell': cell, 'n': N, 'b': base64.b64encode(packed.tobytes()).decode()}

def woods_mask_box(size, cell=12, hmin=6, share=0.35, pad=480):
    """woods_mask in the explicit { e0, n0, nx, ny, cell, b } shape (game.js woodsMaskAt indexes that shape by nx; the bare
    { cell, n } shape reads one cell everywhere there, see FINDINGS), and reaching pad m past the survey so the land just past the
    square follows the real woods too (within the canopy model's own 500 m margin)"""
    import numpy as np, base64
    meta = json.load(open(os.path.join(REF, key, 'meta.json')))['grid']
    chm = np.load(os.path.join(REF, key, 'chm.npy')).astype(np.float32); n = meta['n']; c = meta['cell']
    e0 = n0 = -pad; N = int(math.ceil((size + 2 * pad) / cell)); bits = np.zeros(N * N, np.uint8)
    can = (chm >= hmin)
    for j in range(N):
        for i in range(N):
            ea, eb, na, nb = e0 + i * cell, e0 + (i + 1) * cell, n0 + j * cell, n0 + (j + 1) * cell
            c0, c1 = int((ea - meta['west']) / c), int(math.ceil((eb - meta['west']) / c))
            r0, r1 = int(n - (nb - meta['south']) / c), int(math.ceil(n - (na - meta['south']) / c))
            blk = can[max(0, r0):max(0, r1), max(0, c0):max(0, c1)]
            if blk.size and blk.mean() >= share: bits[j * N + i] = 1
    packed = np.packbits(bits, bitorder='little')
    sys.stderr.write('woods mask: %d x %d cells of %d m from %d,%d, %.0f%% woods\n' % (N, N, cell, e0, n0, 100 * bits.mean()))
    return {'e0': e0, 'n0': n0, 'nx': N, 'ny': N, 'cell': cell, 'b': base64.b64encode(packed.tobytes()).decode()}

def strip_r20():
    d['trees'] = [t for t in d.get('trees', []) if t.get('r20') != 'azalea']
    he = d.get('holeEdits') or {}
    for k in ('canopy', 'azaleas'): he.pop(k, None)
    d.pop('woodsMask', None)
    if not he: d.pop('holeEdits', None)
    d['paint'] = [p for p in d.get('paint', []) if not p.get('r20')]

def osm_paint(boxes, kinds):
    """greens, tees, bunkers and lawns from OpenStreetMap (via Overture, cached by look_ref.py) whose middle is inside one of boxes"""
    o = json.load(open(os.path.join(REF, key, 'osm.json'))); out = []
    for f in o:
        if f['cls'] not in kinds: continue
        p = f['p'][0]; xs, ys = p[0:-2:2], p[1:-2:2]
        if len(xs) < 3: continue
        e, n = sum(xs) / len(xs), sum(ys) / len(ys)
        if not any(b[0] <= e <= b[1] and b[2] <= n <= b[3] for b in boxes): continue
        q = [round(v, 1) for v in p[:-2]]
        out.append((kinds[f['cls']], q))
    order = {'lawn': 0, 'fairway': 1, 'tee': 2, 'green': 3, 'sand': 4}
    out.sort(key=lambda t: order[t[0][0]])
    return [dict(p=q, colour=k[1], edge=k[2], r20=1) for k, q in out]


if key == 'augusta':
    C = course(); SIZE = C['size']
    strip_r20()
    T = d['theme']
    # 1. no checkerboard: Augusta's fairways are mown green to tee, one even tone (scenery research 2.1 / 4.1); fairway2 is the
    #    checker's second colour, so it matches the fairway, with the first cut barely darker
    T['fairway'] = '#8fcb5a'; T['fairway2'] = '#8cc858'; T['first'] = '#84c053'
    # 2. pines darker and bluer (loblolly, research: #4d8f45 family; round 18's read young and bright)
    pines = ['#4a8a44', '#55954a', '#427d40']; T['pine'] = pines
    for r in d['trees']:
        if r['kit'] == 'pine-tall': r['foliage'] = pines
    d['backTrees']['kits'][0]['foliage'] = pines
    # 3. pine straw: rust brown, as photographed (research: #b8743f lit, #8f5a33 in shade). The game tones the native band 40% and
    #    the woods floor 50% toward the rough (nativeC / themeFor), which turned round 18's #bd7d48 olive-khaki; these values land
    #    on ~#a0643a (band) and ~#94603a (woods floor) after that toning
    # the game leans the native band 40% and the woods floor 50% toward the rough by default (nativeC / themeFor), which turned
    #    round 18's #bd7d48 olive-khaki; round 20's `tone` / `woodsTone` (game.js, default as before) lets the file keep its straw
    d['native'].update(colour='#a3653b', alt='#8f5833', tone=0.12); d['woods'] = '#9a5f38'; d['woodsTone'] = 0.12
    T['straw'] = '#a5683d'
    # 4. the flower beds: round 18's flat pink ovals (Taylor's "hot pink ovals") become banks of 3D azalea shrubs standing in a
    #    dark mulch bed; Founders Circle's yellow bed (a real flat bed of flowers) and the Par 3 ponds stay
    az = beds_to_azaleas(C, {'#c9559a': '#e0457b'})
    # 5. the woods the survey's tree list missed (canopy_fill.py, Meta / WRI canopy height)
    cn = canopy()
    d['holeEdits'] = dict(d.get('holeEdits') or {}, canopy={'addTrees': cn}, azaleas={'addTrees': az})
    # 5b. and past the holes, the land's woods where the real woods are (Augusta Country Club's pines south of Amen Corner, the
    #     woods round the Par 3 course; lawns, the range and parking open)
    d['woodsMask'] = woods_mask(SIZE)
    # 6. the Par 3 course (nine holes over Ike's Pond and DeSoto Springs Pond) and the members' short game area east of the
    #    clubhouse, from OpenStreetMap: they were plain lawn
    G = {'green': ('green', '#a6da6a', '#90ca56'), 'tee': ('tee', '#97d05c', '#86c252'), 'bunker': ('sand', '#fbfaf4', '#d8d2bf'),
         'fairway': ('fairway', '#8fcb5a', '#84c053')}
    d['paint'] += osm_paint([(1215, 1500, 820, 1200)], G)
    # 7. past the surveyed square: a pine wall, not a pale lawn with a tree every 100 m (look.js overheads and the flyover: "flat
    #    untextured land past the edge"; research 2: "pines, pines, pines... the skyline is a pine-top line", loblolly 25-35 m).
    #    More, taller back trees, and the far land toned toward the woods' shade so what shows between them reads as canopy
    d['backTrees'].update(n=3200, h=[24, 36], clump=-0.4); d['light'].update(fogNear=600, fogFar=2600)
    T['land'] = '#3f7438'; T['far'] = '#44803f'
    sys.stderr.write('augusta: %d azaleas, %d canopy trees, %d paint\n' % (len(az), len(cn), len(d['paint'])))
    save()

if key == 'sage-valley':
    C = course(); SIZE = C['size']
    strip_r20()
    T = d['theme']
    # 1. stripes along the line, no checkerboard (research 2: "Augusta-style... no checkerboard")
    T['fairway2'] = '#94cb58'   # within 2 levels of the fairway: the crosswise bands (the checker) all but gone, the lengthwise stripes stay
    # 2. pine straw that reads as straw (research: #b9824f lit, #9a6c42 in shade), not olive (the 40-50% toning toward the rough)
    d['native'].update(colour='#a86f42', alt='#946038', tone=0.12); d['woods'] = '#9c6640'; d['woodsTone'] = 0.12
    # 3. pines a shade darker (research palette #4f8f46 #5c9b4e #437f3e #68a250)
    pines = ['#4c8c45', '#58964c', '#427d3d', '#62a04f']; T['pine'] = pines
    for r in d['trees']:
        if r['kit'] == 'pine-tall': r['foliage'] = pines
    d['backTrees']['kits'][0]['foliage'] = pines
    # 4. the flower beds by the tees and round the clubhouse: azalea banks (pinks, magenta, white) instead of flat ovals; the
    #    research's lavender redbud pink #c86aa8 and #c93a7a magenta become the nearest azalea colours
    az = beds_to_azaleas(C, {'#c86aa8': '#f06ba8', '#c93a7a': '#e0457b', '#e2569a': '#e0457b', '#f08cbc': '#f06ba8', '#fbfaf4': '#f3eeee'})
    # 5. the canopy the survey's tree list leaves out
    cn = canopy(['--spacing', '1.15', '--hmin', '12', '--band', '130'])   # fewer than Augusta: the survey has 7,340 crowns and Helene (2024) thinned the woods since; research: don't add many
    d['holeEdits'] = dict(d.get('holeEdits') or {}, canopy={'addTrees': cn}, azaleas={'addTrees': az})
    d['woodsMask'] = woods_mask(SIZE)
    # 6. past the surveyed square: the next hill's pine tops (research: "the visible horizon everywhere is tree tops on the next
    #    hill"), not a pale haze with ghost trees: more, taller back trees, far land toned to the woods, fog a little further out
    d['backTrees'].update(n=2800, h=[22, 32], clump=-0.4)
    T['land'] = '#44783c'; T['far'] = '#477c40'; d['light'].update(fogNear=550, fogFar=2300)
    # 7. lakes a shade darker (research 4: dark pine-framed lakes, #4f9fb0 / #2b6c84)
    T['water'] = '#4f9fb0'; T['waterDeep'] = '#2b6c84'
    sys.stderr.write('sage-valley: %d azaleas, %d canopy trees\n' % (len(az), len(cn)))
    save()

if key == 'pebble-beach':
    C = course(); strip_r20()
    # the woods the survey's tree list missed (look.js truth: tree cover near the holes 0.17 game vs 0.29 real); the file's rules
    # give them cypress near the shore, Monterey pine inland, eucalyptus on the hill behind 2 and 15
    cn = canopy(['--spacing', '1.0', '--hmin', '8'])
    d['holeEdits'] = dict(d.get('holeEdits') or {}, canopy={'addTrees': cn})
    sys.stderr.write('pebble-beach: %d canopy trees\n' % len(cn))
    save()

if key == 'cypress-point':
    C = course(); strip_r20()
    # the woods the survey's tree list missed (look.js truth: 12% of the ground near the holes under real canopy with no tree
    # drawn): the Monterey pine forest of 3-6 and 10-11 and the cypress near the sea, by the file's own rules
    cn = canopy(['--spacing', '1.0', '--hmin', '8'])
    d['holeEdits'] = dict(d.get('holeEdits') or {}, canopy={'addTrees': cn})
    sys.stderr.write('cypress-point: %d canopy trees\n' % len(cn))
    save()

if key == 'sawgrass-stadium':
    C = course(); SIZE = C['size']; strip_r20()
    T = d['theme']
    # 1. pine straw that reads as rust (research: "#a5633a, the course's second colour after green... the aerials are half rust");
    #    the game leans the native band 40% and the woods floor 50% toward the rough by default, which turned it olive-brown
    d['native'].update(colour='#a5633a', alt='#93583a', tone=0.12); d['woods'] = '#9c5c36'; d['woodsTone'] = 0.3; T['straw'] = '#a5633a'
    #    (the woods floor leans 30% to the rough: rust at 0.12 turned the high views mostly orange, where the canopy shows green)
    # 2. lengthwise stripes, not a checker (research 2: "straight lengthwise fairway stripes... not checkerboard"); rough darker and
    #    bluer than the fairway (overseed: "strong contrast in every photo")
    T['fairway2'] = '#8fc952'; T['rough'] = '#5f9a3c'; T['rough2'] = '#589238'; T['deep'] = '#4c7d33'
    # 3. lakes darker and greener (research: tea-olive in shade, #3d6a7c / #29475a; the game's were Caribbean teal)
    T['water'] = '#3f7884'; T['waterDeep'] = '#2a4f5e'
    # 4. the woods the survey's tree list missed, and past the holes the land's woods where the real woods are
    cn = canopy(['--spacing', '1.0', '--hmin', '10'])
    d['holeEdits'] = dict(d.get('holeEdits') or {}, canopy={'addTrees': cn})
    d['woodsMask'] = woods_mask(SIZE)
    # 5. past the surveyed square: a pine wall (research 4.1: "a near tree wall... canopy tops 20-30 m with pine crowns poking above;
    #    nothing above the treeline"), far land toned to the woods
    d['backTrees'].update(n=2800, h=[20, 30], clump=-0.4)
    T['land'] = '#3f6338'; T['far'] = '#46683e'; d['light'].update(fogNear=550, fogFar=2400)
    sys.stderr.write('sawgrass-stadium: %d canopy trees\n' % len(cn))
    save()

if key in ('torrey-south', 'torrey-north'):
    C = course(); strip_r20()
    # the Torrey pines and eucalyptus the survey's tree list missed (short, wind-shaped crowns: from 6 m); the file's rules give
    # them their kits (torrey-pine by the cliff and for wide crowns, eucalyptus for the tall narrow ones)
    cn = canopy(['--spacing', '1.0', '--hmin', '6'])
    d['holeEdits'] = dict(d.get('holeEdits') or {}, canopy={'addTrees': cn})
    sys.stderr.write('%s: %d canopy trees\n' % (key, len(cn)))
    save()

if key == 'santaluz':
    C = course(); SIZE = C['size']; strip_r20()
    T = d['theme']
    # 1. stripes, not checkers (research 4.9): fairway2 within a shade of the fairway
    T['fairway2'] = '#90bd4d'
    # 2. the oaks along the draws and the eucalyptus groves the survey's tree list missed (low wide oaks: from 5 m)
    cn = canopy(['--spacing', '1.0', '--hmin', '5'])
    # 3. sage mounds in the gold native grass (research 4.2: "grey-green sage mounds (#8f9476) scattered in it, denser on steep
    #    slopes... this one change does most of the work"; look.js: 45% of 14's high view flat tan): low shrubs 1-1.6 m, in clumps,
    #    in the native band 26-90 m off the fairways, greens and tees, clear of bunkers and water
    import numpy as np, cv2
    cell = 2.0; N = int(SIZE / cell); fm = np.zeros((N, N), np.uint8); bw = np.zeros((N, N), np.uint8)
    for P in C['feat']: cv2.fillPoly(fm, [np.round(np.array(P).reshape(-1, 2) / cell).astype(np.int32)], 1)
    for P in C['bunk'] + C['water']: cv2.fillPoly(bw, [np.round(np.array(P).reshape(-1, 2) / cell).astype(np.int32)], 1)
    df = cv2.distanceTransform(1 - fm, cv2.DIST_L2, 5) * cell; db = cv2.distanceTransform(1 - bw, cv2.DIST_L2, 5) * cell
    SG = [('#8f9476', 1.05), ('#a3a58a', 1.25), ('#7a8460', 1.45)]
    sage = []; st = 15.0; y = st / 2; row = 0
    while y < SIZE:
        x = st / 2 + (st / 2 if row & 1 else 0)
        while x < SIZE:
            jx, jy = x + (h01(x, y) - 0.5) * 7, y + (h01(y, x) - 0.5) * 7
            i, j = int(jx / cell), int(jy / cell)
            if 0 <= i < N and 0 <= j < N and 26 <= df[j, i] <= 90 and db[j, i] > 4:
                clump = math.sin(jx * 0.021 + 1.3) * math.sin(jy * 0.017 + 0.4) + 0.6 * math.sin((jx + jy) * 0.043)
                if clump > 0.2:
                    k = int(h01(jx * 3.1, jy) * 3); sage.append([round(jx, 1), round(jy, 1), SG[k][1], round(0.9 + 0.7 * h01(jy, jx * 1.9), 2), 0])
            x += st
        y += st * 0.87; row += 1
    d['trees'] = [{'kit': 'shrub', 'when': {'hMin': h - 0.09, 'hMax': h + 0.09}, 'foliage': [c], 'trunk': '#6b6350', 'r20': 'azalea'} for c, h in SG] + d['trees']
    d['holeEdits'] = dict(d.get('holeEdits') or {}, canopy={'addTrees': cn}, azaleas={'addTrees': sage})
    sys.stderr.write('santaluz: %d canopy trees, %d sage mounds\n' % (len(cn), len(sage)))
    save()

if key == 'grey-oaks-palm':
    C = course(); strip_r20()
    # 1. tall crowns are palms and oaks, not pines (research 5.2: "under the current rule, 26% of the surveyed crowns (over 13 m)
    #    would turn into pines... only crowns inside the woods outlines and over 13 m are slash pines"; a narrow crown (r < 4 m) is
    #    a palm: coconut near water, royal if taller than 14 m, sabal elsewhere; wide crowns are live oaks). The round 18 rules
    #    also made every crown over 15 m by 9, 14 and 17 a pine, which stood bare dark trunks by the greens and in the waste sand
    R = d['trees']; byk = lambda k, i=0: [r for r in R if r['kit'] == k][i]
    royal, pine, coco, sabal, fan, oak = byk('palm-royal'), byk('pine-tall'), byk('palm-coconut'), byk('palm-sabal'), byk('palm-fan'), byk('live-oak')
    club = R[0]
    d['trees'] = [club,
                  dict(royal, when={'holes': [10, 11, 18], 'hMin': 13, 'rMax': 4.5}, share=0.7),
                  dict(pine, when={'inWoods': True, 'hMin': 13}, share=0.8),
                  dict(coco, when={'nearWater': 30, 'rMax': 4, 'hMax': 16}, share=0.7),
                  dict(royal, when={'hMin': 14, 'rMax': 4}, share=0.8),
                  dict(sabal, when={'rMax': 4}, share=0.85),
                  dict(fan, when={'rMax': 4.5, 'hMax': 18}, share=0.5),
                  dict(oak, when={'rMin': 5}, share=0.9),
                  [r for r in R if r['kit'] == 'oak-round'][0]]
    # 2. the woods the survey's tree list missed (canopy height model), and the land past the holes as canopy where it is
    cn = canopy(['--spacing', '1.0', '--hmin', '8'])
    d['holeEdits'] = dict(d.get('holeEdits') or {}, canopy={'addTrees': cn})
    # 3. light: research 5.10 (fog 450-2,200 m, pale blue-white)
    d['light'].update(fogNear=450, fogFar=2200)
    sys.stderr.write('grey-oaks-palm: %d canopy trees\n' % len(cn))
if key == 'franklin-bridge':
    # Taylor's own photo of 18 (scenery/photos/franklin-bridge-18-taylor.jpg) is the reference: a deep-green, full hardwood wall,
    # small near-black conifers, darker fairways, a blue-grey pond that mirrors the sky. Round 18's crowns rendered pale lime.
    C = course(); SIZE = C['size']
    strip_r20()
    T = d['theme']
    leaves = ['#3f7a34', '#4a873c', '#376d30', '#548f45']
    T['leaves'] = leaves; T['fairway'] = '#8cc355'; T['fairway2'] = '#83ba4f'; T['first'] = '#7aaf48'
    T['water'] = '#5d8c9c'; T['waterDeep'] = '#355f6e'
    T['fairway'] = '#86bd50'; T['fairway2'] = '#7db44a'
    # the tree wall reads dark and close in the photo, not hazed: fog pushed out
    d['light'].update(fogNear=600, fogFar=2400)
    for r in d['trees']:
        if r['kit'] == 'sycamore': r['foliage'] = ['#5a9346', '#4d863d']          # pale trunks stay; crowns no longer lime
        elif r['kit'] == 'willow': r['foliage'] = ['#6a9a4c', '#5e8f44']
        elif r['kit'] == 'oak-round': r['foliage'] = leaves
        elif r['kit'] == 'cedar-column': r['foliage'] = ['#2f5a2e', '#2a502a']
    for k in d['backTrees']['kits']:
        if k['kit'] == 'oak-round': k['foliage'] = leaves
        elif k['kit'] == 'sycamore': k['foliage'] = ['#5a9346', '#4d863d']
        elif k['kit'] == 'cedar-column': k['foliage'] = ['#2f5a2e', '#2a502a']
        elif k['kit'] == 'willow': k['foliage'] = ['#6a9a4c']
    # the riverbank woods the survey's tree list missed (look.js truth: game cover near the holes 0.08, real 0.22; the Harpeth's
    # wooded banks south and west of 18, 1-4 and 12-14), and past the holes the filled-in woods follow the real canopy
    cn = canopy(['--hmin', '10', '--spacing', '1.25'])
    d['holeEdits'] = dict(d.get('holeEdits') or {}, canopy={'addTrees': cn})
    d['woodsMask'] = woods_mask_box(SIZE)
    sys.stderr.write('franklin-bridge: %d canopy trees\n' % len(cn))
    save()

if key in ('legends-north', 'legends-south'):
    # suburban Middle Tennessee parkland in high summer, the same season as Franklin Bridge and the Little Course
    C = course(); SIZE = C['size']
    strip_r20()
    # 1. no autumn crowns in a summer course: round 18's 6% of orange / red oaks (the research's "October" idea, meant as an
    #    option) read as stray colour among green grass and green trees (look.js sheets: orange and red blobs on 1, 6, 12)
    d['trees'] = [r for r in d['trees'] if not (r['kit'] == 'oak-round' and r.get('foliage', [''])[0] == '#c98a34')]
    # 2. the small flowering trees: no flat pink bloom blobs (look.js: "a flowering tree drawn as a flat-coloured blob" on 1's
    #    green view and in 74 opening frames); in July the redbuds and dogwoods are green
    for r in d['trees']:
        if r['kit'] == 'flowering': r.pop('bloom', None); r['foliage'] = ['#5a9842', '#4f8c3c']
    # 3. the clubhouse flower beds (real: red and pink annuals) toned from hot pink to the deep red / rose of bedding plants
    #    (look.js after a first try at toning them: still flat pink strips by the clubhouse) -> as at Augusta, the beds become dark
    #    mulch with low flowering shrubs standing in them (red / rose), so they read as plants, not paint
    az = beds_to_azaleas(C, {'#c8384a': '#e0457b', '#e05a86': '#f06ba8'})
    # 4. hardwoods a shade deeper, like Taylor's Franklin Bridge photo (same county, same trees)
    leaves = ['#4b8a3a', '#558f40', '#437d35', '#5c9645', '#4c8239']
    d['theme']['leaves'] = leaves
    for r in d['trees']:
        if r['kit'] == 'oak-round': r['foliage'] = leaves
    d['backTrees']['kits'][0]['foliage'] = leaves
    # 5. the woods the survey's list missed near the holes, and the land past them following the real canopy
    cn = canopy(['--hmin', '10', '--spacing', '1.25'])
    d['holeEdits'] = dict(d.get('holeEdits') or {}, canopy={'addTrees': cn}, azaleas={'addTrees': az})
    d['woodsMask'] = woods_mask_box(SIZE)
    sys.stderr.write('%s: %d canopy trees, %d bed shrubs\n' % (key, len(cn), len(az)))
    save()

def split_footprint(s, parts, heights, facing_pt, wall=None):
    """one long footprint (an OSM outline) as `parts` blocks cut across its long axis, each its own oriented rectangle with a hip
    roof and its own height, the polygon started on the side facing facing_pt so the game's windows (60 a building, from the first
    edge) land on the face the player sees"""
    P = s['p']; xs, ys = P[0::2], P[1::2]; n = len(xs); ce, cn = sum(xs) / n, sum(ys) / n
    sxx = sum((x - ce) ** 2 for x in xs); syy = sum((y - cn) ** 2 for y in ys); sxy = sum((x - ce) * (y - cn) for x, y in zip(xs, ys))
    th = 0.5 * math.atan2(2 * sxy, sxx - syy); ax = (math.cos(th), math.sin(th)); pp = (-ax[1], ax[0])
    A = [(x - ce) * ax[0] + (y - cn) * ax[1] for x, y in zip(xs, ys)]; Q = [(x - ce) * pp[0] + (y - cn) * pp[1] for x, y in zip(xs, ys)]
    a0, a1 = min(A), max(A); fq = (facing_pt[0] - ce) * pp[0] + (facing_pt[1] - cn) * pp[1]
    out = []
    for k in range(parts):
        s0, s1 = a0 + (a1 - a0) * k / parts, a0 + (a1 - a0) * (k + 1) / parts
        qs = [q for a, q in zip(A, Q) if s0 - 6 <= a <= s1 + 6] or Q
        q0, q1 = min(qs), max(qs)
        if q1 - q0 > 45: q0, q1 = (q1 - 40, q1) if fq > 0 else (q0, q0 + 40)
        pt = lambda a, q: [round(ce + a * ax[0] + q * pp[0], 1), round(cn + a * ax[1] + q * pp[1], 1)]
        # corners, anticlockwise in the map frame, first edge along the facing side
        if fq > 0: R = [pt(s0, q1), pt(s0, q0), pt(s1, q0), pt(s1, q1)]; R = [R[3], R[0], R[1], R[2]]
        else: R = [pt(s0, q0), pt(s1, q0), pt(s1, q1), pt(s0, q1)]
        ar = sum(R[i][0] * R[(i + 1) % 4][1] - R[(i + 1) % 4][0] * R[i][1] for i in range(4))
        if ar < 0: R = [R[1], R[0], R[3], R[2]]
        b = dict(s); b['p'] = [v for c in R for v in c]; b['h'] = heights[k]; b['roof'] = 'hip'; b['roofH'] = 3; b['windows'] = True
        # every block keeps the outline's name: the game draws windows only on named buildings or ones 10 m+, and its light mode
        # drops unnamed ones under 9 m; an unnamed outline gets a plain label for the same reason
        b['name'] = s.get('name') or 'Links building'
        if wall: b['colours'] = dict(s.get('colours') or {}, **wall)
        out.append(b)
    return out

if key == 'old-course':
    C = course(); SIZE = C['size']
    strip_r20()
    # 1. The Old Course Hotel: one 230 m long, 22 m tall flat-walled outline with a flat roof (more than 24 corners, so no hip) and,
    #    the game drawing at most 60 windows a building, almost no windows: from 2 and 17 it read as a long blank beige wall
    #    (round 20 play notes). Overture gives it 12 m; the real hotel is five storeys under a slate roof, stepping down at the ends.
    #    Now six blocks along its length, 9-16 m, hip roofs, windows on the course side (toward the Road Hole)
    H = [s for s in d['structures'] if s.get('name') == 'The Old Course Hotel']
    if H:
        h = H[0]; i = d['structures'].index(h)
        blocks = split_footprint(h, 6, [10, 14, 16, 16, 14, 9], (1146, 442), wall={'wall': '#e9e1cd', 'roof': '#555b5a', 'window': '#3a4149'})
        d['structures'][i:i + 1] = blocks
    # 1b. every other long low outline (60 m+: the Links Practice Centre behind 2's green, the greenkeeping sheds, the long
    #     clubhouse blocks) the same way: blocks of ~35 m with their windows on the side facing the nearest Old Course hole, so a
    #     row of them reads as buildings, not one blank wall (it showed behind 2's green as a flat beige band, windows only at one end)
    lines = [h['line'] for h in json.loads(subprocess.run(['node', '-e', "console.log(JSON.stringify(require(require('path').resolve(process.argv[1])).holes.map((h)=>({line:h.line}))))", COURSE], capture_output=True, text=True, check=True).stdout)]
    def nearest_line_pt(e, n):
        best = None
        for L in lines:
            for i in range(0, len(L), 2):
                dd = (L[i] - e) ** 2 + (L[i + 1] - n) ** 2
                if best is None or dd < best[0]: best = (dd, (L[i], L[i + 1]))
        return best[1]
    keep_whole = ('Hamilton Grand', 'The Royal and Ancient clubhouse')
    out = []; nsplit = 0
    for st in d['structures']:
        if st.get('kind') == 'footprint' and st.get('name') not in keep_whole and not (st.get('colours') or {}).get('wall') == '#e9e1cd':
            xs, ys = st['p'][0::2], st['p'][1::2]; L = max(max(xs) - min(xs), max(ys) - min(ys))
            if L >= 60 and (st.get('h') or 6) >= 5:
                k = int(math.ceil(L / 35)); h0 = st.get('h') or 6
                hs = [round(h0 + (0.8 if i % 2 else -0.4), 1) for i in range(k)]
                out += split_footprint(st, k, hs, nearest_line_pt(sum(xs) / len(xs), sum(ys) / len(ys))); nsplit += 1; continue
        out.append(st)
    d['structures'] = out
    sys.stderr.write('old-course: %d more long outlines split\n' % nsplit)
    # 2. The neighbouring links (New, Jubilee, Eden, Strathtyrum, the Balgove) were plain tan land round the Old Course (look.js:
    #    "flat untextured tan ground" over half of every overhead; truth: tan where the real place is green). Their fairways,
    #    greens, tees and bunkers from OpenStreetMap, painted in the Old Course's own colours, away from the Old Course's own shapes
    T = d['theme']
    G = {'fairway': ('fairway', T['fairway'], T['first']), 'green': ('green', T['green'], T['fringe']), 'tee': ('tee', T['tee'], T['first']),
         'bunker': ('sand', T['sand'], T['sandRim'])}
    allp = osm_paint([(-200, SIZE + 200, -200, SIZE + 200)], G)
    own = C['feat'] + C['bunk']
    def near_own(q):
        xs, ys = q[0::2], q[1::2]; e, n = sum(xs) / len(xs), sum(ys) / len(ys)
        return any(inside(P, e, n) or seg_d(P, e, n) < 25 for P in own)
    keep = [p for p in allp if not near_own(p['p'])]
    d['paint'] += keep
    sys.stderr.write('old-course: hotel in %d blocks, %d neighbouring links shapes painted (of %d OSM)\n' % (len(blocks) if H else 0, len(keep), len(allp)))
    save()

if key in ('royal-melbourne-west', 'royal-melbourne-composite'):
    # a heath-and-sand island in a leafy bayside suburb (research 1 and 4). look.js truth: tree cover near the holes 0.04 in the game
    # against 0.18 real (Meta canopy), and the suburb's rows of orange-brick, tile-roofed houses stood in the open, seen from the
    # tees (6W) as a bright orange band; real streets are gum- and paperbark-lined, roofs glimpsed through trees
    C = course(); SIZE = C['size']
    strip_r20()
    # 1. the gums and tea-tree the survey's list missed near the holes (the course's own copses: the 3E manna gums, the 6W heath
    #    corner), and the land past them following the real canopy
    cn = canopy(['--hmin', '7', '--spacing', '1.1'])
    d['holeEdits'] = dict(d.get('holeEdits') or {}, canopy={'addTrees': cn})
    # no woods mask here: the suburb's real canopy (Meta) is gardens and street trees, under 35% of almost every 12 m cell (16% of
    # cells even at 15% of 5 m+), so a mask left the suburb open and look.js's flat ground went up (overheads 31-32% -> 34-39%);
    # the game's own woods fill (half the land) stays
    # 2. the suburb: twice the street and garden trees, and the brightest orange brick toned to the red-brown of 1950s-70s
    #    Melbourne brick veneer (the research's palette had three orange walls of five)
    nh = 0
    for s in d['structures']:
        if s.get('kind') == 'houses':
            s['trees'] = min(int(s.get('n') or 0) * 2, int(round((s.get('trees') or 0) * 2))) or s.get('trees'); nh += 1
            C2 = s.get('colours') or {}
            C2['walls'] = ['#a8735c' if w == '#c98f6e' else '#9a5f4b' if w == '#b9775a' else w for w in C2.get('walls', [])]
    sys.stderr.write('%s: %d canopy trees, %d house rows\n' % (key, len(cn), nh))
    save()
