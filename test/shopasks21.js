// Career round (Taylor F-029, F-030): the brand on every club, an All brands tab, what each club is for, and what your bag is missing.
// Plain Node, nothing to install: node test/shopasks21.js
const boot = require('./stubdom14');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const textOf = (e) => (e._text || '') + (e._html || '').replace(/<[^>]*>/g, ' ') + e.children.map(textOf).join(' ');
let fails = 0;
const ok = (name, cond, info) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); };
(async () => {
  const r = boot({}); await wait(100); const S = r.T.save();
  r.byId.nKeep.click(); S.coins = 9000;
  r.byId.mShop.click();
  const tabs = r.byId.shopMakers.children;
  ok('the Brands row starts with All', tabs[0].textContent === 'All', tabs.map((t) => t.textContent));
  tabs[0].click();
  const cards = r.byId.shopList.querySelectorAll('.citem');
  const brandOf = (c) => { const b = c.querySelectorAll('.rk-brand')[0] || c.querySelectorAll('.br')[0]; return b ? textOf(b).trim() : ''; };
  const brands = [...new Set(cards.map(brandOf))];
  ok('All lists every brand\'s clubs (drivers first since round 31; L.A.B. makes putters only)', cards.length >= 15 && brands.length >= 4, [cards.length, brands]);
  ok('every card names its brand', cards.every((c) => brandOf(c)));
  ok('every card says how it compares with your club (round 35: plain chips, Taylor F-065)', cards.every((c) => /r35-chip /.test(c.innerHTML)));
  const miss = r.byId.shopList.querySelectorAll('.r35-open')[0], mt = miss ? miss.querySelectorAll('button').map((b) => b.textContent).join(' ') : '';
  ok('a new player\'s shop says what the bag is missing (round 35: the open spots as chips)', /3 wood/.test(mt) && /lob wedge/.test(mt), mt);
  const chips = miss ? miss.querySelectorAll('button').map((b) => b.textContent) : [];
  ok('chips go to the clubs that fill the gaps', ['+ 3 wood', '+ 7 iron', '+ lob wedge'].every((k) => chips.indexOf(k) >= 0), chips);
  if (miss) { miss.querySelectorAll('button')[0].click(); ok('a chip opens that kind of club', r.byId.shopList.querySelectorAll('.rk-h').length === 1, r.byId.shopList.querySelectorAll('.rk-h').map((e) => e.textContent)); }
  const c0 = r.byId.shopList.querySelectorAll('.citem')[0]; c0.dispatch('click', { target: c0 });
  const page = textOf(r.byId.shopClub);
  ok('the club page says what buying it does for the open spot and names the brand (round 35)', /r35-does|r35-chip/.test(r.byId.shopClub.innerHTML + r.byId.shopClub.querySelectorAll('.r35-does').map((e) => e.className).join(' ')) && /Titleist|PING|TaylorMade|Callaway|L\.A\.B/.test(page), page.slice(0, 200));
  r.byId.sBack && r.byId.sBack.click(); r.byId.sBack && r.byId.sBack.click();
  r.byId.mBag.click();
  const rows = r.byId.bagList.children.map(textOf).join(' | ');
  ok('My Bag rows name the brand', /U\.S\. Kids/.test(rows), rows.slice(0, 160));
  const errs = r.errors ? r.errors() : [];
  ok('no errors', !errs.length, errs);
  console.log(fails ? fails + ' failed' : 'all passed'); process.exitCode = fails ? 1 : 0;
})();
