# Replays a shot log through the round 16 learned line (FEEL.learn) and straight zone: how many full swings start off line.
# python3 test/rig16/shotlog16.py <shotlog.json>
import json,sys,statistics as st
S=[s for s in json.load(open(sys.argv[1]))['shots'] if s['club']!='PT']
def pm(f,dead,span=0.9): a=abs(f); return 0 if a<=dead else (1 if f>0 else -1)*min(1.6,(a-dead)/span)
def ss(a,b,x): t=max(0,min(1,(x-a)/(b-a))); return t*t*(3-2*t)
for k,cap,dead,minP,scale in [(0,0,0.05,0,False),(0.9,0.1,0.06,0.5,False),(0.9,0.1,0.06,0.85,True),(0.9,0.12,0.06,0.85,True),(1.0,0.12,0.06,0.85,True)]:
  hist=[];ws=[]
  for s in S:
    q=hist[-15:]; b=max(-cap,min(cap,st.median(q)*k)) if len(q)>=5 else 0
    if scale: b*=ss(0.55,0.9,s['pull'])
    ws.append((s,pm(s['f']-b,dead)))
    if abs(s['f'])<=0.3 and s['pull']>=minP: hist.append(s['f'])
  L=[w for s,w in ws if s['pull']>=0.9]; P=[w for s,w in ws if s['pull']<0.9]
  print(f"k {k} cap {cap} dead {dead} minPull {minP} scaled {scale}: full: pull-fade {sum(w<0 for w in L)} push-draw {sum(w>0 for w in L)} straight {sum(w==0 for w in L)} of 30 | partial: left {sum(w<0 for w in P)} right {sum(w>0 for w in P)} straight {sum(w==0 for w in P)} of {len(P)}")
