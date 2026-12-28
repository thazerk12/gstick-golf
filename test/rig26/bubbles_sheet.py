# Round 26: before/after contact sheets for test/rig26/bubbles.js (one per course; before left, after right, per moment)
# usage: python3 test/rig26/bubbles_sheet.py RUNDIR OUTDIR   (RUNDIR holds before/ and after/ from bubbles.js)
import json, os, sys, shutil
from PIL import Image, ImageDraw, ImageFont
run, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
R = {t: json.load(open(os.path.join(run, t, 'report.json'))) for t in ('before', 'after')}
def font(n):
    for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'):
        if os.path.exists(f): return ImageFont.truetype(f, n)
    return ImageFont.load_default()
F1, F2 = font(22), font(16)
S = 0.4
def shots(tag):
    d = {}
    for r in R[tag]['runs']:
        for m in r['moments']:
            if m.get('shot'): d[(r['course'], r['mode'], m['name'])] = (m['shot'], m)
    return d
B, A = shots('before'), shots('after')
order = ['tee', 'shot', 'approach', 'approachshot', 'holeout']
courses = []
for r in R['after']['runs']:
    if r['course'] not in courses: courses.append(r['course'])
def note(m):
    if not m['shown']: return 'no bubble'
    parts = []
    for s in m['shown'][:3]:
        side = max(s['sides'], key=s['sides'].get) if s['sides'] else ('edge' if s.get('edge') else '?')
        bad = []
        if s['spkFrames']: bad.append('over speaker %d' % s['spkFrames'])
        if s['bubFrames']: bad.append('over bubble %d' % s['bubFrames'])
        if s['badBand']: bad.append('out of band %d' % s['badBand'])
        if s['jumpMax'] > 6: bad.append('jump %dpx' % s['jumpMax'])
        parts.append(side + (' (' + ', '.join(bad) + ')' if bad else ''))
    return '; '.join(parts)
for c in courses:
    keys = [(c, mo, n) for mo in ('bubbles', 'cam') for n in order if (c, mo, n) in A or (c, mo, n) in B]
    if not keys: continue
    W0, H0 = int(786 * S), int(1704 * S)
    cols = 2; rows = (len(keys) + cols - 1) // cols
    cw, ch = 2 * W0 + 30, H0 + 90
    sheet = Image.new('RGB', (cols * cw + 20, rows * ch + 60), (245, 241, 230))
    dr = ImageDraw.Draw(sheet)
    dr.text((14, 14), c + ' - speech bubbles, before (left) and after (right)', fill=(20, 50, 35), font=F1)
    for k, key in enumerate(keys):
        x0, y0 = 10 + (k % cols) * cw, 50 + (k // cols) * ch
        dr.text((x0, y0), '%s / %s' % (key[1], key[2]), fill=(20, 50, 35), font=F1)
        for j, (tag, D) in enumerate((('before', B), ('after', A))):
            if key not in D: continue
            f, m = D[key]
            im = Image.open(f).convert('RGB').resize((W0, H0))
            sheet.paste(im, (x0 + j * (W0 + 10), y0 + 28))
            dr.text((x0 + j * (W0 + 10), y0 + 32 + H0), (tag + ': ' + note(m))[:44], fill=(120, 30, 30) if 'over' in note(m) or 'jump' in note(m) else (20, 50, 35), font=F2)
    p = os.path.join(out, 'sheet_' + c + '.png'); sheet.save(p, optimize=True); print(p)
for tag in ('before', 'after'):
    d = os.path.join(out, tag); os.makedirs(d, exist_ok=True)
    for f in os.listdir(os.path.join(run, tag)):
        if f.endswith('.png') or f == 'report.json': shutil.copy(os.path.join(run, tag, f), d)
