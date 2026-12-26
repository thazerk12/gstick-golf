// Pull/fade with a thumb that drifts left: 30 driver swings, a steady drift of DX px over the flick plus random +-NOISE px
const fs=require('fs'),vm=require('vm');const src=fs.readFileSync(require('./boot').KIT,'utf8').split('\n');
const boot=require('./boot');(async()=>{const site=process.argv[2],DX=+process.argv[3],NOISE=+process.argv[4];const g=boot(site);await new Promise(r=>setTimeout(r,300));const w=g.win;w.__sim=g.sim;
vm.runInContext('('+src.slice(95,198).join('\n').replace(/^function pageLib\(\) \{/,'function () {')+')()',w);
const F=w.__feel;F.begin();const T=w.__tempo;let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const out=[];for(let i=0;i<30;i++){const dx=DX+(rnd()*2-1)*NOISE;const r=F.swing({ci:0,pull:1,up:180,hold:100,hz:60,touch:60,dx});const L=T.G.shot&&T.G.shot.log;out.push({dx:+dx.toFixed(1),dev:L?L.dev:null,f:L?L.f:null,fRaw:L?L.fRaw:null,bias:L?L.bias:null,label:T.G.shot&&T.G.shot.label});}
// dev > 0 starts left and curves right (a pull-fade), dev < 0 a push-draw
const n=out.length,pf=out.filter(o=>o.dev>0.02).length,pd=out.filter(o=>o.dev<-0.02).length,last20=out.slice(10),l20=last20.filter(o=>o.dev>0.02).length,pure=last20.filter(o=>o.label==='PURE').length;
console.log(JSON.stringify({DX,NOISE,pullFade:pf+'/'+n,pushDraw:pd+'/'+n,last20_pullFade:l20+'/20',last20_pure:pure+'/20',biasEnd:out[n-1].bias,sample:out.slice(-3)}));process.exit(0)})().catch(e=>{console.error(e);process.exit(1)});
