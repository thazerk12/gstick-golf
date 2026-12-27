# Round 19: pictures for FINDINGS.md (matplotlib). python3 test/r19/plots.py OUTDIR  (reads test/kit/out/r19/*.json)
import json, sys, glob, os, math
import numpy as np
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
O = sys.argv[1]; K = 'test/kit/out/r19/'
plt.rcParams.update({'font.size': 10, 'axes.spines.top': False, 'axes.spines.right': False, 'figure.dpi': 130})
C1, C2, C3, C4 = '#2a6fbb', '#d9822b', '#3a9a5b', '#b04a5a'
rep = json.load(open(K + 'replay-carry.json')); off = json.load(open(K + 'replay-off.json'))
logs = {os.path.basename(f): json.load(open(f))['shots'] for f in glob.glob('/mnt/project-files/gstick-golf/shot-logs/*.json')}
sens = json.load(open(K + 'sens.json')); oh = json.load(open(K + 'onhole-carry.json'))
tag = lambda n: 'Round 15.1' if '1737' in n else 'Round 16' if '1753' in n else 'Round 16.1'
# 1. his full-swing flicks, swing by swing, against today's straight zone round the learned line
full = [s for s in rep['shots'] if s['club'] != 'PT' and s['logged']['pull'] >= 0.9]
fig, ax = plt.subplots(figsize=(8, 3.6))
x = np.arange(len(full)); fr = np.array([s['now']['fRaw'] for s in full]); b = np.array([s['now']['bias'] for s in full])
ax.fill_between(x, b - 0.06, b + 0.06, color=C3, alpha=0.18, step='mid', label='straight zone today (learned line ± 0.06)')
ax.fill_between(x, b - 0.168, b + 0.168, color=C3, alpha=0.07, step='mid', label='still labelled STRAIGHT (± 0.168)')
ax.plot(x, b, color=C3, lw=1, drawstyle='steps-mid')
cols = [C1 if '1737' in s['log'] else C2 if '1753' in s['log'] else C4 for s in full]
ax.scatter(x, fr, c=cols, s=18, zorder=3)
for t, c in [('Round 15.1 log', C1), ('Round 16 log', C2), ('Round 16.1 log', C4)]: ax.scatter([], [], c=c, s=18, label=t)
ax.axhline(0, color='#888', lw=0.6)
ax.set_xlabel('full swing (in the order played)'); ax.set_ylabel('flick vs pull line (tan, + right)')
ax.set_title('Your full-swing flicks, replayed through Round 18.1 (left = pull-fade)')
ax.legend(fontsize=7.5, loc='lower right', ncol=2, frameon=False); fig.tight_layout(); fig.savefig(O + '/1-full-swing-flicks.png'); plt.close(fig)
# 2. sensitivity: where the ball lands vs flick angle / px, per club, with his flicks as a rug
fig, ax = plt.subplots(figsize=(8, 3.8)); Lpx = 1.21 * 195.8
for id, c in [('DR', C1), ('6I', C2), ('PW', C3), ('SW', C4)]:
    R = sens['full'][id]; ax.plot([r['f'] * Lpx for r in R], [r['offLand'] for r in R], color=c, label=f"{id} ({sens['bag'][id]['carryM']:.0f} m carry)")
for yv in (15, -15): ax.axhline(yv, color='#999', lw=0.7, ls='--')
ax.text(-140, 15.6, 'half a 30 m fairway', fontsize=7.5, color='#666')
ax.axvspan(-0.06 * Lpx, 0.06 * Lpx, color=C3, alpha=0.15); ax.axvspan(-0.168 * Lpx, 0.168 * Lpx, color=C3, alpha=0.06)
rf = np.array([s['now']['fRaw'] - s['now']['bias'] for s in full]) * Lpx
ax.plot(rf, np.full_like(rf, -24), '|', color='#333', ms=10, label='your full swings today (after the learned line)')
ax.set_xlim(-145, 145); ax.set_ylim(-26, 26)
ax.set_xlabel('sideways thumb drift at the start line, px (full pull of 237 px; 1 px ≈ 0.24°)'); ax.set_ylabel('lands off line, m (+ right)')
ax.set_title('How far a flick off your line moves the ball (no wind, flat ground, no lie scatter)')
ax.legend(fontsize=7.5, frameon=False, loc='upper right'); fig.tight_layout(); fig.savefig(O + '/2-drift-vs-offline.png'); plt.close(fig)
# 3. putts: his pull against the pull the hole needed (plays + 0.4 m), on the holes he played (positions rebuilt from the log)
P = [s for s in oh['shots'] if s['club'] == 'PT' and s.get('now')]
need = np.array([math.sqrt((s['playsNow'] + 0.4) / 24) for s in P]); pull = np.array([s['now']['pull'] for s in P]); pin = np.array([s['pinM'] for s in P])
fig, ax = plt.subplots(figsize=(5.6, 4.6))
sc = ax.scatter(need * 293.7, pull * 293.7, c=np.clip(pin, 0, 16), cmap='viridis', s=22)
lim = [40, 320]; ax.plot(lim, lim, color='#888', lw=0.8, label='pull = what the hole needed')
m = pin >= 2.5; bb, aa = np.polyfit(np.log(need[m]), np.log(pull[m]), 1); xx = np.linspace(0.2, 1.05, 50)
ax.plot(xx * 293.7, np.exp(aa + bb * np.log(xx)) * 293.7, color=C2, label=f'your trend (putts over 2.5 m): pull ∝ need^{bb:.2f}')
ax.set_xlim(lim); ax.set_ylim(lim); ax.set_xlabel('pull the putt needed, px (to finish 0.4 m past)'); ax.set_ylabel('your pull, px')
plt.colorbar(sc, ax=ax, label='putt length, m'); ax.legend(fontsize=7.5, frameon=False, loc='upper left')
ax.set_title('Your putts: short ones firm, long ones soft'); fig.tight_layout(); fig.savefig(O + '/3-putt-pull-vs-need.png'); plt.close(fig)
# 4. chips: his pull against what the pin needed
M = sens['mine']; M = [r for r in M if r['pinM'] <= 30]
fig, ax = plt.subplots(figsize=(5.6, 4.4)); L = 254.5
ax.scatter([r['need'] * L for r in M], [r['pull'] * L for r in M], c=C1, s=22)
ax.plot([60, 230], [60, 230], color='#888', lw=0.8, label='pull = what the pin needed')
for k, ls in [(1.15 ** (1 / 1.55), ':'), (0.85 ** (1 / 1.55), ':')]: ax.plot([60, 230], [60 * k, 230 * k], color='#bbb', lw=0.8, ls=ls)
ax.text(70, 205, 'dotted: finishes 15% long / short', fontsize=7.5, color='#777')
ax.set_xlabel('pull the chip needed, px (sand wedge, his lie, flat green)'); ax.set_ylabel('your pull, px'); ax.legend(fontsize=7.5, frameon=False, loc='upper left')
ax.set_title('Your chips (pin within 30 m)'); fig.tight_layout(); fig.savefig(O + '/4-chip-pull-vs-need.png'); plt.close(fig)
# 5. distance per px: chips and putts
fig, ax = plt.subplots(figsize=(7, 3.6)); px = np.linspace(20, 330, 200)
ax.plot(px, 24 * (np.clip(px / 293.7, 0, 1.12)) ** 2, color=C1, label='putt roll, m (today: 24 m × pull²)')
ax.plot(px, 24 * (np.clip(px / 293.7, 0, 1.12)) ** 1.6, color=C1, ls='--', label='putt, proposal B2 (pull^1.6)')
ch = sens['chip']; cp = [(v['px'], v['total']) for k, v in ch.items() if k.startswith('SW Fairway')]
ax.plot([p for p, t in cp], [t for p, t in cp], 'o-', color=C2, label='sand wedge chip from the fairway, total m')
ax.set_xlabel('pull, px'); ax.set_ylabel('m'); ax.set_ylim(0, 30); ax.legend(fontsize=7.5, frameon=False)
ax.set_title('Distance per px of pull (iPhone 402 × 874)'); fig.tight_layout(); fig.savefig(O + '/5-distance-per-px.png'); plt.close(fig)
print('ok')
# 6. putt simulation (puttmc.js): holed % and putts left > 1.5 m, by length, thumb and proposal
if os.path.exists(K + 'pmc.json'):
    S = json.load(open(K + 'pmc.json'))['summary']
    bands = ['2-4', '5-8', '10-15']; fig, axs = plt.subplots(1, 2, figsize=(9, 3.6))
    rows = [('base', 'card5', '18.1, readout ±5%', C3), ('base', 'card10', '18.1, readout ±10%', C1), ('base', 'taylor', '18.1, your thumb', C4),
            ('cup', 'taylor', 'C4 firmer cup, your thumb', C2), ('assist', 'card10', 'C2 assist, readout ±10%', '#777')]
    w = 0.16
    for j, (cf, md, lab, c) in enumerate(rows):
        hv = [S.get(f'{cf}|{b}|{md}|read', {}).get('holedPct', 0) for b in bands]; lv = [S.get(f'{cf}|{b}|{md}|read', {}).get('longLeavePct', 0) for b in bands]
        xs = np.arange(3) + (j - 2) * w
        axs[0].bar(xs, hv, w, color=c, label=lab); axs[1].bar(xs, lv, w, color=c)
    for a, t in zip(axs, ['holed %', 'left more than 1.5 m, %']): a.set_xticks(range(3)); a.set_xticklabels([b + ' m' for b in bands]); a.set_title(t)
    axs[0].legend(fontsize=7, frameon=False); fig.suptitle('Putts on real greens with the break read (Little Course, Grey Oaks)'); fig.tight_layout(); fig.savefig(O + '/6-putt-sim.png'); plt.close(fig)
    print('putt plot ok')
