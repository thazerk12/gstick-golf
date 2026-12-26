const boot=require('./boot');(async()=>{const g=boot(process.argv[2]);await new Promise(r=>setTimeout(r,300));const T=g.win.__tempo;
function run(P,jit,drop){T.PACE.n=0;T.PACE.P=0;T.PACE.ts=0;T.PACE.V=0;let tr=0,tg=0,errs=[],seed=1;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
let prev=0;for(let i=0;i<600;i++){let ideal=(i+1)*P;if(drop&&i%50==25)ideal+=P;const ts=ideal+(rnd()-0.5)*2*jit;const raw=ts-prev;prev=ts;const d=T.paceDt(raw);tg+=d;tr=ts;if(i>30)errs.push(d);}
const m=errs.reduce((a,b)=>a+b,0)/errs.length;const sd=Math.sqrt(errs.reduce((a,b)=>a+(b-m)**2,0)/errs.length);return {drift_ms:+(tg-tr).toFixed(2),dt_sd_ms:+sd.toFixed(2),raw_sd_ms:+(jit*Math.sqrt(2/3)).toFixed(2)};}
console.log('60Hz +-3ms',run(16.667,3));console.log('30Hz +-4ms',run(33.333,4));console.log('60Hz drops',run(16.667,2,true));console.log('120Hz +-1.5',run(8.333,1.5));process.exit(0)})();
