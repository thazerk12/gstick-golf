const fs=require('fs'),vm=require('vm');const src=fs.readFileSync(require('./boot').KIT,'utf8').split('\n');
const boot=require('./boot');(async()=>{const errs=[];const ce=console.error;console.error=(...a)=>{errs.push(a.map(String).join(' ').slice(0,200));};
const g=boot(process.argv[2]);await new Promise(r=>setTimeout(r,300));const w=g.win;w.__sim=g.sim;
vm.runInContext('('+src.slice(95,198).join('\n').replace(/^function pageLib\(\) \{/,'function () {')+')()',w);
const F=w.__feel;F.begin();const T=w.__tempo;const res=[];
// full hole: tee with the game's default club, then whatever club it picks, putt when on the green, until holed or 12 strokes
const G=T.G;G.mode='aim';let strokes=0;
for(let k=0;k<12&&G.mode!=='holed'&&G.mode!=='card';k++){
  const ci=G.club, putt=T.E.CLUBS[ci].putter, b=G.ball;const aim=Math.atan2(G.hole.pin.x-b.x,G.hole.pin.z-b.z);
  const d=Math.hypot(G.hole.pin.x-b.x,G.hole.pin.z-b.z);
  const pull=putt?Math.min(1,T.puttPull?T.puttPull(d):0.5):1;
  const r=F.swing({ci,pull,up:putt?250:180,hold:100,hz:60,touch:60,follow:true,untilHoled:true,at:{x:b.x,z:b.z},aim});
  strokes++;res.push({club:T.E.CLUBS[ci].id,d:+d.toFixed(1),label:r.shot&&r.shot.label,mode:G.mode});
  for(let i=0;i<600&&G.mode!=='aim'&&G.mode!=='holed'&&G.mode!=='card';i++){g.sim.t+=1000/60;T.tick(1/60,false);}
}
console.log(JSON.stringify(res));console.log('errors',errs.length,errs.slice(0,3));process.exit(0)})().catch(e=>{console.log('FAIL',e);process.exit(1)});
