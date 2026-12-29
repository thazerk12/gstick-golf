// round 37: your golfer (the locker room). Plain Node through the real game (test/stubdom14.js):
//   node test/golfer37.js
// The look is saved in save.look, old saves keep today's look, every place that draws you (cutscenes, the jacket, the tour badge)
// reads CUT_YOU, the screen's tabs, swatches, Tucked in and hat styles change it, and Developer mode keeps its own.
const boot = require('./stubdom14');
let fails = 0;
const ok = (name, cond, info) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const cerr = []; console.error = (...a) => { cerr.push(a.map((x) => (x && x.stack) || String(x)).join(' ')); };
const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0');
const find = (e, pred, out = []) => { for (const c of e.children || []) { if (pred(c)) out.push(c); find(c, pred, out); } return out; };
const byCls = (e, cls) => find(e, (c) => c.classList && c.classList.contains(cls));
const DEF = { shirt: 0x3B6FA8, pants: 0xC8B48A, hat: 'cap', hatCol: 0xFFFFFF, shoes: 0xFFFFFF, belt: 0x3A2B22 };
(async () => {
  // 1. a save from before round 37: today's look, nothing written
  {
    const old = JSON.stringify({ coins: 500, usd: true, migratedV2: true, seenHow: true, eq: null });
    const r = boot({ store: old, courses: true }); await wait(60);
    const T = r.T, Y = T.CUT_YOU;
    ok('old save: you look as before (blue shirt, khakis, white cap and shoes, brown belt)', Y.hat === 'cap' && Y.col.shirt === DEF.shirt && Y.col.pants === DEF.pants && Y.col.hat === DEF.hatCol && Y.col.shoes === DEF.shoes && Y.col.belt === DEF.belt, { hat: Y.hat, col: Y.col });
    ok('old save: no look is written until you change something', T.save().look === undefined);
  }
  // 2. the screen, from My Bag
  const r = boot({ courses: true }); await wait(60);
  const T = r.T, d = r.w.document, S = T.save(), $ = (id) => d.getElementById(id), Y = T.CUT_YOU;
  S.seenHow = true;
  const bagBtn = $('bagMain').children.find((c) => c.id === 'bGolfer');
  ok('My Bag has "Your golfer" at the top', !!bagBtn && /Your golfer/.test(bagBtn.innerHTML) && /<svg/.test(bagBtn.innerHTML));
  bagBtn.click(); await wait(5);
  const scr = d.body.children.find((c) => c.id === 'scrGolfer');
  ok('it opens the locker room', !!scr && scr.hidden === false);
  const tabs = byCls(scr, 'gk-seg')[0].children, tab = (t) => tabs.find((b) => b.textContent === t);
  ok('four tabs: Shirt, Pants, Hat, Shoes; Shirt first', tabs.map((b) => b.textContent).join() === 'Shirt,Pants,Hat,Shoes' && tab('Shirt').className === 'on');
  const sw = () => byCls(scr, 'gk-sw'), swNamed = (n) => sw().find((b) => b.attrs['aria-label'] === n);
  ok('Shirt: 12 colours and 6 belts (tucked in), the blue one picked', sw().length === 18 && swNamed('Blue').classList.contains('on') && swNamed('Brown belt').classList.contains('on'));
  swNamed('Red').click();
  ok('picking red: the shirt is red in the save and on you', S.look && S.look.shirt === 0xC8102E && Y.col.shirt === 0xC8102E && JSON.parse(r.store['tempo-golf-v1'] || '{}').look.shirt === 0xC8102E, S.look);
  swNamed('White belt').click();
  ok('a white belt', Y.col.belt === 0xF4F1EA && S.look.belt === 0xF4F1EA);
  const tog = byCls(scr, 'gk-tog')[0]; tog.click();
  ok('untucked: no belt colours, the band takes the shirt\u2019s colour, the belt you picked is kept', S.look.tucked === false && sw().length === 12 && Y.col.belt === 0xC8102E && S.look.belt === 0xF4F1EA);
  byCls(scr, 'gk-tog')[0].click();
  ok('tucked again: the white belt is back', Y.col.belt === 0xF4F1EA && sw().length === 18);
  tab('Pants').click(); swNamed('Navy').click();
  ok('Pants: 8 colours; navy', sw().length === 8 && Y.col.pants === 0x2B3550);
  tab('Hat').click();
  const hats = byCls(scr, 'gk-hat');
  ok('Hat: four styles drawn as heads (No hat, Cap, Flat bill, Visor), 8 colours', hats.map((h) => h.attrs['aria-label']).join() === 'No hat,Cap,Flat bill,Visor' && hats.every((h) => h.children[0].tagName === 'CANVAS') && sw().length === 8);
  hats.find((h) => h.attrs['aria-label'] === 'Visor').click(); swNamed('Navy').click();
  ok('a navy visor', Y.hat === 'visor' && Y.col.hat === 0x24395E && S.look.hat === 'visor');
  byCls(scr, 'gk-hat').find((h) => h.attrs['aria-label'] === 'No hat').click();
  ok('no hat: the colours rest (greyed), the hat colour is kept for later', Y.hat === null && S.look.hat === 'none' && byCls(scr, 'gk-off').length === 1 && S.look.hatCol === 0x24395E);
  byCls(scr, 'gk-hat').find((h) => h.attrs['aria-label'] === 'Flat bill').click();
  tab('Shoes').click(); swNamed('Black').click();
  ok('Shoes: 6 colours; black', sw().length === 6 && Y.col.shoes === 0x13221A);
  ok('the bag row shows the new look', /c8102e/i.test(bagBtn.innerHTML) || /c8102e/i.test(byCls($('bagMain'), 'rk-ballrow').map((b) => b.innerHTML).join()));
  byCls(scr, 'rk-big')[0].click();
  ok('Done goes back to My Bag', scr.hidden === true && $('scrBag').hidden === false);
  // 3. every figure of you uses it: the cutscenes' figure, the jacket's, the tour badge
  { const f = T.cutFigure(Y); let red = 0, navy = 0, black = 0;
    for (const g of f.geos) { const c = g.attributes && g.attributes.color; if (!c) continue; for (let i = 0; i < c.array.length; i += 3) { const h = Math.round(c.array[i] * 255) * 65536 + Math.round(c.array[i + 1] * 255) * 256 + Math.round(c.array[i + 2] * 255); if (h === 0xC8102E) red++; if (h === 0x2B3550) navy++; if (h === 0x24395E) navy++; if (h === 0x13221A) black++; } }
    ok('the cutscene figure is built in your outfit (red shirt, navy pants and flat bill, black shoes)', red > 50 && navy > 50 && black > 10 && Y.hat === 'flat', { red, navy, black }); }
  // a real cutscene: Augusta's first tee, start to end, without errors
  S.career.name = 'Taylor Hays'; S.career.open = 15; S.career.ev = null; T.startStop(15); await wait(40);
  const kind = T.CUT.kind; let n = 0; while (T.CUT.on && n < 30 * 60) { T.tick(1 / 60, true); n++; }
  ok('a cutscene with you in it plays through', kind === 'intro' && n > 60);
  // 4. a fresh boot reads it back; a broken look falls back item by item
  { const store = r.store['tempo-golf-v1'], r2 = boot({ store, courses: true }); await wait(60); const Y2 = r2.T.CUT_YOU;
    ok('after a restart you still wear it', Y2.col.shirt === 0xC8102E && Y2.col.pants === 0x2B3550 && Y2.hat === 'flat' && Y2.col.hat === 0x24395E && Y2.col.shoes === 0x13221A && Y2.col.belt === 0xF4F1EA); }
  { const bad = JSON.stringify({ coins: 0, usd: true, migratedV2: true, look: { shirt: 'red', pants: 0x2B3550, hat: 'sombrero', hatCol: 12, shoes: null, belt: 0x13221A, tucked: 'yes' } });
    const r3 = boot({ store: bad, courses: true }); await wait(60); const Y3 = r3.T.CUT_YOU;
    ok('a look with bad values keeps the good ones and today\u2019s for the rest', Y3.col.shirt === DEF.shirt && Y3.col.pants === 0x2B3550 && Y3.hat === 'cap' && Y3.col.hat === DEF.hatCol && Y3.col.shoes === DEF.shoes && Y3.col.belt === 0x13221A); }
  ok('no errors', cerr.length === 0 && (r.errs || []).length === 0, cerr.slice(0, 3));
  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
