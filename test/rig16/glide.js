// node test/rig16/glide.js SITE: camera speed per frame after contact (driver, 60 fps): looks for jumps
const fs=require('fs'),vm=require('vm');const src=fs.readFileSync(require('./boot').KIT,'utf8').split('\n');
const boot=require('./boot');(async()=>{const g=boot(process.argv[2]);await new Promise(r=>setTimeout(r,300));const w=g.win;w.__sim=g.sim;
vm.runInContext('('+boot.kitPart('pageLib').replace(/^function pageLib\(\) \{/,'function () {')+')()',w);
const F=w.__feel;F.begin();const T=w.__tempo;const rec=[];const t0=T.tick;T.tick=function(dt,d){t0(dt,d);const c=T.camera;c.updateMatrixWorld();const q=c.quaternion;rec.push({p:c.position.clone(),q:q.clone(),fov:c.fov,ph:T.CV.phase,m:T.G.mode});};
for(const ci of [0,10]){rec.length=0;const r=F.swing({ci,pull:1,up:180,hold:100,hz:60,touch:60,follow:true});const c=rec.findIndex(x=>x.ph==='follow');
const sp=[],rot=[];for(let i=c+1;i<Math.min(rec.length,c+120);i++){sp.push(+(rec[i].p.distanceTo(rec[i-1].p)*60).toFixed(1));rot.push(+(rec[i].q.angleTo(rec[i-1].q)*180/Math.PI*60).toFixed(0));}
console.log('club',ci,'cam m/s from contact (every 3rd frame):',sp.filter((_,i)=>i%3==0).join(' '));console.log('   turn deg/s:',rot.filter((_,i)=>i%3==0).join(' '));console.log('   max frame-to-frame change in speed m/s:',Math.max(...sp.slice(1).map((v,i)=>Math.abs(v-sp[i]))).toFixed(1),' max turn deg/s',Math.max(...rot),' max frame-to-frame change in turn deg/s (round 19: every frame, a hitch above ~15):',Math.max(...rot.slice(1).map((v,i)=>Math.abs(v-rot[i]))));}
process.exit(0)})();
