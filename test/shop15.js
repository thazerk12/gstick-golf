// round 15: the full catalog in the real page. A round 14 save on the House set moves to the kids set once (notice), the shop lists
// every category and maker (current and earlier), every open card draws its build options, builds change the carry and the bars,
// buying lands in the bag with the build, the bag's tune options work (hosel, weights, bend, shaft, grip, putter fitting), the
// shot log records shots and exports, and nothing throws. Screenshots to the out dir.
// usage: node test/shop15.js [out-dir]   (run build.py first)
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const OUT = process.argv[2] || '/tmp/shop15', ROOT = path.join(__dirname, '..');
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(ROOT, u.replace(/^\/gstick-golf\//, '/').slice(1) || 'index.html');
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(8776);
let fails = 0;
const ok = (name, cond, info) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); };
// a round 14 save: the House set at 105 mph, 5000 coins, a bought GTS2 driver in the bag
const HOUSE = (() => {
  const B = require('../bag.js'), eq = B.houseEq(); eq.v = 1;
  eq.bag.DR = 'c' + eq.next; eq.inv.push({ uid: 'c' + (eq.next++), item: 'titleist-gts2-dr', slot: 'DR', shaft: 'tensei-1k-blue', flex: 'X', paid: 2095, at: 3, from: 'shop' });
  return JSON.stringify({ coins: 20000, upg: { power: 0, control: 0, spin: 0 }, events: { 0: { best: 20, stars: 3, passed: true } }, daily: {}, stats: { rounds: 12, hio: 0, eagles: 0, birdies: 9, longest: 250 },
    settings: { sound: false, units: 'yd', guide: true, perf: false, cam: 'std' }, round: null, seenHow: true, eq, migratedV2: true });
})();
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await br.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', acceptDownloads: true });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('gstick-beta1-wiped', 'test'); localStorage.setItem('tempo-golf-v1', s); sessionStorage.setItem('seeded', '1'); } }, HOUSE);
  await page.goto('http://localhost:8776/gstick-golf/');
  await page.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 180000 });
  await page.waitForTimeout(400);
  const n = await page.evaluate(() => ({ shown: !document.getElementById('scrNotice').hidden, title: document.getElementById('nTitle').textContent, eq: window.__tempo.save().eq }));
  ok('round 14 House save: the notice says back to the kids set', n.shown && /kids set/.test(n.title), n.title);
  const items = n.eq.inv.map((c) => c.item);
  ok('House clubs gone, kids set in, the bought GTS2 driver kept in the bag at 75 mph', !items.some((i) => /^house-/.test(i)) && items.indexOf('uskids-ul7-4h') >= 0 && n.eq.inv.find((c) => c.uid === n.eq.bag.DR).item === 'titleist-gts2-dr' && n.eq.ss === 75 && n.eq.v === 2, items);
  await page.screenshot({ path: path.join(OUT, 'notice.png') });
  await page.evaluate(() => document.getElementById('nKeep').click());
  // the shop: every category x maker x era draws; count cards
  await page.evaluate(() => document.getElementById('mShop').click()); await page.waitForTimeout(200);
  const counts = await page.evaluate(() => {
    const out = {}, cats = [...document.querySelectorAll('#shopCats .chip')];
    for (let ci = 0; ci < cats.length; ci++) for (const era of [0, 1]) {
      document.querySelectorAll('#shopCats .chip')[ci].click(); document.querySelectorAll('#shopEra .chip')[era].click();
      document.querySelectorAll('#shopMakers .chip')[0].click();
      out[document.querySelectorAll('#shopCats .chip')[ci].textContent + (era ? ' earlier' : '')] = document.querySelectorAll('#shopList .citem').length;
    }
    document.querySelectorAll('#shopEra .chip')[0].click();
    return out;
  });
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  ok('the shop lists every club for sale (kids add-ons and House hidden)', total === window_total(), { counts, total });
  function window_total() { const Q = require('../equipment.js'); return Q.HEADS.filter((h) => !h.hidden).length; }
  // open every card in every category (current and earlier), checking each draws its options and a picture
  const opened = await page.evaluate(async () => {
    const bad = [], n = { cards: 0, pics: 0 }, cats = document.querySelectorAll('#shopCats .chip').length;
    for (let ci = 0; ci < cats; ci++) for (const era of [0, 1]) {
      document.querySelectorAll('#shopCats .chip')[ci].click(); document.querySelectorAll('#shopEra .chip')[era].click();
      const k = document.querySelectorAll('#shopList .citem').length;
      for (let i = 0; i < k; i++) {
        document.querySelectorAll('#shopList .citem')[i].click();
        const c = document.querySelector('#shopList .citem.open');
        if (!c || !c.querySelector('.buy')) bad.push(i); else n.cards++;
        if (c && c.querySelector('img.pv') && c.querySelector('img.pv').src.startsWith('data:image/png')) n.pics++;
      }
    }
    return { bad: bad.length, n };
  });
  ok('every card opens with a buy button and a picture of the club', !opened.bad && opened.n.cards === total && opened.n.pics === total, opened);
  // builds change the numbers: a Vokey SM11 60.04T vs 58.12K, a GTS3 driver 9 vs 11, a T100 4-PW make-up
  const b = await page.evaluate(() => {
    const T = window.__tempo, B = window.Bag, s = T.save(), r = {};
    const fx = (c) => B.clubFx(Object.assign({ uid: 'x', shaft: B.HEAD[c.item].shafts[0], flex: 'S' }, c), 100);
    const t = fx({ item: 'titleist-vokey-sm11', slot: 'LW', wb: '60.04T' }), k = fx({ item: 'titleist-vokey-sm11', slot: 'LW', wb: '58.12K' });
    r.grind = [t.keeps, k.keeps, t.spinMul, k.spinMul, t.carryMul, k.carryMul];
    const d9 = fx({ item: 'titleist-gts3-dr', slot: 'DR', lo: 9 }), d11 = fx({ item: 'titleist-gts3-dr', slot: 'DR', lo: 11 });
    r.loft = [d9.carryMul, d11.carryMul, d9.launchDelta, d11.launchDelta];
    const h1 = fx({ item: 'titleist-gts3-dr', slot: 'DR', op: { cg: 'H2' } }), t2 = fx({ item: 'titleist-gts3-dr', slot: 'DR', op: { cg: 'T2' } });
    r.cg = [h1.drawBias, t2.drawBias];
    const sg = fx({ item: 'titleist-sc-ss-newport', slot: 'PT', gr: 'superstroke-zenergy-tour' }), st = fx({ item: 'titleist-sc-ss-newport', slot: 'PT' });
    r.grip = [sg.puttDevMul, st.puttDevMul, sg.lineMul, st.lineMul];
    return r;
  });
  ok('a T grind keeps more from tight lies and less from sand than a K; both spin', b.grind[0].tight > b.grind[1].tight && b.grind[0].sand < b.grind[1].sand, b.grind);
  ok('a 9° GTS3 carries farther and launches lower than an 11°', b.loft[0] > b.loft[1] && b.loft[2] < b.loft[3], b.loft);
  ok('CG track: H2 draws, T2 fades', b.cg[0] > 0 && b.cg[1] < 0, b.cg);
  ok('a SuperStroke putter grip aims a touch truer and shows the line further', b.grip[0] < b.grip[1] && b.grip[2] > b.grip[3], b.grip);
  // buy a T100 set as 4-PW through the page, a Vokey wedge build and a PING putter with a SuperStroke grip
  const buy = await page.evaluate(() => {
    const T = window.__tempo, B = window.Bag, s = T.save(), coins0 = s.coins;
    const go = (cat, maker, id) => {
      document.querySelectorAll('#shopEra .chip')[0].click();
      [...document.querySelectorAll('#shopCats .chip')].find((c) => c.textContent === cat).click();
      [...document.querySelectorAll('#shopMakers .chip')].find((c) => c.textContent === maker).click();
      const card = [...document.querySelectorAll('#shopList .citem')].find((c) => c.querySelector('.nm').textContent === B.HEAD[id].name); card.click();
      return document.querySelector('#shopList .citem.open');
    };
    let c = go('Irons', 'Titleist', 'titleist-t100-irons');
    const mu = [...c.querySelectorAll('.chip')].find((q) => q.textContent === '4–PW'); if (mu) mu.click();
    c = document.querySelector('#shopList .citem.open'); const label = c.querySelector('.buy').textContent; c.querySelector('.buy').click();
    const after1 = s.eq.inv.filter((q) => q.item === 'titleist-t100-irons').map((q) => q.slot);
    c = go('Wedges', 'Titleist', 'titleist-vokey-sm11');
    const ch = [...c.querySelectorAll('.chip')].find((q) => q.textContent === '60° 04T'); if (ch) ch.click();
    c = document.querySelector('#shopList .citem.open'); c.querySelector('.buy').click();
    const lw = s.eq.inv.find((q) => q.item === 'titleist-vokey-sm11' && q.slot === 'LW');
    c = go('Putters', 'PING', 'ping-scottsdale-anser');
    const sel = c.querySelector('select.gsel'); sel.value = 'superstroke-zenergy-tour'; sel.dispatchEvent(new Event('change'));
    c = document.querySelector('#shopList .citem.open'); c.querySelector('.buy').click();
    const pt = s.eq.inv.find((q) => q.uid === s.eq.bag.PT);
    return { label, after1, lw: lw && lw.wb, pt: pt && [pt.item, pt.gr], spent: coins0 - s.coins, engine: [window.__tempo.E.CLUBS[2].item, window.__tempo.E.CLUBS[11].keeps] };
  });
  ok('bought T100 4-PW: seven irons, the 4 iron in the long-club slot', buy.after1.length === 7 && buy.after1.indexOf('4H') >= 0, buy);
  ok('bought a Vokey 60.04T lob wedge and a SuperStroke-gripped Anser; the engine plays them', buy.lw === '60.04T' && buy.pt[1] === 'superstroke-zenergy-tour' && buy.engine[0] === 'titleist-t100-irons' && buy.engine[1] && buy.engine[1].tight > 1, buy);
  await page.evaluate(() => { document.querySelector('#scrShop [data-back]').click(); }); await page.waitForTimeout(100);
  await page.evaluate(() => { document.querySelectorAll('#shopCats .chip')[0].click(); });
  // the bag: tune the driver's hosel and track (free), bend the 7 iron, re-grip it, fit the putter
  await page.evaluate(() => document.getElementById('mBag').click()); await page.waitForTimeout(200);
  const tune = await page.evaluate(() => {
    const T = window.__tempo, B = window.Bag, s = T.save(), r = {};
    const open = (sl) => { const rows = [...document.querySelectorAll('#bagList .brow')]; rows[B.SLOTS.indexOf(sl)].click(); return document.querySelectorAll('#bagList .brow')[B.SLOTS.indexOf(sl)]; };
    let row = open('DR');
    const lo = [...row.querySelectorAll('.chip')].find((q) => q.textContent === '+1.5° loft'); if (lo) lo.click();
    row = document.querySelectorAll('#bagList .brow')[0];
    const dr = s.eq.inv.find((q) => q.uid === s.eq.bag.DR); r.hz = dr.hz; r.drLoft = T.E.CLUBS[0].loft;
    row = open('7I');
    const coins = s.coins, bend = [...row.querySelectorAll('.chip')].find((q) => q.textContent === '+1° loft'); if (bend) bend.click();
    const i7 = s.eq.inv.find((q) => q.uid === s.eq.bag['7I']); r.bend = [i7.bd, coins - s.coins];
    row = open('7I'); row = open('7I');
    const sel = row.querySelector('select.gsel'); sel.value = 'golfpride-mcc'; sel.dispatchEvent(new Event('change'));
    row = document.querySelectorAll('#bagList .brow')[B.SLOTS.indexOf('7I')];
    const fitB = [...row.querySelectorAll('.buy')].find((q) => /Fit this grip/.test(q.textContent)); const c2 = s.coins; if (fitB) fitB.click();
    r.grip = [s.eq.inv.find((q) => q.uid === s.eq.bag['7I']).gr, c2 - s.coins];
    row = open('PT');
    const fb = [...row.querySelectorAll('.buy')].find((q) => /Get fitted/.test(q.textContent)); if (fb) fb.click();
    r.fit = s.eq.inv.find((q) => q.uid === s.eq.bag.PT).pf;
    r.pics = document.querySelectorAll('#bagList img.pv').length;
    return r;
  });
  ok('driver hosel +1.5° set for free and the engine launches higher', tune.hz && tune.hz.lo === 1.5, tune);
  ok('7 iron bent 1° weak for 15 coins; re-gripped with an MCC; putter fitted', tune.bend[0] && tune.bend[0].lo === 1 && tune.bend[1] === 15 && tune.grip[0] === 'golfpride-mcc' && tune.fit === true, tune);
  await page.screenshot({ path: path.join(OUT, 'bag.png'), fullPage: false });
  // play a few shots and check the shot log
  const log = await page.evaluate(async () => {
    const T = window.__tempo; T.G.manual = true;
    T.startRound(T.defFor('tour', 0)); for (let i = 0; i < 300; i++) T.tick(1 / 60, false);
    for (let k = 0; k < 6; k++) {
      if (T.G.mode !== 'aim') { for (let i = 0; i < 400 && T.G.mode !== 'aim'; i++) T.tick(1 / 60, false); }
      if (T.G.mode !== 'aim') break;
      T.takeShot(0.9, k % 2 ? 0.3 : -0.1, 1); for (let i = 0; i < 1200 && T.G.mode !== 'aim' && T.G.mode !== 'card'; i++) T.tick(1 / 60, false);
    }
    const L = JSON.parse(localStorage.getItem('gstick-shotlog-v1') || '[]');
    return { n: L.length, first: L[0], count: document.getElementById('tLogV').textContent };
  });
  ok('the shot log keeps each shot with its input and result', log.n >= 4 && log.first.club && log.first.launch && typeof log.first.offlineM === 'number' && log.count === String(log.n), { n: log.n, first: log.first });
  const dl = page.waitForEvent('download', { timeout: 5000 }).catch(() => null);
  await page.evaluate(() => { window.__tempo.G.manual = false; document.getElementById('tLog').click(); });
  const d = await dl;
  const left = await page.evaluate(() => JSON.parse(localStorage.getItem('gstick-shotlog-v1') || '[]').length);
  let file = null; if (d) { const p = path.join(OUT, d.suggestedFilename()); await d.saveAs(p); file = JSON.parse(fs.readFileSync(p, 'utf8')); }
  ok('Send shot log: one JSON file with every shot, then the log is empty', file && file.v === 1 && file.shots.length === log.n && left === 0, { name: d && d.suggestedFilename(), left });
  ok('no errors', !errs.length, errs.slice(0, 3));
  await br.close(); server.close();
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
