// Overswing by how far the thumb pulls (share of swingLen): driver, 180 ms flick, straight
const fs=require('fs'),vm=require('vm');const src=fs.readFileSync(require('./boot').KIT,'utf8').split('\n');
const boot=require('./boot');(async()=>{const g=boot(process.argv[2]);await new Promise(r=>setTimeout(r,300));const w=g.win;w.__sim=g.sim;
vm.runInContext('('+src.slice(95,198).join('\n').replace(/^function pageLib\(\) \{/,'function () {')+')()',w);
const F=w.__feel;F.begin();const T=w.__tempo;
for(const pull of [1,1.12,1.2,1.3,1.43,1.5,1.6]){F.swing({ci:0,pull,up:180,hold:100,hz:60,touch:60});const L=T.G.shot&&T.G.shot.log;console.log('pull',pull,'power',L&&L.power,'over',L&&L.over,'label',T.G.shot&&T.G.shot.label);}process.exit(0)})();
