// round 15: a picture sheet of club looks (heads from the golfer's eyes and face-on, and grips), drawn by the real game.
// usage: node test/clubsheet15.js [out.png]   (run build.py first). Uses the in-game builder (__tempo.clubShot); no marks of any kind
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const OUT = process.argv[2] || '/tmp/clubsheet15.png', ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(ROOT, u.replace(/^\/gstick-golf\//, '/').slice(1) || 'index.html');
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(8775);
const ROWS = JSON.parse(process.env.ROWS || 'null') || [
  ['Titleist', [['titleist-gts3-dr', 'DR'], ['titleist-gt2-4h', '4H'], ['titleist-t100-irons', '7I'], ['titleist-620mb-irons', '7I'], ['titleist-vokey-sm11', 'SW', { wb: '56.14F' }], ['titleist-vokey-sm11', 'LW', { wb: '60.04T', fin: 'raw' }], ['titleist-sc-ss-newport', 'PT'], ['titleist-sc-phantom-11r-oc', 'PT']]],
  ['PING', [['ping-g440max-dr', 'DR'], ['ping-g440lst-3w', '3W'], ['ping-g440-irons', '7I'], ['ping-blueprint-t-irons', '7I'], ['ping-s259', 'SW'], ['ping-bunkr', 'LW'], ['ping-scottsdale-anser', 'PT'], ['ping-tec-ketsch-4', 'PT']]],
  ['TaylorMade', [['taylormade-qi4dls-dr', 'DR'], ['taylormade-qi4dmax-3w', '3W'], ['taylormade-p790-irons', '7I'], ['taylormade-qimax-irons', '7I'], ['taylormade-mg5', 'SW'], ['taylormade-hitoe5', 'LW'], ['taylormade-tp-reserve-b11', 'PT'], ['taylormade-spider-ztmax', 'PT']]],
  ['Callaway', [['callaway-quantummax-dr', 'DR'], ['callaway-quantummaxd-3w', '3W'], ['callaway-apexmb-irons', '7I'], ['callaway-quantummax-irons', '7I'], ['callaway-opus-sp', 'SW'], ['callaway-cb12', 'LW'], ['callaway-odyssey-aidual1', 'PT'], ['callaway-odyssey-aidual-7-db', 'PT']]],
  ['L.A.B. and U.S. Kids', [['lab-df3', 'PT'], ['lab-mezz2i', 'PT'], ['lab-link21', 'PT'], ['lab-oz1', 'PT'], ['uskids-ul7-dr', 'DR'], ['uskids-ul7-6i', '6I'], ['uskids-ul7-sw', 'SW'], ['uskids-ul7-pt', 'PT']]],
];
const GRIPS = [['golfpride-tour-velvet', 'swing'], ['golfpride-mcc', 'swing'], ['golfpride-cp2-wrap', 'swing'], ['lamkin-crossline', 'swing'], ['winn-dri-tac', 'swing'], ['superstroke-s-tech', 'swing'],
  ['superstroke-zenergy-tour', 'putter'], ['superstroke-zenergy-flatso', 'putter'], ['superstroke-traxion-pistol-gt', 'putter'], ['lab-press-ii-3', 'putter'], ['golfpride-pro-only', 'putter'], ['scotty-cameron-pistolero', 'putter']];
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await br.newContext({ viewport: { width: 900, height: 900 }, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('http://localhost:8775/gstick-golf/');
  await page.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 180000 });
  const url = await page.evaluate(async ({ ROWS, GRIPS }) => {
    const T = window.__tempo, B = window.Bag, W = 230, Hc = 300, cols = 8;
    const rowsN = ROWS.length + 2;
    const cv = document.createElement('canvas'); cv.width = W * cols + 40; cv.height = Hc * rowsN + 120; const g = cv.getContext('2d');
    g.fillStyle = '#f3ecd8'; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = '#13221a'; g.font = '700 34px Archivo, sans-serif'; g.fillText('G$tick Golf round 15: club looks (first pass)', 20, 50);
    g.font = '400 18px Archivo, sans-serif'; g.fillText('Woods and putters from the golfer\u2019s eyes (big) and face-on (small); irons and wedges from behind (big) and at address (small). Shapes and plain colours only, no marks.', 20, 80);
    const load = (src) => new Promise((r) => { const im = new Image(); im.onload = () => r(im); im.src = src; });
    let y = 110;
    for (const [maker, list] of ROWS) {
      g.fillStyle = '#13221a'; g.font = '700 22px Archivo, sans-serif'; g.fillText(maker, 20, y + 20);
      for (let k = 0; k < list.length; k++) {
        const [id, slot, build] = list[k], h = B.HEAD[id]; if (!h) continue;
        const iron = h.kind === 'iron' || h.kind === 'wedge';
        const a = await load(T.clubShot({ item: id, slot, build }, iron ? 'back' : 'address', 220));
        const f = await load(T.clubShot({ item: id, slot, build }, iron ? 'address' : 'face', 110));
        const x = 20 + k * W; g.drawImage(a, x, y + 28, 210, 210); g.drawImage(f, x + 130, y + 168, 90, 90);
        g.fillStyle = '#13221a'; g.font = '600 15px Archivo, sans-serif'; const nm = h.name + (build && build.wb ? ' ' + build.wb : slot === '7I' ? ' (7 iron)' : '');
        g.fillText(nm.length > 30 ? nm.slice(0, 29) + '\u2026' : nm, x, y + 258);
        g.font = '400 13px Archivo, sans-serif'; g.fillStyle = '#4a5a50'; g.fillText((B.MAKERS[h.maker] || '') + ' \u00b7 ' + (h.look.shape || h.look.type) + (h.look.neck ? ' \u00b7 ' + h.look.neck : ''), x, y + 276);
      }
      y += Hc;
    }
    g.fillStyle = '#13221a'; g.font = '700 22px Archivo, sans-serif'; g.fillText('Grips (each in its first two colourways)', 20, y + 20);
    let k = 0;
    for (const [gid, kind] of GRIPS) {
      const gr = B.GRIP[gid]; if (!gr) continue;
      for (const col of gr.colors.slice(0, 1)) {
        const item = kind === 'putter' ? 'titleist-sc-ss-newport' : 'titleist-t100-irons', slot = kind === 'putter' ? 'PT' : '7I';
        const im = await load(T.clubShot({ item, slot, build: { gr: gid, gc: col.k } }, 'grip', 200));
        const im2 = gr.colors[1] ? await load(T.clubShot({ item, slot, build: { gr: gid, gc: gr.colors[1].k } }, 'grip', 200)) : null;
        const x = 20 + (k % 6) * (W * cols / 6), yy = y + 28 + Math.floor(k / 6) * 150;
        g.drawImage(im, x, yy, 120, 120); if (im2) g.drawImage(im2, x + 120, yy, 120, 120);
        g.fillStyle = '#13221a'; g.font = '600 14px Archivo, sans-serif'; g.fillText(gr.maker + ' ' + gr.model, x, yy + 128);
        g.font = '400 12px Archivo, sans-serif'; g.fillStyle = '#4a5a50'; g.fillText(gr.colors.slice(0, 2).map((c) => c.name).join(' / '), x, yy + 144);
        k++;
      }
    }
    return cv.toDataURL('image/png');
  }, { ROWS, GRIPS });
  fs.writeFileSync(OUT, Buffer.from(url.split(',')[1], 'base64'));
  console.log('wrote', OUT, errs.length ? 'ERRORS ' + errs.join(' | ') : 'no errors');
  await br.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
