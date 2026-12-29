"""Round 30: rerunning this drops the clips added after it by tools/sounds_add.py (the cup drop): run the line in SOUNDS.md again after.
Cuts sounds.js (the game's recordings) and SOUNDS.md (their sources) from the CC0 originals. usage: python3 tools/sounds_gen.py DIR
DIR holds each freesound sound's preview file as <id>.mp3 and meta.json (user, title, licence, link as read from its page). Needs ffmpeg, numpy.
"""
import sys, json, base64, subprocess, numpy as np
D = sys.argv[1].rstrip('/') + '/'; SR = 44100; M = json.load(open(D + 'meta.json'))
# name: use, then (source id, where the hit is s, length s, high-pass Hz)
CLIPS = {
    'driver': ('Driver', [('593483', .69, .45, 60)]),
    'wood': ('Fairway woods', [('75206', .11, .3, 60), ('75207', .07, .3, 60)]),
    'iron': ('Irons', [('402994', .94, .35, 60), ('402994', 3.75, .35, 60)]),
    'wedge': ('Wedges', [('622414', 1.77, .3, 60)]),
    'putt': ('Putter', [('408260', 1.20, .2, 90), ('408260', 3.85, .2, 90), ('408260', 6.12, .2, 90)]),
    'swish': ('Club through the rough, and landing in it', [('319215', .43, .3, 200), ('319215', 13.07, .3, 200)]),
    'sand': ('Bunker shots and landing in sand', [('683788', 9.28, .4, 50)]),
    'fairway': ('Landing on the fairway', [('149418', .28, .25, 50)]),
    'green': ('Landing on the green, and the thud under the rough', [('149418', 1.94, .22, 50)]),
    'cup': ('Ball into the cup', [('593482', 1.04, .3, 60), ('593482', 4.34, .3, 60)]),
    'rattle': ('Ball settling in the cup', [('593482', 6.02, .12, 80)]),
    'pin': ('Ball on the flagstick', [('667282', .03, .25, 80)]),
    'lip': ('Lip-out', [('21878', .42, .12, 150)]),
    'canopy': ('Ball into leaves', [('106113', .02, .5, 100), ('466456', 28.96, .5, 100)]),
    'trunk': ('Ball on a trunk', [('406282', .0, .3, 60)]),
    'water': ('Water', [('178732', .98, 1.2, 60)]),
}
LOOPS = {'birds': ('Birds', '345852', 0, 24, 700), 'breeze': ('Breeze', '858679', None, 20, 60)}
SOFT = {'fairway': 1800, 'green': 1300}                                           # low-pass, Hz: a thud, without the forest floor's dry leaves
def load(i, hp, lp=0):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{D}{i}.mp3', '-af', f'highpass=f={hp}' + (f',lowpass=f={lp}' if lp else ''), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, 'f4').astype('f8')
def mp3(a, rate):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', rate, '-map_metadata', '-1', '-f', 'mp3', '-'], input=a.astype('f4').tobytes(), capture_output=True, check=True)
    return base64.b64encode(r.stdout).decode()
rms50 = lambda a: np.sqrt(np.convolve(a * a, np.ones(2205) / 2205, 'same').max())
out = {}; rep = []; used = {}
for name, (use, src) in CLIPS.items():
    out[name] = []
    for i, t, dur, hp in src:
        pre = .005 if name in ('driver', 'wood', 'iron', 'wedge', 'putt', 'cup', 'rattle', 'pin', 'trunk', 'lip') else .03 if name in ('swish', 'canopy') else .012   # s kept before the peak
        a = load(i, hp, SOFT.get(name, 0)); w = a[max(0, int((t - .04) * SR)):int((t + .06) * SR)]; pk = max(0, int((t - .04) * SR)) + int(abs(w).argmax())
        on = pk                                                                  # back from the peak to where the hit starts
        while on > 0 and pk - on < pre * SR and abs(a[max(0, on - 90):on]).max() > .06 * abs(a[pk]): on -= 30
        s = max(0, on - 60); c = a[s:s + int(dur * SR)].copy(); n = len(c)
        c[:40] *= np.linspace(0, 1, min(40, n)); f = int(n * .45); c[-f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 2
        c *= .1 / rms50(c); p = abs(c).max()
        if p > .95: c = np.tanh(c / .95 * 1.0) * .95                              # only the very tip of the sharpest clicks
        out[name].append(mp3(np.r_[np.zeros(1200), c], '96k')); used.setdefault(i, []).append(use)
        S = abs(np.fft.rfft(c)) ** 2; fr = np.fft.rfftfreq(n, 1 / SR); rep.append((name, i, round(dur * 1000), round((on and pk - on) / SR * 1000, 1), round(p, 2), int((S * fr).sum() / S.sum())))
for name, (use, i, t, dur, hp) in LOOPS.items():
    a = load(i, hp); X = 2 * SR; L = dur * SR
    if t is None:                                                                 # the steadiest stretch
        t = min(range(0, int(len(a) / SR) - dur - 3), key=lambda q: np.std([20 * np.log10(np.sqrt((a[(q+k)*SR:(q+k+1)*SR] ** 2).mean()) + 1e-6) for k in range(dur + 2)]))
    c = a[int(t * SR):int(t * SR) + L + X].copy(); k = np.linspace(0, np.pi / 2, X)
    b = c[:L].copy(); b[:X] = c[:X] * np.sin(k) + c[L:L + X] * np.cos(k)            # the end runs into the start
    b *= .1 / np.sqrt((b * b).mean()); b = np.tanh(b / .9) * .9
    out[name] = [mp3(np.r_[b[-SR // 4:], b, b[:SR // 4]], '64k')]; out[name + 'Loop'] = [.2, .2 + dur]; used.setdefault(i, []).append(use); rep.append((name, i, dur * 1000, t, 0, 0))
for r in rep: print(r)
js = '// Generated by tools/sounds_gen.py: do not edit. Real recordings, all CC0 (public domain): see SOUNDS.md.\n(typeof window !== \'undefined\' ? window : globalThis).GolfSounds = ' + json.dumps(out, separators=(',', ':')) + ';\n'
open('sounds.js', 'w').write(js); print(len(js) // 1024, 'KB')
md = '# Sound sources\n\nEvery recording in `sounds.js`. All are from freesound.org under Creative Commons Zero (CC0 1.0): free to use, change and ship, no credit required. Listed anyway. The licence was read from each sound\'s own page on 26 December 2026.\n\n| Used for | Recording | By | Link |\n|---|---|---|---|\n'
for i, u in used.items():
    m = M[i]; assert m['lic'] == 'creativecommons.org/publicdomain/zero/1.0', (i, m['lic'])
    t = m['title'].replace('Freesound - ', '').rsplit(' by ', 1)[0]; md += f"| {'; '.join(dict.fromkeys(u))} | {t} | {m['user']} | https://freesound.org/s/{i}/ |\n"
md += '\n' + open('tools/sounds_tail.md').read()   # round 30: what the game makes itself (kept in its own file)
open('SOUNDS.md', 'w').write(md)
