"""Round 32: pictures for the AI playtest team.
  python3 -I sheets.py diff PAIRS.json OUTDIR      before/after pairs -> share of pixels changed + side-by-side picture (JSON out)
  python3 -I sheets.py sheet SPEC.json OUT.png     a contact sheet: {"title":..., "tiles":[{"file":..., "label":...}], "cols":N, "w":W}
"""
import sys, json, os
from PIL import Image, ImageDraw, ImageFont, ImageChops

def font(n):
    for f in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf']:
        if os.path.exists(f): return ImageFont.truetype(f, n)
    return ImageFont.load_default()

def diff(pairs_file, outdir):
    os.makedirs(outdir, exist_ok=True)
    out = []
    for key, view, before, after in json.load(open(pairs_file)):
        a = Image.open(before).convert('RGB'); b = Image.open(after).convert('RGB')
        if a.size != b.size: b = b.resize(a.size)
        small = (a.width // 4, a.height // 4)
        d = ImageChops.difference(a.resize(small), b.resize(small)).convert('L')
        hist = d.histogram(); tot = sum(hist); changed = sum(hist[24:])
        share = changed / tot if tot else 0
        pair = None
        if share > 0.02:
            w = a.width; s = Image.new('RGB', (w * 2 + 12, a.height + 40), (20, 30, 24)); s.paste(a, (0, 40)); s.paste(b, (w + 12, 40))
            dr = ImageDraw.Draw(s); f = font(22); dr.text((8, 8), 'BEFORE (last release)', fill=(240, 230, 200), font=f); dr.text((w + 20, 8), 'AFTER (this build)', fill=(240, 230, 200), font=f)
            pair = os.path.join(outdir, key.replace(':', '_h') + '_' + view + '.png'); s.save(pair)
        out.append({'key': key, 'view': view, 'share': round(share, 4), 'pair': pair})
    print(json.dumps(out))

def sheet(spec_file, out):
    sp = json.load(open(spec_file)); tiles = sp['tiles']; cols = sp.get('cols', 4); w = sp.get('w', 300)
    ims = []
    for t in tiles:
        try: im = Image.open(t['file']).convert('RGB')
        except Exception: continue
        h = int(im.height * w / im.width); ims.append((im.resize((w, h)), t.get('label', '')))
    if not ims: return
    th = max(i.height for i, _ in ims); lab = 34; rows = (len(ims) + cols - 1) // cols
    S = Image.new('RGB', (cols * (w + 8) + 8, 50 + rows * (th + lab + 8)), (24, 34, 28)); dr = ImageDraw.Draw(S)
    dr.text((10, 12), sp.get('title', '')[:110], fill=(245, 235, 205), font=font(22))
    f = font(15)
    for k, (im, l) in enumerate(ims):
        x = 8 + (k % cols) * (w + 8); y = 50 + (k // cols) * (th + lab + 8)
        S.paste(im, (x, y + lab)); dr.text((x + 2, y + 4), ('%d. ' % (k + 1) + l)[:int(w / 8.5)], fill=(250, 214, 90), font=f)
    S.save(out, optimize=True)

if __name__ == '__main__':
    if sys.argv[1] == 'diff': diff(sys.argv[2], sys.argv[3])
    elif sys.argv[1] == 'sheet': sheet(sys.argv[2], sys.argv[3])
