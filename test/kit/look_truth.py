"""Compare one hole's top-down game renders with the real place (called by test/kit/look.js; reference from look_ref.py).

  python3 -I test/kit/look_truth.py HOLE_DIR REF_DIR OUT_PNG

HOLE_DIR: full.png, trees.png, bld.png, ground.png (north-up orthographic renders of course map square e0..e0+s, n0..n0+s)
and region.json. REF_DIR: s2.png, chm.npy, bld.json, osm.json, meta.json (look_ref.py). Writes HOLE_DIR/truth.json and the
side-by-side picture OUT_PNG: real (Sentinel-2) | game | differences.

Scores (thresholds named below, with the reason):
  trees     game tree cover vs Meta canopy height >= CANOPY_M, compared in BLOCK x BLOCK m blocks: a block is "extra" when the
            game covers TREE_DIFF more of it than the real canopy does, "missing" the other way round. Near the hole (within
            NEAR_M of the line of play) and in all of the picture.
  buildings every Overture building of BLD_MIN m2 or more in the picture whose footprint the game's structures cover less than
            BLD_COVER of (6 m of slack): missing. Named or big (>= BLD_BIG m2) ones are reported one by one.
  ground    the real place's colour (Sentinel-2) vs the game's in BLOCK m blocks with no real trees or buildings: a block that is
            green in reality (excess green EXG_GREEN) and bare tan / brown in the game (EXG_BARE) is "bare where it's green";
            per surface (fairway, green, bunker, water, rough from the OpenStreetMap outlines) the mean colours side by side.
  shapes    the game's own ground render classified by its own palette (each surface's median colour where the map says that
            surface) against the OpenStreetMap outlines: IoU per surface and the biggest places where they disagree.
"""
import sys, os, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd

CANOPY_M = 3.0
BLOCK = 20            # metres
TREE_DIFF = 0.45      # share of a block
NEAR_M = 120          # metres from the line of play
TREE_NEAR = (0.10, 0.20)   # share of the near zone's blocks that disagree: low, med
TREE_BLOB = (4000, 15000)  # m2 of one connected disagreement: low, med
BLD_MIN, BLD_BIG, BLD_COVER = 60, 600, 0.2
EXG_GREEN = 0.06
BARE_AREA = (5000, 20000)  # m2 of "bare where it's green": low, med
SHAPE_IOU = (0.75, 0.55)   # IoU under: low, med
SHAPE_BLOB = 300           # m2: smallest listed shape disagreement
CELL = 2

hd, rd, outp = sys.argv[1], sys.argv[2], sys.argv[3]
R = json.load(open(os.path.join(hd, 'region.json')))
M = json.load(open(os.path.join(rd, 'meta.json'))); G = M['grid']
e0, n0, S = R['e0'], R['n0'], R['s']; n = int(round(S / CELL)); e1, n1 = e0 + S, n0 + S
F = R['frame']

def gimg(name, mode, resample):
    im = Image.open(os.path.join(hd, name)).convert('RGB').resize((n, n), resample)
    return np.asarray(im).astype('f4')
full = gimg('full.png', 'RGB', Image.BOX)
grd = gimg('ground.png', 'RGB', Image.BOX)
def gmask(name):   # anything drawn (the white override is tinted by instance colours): share of each 2 m cell covered
    a = np.asarray(Image.open(os.path.join(hd, name)).convert('RGB')).max(2) > 10
    return np.asarray(Image.fromarray((a * 255).astype('u1')).resize((n, n), Image.BOX)).astype('f4') / 255.0
gtree = gmask('trees.png')
gbld = gmask('bld.png') > 0.3

# reference crop (reference grid: row 0 = north edge; local e from G.west)
c0 = int(round((e0 - G['west']) / CELL)); r0 = int(round((G['west'] + G['n'] * CELL - n1) / CELL))
def crop(a):
    out = np.zeros((n, n) + a.shape[2:], a.dtype) if a.dtype != np.float32 else np.full((n, n) + a.shape[2:], np.nan, 'f4')
    rr0, cc0 = max(0, r0), max(0, c0); rr1, cc1 = min(a.shape[0], r0 + n), min(a.shape[1], c0 + n)
    if rr1 > rr0 and cc1 > cc0: out[rr0 - r0:rr1 - r0, cc0 - c0:cc1 - c0] = a[rr0:rr1, cc0:cc1]
    return out
s2 = crop(np.asarray(Image.open(os.path.join(rd, 's2.png')).convert('RGB')).astype('f4')) if os.path.exists(os.path.join(rd, 's2.png')) else None
chm = crop(np.load(os.path.join(rd, 'chm.npy')).astype('f4')) if os.path.exists(os.path.join(rd, 'chm.npy')) else None

# cell centres in map coords, hole-frame helpers
ee = e0 + (np.arange(n) + 0.5) * CELL; nn_ = n1 - (np.arange(n) + 0.5) * CELL
EE, NN = np.meshgrid(ee, nn_)
def hole_xz(e, nv): return (-(e - F['oE']) * F['fN'] + (nv - F['oN']) * F['fE'], (e - F['oE']) * F['fE'] + (nv - F['oN']) * F['fN'])
def where(e, nv):
    x, z = hole_xz(e, nv)
    side = 'left' if x > 0 else 'right'
    return f"{int(round(z))} m from the tee, {int(round(abs(x)))} m {side} of the tee line"
def to_px(e, nv): return ((e - e0) / CELL, (n1 - nv) / CELL)

# distance to the line of play
line = np.array(R['line']).reshape(-1, 2)
from scipy.spatial import cKDTree
dense = []
for a, b in zip(line[:-1], line[1:]):
    L = max(1, int(np.hypot(*(b - a)) / 2)); dense += [a + (b - a) * t for t in np.linspace(0, 1, L, endpoint=False)]
dense.append(line[-1]); kd = cKDTree(np.array(dense))
dline = kd.query(np.c_[EE.ravel(), NN.ravel()])[0].reshape(n, n)
near = dline <= NEAR_M
survey = (EE >= 0) & (NN >= 0) & (EE <= G['size']) & (NN <= G['size'])

# rasterise outlines
def rast(polys, val=1, img=None):
    im = img or Image.new('L', (n, n), 0); d = ImageDraw.Draw(im)
    for P in polys:
        rings = P if isinstance(P[0], list) else [P]
        for k, ring in enumerate(rings):
            pts = [to_px(ring[i], ring[i + 1]) for i in range(0, len(ring) - 1, 2)]
            if len(pts) >= 3: d.polygon(pts, fill=val if k == 0 else 0)
    return im
osm = json.load(open(os.path.join(rd, 'osm.json'))) if os.path.exists(os.path.join(rd, 'osm.json')) else []
CLS = {'green': 'green', 'fairway': 'fairway', 'tee': 'tee', 'bunker': 'bunker', 'rough': 'rough', 'water_hazard': 'water', 'lateral_water_hazard': 'water'}
WATER = {'lake', 'pond', 'river', 'stream', 'ocean', 'sea', 'reservoir', 'basin', 'canal', 'water', 'lagoon', 'bay', 'swimming_pool', 'fountain'}
order = ['golf_course', 'forest', 'rough', 'fairway', 'tee', 'green', 'water', 'bunker']
cls_img = {k: Image.new('L', (n, n), 0) for k in order}
for f in osm:
    c = f.get('cls') or ''; sub = f.get('sub') or ''
    k = CLS.get(c) or ('water' if (c in WATER or sub in ('water', 'ocean', 'lake', 'pond', 'river')) else None) or ('golf_course' if c in ('golf_course', 'driving_range') else None) or ('forest' if c in ('forest', 'wood') or sub == 'forest' else None)
    if k: rast([f['p']], 1, cls_img[k])
cmask = {k: np.asarray(v) > 0 for k, v in cls_img.items()}
label = np.zeros((n, n), 'i1') - 1
for i, k in enumerate(order): label[cmask[k]] = i
golf = cmask['golf_course'] | cmask['fairway'] | cmask['green'] | cmask['tee'] | cmask['bunker'] | cmask['rough']
blds = json.load(open(os.path.join(rd, 'bld.json'))) if os.path.exists(os.path.join(rd, 'bld.json')) else []

findings, metrics = [], {}
def fnd(sev, id_, what, score, **num): findings.append(dict(sev=sev, id=id_, what=what, score=score, numbers=num))
def blocks(a, k=BLOCK // CELL, fn=np.nanmean):
    m = (n // k) * k; b = a[:m, :m].reshape(m // k, k, m // k, k); return fn(b, axis=(1, 3))
k = BLOCK // CELL
up = lambda b: np.pad(np.kron(b, np.ones((k, k), bool)), ((0, n - b.shape[0] * k), (0, n - b.shape[1] * k)))
import warnings; warnings.simplefilter('ignore')

# ---------------- trees ----------------
over = np.zeros((n, n), bool); under = np.zeros((n, n), bool)
if chm is not None and np.isfinite(chm).mean() > 0.5:
    real = (np.nan_to_num(chm) >= CANOPY_M).astype('f4')
    gb, rb = blocks(gtree), blocks(real)
    ex, mi = (gb - rb) > TREE_DIFF, (rb - gb) > TREE_DIFF
    nb = blocks(near.astype('f4')) > 0.5
    over, under = up(ex), up(mi)
    bA = BLOCK * BLOCK
    metrics['trees'] = dict(game_cover=round(float(gb.mean()), 3), real_cover=round(float(rb.mean()), 3), near_game=round(float(gb[nb].mean()), 3) if nb.any() else None,
                            near_real=round(float(rb[nb].mean()), 3) if nb.any() else None, extra_m2=int(ex.sum() * bA), missing_m2=int(mi.sum() * bA),
                            near_extra_share=round(float(ex[nb].mean()), 3) if nb.any() else 0, near_missing_share=round(float(mi[nb].mean()), 3) if nb.any() else 0)
    T = metrics['trees']
    for kind, m, share in (('extra', ex, T['near_extra_share']), ('missing', mi, T['near_missing_share'])):
        lab, nl = nd.label(m); sizes = nd.sum(m, lab, range(1, nl + 1)) * bA if nl else []
        big = sorted([(s, i + 1) for i, s in enumerate(sizes)], reverse=True)[:3]
        spots = []
        for s, li in big:
            yy, xx = np.nonzero(lab == li); cy, cx = yy.mean() * k + k / 2, xx.mean() * k + k / 2
            e, nv = e0 + cx * CELL, n1 - cy * CELL; spots.append(dict(m2=int(s), at=[round(e), round(nv)], where=where(e, nv), near=bool(dline[min(n - 1, int(cy)), min(n - 1, int(cx))] <= NEAR_M)))
        sev = 'med' if share >= TREE_NEAR[1] or (spots and spots[0]['m2'] >= TREE_BLOB[1]) else 'low' if share >= TREE_NEAR[0] or (spots and spots[0]['m2'] >= TREE_BLOB[0]) else None
        if sev:
            txt = ('trees drawn where the real place has none' if kind == 'extra' else 'no trees drawn where the real place has trees')
            fnd(sev, 'truth-trees-' + kind, f"{txt}: {round(share * 100)}% of the ground within {NEAR_M} m of the hole, {int(m.sum() * bA / 10000 * 10) / 10} ha in the picture; biggest {spots[0]['m2'] if spots else 0} m2 at {spots[0]['where'] if spots else '-'} (game cover near the hole {T['near_game']}, real {T['near_real']})", share + (spots[0]['m2'] / 1e5 if spots else 0), spots=spots, **{k2: T[k2] for k2 in T})

# ---------------- buildings ----------------
miss_b = []; bmask_real = Image.new('L', (n, n), 0)
if blds:
    gdil = nd.binary_dilation(gbld, iterations=3)
    inpic = 0
    for b in blds:
        p = b['p']; xs, ys = p[0::2], p[1::2]
        if max(xs) < e0 or min(xs) > e1 or max(ys) < n0 or min(ys) > n1 or (b.get('area') or 0) < BLD_MIN: continue
        im = rast([p], 1); m = np.asarray(im) > 0
        if m.sum() < 3: continue
        inpic += 1; rast([p], 1, bmask_real)
        cov = float(gdil[m].mean())
        if cov < BLD_COVER:
            ce, cn = float(np.mean(xs)), float(np.mean(ys))
            miss_b.append(dict(area=b['area'], name=b.get('name'), cls=b.get('cls'), h=b.get('h'), cover=round(cov, 2), at=[round(ce), round(cn)], where=where(ce, cn), dline=int(kd.query([ce, cn])[0]), p=p))
    rb_ = np.asarray(bmask_real) > 0
    lab, nl = nd.label(gbld & ~nd.binary_dilation(rb_, iterations=5)); extra = [int(s * 4) for s in nd.sum(np.ones_like(lab), lab, range(1, nl + 1))] if nl else []
    metrics['buildings'] = dict(real_in_picture=inpic, missing=len(miss_b), missing_m2=int(sum(b['area'] for b in miss_b)), game_extra_blobs_150m2=len([s for s in extra if s >= 150]))
    miss_b.sort(key=lambda b: (-(b['name'] is not None), -b['area']))
    for b in miss_b:
        if (b['name'] or b['area'] >= BLD_BIG) and b['dline'] <= 350:
            fnd('med' if (b['name'] or b['area'] >= 2 * BLD_BIG) and b['dline'] < 300 else 'low', 'truth-building-missing',
                f"real building not drawn: {b['name'] or (b['cls'] or 'building')} ({b['area']} m2{', ' + str(round(b['h'])) + ' m tall' if b.get('h') else ''}) at {b['where']}, {b['dline']} m from the line of play", b['area'] / 1000 + (2 if b['name'] else 0), at=b['at'], area=b['area'], name=b['name'])
    small = [b for b in miss_b if not ((b['name'] or b['area'] >= BLD_BIG) and b['dline'] <= 350)]
    if len(small) >= 8: fnd('low', 'truth-buildings-missing', f"{len(small)} more real buildings ({sum(b['area'] for b in small)} m2 in all) are not drawn within the picture (houses, shops, sheds; or over 350 m from the hole); nearest {min(b['dline'] for b in small)} m from the line of play", len(small) / 10, n=len(small))

# ---------------- ground colour vs the real place ----------------
bare_green = np.zeros((n, n), bool)
if s2 is not None and (s2.sum(2) > 0).mean() > 0.5:
    exg = lambda a: (2 * a[..., 1] - a[..., 0] - a[..., 2]) / np.maximum(1, a.sum(2))
    open_ = (np.nan_to_num(chm) < CANOPY_M if chm is not None else np.ones((n, n), bool)) & ~(np.asarray(bmask_real) > 0) & (gtree < 0.2) & ~gbld
    use = ~(np.asarray(bmask_real) > 0) & ~gbld & (s2.sum(2) > 0)
    rb = [blocks(np.where(use, s2[..., i], np.nan)) for i in range(3)]
    gbk = [blocks(np.where(use, full[..., i], np.nan)) for i in range(3)]
    R3, G3 = np.stack(rb, -1), np.stack(gbk, -1)
    ok = np.isfinite(R3).all(-1) & np.isfinite(G3).all(-1) & (blocks(use.astype('f4')) > 0.6)
    def hue(a):
        r, g, b = a[..., 0], a[..., 1], a[..., 2]; mx, mn = np.maximum(np.maximum(r, g), b), np.minimum(np.minimum(r, g), b); d = np.maximum(1e-6, mx - mn)
        h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
        return h, (mx - mn) / np.maximum(1, mx)
    hg, sg = hue(G3); hr, sr = hue(R3)
    # tan / olive / brown in the game (hue 20-64 deg, some colour) where the satellite sees green (hue 75-170, excess green)
    bg = ok & (hg >= 20) & (hg <= 64) & (sg > 0.25) & (hr >= 75) & (hr <= 170) & (exg(R3) > EXG_GREEN)
    bare_green = up(bg)
    area = int(bg.sum() * BLOCK * BLOCK)
    outs = bg & (blocks((~survey).astype('f4')) > 0.5)
    metrics['ground'] = dict(bare_where_green_m2=area, of_it_outside_survey_m2=int(outs.sum() * BLOCK * BLOCK), blocks_compared=int(ok.sum()))
    if area >= BARE_AREA[0]:
        lab, nl = nd.label(bg); sz = nd.sum(bg, lab, range(1, nl + 1)); li = int(np.argmax(sz)) + 1; yy, xx = np.nonzero(lab == li)
        cy, cx = yy.mean() * k + k / 2, xx.mean() * k + k / 2; e, nv = e0 + cx * CELL, n1 - cy * CELL
        gc = G3[lab == li].mean(0).round().astype(int).tolist(); rc = R3[lab == li].mean(0).round().astype(int).tolist()
        fnd('med' if area >= BARE_AREA[1] else 'low', 'truth-bare-where-green', f"the game shows bare tan / brown ground where the real place is green (forest, grass or fields): {round(area / 10000, 1)} ha in the picture ({round(metrics['ground']['of_it_outside_survey_m2'] / 10000, 1)} ha past the surveyed square); biggest patch {int(sz.max() * BLOCK * BLOCK)} m2 at {where(e, nv)} (game rgb {gc}, real rgb {rc} dark satellite scale)", area / 1e4, at=[round(e), round(nv)], game_rgb=gc, real_rgb=rc)
    # per surface colours (real and game), relative to each one's own fairway
    tab = {}
    er = lambda m: nd.binary_erosion(m, iterations=2)
    for nm in ('fairway', 'green', 'bunker', 'water', 'rough', 'tee'):
        m = er(cmask.get(nm, np.zeros((n, n), bool))) & open_
        if nm == 'rough': m = er(golf & ~cmask['fairway'] & ~cmask['green'] & ~cmask['tee'] & ~cmask['bunker'] & ~cmask['water']) & open_
        if m.sum() < {'bunker': 1500, 'water': 1000, 'green': 800, 'tee': 10**9}.get(nm, 200): continue   # 10 m satellite pixels blur small surfaces
        tab[nm] = dict(real=s2[m].mean(0).round().astype(int).tolist(), game=full[m].mean(0).round().astype(int).tolist(), cells=int(m.sum()))
    if 'fairway' in tab:
        fr, fg = np.array(tab['fairway']['real'], 'f4') + 1, np.array(tab['fairway']['game'], 'f4') + 1
        for nm, t in tab.items():
            rr, gg = np.array(t['real'], 'f4') / fr, np.array(t['game'], 'f4') / fg   # colour relative to the fairway, each in its own picture
            t['real_rel'] = [round(float(v), 2) for v in rr]; t['game_rel'] = [round(float(v), 2) for v in gg]
            d = float(np.abs(np.log(np.maximum(0.05, gg) / np.maximum(0.05, rr))).max())
            t['diff'] = round(d, 2)
            if nm == 'water' and not t['game'][2] > t['game'][0] + 10: continue   # not drawn as water there: truth-not-drawn-water says so
            if nm != 'fairway' and d > 0.45:
                fnd('low', 'truth-colour-' + nm, f"{nm} colour against the real place: relative to the fairway the game's {nm} is {t['game_rel']} (r,g,b) and the real one {t['real_rel']} (game rgb {t['game']}, satellite rgb {t['real']})", d, **t)
    metrics['colours'] = tab

# ---------------- shapes vs OpenStreetMap ----------------
mis = np.zeros((n, n), bool)
if osm:
    pal = {}
    for nm in ('fairway', 'green', 'bunker', 'water'):
        m = nd.binary_erosion(cmask[nm], iterations=2) & (gtree < 0.05) & ~gbld
        if m.sum() < 20: continue
        c = np.median(grd[m], 0); r_, g_, b_ = c; mx = max(c); sat = (mx - min(c)) / max(1, mx)
        # the surface the map has here must look like that surface in the game, or the game doesn't draw it there
        ok = {'water': b_ > r_ + 10, 'bunker': c.mean() > 165 and sat < 0.35, 'fairway': g_ > r_ and g_ > b_, 'green': g_ > r_ and g_ > b_}[nm]
        if ok: pal[nm] = c
        elif m.sum() * CELL * CELL >= 300:
            fnd('med' if nm in ('water', 'green') and m.sum() * CELL * CELL >= 1500 else 'low', 'truth-not-drawn-' + nm, f"the map's {nm} ({int(m.sum() * CELL * CELL)} m2 in the picture) is not drawn as {nm}: the game shows rgb {[int(v) for v in c]} there", m.sum() * CELL * CELL / 1000, rgb=[int(v) for v in c], m2=int(m.sum() * CELL * CELL))
    rm = nd.binary_erosion(golf & (label <= 2) & ~cmask['fairway'], iterations=3) & (gtree < 0.05) & ~gbld & ~cmask['forest']
    if rm.sum() >= 20: pal['rough'] = np.median(grd[rm], 0)
    merged = 'green' in pal and 'fairway' in pal and np.linalg.norm(pal['green'] - pal['fairway']) < 45
    if merged: del pal['green']   # the game's greens and fairways are too alike in colour to tell apart from above: compare short grass
    if len(pal) >= 2:
        names = list(pal); P = np.array([pal[x] for x in names])
        d = np.linalg.norm(grd[..., None, :] - P[None, None], axis=-1); gl = np.argmin(d, -1); gd = np.min(d, -1)
        gcls = np.array(names)[gl]; gcls = np.where(gd < 40, gcls, 'other')
        rcls = np.full((n, n), 'none', '<U8')
        rcls[golf] = 'rough'
        for nm in ('fairway', 'tee', 'green', 'water', 'bunker'): rcls[cmask[nm]] = 'fairway' if merged and nm == 'green' else nm
        valid = golf & (gtree < 0.05) & ~gbld & near
        ious = {}
        close = {a for a in names for b in names if a != b and np.linalg.norm(pal[a] - pal[b]) < 30}
        ious_note = 'fairway = fairways and greens (same colour in the game)' if merged else ''
        for nm in names:
            if nm == 'rough' or nm in close: continue
            a, b = (gcls == nm) & valid, (rcls == nm) & valid
            if b.sum() * CELL * CELL < (400 if nm == 'bunker' else 150): continue
            ious[nm] = round(float((a & b).sum() / max(1, (a | b).sum())), 2)
        metrics['shapes'] = dict(iou=ious, note=ious_note, same_colour=sorted(close), palette={k2: v.round().astype(int).tolist() for k2, v in pal.items()})
        for nm, v in ious.items():
            if nm == 'tee': continue
            sev = 'med' if v < SHAPE_IOU[1] and nm != 'bunker' else 'low' if v < SHAPE_IOU[0] else None
            if sev: fnd(sev, 'truth-shape-' + nm, f"{'short grass (fairways and greens)' if merged and nm == 'fairway' else nm} shapes near the hole differ from the OpenStreetMap outlines: overlap (IoU) {v}", 1 - v, iou=v)
        mis = valid & (gcls != rcls) & (rcls != 'none') & (gcls != 'other') & (rcls != 'tee') & ~(np.isin(gcls, list(close)) & np.isin(rcls, list(close)))
        mis = nd.binary_opening(mis, iterations=1)
        lab, nl = nd.label(mis); spots = []
        if nl:
            sz = nd.sum(mis, lab, range(1, nl + 1)) * CELL * CELL
            for li in np.argsort(-sz)[:5]:
                if sz[li] < SHAPE_BLOB: break
                yy, xx = np.nonzero(lab == li + 1); e, nv = e0 + (xx.mean() + 0.5) * CELL, n1 - (yy.mean() + 0.5) * CELL
                gc_ = gcls[yy, xx]; rc_ = rcls[yy, xx]; vg, cg = np.unique(gc_, return_counts=True); vr, cr = np.unique(rc_, return_counts=True)
                spots.append(dict(m2=int(sz[li]), game=str(vg[np.argmax(cg)]), map=str(vr[np.argmax(cr)]), at=[round(e), round(nv)], where=where(e, nv)))
        metrics['shapes']['spots'] = spots
        for sp in spots[:3]:
            if sp['game'] in ('rough',) and sp['map'] in ('rough',): continue
            fnd('med' if sp['m2'] >= 1500 and sp['map'] in ('green', 'bunker', 'water') or sp['game'] in ('water', 'bunker') and sp['m2'] >= 1500 else 'low', 'truth-shape-spot', f"the game paints {sp['game']} where the map has {sp['map']}: {sp['m2']} m2 at {sp['where']}", sp['m2'] / 1000, **sp)

# ---------------- the picture ----------------
def stretch(a):
    a = np.nan_to_num(a).astype('f4'); lo, hi = np.percentile(a[a.sum(2) > 0], [1, 99]) if (a.sum(2) > 0).any() else (0, 255)
    return np.clip((a - lo) / max(1, hi - lo) * 255, 0, 255).astype('u1')
W = min(600, n)
real_im = Image.fromarray(stretch(s2) if s2 is not None else np.zeros((n, n, 3), 'u1')).resize((W, W), Image.BILINEAR)
game_im = Image.fromarray(full.clip(0, 255).astype('u1')).resize((W, W), Image.BILINEAR)
gy = full.mean(2, keepdims=True).repeat(3, 2) * 0.55 + 60
ov = gy.copy()
def paint(m, c, a=0.65): ov[m] = ov[m] * (1 - a) + np.array(c) * a
paint(over, (230, 40, 40)); paint(under, (40, 90, 255)); paint(mis & ~over & ~under, (240, 220, 0), 0.6); paint(bare_green, (255, 140, 0), 0.7)
diff_im = Image.fromarray(ov.clip(0, 255).astype('u1')).resize((W, W), Image.NEAREST)
sc = W / n
dd = ImageDraw.Draw(diff_im)
for b in miss_b:
    p = b['p']; pts = [(to_px(p[i], p[i + 1])[0] * sc, to_px(p[i], p[i + 1])[1] * sc) for i in range(0, len(p) - 1, 2)]
    if len(pts) >= 3: dd.polygon(pts, outline=(255, 0, 255))
for im in (real_im, game_im, diff_im):
    d = ImageDraw.Draw(im)
    pts = [(to_px(x, y)[0] * sc, to_px(x, y)[1] * sc) for x, y in line]; d.line(pts, fill=(255, 255, 255), width=2)
    tx, ty = pts[0]; d.ellipse((tx - 4, ty - 4, tx + 4, ty + 4), outline=(255, 255, 255), width=2)
    a, b = to_px(0, G['size']), to_px(G['size'], 0); d.rectangle((a[0] * sc, a[1] * sc, b[0] * sc, b[1] * sc), outline=(0, 230, 230))
canvas = Image.new('RGB', (3 * W + 8, W + 58), (24, 24, 24)); dr = ImageDraw.Draw(canvas)
for i, (im, t) in enumerate(((real_im, 'REAL (Sentinel-2 ' + ((M.get('s2') or {}).get('date') or '')[:10] + ')'), (game_im, 'GAME (top-down render)'), (diff_im, 'DIFF: red extra trees, blue missing trees'))):
    canvas.paste(im, (i * (W + 4), 40)); dr.text((i * (W + 4) + 4, 4), t, fill=(255, 255, 255))
dr.text((2 * (W + 4) + 4, 18), 'magenta missing buildings, yellow shape, orange bare-not-green', fill=(255, 255, 255))
dr.text((4, 18), f"{R['name']} hole {R['hole']}: {S} m square, north up; white line = line of play (circle = tee), cyan = surveyed square", fill=(200, 200, 200))
dr.text((4, W + 44), 'Sources: Copernicus Sentinel-2 (ESA); Meta/WRI canopy height (CC BY 4.0); Overture Maps (OpenStreetMap ODbL)', fill=(150, 150, 150))
canvas.save(outp)
json.dump(dict(img=outp, findings=findings, metrics=metrics, region=dict(e0=e0, n0=n0, s=S)), open(os.path.join(hd, 'truth.json'), 'w'), indent=1, default=lambda x: x.tolist() if hasattr(x, 'tolist') else str(x))
