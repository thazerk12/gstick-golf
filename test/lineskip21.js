// Career round (Taylor, Dec 27): a patron's line stays up through taps on the course and the crowd cam; only the Skip pill closes it.
// usage: node test/lineskip21.js [site]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const boot = require('./rig16/boot');
const site = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const g = boot(site), T = g.T, w = g.win, E = T.E, G = T.G, doc = w.document;
const tick = (n) => { for (let i = 0; i < n; i++) { g.sim.t += 1000 / 60; T.tick(1 / 60, false); } };
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const ci = E.COURSES.findIndex((c) => c.key === 'augusta'), C = E.COURSES[ci];
if (C.file) vm.runInContext(fs.readFileSync(path.join(site, C.file), 'utf8'), w);
const ev = E.EVENTS.findIndex((e) => e.course === ci && E.TOUR.indexOf(e.idx) >= 0);
T.startRound(T.defFor('tour', ev)); tick(300);
for (let i = 0; i < 900 && G.mode !== 'aim'; i++) tick(1);
T.takeShot(1, 0, 1); for (let i = 0; i < 900 && G.mode === 'flight'; i++) tick(1);
T.Bub.offer('pure', { force: true }); tick(30);
const live = () => T.Bub.state().cur.filter((c) => c.age >= 0).length;
const pill = doc.getElementById('lineSkip');
ok(live() > 0, 'a line came up after the shot (mode ' + G.mode + ')');
ok(pill && pill.classList.contains('on'), 'the Skip pill shows by the line');
// taps on the course, as many as a thumb gives
const cv = doc.getElementById('c') || doc.querySelector('canvas');
for (let k = 0; k < 6; k++) { const o = { pointerId: 1, clientX: 200, clientY: 400, bubbles: true }; cv.dispatchEvent(new w.PointerEvent('pointerdown', o)); tick(2); cv.dispatchEvent(new w.PointerEvent('pointerup', o)); tick(4); }
const st = T.Bub.state().cur;
ok(st.length > 0 && st.some((c) => c.age < c.dur), 'taps leave the line up (' + JSON.stringify(st.map((c) => [c.age, c.dur])) + ')');
pill.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); tick(20);
ok(T.Bub.state().cur.length === 0, 'the pill closes the line');
ok(!G.crowdCam, 'the crowd cam ends with the pill');
tick(4); ok(!pill.classList.contains('on'), 'the pill hides once the line is gone');
console.log(fails.length ? 'FAIL ' + fails.join('; ') : 'all passed');
process.exitCode = fails.length ? 1 : 0;
