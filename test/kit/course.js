// Robot test kit: the course checker (engine only, no browser, a few minutes for every course).
// node test/kit/course.js [--site DIR] [--out DIR] [--courses k1,k2] [--quick] [--shard i/n]
// For every hole of every course, built as the tour builds it:
//  - tee-line: the game's own first aim and club off the tee (autoClub / autoAim in game.js, copied below), then a fan of
//    straight shots at full power across +-AIM_FAN deg. Flags a tee where the default line hits a tree, or most of the fan does
//    (feedback: Pebble 3 "aims right at a tree, kind of unplayable").
//  - landing: where the default tee shot comes to rest (water, out of bounds, sand, trees) and whether the fairway is there at all.
//  - boxy: polygons drawn as mown turf (fairways, tees, other holes' greens/tees) with long straight sides and square corners
//    (feedback: Torrey South's fairway drawn as straight-edged rectangles).
//  - order: par and length of each hole against the scorecard (test/kit/ref/scorecards.json), and whether another card hole
//    fits better (holes in the wrong order).
//  - lies: tee on a tee, pin on a green, pin slope, green size.
//  - play: a crude bot (augusta8.js's) plays each hole BOT_N times: average strokes against par, balls stuck in trees, capped holes.
'use strict';
const K = require('./lib.js'), fs = require('fs'), path = require('path');
const o = K.args('course'), rep = new K.Report('course', o), E = K.engine(o.site), S = E.S;

const AIM_FAN = 4, FAN_N = 9;            // the fan of tee shots: +-4 deg in 9 lines (about +-17 yd at 245 yd)
const FAN_BLOCK = 0.5;                   // flag when this share of the fan (or the default line) hits a tree before landing
const BOX_SIDE = 25, BOX_RIGHT = 12;     // a straight side >= 25 m; a corner within 12 deg of square
const BOX_SHARE = 0.6;                   // a polygon with >= 60% of its outline in such sides and >= 2 square corners is "boxy"
const BOX_AREA = 400;                    // ... and at least 400 m2 (small tee boxes are allowed to be square)
const ORDER_TOL = 0.15;                  // a hole's length within 15% of the card's shortest..longest tee
const PIN_SLOPE = 0.03;                  // pin slope above 3% flagged
const BOT_N = o.quick ? 4 : 10, BOT_OVER = 2.5;   // bot strokes over par per hole that flag a hole as too hard
const cards = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref/scorecards.json'), 'utf8')).courses;

// game.js autoClub/autoAim for the tee (no upgrades, tee lie). Round 19: lib.engine loads the scenery files, so the trees are the
// game's (kits, roofs dropped); without them Legends South 1 and 5 and Augusta 11 read as blocked when the game's aren't
function teeClub(h) {
  const dist = Math.hypot(h.pin.x, h.pin.z);
  for (let i = E.CLUBS.length - 2; i >= 0; i--) if (E.CLUBS[i].fullCarry >= dist * 0.96) return i;
  return 0;
}
function teeAim(h, ci) {
  // round 20: the game's own rule (E.autoAim) where the build has it
  if (E.autoAim) return E.autoAim(h, 0, h.height(0, 0.6) + E.BALL_R, 0.6, E.CLUBS[ci], S.TEE, E.CLUBS[ci].fullCarry, 25).aim;
  const c = E.CLUBS[ci], dist = Math.hypot(h.pin.x, h.pin.z), reach = c.fullCarry * 1.05; let aim = Math.atan2(h.pin.x, h.pin.z);
  if (dist > reach + 12) { const ci0 = h.centerInfo(0, 0.6, {}), p = h.pointAtS(Math.min(Math.max(ci0.s, 0) + reach * 0.95, h.len)); aim = Math.atan2(p.x, p.z - 0.6); }
  // round 19: and the round 13.1 turn off the trees (E.clearAim), as game.js autoAim does
  return E.clearAim ? E.clearAim(h, 0, h.height(0, 0.6) + E.BALL_R, 0.6, c, S.TEE, null, aim, 25) : aim;
}
function shoot(h, ci, aim, power, dev) {
  const c = E.CLUBS[ci], sp = E.shotParams(c, power, dev || 0, S.TEE), b = new E.Ball(); b.place(h, 0, 0.6);
  const wind = h.wind; h.wind = { x: 0, z: 0, speed: 0, dir: 0 };
  b.launch(sp.speed, sp.launch, aim + sp.aimOff, sp.spin, sp.side);
  const ev = []; let tree = null, n = 0, land = null;
  while (b.state === 'air' || b.state === 'roll') { ev.length = 0; b.step(h, E.DT, ev); for (const e of ev) if (e.type === 'tree' && !tree && !b.landed) tree = { x: b.x, z: b.z, d: Math.hypot(b.x, b.z - 0.6) }; if (b.landed && !land) land = { x: b.x, z: b.z }; if (++n > 80000) break; }
  h.wind = wind;
  return { tree, land, x: b.x, z: b.z, state: b.state, surf: b.state === 'water' ? S.WATER : h.surface(b.x, b.z), d: Math.hypot(b.x, b.z - 0.6) };
}
// a polygon's straight sides and square corners (p: flat x,z array in metres)
function boxy(P) {
  const p = P.p, n = p.length / 2; if (n < 3) return null;
  // merge nearly collinear runs into sides
  const pts = []; for (let i = 0; i < n; i++) pts.push([p[2 * i], p[2 * i + 1]]);
  let per = 0, area = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; per += Math.hypot(b[0] - a[0], b[1] - a[1]); area += a[0] * b[1] - b[0] * a[1]; }
  area = Math.abs(area) / 2; if (area < BOX_AREA) return null;
  const sides = []; let start = 0;
  const dir = (i) => { const a = pts[i % n], b = pts[(i + 1) % n]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  const dang = (x, y) => { let d = Math.abs(x - y) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; };
  for (let i = 1; i <= n; i++) if (i === n || dang(dir(i), dir(start)) > 0.06) { let L = 0; for (let k = start; k < i; k++) { const a = pts[k % n], b = pts[(k + 1) % n]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); } sides.push({ L, a: dir(start) }); start = i; }
  const longL = sides.filter((s) => s.L >= BOX_SIDE).reduce((s, v) => s + v.L, 0);
  let sq = 0; for (let i = 0; i < sides.length; i++) { const A = sides[i], B = sides[(i + 1) % sides.length]; if (A.L >= BOX_SIDE * 0.5 && B.L >= BOX_SIDE * 0.5 && Math.abs(dang(A.a, B.a) - Math.PI / 2) < BOX_RIGHT * Math.PI / 180) sq++; }
  return { share: longL / per, sq, area: Math.round(area), verts: n, long: Math.round(Math.max(...sides.map((s) => s.L))) };
}

const list = K.shard(K.courseList(E, o.courses), o.shard), perCourse = {};
const t0 = Date.now();
for (const c of list) {
  const holes = K.holesOf(E, c), card = cards[c.key], rows = [];
  const boxes = {};
  const pc = perCourse[c.key] = { name: c.name, holes: holes.length, blocked: 0, boxy: 0, order: null, bot: 0, par: 0 };
  for (const h of holes) {
    const n = h.cfg.index + 1, where = c.name + ' ' + n, row = { n, par: h.par, yd: h.yards };
    try {
      // lies
      if (h.surface(0, 0.6) !== S.TEE) rep.find('med', 'tee-lie', 'The tee spot is not on a tee (' + E.SURF_NAMES[h.surface(0, 0.6)] + ').', { where, course: c.key, hole: n });
      if (h.surface(h.pin.x, h.pin.z) !== S.GREEN) rep.find('high', 'pin-off-green', 'The pin is not on the green.', { where, course: c.key, hole: n });
      const nn = { x: 0, y: 0, z: 0 }; h.normal(h.pin.x, h.pin.z, nn); const ps = Math.sqrt(1 - nn.y * nn.y) / nn.y; row.pinSlope = K.r2(ps * 100);
      if (ps > PIN_SLOPE) rep.find('low', 'pin-slope', 'The pin sits on a ' + K.r1(ps * 100) + '% slope.', { where, course: c.key, hole: n, value: ps });
      // tee line
      const ci = teeClub(h), aim = teeAim(h, ci), pw = h.par === 3 ? Math.min(1, E.powerFor(E.CLUBS[ci], Math.hypot(h.pin.x, h.pin.z))) : 1, base = shoot(h, ci, aim, pw, 0), fan = [];
      for (let k = 0; k < FAN_N; k++) fan.push(shoot(h, ci, aim + (k / (FAN_N - 1) * 2 - 1) * AIM_FAN * Math.PI / 180, pw, 0));
      const hitShare = fan.filter((f) => f.tree).length / FAN_N; row.club = E.CLUBS[ci].id; row.fanTree = K.r2(hitShare); row.baseTree = !!base.tree; row.rest = E.SURF_NAMES[base.surf];
      if (base.tree || hitShare >= FAN_BLOCK) {
        pc.blocked++;
        const d = base.tree ? Math.round(base.tree.d * E.M2YD) : null;
        rep.find(base.tree && hitShare >= FAN_BLOCK ? 'high' : 'med', 'tee-blocked', 'Off the tee (' + E.CLUBS[ci].id + ' at the game\'s own aim) ' + (base.tree ? 'the straight shot hits a tree ' + d + ' yd out' : 'the straight shot is clear') + ', and ' + Math.round(hitShare * 100) + '% of shots within +-' + AIM_FAN + ' deg hit a tree before landing.', { where, course: c.key, hole: n, score: hitShare, value: { club: E.CLUBS[ci].id, treeYd: d, fanShare: hitShare } });
      }
      if (base.surf === S.WATER || base.surf === S.OB) rep.find('med', 'tee-lands-penalty', 'The game\'s default tee shot (' + E.CLUBS[ci].id + ', ' + Math.round(pw * 100) + '%, straight, no wind) ends in ' + E.SURF_NAMES[base.surf] + '.', { where, course: c.key, hole: n });
      // fairway at all on a par 4/5
      if (h.par >= 4 && !(h.fwHalf && [0.4, 0.5, 0.6].some((f) => h.fwHalf(h.len * f) > 0))) rep.find('low', 'no-fairway', 'No fairway found along the middle of the hole.', { where, course: c.key, hole: n });
      // boxy turf polygons (real courses carry outlines)
      if (h.real) {
        const sets = [['fairway', h.real.fair], ['tee', h.real.tees], ['other turf', h.real.others]];
        let worst = null;
        for (const [kind, L] of sets) for (const P of L) { const b = boxy(P); if (b && b.share >= BOX_SHARE && b.sq >= 2 && (!worst || b.share > worst.share)) worst = Object.assign({ kind }, b); }
        if (worst) { pc.boxy++; row.boxy = worst; const key = worst.kind + worst.verts + '/' + worst.area; (boxes[key] = boxes[key] || Object.assign({ holes: [] }, worst)).holes.push(n); }
      }
      rows.push(row);
    } catch (e) { rep.error(where + ': ' + (e.stack || e)); }
  }
  for (const b of Object.values(boxes)) rep.find(b.kind === 'fairway' ? 'med' : 'low', 'boxy-turf', 'A ' + b.kind + ' outline is box-shaped: ' + Math.round(b.share * 100) + '% of its edge in straight sides, ' + b.sq + ' square corners, ' + b.area + ' m2 from ' + b.verts + ' points. In view on holes ' + b.holes.join(', ') + '.', { where: c.name, course: c.key, holes: b.holes, score: b.share, value: b });
  // order against the card
  if (card) {
    const m = [];
    holes.forEach((h, i) => {
      const fit = (ch) => ch && ch.par === h.par && ch.min != null && h.yards >= ch.min * (1 - ORDER_TOL) && h.yards <= ch.max * (1 + ORDER_TOL);
      const own = card.holes[i];
      if (!own) { m.push(i + 1); rep.find('high', 'order', 'The scorecard has no hole ' + (i + 1) + '.', { where: c.name, course: c.key }); return; }
      if (!fit(own)) {
        const better = card.holes.map((ch, j) => fit(ch) ? ch.n : null).filter((x) => x);
        m.push(i + 1);
        rep.find(own.par !== h.par ? 'high' : 'med', 'order', 'Hole ' + (i + 1) + ' plays par ' + h.par + ', ' + h.yards + ' yd; the card says par ' + own.par + ', ' + own.min + '-' + own.max + ' yd.' + (better.length ? ' Fits card hole ' + better.join(', ') + '.' : ''), { where: c.name + ' ' + (i + 1), course: c.key, hole: i + 1 });
      }
    });
    if (holes.length !== card.holes.length) rep.find('high', 'order', 'The game has ' + holes.length + ' holes; the card has ' + card.holes.length + '.', { where: c.name, course: c.key });
    pc.order = m.length ? m : 'ok';
  } else if (c.real) rep.find('info', 'order', 'No scorecard in test/kit/ref/scorecards.json for ' + c.name + '; hole order not checked.', { where: c.name, course: c.key });
  // the bot
  const rnd = E.mulberry32(7), gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2832 * rnd());
  holes.forEach((h, hi) => {
    let st = 0, tree = 0, cap = 0, bad = 0;
    for (let k = 0; k < BOT_N; k++) {
      const b = new E.Ball(); b.place(h, 0, 0.6); let lie = S.TEE, n = 0; const ev = [];
      for (;;) {
        const dx = h.pin.x - b.x, dz = h.pin.z - b.z, d = Math.hypot(dx, dz), sx = b.x, sz = b.z; let aim = Math.atan2(dx, dz); n++;
        if (lie === S.GREEN || (lie === S.FRINGE && d < 15)) b.putt(h, E.puttSpeed(h, Math.max(0.3, d + 0.4 + (h.pin.y - b.y) / h.greenRoll)) * (1 + gauss() * 0.06), aim + gauss() * 0.015);
        else {
          const ls = (q) => (lie === S.SAND && q.sand ? 0.88 : E.SP[lie].ls), can = E.CLUBS.filter((q) => !q.putter && (lie === S.TEE || q.id !== 'DR'));
          let q = can.slice().reverse().find((q) => q.fullCarry * ls(q) >= d * 0.97), t = d;
          if (!q) { q = can[0]; const p = h.pointAtS(h.centerInfo(b.x, b.z, {}).s + q.fullCarry * ls(q)); aim = Math.atan2(p.x - b.x, p.z - b.z); t = q.fullCarry; }
          const sp = E.shotParams(q, Math.min(1, E.powerFor(q, t / ls(q) * 0.97)), gauss() * 0.14, lie); b.launch(sp.speed, sp.launch, aim + sp.aimOff, sp.spin, sp.side);
        }
        let i = 0; while (b.state === 'air' || b.state === 'roll') { ev.length = 0; b.step(h, E.DT, ev); for (const e of ev) if (e.type === 'tree') tree++; if (++i > 60000 || !isFinite(b.x + b.y + b.z)) { bad++; break; } }
        if (b.state === 'holed') break;
        lie = h.surface(b.x, b.z);
        if (b.state === 'water') { n++; const q = E.findDrop(h, b); b.place(h, q.x, q.z); lie = h.surface(b.x, b.z); } else if (lie === S.OB) { n++; b.place(h, sx, sz); lie = h.surface(sx, sz); } else b.state = 'rest';
        if (n >= 12) { cap++; break; }
      }
      st += n;
    }
    const avg = st / BOT_N, row = rows[hi]; if (row) { row.bot = K.r1(avg); row.botTrees = K.r1(tree / BOT_N); }
    pc.bot += avg; pc.par += h.par;
    const where = c.name + ' ' + (hi + 1);
    if (bad) rep.find('high', 'physics-stuck', 'The ball never settled in ' + bad + ' of ' + BOT_N + ' bot plays.', { where, course: c.key, hole: hi + 1 });
    if (cap) rep.find('med', 'bot-capped', 'The bot needed 12+ strokes in ' + cap + ' of ' + BOT_N + ' plays.', { where, course: c.key, hole: hi + 1, score: cap / BOT_N });
    else if (avg - h.par > BOT_OVER) rep.find('low', 'bot-hard', 'The bot averages ' + K.r1(avg) + ' on this par ' + h.par + ' (' + K.r1(tree / BOT_N) + ' tree hits a play).', { where, course: c.key, hole: hi + 1, score: avg - h.par });
  });
  pc.bot = K.r1(pc.bot); rep.metric(c.key, { name: c.name, holes: rows });
  console.log(c.name, 'blocked', pc.blocked, 'boxy', pc.boxy, 'order', JSON.stringify(pc.order), 'bot', pc.bot, 'par', pc.par);
}
rep.metric('courses', perCourse); rep.metric('seconds', Math.round((Date.now() - t0) / 1000));
rep.write();
