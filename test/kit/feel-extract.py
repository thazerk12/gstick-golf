#!/usr/bin/env python3
"""Turn a screen recording of a golf shot into feel reference numbers (the format of test/kit/ref/golf-dreams.json).

  python3 test/kit/feel-extract.py CLIP.mp4 --shot driver_full [--ann ANN.json] [--template ANN.json] [-o OUT.json]
         [--detail DETAIL.json] [--sheet DIR] [--merge REF.json [--merged OUT.json] [--force]] [--lpm] [--game golf-dreams|ours]
  python3 test/kit/feel-extract.py --selftest [DIR]     # builds a synthetic clip with known events and checks the detector

What it does
  1. ffprobe: the real time of every recorded frame (phone recordings have variable frame times).
  2. Duplicate frames: a page or app drawing slower than the recording repeats frames. The unique frames give the true app
     frame rate (as round 9 found: our page 30 fps in Low Power Mode, Golf Dreams about 50).
  3. Motion energy per unique frame (whole frame and regions) and audio onsets (the strike, bounces, the cup) find events:
     backswing start, top, contact, camera start, quiet (ball stopped, camera holding), camera cuts. All automatic guesses.
  4. An annotation file (--template writes one with the guesses) lets a person or a later session set any event by frame
     number (0-based, as decoded; --sheet writes numbered thumbnails around each guess) and type in what the game's own
     display shows (carry, total, putt length). Annotated frames always win over guesses.
  5. Output: { key: { value, unit, tol, source } } with the same keys as golf-dreams.json; tol here is the measurement's own
     uncertainty (one app frame). --merge fills a reference file's nulls (keeping its tolerances).

Shot types: driver_full, 7iron_full, wedge_full, wedge_half, chip, slice, hook, tree_hit, putt_5ft, putt_10ft, putt_20ft,
putt_40ft, hole_out, round (frame rate only), hand_driver / hand_7iron / hand_wedge / hand_putter (a second camera filming the
thumb and the screen: annotation only).
"""
import argparse, json, math, os, subprocess, sys, tempfile, wave
import numpy as np

EVENTS_FULL = ['backswing_start', 'top_reached', 'top', 'contact', 'finish', 'camera_move', 'ball_apex', 'first_bounce',
               'ball_stopped', 'camera_leaves', 'next_address']
EVENTS_PUTT = ['backswing_start', 'top', 'contact', 'ball_halfway', 'ball_stopped', 'next_address']
EVENTS_HOLE = ['contact', 'cup_drop', 'score_shown', 'next_hole_address']
EVENTS_HAND = ['thumb_down', 'thumb_bottom', 'thumb_turn', 'thumb_cross', 'top_reached', 'top', 'contact']
HELP = {
    'backswing_start': 'first frame the club moves back', 'top_reached': 'first frame the club stops rising at the top',
    'top': 'last frame before the club starts down', 'contact': 'first frame the ball has left (or the club meets it)',
    'finish': 'first frame the follow-through stops', 'camera_move': 'first frame the view moves after contact',
    'ball_apex': 'frame the ball is highest (as best you can tell)', 'first_bounce': 'first frame the ball touches the ground',
    'ball_halfway': 'frame the putt passes half its final distance', 'ball_stopped': 'first frame the ball stays still',
    'camera_leaves': 'first frame the view starts toward the next shot', 'next_address': 'first frame of the next shot\'s settled view',
    'cup_drop': 'first frame the ball drops into the cup', 'score_shown': 'first frame the hole score appears',
    'next_hole_address': 'first frame of the next hole\'s settled address view (tap through at once)',
    'thumb_down': 'thumb touches', 'thumb_bottom': 'thumb reaches the bottom of the pull', 'thumb_turn': 'thumb starts back up',
    'thumb_cross': 'thumb passes the point it pressed',
}
CLUB = {'driver_full': 'driver', '7iron_full': '7iron', 'wedge_full': 'wedge', 'wedge_half': 'wedge_half', 'chip': 'chip',
        'slice': 'slice', 'hook': 'hook', 'tree_hit': 'tree_hit'}


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, **kw).stdout


def probe(path):
    js = json.loads(run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', path]))
    v = next(s for s in js['streams'] if s['codec_type'] == 'video')
    a = next((s for s in js['streams'] if s['codec_type'] == 'audio'), None)
    rot = 0
    for sd in v.get('side_data_list', []) or []:
        if 'rotation' in sd: rot = int(sd['rotation'])
    if 'rotate' in v.get('tags', {}): rot = int(v['tags']['rotate'])
    w, h = int(v['width']), int(v['height'])
    if abs(rot) % 180 == 90: w, h = h, w
    out = run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'frame=best_effort_timestamp_time',
               '-of', 'csv=p=0', path]).decode().split()
    t = np.array([float(x.strip(',')) for x in out if x.strip(',') not in ('', 'N/A')])
    return {'w': w, 'h': h, 'times': t, 'nominal_fps': v.get('r_frame_rate'), 'avg_fps': v.get('avg_frame_rate'),
            'audio': a is not None, 'audio_start': float(a.get('start_time', 0)) if a else 0.0,
            'video_start': float(v.get('start_time', 0) or 0)}


def decode(path, w, h, W):
    H = max(2, int(round(W * h / w / 2)) * 2)
    raw = run(['ffmpeg', '-v', 'error', '-i', path, '-vf', f'scale={W}:{H},format=gray', '-fps_mode', 'passthrough',
               '-f', 'rawvideo', '-pix_fmt', 'gray', '-'])
    n = len(raw) // (W * H)
    return np.frombuffer(raw[:n * W * H], np.uint8).reshape(n, H, W)


def audio_onsets(path, start):
    try:
        raw = run(['ffmpeg', '-v', 'error', '-i', path, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'])
    except subprocess.CalledProcessError:
        return []
    x = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
    if len(x) < 1600: return []
    hop = 80  # 5 ms
    n = len(x) // hop
    e = 10 * np.log10(np.maximum(1e-10, (x[:n * hop].reshape(n, hop) ** 2).mean(1)))
    floor = np.percentile(e, 10)
    ons, last = [], -1e9
    for i in range(6, n):
        rise = e[i] - e[max(0, i - 6):i].min()
        if rise > 12 and e[i] > floor + 15 and (i - last) * 0.005 > 0.06:
            j = i
            while j + 1 < n and e[j + 1] > e[j]: j += 1
            ons.append({'t': round(start + i * 0.005, 4), 'db': round(float(e[j] - floor), 1)})
            last = i
    return ons


PIX = 10   # a pixel counts as changed when it moves more than this (0-255 grey); video noise on a repeated frame stays under it


def analyse(path, W=240, dup_thr=None):
    """dup_thr: a frame repeats the one before when fewer than this many pixels changed (default: 0.005% of the frame, at least 3)"""
    P = probe(path)
    F = decode(path, P['w'], P['h'], W)
    t = P['times']
    n = min(len(t), len(F))
    if n < 3: raise SystemExit('clip too short')
    F, t = F[:n].astype(np.int16), t[:n]
    Hh, Ww = F.shape[1], F.shape[2]
    reg = {'all': (slice(None), slice(None)), 'top': (slice(0, int(0.35 * Hh)), slice(None)),
           'club': (slice(int(0.4 * Hh), Hh), slice(int(0.15 * Ww), int(0.85 * Ww)))}
    # changed pixels against the frame before (a thin club moving shows here when the mean difference would not)
    nchg = np.zeros(n, np.int64)
    for i in range(1, n): nchg[i] = int((np.abs(F[i] - F[i - 1]) > PIX).sum())
    thr = dup_thr if dup_thr is not None else max(3, int(0.00005 * Hh * Ww))
    uniq = np.concatenate([[0], np.nonzero(nchg[1:] >= thr)[0] + 1])
    rec_dt = float(np.median(np.diff(t)))
    d = 100.0 * nchg / (Hh * Ww)   # % of the frame changed
    # app frame rate: unique frames per second, in the one-second windows that move the most
    win = []
    t0 = t[0]
    while t0 + 1.0 <= t[-1] + rec_dt / 2:
        m = (t >= t0) & (t < t0 + 1.0)
        u = ((t[uniq] >= t0) & (t[uniq] < t0 + 1.0)).sum()
        win.append({'t': round(float(t0), 2), 'unique': int(u), 'rec': int(m.sum()), 'motion': round(float(d[m].mean()), 3)})
        t0 += 0.5
    # (a slow or eased motion can change too little to show in some frames, and a still view repeats every frame, so take the
    # upper quartile of the windows that move at all)
    mv = [w_ for w_ in win if w_['motion'] > 0.02]
    app_fps = float(np.percentile([w_['unique'] / (w_['rec'] * rec_dt) for w_ in mv], 75)) if mv else None
    gaps = np.diff(uniq)
    moving = [g for k, g in zip(uniq[1:], gaps) if d[k] >= 1.0]
    hist = {int(g): int((np.array(moving) == g).sum()) for g in sorted(set(moving))} if moving else {}
    # energies on unique frames, % of each region changed since the last unique frame: whole frame, top 35% (sky, far course,
    # HUD), the club area (lower 60%, middle 70% across)
    # (the club area counts changed pixels: a thin club moving barely changes the mean; the camera measures use the mean difference)
    E = {k: np.zeros(len(uniq)) for k in reg}
    for j in range(1, len(uniq)):
        ad = np.abs(F[uniq[j]] - F[uniq[j - 1]])
        for k, (ys, xs) in reg.items(): E[k][j] = 100.0 * (ad[ys, xs] > PIX).mean() if k == 'club' else ad[ys, xs].mean()
    cuts = []
    for j in range(1, len(uniq)):
        lo, hi = max(1, j - 10), min(len(uniq), j + 11)
        loc = np.median(np.concatenate([E['all'][lo:j], E['all'][j + 1:hi]])) if hi - lo > 2 else 0
        nb = max(E['all'][j - 1] if j > 1 else 0, E['all'][j + 1] if j + 1 < len(uniq) else 0)
        if E['all'][j] > max(12, 6 * loc) and E['all'][j] > 2.5 * nb: cuts.append(int(uniq[j]))   # one big isolated change: a cut
    ons = audio_onsets(path, P['audio_start']) if P['audio'] else []
    return {'probe': {k: v for k, v in P.items() if k != 'times'}, 'n': n, 't': t, 'd': d, 'thr': thr, 'uniq': uniq, 'E': E,
            'rec_fps': 1 / rec_dt, 'app_fps': app_fps, 'gap_hist': hist, 'windows': win, 'cuts': cuts, 'onsets': ons, 'frames': F}


def smooth(x, k=3):
    if len(x) < k: return x
    return np.convolve(np.pad(x, (k // 2, k // 2), mode='edge'), np.ones(k) / k, mode='valid')


def auto_events(A, shot):
    """Guesses, as recorded frame numbers. Each is a heuristic; check them on the --sheet thumbnails."""
    u, t, E, ev, why = A['uniq'], A['t'], A['E'], {}, {}
    cut_set = set(A['cuts'])
    ok = np.array([int(f) not in cut_set for f in u])
    tu = t[u]
    club, top_, al = smooth(E['club']), smooth(E['top']), smooth(E['all'])
    if shot == 'round': return ev, why
    # 1. backswing start: the first club-area motion that keeps going for 0.15 s (a still address repeats frames, so it has no
    #    unique frames at all, or only small ones: wind, water, a flag)
    n_u = len(u)
    base = float(np.median(club[1:max(2, int(np.searchsorted(tu, tu[0] + 0.3)))])) if n_u > 3 else 0.1
    m_thr = max(0.3, 3 * base)
    jb = None
    raw = E['club']
    for j in range(1, n_u):
        if raw[j] > m_thr:
            k2 = int(np.searchsorted(tu, tu[j] + 0.15))
            seg = club[j:max(j + 1, k2)]
            if (seg > m_thr).mean() >= 0.6 and np.all(np.diff(tu[j:max(j + 1, k2) + 1]) < 0.15):
                jb = j; break
    if jb is None: return ev, why
    while jb - 1 >= 1 and raw[jb - 1] > max(2 * base, 0.3 * m_thr) and tu[jb] - tu[jb - 1] < 0.15: jb -= 1
    ev['backswing_start'] = int(u[jb]); why['backswing_start'] = 'first club-area motion that lasts 0.15 s'
    # 2. the top: the club area goes quiet (under 30% of the backswing's motion; a gap in the unique frames is quiet too)
    k3 = int(np.searchsorted(tu, tu[jb] + 0.3))
    bl = float(np.median(club[jb:max(jb + 1, k3)]))
    j = int(np.searchsorted(tu, tu[jb] + 0.15))
    while j < n_u and club[j] >= 0.3 * bl and not (j + 1 < n_u and tu[j + 1] - tu[j] >= 0.1): j += 1
    if j >= n_u: return ev, why
    tr = j if club[j] < 0.3 * bl else j + 1 if j + 1 < n_u else j
    ev['top_reached'] = int(u[tr]); why['top_reached'] = 'club area goes quiet after the backswing'
    k = tr
    while k + 1 < n_u and club[k + 1] < 0.3 * bl: k += 1
    ev['top'] = int(u[k + 1] - 1) if k + 1 < n_u else int(u[k]); why['top'] = 'last recorded frame before the club-area motion of the downswing'
    jt = k
    # 3. contact: the loudest sound within 0.6 s after the top; without sound, the first burst of club-area motion that reaches
    #    half the biggest within 0.45 s (the follow-through and the camera come after)
    snd = [o for o in A['onsets'] if tu[jt] < o['t'] <= tu[jt] + 0.6]
    if snd:
        best = max(snd, key=lambda o: o['db'])
        jc = min(n_u - 1, int(np.searchsorted(tu, best['t'] - 0.5 / A['rec_fps'])))
        why['contact'] = f'loudest sound after the top ({best["t"]:.3f} s)'
    else:
        k4 = max(jt + 2, int(np.searchsorted(tu, tu[jt] + 0.45)) + 1)
        seg = E['club'][jt + 1:k4]
        if not len(seg): return ev, why
        mx = seg.max()
        jc = jt + 1 + next(i for i in range(len(seg)) if seg[i] >= 0.5 * mx and (i + 1 >= len(seg) or seg[i + 1] <= seg[i]))
        why['contact'] = 'first club-area burst after the top (no sound: check it)'
    ev['contact'] = int(u[jc])
    if shot == 'hole_out':
        return ev, why
    # 4. the camera starts: the top band's motion (sky, far course, HUD: away from the follow-through; a 3-frame median, so
    #    one-frame flashes such as a lens kick or the HUD changing don't count) rises above its level just after contact for 3 frames
    alm = np.array([np.median(E['top'][max(0, i - 1):i + 2]) for i in range(n_u)])
    k5 = max(jc + 2, int(np.searchsorted(tu, tu[jc] + 0.15)))
    b0 = float(np.median(alm[jc + 1:k5])) if k5 > jc + 1 else float(alm[jc])
    thr_c = max(1.3 * b0, b0 + 0.15)
    for j in range(jc + 1, n_u - 2):
        if alm[j] > thr_c and alm[j + 1] > thr_c and alm[j + 2] > thr_c:
            ev['camera_move'] = int(u[j]); why['camera_move'] = 'top-band motion rises after contact and stays'; break
    # quiet: 0.4 s with no changed frame at all (a still view repeats), or with only small motion (wind, water, flag)
    jq0 = max(jc + 1, int(np.searchsorted(tu, tu[jc] + 0.8)))
    # quiet = a fifth of the motion while the view follows the flight (its first second), so a slow pan never counts as still
    if 'camera_move' in ev:
        jm = int(np.searchsorted(u, ev['camera_move'])); jm2 = int(np.searchsorted(tu, tu[jm] + 1.0))
        quiet = max(0.4, 0.2 * float(np.median(al[jm:max(jm + 1, jm2)])))
    else:
        quiet = max(0.4, float(np.percentile(al, 20)) * 1.5)
    stop = leave = None
    run_s = None
    for j in range(jq0, len(u)):
        if j + 1 < len(u) and tu[j + 1] - tu[j] >= 0.4 and (run_s is None):
            stop, leave = j, j + 1; break
        if al[j] <= quiet:
            run_s = j if run_s is None else run_s
            if tu[j] - tu[run_s] >= 0.4:
                k = j
                while k + 1 < len(u) and al[k + 1] <= quiet and tu[k + 1] - tu[k] < 0.4: k += 1
                stop, leave = run_s, k + 1; break
        else:
            run_s = None
    if stop is not None:
        ev['ball_stopped'] = int(u[stop]); why['ball_stopped'] = 'the view goes still for 0.4 s or more after the flight (or roll): ball at rest, camera holding'
        if leave < len(u):
            ev['camera_leaves'] = int(u[leave]); why['camera_leaves'] = 'first change after the still hold'
            c_after = [c for c in A['cuts'] if c >= u[leave]]
            if c_after and A['t'][c_after[0]] - tu[leave] < 3:
                ev['next_address'] = int(c_after[0]); why['next_address'] = 'first cut after the hold'
            else:
                m = leave
                while m + 1 < len(u) and al[m] > quiet and tu[m + 1] - tu[m] < 0.3: m += 1
                ev['next_address'] = int(u[m]); why['next_address'] = 'the motion after the hold settles'
    # audio after contact: the first onset 0.8 s or more later is a landing for full shots
    if not shot.startswith('putt'):
        later = [o for o in A['onsets'] if o['t'] > t[ev['contact']] + 0.8]
        if later:
            ev['first_bounce'] = int(np.searchsorted(t, later[0]['t'] - 0.5 / A['rec_fps']))
            why['first_bounce'] = f'first audio onset after the flight ({later[0]["t"]:.3f} s)'
    ev = {k: min(v, A['n'] - 1) for k, v in ev.items()}
    return ev, why


def template(A, shot, ev, why, clip, game):
    names = EVENTS_HOLE if shot == 'hole_out' else EVENTS_PUTT if shot.startswith('putt') else EVENTS_HAND if shot.startswith('hand_') else [] if shot == 'round' else EVENTS_FULL
    return {'clip': os.path.basename(clip), 'shot': shot, 'game': game, 'lpm': False,
            'how': 'Set "frames" by frame number (0-based, as decoded; see the --sheet thumbnails). null = use the guess in "auto". "values": what the game itself displays.',
            'frames': {k: None for k in names}, 'auto': {k: ev.get(k) for k in names},
            'auto_why': {k: why.get(k) for k in names if k in why}, 'help': {k: HELP.get(k, '') for k in names},
            'values': {'carry_yd': None, 'total_yd': None, 'putt_ft': None}}


def numbers(A, shot, ev, ann, clip, game, lpm):
    """events (frame numbers) -> reference keys"""
    t = A['t']
    fr = dict(ev)
    src = {k: 'auto' for k in ev}
    if ann:
        for k, v in (ann.get('frames') or {}).items():
            if v is not None: fr[k] = int(v); src[k] = 'annotated'
    T = lambda k: float(t[fr[k]]) if k in fr and fr[k] is not None and 0 <= fr[k] < len(t) else None
    vals = (ann or {}).get('values') or {}
    app_dt = 1 / A['app_fps'] if A['app_fps'] else 1 / A['rec_fps']
    tol_ms = round(1000 * app_dt, 1)
    out = {}

    def put(key, value, unit, used, tol=None):
        if value is None or (isinstance(value, float) and not math.isfinite(value)): return
        how = '+'.join(sorted(set(src.get(k, 'annotation values' if k == 'values' else '?') for k in used))) if used else 'frame repeats'
        out[key] = {'value': round(value, 3) if isinstance(value, float) else value, 'unit': unit, 'tol': tol if tol is not None else tol_ms if unit == 'ms' else round(app_dt, 3) if unit == 's' else 0,
                    'source': f'clip {os.path.basename(clip)} ({how})'}

    def dt(a, b, ms=True):
        ta, tb = T(a), T(b)
        return None if ta is None or tb is None else (tb - ta) * (1000 if ms else 1)

    if A['app_fps']:
        put('fps.app_low_power' if lpm else 'fps.app_normal', round(A['app_fps'], 1), 'fps', [], tol=round(0.1 * A['app_fps'], 1))
    if shot == 'round': return out
    if shot == 'hole_out':
        cup = T('cup_drop')
        if cup is not None:
            after = [o for o in A['onsets'] if cup - 0.05 <= o['t'] <= cup + 0.4]
            if after: put('sound.cup_after_drop_ms', (after[0]['t'] - cup) * 1000, 'ms', ['cup_drop'])
        put('camera.holed_to_card_ms', dt('cup_drop', 'score_shown'), 'ms', ['cup_drop', 'score_shown'])
        put('camera.hole_transition_ms', dt('cup_drop', 'next_hole_address'), 'ms', ['cup_drop', 'next_hole_address'])
        return out
    if shot.startswith('hand_'):
        c = shot[5:]
        put(f'swing.{c}.transition_ms', dt('thumb_turn', 'top'), 'ms', ['thumb_turn', 'top'])
        put(f'swing.{c}.cross_to_contact_ms', dt('thumb_cross', 'contact'), 'ms', ['thumb_cross', 'contact'])
        put(f'swing.{c}.back_lag_ms', dt('thumb_bottom', 'top_reached'), 'ms', ['thumb_bottom', 'top_reached'])
        return out
    if shot.startswith('putt'):
        ft = shot.split('_')[1]
        put(f'putt.{ft}.roll_s', dt('contact', 'ball_stopped', False), 's', ['contact', 'ball_stopped'])
        r, h = dt('contact', 'ball_stopped', False), dt('contact', 'ball_halfway', False)
        if r and h is not None: put(f'putt.{ft}.half_dist_frac', h / r, '', ['contact', 'ball_halfway', 'ball_stopped'], tol=round(app_dt / r, 3))
        put(f'putt.{ft}.rest_to_address_ms', dt('ball_stopped', 'next_address'), 'ms', ['ball_stopped', 'next_address'])
        put('swing.putter.downswing_ms', dt('top', 'contact'), 'ms', ['top', 'contact'])
        return out
    c = CLUB.get(shot, shot)
    # from a recording, the downswing is what the screen shows: both keys get it (round 9 read Golf Dreams' quarter second the same way)
    put(f'swing.{c}.visible_downswing_ms', dt('top', 'contact'), 'ms', ['top', 'contact'])
    put(f'swing.{c}.downswing_ms', dt('top', 'contact'), 'ms', ['top', 'contact'])
    if T('top') is not None and T('contact') is not None:
        u = A['uniq']; nf = int(((u > fr['top']) & (u <= fr['contact'])).sum())
        put(f'swing.{c}.visible_downswing_frames', nf, 'frames', ['top', 'contact'], tol=1)
        if game == 'golf-dreams': put(f'swing.{c}.visible_downswing_frames_gd', nf, 'frames', ['top', 'contact'], tol=1)
    put(f'swing.{c}.top_hold_ms', None if dt('top_reached', 'top') is None else dt('top_reached', 'top') + 1000 * app_dt, 'ms', ['top_reached', 'top'])
    put(f'swing.{c}.follow_ms', dt('contact', 'finish'), 'ms', ['contact', 'finish'])
    put(f'camera.{c}.move_ms', dt('contact', 'camera_move'), 'ms', ['contact', 'camera_move'])
    put(f'camera.{c}.hold_after_rest_ms', dt('ball_stopped', 'camera_leaves'), 'ms', ['ball_stopped', 'camera_leaves'])
    put(f'camera.{c}.rest_to_address_ms', dt('ball_stopped', 'next_address'), 'ms', ['ball_stopped', 'next_address'])
    hang, apex = dt('contact', 'first_bounce', False), dt('contact', 'ball_apex', False)
    put(f'flight.{c}.hang_s', hang, 's', ['contact', 'first_bounce'])
    put(f'flight.{c}.apex_time_s', apex, 's', ['contact', 'ball_apex'])
    if hang and apex is not None: put(f'flight.{c}.apex_frac', apex / hang, '', ['contact', 'ball_apex', 'first_bounce'], tol=round(app_dt / hang, 3))
    if vals.get('carry_yd') is not None: put(f'flight.{c}.carry_yd', float(vals['carry_yd']), 'yd', ['values'], tol=1)
    if vals.get('carry_yd') is not None and vals.get('total_yd') is not None: put(f'flight.{c}.rollout_fw_yd', float(vals['total_yd']) - float(vals['carry_yd']), 'yd', ['values'], tol=1)
    tc = T('contact')
    if tc is not None:
        near = [o for o in A['onsets'] if abs(o['t'] - tc) <= 0.1]
        if near: put(f'sound.{c}.impact_ms', (max(near, key=lambda o: o['db'])['t'] - tc) * 1000, 'ms', ['contact'])
    tb = T('first_bounce')
    if tb is not None:
        near = [o for o in A['onsets'] if abs(o['t'] - tb) <= 0.15]
        if near: put(f'sound.{c}.land_after_bounce_ms', (near[0]['t'] - tb) * 1000, 'ms', ['first_bounce'])
    return out


def sheet(A, ev, d):
    from PIL import Image, ImageDraw
    os.makedirs(d, exist_ok=True)
    F = A['frames']
    for k, f in ev.items():
        idx = [i for i in range(f - 4, f + 5) if 0 <= i < A['n']]
        tiles = [Image.fromarray(F[i].astype(np.uint8)).convert('RGB') for i in idx]
        w, h = tiles[0].size
        im = Image.new('RGB', (w * len(tiles), h + 14), (0, 0, 0))
        dr = ImageDraw.Draw(im)
        for j, (i, tl) in enumerate(zip(idx, tiles)):
            im.paste(tl, (j * w, 14)); dr.text((j * w + 2, 1), str(i) + ('*' if i == f else ''), fill=(255, 220, 0) if i == f else (255, 255, 255))
        im.save(os.path.join(d, f'{k}.png'))


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('clip', nargs='?')
    ap.add_argument('--shot', default='driver_full')
    ap.add_argument('--ann'); ap.add_argument('--template'); ap.add_argument('-o', '--out'); ap.add_argument('--detail'); ap.add_argument('--sheet')
    ap.add_argument('--merge'); ap.add_argument('--merged'); ap.add_argument('--force', action='store_true')
    ap.add_argument('--vs', help='another extract output (e.g. our game on the same phone): print both side by side')
    ap.add_argument('--lpm', action='store_true', help='the clip was recorded with Low Power Mode on')
    ap.add_argument('--game', default='golf-dreams', choices=['golf-dreams', 'ours'])
    ap.add_argument('--width', type=int, default=240); ap.add_argument('--dup-thr', type=int, help='changed pixels below which a frame counts as a repeat')
    ap.add_argument('--selftest', nargs='?', const='', default=None, metavar='DIR')
    a = ap.parse_args(argv)
    if a.selftest is not None: return selftest(a.selftest or None)
    if not a.clip: ap.error('a clip is needed')
    A = analyse(a.clip, a.width, a.dup_thr)
    ann = json.load(open(a.ann)) if a.ann else None
    shot = (ann or {}).get('shot') or a.shot
    lpm = bool((ann or {}).get('lpm')) or a.lpm
    ev, why = auto_events(A, shot)
    if a.template:
        json.dump(template(A, shot, ev, why, a.clip, a.game), open(a.template, 'w'), indent=1)
    if a.sheet: sheet(A, ev, a.sheet)
    res = numbers(A, shot, ev, ann, a.clip, a.game, lpm)
    det = {'clip': a.clip, 'shot': shot, 'rec_fps': round(A['rec_fps'], 2), 'app_fps': A['app_fps'] and round(A['app_fps'], 2),
           'dup_thr_pixels': A['thr'], 'unique_frames': int(len(A['uniq'])), 'frames': A['n'], 'gap_hist_rec_frames': A['gap_hist'],
           'cuts': A['cuts'], 'audio_onsets': A['onsets'][:60], 'auto_events': ev, 'auto_why': why,
           'event_times': {k: round(float(A['t'][v]), 4) for k, v in ev.items()}, 'windows': A['windows'], 'probe': A['probe']}
    if a.detail: json.dump(det, open(a.detail, 'w'), indent=1)
    txt = json.dumps(res, indent=1)
    if a.out: open(a.out, 'w').write(txt + '\n')
    else: print(txt)
    print(f'# {os.path.basename(a.clip)}: {A["n"]} frames at {A["rec_fps"]:.1f} fps recorded, app {A["app_fps"] and round(A["app_fps"], 1)} fps, '
          f'{len(A["uniq"])} unique, {len(A["cuts"])} cuts, {len(A["onsets"])} audio onsets; events {ev}', file=sys.stderr)
    if a.vs:
        other = json.load(open(a.vs))
        print(f'{"key":44s} {"this clip":>12s} {"other":>12s} {"diff":>9s}', file=sys.stderr)
        for k in sorted(set(res) | set(other)):
            x, y = res.get(k, {}).get('value'), other.get(k, {}).get('value')
            dd = f'{x - y:+.1f}' if isinstance(x, (int, float)) and isinstance(y, (int, float)) and not isinstance(x, bool) else ''
            print(f'{k:44s} {str(x):>12s} {str(y):>12s} {dd:>9s}', file=sys.stderr)
    if a.merge and a.game == 'ours':
        print('not merging: --game ours is our game, and the reference file is Golf Dreams. Compare with --vs instead.', file=sys.stderr); return 2
    if a.merge:
        ref = json.load(open(a.merge))
        for k, v in res.items():
            if k in ref and (ref[k].get('value') is None or a.force):
                ref[k]['value'] = v['value']; ref[k]['source'] = v['source']
            elif k not in ref:
                ref[k] = v
        json.dump(ref, open(a.merged or a.merge.replace('.json', '.new.json'), 'w'), indent=1)
    return 0


def selftest(d=None):
    bad = 0
    for app in (30, 50):   # our page in Low Power Mode, and about Golf Dreams' rate there
        bad += selftest1(d, app)
    print('selftest', 'passed' if not bad else f'{bad} failed')
    return 1 if bad else 0


def selftest1(d, APP):
    """A synthetic 60 fps recording of a 30 fps 'game': a still course, a club that swings back (0.6 s), holds (0.1 s), comes down in
    0.25 s, follows through; then the view pans with the 'flight' for 3 s, holds still 1.3 s, and cuts to a new view. A click at
    contact and at the landing. Checks the frame rate, the duplicates and every event the detector finds against the truth."""
    from PIL import Image, ImageDraw
    d = d or tempfile.mkdtemp(prefix='feelx-')
    os.makedirs(d, exist_ok=True)
    W, H, REC = 240, 520, 60
    rng = np.random.default_rng(1)
    bg = np.zeros((H * 2, W * 3, 3), np.uint8)
    yy, xx = np.mgrid[0:H * 2, 0:W * 3]
    bg[..., 0] = (60 + 40 * np.sin(xx / 37.0) + 20 * np.cos(yy / 23.0)).clip(0, 255)
    bg[..., 1] = (120 + 50 * np.sin(xx / 51.0 + yy / 41.0)).clip(0, 255)
    bg[..., 2] = (90 + 30 * np.cos(xx / 29.0)).clip(0, 255)
    for _ in range(120):  # trees and marks, so a pan moves texture
        x0, y0 = int(rng.integers(0, W * 3 - 10)), int(rng.integers(0, H * 2 - 10)); bg[y0:y0 + 8, x0:x0 + 8] = rng.integers(0, 255, 3)
    bg2 = np.roll(bg, 300, axis=1)[:, ::-1].copy()
    # app timeline (s): address 0.5, backswing 0.6, hold 0.1, downswing 0.25, follow 0.5 (camera starts 0.2 s after contact),
    # flight/pan 3.0, still 1.3, then cut to the next address 1.0
    t_bs, t_top_r = 0.5, 1.1
    t_top = t_top_r + 0.1
    t_c = t_top + 0.25
    t_fin = t_c + 0.5
    t_cam, t_land = t_c + 0.2, t_c + 2.8
    t_stop = t_c + 3.2
    t_leave = t_stop + 1.3
    t_end = t_leave + 1.0
    def frame(ts):
        if ts < t_leave: ox = 0 if ts < t_cam else int(120 * (min(ts, t_stop) - t_cam)); src = bg   # the view pans with the flight
        else: ox = 0; src = bg2
        img = Image.fromarray(src[100:100 + H, ox:ox + W].copy())
        dr = ImageDraw.Draw(img)
        if ts < t_leave and ts < t_c + 1.0:  # the club: an angle in degrees about a pivot in the lower middle
            if ts < t_bs: a = 0
            elif ts < t_top_r: u = (ts - t_bs) / 0.6; a = 110 * (0.5 - 0.5 * math.cos(math.pi * u))
            elif ts < t_top: a = 110
            elif ts < t_c: u = (ts - t_top) / 0.25; a = 110 * (1 - u * u)
            elif ts < t_fin: u = (ts - t_c) / 0.5; a = -150 * (1 - (1 - u) ** 3)
            else: a = -150
            px, py, L = W // 2, int(H * 0.72), 110
            r = math.radians(a)
            dr.line([(px, py), (px - L * math.sin(r), py + L * math.cos(r))], fill=(240, 240, 230), width=6)
            if ts < t_c: dr.ellipse([px - 4, py + L - 4, px + 4, py + L + 4], fill=(250, 250, 250))   # the ball
        return np.asarray(img)
    n_app = int(t_end * APP)
    vid = os.path.join(d, f'synthetic{APP}.mp4'); wav = os.path.join(d, 'synthetic.wav')
    sr = 16000
    au = np.zeros(int(t_end * sr) + sr // 10, np.float32)
    for tt, amp in [(t_c, 0.8), (t_land, 0.4)]:
        k = int(tt * sr); m = np.arange(400); au[k:k + 400] += amp * np.exp(-m / 60.0) * np.sin(2 * np.pi * 1800 * m / sr)
    au += 0.002 * rng.standard_normal(len(au)).astype(np.float32)
    with wave.open(wav, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((au.clip(-1, 1) * 32767).astype(np.int16).tobytes())
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(APP), '-i', '-', '-i', wav,
                          '-vf', f'fps={REC}', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', vid], stdin=subprocess.PIPE)
    for i in range(n_app): p.stdin.write(frame(i / APP).tobytes())
    p.stdin.close(); p.wait()
    A = analyse(vid)
    ev, why = auto_events(A, 'driver_full')
    truth = {'backswing_start': t_bs, 'top_reached': t_top_r, 'top': t_top, 'contact': t_c, 'camera_move': t_cam, 'first_bounce': t_land,
             'ball_stopped': t_stop, 'camera_leaves': t_leave, 'next_address': t_leave}
    res = numbers(A, 'driver_full', ev, None, vid, 'golf-dreams', False)
    print(f'selftest clip {vid} (a {APP} fps game recorded at {REC}): recorded {A["rec_fps"]:.1f} fps, app {A["app_fps"]} fps (truth {APP}), gaps {A["gap_hist"]}, cuts {A["cuts"]}, onsets {[o["t"] for o in A["onsets"]]}')
    bad = 0
    if not A['app_fps'] or abs(A['app_fps'] - APP) > 2: bad += 1; print('  FAIL app fps')
    for k, tv in truth.items():
        got = float(A['t'][ev[k]]) if k in ev else None
        err = None if got is None else got - tv
        ok = got is not None and abs(err) <= (0.07 if k in ('backswing_start', 'top_reached') else 2.5 / APP)   # eased starts and stops: 70 ms
        bad += 0 if ok else 1
        print(f'  {k:16s} truth {tv:6.3f} s  found {"-" if got is None else f"{got:6.3f}"}  {"ok" if ok else "FAIL"}  ({why.get(k, "not found")})')
    print('  numbers:', json.dumps({k: v['value'] for k, v in res.items()}))
    return bad


if __name__ == '__main__':
    sys.exit(main())
