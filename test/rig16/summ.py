import sys,json
for l in sys.stdin:
  if l.startswith('  head'): print(l.strip()[:220]); continue
  if '@' not in l: continue
  k,j=l.split(' ',1); d=json.loads(j); print(k,{x:d[x] for x in ['downswingMs','visibleDownswingMs','headMaxPxFrame','maxJumpDownDeg','followMs','headStopMs','last4SharePct','camMoveMs','camCatchMs','ballOnScreenPct','fovRange','label']})
