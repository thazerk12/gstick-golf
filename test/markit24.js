// Round 24: Mark it (Developer mode) and the first/last name. Usage: node test/markit24.js [site]
// Checks: the MARK button shows only in a Developer mode round; a mark freezes the game and the view, the tap lands on the
// ground under the finger, the note saves with course, hole, spot, camera and a picture (IndexedDB), the game resumes
// exactly; marks during the flyover; the list (pause and Settings), copy as text, delete; the real save is never written;
// with Developer mode off there's no MARK button. Names: two boxes on the tour, the caddie's bib takes the last name, an old
// one-word name still works, Settings > Your name edits it.
const path = require('path'), fs = require('fs');
const L = require('./kit/lib.js');
const site = process.argv[2] || L.REPO;
const fails = []; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails.push(m); };
const FX = path.join(L.REPO, 'test/kit/ref/saves/r18_1-career.json');
const store0 = (() => { const j = JSON.parse(fs.readFileSync(FX, 'utf8')); const v = j.store != null ? j.store : j; return typeof v === 'string' ? v : JSON.stringify(v); })();
(async () => {
  const { chromium } = require(L.PW);
  const br = await chromium.launch({ executablePath: L.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  // ---- Mark it ----
  {
    const g = await L.openGame(site, { br, store: store0, init: () => { localStorage.setItem('gstick-devmode-v1', '1'); } });
    const pg = g.pg; pg.on('dialog', (d) => d.accept());
    await pg.waitForTimeout(400); if (await pg.evaluate(() => !document.getElementById('scrNotice').hidden)) await pg.click('#nKeep');
    const real0 = await pg.evaluate(() => localStorage.getItem('tempo-golf-v1'));
    ok(await pg.evaluate(() => window.__tempo.dev.on), 'Developer mode on');
    ok(await pg.evaluate(() => document.getElementById('btnMark').hidden), 'no MARK button on the menu');
    const jump = async (label, hole) => {
      await pg.click('#mSet'); await pg.selectOption('#dvCourse', { label }); await pg.selectOption('#dvHole', String(hole)); await pg.click('#dvGo');
      await pg.waitForTimeout(800); if (await pg.evaluate(() => !document.getElementById('scrHow').hidden)) await pg.click('#howGo');
      await pg.waitForFunction(() => window.__tempo.G.hole && !window.__tempo.G.loadingCourse && window.__tempo.G.mode !== 'menu', null, { timeout: 180000 });
    };
    const toAim = () => pg.evaluate(() => { const T = window.__tempo, G = T.G; G.manual = true; let n = 0; while (G.mode !== 'aim' && n++ < 4000) T.tick(1 / 60, false); for (let i = 0; i < 90; i++) T.tick(1 / 60, false); G.manual = false; return G.mode; });
    await jump('Pebble Beach', 7);
    ok(await toAim() === 'aim', 'reached address'); await pg.waitForTimeout(800);
    ok(await pg.evaluate(() => !document.getElementById('btnMark').hidden), 'MARK button shows at address');
    await pg.screenshot({ path: '/tmp/r24/mark-0-address.png' });
    await pg.click('#btnMark');
    const a = await pg.evaluate(() => { const T = window.__tempo; return { on: T.mark.MK.on, paused: T.G.paused, layer: !document.getElementById('markLayer').hidden, hint: !document.getElementById('markHint').hidden, cam: T.camera.position.toArray() }; });
    ok(a.on && a.paused && a.layer && a.hint, 'MARK: game stops, "Tap the spot" shows');
    await pg.waitForTimeout(1200);
    const camHeld = await pg.evaluate((c0) => window.__tempo.camera.position.toArray().every((v, i) => Math.abs(v - c0[i]) < 1e-6), a.cam);
    ok(camHeld, 'the view holds still while marking');
    // the tap lands on the ground under the finger: tap where the ball is drawn
    const bs = await pg.evaluate(() => { const T = window.__tempo, b = T.G.ball, v = new (T.THREE || window.THREE).Vector3(b.x, T.G.hole.height(b.x, b.z), b.z).project(T.camera), r = document.getElementById('app').getBoundingClientRect(); return [(v.x + 1) / 2 * r.width, (1 - v.y) / 2 * r.height, b.x, b.z]; });
    await pg.screenshot({ path: '/tmp/r24/mark-1-tap.png' });
    await pg.mouse.click(bs[0], bs[1] + 30);   // just below the ball, clear of it
    const s1 = await pg.evaluate(() => ({ sheet: !document.getElementById('markSheet').hidden, info: document.getElementById('markInfo').textContent, title: document.getElementById('markTitle').textContent, hit: window.__tempo.mark.MK.hit, tap: window.__tempo.mark.MK.tap }));
    ok(s1.sheet && /to the pin/.test(s1.info) && /Pebble Beach · Hole 7/.test(s1.title), 'tap: the note sheet shows "' + s1.title + '" / "' + s1.info + '"');
    ok(s1.hit && !s1.hit.sky && Math.hypot(s1.hit.x - bs[2], s1.hit.z - bs[3]) < 6, 'the spot is on the ground by the ball (' + (s1.hit ? Math.hypot(s1.hit.x - bs[2], s1.hit.z - bs[3]).toFixed(2) : '?') + ' m away, 30 px below it)');
    const exact = await pg.evaluate(([x, y, bx, bz]) => { const p = window.__tempo.mark.pick(x, y); return p && !p.sky ? Math.hypot(p.x - bx, p.z - bz) : 99; }, bs);
    ok(exact < 0.6, 'a tap on the ball itself lands within ' + exact.toFixed(2) + ' m of it');
    ok(s1.hit && s1.hit.map && s1.hit.map.length === 2 && isFinite(s1.hit.toPin) && s1.hit.ground, 'spot has map metres, yards to the pin and the ground (' + (s1.hit && s1.hit.ground) + ')');
    await pg.screenshot({ path: '/tmp/r24/mark-2-sheet.png' });
    await pg.click('#markSave');
    ok(await pg.evaluate(() => window.__tempo.mark.MK.on && !document.getElementById('markSheet').hidden), 'an empty note isn’t saved');
    await pg.fill('#markNote', 'Bunker left of the green looks too square. Test note.');
    await pg.click('#markSave'); await pg.waitForTimeout(700);
    const b = await pg.evaluate(async () => { const T = window.__tempo, Lm = T.mark.list(), r = Lm[Lm.length - 1], pic = r ? await T.mark.pic('get', r.id) : null; return { n: Lm.length, r, pic: pic ? pic.slice(0, 23) : null, picLen: pic ? pic.length : 0, paused: T.G.paused, on: T.mark.MK.on, mode: T.G.mode, layer: !document.getElementById('markLayer').hidden }; });
    ok(b.n === 1 && b.r.course === 'pebble-beach' && b.r.hole === 7 && b.r.note.startsWith('Bunker') && b.r.cam && b.r.cam.pos.length === 3 && b.r.spot && b.r.tap, 'saved: course, hole 7, note, spot, camera, tap');
    ok(b.r && b.r.pic && b.pic === 'data:image/jpeg;base64,' && b.picLen > 5000, 'picture kept (' + Math.round(b.picLen / 1024) + ' KB)');
    ok(!b.paused && !b.on && !b.layer && b.mode === 'aim', 'game resumes at address');
    ok(await pg.evaluate(() => !document.getElementById('hudTop').hidden && !document.getElementById('btnMark').hidden), 'HUD and MARK back');
    // the flyover: a mark mid-flyover, the flyover carries on after
    await pg.evaluate(() => { const T = window.__tempo; T.save().settings.flyover = true; T.persist && T.persist(); });
    await pg.reload(); await pg.waitForFunction(() => window.__tempo && window.__tempo.G.mode === 'menu', null, { timeout: 180000 });
    await pg.waitForTimeout(400); if (await pg.evaluate(() => !document.getElementById('scrNotice').hidden)) await pg.click('#nKeep');
    await pg.evaluate(() => { const T = window.__tempo; T.save().settings.flyover = true; });
    await jump('Pebble Beach', 1);
    const fly = await pg.waitForFunction(() => window.__tempo.G.mode === 'flyover', null, { timeout: 60000 }).then(() => true, () => false);
    if (fly) {
      await pg.waitForTimeout(1500);
      await pg.click('#btnMark'); const c0 = await pg.evaluate(() => [window.__tempo.camera.position.toArray(), window.__tempo.G.mode]);
      await pg.waitForTimeout(1000);
      const c1 = await pg.evaluate(() => window.__tempo.camera.position.toArray());
      ok(c0[1] === 'flyover' && c0[0].every((v, i) => Math.abs(v - c1[i]) < 1e-6), 'mark in the flyover holds the view');
      await pg.mouse.click(200, 600); await pg.fill('#markNote', 'Flyover note'); await pg.click('#markSave'); await pg.waitForTimeout(300);
      const p0 = await pg.evaluate(() => window.__tempo.camera.position.toArray());
      await pg.waitForTimeout(4000); const done = true;
      const d = await pg.evaluate((p) => window.__tempo.camera.position.distanceTo(new window.THREE.Vector3(...p)), p0);
      const st = await pg.evaluate(() => ({ t: window.__tempo.G.time, dbg: [window.__tempo.G.manual, document.activeElement && document.activeElement.id, window.__tempo.SHARP], m: window.__tempo.G.mode, p: window.__tempo.G.paused, on: window.__tempo.mark.MK.on, n: window.__tempo.mark.list().length }));
      ok(done && (d > 1 || st.m !== 'flyover') && !st.p && !st.on && st.n === 2, 'the flyover carries on after (camera moved ' + d.toFixed(0) + ' m; ' + JSON.stringify(st) + ')');
      await pg.screenshot({ path: '/tmp/r24/mark-3-after-flyover.png' });
    } else ok(false, 'flyover did not start on Pebble 1');
    // the list from Pause
    await toAim(); await pg.waitForTimeout(500); await pg.click('#btnPause');
    ok(await pg.evaluate(() => !document.getElementById('pMarks').hidden && document.getElementById('pMarksV').textContent === '2'), 'Pause shows Mark it notes (2)');
    await pg.click('#pMarks'); await pg.waitForTimeout(600);
    const l = await pg.evaluate(() => ({ items: document.querySelectorAll('#mkList .mk-item').length, img: [...document.querySelectorAll('#mkList img')].filter((i) => /^data:image\/jpeg/.test(i.src)).length, count: document.getElementById('mkCount').textContent }));
    ok(l.items === 2 && l.img === 2 && l.count === '2', 'list: 2 notes with pictures');
    await pg.screenshot({ path: '/tmp/r24/mark-4-list.png' });
    const txt = await pg.evaluate(() => window.__tempo.mark.text(window.__tempo.mark.list()));
    ok(/Note: Bunker left/.test(txt) && /Pebble Beach · Hole 7/.test(txt) && /to the pin/.test(txt) && /map e /.test(txt) && /MARKS-JSON \[/.test(txt), 'copy text has the note, course, hole, spot, map and the data');
    fs.writeFileSync('/tmp/r24/mark-text.txt', txt);
    await pg.click('#mkCopy'); await pg.waitForTimeout(300);
    ok(await pg.evaluate(() => /COPIED|COULDN/.test(document.getElementById('tQ').textContent)), 'Copy as text answers (' + await pg.evaluate(() => document.getElementById('tQ').textContent) + ')');
    await pg.click('#mkList .mk-del'); await pg.waitForTimeout(300);
    ok(await pg.evaluate(() => window.__tempo.mark.list().length === 1 && document.querySelectorAll('#mkList .mk-item').length === 1), 'delete one');
    await pg.click('#mkBack'); ok(await pg.evaluate(() => !document.getElementById('scrPause').hidden), 'Back returns to Pause');
    ok(await pg.evaluate(() => localStorage.getItem('tempo-golf-v1')) === real0, 'real save untouched by marking');
    ok(!g.errs.length, 'no page errors' + (g.errs.length ? ': ' + g.errs.slice(0, 3).join(' | ') : ''));
    await g.close();
  }
  // ---- Developer mode off: no MARK button in a round ----
  {
    const g = await L.openGame(site, { br, store: store0 }); const pg = g.pg; pg.on('dialog', (d) => d.accept());
    await pg.evaluate(() => { const T = window.__tempo; T.save().seenHow = true; T.startRound(T.defFor('quick', 0)); }).catch(async () => { await pg.evaluate(() => { const T = window.__tempo; T.startRound(T.defFor('tour', 0)); }); });
    await pg.evaluate(() => { const T = window.__tempo, G = T.G; G.manual = true; let n = 0; while (G.mode !== 'aim' && n++ < 4000) T.tick(1 / 60, false); G.manual = false; });
    await pg.waitForTimeout(800);
    ok(await pg.evaluate(() => document.getElementById('btnMark').hidden && !window.__tempo.dev.on), 'Developer mode off: no MARK button in a round (' + await pg.evaluate(() => window.__tempo.G.mode) + ')');
    ok(!g.errs.length, 'no page errors (off)' + (g.errs.length ? ': ' + g.errs.slice(0, 3).join(' | ') : ''));
    await g.close();
  }
  // ---- names ----
  {
    const fresh = JSON.parse(store0); if (fresh.career) { delete fresh.career.name; delete fresh.career.first; delete fresh.career.last; }
    const g = await L.openGame(site, { br, store: JSON.stringify(fresh) }); const pg = g.pg; pg.on('dialog', (d) => d.accept());
    await pg.waitForTimeout(400); if (await pg.evaluate(() => !document.getElementById('scrNotice').hidden)) await pg.click('#nKeep');
    await pg.evaluate(() => { const T = window.__tempo; T.renderTour && T.renderTour(); });
    await pg.click('#mTour'); await pg.waitForTimeout(500);
    // round 34: the tour opens on its home screen; Tee off there with no name opens the stop page with the name boxes
    const first = await pg.$('#tourHome .th-go');
    if (first) await first.click(); await pg.waitForTimeout(400);
    const nIn = await pg.evaluate(() => document.querySelectorAll('#tourEvent .tr-name input').length);
    ok(nIn === 2, 'tour: two name boxes (' + nIn + ')');
    await pg.screenshot({ path: '/tmp/r24/name-1-tour.png' });
    if (nIn === 2) {
      const ins = await pg.$$('#tourEvent .tr-name input'); await ins[0].fill('Taylor');
      await pg.evaluate(() => { window.__startStopped = 0; });
      await pg.click('#tourEvent .tr-btn'); await pg.waitForTimeout(200);
      ok(await pg.evaluate(() => !window.__tempo.save().career.name), 'a missing last name is asked for');
      await ins[1].fill('Hays');
      await pg.evaluate(() => { const T = window.__tempo; T.__noStart = true; });
      await pg.click('#tourEvent .tr-btn'); await pg.waitForTimeout(300);
      const c = await pg.evaluate(() => { const c = window.__tempo.save().career; return { n: c.name, f: c.first, l: c.last, bib: window.__tempo.mark.bibName(c) }; });
      ok(c.n === 'Taylor Hays' && c.f === 'Taylor' && c.l === 'Hays' && c.bib === 'HAYS', 'name saved: leaderboard "' + c.n + '", bib "' + c.bib + '"');
    }
    const old = await pg.evaluate(() => { const T = window.__tempo; return [T.mark.bibName({ name: 'Keith' }), T.mark.bibName({ name: 'Keith Hays' }), T.mark.bibName({ name: 'Mary Ann Smith' }), T.mark.bibName({})]; });
    ok(old.join('|') === 'KEITH|HAYS|SMITH|YOU', 'old saves: ' + old.join(', '));
    ok(!g.errs.length, 'no page errors (names)' + (g.errs.length ? ': ' + g.errs.slice(0, 3).join(' | ') : ''));
    await g.close();
  }
  // ---- Settings > Your name on an old one-word save ----
  {
    const s = JSON.parse(store0); s.career = s.career || {}; s.career.name = 'Keith'; delete s.career.first; delete s.career.last;
    const g = await L.openGame(site, { br, store: JSON.stringify(s) }); const pg = g.pg; pg.on('dialog', (d) => d.accept());
    await pg.waitForTimeout(400); if (await pg.evaluate(() => !document.getElementById('scrNotice').hidden)) await pg.click('#nKeep');
    await pg.click('#mSet'); ok(await pg.evaluate(() => document.getElementById('tNameV').textContent) === 'Keith', 'Settings shows the old name');
    await pg.click('#tName'); const v = await pg.evaluate(() => [...document.querySelectorAll('#nameBox input')].map((i) => i.value));
    ok(v[0] === 'Keith' && v[1] === '', 'the boxes: first "Keith", last empty');
    await pg.screenshot({ path: '/tmp/r24/name-2-settings.png' });
    await pg.fill('#nameBox input >> nth=1', 'Hays'); await pg.click('#nameSave');
    const c = await pg.evaluate(() => { const c = window.__tempo.save().career; return [c.name, c.first, c.last, document.getElementById('tNameV').textContent, JSON.parse(localStorage.getItem('tempo-golf-v1')).career.name]; });
    ok(c.join('|') === 'Keith Hays|Keith|Hays|Keith Hays|Keith Hays', 'Settings > Your name: ' + c.join(', '));
    ok(!g.errs.length, 'no page errors (settings)' + (g.errs.length ? ': ' + g.errs.slice(0, 3).join(' | ') : ''));
    await g.close();
  }
  await br.close();
  console.log(fails.length ? fails.length + ' FAILED' : 'all passed'); process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
