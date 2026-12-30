// G$tick Golf: the career ("Road to the Stick Piece"). Pure logic, no drawing: the tour's stops in order, their fields, the
// leaderboard, cuts, playoffs, prize money and shot bonuses, unlocks and the 2019 Masters replay. Runs in the browser
// (window.Career) and in Node (require). Money is dollars. Data (the 2019 Masters cards, today's players, Taylor's local
// players) is in career_data.js (tools/career_gen.py).
(function (root) {
  'use strict';
  const D = root.CareerData || (typeof require === 'function' ? require('./career_data.js') : null);

  /* ---------- seeded randomness ---------- */
  function hashStr(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let a = (typeof seed === 'string' ? hashStr(seed) : seed) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gauss(r) { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- the tour: one straight line (Taylor, Dec 27). Beat the target to open the next stop ----------
     win: the winner's check in dollars (Taylor: a win pays a lot, so it's double the first plan). target: strokes over par per
     round you must beat or match to open the next stop (a 4-round event: per round x 4, and you must make the cut). ld: the long
     drive mark in yards. The Masters has no target: winning it beats the game. Real facts are for the event card. */
  // round 27 (Taylor: the full adult bag around Grey Oaks, F-041): the local and early pro purses went up (Sned's $400 to $600,
  // Tennessee Junior $500 to $900, Legends Junior $600 to $1,100, Mason Rudolph $700 to $1,250, Grey Oaks $900 to $1,500, Santaluz
  // $1,000 to $1,600, Sage Valley $1,200 to $1,700, Farmers $1,500 to $1,800, Royal Melbourne $1,600 to $1,900, Australian Open
  // $2,000 to $2,100) so from Sned's to the Australian Open each stop (the U.S. Open aside) still pays more than the one before. tools/pacebot.js: the average bot affords the full bag at Grey Oaks.
  // The Masters prize is the green-jacket Pro V1x (bag.js), won only by winning it.
  // round 31 (clubs, not swing speed, set the distance): the robot golfers (test/kit/bots.js BOTS_BAG) found an Easy driver, which
  // most players buy after Sned's, worth about as much at Franklin Bridge as the old swing speed and adult driver were there, and a
  // full Easy bag worth about a stroke more than the old bag at Legends; so the Tennessee Junior and Legends Junior targets went
  // from +8 to +7. On the development tour the Easy-to-hit bag most players carry by then plays 1 to 3 strokes better than the old
  // adult bag at that stage's swing speed (Grey Oaks 0.1 against 3.0 over, Torrey North 2.3 against 3.5), so Grey Oaks, Santaluz
  // and Sage Valley each went down a stroke (+7, +6, +6 to +6, +5, +5). Purses stay. tools/pacebot.js: an Easy driver after Sned's, a full Easy bag around Legends, the Easy-to-hit
  // (step 2) bag around Santaluz, the good players' bag around the U.S. Open and tour gear around The Open (the average bot).
  const STOPS = [
    { id: 'sned', course: 'little-course', event: 'Sned\u2019s Tour Championship', level: 'local', rounds: 1, win: 600, target: 4, field: 12, trophy: 'sned', ld: 0, fact: 'Where it all starts: nine par 3s.' },
    { id: 'tn-junior-pga', course: 'franklin-bridge', event: 'Tennessee Junior PGA Championship', level: 'local', rounds: 1, win: 900, target: 7, field: 14, trophy: 'tn-junior-pga', ld: 200, prize: 'uskids-4', fact: 'Played at Franklin Bridge in 2024. Win it for the U.S. Kids Golf 4 ball.' },
    { id: 'legends-junior', course: 'legends-north', event: 'Legends Junior Invitational', level: 'local', rounds: 1, win: 1100, target: 7, field: 16, trophy: 'legends-junior', ld: 210, fact: 'Legends also hosts a Korn Ferry Tour event.' },
    { id: 'mason-rudolph', course: 'legends-south', event: 'Mason Rudolph Championship', level: 'local', rounds: 1, win: 1250, target: 7, field: 16, trophy: 'mason-rudolph', ld: 220, fact: 'A real college event on Legends South.' },
    { id: 'grey-oaks', course: 'grey-oaks-palm', event: 'Grey Oaks Classic', level: 'dev', rounds: 1, win: 1500, target: 6, field: 30, trophy: 'grey-oaks', ld: 240, fact: 'Your first Korn Ferry Tour event: the up-and-coming pros, no stars yet.' },
    { id: 'santaluz', course: 'santaluz', event: 'Santaluz Championship', level: 'dev', rounds: 1, win: 1600, target: 5, field: 30, trophy: 'santaluz', ld: 245 },
    { id: 'sage-valley', course: 'sage-valley', event: 'Sage Valley Championship', level: 'dev', rounds: 1, win: 1700, target: 5, field: 30, trophy: 'sage-valley', ld: 250, fact: 'The Korn Ferry Tour final. Win it to earn your PGA Tour card.' },
    { id: 'farmers', course: 'torrey-north', event: 'Farmers Insurance Open', level: 'tour', tag: 'Pro debut', rounds: 1, win: 1800, target: 5, field: 40, trophy: 'farmers', ld: 265, fact: 'Justin Rose won it in 2026 at -23. The real winner\u2019s check: $1.73 million.' },
    { id: 'us-open', course: 'torrey-south', event: 'U.S. Open', level: 'major', rounds: 4, win: 3000, target: 5, field: 50, trophy: 'us-open', ld: 270, fact: 'Jon Rahm won here in 2021 at -6. Tiger won here in 2008 in a playoff.' },
    { id: 'melbourne', course: 'royal-melbourne-west', event: 'Royal Melbourne Invitational', level: 'tour', rounds: 1, win: 1900, target: 5, field: 40, trophy: 'melbourne', ld: 270 },
    { id: 'aus-open', course: 'royal-melbourne-composite', event: 'Australian Open', level: 'tour', rounds: 1, win: 2100, target: 4, field: 40, trophy: 'aus-open', ld: 275, fact: 'Played here in 2025.' },
    { id: 'players', course: 'sawgrass-stadium', event: 'THE PLAYERS', level: 'tour', rounds: 1, win: 3600, target: 4, field: 40, trophy: 'players', ld: 280, fact: 'Cameron Young won it in 2026 at -13. The real winner\u2019s check: $4.5 million.' },
    { id: 'open', course: 'old-course', event: 'The Open', level: 'major', rounds: 4, win: 3200, target: 4, field: 50, trophy: 'open', ld: 285, fact: 'Cameron Smith won here in 2022 at -20.' },
    { id: 'pga', course: 'pebble-beach', event: 'PGA Championship', level: 'major', rounds: 4, win: 3200, target: 4, field: 50, trophy: 'pga', ld: 285, fact: 'Pebble hosted it in 1977: Lanny Wadkins beat Gene Littler in the first sudden-death playoff in a major.' },
    { id: 'cypress', course: 'cypress-point', event: 'Cypress Point Invitational', level: 'tour', rounds: 1, win: 2400, target: 3, field: 40, trophy: 'cypress', ld: 285, fact: 'A Crosby Pro-Am course until 1990.' },
    { id: 'masters', course: 'augusta', event: 'The Masters', level: 'masters', rounds: 4, win: 10000, target: null, field: 0, trophy: 'masters', ld: 290, prize: 'tl-prov1x', fact: 'April 2019: Tiger Woods, 70-68-67-70, -13. Every player shoots his real card, hole by hole.' },
  ];
  const LEVEL = { local: 'Local', dev: 'Korn Ferry Tour', tour: 'Tour', major: 'Major', masters: 'Major' };

  /* ---------- Beta 1 gate: the three stages (Taylor, Dec 29: "I think it just needs to be a target score... to unlock each
     course... You have to win at least one of the last tournament") ----------
     Inside a stage the target score still opens the next course. A stage's last event must be won (replay it until you do) to
     reach the next stage: win the Mason Rudolph to reach the Korn Ferry Tour; win at Sage Valley for your PGA Tour card and the
     Farmers, your pro debut. The PGA Tour stage runs on targets to Augusta, where winning the Masters is the green jacket. No
     points. Saves already past a stage's last event keep their progress. */
  const STAGES = [
    { key: 'amateur', name: 'Amateur', first: 0, last: 3, final: 3, gate: true, lock: 'Win the Mason Rudolph to reach the Korn Ferry Tour' },
    { key: 'kft', name: 'Korn Ferry Tour', first: 4, last: 6, final: 6, gate: true, lock: 'Win at Sage Valley to earn your PGA Tour card' },
    { key: 'tour', name: 'PGA Tour', first: 7, last: 15, final: 15, gate: false, lock: null },
  ];
  // the stage of stop i: { key, name, first, last, final } (final: the index of the stage's last event)
  function stageOf(i) { if (i && typeof i === 'object') i = STOPS.indexOf(i); const g = STAGES.find((x) => i >= x.first && i <= x.last) || STAGES[STAGES.length - 1]; return { key: g.key, name: g.name, first: g.first, last: g.last, final: g.final }; }
  // is stop i a stage's last event that must be won to move on
  const isGate = (i) => STAGES.some((g) => g.gate && g.final === i);
  // a stage is cleared once its last event is won, or the save is already past it (older saves keep their progress)
  const stageCleared = (g, c) => !g.gate || !!(c && ((c.wins || {})[STOPS[g.final].id] || c.open > g.final));
  // null, or why stop i waits on an earlier stage's last event ("Win the Mason Rudolph to reach the Korn Ferry Tour")
  function stageLock(i, c) { for (const g of STAGES) if (i > g.final && !stageCleared(g, c)) return g.lock; return null; }

  // share of the winner's check by finish. Beta 1 gate (studio economy call): the places pay more now that the stage finals must
  // be won and the fields score like the real events (item 12): 2nd 45 to 50%, 3rd 30 to 35%, 4th 22 to 25%, 5th 18 to 20%,
  // 6th-10th 12 to 13%. career/ECONOMY.md's full table (60/40/30/25/15/8/5%) was tried: test/qa/simtour.js then has casual
  // players buying tour gear by Sage Valley (sim-gear-too-fast); this one keeps tour gear for casual and average players at the
  // U.S. Open, as before.
  const SHARE = (pos) => (pos === 1 ? 1 : pos === 2 ? 0.5 : pos === 3 ? 0.35 : pos === 4 ? 0.25 : pos === 5 ? 0.2 : pos <= 10 ? 0.13 : pos <= 20 ? 0.07 : 0.04);
  // dollars for a shot, paid on the spot in tour rounds (not Quick Play)
  const BONUS = { birdie: 10, eagle: 40, albatross: 100, hio: 250, chipin: 15, longPutt: 10, pure: 2, ld: 25, ctp: 25 };
  const LONG_PUTT_FT = 30, CTP_FT = 10;
  const MASTERS = 15;

  /* ---------- the save ---------- */
  function newCareer() { return { v: 1, open: 0, best: {}, wins: {}, played: {}, ev: null, jacket: false, beaten: false, mode: 'normal', earn: 0, log: [] }; }
  function fix(c) {
    const old = !c || c.earn == null;   // round 34: a save from before the prize money log
    const d = newCareer(); c = Object.assign(d, c || {}); for (const k of ['best', 'wins', 'played']) c[k] = Object.assign({}, c[k]);
    // round 31: every rival's record in one place; older saves bring Rickie's (career.rival) and the juniors' (career.jr)
    c.rivals = Object.assign({}, c.rivals || {});
    if (c.rival && !c.rivals[RIVAL]) c.rivals[RIVAL] = Object.assign({ met: 0, wins: 0, losses: 0 }, c.rival);
    for (const n in c.jr || {}) if (!c.rivals[n]) c.rivals[n] = Object.assign({ met: 0, wins: 0, losses: 0 }, c.jr[n]);
    RV_NOW = c.rv || null;
    if (old) c.earn = estEarn(c);   // round 34: prize money estimated once from the best finish at each stop
    if (!Array.isArray(c.log)) c.log = [];
    return c;
  }
  const stopIdx = (id) => STOPS.findIndex((s) => s.id === id);
  // Quick Play (Taylor, Dec 27): the courses opened on the tour so far, in tour order
  function quickCourses(c) { const out = []; for (let i = 0; i <= Math.min(c.open, STOPS.length - 1); i++) if (out.indexOf(STOPS[i].course) < 0) out.push(STOPS[i].course); return out; }
  const isOpen = (c, i) => i <= c.open;
  function trophyCount(c) { let n = 0; for (const k in c.wins) n += c.wins[k] ? 1 : 0; return n; }

  /* ---------- fields ----------
     Each player has a strength z (higher is better). Normal fields (the default) are scaled to the game, so the target sits about
     where the round 11 cut lines did: mean strokes over par per 18 = target + 1.5 - 1.8 z. Real fields play to their real scoring
     average (2026 PGA Tour, ESPN), which few phone rounds will beat. Locals are juniors and amateurs either way. */
  const FILL = ['Mason Pierce', 'Cole Whitaker', 'Brady Simms', 'Jack Porter', 'Eli Garner', 'Luke Brannon', 'Wyatt Cline', 'Owen Haskins', 'Carter Moss', 'Drew Kimbrough', 'Grant Ellison', 'Sam Tolliver', 'Reid Castle', 'Nate Hollis', 'Ben Archer', 'Tucker Lane', 'Hayden Shaw', 'Miles Bowen'];
  const MUST = ['Scottie Scheffler', 'Rory McIlroy', 'Rickie Fowler', 'Justin Rose', 'Tiger Woods'];
  // round 27: your rival (pros.js has his lines) is in every pro field from your first pro stop on, the development stops too
  const RIVAL = 'Rickie Fowler';
  // round 31 (Taylor, Dec 28): Jackson Herrington and Blades Brown are your rivals on the local stops (strong at the Little Course
  // and Franklin Bridge), and they turn pro with you: they're in every pro field after that, without being stars (Z_JR_PRO)
  const JR_RIVALS = ['Blades Brown', 'Jackson Herrington'], Z_JR_PRO = -0.6, JR_HOME = { sned: 1, 'tn-junior-pga': 1 };   // +1 z at their home stops
  // round 31 (Taylor, Dec 28: "I want to have different rivals as well. Don't want to stay stuck on one rival the whole time"):
  // each stage of the tour has its own rival, rising in skill. Local stops: the two juniors. Development stops: the Bryan
  // brothers. Tour stops: Rickie. Majors: Scottie Scheffler. The Masters: Tiger. A player who finishes just ahead of you (within
  // 2 strokes) three events in a row takes over as your rival until the stage changes. Every rival's head-to-head is kept
  // (career.rivals: { name: { met, wins, losses, last } }); career.rival (Rickie's) and career.jr stay in step for older code.
  const STAGE = { local: 'jr', dev: 'kft', tour: 'tour', major: 'major', masters: 'masters' };
  // Beta 1 gate (Taylor, Dec 29: "We've already had Jackson and Blades as rivals in the earlier stuff"): the Korn Ferry Tour stops
  // get their own rival from that field, Ross Steelman (the real 2026 Korn Ferry points leader). The Bryan brothers still play there.
  const KFT_RIVAL = 'Ross Steelman';
  const STAGE_RIVALS = { jr: JR_RIVALS, kft: [KFT_RIVAL], tour: [RIVAL], major: ['Scottie Scheffler'], masters: ['Tiger Woods'] };
  const BRYANS = [{ name: 'Wesley Bryan', z: 1.0 }, { name: 'George Bryan', z: 0.7 }];   // in the Korn Ferry fields
  // Beta 1 gate (Taylor, Dec 29: the Korn Ferry fields are up-and-coming pros, no stars; the stars come from the Farmers): real
  // 2026 Korn Ferry Tour event winners (Wikipedia, 2026 Korn Ferry Tour; Paul Peterson and Zach Bauchou won at Legends,
  // career/research/course-events-NOTES.md), then made-up names to fill. z as the other fields (higher is better).
  const KFT = [['Ross Steelman', 'USA', 1.3], ['Sandy Scott', 'SCO', 1.25], ['Ian Holt', 'USA', 1.2], ['Alistair Docherty', 'USA', 1.1], ['Alvaro Ortiz', 'MEX', 1.1],
    ['Doc Redman', 'USA', 1.0], ['Ben Kohles', 'USA', 0.9], ['Austin Hitt', 'USA', 0.85], ['Yuta Sugiura', 'JPN', 0.8], ['Taylor Dickson', 'USA', 0.75], ['James Nicholas', 'USA', 0.7],
    ['Davis Lamb', 'USA', 0.65], ['Jeremy Gandon', 'FRA', 0.6], ['Dylan Menante', 'USA', 0.55], ['Cole Sherwood', 'USA', 0.5], ['Zack Fischer', 'USA', 0.45], ['Drew Nesbitt', 'CAN', 0.4],
    ['Tommy Morrison', 'USA', 0.35], ['Derek Hitchner', 'USA', 0.3], ['Frankie Harris', 'USA', 0.25], ['Paul Peterson', 'USA', 0.2], ['Zach Bauchou', 'USA', 0.15],
    ['Trent Mabry', 'USA', 0.1], ['Colby Hale', 'USA', 0.0], ['Garrett Rusk', 'USA', -0.1], ['Nolan Pryor', 'USA', -0.2], ['Wade Castellano', 'USA', -0.3], ['Dane Whitlock', 'USA', -0.4]];
  const TAKE_N = 3, TAKE_GAP = 2;
  let RV_NOW = null;   // the takeover rival of the career in play ({ stage, name }), set by fix() and record()
  const rivalStage = (S) => (S ? STAGE[S.level] || 'tour' : 'tour');
  // S: a stop (STOPS entry) or its index. Returns the names of your rival(s) there: [name] or the stage's pair
  function rivalsAt(S, c) {
    if (typeof S === 'number') S = STOPS[S];
    const st = rivalStage(S), t = c ? c.rv : RV_NOW;
    return t && t.stage === st && t.name ? [t.name] : STAGE_RIVALS[st] || [];
  }
  const isRival = (S, name, c) => rivalsAt(S, c).indexOf(name) >= 0;
  // round 27: each new pro shows up at his own stop (Taylor, Dec 28: Schauffele, Morikawa, Matsuyama, Fleetwood), so he's always in
  // that field and on its board; the biggest names are saved for the majors
  const GUESTS = { 'aus-open': ['Tommy Fleetwood'], pga: ['Xander Schauffele'], cypress: ['Collin Morikawa'], masters: ['Hideki Matsuyama'], 'grey-oaks': [], santaluz: [], 'sage-valley': [] };
  const zFromAvg = (avg) => clamp((70.3 - avg) / 0.8, -1.5, 2.6);
  function locals() {
    const L = ((D && D.local) || []).map((p, i) => ({ name: p[0], z: p[1] != null ? (p[1] - 5.5) / 2 : 0.9 - i * 0.25, local: true }));
    for (let i = 0; i < FILL.length; i++) L.push({ name: FILL[i], z: 0.8 - (i % 9) * 0.25 + (i >= 9 ? -0.1 : 0), local: true, fill: true });
    return L;
  }
  function pickField(i, seed) {
    const S = STOPS[i], r = rng('field:' + S.id + ':' + seed);
    if (S.level === 'local') return locals().slice(0, S.field - 1).map((p) => Object.assign({}, p));
    const P = (D ? D.pros : []).map((p) => ({ name: p[0], country: p[1], rank: p[2], avg: p[3], z: zFromAvg(p[3]) }));
    let pool;
    if (S.level === 'dev') pool = KFT.map((k) => ({ name: k[0], country: k[1], rank: 0, avg: 70.3 - 0.8 * k[2], z: k[2], kft: true }));   // no stars on the Korn Ferry Tour
    else pool = P.slice();
    const src = S.level === 'dev' ? pool : P, want = (S.level === 'dev' ? [KFT_RIVAL] : MUST).concat(GUESTS[S.id] || []);
    const bry = S.level === 'dev' ? BRYANS.map((b) => ({ name: b.name, country: 'USA', rank: 0, avg: 70.3 - 0.8 * b.z, z: b.z, guest: true })) : [];
    const must = src.filter((p) => want.indexOf(p.name) >= 0);
    const rest = pool.filter((p) => must.indexOf(p) < 0 && JR_RIVALS.indexOf(p.name) < 0);   // round 31: Blades Brown plays as the junior, once
    for (let k = rest.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); const t = rest[k]; rest[k] = rest[j]; rest[j] = t; }
    const jr = S.level === 'masters' ? [] : JR_RIVALS.map((name) => ({ name, country: 'USA', rank: 0, avg: 70.3 - 0.8 * Z_JR_PRO, z: Z_JR_PRO, junior: true }));
    return must.concat(bry, jr, rest).slice(0, S.field - 1);
  }
  // Beta 1 gate (item 12: "tour fields score near par"): the normal fields were scaled so the target sat where the round 11 cut
  // lines did, which left the leaders near par (Santaluz +1, majors won at -1 to +4). PACE moves each pro field's line, in strokes
  // per 18 holes, so its winning score lands in the real event's range (career/research/course-events.json; test/qa/simtour.js):
  // the development stops won at -1 to -3 (Korn Ferry winners go -14 to -26 over 72), the Farmers at -4 (-13 to -15 most years,
  // Justin Rose -23 in 2026), THE PLAYERS -3 (Cameron Young, -13), the Australian Open -4 (-15 in 2025), the U.S. Open at Torrey
  // South about -2 (Rahm -6 in 2021, Tiger -1 in 2008), The Open at the Old Course about -10 (-14 to -20 there since 2005) and
  // the PGA at Pebble about -9 (Wadkins -6 in 1977, Woodland -13 at the 2019 U.S. Open). The U.S. Open cut lands at +10, your
  // target pace for 36 holes. The local junior fields are unchanged (winners near par), so a new player can still win early.
  // Everyone in a field moves together, so the rivals keep their places (D-025, D-027), and the targets you must shoot are
  // unchanged. WEEK: a player's form for the week (strokes per 18, the same all four rounds of a major), so a major's winner can
  // have the week real winners have while the cut line hardly moves.
  // Beta 1 gate (the stage finals must be won): the two finals' fields play softer so a player can win one in a few tries
  // (test/qa/simtour.js, 1000 careers a skill: an average player wins the Mason Rudolph in 2 tries (35% first time), Sage
  // Valley in 2 (30%); a good player first time 67% and 65%). Their winners now go about +5 (Mason Rudolph, juniors) and +1
  // (Sage Valley). Less softening walls the average player (Sage Valley at +1 here: 3 to 4 tries, simtour's sim-wall).
  const PACE = { 'mason-rudolph': 3, 'grey-oaks': -2, santaluz: -1.5, 'sage-valley': 2, farmers: -2.5, 'us-open': -1, melbourne: -1, 'aus-open': -1, players: 0, open: -2, pga: -1.5, cypress: 0 };
  const WEEK = 1;
  const pace = (S) => PACE[S.id] || 0;
  // one round's hole scores for a simulated player: hole by hole around his round's mean (strokes over par for the holes)
  function simRound(key, pars, mean) {
    const r = rng(key), H = pars.length, mh = mean / H, sd = 0.6;
    return pars.map((par) => clamp(Math.round(mh + gauss(r) * sd), par === 3 ? -1 : -2, 3) + par);
  }
  function roundMean(p, S, H, mode, rIdx, key) {
    const r = rng('m:' + key), day = gauss(r) * 1.2 * Math.sqrt(H / 18) + (S.rounds > 1 ? gauss(rng('w:' + key.replace(/:\d+$/, ''))) * WEEK * H / 18 : 0);
    if (p.local) { const z = p.z + (JR_HOME[S.id] && JR_RIVALS.indexOf(p.name) >= 0 ? JR_HOME[S.id] : 0); return (mode === 'real' ? 4 - 2 * z : S.target + 1.5 + pace(S) - 1.8 * z) * H / 18 + day; }
    if (mode === 'real') return (p.avg - 72 + (S.level === 'major' ? 2.5 : S.level === 'tour' ? 0.8 : 0)) * H / 18 + day;   // majors play harder
    return (S.target + 1.5 + pace(S) - 1.8 * p.z) * H / 18 + day;
  }

  /* ---------- an event ----------
     ev = { stop, seed, mode, r (round being played, 0-based), you: [[hole scores] per round], pars: [per round's holes],
            cut: null | strokes (after round 2 of 4), missed, phase: 'play' | 'playoff' | 'done', po: playoff state }
     The field is rebuilt from the seed whenever it's needed, so the save only keeps your own cards. */
  function startEvent(i, seed, mode) { return { stop: i, seed: String(seed), mode: mode === 'real' ? 'real' : 'normal', r: 0, you: [], pars: null, cut: null, missed: false, phase: 'play', po: null }; }
  const fieldCache = {};
  function field(ev) {
    const key = ev.stop + '|' + ev.seed + '|' + ev.mode + '|' + (ev.pars ? ev.pars.join('') : '');
    if (fieldCache[key]) return fieldCache[key];
    const S = STOPS[ev.stop];
    let out;
    if (S.level === 'masters') {
      const M = D.masters19;
      out = M.field.map((f) => ({ name: f[0], country: f[1], am: !!f[2], real: f[3], cards: f.slice(4).filter((x) => x).map((s) => s.split('').map(Number)) }));
      // Taylor (Dec 27): anyone we add who wasn't there in 2019 gets a random card (a real-scoring player at his 2026 average)
      for (const name of MASTERS_EXTRAS) {
        const p = (D.pros || []).find((q) => q[0] === name); if (!p || out.some((o) => o.name === name)) continue;
        const pl = { name, country: p[1], avg: p[3], z: zFromAvg(p[3]) }, cards = [];
        for (let k = 0; k < 4; k++) { const kk = 'x:' + name + ':' + ev.seed + ':' + k; cards.push(simRound(kk, M.par, roundMean(pl, S, 18, 'real', k, kk) - 0.6)); }
        // an extra can't beat Tiger's real 275: extra strokes on his closing holes keep him behind the 2019 winner
        const win = Math.min(...out.filter((o) => !o.extra && o.cards.length === 4).map((o) => o.cards.reduce((a, c) => a + sum(c), 0)));
        let over = win + 1 - cards.reduce((a, c) => a + sum(c), 0);
        for (let h = 17; over > 0 && h >= 0; h--) { const add = Math.min(over, 2); cards[3][h] += add; over -= add; }
        if (sum(cards[0]) + sum(cards[1]) > M.cut) cards.length = 2;
        out.push(Object.assign(pl, { extra: true, cards }));
      }
    } else {
      const pars = ev.pars || [];
      out = pickField(ev.stop, ev.seed).map((p) => {
        const cards = [];
        for (let k = 0; k < S.rounds; k++) { const kk = 'h:' + S.id + ':' + ev.seed + ':' + ev.mode + ':' + p.name + ':' + k; cards.push(simRound(kk, pars, roundMean(p, S, pars.length, ev.mode, k, kk))); }
        return Object.assign(p, { cards });
      });
      if (S.rounds === 4) {   // the field's cut after 36 holes: the top 60% and ties
        const t36 = out.map((p) => sum(p.cards[0]) + sum(p.cards[1])).sort((a, b) => a - b);
        const line = t36[Math.min(t36.length - 1, Math.ceil(t36.length * 0.6) - 1)];
        for (const p of out) if (sum(p.cards[0]) + sum(p.cards[1]) > line) p.cards.length = 2;
        out.cutLine = line;
      }
    }
    fieldCache[key] = out;
    return out;
  }
  const MASTERS_EXTRAS = ['Scottie Scheffler'];
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const parsOf = (ev, k) => (STOPS[ev.stop].level === 'masters' ? D.masters19.par : ev.pars);
  // the 36-hole cut in strokes (4-round events): the Masters' real 147, else the field's line
  function cutLine(ev) { const S = STOPS[ev.stop]; if (S.rounds !== 4) return null; return S.level === 'masters' ? D.masters19.cut : field(ev).cutLine; }

  // the leaderboard with you on round rIdx (0-based) through `thru` holes of it (your scores so far this round: cur)
  function board(ev, cur, rIdx, thru) {
    const pars = parsOf(ev), parT = sum(pars), F = field(ev), S = STOPS[ev.stop];
    const rows = F.map((p) => {
      let strokes = 0, par = 0, today = null, done = 0, mc = false;
      for (let k = 0; k <= rIdx; k++) {
        const c = p.cards[k];
        if (!c) { mc = true; break; }
        const n = k < rIdx ? c.length : thru;
        for (let h = 0; h < n; h++) { strokes += c[h]; par += pars[h]; }
        if (k === rIdx) { today = sum(c.slice(0, n)) - sum(pars.slice(0, n)); done = n; }
      }
      if (mc) { strokes = sum(p.cards[0]) + sum(p.cards[1]); par = 2 * parT; }
      return { name: p.name, rel: strokes - par, strokes, today, thru: mc ? 'CUT' : done, mc, local: !!p.local, extra: !!p.extra, rival: isRival(S, p.name) };
    });
    let ys = 0, yp = 0;
    for (let k = 0; k < rIdx; k++) { const c = ev.you[k] || []; ys += sum(c); yp += sum(pars.slice(0, c.length)); }
    const cc = (cur || []).slice(0, thru); ys += sum(cc); yp += sum(pars.slice(0, cc.length));
    rows.push({ name: 'You', you: true, rel: ys - yp, strokes: ys, today: sum(cc) - sum(pars.slice(0, cc.length)), thru: ev.missed ? 'CUT' : cc.length, mc: !!ev.missed });
    rows.sort((a, b) => (a.mc - b.mc) || (a.rel - b.rel) || (a.you ? -1 : b.you ? 1 : 0) || a.name.localeCompare(b.name));
    let pos = 0, last = null;
    rows.forEach((r, i) => { if (r.mc) { r.pos = 'CUT'; return; } if (r.rel !== last) { pos = i + 1; last = r.rel; } r.pos = pos; });
    for (const r of rows) if (!r.mc) r.tie = rows.filter((q) => !q.mc && q.pos === r.pos).length > 1;
    return rows;
  }
  const posStr = (r) => (r.pos === 'CUT' ? 'CUT' : (r.tie ? 'T' : '') + r.pos);
  const relStr = (v) => (v === 0 ? 'E' : v > 0 ? '+' + v : String(v));

  // after you finish a round: what happens next. Returns { next: 'round' | 'cut' | 'playoff' | 'done', ... }
  function endRound(ev, scores) {
    const S = STOPS[ev.stop];
    ev.you[ev.r] = scores.slice();
    if (S.rounds === 4 && ev.r === 1) {
      const t36 = sum(ev.you[0]) + sum(ev.you[1]), line = cutLine(ev);
      ev.cut = line;
      if (t36 > line) { ev.missed = true; ev.phase = 'done'; return { next: 'cut', line }; }
    }
    if (ev.r < S.rounds - 1) { ev.r++; return { next: 'round' }; }
    const B = board(ev, ev.you[ev.r], ev.r, ev.you[ev.r].length), me = B.find((r) => r.you);
    const tied = B.filter((r) => !r.mc && !r.you && r.rel === me.rel);
    if (me.pos === 1 && tied.length) {
      ev.phase = 'playoff';
      ev.po = { holes: S.level === 'masters' ? [17, 9] : [pars(ev).length - 1, 0], k: 0, left: tied.map((r) => r.name), out: [], log: [] };
      return { next: 'playoff', with: ev.po.left.slice() };
    }
    ev.phase = 'done';
    return { next: 'done' };
  }
  const pars = (ev) => parsOf(ev);
  // one playoff hole: you made `mine` on hole po.holes[k % 2]; the others play it from their skill. Returns { done, won, scores }
  function playoffHole(ev, mine) {
    const po = ev.po, S = STOPS[ev.stop], hi = po.holes[po.k % po.holes.length], par = pars(ev)[hi];
    const F = field(ev), sc = {};
    for (const n of po.left) {
      const p = F.find((q) => q.name === n), z = p.z != null ? p.z : 1.6;
      sc[n] = simRound('po:' + ev.seed + ':' + n + ':' + po.k, [par], (S.level === 'masters' ? -0.25 : ev.mode === 'real' ? (p.avg ? (p.avg - 72) / 18 : -0.1) : -0.1 * z))[0];
    }
    const best = Math.min(mine, ...Object.values(sc));
    po.log.push({ hole: hi + 1, you: mine, others: sc });
    po.left = po.left.filter((n) => sc[n] === best);
    po.k++;
    if (mine > best) { ev.phase = 'done'; po.won = false; po.winner = po.left[0]; return { done: true, won: false, scores: sc, best }; }
    if (!po.left.length) { ev.phase = 'done'; po.won = true; return { done: true, won: true, scores: sc, best }; }
    return { done: false, scores: sc, best, hole: po.holes[po.k % po.holes.length] + 1 };
  }

  // the final result of a finished event: your position, the money, whether the next stop opens
  function result(ev) {
    const S = STOPS[ev.stop], last = ev.you.length - 1, B = board(ev, ev.you[last], last, ev.you[last].length), me = B.find((r) => r.you);
    let pos = me.mc ? null : me.pos, tie = me.mc ? 0 : B.filter((r) => !r.mc && r.pos === me.pos).length;
    if (ev.po) { if (ev.po.won) { pos = 1; tie = 1; } else { pos = 2; tie = 1; } }
    const holes = ev.you.reduce((a, c) => a + c.length, 0), rounds = ev.you.length;
    const total = ev.you.reduce((a, c) => a + sum(c), 0), par = ev.you.reduce((a, c) => a + sum(pars(ev).slice(0, c.length)), 0);
    const rel = total - par;
    const tgt = S.target == null ? null : S.target * S.rounds;
    const passed = S.level === 'masters' ? pos === 1 : (!ev.missed && rel <= tgt && rounds === S.rounds && holes === rounds * pars(ev).length);
    let money = 0;
    if (pos && (passed || pos <= 20 || S.level === 'masters')) { let sh = 0; for (let k = pos; k < pos + tie; k++) sh += SHARE(k); money = Math.round(S.win * sh / tie); }
    const won = pos === 1 && tie === 1, final = isGate(ev.stop);
    // advance: this result opens the next stop (a stage's last event must be won; elsewhere the target does it)
    return { pos, tie, rel, total, passed, money, board: B, target: tgt, won, final, advance: final ? won && !ev.missed : passed };
  }
  // apply a result to the career: best finish, wins, the next stop, the jacket. Replays pay half unless you beat your best finish
  function record(c, ev, res) {
    const S = STOPS[ev.stop], prev = c.best[S.id], first = !c.played[S.id];
    c.played[S.id] = (c.played[S.id] || 0) + 1;
    const better = !prev || (res.pos && (!prev.pos || res.pos < prev.pos));
    const pay = first || better ? res.money : Math.round(res.money * 0.5);
    if (!prev || res.rel < prev.rel || better) c.best[S.id] = { rel: prev ? Math.min(prev.rel, res.rel) : res.rel, pos: res.pos && (!prev || !prev.pos || res.pos < prev.pos) ? res.pos : prev && prev.pos };
    if (res.won) c.wins[S.id] = (c.wins[S.id] || 0) + 1;
    let opened = null;
    const adv = res.advance != null ? res.advance : res.passed && (!isGate(ev.stop) || res.won);
    if (adv && ev.stop === c.open && c.open < STOPS.length - 1) { c.open++; opened = c.open; }
    const lock = !adv && isGate(ev.stop) && ev.stop === c.open ? stageLock(ev.stop + 1, c) : null;   // the stage's last event, not won yet
    let jacket = false;
    if (S.level === 'masters' && res.won) { jacket = !c.jacket; c.jacket = true; c.beaten = true; }
    const rival = rivalMeet(c, ev, res);
    logResult(c, ev.stop, res, pay);   // round 34: the season's log and prize money (the tour home screen)
    c.ev = null;
    return { pay, half: !first && !better && res.money > 0, opened, jacket, firstWin: res.won && c.wins[S.id] === 1, rival, lock };
  }

  // the head-to-head after an event: for each of this stage's rivals in the field, met / beat (you finished ahead) / lost, kept
  // in career.rivals; then the takeover check. Returns the rival the results screen talks about (the one who beat you, else the
  // nearest), or null where none played: { name, first, beat, lost, bothCut, his, met, wins, losses, took }
  function h2h(me, his, ev, name) {
    if (ev.po && ev.po.won) return [true, false];
    if (ev.po && ev.po.log && ev.po.log.length && name in ev.po.log[0].others) { const l = ev.po.left.indexOf(name) >= 0; return [!l, l]; }
    if (me.mc || his.mc) return [!me.mc && his.mc, me.mc && !his.mc];
    return [me.rel < his.rel, me.rel > his.rel];
  }
  function rivalMeet(c, ev, res) {
    const S = STOPS[ev.stop];
    if (!res || !res.board) return null;
    const me = res.board.find((r) => r.you); if (!me) return null;
    const st = rivalStage(S), names = rivalsAt(S, c);
    c.rivals = Object.assign({}, c.rivals || {});
    let pick = null;
    for (const name of names) {
      const his = res.board.find((r) => r.name === name); if (!his) continue;
      const [beat, lost] = h2h(me, his, ev, name);
      const R = c.rivals[name] = Object.assign({ met: 0, wins: 0, losses: 0 }, c.rivals[name] || {});
      R.met++; if (beat) R.wins++; if (lost) R.losses++; R.last = S.id;
      if (name === RIVAL) c.rival = Object.assign({}, R);
      if (JR_RIVALS.indexOf(name) >= 0) { c.jr = Object.assign({}, c.jr || {}); c.jr[name] = Object.assign({}, R); }
      const out = { name, first: R.met === 1, beat, lost, bothCut: !!(me.mc && his.mc), his: his.pos, met: R.met, wins: R.wins, losses: R.losses };
      const gap = Math.abs((his.rel || 0) - (me.rel || 0));
      if (!pick || (lost && !pick.lost) || (lost === pick.lost && gap < pick.gap)) pick = Object.assign(out, { gap });
    }
    // the takeover: someone else finishing just ahead of you, event after event (not at the Masters)
    const t = c.rv && c.rv.stage === st ? c.rv : { stage: st, name: null, streak: {} };
    const ahead = st === 'masters' || me.mc ? [] : res.board.filter((r) => !r.you && !r.mc && r.rel < me.rel && r.rel >= me.rel - TAKE_GAP && names.indexOf(r.name) < 0).map((r) => r.name);
    const streak = {}; for (const n of ahead) streak[n] = ((t.streak || {})[n] || 0) + 1;
    t.streak = streak;
    let took = null;
    for (const n of ahead) if (streak[n] >= TAKE_N) { took = n; break; }
    if (took) { t.name = took; t.streak = {}; const R = c.rivals[took] = Object.assign({ met: 0, wins: 0, losses: 0 }, c.rivals[took] || {}); R.took = (R.took || 0) + 1; R.met += TAKE_N; R.losses += TAKE_N; R.last = S.id; }   // review fix: the three events that made him your rival count
    c.rv = t; RV_NOW = t;
    if (took) return { name: took, took: true, first: true, beat: false, lost: true, his: (res.board.find((r) => r.name === took) || {}).pos, met: c.rivals[took].met, wins: c.rivals[took].wins, losses: c.rivals[took].losses };
    if (pick) delete pick.gap;
    return pick;
  }
  // round 31: the juniors' head-to-head (read only: rivalMeet keeps it)
  function localRivals(c) { const o = {}; for (const n of JR_RIVALS) if (c && c.rivals && c.rivals[n]) o[n] = c.rivals[n]; return o; }
  // the two marked holes of an event: the long drive (the longest par 5, else par 4) and closest to the pin (the middle par 3)
  function marks(parsArr, lens) {
    let ld = -1, ctp = -1, best = -1;
    for (let i = 0; i < parsArr.length; i++) if (parsArr[i] >= 4) { const v = (parsArr[i] === 5 ? 1e4 : 0) + (lens ? lens[i] : i); if (v > best) { best = v; ld = i; } }
    const p3 = []; for (let i = 0; i < parsArr.length; i++) if (parsArr[i] === 3) p3.push(i);
    if (p3.length) ctp = p3[Math.floor(p3.length / 2)];
    return { ld, ctp };
  }

  /* ---------- sponsors (Taylor, Dec 27: the sponsor letters "really make it feel like a campaign") ----------
     One club deal at a time. An offer comes as a letter after an event that earns the next tier, from the club maker you carry
     most (the kids set: any of the four). The deal pays a signing check, a check every event you play with enough of its clubs in
     your bag, bonuses for a top 10 and a win, and takes money off that maker's clubs in the shop. Dollars, sized against the tour's
     checks (IMMERSION-IDEAS.md 1). */
  const BRANDS = ['titleist', 'ping', 'taylormade', 'callaway'];
  // round 34 (Taylor, Dec 29: the letter is signed with a made-up rep's name and "Titleist Tour Representative" under it): one
  // invented rep per brand, no real people
  const REPS = { titleist: 'Dan Whitford', ping: 'Marcus Ellery', taylormade: 'Chris Navarro', callaway: 'Brett Oakley' };
  const BRAND_NAME = { titleist: 'Titleist', ping: 'PING', taylormade: 'TaylorMade', callaway: 'Callaway', home: 'the pro shop' };
  // round 31 (Taylor, Dec 28: "Is that too complicated or no?"): a deal is one line. Money off the brand's gear in the shop,
  // plus a check for every event you play with its one signature item in your bag (a driver, an iron set, its ball or its
  // putter). No free gear and no clubs to count. Better results bring better deals: a bigger discount and a bigger check.
  const TIERS = [
    { id: 'local', name: 'Home pro shop', req: 0, sign: 50, per: 40, disc: 0.10, home: true, item: null },
    { id: 'ambassador', name: 'Brand ambassador', req: 0, sign: 150, per: 100, disc: 0.20, item: 'driver' },
    { id: 'staff', name: 'Staff player', req: 0, sign: 500, per: 200, disc: 0.30, item: 'irons' },
    { id: 'tour', name: 'Tour staff', req: 0, sign: 1000, per: 350, disc: 0.35, item: 'ball' },
    { id: 'fullbag', name: 'Signature player', req: 0, sign: 2000, per: 500, disc: 0.40, item: 'putter' },
  ];
  // the signature item of a deal: PING makes no ball, so its ball deal is its putter
  function dealItem(sp) { if (!sp) return null; const T = TIERS[sp.tier]; let it = T && T.item; if (it === 'ball' && sp.brand === 'ping') it = 'putter'; return it || null; }
  const ITEM_WORD = { driver: 'driver', irons: 'irons', ball: 'ball', putter: 'putter' };
  // the deal in one sentence: "30% off Titleist gear, plus $300 each event you play their irons."
  // voice 'our': the sponsor speaking (its letter, Taylor Dec 29: "each time you play our irons"); else the game: "their irons"
  function dealLine(sp, money, voice) {
    if (!sp) return ''; const T = TIERS[sp.tier], m = money || ((n) => '$' + n), it = dealItem(sp);
    if (T.home) return Math.round(T.disc * 100) + '% off the whole pro shop, plus ' + m(T.per) + ' each event you play.';
    return Math.round(T.disc * 100) + '% off ' + BRAND_NAME[sp.brand] + ' gear, plus ' + m(T.per) + ' each event you play ' + (voice === 'our' ? 'our ' : 'their ') + ITEM_WORD[it] + '.';
  }
  // the tier an event result earns (-1: none)
  function tierEarned(i, res) {
    const S = STOPS[i]; let t = -1;
    if (S.level === 'local' && res.pos && res.pos <= 3) t = 0;
    if (i >= 3 && res.passed) t = Math.max(t, 1);
    if (S.level === 'dev' && res.pos && res.pos <= 5) t = Math.max(t, 2);
    if (i >= 7 && res.won) t = Math.max(t, 3);
    if ((S.level === 'major' || S.level === 'masters') && res.won) t = 4;
    return t;
  }
  // after an event: a letter if it earned a better deal than you have (or one you turned down). bagMakers: { maker: clubs in bag }
  function offer(c, i, res, bagMakers, seed) {
    const t = tierEarned(i, res), cur = c.sponsor ? c.sponsor.tier : -1;
    if (t <= cur || (c.declined != null && c.declined >= t)) return null;   // (0, the home pro shop, counts too)
    let brand = 'home';
    if (!TIERS[t].home) {
      const r = rng('brand:' + seed), mk = BRANDS.slice().sort((a, b) => ((bagMakers[b] || 0) - (bagMakers[a] || 0)) || (r() - 0.5));
      brand = c.sponsor && c.sponsor.brand !== 'home' ? c.sponsor.brand : mk[0];
    }
    return { tier: t, brand, stop: i };
  }
  function accept(c, o) { c.sponsor = { tier: o.tier, brand: o.brand, since: o.stop, events: 0, earned: 0 }; delete c.declined; c.letter = null; return TIERS[o.tier].sign; }
  function decline(c, o) { c.declined = o.tier; c.letter = null; }
  // the sponsor's check for a finished event. carried: is the deal's signature item in your bag (the game checks the bag).
  // Returns { pay, lines, ok }: one line either way, "+$300 Titleist bonus" or why it didn't pay this week
  function sponsorPay(c, res, carried) {
    const sp = c.sponsor; if (!sp) return { pay: 0, lines: [], ok: true };
    const T = TIERS[sp.tier], it = dealItem(sp), name = T.home ? 'Pro shop' : BRAND_NAME[sp.brand];
    const ok = T.home || carried === true || (typeof carried === 'number' && carried > 0 && !it);
    if (!ok) return { pay: 0, lines: [['No ' + name + ' bonus this week: their ' + ITEM_WORD[it] + (it === 'irons' ? ' weren\u2019t' : ' wasn\u2019t') + ' in your bag', 0]], ok };
    sp.events++; sp.earned += T.per;
    return { pay: T.per, lines: [[name + ' bonus', T.per]], ok };
  }
  const discount = (c) => (c.sponsor && !TIERS[c.sponsor.tier].home ? { [c.sponsor.brand]: TIERS[c.sponsor.tier].disc } : c.sponsor ? { all: TIERS[0].disc } : {});


  /* ---------- round 34: the season, for the tour home screen ----------
     Taylor (Dec 29): the tour gets a home of its own, "max it out". The career now logs every finished event (c.log: stop, finish,
     score, prize money) and adds up the prize money (c.earn). Saves from before round 34 get their prize money estimated once
     from their best finish at each stop. The money list ranks you against the field over the stops you've played at your level:
     the juniors' rankings on the local stops, the tour's money list from your first pro event. The others' finishes are seeded
     from their strength, so the list is the same every time you open it and only moves when you play. */
  const SHORT = { sned: 'Sned\u2019s', 'tn-junior-pga': 'TN Junior', 'legends-junior': 'Legends Jr', 'mason-rudolph': 'M. Rudolph', 'grey-oaks': 'Grey Oaks', santaluz: 'Santaluz', 'sage-valley': 'Sage Valley', farmers: 'Farmers', 'us-open': 'U.S. Open', melbourne: 'Melbourne', 'aus-open': 'Aus Open', players: 'PLAYERS', open: 'The Open', pga: 'PGA', cypress: 'Cypress', masters: 'Masters' };
  const isMajor = (i) => STOPS[i].level === 'major' || STOPS[i].level === 'masters';
  // what a finish paid (as result() works it out, ties shared out as one player): for estimates only
  function payFor(i, pos) { const S = STOPS[i]; return pos && pos <= 20 ? Math.round(S.win * SHARE(pos)) : 0; }
  function estEarn(c) { let n = 0; for (const id in (c && c.best) || {}) { const i = stopIdx(id), b = c.best[id]; if (i >= 0 && b) n += payFor(i, b.pos); } return n; }
  function logResult(c, i, res, pay) {
    if (!Array.isArray(c.log)) c.log = [];
    c.log.push({ s: STOPS[i].id, pos: res.pos || null, tie: res.tie || 0, rel: res.rel, won: !!res.won, pay: pay || 0 });
    if (c.log.length > 80) c.log.splice(0, c.log.length - 80);
    c.earn = (c.earn || 0) + (pay || 0);
  }
  // your prize money at one stop: from the log where it has the stop, else the estimate from your best finish there
  function earnedAt(c, i) {
    const id = STOPS[i].id, L = (c.log || []).filter((x) => x.s === id);
    return L.length ? L.reduce((a, x) => a + (x.pay || 0), 0) : (c.played[id] ? payFor(i, c.best[id] && c.best[id].pos) : 0);
  }
  // the season in numbers: events, wins, top 10s (stops where your best is top 10), prize money, the best major finish
  function season(c) {
    let events = 0, wins = 0, top10 = 0, major = null;
    for (const id in c.played) events += c.played[id] || 0;
    for (const id in c.wins) wins += c.wins[id] || 0;
    STOPS.forEach((S, i) => { const b = c.best[S.id]; if (!b || !b.pos) return; if (b.pos <= 10) top10++; if (isMajor(i) && (major == null || b.pos < major.pos)) major = { pos: b.pos, stop: i }; });
    const majorsLeft = STOPS.filter((S, i) => isMajor(i) && !c.wins[S.id]).length;
    return { events, wins, top10, earn: c.earn || 0, major, majorsLeft, trophies: trophyCount(c), stop: Math.min(c.open, STOPS.length - 1) };
  }
  // the level the money list is for: 'pro' once you've reached your first pro stop, else 'local'
  const proLevel = (c) => c.open >= STOPS.findIndex((S) => S.level !== 'local');
  function moneyList(c) {
    const pro = proLevel(c), on = (i) => (STOPS[i].level === 'local') !== pro;
    const done = STOPS.map((S, i) => i).filter((i) => on(i) && c.played[STOPS[i].id]);
    const earn = {}, add = (n, v) => { earn[n] = (earn[n] || 0) + v; };
    // everyone at this level starts on the list (so a new pro sees where he starts: last, with nothing)
    if (pro) for (const p of (D ? D.pros : [])) earn[p[0]] = 0; else for (const p of locals()) earn[p.name] = 0;
    for (const i of done) {
      const S = STOPS[i], mine = c.best[S.id] && c.best[S.id].pos;
      let F;
      if (S.level === 'masters' && D && D.masters19) F = D.masters19.field.map((f) => ({ name: f[0], fin: parseInt(String(f[3]).replace(/\D/g, ''), 10) || 99 })).sort((a, b) => a.fin - b.fin);
      else if (S.level === 'masters') F = [];
      else { const r = (n) => rng('ml:' + S.id + ':' + n); F = pickField(i, 'season').map((p) => ({ name: p.name, k: p.z + gauss(r(p.name)) * 0.9 })).sort((a, b) => b.k - a.k); }
      let pos = 1;
      for (const p of F) { if (pos === mine) pos++; add(p.name, payFor(i, pos)); pos++; }
    }
    const you = done.reduce((a, i) => a + payFor(i, c.best[STOPS[i].id] && c.best[STOPS[i].id].pos), 0);   // review fix: your best finish at each stop, the same footing as the field (replays don't stack)
    const rows = Object.keys(earn).map((n) => ({ name: n, earn: earn[n], rival: n === RIVAL })).concat([{ name: null, you: true, earn: you }]);
    rows.sort((a, b) => b.earn - a.earn || (a.you ? (a.earn ? -1 : 1) : b.you ? (b.earn ? 1 : -1) : 0) || String(a.name).localeCompare(String(b.name)));
    rows.forEach((r, k) => { r.rank = k && rows[k - 1].earn === r.earn ? rows[k - 1].rank : k + 1; });
    const me = rows.find((r) => r.you);
    return { pro, title: pro ? 'Tour money list' : 'Junior rankings', rows, rank: me.rank, of: rows.length, you: me.earn, events: done.length };
  }

  const api = { BRANDS, BRAND_NAME, TIERS, dealItem, dealLine, ITEM_WORD, tierEarned, offer, accept, decline, sponsorPay, discount, STOPS, LEVEL, SHARE, BONUS, LONG_PUTT_FT, CTP_FT, MASTERS, MASTERS_EXTRAS, FILL, MUST, RIVAL, JR_RIVALS, STAGE_RIVALS, KFT, KFT_RIVAL, STAGES, stageOf, stageLock, isGate, rivalStage, rivalsAt, isRival, localRivals, GUESTS, rivalMeet, newCareer, fix, REPS, SHORT, isMajor, payFor, estEarn, earnedAt, season, moneyList, proLevel, stopIdx, quickCourses, isOpen, trophyCount,
    pickField, simRound, startEvent, field, cutLine, board, posStr, relStr, endRound, playoffHole, result, record, marks, hashStr, rng, sum, data: D };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Career = api;
})(typeof window !== 'undefined' ? window : globalThis);
