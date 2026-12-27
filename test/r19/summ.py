# Round 19: sums up test/r19/replay.js output: full swings (pull >= 0.9), part swings, putts; logged at the time vs this build
# python3 test/r19/summ.py replay-carry.json [replay-off.json ...]
import json, sys, statistics as st
def q(v, p): v = sorted(v); return v[min(len(v)-1, max(0, int(round(p*(len(v)-1)))))] if v else None
def shape(lbl): return (lbl or '').split(' · ')[0] or '-'
def full(s): return s['club'] != 'PT' and s['logged']['pull'] >= 0.9
def part(s): return s['club'] != 'PT' and s['logged']['pull'] < 0.9
for f in sys.argv[1:]:
    D = json.load(open(f)); S = [s for s in D['shots'] if s.get('now')]
    print('##', f)
    for logname in sorted(set(s['log'] for s in S)) + ['ALL']:
        A = [s for s in S if (logname == 'ALL' or s['log'] == logname) and full(s)]
        if not A: continue
        def row(tag, get_dev, get_lbl, get_off):
            devs = [get_dev(s) for s in A]; offs = [get_off(s) for s in A]
            pf = sum(d > 0.02 for d in devs); pd = sum(d < -0.02 for d in devs)
            labs = {}
            for s in A: labs[shape(get_lbl(s))] = labs.get(shape(get_lbl(s)), 0) + 1
            ov = sum('OVERSWING' in (get_lbl(s) or '') for s in A)
            o10 = sum(abs(o) > 10 for o in offs); o15 = sum(abs(o) > 15 for o in offs)
            print(f"  {logname[11:27]:16s} {tag:6s} n{len(A):3d} pull-fade {pf:2d} push-draw {pd:2d} offline>10m {o10:2d} >15m {o15:2d} overswing {ov:2d} | {labs} | off p50 {q([abs(o) for o in offs],.5):.1f} p90 {q([abs(o) for o in offs],.9):.1f}")
        row('logged', lambda s: s['logged']['dev'], lambda s: s['logged']['label'], lambda s: s['logged']['flatNowPhysics']['offLand'])
        row('now', lambda s: s['now']['dev'], lambda s: s['now']['label'], lambda s: s['now']['flat']['offLand'])
