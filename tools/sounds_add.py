"""Round 30: adds one recording to sounds.js without the other sources (sounds_gen.py needs every original; this needs only the
new one). Cut and levelled like sounds_gen.py's clips (start a few ms before the hit, 50 ms RMS 0.1, 96 kbps mp3), but faded out over
only the last `fade` s, so a long rattle keeps its tail. Records the source in SOUNDS.md by hand (see the table there).
usage: python3 tools/sounds_add.py KEY FILE START_S DUR_S HIGHPASS_HZ [FADE_S]   (run from the repository root; needs ffmpeg, numpy)
"""
import sys, json, base64, subprocess, numpy as np
key, src, t, dur, hp = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5]); fade = float(sys.argv[6]) if len(sys.argv) > 6 else .3; SR = 44100
a = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-af', f'highpass=f={hp}', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, 'f4').astype('f8')
c = a[int(t * SR):int((t + dur) * SR)].copy(); n = len(c); c[:40] *= np.linspace(0, 1, 40); f = int(fade * SR); c[-f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 2
c *= .1 / np.sqrt(np.convolve(c * c, np.ones(2205) / 2205, 'same').max()); p = abs(c).max()
if p > .95: c = np.tanh(c / .95) * .95
mp3 = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '96k', '-map_metadata', '-1', '-f', 'mp3', '-'], input=np.r_[np.zeros(1200), c].astype('f4').tobytes(), capture_output=True, check=True).stdout
js = open('sounds.js').read(); head, body = js.split('.GolfSounds = ', 1); d = json.loads(body.rstrip().rstrip(';'))
d[key] = [base64.b64encode(mp3).decode()]
open('sounds.js', 'w').write(head.replace('all CC0 (public domain)', 'CC0 or CC BY') + '.GolfSounds = ' + json.dumps(d, separators=(',', ':')) + ';\n'); print(key, round(n / SR, 2), 's, peak', round(p, 2), len(mp3) // 1024, 'KB')
