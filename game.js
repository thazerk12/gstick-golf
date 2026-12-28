(function () {
  'use strict';
  const E = window.Engine, S = E.S, V3 = THREE.Vector3;
  const clamp = E.clamp, lerp = E.lerp;
  const $ = (id) => document.getElementById(id);
  const PT = E.CLUBS.length - 1, B = window.Bag;

  /* =================== save =================== */
  // round 23: Developer mode (Taylor, Dec 28: "toggle like developer mode ... see all the courses and have access to the money and
  // clubs ... then I can toggle it off to see what it would be like without that"). The switch lives in its own key; when it's on the
  // whole game runs on a separate test save (DEV_SAVE), so the real career under tempo-golf-v1 is never read for writing, never
  // written and never changed. Turning the switch reloads the page, so every part of the game boots on the right save.
  const REAL_KEY = 'tempo-golf-v1', DEV_KEY = 'gstick-devmode-v1', DEV_SAVE = 'gstick-dev-save-v1';
  const DEV = (() => { try { return localStorage.getItem(DEV_KEY) === '1'; } catch (e) { return false; } })();
  // the first time on (or after Reset test save): the test save starts as a copy of the real save, minus any round or tour event in
  // progress, so the bag, settings and name feel the same. Only the copy is ever changed
  if (DEV) { try { { const ds = localStorage.getItem(DEV_SAVE); if (ds) { try { JSON.parse(ds); } catch (e) { localStorage.removeItem(DEV_SAVE); } } }   // a broken test save starts over
    if (!localStorage.getItem(DEV_SAVE)) { let r = null; try { r = JSON.parse(localStorage.getItem(REAL_KEY) || 'null'); } catch (e) { r = null; }
    if (r && typeof r === 'object') { r.round = null; if (r.career) r.career.ev = null; r.devCopy = new Date().toISOString(); localStorage.setItem(DEV_SAVE, JSON.stringify(r)); } } } catch (e) { /* ignore */ } }
  const SAVE_KEY = DEV ? DEV_SAVE : REAL_KEY;
  function defSave() {
    return {
      coins: 0, upg: { power: 0, control: 0, spin: 0 }, events: {}, daily: {},
      stats: { rounds: 0, hio: 0, eagles: 0, birdies: 0, longest: 0 },
      settings: { sound: true, units: 'yd', guide: true, perf: false, cam: 'std', crowd: 'full', chatter: 'cam', scenery: 'full', flyover: true }, round: null, seenHow: false,
      crowdSeen: [],   // round 17: the last 120 patron lines shown, skipped next round
      eq: null,   // round 14: the bag (bag.js); migratedV2 is set once the old upgrades have become coins
    };
  }
  let saveRaw = null;   // round 14: the save as it was stored before this build first read it (for the one-time migration)
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const s = JSON.parse(raw), d = defSave(); saveRaw = s;
        const out = Object.assign(d, s, { upg: Object.assign(d.upg, s.upg), stats: Object.assign(d.stats, s.stats), settings: Object.assign(d.settings, s.settings) });
        if (s.eq && s.eq.inv) out.eq = Object.assign(B.newEq(), s.eq, { bag: Object.assign({}, s.eq.bag) });   // round 14: deep-merge the bag
        return out;
      }
    } catch (e) { /* storage unavailable */ }
    return defSave();
  }
  let save = loadSave();
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }
  // round 14: old upgrades become coins once (110%), a player from before keeps today's clubs as the House set at 105 mph, and a new
  // player starts with the U.S. Kids set at 75 mph; the old save is kept once under tempo-golf-v1-backup
  let migrateNote = null;
  if (!save.migratedV2 || !save.eq) {
    try { if (saveRaw && !localStorage.getItem(SAVE_KEY + '-backup')) localStorage.setItem(SAVE_KEY + '-backup', JSON.stringify(saveRaw)); } catch (e) { /* ignore */ }
    migrateNote = B.migrate(save, saveRaw);
    persist();
  }
  // round 15: the U.S. Kids set is everyone's start; a save still on the House set moves to it once (clubs you bought stay)
  { const m15 = B.migrate15(save); if (m15) { if (!migrateNote) migrateNote = m15; persist(); } }
  // career round: money is dollars. Coins become dollars once at the old rate (3 coins = $1); the career (tour, money, trophies)
  // lives in save.career (career.js). The old tour's results (save.events) stay in the save
  const CAR = window.Career;
  if (!save.usd) { save.coins = Math.round((save.coins || 0) / 3); if (save.eq && save.eq.inv) for (const c of save.eq.inv) if (c.paid) c.paid = Math.round(c.paid / 3);   // review fix: what you paid sells back in dollars too
    if (migrateNote && migrateNote.refund) migrateNote.refund = Math.round(migrateNote.refund / 3); save.usd = true; persist(); }
  save.career = CAR.fix(save.career);
  // round 23: Developer mode tops the test save up every time it boots: every tour stop open (so Quick Play has every course),
  // $1,000,000 to spend in the Pro Shop, and every ball, the tour's prize ball included. Nothing else in the career changes
  const DEV_MONEY = 1000000;
  if (DEV) {
    save.dev = true; save.career.open = CAR.STOPS.length - 1;
    if ((save.coins || 0) < DEV_MONEY) save.coins = DEV_MONEY;
    if (save.eq && save.eq.inv) for (const b of B.BALLS) B.giveBall(save.eq, b.id);
    persist();
  }
  const fmtN = (v) => Math.round(v).toLocaleString('en-US'), money = (v) => (v < 0 ? '-$' : '$') + fmtN(Math.abs(v));
  // round 14: the bag the engine plays. A round keeps the clubs it started with (save.round.eq), so Continue resumes it as it was;
  // shopping between holes changes the bag for the next round. Club models are rebuilt when a club in a slot changes
  const bagKeyOf = (eq) => JSON.stringify([eq.ss, eq.ball || null, B.SLOTS.map((s) => { const c = B.slotClub(eq, s); if (!c) return 0; const o = Object.assign({}, c); delete o.paid; delete o.at; delete o.from; return o; })]);   // round 15: the whole build
  function playEq() { return save.round && save.round.eq && save.round.eq.inv ? save.round.eq : save.eq; }
  let bagKey = bagKeyOf(playEq());
  E.calibrateBag(B.bagSpec(playEq()), B.speedMuls(playEq().ss));
  // called only after boot (clubModels, CV and G exist by then)
  function applyBag(eq) {
    eq = eq || save.eq;
    const key = bagKeyOf(eq);
    if (key === bagKey) return;
    bagKey = key;
    E.calibrateBag(B.bagSpec(eq), B.speedMuls(eq.ss));
    for (const k in clubModels) { const m = clubModels[k]; if (m.grp.parent) m.grp.parent.remove(m.grp); delete clubModels[k]; }
    if (curClub && curClub.grp.parent) curClub.grp.parent.remove(curClub.grp);
    curClub = null; CV.ci = -1; G.previewDirty = true;
    setBallLook(B.ballOf(eq));
  }

  const yd = () => save.settings.units === 'yd';
  function fmtD(m) { return yd() ? Math.round(m * E.M2YD) + ' yd' : Math.round(m) + ' m'; }
  function fmtShort(m) { // for putts
    if (yd()) { const ft = m * 3.2808; return (ft < 10 ? ft.toFixed(1) : Math.round(ft)) + ' ft'; }
    return (m < 10 ? m.toFixed(1) : Math.round(m)) + ' m';
  }
  function relStr(r) { return r === 0 ? 'E' : (r > 0 ? '+' + r : '−' + Math.abs(r)); }

  /* =================== themes =================== */
  // course palettes; paint colors are 0xRRGGBB and css()/rgba() turn them into canvas colors
  const THEMES = {
    meadow: {
      skyTop: 0x4fa3dc, fog: 0xd3ebf2, sun: 0xfff1da, sunI: 0.72, hemiSky: 0xeaf6ff, hemiGround: 0x7f9a56, hemiI: 0.7,
      fairway: 0x98cf58, fairway2: 0x8dc64f, first: 0x7fb947, rough: 0x6aa53e, rough2: 0x74ae45, deep: 0x568c36,
      green: 0xaade6a, green2: 0xa0d661, fringe: 0x8ec950, sand: 0xf6dd8c, sandRim: 0xc99a55, tee: 0x9ed25e,
      bed: 0x4c9aa0, bank: 0xb08a55, water: 0x5cc4d8, waterDeep: 0x2f93b8,
      trunk: 0x8a5c3a, leaves: [0x6dbb48, 0x7fc653, 0x5fae42, 0x8fd05c, 0x58a53f], pine: [0x55ab4e, 0x64b855, 0x479b48],
      shrub: [0x62ab44, 0x74ba4d], flower: [], cactus: [0x4f8a4a], rock: [0x9a988f, 0x8a877d], grass: [0x4f9a3b, 0x5ea846, 0x468f35],
      hill: 0x6fae5a, hill2: 0x7fa3b0, ridgeTop: 0x8cc06a, far: 0x5d9c4c, accent: 0xf4c531, style: 'park',
    },
    links: {
      skyTop: 0x5aa4d2, fog: 0xdcecf0, sun: 0xfff7e8, sunI: 0.72, hemiSky: 0xeef5ff, hemiGround: 0x9a9a62, hemiI: 0.7,
      fairway: 0xaccf66, fairway2: 0xa0c55c, first: 0xadb964, rough: 0xcdbd72, rough2: 0xc1b067, deep: 0xab9b58,
      green: 0xa6da6c, green2: 0x9cd163, fringe: 0xa0c962, sand: 0xf8e2a0, sandRim: 0xd0a866, tee: 0xaccf66,
      bed: 0x3b5c58, bank: 0x857f55, water: 0x52b4cc, waterDeep: 0x2a7f9e,
      trunk: 0x5d4a33, leaves: [0x86ab48, 0x95b550, 0x789f40], pine: [0x4f6e35, 0x5a7a3a],
      shrub: [0x5b7a33, 0x6a8838, 0x55722f], flower: [0xcdb83a, 0xd9c24a], cactus: [0x5a7a3a], rock: [0xa8a49a, 0x96928a], grass: [0xb8ae72, 0xaaa366, 0xc4bb7e],
      hill: 0xb7b374, hill2: 0xc4c1a6, ridgeTop: 0xc9c688, far: 0x3f7ea6, accent: 0xf4c531, style: 'links',
    },
    desert: {
      skyTop: 0x4a9edc, fog: 0xf0e2d0, sun: 0xffe9c8, sunI: 0.76, hemiSky: 0xfff2e0, hemiGround: 0xb58458, hemiI: 0.68,
      fairway: 0x95cd58, fairway2: 0x8ac44f, first: 0xa3b85e, rough: 0xe4bd8a, rough2: 0xd9b07c, deep: 0xcf9f6c,
      green: 0xa6dc68, green2: 0x9cd45f, fringe: 0x92c855, sand: 0xfbe3a4, sandRim: 0xd2b685, tee: 0x95cd58,
      bed: 0x4a6f6a, bank: 0xa98a5e, water: 0x4cc0d6, waterDeep: 0x1b6e90,
      trunk: 0x7a5a3a, leaves: [0x6c8f3d, 0x7d9b45], pine: [0x4f7a3a, 0x5a8640],
      shrub: [0x8a8a4a, 0x7a8045, 0x9a9256], flower: [], cactus: [0x4f8a4a, 0x5a9652, 0x467d44], rock: [0xb07a54, 0x9a6a4a, 0xc08a62], grass: [0xc9a878, 0xbf9c6c, 0xa9a05a],
      hill: 0xcf7a50, hill2: 0xe3a27a, ridgeTop: 0xeeb388, far: 0xc9996c, accent: 0xf4c531, style: 'desert',
    },
    autumn: {
      skyTop: 0x529cd2, fog: 0xe2e8ea, sun: 0xffe9cc, sunI: 0.74, hemiSky: 0xf1ecff, hemiGround: 0x84803f, hemiI: 0.7,
      fairway: 0x97c853, fairway2: 0x8bbf4a, first: 0x87b047, rough: 0x7ea044, rough2: 0x8aa94a, deep: 0x66873a,
      green: 0xa6d966, green2: 0x9cd15d, fringe: 0x90c350, sand: 0xf6da8c, sandRim: 0xc89a56, tee: 0x97c853,
      bed: 0x34584e, bank: 0x6d6a40, water: 0x55b4cc, waterDeep: 0x2c7fa6,
      trunk: 0x7d5534, leaves: [0xf09a35, 0xe06038, 0xf4c445, 0xd9803a, 0xc84c34, 0xaeb846], pine: [0x3f8a56, 0x4a9860, 0x35794c],
      shrub: [0xa8582a, 0x8a7a34], flower: [], cactus: [0x4f8a4a], rock: [0x8e8c86, 0x7c7a74], grass: [0x5c8c38, 0x6a943e, 0x7a8f3a],
      hill: 0x7f9f6a, hill2: 0x8ea6b8, ridgeTop: 0xa3b27e, far: 0x6d9048, accent: 0xf4c531, style: 'forest',
    },
  };
  // round 8: Augusta National: the meadow's look with white sand, dark creek beds and pine straw under the trees
  THEMES.augusta = Object.assign({}, THEMES.meadow, { sand: 0xfffaee, sandRim: 0xddcfae, straw: 0xc0875a, bank: 0x86985a, bed: 0x3f8492, water: 0x54b2c4, waterDeep: 0x2b7f98, pine: [0x559a4a, 0x63a850, 0x478b45], style: 'augusta' });
  // round 11: the six new real courses. `coast`: where the sea is beyond the survey (see buildBackdrop): `h`, ground below this
  // height is sea (the sea is in the survey); `lines`, the sea lies past each line through (e, n) m in the data's map frame,
  // facing the bearing `brg` (degrees from north), read off the survey's low ground; `y`, the sea's height. `land`: the ground
  // beyond the course
  const COAST_CA = Object.assign({}, THEMES.meadow, {
    skyTop: 0x4c98cf, fog: 0xd8e6ec, hemiGround: 0x7a9254,
    fairway: 0x8fc657, fairway2: 0x85bd4f, first: 0x7ab246, rough: 0x6c9f45, rough2: 0x76a94b, deep: 0x5a8a3c,
    green: 0xa6da68, green2: 0x9cd25f, fringe: 0x8bc552, sand: 0xfbf3dc, sandRim: 0xd8c9a2, tee: 0x96cc59,
    straw: 0x8c7d52, bank: 0x8f8a63, bed: 0x2f6f86, water: 0x3f97b8, waterDeep: 0x1f5f86,
    leaves: [0x4f8640, 0x5a9046, 0x46783b, 0x618f45], pine: [0x3f6e3c, 0x4a7a43, 0x365f35],
    hill: 0x8b9a62, hill2: 0x9daab0, ridgeTop: 0xa3b07a, far: 0x2f6f98, land: 0x6e8f4d, style: 'coast',
  });
  // round 13.1: backTrees: the trees scattered past the course (n at most; pine: share drawn as cones; h: height range m; clump: noise
  // threshold, higher = sparser and more clumped)
  COAST_CA.backTrees = { n: 900, pine: 0.45, h: [8, 16], clump: -0.1 };
  // round 13.1: pin flags per real course (see the round 13.1 report for sources): Augusta's are plain yellow; Torrey Pines' white;
  // the Old Course's white going out (1-9, and the 18th) and red coming in (10-17). Pebble Beach, Cypress Point and Sawgrass: not
  // confirmed, white with dark lettering for now
  THEMES.augusta.flag = { bg: 0xf4c531, ink: 0x1f3a2a };
  THEMES.augusta.backTrees = { n: 1000, pine: 0.8, h: [14, 26], clump: -0.25 };
  THEMES['pebble-beach'] = Object.assign({}, COAST_CA, { coast: { h: 1.8, y: 1.29 } });
  THEMES['cypress-point'] = Object.assign({}, COAST_CA, { sand: 0xfdf6e4, coast: { h: 1.8, y: 1.35 } });
  THEMES['torrey-south'] = Object.assign({}, COAST_CA, {
    sand: 0xf2dfae, sandRim: 0xcdb586, straw: 0xb09a6a, pine: [0x4f7d42, 0x5a8a48, 0x46703c], leaves: [0x6a8c45, 0x76974c, 0x5e8040],
    hill: 0xa9a676, hill2: 0xc9b8a0, ridgeTop: 0xc2b48a, land: 0x8f9a5c, hillH: [6, 16], coast: { lines: [{ e: 130, n: 1200, brg: 265 }], y: 0 },   // round 13.1: land 0x9a9a62 -> a little greener
    backTrees: { n: 800, pine: 0.55, h: [6, 13], clump: -0.05 },
    flag: { bg: 0xffffff, ink: 0x1f3a2a, name: 'Torrey Pines South' },
  });
  THEMES['torrey-north'] = Object.assign({}, THEMES['torrey-south'], { coast: { lines: [{ e: 130, n: 450, brg: 268 }], y: 0 }, flag: { bg: 0xffffff, ink: 0x1f3a2a, name: 'Torrey Pines North' } });
  THEMES['sawgrass-stadium'] = Object.assign({}, THEMES.meadow, {
    skyTop: 0x58a6dc, fog: 0xe0ecef, hemiGround: 0x6f9550,
    fairway: 0x92cf55, fairway2: 0x88c64c, first: 0x7dba46, rough: 0x679f3f, rough2: 0x71a945, deep: 0x557f35,
    sand: 0xfbf4e2, sandRim: 0xd9caa5, straw: 0xa08a5a, bank: 0x6f7a48, bed: 0x2c5b55, water: 0x3f8f9a, waterDeep: 0x245f6e,
    leaves: [0x557f3c, 0x5f8a42, 0x4b7536], pine: [0x4f8a45, 0x5b9650, 0x467d3e], far: 0x5c8f4a, hill: 0x6f9a55, style: 'florida',
    backTrees: { n: 1000, pine: 0.5, h: [10, 18], clump: -0.2 },
  });
  THEMES['old-course'] = Object.assign({}, THEMES.links, {
    skyTop: 0x6a9cc6, fog: 0xdde5e8, sunI: 0.68, fairway: 0xa9c868, fairway2: 0x9fbf5f, rough: 0xb4ae6c, rough2: 0xa9a463, deep: 0x8f8c52,
    sand: 0xe9d6a2, sandRim: 0xbfa477, straw: 0x7d7a40, bed: 0x45615c, water: 0x5f8e9c, waterDeep: 0x3d6774,
    pine: [0x4c6a3a, 0x56743f], leaves: [0x6a8040, 0x75894a], hill: 0x9fa475, hill2: 0xb1b49c, ridgeTop: 0xb7b882, far: 0x5f8496, land: 0x8f9a60,
    style: 'coast', coast: { lines: [{ e: 2597, n: 0, brg: 52 }, { e: 200, n: 2000, brg: 287 }], y: 1 },   // St Andrews Bay (round 20: was e 1790 n 650 brg 123, which put the town under the sea; one line can't follow the bay round the town, so it runs along the shore just clear of every building: OSM sea cells right 3146 -> 5150, sea drawn on land 1412 -> 498); the Eden estuary
    backTrees: { n: 700, pine: 0, h: [1.4, 2.6], clump: 0.05 },   // round 13.1: gorse, not trees
    flag: { bg: 0xffffff, ink: 0x1f3a2a, byHole: (n) => (n >= 10 && n <= 17 ? { bg: 0xc0322b, ink: 0xffffff } : null) },
  });
  // round 13: the nine more real courses. Middle Tennessee (the Little Course, Legends, Franklin Bridge): rolling hardwood country,
  // cedars for the pines, white sand, rolling hills round it
  const TENNESSEE = Object.assign({}, THEMES.meadow, {
    skyTop: 0x579fd6, fog: 0xd9e8ee, hemiGround: 0x7a9653,
    fairway: 0x94cb56, fairway2: 0x89c24d, first: 0x7cb546, rough: 0x67a03e, rough2: 0x71aa44, deep: 0x548636,
    sand: 0xfbf4e0, sandRim: 0xd6c59e, straw: 0xa07a52, bank: 0x8b8a58, bed: 0x3d7f88, water: 0x4fa9bd, waterDeep: 0x2a7896,
    leaves: [0x5c9a42, 0x68a64a, 0x4e8a3a, 0x77ad4f, 0x5a9440], pine: [0x3e7344, 0x487e4b, 0x35683d],
    hill: 0x6a9a52, hill2: 0x86a0ad, ridgeTop: 0x80ae60, far: 0x588e47, style: 'tennessee',
  });
  TENNESSEE.backTrees = { n: 1000, pine: 0.3, h: [10, 20], clump: -0.25 };   // round 13.1: hardwoods past the course
  THEMES['little-course'] = THEMES['legends-north'] = THEMES['legends-south'] = THEMES['franklin-bridge'] = TENNESSEE;
  // Naples, Florida: as Sawgrass (flat, palms and lakes), the lakes a little bluer
  THEMES['grey-oaks-palm'] = Object.assign({}, THEMES['sawgrass-stadium'], { water: 0x44949f, waterDeep: 0x266576, bed: 0x2e5e5a });
  // Sage Valley, South Carolina: Augusta's flat pine country, darker longleaf pines, pine straw, white sand
  THEMES['sage-valley'] = Object.assign({}, THEMES.augusta, { sand: 0xfdf8ec, straw: 0xb67b4e, pine: [0x4a8b44, 0x55974a, 0x3f7e3d] });
  delete THEMES['sage-valley'].flag;   // round 13.1: Augusta's yellow flags are Augusta's own
  // Santaluz, inland San Diego: tan chaparral hills, dry deep rough, blue far ranges
  THEMES.santaluz = Object.assign({}, COAST_CA, {
    rough: 0x739f45, rough2: 0x7ca84a, deep: 0x9a9a5c, sand: 0xf3e3b8, sandRim: 0xcdb78a, straw: 0xab9566,
    leaves: [0x6a8a46, 0x75944c, 0x5d7c40], pine: [0x4f7a42, 0x5a8748],
    hill: 0xb0a376, hill2: 0x9fa9b4, ridgeTop: 0xc2b386, far: 0x96985f, style: 'chaparral',
  });
  delete THEMES.santaluz.coast;
  // Royal Melbourne, the Melbourne sandbelt: firm pale fairways, heath rough, golden sand, grey-green gums, flat with low tree lines
  THEMES['royal-melbourne-west'] = THEMES['royal-melbourne-composite'] = Object.assign({}, THEMES.meadow, {
    skyTop: 0x5c9fd0, fog: 0xdfe7e6, hemiGround: 0x8a9358,
    fairway: 0x9fc65c, fairway2: 0x95bd54, first: 0x8db24d, rough: 0x879a52, rough2: 0x90a25a, deep: 0x7a8048,
    sand: 0xf4e4b8, sandRim: 0xcfb37e, straw: 0x9a8058, bank: 0x86805a, bed: 0x3c6a6a, water: 0x4f98a8, waterDeep: 0x2b6a80,
    trunk: 0x9a8a78, leaves: [0x6f8a5a, 0x7a9462, 0x627d50, 0x84996a], pine: [0x4f6e45, 0x5a7a4c],
    hill: 0x7f9460, far: 0x6c8a58, style: 'florida', backTrees: { n: 900, pine: 0.1, h: [8, 16], clump: -0.15 },   // round 13.1: gums past the course
  });
  const css = (hex) => '#' + ('000000' + (hex >>> 0).toString(16)).slice(-6);
  const rgba = (hex, a) => 'rgba(' + ((hex >> 16) & 255) + ',' + ((hex >> 8) & 255) + ',' + (hex & 255) + ',' + a + ')';
  // brand palette (the same values are CSS variables in the page); the HUD, club, tracer, pin marker and logo use only these
  const PALETTE = { cream: 0xF3ECD8, cream2: 0xE4DAC0, green: 0x1F3A2A, green2: 0x2F5641, yellow: 0xE3B93F, warn: 0xB94529 };   // warn: round 4 (was 0xD45A3C)

  /* =================== renderer =================== */
  const app = $('app'), glc = $('gl'), fxc = $('fx'), fx = fxc.getContext('2d');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    $('loading').textContent = 'WEBGL IS NOT AVAILABLE IN THIS BROWSER';
    return;
  }
  // round 26 (Taylor: a speed setting): Graphics trades sharpness for smoothness. Pixels a point in play and in the flyover /
  // intro / cutscenes (on a 3x iPhone: Sharp 2.5 / 3, Balanced 2 / 2.5 = rounds 24-25, Smooth 1.5 / 1.5, about half the pixels of Balanced)
  const GFX = { sharp: { play: 2.5, cut: 3 }, balanced: { play: 2, cut: 2.5 }, smooth: { play: 1.5, cut: 1.5 } }, GFX_ORDER = ['balanced', 'smooth', 'sharp'];
  const gfxLabel = () => ({ sharp: 'Sharp', balanced: 'Balanced', smooth: 'Smooth' }[(save.settings && save.settings.gfx) || 'balanced'] || 'Balanced');
  const gfxOf = () => GFX[(typeof save !== 'undefined' && save.settings && save.settings.gfx) || 'balanced'] || GFX.balanced;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, gfxOf().play));
  const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  // round 9: one colour grade for the whole course (a gentle S-curve and a little more colour), just before the fog
  THREE.ShaderChunk.fog_fragment = '{ vec3 gc = clamp(gl_FragColor.rgb, 0.0, 1.0); gc = mix(gc, gc * gc * (3.0 - 2.0 * gc), 0.12); float gl9 = dot(gc, vec3(0.299, 0.587, 0.114)); gl_FragColor.rgb = clamp(mix(vec3(gl9), gc, 1.06), 0.0, 1.0); }\n' + THREE.ShaderChunk.fog_fragment;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, 1, 0.03, 5000);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 0.58); scene.add(hemi);
  const sunL = new THREE.DirectionalLight(0xffffff, 0.62); sunL.position.set(-0.55, 1, 0.3); scene.add(sunL);
  scene.fog = new THREE.Fog(0xd4e6ef, 260, 1500);
  // world-space sky dome: zenith-to-horizon gradient that meets the fog color, plus a sun glow
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(0x3c80d2) }, horizon: { value: new THREE.Color(0xd4e6ef) },
      sunDir: { value: new V3(-0.5, 0.5, 0.7).normalize() }, sunCol: { value: new THREE.Color(0xfff2d2) }, noiseMap: { value: null },
    },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: [
      'uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunCol; uniform sampler2D noiseMap;',
      'varying vec3 vDir;',
      'void main() {',
      '  vec3 d = normalize(vDir);',
      '  float h = d.y;',
      '  vec3 col = mix(horizon, top, pow(clamp(h, 0.0, 1.0), 0.44));',
      '  if (h > 0.02) { vec2 q = d.xz / (h + 0.12) * vec2(0.05, 0.13); float ci = dot(texture2D(noiseMap, q).gb, vec2(0.6, 0.4)); col = mix(col, vec3(1.0), smoothstep(0.5, 0.85, ci) * 0.16 * smoothstep(0.03, 0.22, h)); }',   // round 9
      '  col = mix(col, horizon, (1.0 - smoothstep(0.0, 0.06, h)) * 0.35);',
      '  if (h < 0.0) col = horizon;',
      '  float s = max(dot(d, sunDir), 0.0);',
      '  col += sunCol * (smoothstep(0.9993, 0.9997, s) * 1.6 + pow(s, 60.0) * 0.32 + pow(s, 8.0) * 0.1);',
      '  gl_FragColor = vec4(col, 1.0);',
      '}',
    ].join('\n'),
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 20), skyMat);
  sky.renderOrder = -100; sky.frustumCulled = false; scene.add(sky);

  // round 6: one measured size, #app's (fixed, inset 0: the whole screen once the page has its full viewport). The renderer,
  // the FX canvas, swingLen, the gestures and the HUD all read VW x VH. It is re-measured whenever #app changes size, and on
  // window resize, orientation change and visualViewport changes
  let VW = 1, VH = 1, DPR = 1;
  function resize() {
    const w = app.clientWidth || window.innerWidth, hh = app.clientHeight || window.innerHeight, d = Math.min(window.devicePixelRatio || 1, gfxOf().play);   // round 26: Graphics
    if (w === VW && hh === VH && d === DPR) return;
    VW = w; VH = hh; DPR = d;
    renderer.setPixelRatio(DPR); if (typeof SHARP !== 'undefined') SHARP.on = false;
    renderer.setSize(VW, VH, false);
    camera.aspect = VW / VH; camera.updateProjectionMatrix();
    fxc.width = Math.round(VW * DPR); fxc.height = Math.round(VH * DPR);
    fx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (typeof sizeInfoDirty === 'function') sizeInfoDirty();
  }
  // round 24: the flyover, hole intros and cutscenes (nothing to aim or swing) draw at up to 2.5 pixels a point on a 3x phone
  // (play stays at 2), so they're as sharp as the screen. If those frames run slow, it drops back to 2 for the session
  const SHARP = { on: false, off: false, slow: 0, n: 0 };
  function sharpStep(raw) {
    const dev = window.devicePixelRatio || 1, gx = gfxOf(), want = !SHARP.off && gx.cut > gx.play && dev > gx.play + 0.2 && (G.mode === 'flyover' || G.mode === 'intro' || G.mode === 'cut') && !menuCovers();
    if (want && PACE.P > 0) { SHARP.n++; if (raw > PACE.P * 1.6) SHARP.slow++; if (SHARP.n > 40 && SHARP.slow > SHARP.n * 0.25) SHARP.off = true; }
    const on = want && !SHARP.off;
    if (on === SHARP.on) return;
    SHARP.on = on; renderer.setPixelRatio(on ? Math.min(dev, gx.cut) : DPR); renderer.setSize(VW, VH, false);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => { resize(); setTimeout(resize, 300); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(app);
  resize();

  function applyTheme(th) {
    skyMat.uniforms.top.value.setHex(th.skyTop);
    skyMat.uniforms.horizon.value.setHex(th.fog);
    scene.fog.color.setHex(th.fog);
    renderer.setClearColor(th.fog);
    hemi.color.setHex(th.hemiSky); hemi.groundColor.setHex(th.hemiGround); hemi.intensity = th.hemiI;
    sunL.color.setHex(th.sun); sunL.intensity = th.sunI * 1.12;
    hemi.intensity *= 0.94;   // round 9: a stronger sun over slightly cooler shade
  }

  /* =================== materials =================== */
  // round 16.3: what's printed on a ball, in face units (the ball is a circle of radius 40 round 50, 50; every print is centred on x 50)
  // Shared by the shop's picture (ballPic) and the ball in play (ballTexFor). Plain text in ordinary fonts, a drawn sharp B,
  // putting lines, an arched name, three track lines, a plain flag: never a maker's wordmark or logo
  function ballFace(g, L) {
    const font = (px) => (L.fs ? L.fs + ' ' : '') + (L.fw || 700) + ' ' + px.toFixed(1) + 'px ' + (L.ff || 'Archivo, sans-serif');
    const ny = L.sub ? 79 : L.arc ? 63 : L.mark ? 75 : 68, X = 50;
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = L.text;
    if (L.flag) usFlag(g, X - 7.5, 30, 15, 9);
    if (L.mark === 'b') sharpB(g, X, 41, 25, L.text);
    else if (L.arc) arcText(g, L.label, X, 67, 24, font(10.5 * (L.big || 1)), L.text);
    else {
      const sz = (L.label.length > 9 ? 8.5 : L.label.length > 5 ? 11 : 14) * (L.big || 1);
      g.font = font(sz); g.fillStyle = L.text; g.fillText(L.label, X, 50, 60);
      if (L.lines) { const w = Math.min(60, g.measureText(L.label).width), y = 50 - sz * 0.36; g.fillRect(10, y - 0.55, X - w / 2 - 13, 1.1); g.fillRect(X + w / 2 + 3, y - 0.55, 90 - (X + w / 2 + 3), 1.1); }
    }
    if (L.sub) { g.font = '700 8px Archivo, sans-serif'; g.fillStyle = L.text; g.fillText(L.sub, X, 62); }
    if (L.no) { g.fillStyle = L.num; g.font = '700 15px Archivo, sans-serif'; g.fillText(L.no, X, ny); }
    if (L.track) for (const [dy, h, k] of [[5, 1.5, 0], [7.4, 2.2, 1], [10.5, 1.5, 2]]) { g.fillStyle = L.track[k]; g.fillRect(X - 20, ny + dy, 40, h); }
  }
  // letters set round an arch above (cx, cy), radius r
  function arcText(g, text, cx, cy, r, font, col) {
    g.font = font; g.fillStyle = col;
    const ch = [...text], ws = ch.map((c) => g.measureText(c).width), tot = ws.reduce((a, b) => a + b, 0);
    let a = -Math.PI / 2 - tot / r / 2;
    for (let i = 0; i < ch.length; i++) { a += ws[i] / 2 / r; g.save(); g.translate(cx + r * Math.cos(a), cy + r * Math.sin(a)); g.rotate(a + Math.PI / 2); g.fillText(ch[i], 0, 0); g.restore(); a += ws[i] / 2 / r; }
  }
  // a bold capital B drawn with sharp, cut corners and a slight lean, h tall round (cx, cy)
  function sharpB(g, cx, cy, h, col) {
    const k = h / 22, P = (pts) => { g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); };
    g.save(); g.translate(cx, cy); g.transform(1, 0, -0.14, 1, 0, 0); g.scale(k, k); g.translate(-8, -11);
    g.beginPath();
    P([[0, 0], [11, 0], [15, 3.5], [15, 8], [12.6, 10.6], [16.4, 13.4], [16.4, 18.4], [12.4, 22], [0, 22]]);
    P([[4.2, 3.6], [9.8, 3.6], [11, 4.8], [11, 7.2], [9.8, 8.6], [4.2, 8.6]]);
    P([[4.2, 12.6], [10.8, 12.6], [12.2, 14], [12.2, 17.2], [10.8, 18.5], [4.2, 18.5]]);
    g.fillStyle = col; g.fill('evenodd'); g.restore();
  }
  // the balls' two free fonts (fonts/, SIL OFL). Canvas text uses a font only once it has loaded, so the ball pictures and the ball in
  // play are drawn again when they arrive (until then a phone's own script stands in)
  let ballFontsState = 0;
  function ballFonts() {
    if (ballFontsState || typeof FontFace !== 'function' || !document.fonts) return;
    ballFontsState = 1;
    const list = [['Dancing Script', 'fonts/dancing-script-700.woff2', '700'], ['Pacifico', 'fonts/pacifico-400.woff2', '400']];
    Promise.all(list.map(([f, u, w]) => new FontFace(f, 'url(' + u + ')', { weight: w }).load().then((ff) => { document.fonts.add(ff); }))).then(() => {
      ballFontsState = 2;
      for (const k of Object.keys(PIC)) if (/^ball\|/.test(k)) delete PIC[k];
      for (const k of Object.keys(BALL_TEX)) delete BALL_TEX[k];
      const cur = ballId; ballId = null; setBallLook(B.BALL[cur] || B.BALLS[0]);
      if (!$('scrShop').hidden) renderShop(); if (!$('scrBag').hidden) renderBag();
    }).catch(() => { ballFontsState = 3; });
  }
  // round 16.3: the ball's texture follows the ball in play: its colour, printed name and number, a range ball's stripe, alignment lines, a flag
  const ballTexFor = (L) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    if (L) {
      g.fillStyle = L.base; g.fillRect(0, 0, 512, 256);
      for (let y = 5, r = 0; y < 256; y += 9, r++) for (let x = (r & 1) ? 4.5 : 0; x < 512; x += 9) { g.fillStyle = 'rgba(0,0,0,0.07)'; g.beginPath(); g.arc(x, y, 3, 0, 6.283); g.fill(); }
      for (const x0 of [40, 296]) { g.save(); g.translate(x0 + 88, 128); g.scale(2.6, 2.6); g.translate(-50, -50); ballFace(g, L); g.restore(); }   // the same print as the shop's picture
      return new THREE.CanvasTexture(c);
    }
    g.fillStyle = '#f8f8f5'; g.fillRect(0, 0, 512, 256);
    for (let y = 5, r = 0; y < 256; y += 9, r++) for (let x = (r & 1) ? 4.5 : 0; x < 512; x += 9) {
      g.fillStyle = 'rgba(0,0,0,0.07)'; g.beginPath(); g.arc(x, y, 3, 0, 6.283); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(x - 0.8, y - 0.8, 1.2, 0, 6.283); g.fill();
    }
    g.fillStyle = '#d6402f'; g.fillRect(0, 124, 512, 8);          // alignment line round the equator
    g.fillStyle = '#1c1c1c'; g.font = 'bold 34px Arial, sans-serif'; g.fillText('G$TICK', 52, 112); g.fillText('G$TICK', 308, 112);
    g.font = 'bold 30px Arial, sans-serif'; g.fillStyle = '#d6402f'; g.fillText('1', 190, 180); g.fillText('1', 446, 180);
    return new THREE.CanvasTexture(c);
  };
  const ballTex = ballTexFor(B.BALLS[0].look), BALL_TEX = { [B.BALLS[0].id]: ballTex };
  const matBall = new THREE.MeshPhongMaterial({ map: ballTex, color: 0xffffff, emissive: 0x6c6c68, specular: 0x777777, shininess: 80 });
  let ballId = B.BALLS[0].id;
  function setBallLook(bl) {
    if (!bl || bl.id === ballId) return;
    ballId = bl.id;
    matBall.map = BALL_TEX[bl.id] || (BALL_TEX[bl.id] = ballTexFor(bl.look));
    matBall.emissive.setHex(/^#f[6-8]f[6-8]f/.test(bl.look.base) ? 0x6c6c68 : 0x4a4448); matBall.needsUpdate = true;
  }
  setBallLook(B.ballOf(playEq()));
  ballFonts();
  // round 16.2: the ball turns at its real rolling speed now (it used to be held to 20 rad/s, a quarter of a firm putt's, so it slid).
  // Turning 40-80 deg a frame strobes, so the markings get a rotational motion blur: the texture is averaged over BLUR_N turned copies
  // about the spin axis, across `uBlurAng` rad (FEEL.ballBlur.shutter of this frame's turn). At rest or slow it's one plain sample
  const ballBlur = { axis: new THREE.Vector3(1, 0, 0), ang: { value: 0 }, ax: { value: new THREE.Vector3(1, 0, 0) } };
  matBall.onBeforeCompile = (sh) => {
    sh.uniforms.uBlurAng = ballBlur.ang; sh.uniforms.uBlurAx = ballBlur.ax;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjDir;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjDir = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjDir;\nuniform float uBlurAng;\nuniform vec3 uBlurAx;\n' +
      'vec2 ballUv(vec3 d) { d = normalize(d); float ph = atan(d.z, -d.x); if (ph < 0.0) ph += 6.2831853; return vec2(ph / 6.2831853, 1.0 - acos(clamp(d.y, -1.0, 1.0)) / 3.1415927); }\n' +
      'vec3 rotAx(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }')
      .replace('#include <map_fragment>', '#ifdef USE_MAP\n vec4 texelColor = texture2D(map, vUv);\n if (uBlurAng > 0.05) {\n  vec4 acc = vec4(0.0);\n' +
        '  for (int k = 0; k < 7; k++) { float t = (float(k) / 6.0 - 0.5) * uBlurAng; acc += texture2D(map, ballUv(rotAx(vObjDir, uBlurAx, t))); }\n' +
        '  texelColor = mix(texelColor, acc / 7.0, smoothstep(0.05, 0.25, uBlurAng));\n }\n texelColor = mapTexelToLinear(texelColor);\n diffuseColor *= texelColor;\n#endif');
  };
  const matShadow = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 });
  const matRing = new THREE.MeshBasicMaterial({ color: 0xf4c531, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -20 });
  const matFlag = new THREE.MeshLambertMaterial({ color: 0xf4c531, side: THREE.FrontSide, emissive: 0x3a2a00 });   // two-sided cloth geometry (buildPin), so front faces only
  const matPole = new THREE.MeshLambertMaterial({ color: 0xf5f5f0 });
  const matFerrule = new THREE.MeshLambertMaterial({ color: 0x2a2a28 });   // round 16.2

  // strips of quads (dynamic)
  function Strip(maxQuads, mat, order) {
    this.max = maxQuads; this.pos = new Float32Array(maxQuads * 18);
    this.geo = new THREE.BufferGeometry();
    this.attr = new THREE.BufferAttribute(this.pos, 3); this.attr.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.attr);
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order || 5;
    this.n = 0; scene.add(this.mesh);
  }
  Strip.prototype.begin = function () { this.n = 0; };
  Strip.prototype.quad = function (ax, ay, az, sx, sy, sz, bx, by, bz, tx, ty, tz) {
    if (this.n >= this.max) return;
    const p = this.pos, o = this.n * 18;
    p[o] = ax - sx; p[o + 1] = ay - sy; p[o + 2] = az - sz;
    p[o + 3] = ax + sx; p[o + 4] = ay + sy; p[o + 5] = az + sz;
    p[o + 6] = bx + tx; p[o + 7] = by + ty; p[o + 8] = bz + tz;
    p[o + 9] = ax - sx; p[o + 10] = ay - sy; p[o + 11] = az - sz;
    p[o + 12] = bx + tx; p[o + 13] = by + ty; p[o + 14] = bz + tz;
    p[o + 15] = bx - tx; p[o + 16] = by - ty; p[o + 17] = bz - tz;
    this.n++;
  };
  Strip.prototype.end = function () { this.geo.setDrawRange(0, this.n * 6); this.attr.needsUpdate = true; this.mesh.visible = this.n > 0; };

  // shot tracer: one core ribbon (round 4: no edge; round 7: no glow) with per-vertex colour and alpha; every buffer is sized
  // once for TR_MAX points and rewritten in place
  const TR_MAX = 1500;
  const matTrace = new THREE.ShaderMaterial({
    uniforms: { uFade: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute vec3 color;\nattribute float alpha;\nvarying vec3 vC;\nvarying float vA;\nvoid main() { vC = color; vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uFade;\nvarying vec3 vC;\nvarying float vA;\nvoid main() { gl_FragColor = vec4(vC, vA * uFade); }',
  });
  function traceRibbon(across, quads, order, mat) {
    const nv = TR_MAX * across, geo = new THREE.BufferGeometry();
    const pos = new Float32Array(nv * 3), col = new Float32Array(nv * 3), al = new Float32Array(nv), idx = new Uint16Array((TR_MAX - 1) * quads.length * 6);
    let o = 0;
    for (let i = 0; i < TR_MAX - 1; i++) for (const [a, b] of quads) { const A = i * across + a, B = i * across + b, C = A + across, D = B + across; idx[o++] = A; idx[o++] = B; idx[o++] = C; idx[o++] = B; idx[o++] = D; idx[o++] = C; }
    const pa = new THREE.BufferAttribute(pos, 3), ca = new THREE.BufferAttribute(col, 3), aa = new THREE.BufferAttribute(al, 1);
    pa.setUsage(THREE.DynamicDrawUsage); ca.setUsage(THREE.DynamicDrawUsage); aa.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', pa); geo.setAttribute('color', ca); geo.setAttribute('alpha', aa); geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mesh = new THREE.Mesh(geo, mat || matTrace); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.visible = false; scene.add(mesh);
    return { mesh, geo, pos, col, al, pa, ca, aa, across, perSeg: quads.length * 6 };
  }
  // core: one band, left to right (round 7: the glow ribbon under it is gone)
  const trCore = traceRibbon(2, [[0, 1]], 6.5);
  const TRP = { x: new Float32Array(TR_MAX), y: new Float32Array(TR_MAX), z: new Float32Array(TR_MAX), cum: new Float32Array(TR_MAX) };
  const tracer = { n: 0, pure: null, begin() { this.n = 0; }, end() { trCore.mesh.visible = false; this.n = 0; } };
  // aim beam (round 6, replaces the always-on aim line and the live landing ring): a soft cream ribbon, alpha per vertex (0 at
  // both edges, so they are soft), faded as a whole by uFade. Same three-across ribbon the tracer's glow used (gone in round 7)
  const matBeam = new THREE.ShaderMaterial({
    uniforms: { uFade: { value: 1 }, uCol: { value: new THREE.Color(PALETTE.cream) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -20,
    vertexShader: 'attribute float alpha;\nvarying float vA;\nvoid main() { vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uFade;\nuniform vec3 uCol;\nvarying float vA;\nvoid main() { gl_FragColor = vec4(uCol, vA * uFade); }',
  });
  const beam = traceRibbon(3, [[0, 1], [1, 2]], 7, matBeam);
  const ring = new Strip(64, matRing, 8);

  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), matBall); scene.add(ballMesh);
  ballMesh.renderOrder = -4; // drawn before the cup lid so it stays visible inside the hole
  const shadowMesh = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), matShadow); scene.add(shadowMesh);

  /* =================== world build =================== */
  const world = { group: null, terrain: null, greenMesh: null, flag: null, flagGeo: null, flagBase: null, dots: null, dotData: null, grid: null, clouds: null, tex: null, th: null };
  const ci = { d: 0, s: 0, side: 1 };
  const tmpC = new THREE.Color();
  const _obj = new THREE.Object3D();
  const D2R = Math.PI / 180;
  function hash2(x, z) { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); }
  function pow2(v) { let p = 64; while (p < v) p *= 2; return p; }
  // centerline point with straight extensions past the tee and the green
  function centerPt(hole, s) {
    if (s >= 0 && s <= hole.len) return hole.pointAtS(s);
    const p = hole.pointAtS(s < 0 ? 0 : hole.len), k = s < 0 ? s : s - hole.len;
    return { x: p.x + p.tx * k, z: p.z + p.tz * k, tx: p.tx, tz: p.tz, nx: p.nx, nz: p.nz };
  }

  /* ---- noise shared by the course paint, terrain detail and water ---- */
  const NOISE = (() => {
    const N = 256, rnd = E.mulberry32(91731);
    const lat = (n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; };
    const L8 = lat(8), L32 = lat(32);
    const vn = (L, n, x, y) => {
      const fx = x / N * n, fy = y / N * n, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const i0 = ix % n, i1 = (ix + 1) % n, j0 = iy % n, j1 = (iy + 1) % n;
      return lerp(lerp(L[j0 * n + i0], L[j0 * n + i1], sx), lerp(L[j1 * n + i0], L[j1 * n + i1], sx), sy);
    };
    const mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
    const rgb = mk(), grain = mk(), mottle = mk();
    const A = rgb.getContext('2d').createImageData(N, N), B = grain.getContext('2d').createImageData(N, N), M = mottle.getContext('2d').createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const o = (y * N + x) * 4, w = rnd(), s8 = vn(L8, 8, x, y), s32 = vn(L32, 32, x, y);
      A.data[o] = w * 255; A.data[o + 1] = s8 * 255; A.data[o + 2] = s32 * 255; A.data[o + 3] = 255;
      const gv = 128 + (w - 0.5) * 64 + (s32 - 0.5) * 44; B.data[o] = B.data[o + 1] = B.data[o + 2] = gv; B.data[o + 3] = 255;
      const mv = 128 + (s8 - 0.5) * 110; M.data[o] = M.data[o + 1] = M.data[o + 2] = mv; M.data[o + 3] = 255;
    }
    rgb.getContext('2d').putImageData(A, 0, 0); grain.getContext('2d').putImageData(B, 0, 0); mottle.getContext('2d').putImageData(M, 0, 0);
    return { rgb, grain, mottle };
  })();
  const detailTex = new THREE.CanvasTexture(NOISE.rgb);
  // round 19: no anisotropic filtering on this soft noise (cloud shadows, sky; the water has its own copy): the picture changes by
  // at most 1 of 255 in a colour channel, and 16x filtering cost a sixth of the frame in the test renderer
  detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping; detailTex.anisotropy = 1;
  const shaderTime = { value: 0 }, swayAmt = { value: 0.5 };

  // close-up grass grain on the ground so it does not go blurry near the camera
  // green height tint (drawing only): brightness x (1 + A*tanh((y - pinY)/H)), faded to 0 across the fringe by a vertex weight
  const greenTint = { uPinY: { value: 0 }, uTintA: { value: 0 }, uTintH: { value: 1 }, uRelief: { value: 1 } };
  // round 10: the course picture is about 15 cm a pixel, which blurs at your feet; round the ball it is painted again at NEAR.half * 200 / NEAR.px cm
  const SHADOWS = { on: true };   // round 26: the structures' painted shadows (a switch for tests)
  const NEAR = { x: 1e9, z: 0, half: 20, px: 1024, cv: document.createElement('canvas'), rect: { value: new THREE.Vector4(1e9, 0, 1, 0) }, map: { value: null } };
  NEAR.cv.width = NEAR.cv.height = NEAR.px;
  function paintNear(x, z) {
    if (!world.near || Math.hypot(x - NEAR.x, z - NEAR.z) < 3) return;
    pBeg('paintNear'); NEAR.x = x; NEAR.z = z; world.near(NEAR);
    if (!NEAR.map.value) { const t = new THREE.CanvasTexture(NEAR.cv); t.flipY = false; t.anisotropy = Math.min(4, maxAniso); NEAR.map.value = t; }
    NEAR.map.value.needsUpdate = true; NEAR.rect.value.set(x - NEAR.half, z - NEAR.half, 1 / (2 * NEAR.half), 1);
    if (renderer.initTexture) renderer.initTexture(NEAR.map.value);   // round 19: up now (the same frame, or before the flyover), not when first in view
    pEnd('paintNear');
  }
  function addDetail(mat, amt, tint) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.detailMap = { value: detailTex }; sh.uniforms.uTime = shaderTime; sh.uniforms.nearMap = NEAR.map; sh.uniforms.uNear = NEAR.rect;
      if (tint) Object.assign(sh.uniforms, greenTint);
      sh.vertexShader = 'varying vec3 vWPos;\n' + (tint ? 'attribute float tintW;\nvarying float vTintW;\n' : '') + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;' + (tint ? '\n  vTintW = tintW;' : ''));
      sh.fragmentShader = 'uniform sampler2D detailMap;\nuniform sampler2D nearMap;\nuniform vec4 uNear;\nuniform float uTime;\nvarying vec3 vWPos;\n' + (tint ? 'uniform float uPinY;\nuniform float uTintA;\nuniform float uTintH;\nuniform float uRelief;\nvarying float vTintW;\n' : '') + sh.fragmentShader.replace('#include <map_fragment>', [
        '#include <map_fragment>',
        // round 19: the sharp picture by the ball is read only inside its square (outside, its weight was 0: same picture)
        '  vec2 nu = (vWPos.xz - uNear.xy) * uNear.z; vec2 ne = min(nu, 1.0 - nu);',
        '  if (min(ne.x, ne.y) > 0.0) { vec3 nc = texture2D(nearMap, nu).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, nc, uNear.w * smoothstep(0.0, 0.12, min(ne.x, ne.y))); }',
        // round 9: clean, matte turf: no grain, only soft cloud shadows drifting over the course
        '  float cs = texture2D(detailMap, vWPos.xz * 0.0011 + vec2(uTime * 0.0012, uTime * 0.0007)).g;',
        '  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.88, 0.90, 0.94), smoothstep(0.56, 0.82, cs));',
        // GLSL ES 1.0 has no tanh
        // round 5: the green mesh is drawn with its relief exaggerated; the tint works from the physical height
        tint ? '  float tz = clamp((vWPos.y - uPinY) / (1.0 + (uRelief - 1.0) * vTintW) / uTintH, -8.0, 8.0); float te = exp(2.0 * tz);\n  diffuseColor.rgb *= 1.0 + uTintA * vTintW * (te - 1.0) / (te + 1.0);' : '',
      ].join('\n'));
    };
    mat.customProgramCacheKey = () => 'detail' + amt + (tint ? 't' : '');
  }
  // gentle wind sway for foliage (template space, so it scales with each instance)
  function addSway(mat, base, amp) {
    mat.userData.sway = [base, amp];   // round 19: cullInst pads each tree's sphere by the most this can move it
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = shaderTime; sh.uniforms.uSway = swayAmt;
      sh.vertexShader = 'uniform float uTime;\nuniform float uSway;\n' + sh.vertexShader.replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        '  #ifdef USE_INSTANCING',
        '  vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);',
        '  #else',
        '  vec2 ip = vec2(0.0);',
        '  #endif',
        '  float swH = max(transformed.y + ' + base.toFixed(2) + ', 0.0);',
        '  float swP = uTime * 1.3 + ip.x * 0.19 + ip.y * 0.23;',
        '  transformed.x += (sin(swP) + 0.35 * sin(swP * 2.7)) * uSway * swH * ' + amp.toFixed(4) + ';',
        '  transformed.z += cos(swP * 0.8) * uSway * swH * ' + (amp * 0.6).toFixed(4) + ';',
      ].join('\n'));
    };
    { const f0 = mat.onBeforeCompile; mat.onBeforeCompile = (sh) => { f0(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', '  gl_FragColor.rgb += diffuseColor.rgb * vec3(0.38, 0.36, 0.22);\n#include <fog_fragment>'); }; }
    mat.customProgramCacheKey = () => 'sway' + base + '_' + amp;
  }

  /* ---- materials ---- */
  const matTerrain = new THREE.MeshLambertMaterial({ color: 0xffffff }); addDetail(matTerrain, 0.08);   // round 9: 0.3 -> 0.08
  const matGreen = new THREE.MeshLambertMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }); addDetail(matGreen, 0, true);
  const matBack = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const matPeak = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, emissive: 0x1c262c });
  const matFar = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });   // round 10: the distant tree line
  const matInst = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const matLeaf = new THREE.MeshLambertMaterial({ vertexColors: true }); addSway(matLeaf, 1.0, 0.016);
  const matPine = new THREE.MeshLambertMaterial({ vertexColors: true }); addSway(matPine, 0.0, 0.026);
  const matShrub = new THREE.MeshLambertMaterial({ vertexColors: true }); addSway(matShrub, 0.7, 0.02);
  const matPalm = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); addSway(matPalm, 0.6, 0.03);   // round 18: fronds are single sheets
  const matWood = new THREE.MeshLambertMaterial({ vertexColors: true });
  // slope grid (round 5): ribbons a fixed number of CSS px wide, built from segment ends (position, other end, side)
  const matGrid = new THREE.ShaderMaterial({
    uniforms: { uRes: { value: new THREE.Vector2(1, 1) }, uW: { value: 1.5 }, uColor: { value: new THREE.Color(PALETTE.cream) }, uA: { value: 0.35 } },
    vertexShader: 'uniform vec2 uRes; uniform float uW; attribute vec3 other; attribute float side;\n' +
      'void main() { vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vec4 b = projectionMatrix * modelViewMatrix * vec4(other, 1.0);\n' +
      '  vec2 d = (b.xy / b.w - a.xy / a.w) * uRes; float l = length(d); d = l > 1e-6 ? d / l : vec2(1.0, 0.0);\n' +
      '  a.xy += vec2(-d.y, d.x) * side * uW / uRes * a.w; gl_Position = a; }',
    fragmentShader: 'uniform vec3 uColor; uniform float uA; void main() { gl_FragColor = vec4(uColor, uA); }',
    transparent: true, depthWrite: false });
  const matCupWall = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.BackSide });
  const matCupBottom = new THREE.MeshLambertMaterial({ color: 0x2b2017 });
  // depth-only lid at the cup: drawn after the cup and ball, before the green, so the green cannot paint over the hole
  const matCupMask = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 });
  const matDivot = new THREE.MeshLambertMaterial({ color: 0x6b5236 });   // round 13.1: the lifted turf's soil side (the scar itself is matDivotV)
  const matWater = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      shallow: { value: new THREE.Color(0x4a95c9) }, deep: { value: new THREE.Color(0x1f5b86) }, skyc: { value: new THREE.Color(0xd8e8f0) },
      sunDir: { value: new V3(0, 1, 0) }, time: { value: 0 }, noiseMap: { value: null },
    }]),
    vertexShader: [
      'varying vec3 vW;',
      '#include <fog_pars_vertex>',
      'void main() {',
      '  vec4 w = modelMatrix * vec4(position, 1.0);',
      '  vW = w.xyz;',
      '  vec4 mvPosition = viewMatrix * w;',
      '  gl_Position = projectionMatrix * mvPosition;',
      '  #include <fog_vertex>',
      '}',
    ].join('\n'),
    fragmentShader: [
      'uniform vec3 shallow; uniform vec3 deep; uniform vec3 skyc; uniform vec3 sunDir; uniform float time; uniform sampler2D noiseMap;',
      'varying vec3 vW;',
      '#include <fog_pars_fragment>',
      'void main() {',
      '  vec3 V = normalize(cameraPosition - vW);',
      '  float n1 = texture2D(noiseMap, vW.xz * 0.045 + vec2(time * 0.012, time * 0.008)).g;',
      '  float n2 = texture2D(noiseMap, vW.xz * 0.11 + vec2(-time * 0.016, time * 0.011)).g;',
      '  float n3 = texture2D(noiseMap, vW.xz * 0.55 + vec2(time * 0.03, -time * 0.02)).b;',
      '  vec3 N = normalize(vec3((n1 + n2 - 1.0) * 0.2 + (n3 - 0.5) * 0.08, 1.0, (n2 - n1) * 0.2 + (n3 - 0.5) * 0.08));',
      '  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);',
      '  vec3 col = mix(deep, shallow, 0.45 + 0.4 * n1);',
      '  col = mix(col, skyc, clamp(0.06 + fres * 0.6, 0.0, 0.6));',
      '  vec3 H = normalize(sunDir + V);',
      '  col += vec3(1.0, 0.97, 0.88) * pow(max(dot(N, H), 0.0), 260.0) * 1.5;',
      '  float gl2 = texture2D(noiseMap, vW.xz * 1.9 + vec2(time * 0.05, time * 0.04)).r * texture2D(noiseMap, vW.zx * 1.3 - vec2(time * 0.04, 0.0)).r;',
      '  col += vec3(1.0, 0.98, 0.9) * smoothstep(0.66, 0.8, gl2) * (0.08 + 0.6 * pow(max(dot(N, H), 0.0), 24.0)) * (1.0 - smoothstep(20.0, 140.0, length(cameraPosition - vW)));',   // round 9
      '  gl_FragColor = vec4(col, 1.0);',
      '  #include <fog_fragment>',
      '}',
    ].join('\n'),
    fog: true,
  });
  // round 19: the water keeps its 16x filtering (its glints read the noise at a grazing angle), on its own copy of the noise
  { const wt = new THREE.CanvasTexture(NOISE.rgb); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.anisotropy = maxAniso; matWater.uniforms.noiseMap.value = wt; }
  skyMat.uniforms.noiseMap.value = detailTex;
  matWater.uniforms.time = shaderTime;

  /* ---- low-poly templates (built once) ---- */
  const SHARED = new Set();
  function mergeGeos(list) {
    const gs = list.map((g) => (g.index ? g.toNonIndexed() : g));
    let n = 0; for (const g of gs) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3); let o = 0;
    for (const g of gs) { pos.set(g.attributes.position.array, o * 3); o += g.attributes.position.count; }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.computeVertexNormals();
    return out;
  }
  // flat per-face color (grayscale or rgb) so instance tint multiplies it
  function shadeFaces(geo, fn) {
    const p = geo.attributes.position.array, col = new Float32Array(p.length);
    for (let f = 0; f < p.length / 9; f++) {
      const o = f * 9;
      const ax = p[o + 3] - p[o], ay = p[o + 4] - p[o + 1], az = p[o + 5] - p[o + 2];
      const bx = p[o + 6] - p[o], by = p[o + 7] - p[o + 1], bz = p[o + 8] - p[o + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      const v = fn((p[o] + p[o + 3] + p[o + 6]) / 3, (p[o + 1] + p[o + 4] + p[o + 7]) / 3, (p[o + 2] + p[o + 5] + p[o + 8]) / 3, nx, ny, nz, f);
      const r = typeof v === 'number' ? v : v[0], g = typeof v === 'number' ? v : v[1], b = typeof v === 'number' ? v : v[2];
      for (let k = 0; k < 3; k++) { col[o + k * 3] = r; col[o + k * 3 + 1] = g; col[o + k * 3 + 2] = b; }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    SHARED.add(geo);
    return geo;
  }
  function tplCanopy(seed, nb, squash) {
    const r = E.mulberry32(seed), parts = [];
    for (let i = 0; i < nb; i++) {
      const g = new THREE.IcosahedronGeometry(1, 1);
      const rad = i === 0 ? 0.7 : 0.4 + r() * 0.28;
      const a = r() * 6.283, el = -0.25 + r() * 0.9, d = i === 0 ? 0 : 0.38 + r() * 0.24;
      g.scale(rad, rad * (0.82 + r() * 0.2), rad);
      g.translate(Math.cos(a) * Math.cos(el) * d, Math.sin(el) * d * 0.75 - 0.05, Math.sin(a) * Math.cos(el) * d);
      parts.push(g);
    }
    const m = mergeGeos(parts);
    if (squash) { m.scale(1, squash, 1); m.computeVertexNormals(); }
    return shadeFaces(m, (x, y, z, nx, ny, nz, f) => {
      const ao = 0.66 + 0.42 * E.smoothstep(-0.9, 0.8, y);
      const rim = 0.8 + 0.2 * Math.min(1, Math.hypot(x, y, z));
      return ao * rim * (0.89 + 0.2 * hash2(f * 1.7, seed));
    });
  }
  // round 10: tiers of drooping boughs with a zigzag hem, light on top and deep underneath
  function tplPine(seed) {
    const r = E.mulberry32(seed), T = [], tiers = 5, N = 12;
    for (let i = 0; i < tiers; i++) {
      const t0 = i / tiers, R = (1 - t0 * 0.8) * 0.98, y0 = t0 * 0.76, y1 = y0 + 0.36 - t0 * 0.08 + (i === tiers - 1 ? 0.04 : 0), ph = r() * 3, tip = [(r() - 0.5) * 0.06, y1, (r() - 0.5) * 0.06], P = [];
      for (let k = 0; k < N; k++) { const a = ph + k / N * 6.2832, o = k & 1, q = R * (o ? 0.7 : 1) * (0.92 + r() * 0.16); P.push([Math.cos(a) * q, y0 + (o ? 0.055 : -0.015) + r() * 0.012, Math.sin(a) * q]); }
      for (let k = 0; k < N; k++) { const a = P[k], b = P[(k + 1) % N]; T.push(...b, ...a, ...tip, ...a, ...b, 0, y0 + 0.1, 0); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(T), 3)); g.computeVertexNormals();
    return shadeFaces(g, (x, y, z, nx, ny, nz, f) => (ny < 0 ? 0.5 : 0.78 + 0.26 * y) * (0.9 + 0.2 * hash2(f, seed)));
  }
  function tplTrunk() {
    return shadeFaces(mergeGeos([new THREE.CylinderGeometry(0.6, 1, 1, 7, 1, true).translate(0, 0.5, 0)]), (x, y, z, nx, ny, nz, f) => (0.55 + 0.45 * y) * (0.9 + 0.2 * hash2(f, 3)));
  }
  function tplCactus() {
    const cap = (r, x, y) => new THREE.SphereGeometry(r, 10, 4, 0, 6.283, 0, Math.PI / 2).translate(x, y, 0);
    const parts = [
      new THREE.CylinderGeometry(0.38, 0.42, 3.9, 10).translate(0, 1.95, 0), cap(0.38, 0, 3.9),
      new THREE.CylinderGeometry(0.24, 0.24, 0.62, 8).rotateZ(Math.PI / 2).translate(0.6, 1.6, 0),
      new THREE.CylinderGeometry(0.24, 0.26, 1.3, 8).translate(0.88, 2.2, 0), cap(0.24, 0.88, 2.85),
      new THREE.CylinderGeometry(0.22, 0.22, 0.52, 8).rotateZ(Math.PI / 2).translate(-0.56, 2.3, 0),
      new THREE.CylinderGeometry(0.22, 0.24, 0.95, 8).translate(-0.8, 2.75, 0), cap(0.22, -0.8, 3.22),
    ];
    return shadeFaces(mergeGeos(parts), (x, y, z, nx, ny, nz, f) => (0.6 + 0.1 * y) * (f & 1 ? 0.9 : 1.04));
  }
  function tplRock(seed) {
    const g = new THREE.DodecahedronGeometry(1, 0), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), y = p.getY(k), z = p.getZ(k), j = 0.82 + 0.36 * hash2(x * 3.1 + seed, y * 2.7 + z * 1.3);
      p.setXYZ(k, x * j, y * j * 0.62, z * j * 0.85);
    }
    g.computeVertexNormals();
    return shadeFaces(g, (x, y, z, nx, ny, nz, f) => 0.62 + 0.38 * Math.max(0, ny) + 0.06 * hash2(f, seed));
  }
  const TPL = {
    canopy: [0, 1, 2, 3, 4].map((i) => tplCanopy(101 + i * 17, 4 + (i % 3))),
    pine: [0, 1].map((i) => tplPine(301 + i * 7)),
    shrub: [0, 1].map((i) => tplCanopy(501 + i * 13, 4, 0.66)),
    trunk: tplTrunk(), cactus: tplCactus(), rock: [0, 1].map((i) => tplRock(701 + i * 5)),
  };
  const GEO = { stake: new THREE.BoxGeometry(0.1, 1.0, 0.1).translate(0, 0.5, 0), ropePost: new THREE.CylinderGeometry(0.022, 0.03, 0.95, 6).translate(0, 0.475, 0),   // round 20: the gallery rope's posts (ROPE.post tall)
     chair: (() => {   // round 17.1: a folding chair (seat toward +z)
    const L = [new THREE.BoxGeometry(0.46, 0.035, 0.4).translate(0, 0.43, 0.08), new THREE.BoxGeometry(0.46, 0.34, 0.03).rotateX(-0.16).translate(0, 0.66, -0.13)];
    for (const x of [-0.21, 0.21]) { L.push(new THREE.BoxGeometry(0.025, 0.62, 0.025).rotateX(0.55).translate(x, 0.27, 0.06)); L.push(new THREE.BoxGeometry(0.025, 0.62, 0.025).rotateX(-0.55).translate(x, 0.27, 0.06)); }
    const g = mergeGeos(L); return g; })() };   // round 17: the gallery ropes' stakes
  SHARED.add(GEO.stake);
  const dotTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.arc(16, 16, 13, 0, Math.PI * 2); g.fill();
    return new THREE.CanvasTexture(c);
  })();

  /* ---- plants: engine trees (they have collision) plus framing tree lines, shrubs and rocks ---- */
  function makePlants(hole, th) {
    const P = [], SH = [];
    const rnd = E.mulberry32(hole.cfg.seed ^ 0x3c3c);
    const pick = (arr) => arr[Math.floor(rnd() * arr.length) % arr.length];
    const canopyTree = (x, z, y, cy, cr, tr, ry, colors) => {
      P.push({ g: 'trunk', x, y: y - 0.3, z, ry, sx: tr, sy: cy - cr * 0.3 + 0.3, sz: tr, c: th.trunk, v: 0.12 });
      P.push({ g: 'canopy' + Math.floor(rnd() * 5), x, y: y + cy, z, ry, sx: cr, sy: cr * (0.85 + rnd() * 0.15), sz: cr, c: pick(colors), v: 0.12 });
      SH.push({ x, z, h: cy, r: cr * 0.95, e: cr * 0.9, t: tr });
    };
    const pineTree = (x, z, y, trunkH, ch, cr, tr, ry) => {
      P.push({ g: 'trunk', x, y: y - 0.3, z, ry, sx: tr, sy: trunkH + ch * 0.3, sz: tr, c: th.trunk, v: 0.12 });
      P.push({ g: 'pine' + Math.floor(rnd() * 2), x, y: y + trunkH * 0.75, z, ry, sx: cr, sy: ch, sz: cr, c: pick(th.pine), v: 0.1 });
      SH.push({ x, z, h: trunkH + ch * 0.35, r: cr * 0.7, e: ch * 0.45, t: tr });
    };
    const shrub = (x, z, y, cr, ry, colors) => {
      P.push({ g: 'shrub' + Math.floor(rnd() * 2), x, y: y + cr * 0.12, z, ry, sx: cr, sy: cr * 0.95, sz: cr, c: pick(colors), v: 0.12 });
      SH.push({ x, z, h: cr * 0.45, r: cr * 0.9, e: cr * 0.45, t: 0 });
    };
    const cactus = (x, z, y, sc, ry) => {
      P.push({ g: 'cactus', x, y: y - 0.15, z, ry, sx: sc, sy: sc, sz: sc, c: pick(th.cactus), v: 0.1 });
      SH.push({ x, z, h: 2.0 * sc, r: 0.6 * sc, e: 2 * sc, t: 0 });
    };
    const rock = (x, z, y, s, ry) => {
      P.push({ g: 'rock' + Math.floor(rnd() * 2), x, y: y - s * 0.22, z, ry, sx: s, sy: s, sz: s, c: pick(th.rock), v: 0.1 });
      SH.push({ x, z, h: s * 0.2, r: s * 0.95, e: s * 0.2, t: 0 });
    };
    const S18 = hole.real ? sceneryOf(hole) : null;
    for (const t of hole.trees) {
      const ry = t.rnd * 6.283;
      if (t.kit) { kitTree(P, SH, t, th, S18, rnd); continue; }   // round 18: the tree's species (its kit)
      if (t.kind === 'round') canopyTree(t.x, t.z, t.y, t.cy, t.cr, t.trunkR, ry, th.leaves);
      else if (t.kind === 'pine') pineTree(t.x, t.z, t.y, t.trunkH, t.ch, t.cr, t.trunkR, ry);
      else if (t.kind === 'shrub') shrub(t.x, t.z, t.y, t.cr, ry, rnd() < 0.3 && th.flower.length ? th.flower : th.shrub);
      else if (t.kind === 'cactus') cactus(t.x, t.z, t.y, t.trunkH / 4.2, ry);
    }
    if (hole.real) return { list: P, shadows: SH };   // round 8: the surveyed trees are the whole picture
    // framing tree lines beyond the out-of-bounds stakes
    const style = th.style, L = hole.len;
    const ok = (x, z) => !hole.pondAt(x, z) && hole.footQ(x, z) > 2.6 && x * x + z * z > 28 * 28;
    const frame = (x, z) => {
      if (!ok(x, z)) return;
      const y = hole.height(x, z), ry = rnd() * 6.283, q = rnd();
      if (style === 'park') {
        if (q < 0.32) pineTree(x, z, y, 2 + rnd() * 1.5, 9 + rnd() * 5, 2.6 + rnd() * 1, 0.32, ry);
        else canopyTree(x, z, y, 5.5 + rnd() * 2.5, 3.4 + rnd() * 1.6, 0.4, ry, th.leaves);
      } else if (style === 'forest') {
        if (q < 0.45) pineTree(x, z, y, 2.2 + rnd() * 1.5, 11 + rnd() * 6, 2.8 + rnd() * 1.1, 0.34, ry);
        else canopyTree(x, z, y, 6 + rnd() * 2.5, 3.6 + rnd() * 1.6, 0.42, ry, th.leaves);
      } else if (style === 'links') {
        if (q < 0.07) canopyTree(x, z, y, 3.2, 2.6 + rnd(), 0.3, ry, th.leaves);
        else shrub(x, z, y, 1.3 + rnd() * 1.6, ry, rnd() < 0.3 ? th.flower : th.shrub);
      } else {
        if (q < 0.42) cactus(x, z, y, 0.8 + rnd() * 0.6, ry);
        else if (q < 0.75) shrub(x, z, y, 0.8 + rnd() * 0.9, ry, th.shrub);
        else rock(x, z, y, 1.2 + rnd() * 2.6, ry);
      }
    };
    const rows = style === 'forest' ? 3 : style === 'desert' ? 1 : 2;
    const step = style === 'desert' ? 10 : style === 'links' ? 6 : 5.5;
    for (const side of [-1, 1]) for (let s = -60; s < L + 64; s += step * (0.75 + rnd() * 0.5)) {
      for (let r = 0; r < rows; r++) {
        if (style === 'desert' && rnd() < 0.4) continue;
        const p = centerPt(hole, s), off = side * (hole.obDist + 6 + r * 8.5 + rnd() * 5);
        frame(p.x + p.nx * off + (rnd() - 0.5) * 3, p.z + p.nz * off + (rnd() - 0.5) * 3);
      }
    }
    for (let s = L + 54; s < L + 66; s += 7) for (let o = -hole.obDist - 20; o <= hole.obDist + 20; o += step * (0.8 + rnd() * 0.4)) {
      const p = centerPt(hole, s); frame(p.x + p.nx * o, p.z + p.nz * o);
    }
    for (let s = -64; s < -52; s += 7) for (let o = -hole.obDist; o <= hole.obDist; o += step * 1.4) {
      const p = centerPt(hole, s); frame(p.x + p.nx * o, p.z + p.nz * o);
    }
    // rocks scattered in the rough on the rugged courses
    const nRocks = style === 'desert' ? 46 : style === 'links' ? 16 : 6;
    for (let i = 0; i < nRocks; i++) {
      const s = rnd() * L, p = centerPt(hole, s), side = rnd() < 0.5 ? -1 : 1;
      const off = side * (Math.max(hole.fwHalf(s), hole.W * 0.6) + 8 + rnd() * (hole.obDist - hole.W * 0.6));
      const x = p.x + p.nx * off, z = p.z + p.nz * off;
      if (!ok(x, z)) continue;
      let bad = false; for (const b of hole.bunkers) if (hole.ellQ(b, x, z) < 1.5) { bad = true; break; }
      if (bad) continue;
      rock(x, z, hole.height(x, z), 0.35 + rnd() * (style === 'desert' ? 1.4 : 0.8), rnd() * 6.283);
    }
    return { list: P, shadows: SH };
  }

  /* ---- round 19: frustum culling for the big static layers ----
     three.js culls a whole mesh by one bounding sphere, and instanced meshes not at all (they had frustumCulled off), so every
     frame drew every tree of the hole, the far and back trees all round the course, the whole hole's ground and the whole course
     mesh, also behind the camera: at a tee only 25-35% of the triangles drawn were in view, at a putt about 12%. Two ways round
     it, both drawing exactly the same picture:
     - cullInst(m): each frame the camera moved, the instances whose bounding sphere is in view are packed to the front of the
       instance buffers and only they are drawn (one draw call as before). For layers whose instances never change after the build.
     - cullTiles(geo, mat, tiles): a big static mesh drawn as square tiles that share its buffers (one index, sorted by tile, and
       a draw range each), each with its own bounding sphere, so three skips the tiles out of view.
     CULL.on = false (tests) builds and draws as round 18 did. */
  const CULL = { on: true, list: [], cam: new Float32Array(32), fr: new THREE.Frustum(), pm: new THREE.Matrix4(), moved: true, inst: 0, drawn: 0 };
  function cullInst(m, pad) {
    if (!CULL.on || !m.count) return m;
    const geo = m.geometry; if (!geo.boundingSphere) geo.computeBoundingSphere();
    const n = m.count, src = m.instanceMatrix.array.slice(0, n * 16), col = m.instanceColor ? m.instanceColor.array.slice(0, n * 3) : null;
    // the wind's sway (addSway) moves a vertex at template height y by up to 1.35 x uSway x (y + base) x amp, uSway up to ~2.5
    const sw = m.material.userData.sway, bs = geo.boundingSphere, swPad = sw ? 1.35 * 2.5 * (bs.center.y + bs.radius + sw[0]) * sw[1] * 1.6 : 0;
    CULL.list.push({ m, n, src, col, pad: pad || 0, swPad, c: null, r: null, vis: new Uint8Array(n).fill(1) });
    m.frustumCulled = false; CULL.moved = true;
    return m;
  }
  // the sphere of each instance in world space: the template's sphere through the instance and the mesh's world matrix
  const _cv = new THREE.Vector3(), _cm = new THREE.Matrix4();
  function cullPrep(e) {
    const m = e.m, bs = m.geometry.boundingSphere, n = e.n, A = e.src; m.updateWorldMatrix(true, false);
    e.c = new Float32Array(n * 3); e.r = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      _cm.fromArray(A, i * 16).premultiply(m.matrixWorld);
      _cv.copy(bs.center).applyMatrix4(_cm); e.c[i * 3] = _cv.x; e.c[i * 3 + 1] = _cv.y; e.c[i * 3 + 2] = _cv.z;
      e.r[i] = (bs.radius * 1.02 + e.swPad) * _cm.getMaxScaleOnAxis() + e.pad;
    }
  }
  function cullFrame() {
    if (!CULL.on) return;
    camera.updateMatrixWorld();
    const K = CULL.cam, a = camera.matrixWorld.elements, b = camera.projectionMatrix.elements;
    let same = !CULL.moved; CULL.moved = false;
    for (let i = 0; i < 16; i++) { if (K[i] !== a[i] || K[16 + i] !== b[i]) same = false; K[i] = a[i]; K[16 + i] = b[i]; }
    cullNear();
    cullPack(same);
  }
  // round 17's near patrons (up to 64 by the camera): one sphere round them, every frame (walkers move them)
  function cullNear() {
    const nr = CR.near;
    if (nr && nr.count) {
      const A = nr.instanceMatrix.array; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let i = 0; i < nr.count; i++) { const x = A[i * 16 + 12], y = A[i * 16 + 13], z = A[i * 16 + 14]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      const g = nr.geometry, sp = g.boundingSphere || (g.boundingSphere = new THREE.Sphere());
      sp.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); sp.radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 3;
      nr.frustumCulled = true;
    }
  }
  // the instanced layers, packed when the camera moved (split from cullFrame: smaller functions stay optimized, no garbage)
  function cullPack(same) {
    if (same) return;
    CULL.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); CULL.fr.setFromProjectionMatrix(CULL.pm);
    const P = CULL.fr.planes; let tot = 0, drawn = 0;
    for (let j = 0; j < 6; j++) CROWD_U.uPl.value[j].set(P[j].normal.x, P[j].normal.y, P[j].normal.z, P[j].constant);   // the patrons' own test (patronShader)
    CROWD_U.uPlOn.value = 1;
    for (let li = 0; li < CULL.list.length; li++) {
      const e = CULL.list[li]; if (!e.c) cullPrep(e);
      const m = e.m, C = e.c, R = e.r, S = e.src, D = m.instanceMatrix.array, SC = e.col, DC = SC ? m.instanceColor.array : null;
      // which are in view; nothing to pack or send when that set is the one already drawn
      const V = e.vis; let k = 0, ch = false;
      for (let i = 0; i < e.n; i++) {
        const x = C[i * 3], y = C[i * 3 + 1], z = C[i * 3 + 2], r = -R[i]; let inV = 1;
        for (let j = 0; j < 6; j++) { const q = P[j], nn = q.normal; if (nn.x * x + nn.y * y + nn.z * z + q.constant < r) { inV = 0; break; } }
        if (V[i] !== inV) { V[i] = inV; ch = true; }
        k += inV;
      }
      tot += e.n; drawn += k;
      if (!ch) continue;
      k = 0;
      for (let i = 0; i < e.n; i++) {
        if (!V[i]) continue;
        for (let t = 0; t < 16; t++) D[k * 16 + t] = S[i * 16 + t];
        if (SC) { DC[k * 3] = SC[i * 3]; DC[k * 3 + 1] = SC[i * 3 + 1]; DC[k * 3 + 2] = SC[i * 3 + 2]; }
        k++;
      }
      // the packed part only goes up (r128: updateRange, reset after the upload)
      {
        const im = m.instanceMatrix; im.updateRange.offset = 0; im.updateRange.count = k * 16; im.needsUpdate = true;
        if (SC) { const ic = m.instanceColor; ic.updateRange.offset = 0; ic.updateRange.count = k * 3; ic.needsUpdate = true; }
      }
      m.count = k; m.layers.mask = k > 0 ? 1 : 0;   // none in view: skipped by three (layers, so `visible` stays the game's and tests')
    }
    CULL.inst = tot; CULL.drawn = drawn;
  }
  // a big static indexed mesh as square tiles of `tile` metres over `box` (x / z): each triangle goes to the tile of its centre, the
  // index is re-sorted by tile, and each tile is a mesh with a draw range in it, sharing every buffer (and its bounding sphere from
  // its own triangles). Returns the tile meshes, to add in the place of one mesh
  function cullTiles(geo, mat, tile, box) {
    const ix = geo.index.array, P = geo.attributes.position.array, nt = ix.length / 3;
    const tx = Math.max(1, Math.ceil((box.maxX - box.minX) / tile)), tz = Math.max(1, Math.ceil((box.maxZ - box.minZ) / tile));
    const tOf = new Int32Array(nt), cnt = new Int32Array(tx * tz);
    for (let t = 0; t < nt; t++) {
      const a = ix[t * 3], b2 = ix[t * 3 + 1], c = ix[t * 3 + 2];
      const x = (P[a * 3] + P[b2 * 3] + P[c * 3]) / 3, z = (P[a * 3 + 2] + P[b2 * 3 + 2] + P[c * 3 + 2]) / 3;
      const i = clamp(Math.floor((x - box.minX) / tile), 0, tx - 1), j = clamp(Math.floor((z - box.minZ) / tile), 0, tz - 1);
      tOf[t] = j * tx + i; cnt[j * tx + i]++;
    }
    const start = new Int32Array(tx * tz + 1); for (let k = 0; k < tx * tz; k++) start[k + 1] = start[k] + cnt[k];
    const out = new (ix instanceof Uint32Array || P.length / 3 > 65535 ? Uint32Array : Uint16Array)(ix.length), fill = start.slice(0, tx * tz);
    const lo = [], hi = [];
    for (let k = 0; k < tx * tz; k++) { lo.push(new THREE.Vector3(1e9, 1e9, 1e9)); hi.push(new THREE.Vector3(-1e9, -1e9, -1e9)); }
    for (let t = 0; t < nt; t++) {
      const k = tOf[t], o = fill[k]++ * 3;
      for (let q = 0; q < 3; q++) { const v = ix[t * 3 + q]; out[o + q] = v; const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], L = lo[k], H = hi[k]; if (x < L.x) L.x = x; if (y < L.y) L.y = y; if (z < L.z) L.z = z; if (x > H.x) H.x = x; if (y > H.y) H.y = y; if (z > H.z) H.z = z; }
    }
    geo.setIndex(new THREE.BufferAttribute(out, 1));
    const meshes = [];
    for (let k = 0; k < tx * tz; k++) {
      if (!cnt[k]) continue;
      const g = new THREE.BufferGeometry();
      for (const a in geo.attributes) g.setAttribute(a, geo.attributes[a]);
      g.setIndex(geo.index); g.setDrawRange(start[k] * 3, cnt[k] * 3);
      const bb = new THREE.Box3(lo[k], hi[k]); g.boundingBox = bb; g.boundingSphere = bb.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(g, mat); m.frustumCulled = true; meshes.push(m);
    }
    return meshes;
  }

  const _vq = new THREE.Quaternion(), _vUp = new THREE.Vector3(0, 1, 0), _vD = new THREE.Vector3();
  function buildVegetation(P, group) {
    const by = {};
    for (const p of P) (by[p.g] = by[p.g] || []).push(p);
    for (const k in by) {
      const arr = by[k];
      let geo, mat;
      if (k === 'trunk') { geo = TPL.trunk; mat = matWood; }
      else if (k.startsWith('canopy')) { geo = TPL.canopy[+k.slice(6)]; mat = matLeaf; }
      else if (k.startsWith('pine')) { geo = TPL.pine[+k.slice(4)]; mat = matPine; }
      else if (k.startsWith('shrub')) { geo = TPL.shrub[+k.slice(5)]; mat = matShrub; }
      else if (k[0] === 'K') { const [kit, vi] = k.slice(1).split('|'); geo = (KIT_TPL[kit] || TPL.canopy)[+vi]; mat = PINEKITS[kit] ? matPine : kit === 'gorse' || kit === 'shrub' ? matShrub : PALMS[kit] ? matPalm : matLeaf; }   // round 18
      else if (k === 'Xbloom') { geo = KIT_EXTRA.bloom; mat = matLeaf; }
      else if (k === 'Xmoss') { geo = KIT_EXTRA.moss; mat = matLeaf; }
      else if (k === 'trunkPalm') { geo = KIT_EXTRA.trunkPalm; mat = matWood; }
      else if (k === 'cactus') { geo = TPL.cactus; mat = matWood; }
      else { geo = TPL.rock[+k.slice(4)]; mat = matWood; }
      const m = new THREE.InstancedMesh(geo, mat, arr.length);
      m.frustumCulled = false;
      arr.forEach((p, i) => {
        _obj.position.set(p.x, p.y, p.z); _obj.rotation.set(0, p.ry, 0); _obj.scale.set(p.sx, p.sy, p.sz);
        if (p.tx || p.tz) { _vq.setFromUnitVectors(_vUp, _vD.set(p.tx, Math.sqrt(Math.max(0.2, 1 - p.tx * p.tx - p.tz * p.tz)), p.tz)); _obj.quaternion.premultiply(_vq); }   // round 18: a leaning trunk
        _obj.updateMatrix();
        m.setMatrixAt(i, _obj.matrix);
        tmpC.setHex(p.c).multiplyScalar(1 - p.v + Math.random() * p.v * 2);
        m.setColorAt(i, tmpC);
      });
      m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
      group.add(cullInst(m));   // round 19
    }
  }

  /* ---- the course itself, painted at high resolution so every edge is crisp ---- */
  function roundRectPath(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  // round 8: the same layers for a real hole, from its surveyed outlines
  const polyPath = (L) => { const q = new Path2D(); for (const P of L) { const a = P.p; q.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) q.lineTo(a[i], a[i + 1]); q.closePath(); } return q; };
  // round 13.1: the same with every ring turned the same way round, so a nonzero fill or clip is the union of the rings even where they overlap
  const polyPathU = (L) => {
    const q = new Path2D();
    for (const P of L) {
      const a = P.p, n = a.length; let ar = 0; for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; ar += a[i] * a[j + 1] - a[j] * a[i + 1]; }
      if (ar >= 0) { q.moveTo(a[0], a[1]); for (let i = 2; i < n; i += 2) q.lineTo(a[i], a[i + 1]); }
      else { q.moveTo(a[n - 2], a[n - 1]); for (let i = n - 4; i >= 0; i -= 2) q.lineTo(a[i], a[i + 1]); }
      q.closePath();
    }
    return q;
  };
  // round 16.2: the green's turf, shared by both painters. A crosscut mowing pattern (two sets of mower-width bands at right angles,
  // turned 45 deg to the line of play, so it reads as soft diamonds), the clean-up pass (a darker band round the inside of the edge,
  // where the mower turns), and a two-tone collar (the step cut: a lighter inner ring against the green). `gp` is the green's outline
  // (Path2D), `ang` the line of play into the green (rad, world x/z), R a radius that covers the green. FEEL.green.mow
  function greenTurf(g, gp, gx, gz, R, ang, th, fringeW) {
    const M = FEEL.green.mow, lift = (hex, k) => { const m = (c, t) => (c + (t - c) * k) | 0; return 'rgb(' + m((hex >> 16) & 255, 246) + ',' + m((hex >> 8) & 255, 244) + ',' + m(hex & 255, 214) + ')'; };   // toward a warm white
    g.lineJoin = 'round';
    g.lineWidth = fringeW * 2 + 1.6; g.strokeStyle = 'rgba(25,55,15,0.2)'; g.stroke(gp);           // the collar's soft outer shade
    g.lineWidth = fringeW * 2; g.strokeStyle = css(th.fringe); g.stroke(gp);
    g.lineWidth = fringeW * M.collarIn * 2; g.strokeStyle = lift(th.fringe, M.collarLift); g.stroke(gp);   // the step cut
    g.fillStyle = css(th.green); g.fill(gp);
    g.save(); g.clip(gp); g.translate(gx, gz); g.rotate(ang + Math.PI / 4);
    const w = M.band, Rg = R + 2;
    g.fillStyle = rgba(th.green2, M.a1); for (let v = -Rg; v < Rg; v += 2 * w) g.fillRect(-Rg, v, 2 * Rg, w);
    g.fillStyle = rgba(th.green2, M.a2); for (let u = -Rg; u < Rg; u += 2 * w) g.fillRect(u, -Rg, w, 2 * Rg);
    g.restore();
    g.save(); g.clip(gp); g.lineWidth = M.cleanW * 2; g.strokeStyle = rgba(th.green2, M.cleanA); g.stroke(gp); g.restore();   // the clean-up pass
    g.lineWidth = 0.12; g.strokeStyle = 'rgba(255,255,255,0.16)'; g.stroke(gp);                    // the crisp cut where green meets collar
  }
  // the line of play into the green (rad): from the centreline 25 m short of the green to the green's centre
  function greenAng(hole) { const p = hole.pointAtS ? hole.pointAtS(Math.max(0, (hole.len || 0) - 25)) : { x: 0, z: 0 }; return Math.atan2(hole.green.z - p.z, hole.green.x - p.x); }
  function paintReal(g, hole, th, pathBand, inB, ux, uz) {
    const R = hole.real, b = hole.bounds, each = (L, f) => { for (const P of L) f(polyPath([P]), P); };
    const stroke = (q, w, c) => { g.lineWidth = w; g.strokeStyle = c; g.stroke(q); };
    const stripes = (w, a) => { g.fillStyle = a; const s1 = hole.len + 60; for (let o = -hole.obDist - 40; o < hole.obDist + 40; o += w * 2) { pathBand(-60, s1, () => o, () => o + w, 6); g.fill(); } };
    g.lineJoin = 'round';
    g.fillStyle = css(th.rough); g.fillRect(b.minX, b.minZ, b.maxX - b.minX, b.maxZ - b.minZ);
    // round 18: the native band (fescue, pine straw, scrub, heath...) from the scenery file, from `from` m off the line of play out
    const SN = sceneryOf(hole) && sceneryOf(hole).native;
    if (SN && SN.colour) { const f0 = SN.from || 40, f1 = SN.to || hole.obDist + 40; g.fillStyle = css(nativeC(sceneryOf(hole), th)); for (const sd of [-1, 1]) { pathBand(-60, hole.len + 70, () => sd * f0, () => sd * f1, 6); g.fill(); }
      if (SN.alt) { g.fillStyle = rgba(hexN(SN.alt), 0.5); for (const sd of [-1, 1]) { pathBand(-60, hole.len + 70, () => sd * (f0 + 12), () => sd * (f0 + 26), 6); g.fill(); } }
      g.strokeStyle = rgba(th.rough, 0.6); g.lineWidth = 4; for (const sd of [-1, 1]) { pathBand(-60, hole.len + 70, () => sd * f0 - 2, () => sd * f0 + 2, 6); g.fill(); } }
    g.fillStyle = css(th.straw); each(R.woods, (q) => { g.fill(q); stroke(q, 2.5, rgba(th.straw, 0.35)); });
    const water = polyPath(R.water);
    stroke(water, 3, css(th.bank)); g.fillStyle = css(th.bed); g.fill(water);
    // first cut, fairway and the mowing pattern
    // round 13.1: the fairways are painted as one surface (nonzero), as the lie works (inside any fairway piece and no island). The
    // course tools cut a fairway with an island into pieces along a straight line; painted even-odd, every place two pieces met or
    // overlapped by a few cm showed the first cut and the outline through the fairway (the straight strips and thin double lines on
    // Torrey Pines South). Edges are stroked before the fill now, so only their outer half shows; islands are cut out after
    const fw = polyPathU(R.fair), isl = polyPathU(R.fairHoles);
    g.save(); const land = polyPath(R.water); land.rect(b.minX, b.minZ, b.maxX - b.minX, b.maxZ - b.minZ); g.clip(land, 'evenodd');
    stroke(fw, 5, css(th.first)); stroke(fw, 0.35, 'rgba(25,55,15,0.18)'); g.fillStyle = css(th.fairway); g.fill(fw);
    g.save(); g.clip(fw);
    g.fillStyle = rgba(th.fairway2, 0.9); for (let s = -60, k = 0; s < hole.len + 60; s += 9, k++) if (k & 1) { pathBand(s, s + 9, () => -hole.obDist - 40, () => hole.obDist + 40, 9); g.fill(); }
    stripes(6, 'rgba(255,255,255,0.05)');
    g.restore();
    if (R.fairHoles.length) { g.save(); g.clip(isl); g.fillStyle = css(th.rough); g.fill(isl); stroke(isl, 5, css(th.first)); stroke(isl, 0.35, 'rgba(25,55,15,0.18)'); g.restore(); }
    each(R.others, (q) => { stroke(q, 3.6, css(th.fringe)); g.fillStyle = css(th.green); g.fill(q); });
    // round 13.1: other holes' tee boxes, mown like fairway, with a soft edge (they were bright tee-coloured slabs out in the rough);
    // this hole's own tee keeps the tee colour
    each(R.tees, (q, P) => { const own = P.x0 < 3 && P.x1 > -3 && P.z0 < 3 && P.z1 > -3; stroke(q, 1.2, own ? 'rgba(25,55,15,0.22)' : rgba(th.first, 0.9)); g.fillStyle = css(own ? th.tee : th.fairway); g.fill(q); });
    g.restore();
    // round 18: the cart paths, roads and ground paint (map frame), drawn in the hole's frame
    if (hole.real.frame && sceneryOf(hole) && SCN.ready && SCN.key === hole.courseKey) { const q = { x: 0, z: 0 }; paintExtras(g, (e, n) => { map2hole(hole, e, n, q); return [q.x, q.z]; }, 1, hole.bounds); }
    // bunkers: grass lip, sand, lip shadow on the sun side
    each(R.sand, (q) => {
      stroke(q, 1.4, 'rgba(40,60,22,0.4)');
      g.save(); g.clip(q); g.fillStyle = css(th.sandRim); g.fill(q); g.translate(ux * 0.7, uz * 0.7); g.fillStyle = css(th.sand); g.fill(q); g.restore();
      stroke(q, 0.18, 'rgba(60,45,20,0.25)');
    });
    // green with collar and mowing stripes
    const gp = polyPath([R.green]);
    greenTurf(g, gp, hole.green.x, hole.green.z, Math.max(hole.grx, hole.grz), greenAng(hole), th, hole.fringeW);   // round 16.2
  }
  // near (round 10): a sharp repaint of a small square { x, z, half, px, cv } of the same picture, for the ground at your feet
  function paintCourse(hole, th, sun, shadows, near) {
    const b = near ? { minX: near.x - near.half, maxX: near.x + near.half, minZ: near.z - near.half, maxZ: near.z + near.half } : hole.bounds, W = b.maxX - b.minX, D = b.maxZ - b.minZ;
    const MAXT = Math.min(4096, renderer.capabilities.maxTextureSize || 4096);
    let cw, ch;
    if (D >= W) { ch = MAXT; cw = Math.min(MAXT, pow2(W / D * MAXT)); } else { cw = MAXT; ch = Math.min(MAXT, pow2(D / W * MAXT)); }
    if (near) cw = ch = near.px;
    const cv = near ? near.cv : document.createElement('canvas'); if (!near) { cv.width = cw; cv.height = ch; }
    const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0);
    const kx = cw / W, kz = ch / D;
    g.setTransform(kx, 0, 0, kz, -b.minX * kx, -b.minZ * kz); // draw in world metres
    const rnd = E.mulberry32(hole.cfg.seed ^ 0x9e37);
    const pathBand = (s0, s1, lo, hi, step) => {
      const A = [], B = [];
      for (let s = s0; ; s += step) {
        const ss = Math.min(s, s1), p = centerPt(hole, ss), o1 = lo(ss), o2 = hi(ss);
        A.push(p.x + p.nx * o2, p.z + p.nz * o2); B.push(p.x + p.nx * o1, p.z + p.nz * o1);
        if (ss >= s1) break;
      }
      g.beginPath(); g.moveTo(A[0], A[1]);
      for (let i = 2; i < A.length; i += 2) g.lineTo(A[i], A[i + 1]);
      for (let i = B.length - 2; i >= 0; i -= 2) g.lineTo(B[i], B[i + 1]);
      g.closePath();
    };
    const band = (s0, s1, wf, step) => pathBand(s0, s1, (s) => -wf(s), wf, step);
    const ell = (x, z, rx, rz, rot) => { g.beginPath(); g.ellipse(x, z, Math.max(rx, 0.01), Math.max(rz, 0.01), -rot, 0, Math.PI * 2); };
    const blob = (x, z, r, col, a) => {
      const gr = g.createRadialGradient(x, z, 0, x, z, r); gr.addColorStop(0, rgba(col, a)); gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr; g.fillRect(x - r, z - r, 2 * r, 2 * r);
    };
    const inB = () => band(-45, hole.len + 48, () => hole.obDist, 2);
    const hl = Math.hypot(sun.x, sun.z) || 1, ux = -sun.x / hl, uz = -sun.z / hl;
    if (hole.real) paintReal(g, hole, th, pathBand, inB, ux, uz); else {

    // out of bounds, then the in-bounds rough as one clean surface: wide mowing bands that follow the first-cut edge,
    // and a narrow darker band of taller grass just outside the first cut
    g.fillStyle = css(th.deep); g.fillRect(b.minX, b.minZ, W, D);
    g.fillStyle = css(th.rough); inB(); g.fill();
    g.save(); inB(); g.clip();
    const RP = FEEL.roughPaint, lum8 = (c) => 0.2126 * ((c >> 16) & 255) + 0.7152 * ((c >> 8) & 255) + 0.0722 * (c & 255);
    const fcS0 = hole.fwStart - 4, fcS1 = hole.len + 2;
    const fcEdge = (s) => { const t = Math.min(s, fcS1); return t < fcS0 ? 0 : hole.fwHalf(t) + 3.2 * E.smoothstep(fcS0, hole.fwStart + 8, t); };   // first-cut outer edge
    const sideBand = (sA, sB, o0, o1, step) => { for (const sd of [1, -1]) { pathBand(sA, sB, (s) => sd * (fcEdge(s) + (sd > 0 ? o0 : o1)), (s) => sd * (fcEdge(s) + (sd > 0 ? o1 : o0)), step); g.fill(); } };
    g.fillStyle = rgba(th.rough2, Math.min(1, RP.bandContrast / Math.abs(lum8(th.rough2) / lum8(th.rough) - 1)).toFixed(3));
    for (let k = 1; RP.shadeW + k * RP.bandW < hole.obDist + 10; k += 2) sideBand(-45, hole.len + 48, RP.shadeW + k * RP.bandW, RP.shadeW + (k + 1) * RP.bandW, 2);
    g.fillStyle = rgba(th.deep, Math.min(1, RP.shadeDark / (1 - lum8(th.deep) / lum8(th.rough))).toFixed(3));
    sideBand(fcS0, fcS1, 0, RP.shadeW, 1.2);
    g.restore();
    for (let i = 0; i < 1240; i++) rnd();   // the dropped soft patches used 1240 draws; keep the sequence so the later mottle offset is unchanged
    for (const [w, a] of [[7, 0.12], [4, 0.14], [1.6, 0.16]]) { g.strokeStyle = rgba(th.deep, a); g.lineWidth = w; inB(); g.stroke(); }

    // ponds: muddy bank and bed under the water surface
    for (const pd of hole.ponds) {
      g.fillStyle = css(th.bank); ell(pd.x, pd.z, pd.rx * 1.44, pd.rz * 1.44, pd.rot); g.fill();
      g.fillStyle = css(th.bed); ell(pd.x, pd.z, pd.rx * 1.3, pd.rz * 1.3, pd.rot); g.fill();
    }

    // first cut, fairway and a checkerboard mowing pattern
    const s0 = hole.fwStart, s1 = hole.len + 2, fwW = (s) => hole.fwHalf(s);
    g.fillStyle = css(th.first); band(s0 - 4, s1, (s) => fwW(s) + 3.2 * E.smoothstep(s0 - 4, s0 + 8, s), 1.2); g.fill();
    g.fillStyle = css(th.fairway); band(s0, s1, fwW, 1.2); g.fill();
    g.save(); band(s0, s1, fwW, 1.2); g.clip();
    g.fillStyle = rgba(th.fairway2, 0.9);
    for (let s = s0 - 9, k = 0; s < s1 + 9; s += 9, k++) if (k & 1) { pathBand(s, s + 9, () => -hole.W * 2.5, () => hole.W * 2.5, 9); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let o = -hole.W * 2; o < hole.W * 2; o += 12) { pathBand(s0 - 6, s1 + 6, () => o, () => o + 6, 3); g.fill(); }
    g.restore();
    g.strokeStyle = 'rgba(25,55,15,0.18)'; g.lineWidth = 0.35; band(s0, s1, fwW, 1.2); g.stroke();

    // tee box
    g.save(); g.rotate(-hole.tee.rot);
    g.fillStyle = 'rgba(25,55,15,0.22)'; roundRectPath(g, -6.5, -9.5, 13, 19, 1); g.fill();
    g.fillStyle = css(th.tee); roundRectPath(g, -6, -9, 12, 18, 0.7); g.fill();
    g.fillStyle = rgba(th.fairway2, 0.85); for (let v = -9, k = 0; v < 9; v += 2, k++) if (k & 1) g.fillRect(-6, v, 12, 2);
    g.restore();

    // bunkers: grass lip, sand, lip shadow on the sun side, rake lines
    // round 8: the greens got smaller but the bunkers keep the outline they had, so nothing is painted inside the old collar
    g.save(); g.beginPath(); g.rect(b.minX, b.minZ, W, D); g.ellipse(hole.green.x, hole.green.z, hole.grx0 * hole.footEdge, hole.grz0 * hole.footEdge, -hole.grot, 0, Math.PI * 2); g.clip('evenodd');
    for (const bk of hole.bunkers) {
      g.fillStyle = 'rgba(40,60,22,0.4)'; ell(bk.x, bk.z, bk.rx + 0.7, bk.rz + 0.7, bk.rot); g.fill();
      g.save(); ell(bk.x, bk.z, bk.rx, bk.rz, bk.rot); g.clip();
      g.fillStyle = css(th.sandRim); g.fillRect(bk.x - 40, bk.z - 40, 80, 80);
      g.fillStyle = css(th.sand); ell(bk.x + ux * 0.7, bk.z + uz * 0.7, bk.rx, bk.rz, bk.rot); g.fill();
      blob(bk.x, bk.z, Math.max(bk.rx, bk.rz) * 0.9, 0xffffff, 0.18);
      g.translate(bk.x, bk.z); g.rotate(-bk.rot);
      g.strokeStyle = rgba(th.sandRim, 0.22); g.lineWidth = 0.06;
      for (let v = -bk.rz; v < bk.rz; v += 0.38) {
        g.beginPath(); g.moveTo(-bk.rx, v);
        for (let u = -bk.rx; u <= bk.rx; u += 0.5) g.lineTo(u, v + Math.sin(u * 0.5 + v) * 0.12);
        g.stroke();
      }
      g.restore();
      g.strokeStyle = 'rgba(60,45,20,0.25)'; g.lineWidth = 0.18; ell(bk.x, bk.z, bk.rx, bk.rz, bk.rot); g.stroke();
    }
    g.restore();

    // green with collar and mowing stripes
    const gx = hole.green.x, gz = hole.green.z, grx = hole.grx, grz = hole.grz, grot = hole.grot;
    // round 16.2: the shared turf (crosscut mowing, clean-up pass, step-cut collar). The collar is the outline's stroke now, so it
    // follows the ellipse as the lie does (greenQ), as before within a few cm
    { const gp = new Path2D(); gp.ellipse(gx, gz, Math.max(grx, 0.01), Math.max(grz, 0.01), -grot, 0, Math.PI * 2);
      greenTurf(g, gp, gx, gz, Math.max(grx, grz), greenAng(hole), th, hole.fringeW); }

    }

    // round 17.1: the gallery path at tour events (a cart-path coloured walk 2.6 m wide, behind the rope line)
    if (CR.hole === hole && CR.paths && !CR.pathsCart) for (const P of CR.paths) {   // round 18: not over a real cart path
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (const [wd, col] of [[2.9, 'rgba(150,138,108,0.55)'], [2.5, 'rgba(206,196,170,0.95)']]) { g.strokeStyle = col; g.lineWidth = wd; g.beginPath(); g.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length; i++) g.lineTo(P[i][0], P[i][1]); g.stroke(); }
    }
    // soft tree shadows thrown away from the sun, plus contact shading at the trunk
    const sy = Math.max(sun.y, 0.25), kk = hl / sy, ang = Math.atan2(uz, ux);
    for (const p of shadows) {
      if (near && Math.abs(p.x - near.x) + Math.abs(p.z - near.z) > near.half * 2.9 + (p.h + p.r + p.e) * (1 + kk) * 1.5) continue;
      const cx = p.x + ux * kk * p.h, cz = p.z + uz * kk * p.h, along = p.r + p.e * kk;
      g.save(); g.translate(cx, cz); g.rotate(ang); g.scale(along / p.r, 1);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, p.r);
      gr.addColorStop(0, 'rgba(22,52,20,0.34)'); gr.addColorStop(0.9, 'rgba(22,52,20,0.32)'); gr.addColorStop(1, 'rgba(12,30,8,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, p.r, 0, 6.2832); g.fill();
      g.restore();
      if (p.t) {
        g.strokeStyle = 'rgba(12,30,8,0.26)'; g.lineWidth = p.t * 2; g.lineCap = 'round';
        g.beginPath(); g.moveTo(p.x, p.z); g.lineTo(p.x + ux * kk * p.h * 0.75, p.z + uz * kk * p.h * 0.75); g.stroke();
      }
      blob(p.x, p.z, (p.t || 0.25) * 3 + 0.7, 0x0c1e08, 0.22);
    }
    // round 26: the course's structures and carts (sceneryCourse), thrown away from this hole's sun
    if (hole.real && SCN.ready && SCN.key === hole.courseKey && SCN.shTris && SCN.shTris.length && SHADOWS.on) {
      if (!SCN.shHole || SCN.shHole.hole !== hole || SCN.shHole.src !== SCN.shTris) {   // this hole's part, in the hole's frame, once
        const T = SCN.shTris, B0 = hole.bounds, mg0 = 120, qq = { x: 0, z: 0 }, o = [];
        for (let i = 0; i < T.length; i += 9) {
          map2hole(hole, T[i], T[i + 1], qq); if (qq.x < B0.minX - mg0 || qq.x > B0.maxX + mg0 || qq.z < B0.minZ - mg0 || qq.z > B0.maxZ + mg0) continue;
          o.push(qq.x, qq.z, T[i + 2]); for (const k of [3, 6]) { map2hole(hole, T[i + k], T[i + k + 1], qq); o.push(qq.x, qq.z, T[i + k + 2]); }
        }
        let hm = 0; for (let i = 2; i < o.length; i += 3) hm = Math.max(hm, o[i]);
        SCN.shHole = { hole, src: SCN.shTris, T: new Float32Array(o), hMax: hm };
      }
      const sk = Math.hypot(sun.x, sun.z) / sy;   // a shadow's reach per metre of height
      paintShadowTris(g, SCN.shHole.T, (x, z, q) => { q[0] = x; q[1] = z; }, -sun.x / sy, -sun.z / sy, (x, z, h) => { const mg = 30 + h * sk; return x > b.minX - mg && x < b.maxX + mg && z > b.minZ - mg && z < b.maxZ + mg; }, 'rgba(22,48,20,0.34)');
    }

    // very light large-scale mottling only (the pixel grain pass is gone: cleaner, less photographic)
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'overlay';
    g.globalAlpha = near ? 0 : 0.08;
    const T = 256 * 9, ox = -rnd() * T, oy = -rnd() * T;
    for (let y = oy; y < ch; y += T) for (let x = ox; x < cw; x += T) g.drawImage(NOISE.mottle, x, y, T, T);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;

    if (near) return null;
    const tex = new THREE.CanvasTexture(cv);
    tex.flipY = false; tex.anisotropy = maxAniso;
    return tex;
  }

  // bilinear lookups on the mesh grids, for visuals and the landing preview only (physics uses hole.height)
  const HG = { t: null, g: null };
  function gridH(gd, x, z) {
    const fx = (x - gd.x0) / gd.cell, fz = (z - gd.z0) / gd.cell;
    const i = Math.max(0, Math.min(gd.nx - 1, Math.floor(fx))), j = Math.max(0, Math.min(gd.nz - 1, Math.floor(fz)));
    const tx = clamp(fx - i, 0, 1), tz = clamp(fz - j, 0, 1), w = gd.nx + 1, h = gd.h;
    const a = h[j * w + i], b2 = h[j * w + i + 1], c = h[(j + 1) * w + i], d = h[(j + 1) * w + i + 1];
    return (a + (b2 - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
  }
  // visual green relief (round 5, drawing only): h + (relief - 1) * w * (h - pin.y), w = 1 on the green, 0 at the fringe's outer
  // edge (the tint weight), so the cup, the flagstick and the green's edge stay where they are. visOff fades the offset out
  // between reliefFade m above the surface, so a ball in the air never jumps. Physics never sees any of this
  function greenW(hole, x, z) { return 1 - E.smoothstep(1, 1 + hole.fringeW / Math.min(hole.grx, hole.grz), hole.greenQ(x, z)); }
  const reliefOf = (hole) => hole.real ? FEEL.green.reliefReal : FEEL.green.relief;   // round 8: the real greens are already 2-3x as steep
  function hVis(x, z, hole) { const h = hole || G.hole, y = h.height(x, z); return y + (reliefOf(h) - 1) * greenW(h, x, z) * (y - h.pin.y); }
  function visOff(x, z, above) {
    const h = G.hole; if (!h || reliefOf(h) === 1) return 0;
    const w = greenW(h, x, z); if (w <= 0) return 0;
    const F = FEEL.green.reliefFade;
    return (reliefOf(h) - 1) * w * (h.height(x, z) - h.pin.y) * (1 - E.smoothstep(F[0], F[1], Math.max(0, above)));
  }
  function hFast(x, z) {
    const g = HG.g;
    if (g && x > g.x0 && z > g.z0 && x < g.x0 + g.nx * g.cell && z < g.z0 + g.nz * g.cell) return gridH(g, x, z);
    return HG.t ? gridH(HG.t, x, z) : G.hole.height(x, z);
  }
  function buildTerrain(hole, group, tex) {
    const b = hole.bounds, W = b.maxX - b.minX, D = b.maxZ - b.minZ;
    const cell = Math.max(1.5, Math.sqrt(W * D / 72000));
    const nx = Math.ceil(W / cell), nz = Math.ceil(D / cell), NV = (nx + 1) * (nz + 1);
    const pos = new Float32Array(NV * 3), uv = new Float32Array(NV * 2);
    let minH = 1e9;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = Math.min(b.minX + i * cell, b.maxX), z = Math.min(b.minZ + j * cell, b.maxZ), k = j * (nx + 1) + i;
      const h = hole.height(x, z); if (h < minH) minH = h;
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
      uv[k * 2] = (x - b.minX) / W; uv[k * 2 + 1] = (z - b.minZ) / D;
    }
    const farY = minH - 10;
    const th = new Float32Array(NV); for (let k = 0; k < NV; k++) th[k] = pos[k * 3 + 1];
    HG.t = { x0: b.minX, z0: b.minZ, cell, nx, nz, h: th };
    // the edge drops away (a skirt); round 20: with a course picture round the hole (round 18's estate, 0.8 m under this ground) it
    // only dips under that, so from above the hole's box no longer shows as a dark straight line
    const est = !!(sceneryOf(hole) && sceneryOf(hole).geo), eY = (k) => (est ? pos[k * 3 + 1] - 1.0 : farY);
    for (let i = 0; i <= nx; i++) { pos[i * 3 + 1] = eY(i); const k = nz * (nx + 1) + i; pos[k * 3 + 1] = eY(k); }
    for (let j = 0; j <= nz; j++) { let k = j * (nx + 1); pos[k * 3 + 1] = eY(k); k += nx; pos[k * 3 + 1] = eY(k); }
    const idx = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      if (hole.footQ(b.minX + (i + 0.5) * cell, b.minZ + (j + 0.5) * cell) < 1.25) continue;
      const a = j * (nx + 1) + i, bb = a + 1, c = a + nx + 1, d = c + 1;
      idx.push(a, c, bb, bb, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    if (!matTerrain.map) matTerrain.needsUpdate = true;
    matTerrain.map = tex;
    // round 19: drawn as about 12 tiles, so the ground out of view is skipped (cullTiles)
    if (CULL.on) { const ms = cullTiles(geo, matTerrain, Math.max(60, Math.sqrt(W * D / 12)), b); for (const m of ms) group.add(m); return { mesh: ms[0], farY, minH }; }
    const mesh = new THREE.Mesh(geo, matTerrain);
    group.add(mesh);
    return { mesh, farY, minH };
  }

  function buildGreen(hole, group, tex) {
    const b = hole.bounds, W = b.maxX - b.minX, D = b.maxZ - b.minZ;
    const R = Math.max(hole.grx0, hole.grz0) * 1.6 + 2, cell = 0.45, n = Math.ceil(2 * R / cell);
    const x0 = hole.green.x - R, z0 = hole.green.z - R, NV = (n + 1) * (n + 1);
    const pos = new Float32Array(NV * 3), uv = new Float32Array(NV * 2);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const x = x0 + i * cell, z = z0 + j * cell, k = j * (n + 1) + i;
      pos[k * 3] = x; pos[k * 3 + 1] = hVis(x, z, hole); pos[k * 3 + 2] = z;   // round 5: drawn with the relief exaggerated
      uv[k * 2] = (x - b.minX) / W; uv[k * 2 + 1] = (z - b.minZ) / D;
    }
    const gh = new Float32Array(NV); for (let k = 0; k < NV; k++) gh[k] = pos[k * 3 + 1];
    HG.g = { x0, z0, cell, nx: n, nz: n, h: gh };
    const idx = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      if (hole.footQ(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell) > 1.5) continue;
      const a = j * (n + 1) + i, bb = a + 1, c = a + n + 1, d = c + 1;
      idx.push(a, c, bb, bb, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    // height tint weight: 1 on the green, 0 at the fringe's outer edge, so the green's edge still reads and there is no seam
    const qF = 1 + hole.fringeW / Math.min(hole.grx, hole.grz), tw = new Float32Array(NV);
    for (let k = 0; k < NV; k++) tw[k] = 1 - E.smoothstep(1, qF, hole.greenQ(pos[k * 3], pos[k * 3 + 2]));
    geo.setAttribute('tintW', new THREE.BufferAttribute(tw, 1));
    greenTint.uPinY.value = hole.pin.y; greenTint.uTintA.value = FEEL.green.tintA; greenTint.uTintH.value = FEEL.green.tintH; greenTint.uRelief.value = reliefOf(hole);
    if (!matGreen.map) matGreen.needsUpdate = true;
    matGreen.map = tex;
    const mesh = new THREE.Mesh(geo, matGreen);
    mesh.renderOrder = 1;
    group.add(mesh);
    return mesh;
  }

  function buildWater(hole, th, group) {
    matWater.uniforms.shallow.value.setHex(th.water); matWater.uniforms.deep.value.setHex(th.waterDeep);
    matWater.uniforms.skyc.value.setHex(th.fog);
    for (const P of hole.real ? hole.real.water : []) {
      const v2 = []; for (let i = 0; i < P.p.length; i += 2) v2.push(new THREE.Vector2(P.p[i], P.p[i + 1]));
      const tri = THREE.ShapeUtils.triangulateShape(v2, []), pos = [], idx = [];
      for (const v of v2) pos.push(v.x, hole.real.levelAt(P, v.x, v.y), v.y);
      for (const [a, b2, c] of tri) { const A = v2[a], B = v2[b2], C = v2[c]; if ((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) > 0) idx.push(a, c, b2); else idx.push(a, b2, c); }   // facing up
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
      const m = new THREE.Mesh(geo, matWater); m.renderOrder = 2; group.add(m);
    }
    for (const pd of hole.ponds) {
      const N = 64, pos = [pd.x, pd.y, pd.z];
      for (let k = 0; k <= N; k++) {
        const a = k / N * Math.PI * 2, u = Math.cos(a) * pd.rx * 1.32, v = Math.sin(a) * pd.rz * 1.32;
        pos.push(pd.x + u * pd.c + v * pd.s, pd.y, pd.z - u * pd.s + v * pd.c);
      }
      const idx = []; for (let k = 1; k <= N; k++) idx.push(0, k + 1, k);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
      const m = new THREE.Mesh(geo, matWater); m.renderOrder = 2;
      group.add(m);
    }
  }

  function buildStakes(hole, group) {
    if (hole.real) return;
    const P = [];
    for (let s = hole.fwStart * 0.3; s < hole.len + 40; s += 24) {
      const p = hole.pointAtS(s);
      for (const side of [-1, 1]) {
        const x = p.x + p.nx * hole.obDist * side, z = p.z + p.nz * hole.obDist * side;
        hole.centerInfo(x, z, ci);
        if (Math.abs(ci.d - hole.obDist) < 1.5) P.push([x, hole.height(x, z), z]);
      }
    }
    if (!P.length) return;
    const m = new THREE.InstancedMesh(GEO.stake, matInst, P.length); m.frustumCulled = false;
    P.forEach((q, i) => { _obj.position.set(q[0], q[1], q[2]); _obj.rotation.set(0, 0, 0); _obj.scale.set(1, 1, 1); _obj.updateMatrix(); m.setMatrixAt(i, _obj.matrix); m.setColorAt(i, tmpC.setHex(0xf3f3ee)); });
    group.add(m);
  }

  // distant scenery: a near ring of wooded hills and a far range, both softened by the haze
  function buildBackdrop(hole, th, group, farY) {
    const cx = hole.green.x / 2, cz = hole.green.z / 2;
    // round 18: with a scenery file the real course round the hole, its buildings and the real land to the horizon stand in for the
    // flat disc and the made-up hills; only the sea past the coastline and the trees past the survey are added here
    const S18 = sceneryHole(hole, group, th);
    const R = Math.max(hole.len * 0.55 + 650, 950);
    const nz = E.makeNoise(E.mulberry32(hole.cfg.seed ^ 0x5151));
    const fbm = (a, o) => {
      let v = 0, amp = 0.55, f = 1.6;
      for (let i = 0; i < 4; i++) { v += amp * nz(Math.cos(a) * f + o, Math.sin(a) * f + o * 1.7); amp *= 0.5; f *= 2.3; }
      return clamp(0.5 + v * 0.75, 0, 1);
    };
    // round 11: on the real coasts, which way is the sea (from the survey's ground, or past the coastline in the theme)
    const co = th.coast, toMap = hole.real && hole.real.toMap;
    const pastLine = (L, x, z) => { const m = toMap(x, z), b = L.brg * D2R; return (m[0] - L.e) * Math.sin(b) + (m[1] - L.n) * Math.cos(b) > 0; };
    const seaAt = !co || !toMap ? null : (x, z) => {
      if (co.h != null) return hole.height(x, z) < co.h;   // beyond the survey the edge's height carries on
      for (const L of co.lines) if (pastLine(L, x, z)) return true;
      return false;
    };
    const seaDir = (a, r0, r1) => { let k = 0, n = 0; for (let r = r0; r <= r1; r += (r1 - r0) / 4) { n++; if (seaAt(cx + Math.cos(a) * r, cz + Math.sin(a) * r)) k++; } return k * 2 > n; };
    // round 13.1: the land's height at a point (the disc below, between its rings), so the trees beyond the course stand on it
    let landAt = () => farY + 2;
    if (S18) {
      const C = SCN, F = hole.real.frame;
      landAt = (x, z) => { const e = F.oE - x * F.fN + z * F.fE, n = F.oN + x * F.fE + z * F.fN; return C.farMeshH ? C.farMeshH(e, n) : C.ground(e, n); };
    }
    if (seaAt) {   // the ground round the course: sea at the sea's height, land a little under the lowest ground of the hole
      const NA = 96, RR = [0, 200, 400, 600, 800, 1000, 1300, 1700, R + 400], pos = [], cols = [], idx = [], cS = new THREE.Color(th.far), cL = new THREE.Color(th.land || th.far);
      const ylAt = (r, x, z) => (r < 600 ? farY + 2 : Math.max(farY + 2, hole.height(x, z) - 3));
      landAt = (x, z) => {
        const r = Math.hypot(x - cx, z - cz), a = Math.atan2(z - cz, x - cx); let j = 0; while (j < RR.length - 2 && RR[j + 1] < r) j++;
        const t = clamp((r - RR[j]) / (RR[j + 1] - RR[j]), 0, 1), y0 = ylAt(RR[j], cx + Math.cos(a) * RR[j], cz + Math.sin(a) * RR[j]), y1 = ylAt(RR[j + 1], cx + Math.cos(a) * RR[j + 1], cz + Math.sin(a) * RR[j + 1]);
        return lerp(y0, y1, t);
      };
      // round 13.1: the land is no longer one flat colour: broad patches toward the rough's and the hills' colours
      const cR = new THREE.Color(th.rough), cH = new THREE.Color(th.hill), cc = new THREE.Color();
      for (let j = 0; j < RR.length; j++) for (let k = 0; k < NA; k++) {
        const a = k / NA * Math.PI * 2, x = cx + Math.cos(a) * RR[j], z = cz + Math.sin(a) * RR[j], s = j > 0 && seaAt(x, z);
        // land: under the hole near it, then up to the survey's ground (its edge carried on) from 600 m out, so the hills sit on it
        const yl = ylAt(RR[j], x, z);
        const v = nz(x * 0.004 + 7, z * 0.004 - 3), w = nz(x * 0.011 - 2, z * 0.011 + 5);
        if (!s) cc.copy(cL).lerp(cR, clamp(0.35 + 0.6 * v, 0, 0.8)).lerp(cH, clamp(0.25 * w, 0, 0.25));
        pos.push(x, s ? co.y - (co.lines ? 1.5 : 0.3) : yl, z); const c = s ? cS : cc; cols.push(c.r, c.g, c.b);
      }
      for (let j = 0; j < RR.length - 1; j++) for (let k = 0; k < NA; k++) { const a = j * NA + k, b2 = j * NA + (k + 1) % NA; idx.push(a, b2, a + NA, b2, b2 + NA, a + NA); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      g.setIndex(idx); g.computeVertexNormals();
      if (!S18) group.add(new THREE.Mesh(g, matBack)); else g.dispose();
      // the open sea past each coastline: the course's water surface, out to the haze
      for (const [li, L] of (co.lines || []).entries()) {
        const ring = []; for (let k = 0; k < 128; k++) { const a = k / 128 * Math.PI * 2; ring.push([cx + Math.cos(a) * 4800, cz + Math.sin(a) * 4800]); }
        const inS = (p) => pastLine(L, p[0], p[1]), P = [];
        for (let k = 0; k < ring.length; k++) {   // the circle cut by the coastline (one edge)
          const A = ring[k], B = ring[(k + 1) % ring.length], a = inS(A), b = inS(B);
          if (a) P.push(A);
          if (a !== b) { let lo = 0, hi = 1; for (let it = 0; it < 30; it++) { const t = (lo + hi) / 2, q = [lerp(A[0], B[0], t), lerp(A[1], B[1], t)]; if (inS(q) === a) lo = t; else hi = t; } P.push([lerp(A[0], B[0], lo), lerp(A[1], B[1], lo)]); }
        }
        if (P.length < 3) continue;
        const v2 = P.map((p) => new THREE.Vector2(p[0], p[1])), tri = THREE.ShapeUtils.triangulateShape(v2, []), pos2 = [], idx2 = [];
        for (const v of v2) pos2.push(v.x, co.y - 0.02 * li, v.y);
        for (const [a, b2, c] of tri) { const A = v2[a], B = v2[b2], C = v2[c]; if ((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) > 0) idx2.push(a, c, b2); else idx2.push(a, b2, c); }
        const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos2, 3)); sg.setIndex(idx2);
        const sm = new THREE.Mesh(sg, matWater); sm.renderOrder = 2; group.add(sm);
      }
    } else if (!S18) {
      const N = 64, pos = [cx, farY + 2, cz], cols = [];
      tmpC.setHex(th.far); cols.push(tmpC.r, tmpC.g, tmpC.b);
      for (let k = 0; k <= N; k++) { const a = k / N * Math.PI * 2; pos.push(cx + Math.cos(a) * (R + 400), farY + 2, cz + Math.sin(a) * (R + 400)); cols.push(tmpC.r, tmpC.g, tmpC.b); }
      const idx = []; for (let k = 1; k <= N; k++) idx.push(0, k + 1, k);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      g.setIndex(idx); g.computeVertexNormals();
      group.add(new THREE.Mesh(g, matBack));
    }
    const ring = (r0, depth, hfn, cLo, cHi, snowAt, base) => {   // round 11: base(a), the ring's foot at that bearing (else farY)
      const N = 240, pos = [], cols = [], idx = [];
      const lo = new THREE.Color(cLo), hi = new THREE.Color(cHi), snow = new THREE.Color(0xf2f4f7), c = new THREE.Color();
      for (let k = 0; k <= N; k++) {
        const a = k / N * Math.PI * 2, h = hfn(a), ca = Math.cos(a), sa = Math.sin(a);
        const rows = [[0, 0], [0.45, 0.82], [1, 1]];
        for (const [fr, fh] of rows) {
          const r = r0 + depth * fr, y = (base ? base(a) : farY) + h * fh;
          pos.push(cx + ca * r, y, cz + sa * r);
          c.copy(lo).lerp(hi, fh * clamp(h / 60, 0.3, 1));
          if (snowAt && h * fh > snowAt) c.lerp(snow, clamp((h * fh - snowAt) / 40, 0, 1));
          cols.push(c.r, c.g, c.b);
        }
      }
      for (let k = 0; k < N; k++) for (let r = 0; r < 2; r++) {
        const a = k * 3 + r, b2 = a + 3;
        idx.push(a, a + 1, b2, b2, a + 1, b2 + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      g.setIndex(idx); g.computeVertexNormals();
      group.add(new THREE.Mesh(g, matBack));
    };
    // round 10: low-poly mountains: peaks as faceted cones round the horizon, each face one colour, snow above a ragged line
    const range = (r0, n, hLo, hHi, wK, cLo, cHi, snowAt, sd) => {
      const rnd = E.mulberry32(hole.cfg.seed ^ sd), pos = [], cols = [], lo = new THREE.Color(cLo), hi = new THREE.Color(cHi), sn = new THREE.Color(0xf7fbff), c = new THREE.Color();
      for (let q = 0; q < n; q++) {
        const a = (q + rnd() * 0.8) / n * 6.2832, h = lerp(hLo, hHi, Math.pow(rnd(), 1.5)), w = h * (wK + rnd() * 0.5), px = cx + Math.cos(a) * r0, pz = cz + Math.sin(a) * r0, M = 9, L = [], ph = rnd() * 6;
        const lv = [[1, 0], [0.62, 0.34], [0.27, 0.7]];
        for (const [k, f] of lv) { const row = []; for (let m = 0; m < M; m++) { const b = ph + m / M * 6.2832, j = 0.78 + rnd() * 0.44; row.push([px + Math.cos(b) * w * k * j, farY + h * (f ? f * (0.88 + rnd() * 0.24) : 0) - (f ? 0 : 6), pz + Math.sin(b) * w * k * j]); } L.push(row); }
        const top = [px, farY + h, pz], shade = 0.95 + rnd() * 0.1;
        const tri = (A, B, C) => { const y = (A[1] + B[1] + C[1]) / 3 - farY; pos.push(...A, ...B, ...C); if (snowAt && y > snowAt * (0.85 + rnd() * 0.3)) c.copy(sn); else c.copy(lo).lerp(hi, clamp(y / hHi * 1.6, 0, 1)).multiplyScalar(shade * (0.94 + rnd() * 0.12)); for (let i = 0; i < 3; i++) cols.push(c.r, c.g, c.b); };
        for (let m = 0; m < M; m++) { const u = (m + 1) % M; for (let l = 0; l < 2; l++) { tri(L[l][m], L[l + 1][m], L[l][u]); tri(L[l][u], L[l + 1][m], L[l + 1][u]); } tri(L[2][m], top, L[2][u]); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.computeVertexNormals();
      group.add(new THREE.Mesh(g, matPeak));
    };
    // round 10: a skyline of conifers: overlapping spires, light at the tips
    const spires = (r0, n, hLo, hHi, col, sd) => {
      const rnd = E.mulberry32(hole.cfg.seed ^ sd), pos = [], cols = [], c = new THREE.Color(col);
      for (let q = 0; q < n; q++) {
        const a = (q + rnd() * 0.9) / n * 6.2832, r = r0 + rnd() * 40, h = lerp(hLo, hHi, rnd()), w = h * 0.2 / r, k = 0.86 + rnd() * 0.28;
        for (let l = 0; l < 3; l++) { const y0 = farY + h * [0, 0.34, 0.62][l], y1 = farY + h * [0.56, 0.82, 1][l], ww = w * [1, 0.74, 0.46][l]; for (const [da, y, m] of [[-ww, y0, 0.74], [0, y1, 1.12], [ww, y0, 0.86]]) { pos.push(cx + Math.cos(a + da) * r, y, cz + Math.sin(a + da) * r); cols.push(c.r * k * m, c.g * k * m, c.b * k * m); } }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.computeVertexNormals();
      group.add(new THREE.Mesh(g, matFar));
    };
    const st = S18 ? 'scenery18' : th.style;
    if (st === 'scenery18') { /* round 18: the real land is drawn (farLandBuild) */ }
    else if (st === 'links') {
      const sea = (a) => Math.cos(a - 0.6) > 0.15;
      ring(R * 0.8, 60, (a) => (sea(a) ? 0 : 10 + fbm(a, 3) * 32), th.hill, th.ridgeTop);
      ring(R, 80, (a) => (sea(a) ? 0 : 25 + fbm(a, 9) * 60), th.hill2, th.hill2);
    } else if (st === 'desert') {
      ring(R * 0.78, 50, (a) => 12 + Math.floor(fbm(a, 3) * 4) / 4 * 70, th.hill, th.ridgeTop);
      ring(R, 70, (a) => 40 + Math.floor(fbm(a, 7) * 5) / 5 * 150, th.hill2, th.ridgeTop);
    } else if (st === 'augusta') {   // round 8: flat country: a low line of pines all round, no hills
      ring(R * 0.5, 40, (a) => 10 + fbm(a, 3) * 6, th.far, th.hill);
      spires(R * 0.5, 460, 24, 44, 0x5fa552, 0x71);
      spires(R * 0.72, 420, 40, 64, 0x86bb84, 0x72);
    } else if (st === 'coast') {   // round 11: the real coast: no ring on the sea side; low hills inland, standing on the survey's ground
      const landY = (a) => Math.min(hole.height(cx + Math.cos(a) * R * 0.8, cz + Math.sin(a) * R * 0.8), hole.height(cx + Math.cos(a) * (R * 0.8 + 60), cz + Math.sin(a) * (R * 0.8 + 60))) - 5;
      const sea = []; for (let k = 0; k <= 240; k++) sea.push(seaDir(k / 240 * Math.PI * 2, R * 0.5, R * 1.1));
      const seaA = (a) => sea[Math.round(((a % 6.2832) + 6.2832) % 6.2832 / 6.2832 * 240)];
      const HH = th.hillH || [14, 36];
      ring(R * 0.8, 60, (a) => (seaA(a) ? 0 : HH[0] + fbm(a, 3) * HH[1]), th.hill, th.ridgeTop, 0, (a) => (seaA(a) ? co.y - 3 : Math.max(farY, landY(a))));
    } else if (st === 'florida') {   // round 11: flat and wooded: low tree lines all round
      ring(R * 0.5, 40, (a) => 6 + fbm(a, 3) * 5, th.far, th.hill);
      spires(R * 0.5, 420, 18, 32, 0x5d8f4c, 0x81);
      spires(R * 0.72, 380, 26, 42, 0x7fa98a, 0x82);
    } else if (st === 'tennessee') {   // round 13: Middle Tennessee: rolling wooded hills all round, a softer blue ridge behind, no peaks
      ring(R * 0.62, 50, (a) => 12 + fbm(a, 3) * 22, th.far, th.hill);
      spires(R * 0.62, 420, 18, 34, 0x4f8a44, 0x91);
      ring(R * 0.95, 80, (a) => 30 + fbm(a, 7) * 40, th.hill2, th.hill2);
    } else if (st === 'chaparral') {   // round 13: inland San Diego: tan hills near, blue-grey ranges further out, no snow
      ring(R * 0.78, 60, (a) => 18 + fbm(a, 3) * 42, th.hill, th.ridgeTop);
      range(R * 1.15, 23, 70, 160, 1.1, 0x9a9f8e, 0xa3adba, 1e9, 0x93);
    } else if (st === 'forest') {
      ring(R * 0.78, 60, (a) => 30 + fbm(a, 3) * 55, th.far, th.hill);
      range(R * 1.12, 26, 135, 300, 0.95, 0x8a9f70, 0x9aacba, 120, 0x77);
      spires(R * 0.76, 420, 26, 48, th.far, 0x73);
    } else {
      ring(R * 0.78, 60, (a) => 22 + fbm(a, 3) * 48, th.far, th.hill);
      range(R * 1.15, 23, 120, 265, 1.0, 0x8ba56f, 0x98abb8, 112, 0x78);
      spires(R * 0.74, 380, 22, 42, th.far, 0x74);
    }
    if (hole.real && (th.backTrees || S18)) scatterBeyond(hole, th, group, cx, cz, R, seaAt, landAt, nz, S18);
  }
  // round 13.1: past the edge of the course the land was bare and flat to the horizon. Clumps of low-poly trees (or, on a links,
  // gorse) are scattered over it, thicker where a noise field says so, out to about 1.2 km: two instanced meshes, a few thousand
  // triangles. Never on the sea, never inside the hole's own ground
  const BACK_TPL = {
    blob: new THREE.IcosahedronGeometry(0.5, 0).translate(0, 0.5, 0),
    cone: new THREE.ConeGeometry(0.5, 1, 7).translate(0, 0.5, 0),
  };
  SHARED.add(BACK_TPL.blob); SHARED.add(BACK_TPL.cone);
  const matBackTree = new THREE.MeshLambertMaterial({ color: 0xffffff });
  // round 20: the trees past the course hazed like the far land behind them (farLandBuild hazes from fogNear to 1.6 fogFar, at most
  // 85%; these from 0.6 fogNear, 90% by fogFar, so they melt into it), not the scene's fog, which turned the far ones pale grey-white spikes
  const FAR_FOG = '#ifdef USE_FOG\n  float fogFactor = clamp((fogDepth - fogNear * 0.6) / (fogFar - fogNear * 0.6), 0.0, 0.9);\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);\n#endif';
  matBackTree.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', FAR_FOG); };
  matBackTree.customProgramCacheKey = () => 'backtree20';
  function scatterBeyond(hole, th, group, cx, cz, R, seaAt, landAt, nz, S18) {
    const SB = S18 && SCN.S && SCN.S.backTrees, BT0 = th.backTrees || { n: 900, pine: 0.3, h: [10, 18], clump: -0.2 };
    // round 18: the scenery file's trees past the course (its kits' shares: the cone-shaped ones as cones), only outside the survey
    const BT = SB ? { n: Math.round((SB.n || BT0.n) * (sceneryLight() ? 0.5 : 1)), h: SB.h || BT0.h, clump: SB.clump != null ? SB.clump : BT0.clump, pine: (SB.kits || []).reduce((a, k) => a + (/cedar|pine-cone|pine-tall/.test(k.kit) ? k.share || 0 : 0), 0) } : BT0;
    const fol = SB && SB.kits ? [].concat(...SB.kits.map((k) => (k.foliage || []).map((c) => hexN(c)))) : null;
    const b = hole.bounds, pad = 18, rnd = E.mulberry32(hole.cfg.seed ^ 0x7e57), r1 = S18 ? 1900 : Math.min(R * 0.85, 1250), F = hole.real.frame;
    const inHole = S18 ? (x, z) => SCN.GR.inSurvey(F.oE - x * F.fN + z * F.fE, F.oN + x * F.fE + z * F.fN, -12) : (x, z) => x > b.minX - pad && x < b.maxX + pad && z > b.minZ - pad && z < b.maxZ + pad;
    const P = { blob: [], cone: [], stick: [] }, WM = S18 ? woodsMaskAt(SCN.S) : null;
    for (let tries = 0, n = 0; tries < BT.n * 6 && n < BT.n; tries++) {
      const a = rnd() * 6.2832, r = Math.sqrt(lerp(0.0, 1, rnd())) * r1, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      const wm = WM ? WM(F.oE - x * F.fN + z * F.fE, F.oN + x * F.fE + z * F.fN) : -1;   // round 20: the real woods near the survey
      if (inHole(x, z) || (wm === 0 && rnd() < 0.9) || (wm < 0 && nz(x * 0.008 + 11, z * 0.008 - 4) < BT.clump)) continue;
      if (seaAt && seaAt(x, z)) continue;
      if (S18) { const e = F.oE - x * F.fN + z * F.fE, n = F.oN + x * F.fE + z * F.fN; if (SCN.GR.seaAtFar(e, n) || (th.coast && landAt(x, z) < (th.coast.y || 0) + 4)) continue; }
      if (SB && SB.kits && SB.kits.length) {   // round 20: each tree its own kit and colours; tall pines as a crown on a trunk, not a spike
        let u = rnd(), K = SB.kits[0]; for (const q of SB.kits) { u -= q.share || 0; if (u <= 0) { K = q; break; } }
        const kit = K.kit || 'oak-round', hgt = lerp(BT.h[0], BT.h[1], rnd()), cs = K.foliage && K.foliage.length ? K.foliage.map((c) => hexN(c)) : th.leaves, y0 = landAt(x, z) - 0.8;
        let c = cs[(rnd() * cs.length) | 0]; if (K.bloom && rnd() < 0.5) c = farBloom(c, hexN(K.bloom));
        const sh = 0.85 + rnd() * 0.25, rot = rnd() * 6.28;
        if (/cedar|pine-cone|cypress-column/.test(kit)) P.cone.push([x, y0, z, hgt * 0.5, hgt, rot, c, sh]);
        else if ((kit === 'pine-tall' || /palm/.test(kit)) && r < 750) { const cw = hgt * (kit === 'pine-tall' ? 0.4 : 0.3), ch = hgt * (kit === 'pine-tall' ? 0.5 : 0.3); P.blob.push([x, y0 + hgt - ch, z, cw, ch, rot, c, sh]); P.stick.push([x, y0, z, 0.45, hgt - ch * 0.6, 0, hexN(K.trunk, th.trunk || 0x5a4a3c), 1]); }
        else if (kit === 'pine-tall' || /palm/.test(kit)) P.blob.push([x, y0 + hgt * 0.15, z, hgt * 0.42, hgt * 0.85, rot, c, sh]);   // far off: the crowns and the trunks' shade as one
        else P.blob.push([x, y0, z, hgt * lerp(0.7, 1.05, rnd()), hgt, rot, c, sh]);
        n++; continue;
      }
      const pine = rnd() < BT.pine, hgt = pine ? lerp(BT.h[0], BT.h[1], rnd()) * 1.3 : lerp(BT.h[0], BT.h[1], rnd()), w = hgt * (pine ? 0.42 : lerp(0.7, 1.1, rnd()));
      const cols = fol && fol.length ? fol : pine ? th.pine : th.leaves, c = cols[(rnd() * cols.length) | 0];
      P[pine ? 'cone' : 'blob'].push([x, landAt(x, z) - 0.8, z, w, hgt, rnd() * 6.28, c, 0.85 + rnd() * 0.25]); n++;
    }
    for (const k of ['blob', 'cone', 'stick']) {
      const L = P[k]; if (!L.length) continue;
      const m = new THREE.InstancedMesh(k === 'stick' ? FAR_TPL.stick : BACK_TPL[k], matBackTree, L.length); m.frustumCulled = false;
      L.forEach((q, i) => {
        _obj.position.set(q[0], q[1], q[2]); _obj.rotation.set(0, q[5], 0); _obj.scale.set(q[3], q[4], q[3]); _obj.updateMatrix(); m.setMatrixAt(i, _obj.matrix);
        tmpC.setHex(q[6]).multiplyScalar(q[7]); m.setColorAt(i, tmpC);
      });
      m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
      group.add(cullInst(m));   // round 19
    }
  }

  /* =================== round 18: course scenery =================== */
  // Each real course's scenery file (scenery/<key>.js, window.CourseScenery[key]; scenery/FORMAT.md) adds what the survey can't
  // show: buildings, bridges, walls, nets, roads, cart paths and parked carts, the real ground out to the horizon, the rest of the
  // course round the hole you are on, the trees' species, the light and the flyover. Built once per course in "course space":
  // the map frame drawn as x = e, z = -n (y up, the survey's absolute heights). A hole's own frame is course space turned and
  // moved (hole.real.frame, courseXform), so one set of meshes serves every hole
  const SCN = { key: null, S: null, size: 0, ready: false, holder: null, geos: [], tex: null, light: null };
  const sceneryOf = (hole) => (hole && hole.real && window.CourseScenery && window.CourseScenery[hole.courseKey]) || null;
  function courseXform(hole, obj) {
    const F = hole.real.frame;
    obj.rotation.set(0, Math.atan2(-F.fE, -F.fN), 0); obj.position.set(F.fN * F.oE - F.fE * F.oN, 0, -F.fE * F.oE - F.fN * F.oN); obj.updateMatrix();
  }
  function map2hole(hole, e, n, out) { const F = hole.real.frame; out.x = -(e - F.oE) * F.fN + (n - F.oN) * F.fE; out.z = (e - F.oE) * F.fE + (n - F.oN) * F.fN; return out; }
  const hexN = (v, d) => (v == null ? d : typeof v === 'number' ? v : parseInt(String(v).replace('#', ''), 16));
  const sceneryLight = () => save.settings.scenery === 'light';
  // round 18: the native ground's colour, a little toward the rough so a whole course of pine straw or scrub doesn't shout
  const nativeC = (S, th) => new THREE.Color(hexN(S.native.colour)).lerp(new THREE.Color(th.rough), S.native.tone != null ? S.native.tone : 0.4).getHex();   // round 20: `tone` (scenery file), how far it leans to the rough
  // round 18: the course's theme: THEMES[key] with the scenery file's palette and flag on top
  const THEME18 = {};
  function themeFor(hole) {
    const base = THEMES[hole.courseKey] || THEMES.meadow, S = sceneryOf(hole);
    if (!S) return base;
    if (THEME18[hole.courseKey] && THEME18[hole.courseKey].src === S) return THEME18[hole.courseKey].th;
    const th = Object.assign({}, base);
    for (const k in S.theme || {}) { const v = S.theme[k]; th[k] = Array.isArray(v) ? v.map((x) => hexN(x)) : hexN(v); }
    if (S.flag) {
      const F = S.flag, o = { bg: hexN(F.bg, 0xffffff), ink: hexN(F.ink, PALETTE.green) };
      if (F.name) o.name = F.name; if (F.emblem) o.emblem = F.emblem;
      if (F.pattern) { o.pattern = F.pattern; o.bg2 = hexN(F.bg2, 0xffffff); } if (F.fly) o.fly = hexN(F.fly); if (F.script) { o.script = true; ballFonts(); }
      if (F.byHole) { const BH = {}; for (const n in F.byHole) BH[n] = { bg: hexN(F.byHole[n].bg), ink: hexN(F.byHole[n].ink) }; o.byHole = (n) => BH[n] || null; }
      else if (base.flag && base.flag.byHole) o.byHole = base.flag.byHole;
      th.flag = o;
    }
    if (S.woods) th.straw = new THREE.Color(hexN(S.woods)).lerp(new THREE.Color(th.rough), S.woodsTone != null ? S.woodsTone : 0.5).multiplyScalar(0.96).getHex();   // round 20: woodsTone
    THEME18[hole.courseKey] = { src: S, th };
    return th;
  }

  /* ---- the course's ground: the survey inside its square, the real terrain rings (scenery `far`) outside, blended over 250 m ---- */
  function makeGround(ci, S, size) {
    const g = E.realGround(ci), F = S.far;
    const farH = !F ? null : (e, n) => {
      const de = e - F.c[0], dn = n - F.c[1], d = Math.hypot(de, dn), b = ((Math.atan2(de, dn) / D2R) + 360) % 360, R = F.r, H = F.h;
      const bi = b / 5, i0 = Math.floor(bi) % 72, i1 = (i0 + 1) % 72, tb = bi - Math.floor(bi);
      const at = (j) => lerp(H[j][i0], H[j][i1], tb);
      if (d <= R[0]) return at(0);
      let j = 0; while (j < R.length - 2 && R[j + 1] < d) j++;
      const t = clamp((d - R[j]) / (R[j + 1] - R[j]), 0, 1); return lerp(at(j), at(j + 1), t);
    };
    const seaAtFar = !F ? () => false : (e, n) => {
      const de = e - F.c[0], dn = n - F.c[1], d = Math.hypot(de, dn), b = ((Math.atan2(de, dn) / D2R) + 360) % 360, R = F.r;
      let j = 0; while (j < R.length - 1 && R[j] < d) j++; const row = F.sea[Math.max(0, j - (R[j] > d && j > 0 && d - R[j - 1] < R[j] - d ? 1 : 0))];
      return row && row[Math.round(b / 5) % 72] === '1';
    };
    const ground = (e, n) => {
      const ce = clamp(e, 1, size - 1), cn = clamp(n, 1, size - 1), out = Math.hypot(e - ce, n - cn), h = g(ce, cn);
      if (out <= 0 || !farH) return h;
      return lerp(h, farH(e, n), E.smoothstep(0, 250, out));
    };
    return { ground, farH, seaAtFar, inSurvey: (e, n, m) => e > (m || 0) && n > (m || 0) && e < size - (m || 0) && n < size - (m || 0) };
  }

  /* ---- a little geometry kit: one vertex-coloured triangle soup per course (flat-shaded, drawn double-sided) ---- */
  function GB() { this.p = []; this.c = []; }
  GB.prototype.tri = function (a, b, c, col) { this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); for (let i = 0; i < 3; i++) this.c.push(col.r, col.g, col.b); };
  GB.prototype.quad = function (a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); };
  // a box in a local frame: centre (u, v) across / forward, from y0 up h, w across, d deep, turned by the frame
  GB.prototype.boxF = function (fr, u, v, y0, w, d, h, col, colTop, noBottom) {
    const P = (uu, vv, y) => fr.pt(u + uu, v + vv, y);
    const a = [P(-w / 2, -d / 2, y0), P(w / 2, -d / 2, y0), P(w / 2, d / 2, y0), P(-w / 2, d / 2, y0)];
    const b = [P(-w / 2, -d / 2, y0 + h), P(w / 2, -d / 2, y0 + h), P(w / 2, d / 2, y0 + h), P(-w / 2, d / 2, y0 + h)];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(a[i], a[j], b[j], b[i], col); }
    this.quad(b[0], b[1], b[2], b[3], colTop || col);
    if (!noBottom) this.quad(a[3], a[2], a[1], a[0], col);
  };
  // a vertical prism round a centre (columns, towers, posts), n sides, radius r0 at the foot, r1 at the top
  GB.prototype.cyl = function (x, y0, z, r0, r1, h, n, col, cap) {
    for (let i = 0; i < n; i++) {
      const a0 = i / n * 6.2832, a1 = (i + 1) / n * 6.2832;
      const A = [x + Math.cos(a0) * r0, y0, z + Math.sin(a0) * r0], B = [x + Math.cos(a1) * r0, y0, z + Math.sin(a1) * r0];
      const C = [x + Math.cos(a1) * r1, y0 + h, z + Math.sin(a1) * r1], D = [x + Math.cos(a0) * r1, y0 + h, z + Math.sin(a0) * r1];
      this.quad(A, B, C, D, col);
      if (cap && r1 > 0) this.tri([x, y0 + h, z], D, C, cap);
    }
  };
  GB.prototype.mesh = function (mat) {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals(); SHARED.add(g); SCN.geos.push(g);
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m;
  };
  // round 19: the same, as tiles of about `tile` metres (cullTiles; the soup gets an index in order), for the opaque structures
  GB.prototype.tiles = function (mat, tile) {
    const m = this.mesh(mat); if (!m || !CULL.on) return m ? [m] : [];
    const g = m.geometry, P = g.attributes.position.array, nv = P.length / 3, box = { minX: 1e9, maxX: -1e9, minZ: 1e9, maxZ: -1e9 };
    for (let i = 0; i < nv; i++) { const x = P[i * 3], z = P[i * 3 + 2]; if (x < box.minX) box.minX = x; if (x > box.maxX) box.maxX = x; if (z < box.minZ) box.minZ = z; if (z > box.maxZ) box.maxZ = z; }
    const ix = new (nv > 65535 ? Uint32Array : Uint16Array)(nv); for (let i = 0; i < nv; i++) ix[i] = i;
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    const ms = cullTiles(g, mat, tile, box); for (const t of ms) { SHARED.add(t.geometry); SCN.geos.push(t.geometry); }   // kept with the course, like g
    return ms;
  };
  // a local frame for a structure: origin (e, n) in the map, rot deg clockwise from north (front = +v), heights from the ground
  function frameAt(e, n, rotDeg, y) {
    const r = (rotDeg || 0) * D2R, c = Math.cos(r), s = Math.sin(r);
    return { y, c, s, pt: (u, v, yy) => [e + u * c + v * s, yy, -(n - u * s + v * c)], map: (u, v) => [e + u * c + v * s, n - u * s + v * c] };
  }
  const col3 = (v, d) => new THREE.Color(hexN(v, d));
  const shadeC = (c, k) => new THREE.Color(c.r * k, c.g * k, c.b * k);
  // the materials: matte vertex colours, lifted in the shade a little like the foliage, fogged as the course
  const matStruct = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  matStruct.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', '  gl_FragColor.rgb += diffuseColor.rgb * vec3(0.22, 0.22, 0.2);\n#include <fog_fragment>'); };
  matStruct.customProgramCacheKey = () => 'struct18';
  // round 24: windows and their trims sat 6 to 8 cm off the wall in the same mesh, so far away the depth buffer couldn't tell
  // them apart and distant windows flickered. They're built in their own meshes now, drawn with a depth offset that scales
  // with distance (trims a step in front of the wall, panes a step in front of the trims)
  const WINB = { t: null, p: null };
  const winMat = (f, u) => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: u }); m.onBeforeCompile = matStruct.onBeforeCompile; m.customProgramCacheKey = () => 'struct18'; return m; };
  const matWinT = winMat(-1, -4), matWinP = winMat(-2, -8);
  const matNet = new THREE.MeshBasicMaterial({ color: 0x2b2f2c, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
  const matRoad = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
  const matEstate = new THREE.MeshLambertMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 6 });
  // round 18: the far land is coloured toward the haze by distance itself (aerial perspective, at most 85%), not by the scene's fog,
  // so the real skyline still shows as a soft ridge line kilometres out
  const matFarLand = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
  // round 26: both sides lit as the front (the normals face up, farLandBuild), so a fold seen from below isn't a dark band at the horizon
  matFarLand.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace(/\( ?gl_FrontFacing ?\) \? (\w+)Front : \w+Back/g, '$1Front').replace('#include <fog_fragment>', '  gl_FragColor.rgb += diffuseColor.rgb * vec3(0.12, 0.12, 0.12);\n#include <fog_fragment>'); };
  matFarLand.customProgramCacheKey = () => 'farland26';

  /* ---- buildings ---- */
  function roofOn(B, fr, u, v, w, d, y, roof, roofH, col, eave) {
    const o = eave == null ? 0.45 : eave, W = w / 2 + o, D = d / 2 + o, top = y + roofH, P = (a, b, yy) => fr.pt(u + a, v + b, yy);
    if (roof === 'flat') { B.boxF(fr, u, v, y, w + 0.3, d + 0.3, 0.5, shadeC(col, 0.9), col); return; }
    // eave soffit
    B.quad(P(-W, -D, y), P(W, -D, y), P(W, D, y), P(-W, D, y), shadeC(col, 0.7));
    if (roof === 'gable') {
      const long = w >= d;
      if (long) {
        B.quad(P(-W, D, y), P(W, D, y), P(W, 0, top), P(-W, 0, top), col); B.quad(P(W, -D, y), P(-W, -D, y), P(-W, 0, top), P(W, 0, top), shadeC(col, 0.92));
        B.tri(P(-W, -D, y), P(-W, D, y), P(-W, 0, top), shadeC(col, 0.85)); B.tri(P(W, D, y), P(W, -D, y), P(W, 0, top), shadeC(col, 0.85));
      } else {
        B.quad(P(W, -D, y), P(W, D, y), P(0, D, top), P(0, -D, top), col); B.quad(P(-W, D, y), P(-W, -D, y), P(0, -D, top), P(0, D, top), shadeC(col, 0.92));
        B.tri(P(-W, -D, y), P(W, -D, y), P(0, -D, top), shadeC(col, 0.85)); B.tri(P(W, D, y), P(-W, D, y), P(0, D, top), shadeC(col, 0.85));
      }
      return;
    }
    // hip (and mansard, drawn as a steeper hip): a ridge along the longer side
    const r = Math.max(0, (Math.max(W, D) - Math.min(W, D))), long = W >= D;
    const R1 = long ? P(-r, 0, top) : P(0, -r, top), R2 = long ? P(r, 0, top) : P(0, r, top);
    if (long) {
      B.quad(P(-W, D, y), P(W, D, y), R2, R1, col); B.quad(P(W, -D, y), P(-W, -D, y), R1, R2, shadeC(col, 0.92));
      B.tri(P(-W, -D, y), P(-W, D, y), R1, shadeC(col, 0.86)); B.tri(P(W, D, y), P(W, -D, y), R2, shadeC(col, 0.86));
    } else {
      B.quad(P(W, -D, y), P(W, D, y), R2, R1, col); B.quad(P(-W, D, y), P(-W, -D, y), R1, R2, shadeC(col, 0.92));
      B.tri(P(-W, -D, y), P(W, -D, y), R1, shadeC(col, 0.86)); B.tri(P(W, D, y), P(-W, D, y), R2, shadeC(col, 0.86));
    }
  }
  function windowsOn(B, fr, u, v, w, d, y0, h, floors, cWin, cTrim, shutter, sides, skipMid) {
    const fl = Math.max(1, floors || Math.round(h / 3.4)), fh = h / fl, BT = WINB.t || B, BP = WINB.p || B;   // round 24: own layers
    const faces = [[0, d / 2, 1, 0, w], [0, -d / 2, -1, 0, w]];
    if (sides) faces.push([w / 2, 0, 0, 1, d], [-w / 2, 0, 0, -1, d]);
    for (const [cu, cv, nv, nu, len] of faces) {
      const nWin = Math.max(1, Math.floor(len / 3.2)), step = len / nWin;
      for (let k = 0; k < nWin; k++) {
        const t = -len / 2 + step * (k + 0.5);
        if (skipMid && nv === 1 && Math.abs(t) < skipMid) continue;
        for (let f = 0; f < fl; f++) {
          const yb = y0 + f * fh + fh * 0.3, yt = yb + fh * 0.48, hw = Math.min(0.62, step * 0.25), off = 0.06;
          const Q = (a, yy) => (nu === 0 ? fr.pt(u + cu + t + a, v + cv + nv * off, yy) : fr.pt(u + cu + nu * off, v + cv + t + a, yy));
          if (cTrim) BT.quad(Q(-hw - 0.12, yb - 0.12), Q(hw + 0.12, yb - 0.12), Q(hw + 0.12, yt + 0.12), Q(-hw - 0.12, yt + 0.12), cTrim);
          const Qi = (a, yy) => (nu === 0 ? fr.pt(u + cu + t + a, v + cv + nv * (off + 0.02), yy) : fr.pt(u + cu + nu * (off + 0.02), v + cv + t + a, yy));
          BP.quad(Qi(-hw, yb), Qi(hw, yb), Qi(hw, yt), Qi(-hw, yt), cWin);
          if (shutter) for (const sd of [-1, 1]) BP.quad(Qi(sd * hw + sd * 0.14, yb), Qi(sd * hw + sd * 0.56, yb), Qi(sd * hw + sd * 0.56, yt), Qi(sd * hw + sd * 0.14, yt), shutter);
        }
      }
    }
  }
  function usFlag3(B, x, y, z, ax, az, w, h) {   // a plain US flag as quads: 13 stripes and a blue canton (no stars), ax/az the fly direction
    const red = new THREE.Color(0xb3243a), white = new THREE.Color(0xf4f1ea), blue = new THREE.Color(0x2c3a6e), P = (a, b) => [x + ax * a, y - b, z + az * a];
    for (let i = 0; i < 13; i++) { const b0 = i * h / 13, b1 = (i + 1) * h / 13; B.quad(P(0, b0), P(w, b0), P(w, b1), P(0, b1), i & 1 ? white : red); }
    const cw = w * 0.4, ch = h * 7 / 13; const Pc = (a, b) => [x + ax * a + 0.01, y - b, z + az * a + 0.01];
    B.quad(Pc(0, 0), Pc(cw, 0), Pc(cw, ch), Pc(0, ch), blue);
  }
  function buildingStruct(B, s, ground) {
    const y = ground(s.e, s.n), fr = frameAt(s.e, s.n, s.rot, y), C = s.colours || {};
    const cWall = col3(C.wall, 0xe8e2d4), cRoof = col3(C.roof, 0x5a5a56), cTrim = col3(C.trim, 0xf4f1ea), cWin = col3(C.window, 0x2c3a40);
    const h = s.h || 7, w = s.w || 12, d = s.d || 10, roofH = s.roofH != null ? s.roofH : Math.min(w, d) * 0.28, light = sceneryLight();
    const part = (u, v, ww, dd, hh, roof, rH) => {
      B.boxF(fr, u, v, y - 1.2, ww, dd, hh + 1.2, cWall, cWall, true);
      B.boxF(fr, u, v, y + hh - 0.3, ww + 0.16, dd + 0.16, 0.3, cTrim, cTrim, true);   // the cornice
      roofOn(B, fr, u, v, ww, dd, y + hh, roof || 'hip', rH != null ? rH : Math.min(ww, dd) * 0.28, cRoof);
      if (s.windows !== false && !light) windowsOn(B, fr, u, v, ww, dd, y, hh - 0.3, Math.max(1, Math.round((s.floors || Math.round(h / 3.4)) * hh / h)), cWin, cTrim, s.shutters ? col3(s.shutters) : null, ww * dd < 1400, 0);
    };
    for (const W of s.wings || []) part(W.dx || 0, W.dz || 0, W.w || 8, W.d || 8, W.h || h * 0.8, W.roof || s.roof, W.roofH);
    B.boxF(fr, 0, 0, y - 1.2, w, d, h + 1.2, cWall, cWall, true);
    B.boxF(fr, 0, 0, y + h - 0.35, w + 0.2, d + 0.2, 0.35, cTrim, cTrim, true);
    roofOn(B, fr, 0, 0, w, d, y + h, s.roof || 'hip', roofH, cRoof);
    if (s.windows !== false) windowsOn(B, fr, 0, 0, w, d, y, h - 0.35, s.floors, cWin, cTrim, s.shutters ? col3(s.shutters) : null, true, s.porch ? (s.porch.w || 6) / 2 + 0.4 : 1.1);
    // the front door
    { const dw = 0.7, Q = (a, yy) => fr.pt(a, d / 2 + 0.09, yy); B.quad(Q(-dw - 0.18, y), Q(dw + 0.18, y), Q(dw + 0.18, y + 2.9), Q(-dw - 0.18, y + 2.9), cTrim); B.quad(Q(-dw, y), Q(dw, y), Q(dw, y + 2.6), Q(-dw, y + 2.6), new THREE.Color(0x3b2b22)); }
    for (let i = 0; i < (s.chimneys || 0); i++) {
      const u = (i % 2 ? 1 : -1) * w * 0.3, v = i >= 2 ? d * 0.18 : -d * 0.05;
      B.boxF(fr, u, v, y + h, 1.1, 0.9, roofH + 1.4, col3(C.chimney || C.wall, 0x8e4a36), shadeC(col3(C.chimney || C.wall, 0x8e4a36), 0.6));
    }
    const Pc = s.porch;
    if (Pc) {
      const pw = Pc.w || 6, pd = Pc.d || 3, ph = Pc.h || Math.min(h, 4.5), cP = col3(Pc.colour, 0xf4f1ea), v0 = d / 2 + pd / 2, nC = Pc.columns || 4;
      B.boxF(fr, 0, v0, y - 0.2, pw, pd, 0.45, shadeC(cP, 0.9));   // the porch floor and step
      B.boxF(fr, 0, d / 2 + pd + 0.4, y - 0.2, pw * 0.7, 0.8, 0.22, shadeC(cP, 0.85));
      for (let k = 0; k < nC; k++) { const u = -pw / 2 + 0.35 + (pw - 0.7) * (nC === 1 ? 0.5 : k / (nC - 1)), p = fr.pt(u, d / 2 + pd - 0.35, 0); B.cyl(p[0], y + 0.25, p[2], 0.2, 0.17, ph - 0.25, 8, cP); }
      B.boxF(fr, 0, v0, y + ph, pw + 0.3, pd + 0.2, 0.45, cP);   // the entablature
      if (Pc.pediment) { const top = y + ph + 0.45 + Math.min(1.6, pw * 0.22), Q = (a, b, yy) => fr.pt(a, b, yy);
        B.tri(Q(-pw / 2 - 0.15, d / 2 + pd + 0.1, y + ph + 0.45), Q(pw / 2 + 0.15, d / 2 + pd + 0.1, y + ph + 0.45), Q(0, d / 2 + pd + 0.1, top), cP);
        B.quad(Q(pw / 2 + 0.25, d / 2 + pd + 0.15, y + ph + 0.45), Q(pw / 2 + 0.25, d / 2 - 0.2, y + ph + 0.45), Q(0, d / 2 - 0.2, top + 0.05), Q(0, d / 2 + pd + 0.15, top + 0.05), cRoof);
        B.quad(Q(-pw / 2 - 0.25, d / 2 - 0.2, y + ph + 0.45), Q(-pw / 2 - 0.25, d / 2 + pd + 0.15, y + ph + 0.45), Q(0, d / 2 + pd + 0.15, top + 0.05), Q(0, d / 2 - 0.2, top + 0.05), shadeC(cRoof, 0.9)); }
    }
    if (s.flagpole) {
      const p = fr.pt(-(Pc ? (Pc.w || 6) / 2 + 2.2 : w / 2 - 1.5), d / 2 + (Pc ? Pc.d || 3 : 0) + 2.5, 0), ph = 9;
      B.cyl(p[0], y, p[2], 0.07, 0.05, ph, 6, new THREE.Color(0xf4f4f0)); usFlag3(B, p[0], y + ph - 0.1, p[2], fr.c, fr.s, 2.1, 1.25);
    }
  }
  function footprintStruct(B, s, ground) {
    const P = s.p, n = P.length / 2; if (n < 3) return;
    let ce = 0, cn = 0, gy = 1e9; for (let i = 0; i < n; i++) { ce += P[2 * i] / n; cn += P[2 * i + 1] / n; }
    for (let i = 0; i < n; i++) gy = Math.min(gy, ground(P[2 * i], P[2 * i + 1]));
    const C = s.colours || {}, cWall = col3(C.wall, 0xe2dccd), cRoof = col3(C.roof, 0x5f5c55), cTrim = col3(C.trim, 0xf0ede4), h = s.h || 6, y0 = gy - 1, y1 = gy + h;
    // walls, the roof's outline turned to run anticlockwise (map frame)
    let ar = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; ar += P[2 * i] * P[2 * j + 1] - P[2 * j] * P[2 * i + 1]; }
    const idx = []; for (let i = 0; i < n; i++) idx.push(ar >= 0 ? i : n - 1 - i);
    const V = (i, y) => [P[2 * idx[i]], y, -P[2 * idx[i] + 1]];
    const winOk = !sceneryLight() && (s.name || h >= 10) && s.windows !== false, cWin = col3(C.window, 0x34414a);
    let nWin = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n; B.quad(V(i, y0), V(j, y0), V(j, y1), V(i, y1), cWall);
      if (winOk && nWin < 60) {
        const a = V(i, 0), b = V(j, 0), L = Math.hypot(b[0] - a[0], b[2] - a[2]); if (L < 4) continue;
        const ux = (b[0] - a[0]) / L, uz = (b[2] - a[2]) / L, nx = uz, nz = -ux, fl = Math.max(1, Math.round(h / 3.4)), k = Math.floor(L / 3.4);
        // outward normal (anticlockwise in the map is clockwise in course space)
        const sgn = 1;
        for (let q = 0; q < k && nWin < 60; q++) for (let f = 0; f < fl; f++) {
          const t = (q + 0.5) * L / k, cx = a[0] + ux * t + nx * 0.07 * sgn, cz = a[2] + uz * t + nz * 0.07 * sgn, yb = gy + f * h / fl + 0.9, yt = yb + h / fl * 0.45, hw = 0.55;
          (WINB.p || B).quad([cx - ux * hw, yb, cz - uz * hw], [cx + ux * hw, yb, cz + uz * hw], [cx + ux * hw, yt, cz + uz * hw], [cx - ux * hw, yt, cz - uz * hw], cWin); nWin++;
        }
      }
    }
    const v2 = []; for (let i = 0; i < n; i++) v2.push(new THREE.Vector2(P[2 * i], P[2 * i + 1]));
    let tri; try { tri = THREE.ShapeUtils.triangulateShape(v2, []); } catch (e) { tri = []; }
    if (s.roof === 'hip' && n <= 24) {
      // a hipped roof: the outline raised to a smaller copy of itself round its centre, then a cap
      let mn = 1e9; for (let i = 0; i < n; i++) { const j = (i + 1) % n; mn = Math.min(mn, Math.hypot(P[2 * i] - ce, P[2 * i + 1] - cn)); }
      const rH = s.roofH != null ? s.roofH : Math.min(4, mn * 0.55), k = clamp(1 - rH * 1.3 / Math.max(1, mn), 0.12, 0.85), top = y1 + rH;
      const T = (i) => [ce + (P[2 * idx[i]] - ce) * k, top, -(cn + (P[2 * idx[i] + 1] - cn) * k)];
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; B.quad(V(i, y1), V(j, y1), T(j), T(i), (i & 1) ? cRoof : shadeC(cRoof, 0.9)); }
      for (const [a, b, c] of tri) B.tri([ce + (P[2 * a] - ce) * k, top, -(cn + (P[2 * a + 1] - cn) * k)], [ce + (P[2 * b] - ce) * k, top, -(cn + (P[2 * b + 1] - cn) * k)], [ce + (P[2 * c] - ce) * k, top, -(cn + (P[2 * c + 1] - cn) * k)], cRoof);
    } else {
      for (const [a, b, c] of tri) B.tri([P[2 * a], y1 + 0.02, -P[2 * a + 1]], [P[2 * b], y1 + 0.02, -P[2 * b + 1]], [P[2 * c], y1 + 0.02, -P[2 * c + 1]], cRoof);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; B.quad(V(i, y1 - 0.3), V(j, y1 - 0.3), V(j, y1 + 0.35), V(i, y1 + 0.35), cTrim); }   // a parapet band
    }
  }
  /* ---- bridges, walls, nets, stands, towers, huts, houses, towns ---- */
  // a polyline in map metres walked in steps of `step` m: f(e, n, ux, un, len, along)
  function walkLine(P, step, f) {
    for (let i = 0; i + 3 < P.length; i += 2) {
      const e0 = P[i], n0 = P[i + 1], e1 = P[i + 2], n1 = P[i + 3], L = Math.hypot(e1 - e0, n1 - n0); if (L < 0.05) continue;
      const k = Math.max(1, Math.ceil(L / step));
      for (let j = 0; j < k; j++) f(e0 + (e1 - e0) * (j + 0.5) / k, n0 + (n1 - n0) * (j + 0.5) / k, (e1 - e0) / L, (n1 - n0) / L, L / k, i);
    }
  }
  function segBox(B, e, n, ue, un, len, y0, h, t, col, colTop) {   // a box along a segment's direction (map frame)
    const rot = Math.atan2(ue, un) / D2R;   // the segment's heading: its length along the frame's forward (v)
    B.boxF(frameAt(e, n, rot, y0), 0, 0, y0, t, len, h, col, colTop || col);
  }
  function bridgeStruct(B, s, ground, waterY) {
    const P = s.p; if (!P || P.length < 4) return;
    const e0 = P[0], n0 = P[1], e1 = P[P.length - 2], n1 = P[P.length - 1], L = Math.hypot(e1 - e0, n1 - n0); if (L < 1) return;
    const ue = (e1 - e0) / L, un = (n1 - n0) / L, w = s.w || 2.4, st = s.style || 'flat', C = s.colours || {};
    const deck = col3(C.deck, st === 'stone' ? 0xb4aa98 : st === 'arch' || st === 'truss' ? 0xb8352c : 0x8a7458), rail = col3(C.rail, st === 'arch' || st === 'truss' ? 0xc23b30 : st === 'stone' ? 0xa89e8c : 0x7a6650), pier = col3(C.pier, st === 'stone' ? 0x9c9282 : 0x6a5a48);
    const ya = ground(e0, n0) + 0.15, yb = ground(e1, n1) + 0.15, rise = s.rise != null ? s.rise : st === 'truss' ? 0.15 : st === 'arch' ? Math.min(2.2, L * 0.09) : st === 'stone' ? Math.min(2.6, L * 0.12) : 0.3;
    const N = Math.max(6, Math.ceil(L / 1.5)), yAt = (t) => lerp(ya, yb, t) + rise * Math.sin(Math.PI * t);
    const lo = Math.min(waterY != null ? waterY : 1e9, Math.min(ground(lerp(e0, e1, 0.5), lerp(n0, n1, 0.5)), ya, yb) - 0.5);
    const pt = (t, side, y) => [lerp(e0, e1, t) + side * un * w / 2, y, -(lerp(n0, n1, t) - side * ue * w / 2)];
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N, y0 = yAt(t0), y1 = yAt(t1);
      B.quad(pt(t0, -1, y0), pt(t1, -1, y1), pt(t1, 1, y1), pt(t0, 1, y0), deck);
      const th = st === 'stone' ? 0.9 : 0.25;
      B.quad(pt(t0, -1, y0 - th), pt(t0, 1, y0 - th), pt(t1, 1, y1 - th), pt(t1, -1, y1 - th), shadeC(deck, 0.7));
      for (const sd of [-1, 1]) {
        B.quad(pt(t0, sd, y0 - th), pt(t1, sd, y1 - th), pt(t1, sd, y1), pt(t0, sd, y0), shadeC(deck, 0.82));
        if (st === 'stone') { B.quad(pt(t0, sd, y0), pt(t1, sd, y1), pt(t1, sd, y1 + 0.75), pt(t0, sd, y0 + 0.75), rail); B.quad(pt(t0, sd * 0.86, y0 + 0.75), pt(t1, sd * 0.86, y1 + 0.75), pt(t1, sd, y1 + 0.75), pt(t0, sd, y0 + 0.75), shadeC(rail, 1.08)); }
        else if (st !== 'truss') { const a = pt(t0, sd, y0 + 1.0), b = pt(t1, sd, y1 + 1.0); B.quad(a, b, [b[0], b[1] + 0.12, b[2]], [a[0], a[1] + 0.12, a[2]], rail); if (st !== 'trestle' || i % 2 === 0) { const q = pt(t0, sd * 0.97, y0); B.cyl(q[0], y0, q[2], 0.07, 0.07, 1.05, 4, rail); } }
      }
    }
    // the stone arch's spandrel walls down to the water, trestle legs, small piers at the ends
    if (st === 'stone') {   // spandrel walls from the arch's curve up to the deck, solid at the ends (the abutments)
      const under = (t) => lo + (yAt(t) - 0.9 - lo) * Math.sqrt(Math.max(0, 1 - (2 * t - 1) * (2 * t - 1))) * 0.88;
      for (const sd of [-1, 1]) for (let i = 0; i < N; i++) { const t0 = i / N, t1 = (i + 1) / N; B.quad(pt(t0, sd, under(t0)), pt(t1, sd, under(t1)), pt(t1, sd, yAt(t1) - 0.9), pt(t0, sd, yAt(t0) - 0.9), shadeC(pier, 0.95)); B.quad(pt(t0, -1, under(t0)), pt(t0, 1, under(t0)), pt(t1, 1, under(t1)), pt(t1, -1, under(t1)), shadeC(pier, 0.55)); }
    }
    if (st === 'truss') {   // round 18: a red steel Warren pony truss each side (Franklin Bridge's bridge on 4 and the little one by 18), two crossed quads a bar
      const H = s.trussH || Math.min(3.2, Math.max(1.1, L * 0.16)), NP = Math.max(3, Math.round(L / Math.max(1.6, H * 1.1)));
      const bar = (a, b, r) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], dl = Math.hypot(dx, dy, dz) || 1;
        let ux = -dz, uz = dx, ul = Math.hypot(ux, uz); if (ul < 1e-3) { ux = 1; uz = 0; ul = 1; } ux *= r / ul; uz *= r / ul;
        const vx = (dy * uz) / dl, vy = (dz * ux - dx * uz) / dl, vz = (-dy * ux) / dl;
        B.quad([a[0] - ux, a[1], a[2] - uz], [b[0] - ux, b[1], b[2] - uz], [b[0] + ux, b[1], b[2] + uz], [a[0] + ux, a[1], a[2] + uz], rail);
        B.quad([a[0] - vx, a[1] - vy, a[2] - vz], [b[0] - vx, b[1] - vy, b[2] - vz], [b[0] + vx, b[1] + vy, b[2] + vz], [a[0] + vx, a[1] + vy, a[2] + vz], shadeC(rail, 0.85)); };
      const r = Math.min(0.16, 0.05 + L * 0.003);
      for (const sd of [-1, 1]) for (let i = 0; i < NP; i++) {
        const t0 = i / NP, t1 = (i + 1) / NP, tm = (t0 + t1) / 2, y0 = yAt(t0), y1 = yAt(t1), ym = yAt(tm);
        const b0 = pt(t0, sd, y0), b1 = pt(t1, sd, y1), top0 = pt(t0, sd, y0 + H), top1 = pt(t1, sd, y1 + H);
        bar(b0, b1, r); if (i > 0) bar(top0, top1, r); bar(pt(tm, sd, ym), pt(tm, sd, ym + H), r * 0.7);
        if (i === 0) bar(b0, top1, r * 1.1); else if (i === NP - 1) bar(top0, b1, r * 1.1); else bar(i % 2 ? b0 : top0, i % 2 ? top1 : b1, r * 0.8);
      }
    }
    if (st === 'trestle') for (let i = 1; i < N; i += 2) { const t = i / N; for (const sd of [-1, 1]) { const q = pt(t, sd * 0.8, 0); B.cyl(q[0], lo - 1, q[2], 0.16, 0.14, yAt(t) - lo + 0.8, 5, pier); } }
    for (const t of [0, 1]) for (const sd of [-1, 1]) { const q = pt(t, sd * 1.05, 0); B.cyl(q[0], yAt(t) - 1.2, q[2], 0.22, 0.2, st === 'truss' ? 1.25 : 2.4, 4, st === 'arch' ? rail : pier, rail); }
  }
  function wallStruct(B, s, ground) {
    const P = s.p; if (!P || P.length < 4) return;
    const st = s.style || 'stone', h = s.h || (st === 'hedge' ? 1.4 : st === 'fence' || st === 'rail' ? 1.2 : 1), t = s.t || (st === 'hedge' ? 1.2 : st === 'stone' ? 0.5 : 0.25);
    const col = col3(s.colour, st === 'hedge' ? 0x3f6c34 : st === 'stone' ? 0xa49a88 : st === 'bulkhead' ? 0x6b5640 : 0x8a7a66);
    if (st === 'fence' || st === 'rail') {
      // posts (three-sided) and the rails as thin flat bands (the material is double-sided), about 12 triangles every 3 m
      walkLine(P, 3, (e, n, ue, un, len) => { const y = ground(e, n), a = [e - ue * len / 2, n - un * len / 2], b = [e + ue * len / 2, n + un * len / 2], ya = ground(a[0], a[1]), yb = ground(b[0], b[1]);
        B.cyl(a[0], ya - 0.3, -a[1], 0.07, 0.06, h + 0.3, 3, col);
        for (const f of st === 'rail' ? [0.45, 0.9] : [0.35, 0.7, 1.05]) B.quad([a[0], ya + f * h - 0.05, -a[1]], [b[0], yb + f * h - 0.05, -b[1]], [b[0], yb + f * h + 0.05, -b[1]], [a[0], ya + f * h + 0.05, -a[1]], col); void y; });
      return;
    }
    const bulk = st === 'bulkhead' || st === 'timber';
    walkLine(P, 4, (e, n, ue, un, len) => {
      const y = ground(e, n), y0 = bulk ? y - 1.6 : y - 0.4;
      segBox(B, e, n, ue, un, len + (st === 'hedge' ? 0.4 : 0.05), y0, (bulk ? Math.max(h, 0.5) + 1.6 : h + 0.4) + (st === 'hedge' ? (hash2(e, n) - 0.5) * 0.25 : 0), t, st === 'hedge' ? shadeC(col, 0.92 + hash2(n, e) * 0.16) : col, st === 'stone' ? shadeC(col, 1.08) : null);
    });
  }
  function netStruct(B, NB, s, ground) {
    const P = s.p; if (!P || P.length < 4) return;
    const h = s.h || 20, every = s.every || 15, C = s.colours || {}, pole = col3(C.pole, 0x6d6f6c), net = col3(C.net, 0x2b2f2c);
    let prev = null;
    const put = (e, n) => { const y = ground(e, n), p = [e, y, -n]; B.cyl(e, y - 0.5, -n, 0.2, 0.14, h + 0.5, 6, pole);
      if (prev) { NB.quad([prev[0], prev[1] + 0.4, prev[2]], [p[0], p[1] + 0.4, p[2]], [p[0], p[1] + h - 0.2, p[2]], [prev[0], prev[1] + h - 0.2, prev[2]], net);
        // the top cable
        const L = Math.hypot(p[0] - prev[0], p[2] - prev[2]), ue = (p[0] - prev[0]) / L, un = -(p[2] - prev[2]) / L; segBox(B, (e + prev[0]) / 2, (n - prev[2]) / 2, ue, un, L, (y + prev[1]) / 2 + h - 0.12, 0.08, 0.06, pole); }
      prev = p; };
    for (let i = 0; i + 1 < P.length; i += 2) {
      if (i === 0) { put(P[0], P[1]); continue; }
      const e0 = P[i - 2], n0 = P[i - 1], e1 = P[i], n1 = P[i + 1], L = Math.hypot(e1 - e0, n1 - n0), k = Math.max(1, Math.round(L / every));
      for (let j = 1; j <= k; j++) put(lerp(e0, e1, j / k), lerp(n0, n1, j / k));
    }
  }
  function standStruct(B, s, ground) {
    const y = ground(s.e, s.n), fr = frameAt(s.e, s.n, s.rot, y), C = s.colours || {}, w = s.w || 30, d = s.d || 10, h = s.h || 6;
    const seat = col3(C.seat, 0x2f5641), frame = col3(C.frame, 0xd9d6cc), roof = col3(C.roof, 0xf2efe6), rows = Math.max(3, Math.round(d / 1.2));
    for (let r = 0; r < rows; r++) { const v = d / 2 - (r + 0.5) * d / rows, yy = y + (r + 1) * h / rows; B.boxF(fr, 0, v, yy - 0.3, w, d / rows, 0.3, r & 1 ? seat : shadeC(seat, 1.12)); B.boxF(fr, 0, v + d / rows / 2, y, w, 0.08, (r + 1) * h / rows - 0.3, shadeC(frame, 0.8)); }
    for (const u of [-w / 2, w / 2]) B.boxF(fr, u, 0, y, 0.25, d, h + 0.2, frame);
    if (s.roof) { for (const u of [-w / 2 + 0.3, w / 2 - 0.3]) B.boxF(fr, u, -d / 2 + 0.3, y + h, 0.3, 0.3, 3.2, frame); B.boxF(fr, 0, 0, y + h + 3.2, w + 0.6, d + 1, 0.35, roof); }
    if (s.board) { B.boxF(fr, 0, -d / 2 - 0.4, y, w * 0.9, 0.6, h + 3.5, col3(s.board, 0x1f3a2a)); }
  }
  function towerStruct(B, s, ground) {
    const y = ground(s.e, s.n), h = s.h || 20, r = s.r || 1, col = col3(s.colour, 0x9a9ea2), st = s.style || 'mast', x = s.e, z = -s.n;
    if (st === 'lighthouse') { B.cyl(x, y - 0.5, z, r, r * 0.75, h * 0.85, 10, col); B.cyl(x, y + h * 0.85, z, r * 0.8, r * 0.8, h * 0.1, 8, new THREE.Color(0xf0e6c0)); B.cyl(x, y + h * 0.95, z, r * 0.9, 0, h * 0.08, 8, new THREE.Color(0xb3322b)); }
    else if (st === 'spire') { const fr = frameAt(s.e, s.n, s.rot || 0, y); B.boxF(fr, 0, 0, y - 0.5, r * 2, r * 2, h * 0.62, col); B.cyl(x, y + h * 0.62, z, r * 1.25, 0, h * 0.38, 4, shadeC(col, 0.85)); }
    else if (st === 'chimney') B.cyl(x, y - 0.5, z, r, r * 0.8, h, 8, col, shadeC(col, 0.4));
    else if (st === 'water') { for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.785; B.cyl(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0.25, 0.2, h * 0.7, 4, shadeC(col, 0.8)); } B.cyl(x, y + h * 0.7, z, r * 1.4, r * 1.4, h * 0.3, 12, col, col); }
    else { B.cyl(x, y - 0.5, z, Math.min(r, 0.9), Math.min(r, 0.9) * 0.35, h, 6, col); for (const f of [0.82, 0.92]) B.cyl(x, y + h * f, z, 0.9, 0.9, 0.5, 6, shadeC(col, 0.85)); }
  }
  function shelterStruct(B, s, ground) {
    const y = ground(s.e, s.n), fr = frameAt(s.e, s.n, s.rot, y), C = s.colours || {}, w = s.w || 4, d = s.d || 3, h = s.h || 2.8, st = s.style || 'hut';
    const wall = col3(C.wall, st === 'tent' ? 0xf4f2ec : 0xd8cdb4), roof = col3(C.roof, st === 'tent' ? 0xf4f2ec : 0x5d4b3a);
    if (st === 'pergola') {
      for (const u of [-w / 2, -w / 6, w / 6, w / 2]) for (const v of [-d / 2, d / 2]) { const p = fr.pt(u, v, 0); B.cyl(p[0], y, p[2], 0.2, 0.18, h, 8, wall); }
      for (let k = 0; k <= 8; k++) B.boxF(fr, -w / 2 + w * k / 8, 0, y + h, 0.14, d + 0.6, 0.22, roof);
      for (const v of [-d / 2, d / 2]) B.boxF(fr, 0, v, y + h - 0.25, w + 0.6, 0.25, 0.25, wall);
      return;
    }
    B.boxF(fr, 0, 0, y - 0.5, w, d, h + 0.5, wall);
    if (st === 'tent') { const P = (a, b, yy) => fr.pt(a, b, yy), top = y + h + Math.min(w, d) * 0.45; B.tri(P(-w / 2, -d / 2, y + h), P(w / 2, -d / 2, y + h), P(0, 0, top), roof); B.tri(P(w / 2, -d / 2, y + h), P(w / 2, d / 2, y + h), P(0, 0, top), shadeC(roof, 0.92)); B.tri(P(w / 2, d / 2, y + h), P(-w / 2, d / 2, y + h), P(0, 0, top), roof); B.tri(P(-w / 2, d / 2, y + h), P(-w / 2, -d / 2, y + h), P(0, 0, top), shadeC(roof, 0.92)); }
    else roofOn(B, fr, 0, 0, w, d, y + h, s.roof === 'flat' ? 'flat' : s.roof === 'gable' ? 'gable' : 'hip', Math.min(w, d) * 0.3, roof, 0.35);
    const Q = (a, yy) => fr.pt(a, d / 2 + 0.05, yy); if (st !== 'tent') B.quad(Q(-0.5, y), Q(0.5, y), Q(0.5, y + 2), Q(-0.5, y + 2), new THREE.Color(0x3b2f26));
  }
  function houseAt(B, e, n, rot, w, d, h, roof, cw, cr, ground, trees, rnd, leaves) {
    const y = ground(e, n), fr = frameAt(e, n, rot, y);
    B.boxF(fr, 0, 0, y - 0.8, w, d, h + 0.8, cw, cw, true);
    roofOn(B, fr, 0, 0, w, d, y + h, roof || 'hip', Math.min(w, d) * 0.3, cr, 0.4);
    if (!sceneryLight()) { const Q = (a, yy) => fr.pt(a, d / 2 + 0.05, yy), win = new THREE.Color(0x36434a); for (const a of [-w * 0.3, w * 0.3]) B.quad(Q(a - 0.6, y + 1.1), Q(a + 0.6, y + 1.1), Q(a + 0.6, y + 2.2), Q(a - 0.6, y + 2.2), win); B.quad(Q(-0.5, y), Q(0.5, y), Q(0.5, y + 2.1), Q(-0.5, y + 2.1), new THREE.Color(0x4a3a2e)); }
    for (let k = 0; k < (trees || 0); k++) { const a = rnd() * 6.283, r = Math.max(w, d) * 0.6 + 3 + rnd() * 4, te = e + Math.cos(a) * r, tn = n + Math.sin(a) * r, ty = ground(te, tn), cr2 = 2 + rnd() * 2.5, c = new THREE.Color(leaves[(rnd() * leaves.length) | 0]);
      B.cyl(te, ty, -tn, 0.22, 0.18, 2.5 + cr2 * 0.6, 3, new THREE.Color(0x5b4a3a)); octAt(B, te, ty + 2.5 + cr2 * 1.2, -tn, cr2, c); }
  }
  // a faceted ball (an octahedron split once), for yard trees and far tree tops
  const ICO = (() => { const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position.array; return Array.from(p); })();
  function octAt(B, x, y, z, r, c) { const V = [[r, 0, 0], [0, 0, r], [-r, 0, 0], [0, 0, -r]]; for (let i = 0; i < 4; i++) { const a = V[i], b = V[(i + 1) % 4]; B.tri([x + a[0], y, z + a[2]], [x + b[0], y, z + b[2]], [x, y + r * 0.9, z], c); B.tri([x + b[0], y, z + b[2]], [x + a[0], y, z + a[2]], [x, y - r * 0.8, z], shadeC(c, 0.72)); } }
  function icoAt(B, x, y, z, r, c) { for (let i = 0; i < ICO.length; i += 9) { const k = 0.82 + 0.3 * ((ICO[i + 1] + ICO[i + 4] + ICO[i + 7]) / 3 + 1) / 2; const cc = shadeC(c, k); B.tri([x + ICO[i] * r, y + ICO[i + 1] * r * 0.9, z + ICO[i + 2] * r], [x + ICO[i + 3] * r, y + ICO[i + 4] * r * 0.9, z + ICO[i + 5] * r], [x + ICO[i + 6] * r, y + ICO[i + 7] * r * 0.9, z + ICO[i + 8] * r], cc); } }
  function housesStruct(B, s, ground, th, rnd) {
    const P = s.p; if (!P || P.length < 4) return;
    const C = s.colours || {}, walls = (C.walls || ['#e8e2d4']).map((v) => col3(v)), roofs = (C.roofs || ['#6a5f55']).map((v) => col3(v)), H = s.h || [5, 7], SZ = s.size || [9, 14], N = s.n || 10;
    const one = (e, n, rot) => { const w = lerp(SZ[0], SZ[1], rnd()), d = w * lerp(0.65, 0.9, rnd()); houseAt(B, e, n, rot, w, d, lerp(H[0], H[1], rnd()), s.roof, walls[(rnd() * walls.length) | 0], roofs[(rnd() * roofs.length) | 0], ground, Math.min(1, Math.round((s.trees || 0) / Math.max(1, N) + rnd() * 0.4)), rnd, th.leaves); };
    if (s.area) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < P.length; i += 2) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); }
      const poly = E.mapPoly(P, 1);
      for (let k = 0, tries = 0; k < N && tries < N * 20; tries++) { const e = lerp(x0, x1, rnd()), n = lerp(y0, y1, rnd()); if (E.sdPoly(poly, e, n, 0) > -3) continue; one(e, n, rnd() * 360); k++; }
    } else {
      let L = 0; for (let i = 0; i + 3 < P.length; i += 2) L += Math.hypot(P[i + 2] - P[i], P[i + 3] - P[i + 1]);
      const gap = L / Math.max(1, N); let acc = gap / 2;
      for (let i = 0; i + 3 < P.length; i += 2) {
        const e0 = P[i], n0 = P[i + 1], e1 = P[i + 2], n1 = P[i + 3], l = Math.hypot(e1 - e0, n1 - n0); if (l < 0.1) continue;
        while (acc < l) { const t = acc / l, rot = Math.atan2(e1 - e0, n1 - n0) / D2R + 90 + (s.side === 'left' ? 180 : 0); one(lerp(e0, e1, t) + (rnd() - 0.5) * 3, lerp(n0, n1, t) + (rnd() - 0.5) * 3, rot); acc += gap * lerp(0.8, 1.2, rnd()); }
        acc -= l;
      }
    }
  }
  function townStruct(B, s, ground, rnd) {
    const P = s.p; if (!P || P.length < 4) return;
    const C = s.colours || {}, walls = [].concat(C.walls || C.wall || ['#c9b08a']).map((v) => col3(v)), roofs = [].concat(C.roofs || C.roof || ['#4b4e55']).map((v) => col3(v)), H = s.h || [8, 13], dp = s.depth || 10;
    for (let i = 0; i + 3 < P.length; i += 2) {
      const e0 = P[i], n0 = P[i + 1], e1 = P[i + 2], n1 = P[i + 3], l = Math.hypot(e1 - e0, n1 - n0); if (l < 2) continue;
      const rot = Math.atan2(e1 - e0, n1 - n0) / D2R + 90; let t = 0;
      while (t < l) { const seg = Math.min(l - t, lerp(7, 13, rnd())), c = (t + seg / 2) / l, e = lerp(e0, e1, c), n = lerp(n0, n1, c), y = ground(e, n), h = lerp(H[0], H[1], rnd()), fr = frameAt(e, n, rot, y), cw = walls[(rnd() * walls.length) | 0], cr = roofs[(rnd() * roofs.length) | 0];
        B.boxF(fr, 0, 0, y - 1, seg + 0.05, dp, h + 1, cw, cw, true); roofOn(B, fr, 0, 0, seg, dp, y + h, 'gable', dp * 0.32, cr, 0.25);
        if (!sceneryLight()) windowsOn(B, fr, 0, 0, seg, dp, y, h, Math.max(2, Math.round(h / 3.2)), new THREE.Color(0x36434a), null, null, false, 0);
        if (rnd() < 0.5) B.boxF(fr, seg * 0.35, 0, y + h, 0.8, 1.4, dp * 0.32 + 1.3, shadeC(cw, 0.85));
        t += seg; }
    }
  }
  function plazaStruct(B, s, ground) {
    const P = s.p; if (!P || P.length < 6) return;
    const n = P.length / 2; let ce = 0, cn = 0, gy = 1e9; for (let i = 0; i < n; i++) { ce += P[2 * i] / n; cn += P[2 * i + 1] / n; gy = Math.min(gy, ground(P[2 * i], P[2 * i + 1])); }
    const top = gy + 0.18, cP = col3(s.colour, 0xcfc8ba), cE = col3(s.edge, 0xa14c35);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = [P[2 * i], top, -P[2 * i + 1]], Bv = [P[2 * j], top, -P[2 * j + 1]];
      B.quad([A[0], gy - 0.3, A[2]], [Bv[0], gy - 0.3, Bv[2]], Bv, A, cE);
      const k = 0.88, Ai = [ce + (A[0] - ce) * k, top + 0.005, -(cn + (-A[2] - cn) * k)], Bi = [ce + (Bv[0] - ce) * k, top + 0.005, -(cn + (-Bv[2] - cn) * k)];
      B.quad(A, Bv, Bi, Ai, cE); B.tri(Ai, Bi, [ce, top + 0.005, -cn], (i & 1) ? cP : shadeC(cP, 0.95)); }
    if (s.pedestal) { const pd = s.pedestal, pc = col3(pd.colour, 0xa14c35); B.cyl(ce, top, -cn, (pd.r || 0.7) * 1.3, (pd.r || 0.7) * 1.3, 0.25, 8, shadeC(pc, 0.9)); B.cyl(ce, top + 0.25, -cn, pd.r || 0.7, (pd.r || 0.7) * 0.85, pd.h || 1.2, 8, pc, col3('#d8d0c0')); }
  }
  function cartAt(B, e, n, heading, ground, k) {
    const y = ground(e, n), fr = frameAt(e, n, heading, y), white = new THREE.Color(0xf2f0ea), dark = new THREE.Color(0x2a2c2b), seat = new THREE.Color(k ? 0x2f5641 : 0x3a3f44);
    B.boxF(fr, 0, 0, y + 0.3, 1.2, 2.35, 0.55, white);           // the body
    B.boxF(fr, 0, 0.75, y + 0.85, 1.15, 0.7, 0.25, white);       // the front cowl
    B.boxF(fr, 0, -0.25, y + 0.85, 1.1, 0.55, 0.22, seat); B.boxF(fr, 0, -0.55, y + 1.05, 1.1, 0.12, 0.6, seat);
    B.boxF(fr, 0, -0.95, y + 0.85, 1.0, 0.5, 0.75, new THREE.Color(0x3a3a38));   // the bag well
    for (const [u, v] of [[-0.52, 0.55], [0.52, 0.55], [-0.52, -0.62], [0.52, -0.62]]) B.boxF(fr, u, v, y + 1.1, 0.06, 0.06, 0.95, dark);
    B.boxF(fr, 0, 0, y + 2.02, 1.3, 1.6, 0.08, white);           // the roof
    for (const [u, v] of [[-0.62, 0.72], [0.62, 0.72], [-0.62, -0.72], [0.62, -0.72]]) B.boxF(fr, u, v, y, 0.16, 0.44, 0.44, dark);
  }
  function roadRibbon(RB, s, ground, inSurvey) {
    const P = s.p; if (!P || P.length < 4) return;
    const w = s.w || 7, col = col3(s.colour, 0x5a5c5e), line = s.line ? col3(s.line) : null;
    walkLine(P, 6, (e, n, ue, un, len) => {
      if (inSurvey(e, n, 2)) return;   // inside the survey the road is painted into the ground picture
      const a0 = [e - ue * len / 2, n - un * len / 2], a1 = [e + ue * len / 2, n + un * len / 2], nx = un, nz = -ue;
      const y0 = ground(a0[0], a0[1]) + 0.12, y1 = ground(a1[0], a1[1]) + 0.12;
      RB.quad([a0[0] - nx * w / 2, y0, -(a0[1] - nz * w / 2)], [a1[0] - nx * w / 2, y1, -(a1[1] - nz * w / 2)], [a1[0] + nx * w / 2, y1, -(a1[1] + nz * w / 2)], [a0[0] + nx * w / 2, y0, -(a0[1] + nz * w / 2)], col);
      if (line) RB.quad([a0[0] - nx * 0.1, y0 + 0.01, -(a0[1] - nz * 0.1)], [a1[0] - nx * 0.1, y1 + 0.01, -(a1[1] - nz * 0.1)], [a1[0] + nx * 0.1, y1 + 0.01, -(a1[1] + nz * 0.1)], [a0[0] + nx * 0.1, y0 + 0.01, -(a0[1] + nz * 0.1)], line);
    });
  }
  /* ---- round 18: the tree kits (scenery/FORMAT.md). Each crown fits a unit ball round its centre (cones: the round 10 pine's
     frame, 0..1 up); the instance scales it by the survey's crown (engine kitShape). Grey vertex shading, tinted per tree ---- */
  function lobes(seed, L, shade) {   // L: [x, y, z, r, sy] lobes merged
    const r = E.mulberry32(seed), parts = [];
    for (const [x, y, z, rad, sy] of L) { const g = new THREE.IcosahedronGeometry(1, 1); g.scale(rad, rad * (sy || 0.85) * (0.9 + r() * 0.2), rad); g.translate(x, y, z); parts.push(g); }
    return shadeFaces(mergeGeos(parts), shade || ((x, y, z, nx, ny, nz, f) => (0.66 + 0.42 * E.smoothstep(-0.9, 0.8, y)) * (0.89 + 0.2 * hash2(f * 1.7, seed))));
  }
  function ringLobes(seed, n, R, y0, y1, r0, r1, sy, extra) {
    const r = E.mulberry32(seed), L = extra ? extra.slice() : [];
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r() * 0.6, rr = R * (0.75 + r() * 0.3); L.push([Math.cos(a) * rr, lerp(y0, y1, r()), Math.sin(a) * rr, lerp(r0, r1, r()), sy]); }
    return L;
  }
  function tplFlame(seed, tiers, wK) {   // a narrow column of drooping tiers (eastern red cedar), the pine's frame
    const r = E.mulberry32(seed), T = [], N = 9;
    for (let i = 0; i < tiers; i++) {
      const t0 = i / tiers, R = Math.sin(Math.PI * Math.min(1, 0.18 + t0 * 0.95)) * wK * (1 - t0 * 0.35) + 0.05, y0 = t0 * 0.86, y1 = y0 + 0.2, ph = r() * 3, tip = [0, y1 + 0.04, 0], P = [];
      for (let k = 0; k < N; k++) { const a = ph + k / N * 6.2832, o = k & 1, q = R * (o ? 0.75 : 1) * (0.9 + r() * 0.2); P.push([Math.cos(a) * q, y0 + (o ? 0.04 : -0.01), Math.sin(a) * q]); }
      for (let k = 0; k < N; k++) { const a = P[k], b = P[(k + 1) % N]; T.push(...b, ...a, ...tip, ...a, ...b, 0, y0 + 0.06, 0); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(T), 3)); g.computeVertexNormals();
    return shadeFaces(g, (x, y, z, nx, ny, nz, f) => (ny < 0 ? 0.48 : 0.72 + 0.3 * y) * (0.9 + 0.2 * hash2(f, seed)));
  }
  function tplFronds(seed, n, droop, len, wid, up) {   // palm fronds: arching blades from the head (y 0.25), drooping to the tips
    const r = E.mulberry32(seed), T = [], seg = 5;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.2832 + r() * 0.3, el = (up ? lerp(-0.2, 1.1, r()) : lerp(0.15, 0.75, r())), L = len * (0.8 + r() * 0.3), ca = Math.cos(a), sa = Math.sin(a);
      const pts = []; for (let k = 0; k <= seg; k++) { const t = k / seg, d = L * t, y = 0.25 + Math.sin(el) * d - droop * t * t * L; pts.push([ca * d * Math.cos(el * 0.4), y, sa * d * Math.cos(el * 0.4)]); }
      for (let k = 0; k < seg; k++) { const w0 = wid * Math.sin(Math.PI * Math.min(1, (k + 0.2) / seg)), w1 = wid * Math.sin(Math.PI * Math.min(1, (k + 1.2) / seg)) * (k === seg - 1 ? 0.2 : 1), A = pts[k], B = pts[k + 1];
        const px = -sa, pz = ca;
        T.push(A[0] - px * w0, A[1] - 0.02, A[2] - pz * w0, B[0] - px * w1, B[1] - 0.02, B[2] - pz * w1, B[0], B[1] + 0.03, B[2]);
        T.push(A[0] - px * w0, A[1] - 0.02, A[2] - pz * w0, B[0], B[1] + 0.03, B[2], A[0], A[1] + 0.03, A[2]);
        T.push(A[0], A[1] + 0.03, A[2], B[0], B[1] + 0.03, B[2], B[0] + px * w1, B[1] - 0.02, B[2] + pz * w1);
        T.push(A[0], A[1] + 0.03, A[2], B[0] + px * w1, B[1] - 0.02, B[2] + pz * w1, A[0] + px * w0, A[1] - 0.02, A[2] + pz * w0); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(T), 3)); g.computeVertexNormals();
    return shadeFaces(g, (x, y, z, nx, ny, nz, f) => (0.7 + 0.3 * Math.abs(ny)) * (0.88 + 0.24 * hash2(f, seed)));
  }
  function withPart(geo, part, k) {   // merge a second piece (a limb, a crownshaft) shaded by k into a crown template
    const pc = part.attributes.position.count, col = new Float32Array(pc * 3); for (let i = 0; i < pc * 3; i++) col[i] = k;
    part.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const a = geo.attributes.position.array, ca = geo.attributes.color.array, b = part.attributes.position.array, cb = part.attributes.color.array;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from([...a, ...b]), 3)); g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from([...ca, ...cb]), 3));
    g.computeVertexNormals(); SHARED.add(g); return g;
  }
  function limbs(L, r0) {   // limbs from under the crown (0, -0.9, 0) out to each tuft
    const parts = [], up = new V3(0, 1, 0);
    for (const [x, y, z] of L) { const d = new V3(x, y + 0.9, z), len = d.length(), g = new THREE.CylinderGeometry(r0 * 0.6, r0, len, 4, 1, true); g.translate(0, len / 2, 0); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize()))); g.translate(0, -0.9, 0); parts.push(g.toNonIndexed()); }
    return mergeGeos(parts);
  }
  const KIT_TPL = (() => {
    const T = {};
    T['oak-round'] = TPL.canopy;
    T.sycamore = [0, 1, 2].map((i) => lobes(901 + i, ringLobes(911 + i, 4, 0.48, -0.25, 0.4, 0.34, 0.5, 0.8, [[0, 0.05, 0, 0.62, 0.8]])));
    T.magnolia = [0, 1].map((i) => lobes(931 + i, [[0, -0.35, 0, 0.78, 0.7], [0.15, 0.15, 0.1, 0.6, 0.8], [-0.1, 0.55, -0.05, 0.42, 0.85], [0, 0.85, 0, 0.2, 1]], (x, y, z, nx, ny, nz, f) => (0.6 + 0.38 * E.smoothstep(-0.9, 0.9, y)) * (0.86 + 0.3 * hash2(f, 931 + i)) * (ny > 0.5 ? 1.12 : 1)));
    T.flowering = [0, 1].map((i) => tplCanopy(951 + i * 7, 4));
    T.willow = [0, 1].map((i) => {   // a weeping crown: a low dome with long hanging lobes round its rim
      const r = E.mulberry32(977 + i), L = [[0, 0.3, 0, 0.62, 0.6], [0.2, 0.45, -0.1, 0.4, 0.7]];
      for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283 + r() * 0.5, d = 0.62 + r() * 0.15; L.push([Math.cos(a) * d, -0.25 - r() * 0.2, Math.sin(a) * d, 0.26 + r() * 0.08, 2.4]); }
      return lobes(971 + i, L, (x, y, z, nx, ny, nz, f) => (0.62 + 0.4 * E.smoothstep(-1, 0.6, y)) * (0.88 + 0.22 * hash2(f, 971 + i)));
    });
    T['cedar-column'] = [0, 1].map((i) => tplFlame(1001 + i * 5, 8, 0.95));
    T['pine-cone'] = TPL.pine;
    T['pine-tall'] = [0, 1, 2].map((i) => lobes(1021 + i, ringLobes(1025 + i, 3, 0.5, -0.2, 0.3, 0.38, 0.52, 0.62, [[0, 0.1, 0, 0.5, 0.6]])));
    T['monterey-pine'] = [0, 1].map((i) => lobes(1041 + i, ringLobes(1045 + i, 5, 0.55, -0.35, 0.45, 0.34, 0.5, 0.7, [[0, 0.2, 0, 0.6, 0.7]]), (x, y, z, nx, ny, nz, f) => (0.58 + 0.42 * E.smoothstep(-0.9, 0.7, y)) * (0.84 + 0.3 * hash2(f * 2.3, 1041 + i))));
    T['cypress-windswept'] = [0, 1].map((i) => { const r = E.mulberry32(1061 + i), L = []; for (let k = 0; k < 5; k++) { const t = k / 4; L.push([lerp(-0.45, 0.4, t) + (r() - 0.5) * 0.3, lerp(-0.55, 0.65, t) + (r() - 0.5) * 0.1, (r() - 0.5) * 0.5, lerp(0.62, 0.42, t) * (0.85 + r() * 0.3), 0.32]); } L.push([0.1, 0.72, 0, 0.7, 0.22]); return lobes(1065 + i, L); });
    T['torrey-pine'] = [0, 1].map((i) => { const r = E.mulberry32(1081 + i), L = []; for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + r(), d = 0.45 + r() * 0.4; L.push([Math.cos(a) * d, -0.2 + r() * 0.65, Math.sin(a) * d, 0.26 + r() * 0.14, 0.6]); }
      return withPart(lobes(1085 + i, L), limbs(L, 0.07), 0.42); });
    T['live-oak'] = [0, 1, 2].map((i) => lobes(1101 + i, ringLobes(1105 + i, 5, 0.62, -0.3, 0.25, 0.36, 0.5, 0.55, [[0, 0.1, 0, 0.6, 0.55]])));
    T.eucalyptus = [0, 1].map((i) => { const r = E.mulberry32(1121 + i), L = []; for (let k = 0; k < 6; k++) { const a = k * 2.4 + r(), d = 0.35 + r() * 0.45; L.push([Math.cos(a) * d, lerp(-0.6, 0.7, k / 5), Math.sin(a) * d, 0.28 + r() * 0.16, 1.1]); }
      return withPart(lobes(1125 + i, L, (x, y, z, nx, ny, nz, f) => (0.7 + 0.3 * E.smoothstep(-1, 0.8, y)) * (0.86 + 0.26 * hash2(f, 1125 + i))), limbs(L.slice(0, 4), 0.05), 1.6); });
    T['tea-tree'] = [0, 1].map((i) => lobes(1141 + i, ringLobes(1145 + i, 4, 0.5, -0.3, 0.3, 0.35, 0.5, 0.7, [[0, 0, 0, 0.6, 0.7]])));
    T['palm-sabal'] = [0, 1].map((i) => tplFronds(1161 + i, 22, 0.25, 0.85, 0.16, true));
    T['palm-royal'] = [0, 1].map((i) => withPart(tplFronds(1181 + i, 14, 0.9, 1.05, 0.13), new THREE.CylinderGeometry(0.11, 0.13, 0.7, 8, 1, true).translate(0, -0.15, 0).toNonIndexed(), 0.85));
    T['palm-coconut'] = [0, 1].map((i) => tplFronds(1201 + i, 13, 1.0, 1.1, 0.13));
    T['palm-fan'] = [0, 1].map((i) => tplFronds(1221 + i, 18, 0.15, 0.7, 0.2, true));
    T.gorse = [0, 1].map((i) => lobes(1241 + i, ringLobes(1245 + i, 4, 0.5, -0.15, 0.2, 0.36, 0.5, 0.7, [[0, 0, 0, 0.6, 0.7]])));
    T.shrub = TPL.shrub;
    return T;
  })();
  const KIT_EXTRA = {
    bloom: (() => { const r = E.mulberry32(1301), parts = []; for (let i = 0; i < 26; i++) { const a = r() * 6.283, el = lerp(-0.35, 1.2, r()), g = new THREE.IcosahedronGeometry(0.15 + r() * 0.07, 0); g.translate(Math.cos(a) * Math.cos(el) * 0.93, Math.sin(el) * 0.85, Math.sin(a) * Math.cos(el) * 0.93); parts.push(g); } return shadeFaces(mergeGeos(parts), (x, y) => 0.85 + 0.2 * y); })(),
    moss: (() => { const r = E.mulberry32(1321), T = []; for (let i = 0; i < 16; i++) { const a = r() * 6.283, d = 0.25 + r() * 0.6, x = Math.cos(a) * d, z = Math.sin(a) * d, y0 = -0.2 - r() * 0.2, y1 = y0 - 0.35 - r() * 0.3, w = 0.06; T.push(x - w, y0, z, x + w, y0, z, x, y1, z, x, y0, z - w, x, y0, z + w, x, y1, z); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(T), 3)); g.computeVertexNormals(); return shadeFaces(g, () => 1); })(),
    trunkPalm: shadeFaces(mergeGeos([new THREE.CylinderGeometry(0.72, 1, 1, 7, 6, true).translate(0, 0.5, 0)]), (x, y, z, nx, ny, nz, f) => (0.6 + 0.3 * y) * (((f >> 3) & 1) ? 0.85 : 1.05)),
  };
  const PINEKITS = { 'cedar-column': 1, 'pine-cone': 1 }, PALMS = { 'palm-sabal': 1, 'palm-royal': 1, 'palm-coconut': 1, 'palm-fan': 1 };
  // round 18: one surveyed tree with a kit, as plant instances (crown, trunk, blooms, moss) and its painted shadow
  function kitTree(P, SH, t, th, S, rnd) {
    const Q = (S && S.trees && t.rule >= 0 && S.trees[t.rule]) || {}, kit = t.kit, ry = t.rnd * 6.283;
    const fol = Q.foliage && Q.foliage.length ? Q.foliage : null, pickF = () => (fol ? hexN(fol[Math.floor(rnd() * fol.length) % fol.length]) : th.leaves[Math.floor(rnd() * th.leaves.length) % th.leaves.length]);
    const trunkC = hexN(Q.trunk, kit === 'sycamore' ? 0xddd6c8 : kit === 'eucalyptus' ? 0xcfc6b4 : kit === 'palm-royal' ? 0xc9c3b4 : th.trunk);
    const vars = KIT_TPL[kit] || TPL.canopy, vi = Math.floor(t.rnd * 97) % vars.length;
    let lean = 0, leanA = 0;
    if (Q.lean || kit === 'palm-coconut') { lean = (Q.lean != null ? Q.lean : 9 + t.rnd * 8) * D2R; leanA = (Q.leanAz != null ? Q.leanAz : t.rnd * 360) * D2R; }
    // the lean's direction in the hole frame: a bearing in the map turned like the hole (hole.real.frame)
    let lx = 0, lz = 0; if (lean) { const F = G.hole && G.hole.real && G.hole.real.frame; const be = Math.sin(leanA), bn = Math.cos(leanA); lx = F ? -be * F.fN + bn * F.fE : be; lz = F ? be * F.fE + bn * F.fN : bn; }
    const tilt = (yh) => ({ x: lx * Math.sin(lean) * yh, z: lz * Math.sin(lean) * yh });
    if (PINEKITS[kit]) {
      P.push({ g: 'trunk', x: t.x, y: t.y - 0.3, z: t.z, ry, sx: t.trunkR, sy: t.trunkH + t.ch * 0.3, sz: t.trunkR, c: trunkC, v: 0.12 });
      P.push({ g: 'K' + kit + '|' + vi, x: t.x, y: t.y + t.trunkH * 0.75, z: t.z, ry, sx: t.cr, sy: t.ch, sz: t.cr, c: pickF(), v: 0.1, pine: true });
      SH.push({ x: t.x, z: t.z, h: t.trunkH + t.ch * 0.35, r: t.cr * 0.7, e: t.ch * 0.45, t: t.trunkR });
      return;
    }
    const cy = t.cy, cr = t.cr, ey = t.ey || 1, top = tilt(cy);
    if (t.trunkR > 0) {
      const tk = PALMS[kit] ? 'trunkPalm' : 'trunk';
      P.push({ g: tk, x: t.x, y: t.y - 0.3, z: t.z, ry, sx: t.trunkR, sy: cy + 0.3 - (PALMS[kit] ? cr * ey * 0.2 : cr * ey * 0.25), sz: t.trunkR, c: trunkC, v: 0.1, tx: lx * Math.sin(lean), tz: lz * Math.sin(lean) });
    }
    const c = kit === 'flowering' && Q.bloom && rnd() < 0.55 ? hexN(Q.bloom) : pickF();
    P.push({ g: 'K' + kit + '|' + vi, x: t.x + top.x, y: t.y + cy, z: t.z + top.z, ry, sx: cr, sy: cr * ey, sz: cr, c, v: 0.12 });
    if (Q.bloom && (kit === 'flowering' || kit === 'gorse' || kit === 'magnolia')) P.push({ g: 'Xbloom', x: t.x + top.x, y: t.y + cy, z: t.z + top.z, ry, sx: cr * 1.02, sy: cr * ey * 1.02, sz: cr * 1.02, c: hexN(Q.bloom), v: 0.08 });
    if (Q.moss && kit === 'live-oak') P.push({ g: 'Xmoss', x: t.x + top.x, y: t.y + cy, z: t.z + top.z, ry, sx: cr, sy: cr * ey * 1.4, sz: cr, c: 0x9aa58a, v: 0.08 });
    SH.push({ x: t.x + top.x * 0.5, z: t.z + top.z * 0.5, h: cy, r: cr * 0.95, e: cr * ey * 0.9, t: t.trunkR });
  }
  /* ---- round 18: the course's own meshes, built once (structures, nets, roads beyond the survey, carts, the ground picture of the
     whole course, the land out to the horizon), and the lists each hole needs (paths, paint, far trees) ---- */
  // round 26: shadows of the course's structures (buildings, bridges, walls, stands, towers, carts...), painted into the ground the
  // way the trees' and the patrons' are: every triangle of a structure that stands above its base, kept as map points (e, n) with
  // their height over the structure's lowest point; each ground picture throws them away from its own sun and fills them as one
  // shape (all wound the same way, so overlaps don't darken)
  function shadowTris(P, ranges, ground) {
    const out = [], hg = (i) => Math.max(0, P[i + 1] - ground(P[i], -P[i + 2]));   // each corner's height over the ground under it (a row of houses on a hill)
    for (let r = 0; r < ranges.length; r += 2) {
      const a = ranges[r], b = ranges[r + 1];
      for (let i = a; i < b; i += 9) {
        const h0 = hg(i), h1 = hg(i + 3), h2 = hg(i + 6);
        if (Math.max(h0, h1, h2) < 0.35) continue;   // flat on the ground: no shadow worth drawing
        out.push(P[i], -P[i + 2], h0, P[i + 3], -P[i + 5], h1, P[i + 6], -P[i + 8], h2);
      }
    }
    return new Float32Array(out);
  }
  // fill the structures' shadows on a 2D context already set to draw in (x, y) = to(e, n) units: dx, dy = the shadow's step per metre
  // of height in those units; keep(x, y, h) culls a triangle by its first corner as given (before it is moved) and its tallest corner
  function paintShadowTris(g, T, to, dx, dy, keep, col) {
    if (!T || !T.length) return 0;
    const q = [0, 0], A = [0, 0, 0, 0, 0, 0]; let n = 0;
    g.beginPath();
    for (let i = 0; i < T.length; i += 9) {
      if (keep && !keep(T[i], T[i + 1], Math.max(T[i + 2], T[i + 5], T[i + 8]))) continue;
      for (let k = 0; k < 3; k++) { to(T[i + k * 3], T[i + k * 3 + 1], q); const h = T[i + k * 3 + 2]; A[k * 2] = q[0] + dx * h; A[k * 2 + 1] = q[1] + dy * h; }
      const cr = (A[2] - A[0]) * (A[5] - A[1]) - (A[3] - A[1]) * (A[4] - A[0]); if (Math.abs(cr) < 1e-6) continue;
      g.moveTo(A[0], A[1]); if (cr > 0) { g.lineTo(A[2], A[3]); g.lineTo(A[4], A[5]); } else { g.lineTo(A[4], A[5]); g.lineTo(A[2], A[3]); } g.closePath(); n++;
    }
    if (n) { g.fillStyle = col; g.fill('nonzero'); }
    return n;
  }
  function sceneryDispose() {
    for (const g of SCN.geos) { SHARED.delete(g); g.dispose(); }
    SCN.geos = []; if (SCN.tex) SCN.tex.dispose(); SCN.tex = null; SCN.holder = null; SCN.ready = false; SCN.key = null; SCN.S = null;
  }
  function sceneryCourse(hole) {
    const S = sceneryOf(hole); if (!S || !S.geo) return null;
    if (SCN.ready && SCN.key === hole.courseKey && SCN.S === S && SCN.light === sceneryLight()) return SCN;
    sceneryDispose(); SCN.kindTris = {};
    const t0 = performance.now(), ci = hole.course, R = E.realCourse(ci), D = R.d, size = D.grid.n * D.grid.cell, th = themeFor(hole);
    const GR = makeGround(ci, S, size), ground = GR.ground, light = sceneryLight(), co = th.coast || null;
    Object.assign(SCN, { key: hole.courseKey, S, size, GR, ground, light, R, th, co });
    const holder = new THREE.Group(); holder.matrixAutoUpdate = false;
    const B = new GB(), NB = new GB(), RB = new GB(), rnd = E.mulberry32((E.hashStr(hole.courseKey) ^ 0x18) >>> 0);
    WINB.t = new GB(); WINB.p = new GB();   // round 24
    const waterY = (e, n) => { let best = null, bd = 80; for (const w of D.water) for (const v of w.lev) { const d = Math.hypot(v[0] - e, v[1] - n); if (d < bd) { bd = d; best = v[2]; } } return best; };
    const skip = light ? { houses: 1, town: 1, statue: 1 } : {};
    let nS = 0; const shR = [];
    for (const s of S.structures || []) {
      if (skip[s.kind] || light && s.kind === 'footprint' && !s.name && (s.h || 6) < 9) continue;
      const p0 = B.p.length + RB.p.length, b0 = B.p.length;
      try {
        switch (s.kind) {
          case 'building': case 'clubhouse': buildingStruct(B, s, ground); break;
          case 'footprint': footprintStruct(B, s, ground); break;
          case 'bridge': bridgeStruct(B, s, ground, s.p ? waterY((s.p[0] + s.p[s.p.length - 2]) / 2, (s.p[1] + s.p[s.p.length - 1]) / 2) : null); break;
          case 'wall': wallStruct(B, s, ground); break;
          case 'hedge': wallStruct(B, Object.assign({ style: 'hedge' }, s), ground); break;
          case 'net': netStruct(B, NB, s, ground); break;
          case 'grandstand': standStruct(B, s, ground); break;
          case 'tower': towerStruct(B, s, ground); break;
          case 'shelter': shelterStruct(B, s, ground); break;
          case 'houses': housesStruct(B, s, ground, th, rnd); break;
          case 'town': townStruct(B, s, ground, rnd); break;
          case 'road': roadRibbon(RB, s, ground, GR.inSurvey); break;
          case 'plaza': plazaStruct(B, s, ground); break;
          case 'flagpole': { const y = ground(s.e, s.n), h = s.h || 9; B.cyl(s.e, y, -s.n, 0.08, 0.05, h, 6, new THREE.Color(0xf4f4f0)); if (s.flag === 'us' || !s.flag) usFlag3(B, s.e, y + h - 0.1, -s.n, 1, 0, 2.1, 1.25); else { const c = col3(s.colour, s.flag === 'white' ? 0xf4f2ec : 0xe3b93f); B.quad([s.e, y + h - 0.1, -s.n], [s.e + 2, y + h - 0.1, -s.n], [s.e + 2, y + h - 1.3, -s.n], [s.e, y + h - 1.3, -s.n], c); } break; }
          case 'statue': { const y = ground(s.e, s.n), h = s.h || 3, c = col3(s.colour, 0x6b5a44); B.boxF(frameAt(s.e, s.n, s.rot || 0, y), 0, 0, y - 0.3, 1.4, 1.4, h * 0.45 + 0.3, new THREE.Color(0xc8c0b0)); B.boxF(frameAt(s.e, s.n, s.rot || 0, y), 0, 0, y + h * 0.45, 0.5, 0.35, h * 0.45, c); icoAt(B, s.e, y + h * 0.95, -s.n, 0.22, c); break; }
          default: break;
        }
        nS++; (SCN.kindTris = SCN.kindTris || {})[s.kind] = (SCN.kindTris[s.kind] || 0) + (B.p.length + RB.p.length - p0) / 9;
        if (s.kind !== 'road' && s.kind !== 'plaza' && B.p.length > b0) shR.push(b0, B.p.length);   // round 26: casts a shadow
      } catch (err) { console.warn('scenery ' + s.kind + ': ' + err.message); }
    }
    for (const c of S.carts || []) { const b0 = B.p.length; cartAt(B, c[0], c[1], c[2] || 0, ground, rnd() < 0.15); shR.push(b0, B.p.length); }
    SCN.shTris = shadowTris(B.p, shR, ground); SCN.shHole = null;   // round 26: buildings, bridges, walls, stands and carts cast shadows
    for (const m of [...B.tiles(matStruct, 320), ...WINB.t.tiles(matWinT, 320), ...WINB.p.tiles(matWinP, 320), NB.mesh(matNet), RB.mesh(matRoad)]) if (m) holder.add(m);   // round 19: structures in tiles (round 24: windows in their own)
    const nWinTris = (WINB.t.p.length + WINB.p.p.length) / 9; WINB.t = WINB.p = null;
    SCN.tris = (B.p.length + NB.p.length + RB.p.length) / 9 + nWinTris;
    // the paths and paint, kept for each hole's own ground picture
    SCN.paths = (S.paths || []).filter((p) => p && p.length >= 4);
    SCN.paint = (S.paint || []).filter((p) => p && p.p && p.p.length >= 6);
    SCN.roads = (S.structures || []).filter((s) => s.kind === 'road' && s.p && s.p.length >= 4);
    // the course's ground picture and mesh, and the land past it
    SCN.fill = surroundBuild(R, S, th, size, GR, co, light, ground);   // round 20
    estateBuild(holder, R, S, th, size, ground, light);
    farLandBuild(holder, S, th, size, GR, co);
    SCN.holder = holder; SCN.ready = true; SCN.ms = performance.now() - t0;
    return SCN;
  }
  // a map-frame outline (dm or m) as a canvas path in course space (x = e, y = -n)
  function mapPath(list, k) { const q = new Path2D(); for (const a of list) { q.moveTo(a[0] * k, -a[1] * k); for (let i = 2; i < a.length; i += 2) q.lineTo(a[i] * k, -a[i + 1] * k); q.closePath(); } return q; }
  function linePath(list) { const q = new Path2D(); for (const a of list) { q.moveTo(a[0], -a[1]); for (let i = 2; i < a.length; i += 2) q.lineTo(a[i], -a[i + 1]); } return q; }
  /* ---- round 20: the land round the course, inside the survey but past the course's own woods. Round 18 painted all of it in the
     native colour (Augusta's pine straw: a flat olive-brown field in front of the clubhouse in the opening flyover) and the survey
     has no trees there. Now: the native band only hugs the holes, the land past it is the far land's own colours (so it runs on
     into it at the survey's edge), and woods and single trees are filled in where nothing else stands (not on roads, buildings,
     house rows, water, sea, cart paths or where the survey has its own trees), as canopy in the course picture and the nearest of
     them as far trees. Per course (scenery research, scenery/*.md): how much of that land is woods, and how much is native
     ground (chaparral, heath, links) rather than lawn ---- */
  // round 20: the real woods (a scenery file's `woodsMask`, from canopy height; tools/woods_mask.py): 1 woods, 0 open, -1 off the mask
  function woodsMaskAt(S) {
    const W = S && S.woodsMask; if (!W || !W.b) return null;
    if (!W.a) { const s = atob(W.b); W.a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) W.a[i] = s.charCodeAt(i); }
    // two shapes of mask: { e0, n0, nx, ny, cell, b } (Little Course tools) or { cell, n, b } from the map's 0,0 (tools/canopy_fill.py --mask)
    const e0 = W.e0 || 0, n0 = W.n0 || 0, nx = W.nx || W.n, ny = W.ny || W.n;
    return (e, n) => { const i = Math.floor((e - e0) / W.cell), j = Math.floor((n - n0) / W.cell); if (i < 0 || j < 0 || i >= nx || j >= ny) return -1; const b = j * nx + i; return (W.a[b >> 3] >> (b & 7)) & 1; };
  }
  const SURROUND = {
    augusta: { woods: 0.6, straw: true },          // a wall of tall pines all round; lawns, parking and Washington Road
    'sage-valley': { woods: 0.78, straw: true },   // pine forest
    'sawgrass-stadium': { woods: 0.62, straw: true },   // pine and oak woods, tile-roof neighbourhoods
    // straw: the native band is pine straw, so only under the survey's own trees
    'grey-oaks-palm': { woods: 0.45 },             // neighbourhoods under pines, oaks and palms
    'franklin-bridge': { woods: 0.4 },             // farmland and the river's tree wall
    'legends-north': { woods: 0.38 }, 'legends-south': { woods: 0.38 }, 'little-course': { woods: 0.35 },   // suburban Middle Tennessee
    'pebble-beach': { woods: 0.7 }, 'cypress-point': { woods: 0.72, native: 0.15 },   // Del Monte Forest; dunes by the sea
    'royal-melbourne-west': { woods: 0.5, native: 0.2 }, 'royal-melbourne-composite': { woods: 0.5, native: 0.2 },   // a leafy suburb, heath
    'torrey-north': { woods: 0.16, native: 0.7 }, 'torrey-south': { woods: 0.16, native: 0.7 },   // coastal scrub and the mesa
    santaluz: { woods: 0.12, native: 0.75 },        // chaparral hills, tile-roof houses
    'old-course': { woods: 0.04, native: 0.4 },     // links land and the town
  };
  function surroundBuild(R, S, th, size, GR, co, light, ground) {
    const D = R.d, SU = Object.assign({ woods: 0.45, native: 0 }, SURROUND[SCN.key] || {}), M = Math.ceil(size / 4), k = M / size;
    // what is already there: the holes and their band (native `to`, or 60 m), the survey's trees, water, roads, buildings, houses,
    // the town, cart paths
    const mc = document.createElement('canvas'); mc.width = mc.height = M; const g = mc.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000'; g.fillRect(0, 0, M, M); g.setTransform(k, 0, 0, k, 0, size * k); g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = g.fillStyle = '#fff';
    const to = S.native && S.native.colour ? (S.native.to || 85) : 60, feat = mapPath(D.fair.concat(D.greens, D.tees), 0.1);
    g.lineWidth = 2 * (to + 8); g.stroke(feat); g.fill(feat);
    for (const t of R.trees2) { g.beginPath(); g.arc(t[0], -t[1], 22, 0, 6.2832); g.fill(); }
    const wat = mapPath(D.water.map((w) => w.p), 0.1); g.lineWidth = 14; g.stroke(wat); g.fill(wat);
    g.lineWidth = 7; if (S.paths) g.stroke(linePath(S.paths.filter((p) => p && p.length >= 4)));
    for (const s of S.structures || []) {
      if (!s.p && s.e == null) continue;
      if (s.kind === 'road') { g.lineWidth = (s.w || 7) + 9; g.stroke(linePath([s.p])); continue; }
      if (s.kind === 'houses' || s.kind === 'town') { const q = linePath([s.p]); g.lineWidth = s.kind === 'town' ? (s.depth || 20) * 2 + 20 : 34; g.stroke(q); if (s.area) { g.fill(mapPath([s.p], 1)); } continue; }
      if (s.p && s.p.length >= 6) { const q = mapPath([s.p], 1); g.lineWidth = 20; g.stroke(q); g.fill(q); continue; }
      if (s.e != null) { g.beginPath(); g.arc(s.e, -s.n, Math.max(10, (s.w || 8) / 2 + 10, (s.r || 0) + 8), 0, 6.2832); g.fill(); }
    }
    const mask = g.getImageData(0, 0, M, M).data, free = (e, n) => { const i = Math.floor(e * k), j = Math.floor((size - n) * k); return i >= 0 && j >= 0 && i < M && j < M && mask[(j * M + i) * 4] < 128; };
    // the woods: a noise field, its threshold set so `woods` of the land is wooded
    const nz = E.makeNoise(E.mulberry32((E.hashStr(SCN.key) ^ 0x2020) >>> 0)), wf = (e, n) => nz(e * 0.0045 + 31, n * 0.0045 - 17) * 0.75 + nz(e * 0.013 - 5, n * 0.013 + 9) * 0.25;
    const qs = []; for (let i = 0; i < 1500; i++) qs.push(wf(i * 37.7 % size, i * 91.3 % size)); qs.sort((a, c) => a - c);
    const thr = qs[clamp(Math.round((1 - SU.woods) * qs.length), 0, qs.length - 1)];
    const BT = S.backTrees || {}, kits = (BT.kits && BT.kits.length ? BT.kits : [{ kit: 'oak-round', share: 1, foliage: [] }]), HH = BT.h || [12, 24];
    // the mapped woods (OpenStreetMap) are woods wherever nothing else stands
    const wc = document.createElement('canvas'); wc.width = wc.height = M; const wg = wc.getContext('2d', { willReadFrequently: true }); wg.fillStyle = '#000'; wg.fillRect(0, 0, M, M);
    wg.setTransform(k, 0, 0, k, 0, size * k); wg.fillStyle = '#fff'; wg.fill(mapPath(D.woods, 0.1)); const wm = wg.getImageData(0, 0, M, M).data;
    const inWoods = (e, n) => { const i = Math.floor(e * k), j = Math.floor((size - n) * k); return i >= 0 && j >= 0 && i < M && j < M && wm[(j * M + i) * 4] > 128; };
    const rnd = E.mulberry32((E.hashStr(SCN.key) ^ 0x7ee5) >>> 0), trees = [], sp = 13, WM = woodsMaskAt(S);
    for (let n = sp / 2; n < size; n += sp) for (let e = sp / 2; e < size; e += sp) {
      const x = e + (rnd() - 0.5) * sp * 0.9, y = n + (rnd() - 0.5) * sp * 0.9, inW = (WM ? WM(x, y) === 1 : wf(x, y) > thr) || inWoods(x, y), r0 = rnd();
      if (r0 > (inW ? 0.85 : 0.05) || !free(x, y) || GR.seaAtFar(x, y) || (co && co.h != null && ground(x, y) < co.h + 1)) continue;
      let u = rnd(), K = kits[0]; for (const q of kits) { u -= q.share || 0; if (u <= 0) { K = q; break; } }
      const h = lerp(HH[0], HH[1], rnd()) * (inW ? 1 : 0.85), kit = K.kit || 'oak-round', fol = K.foliage && K.foliage.length ? K.foliage : (/pine|cedar/.test(kit) ? th.pine : th.leaves);
      const r = kit === 'pine-tall' ? clamp(h * 0.2, 2.5, 5.5) : /cedar|cypress-column/.test(kit) ? clamp(h * 0.16, 1.5, 3) : /palm/.test(kit) ? 3 : kit === 'gorse' || kit === 'shrub' ? clamp(h * 0.9, 1, 3) : clamp(h * 0.34, 3.5, 8);
      trees.push([x, y, h, r, kit, hexN(fol[(rnd() * fol.length) | 0]), K.bloom ? hexN(K.bloom) : null]);
    }
    // Augusta's Magnolia Lane: the double row of magnolias from Washington Road to the clubhouse (61 trees, about 330 yards)
    for (const s of S.structures || []) if (s.kind === 'road' && /Magnolia Lane/.test(s.name || '') && s.p && s.p.length >= 4) {
      const P = s.p, off = (s.w || 6) / 2 + 5;
      for (let i = 0; i + 3 < P.length; i += 2) { const L = Math.hypot(P[i + 2] - P[i], P[i + 3] - P[i + 1]), ux = (P[i + 2] - P[i]) / L, uy = (P[i + 3] - P[i + 1]) / L, m = Math.floor(L / 11);
        for (let j = 0; j <= m; j++) for (const sd of [-1, 1]) { const e = P[i] + ux * j * 11 - uy * off * sd, n = P[i + 1] + uy * j * 11 + ux * off * sd; if (GR.inSurvey(e, n, 2)) trees.push([e, n, lerp(9, 12, rnd()), 4.5, 'magnolia', hexN(['#3f7a3f', '#356c38'][j & 1]), null]); } }
    }
    return { trees, SU };
  }
  // the land's colour at a point past the course: the far land's formula (farLandBuild) without its haze, toward the native colour
  // where the course's surroundings are native ground
  // the woods' colour seen from afar (the back trees' leaves, darkened), and how far the land round the course leans to it
  function woodsTint(S, th) {
    const c = new THREE.Color(0, 0, 0), BT = S.backTrees || {}; let n = 0;
    for (const K of BT.kits || []) for (const f of K.foliage || []) { c.add(new THREE.Color(hexN(f)).multiplyScalar(K.share || 0.1)); n += K.share || 0.1; }
    if (!n) c.setHex(th.far || th.rough); else c.multiplyScalar(1 / n);
    return { c: c.multiplyScalar(0.8), k: ((SCN.fill && SCN.fill.SU) || { woods: 0.45 }).woods * 0.4 };
  }
  function surroundField(S, th, size) {
    const M = 192, cv = document.createElement('canvas'); cv.width = cv.height = M; const g = cv.getContext('2d'), id = g.createImageData(M, M);
    const cLand = new THREE.Color(th.deep || th.rough).lerp(new THREE.Color(th.land || th.far), 0.35), cHill = new THREE.Color(th.hill).multiplyScalar(0.85), cRough = new THREE.Color(th.rough).multiplyScalar(0.92);
    const SU = (SCN.fill && SCN.fill.SU) || { native: 0 }, cN = S.native && S.native.colour ? new THREE.Color(nativeC(S, th)) : null, cc = new THREE.Color();
    const nz = E.makeNoise(E.mulberry32(77)), nz2 = E.makeNoise(E.mulberry32(78)), WT = woodsTint(S, th);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const e = (i + 0.5) / M * size, n = size - (j + 0.5) / M * size, v = nz(e * 0.0016 + 3, n * 0.0016 - 7), w = nz(e * 0.006 - 2, n * 0.006 + 5);
      cc.copy(cLand).lerp(cRough, clamp(0.3 + 0.5 * v, 0, 0.7)).lerp(cHill, clamp(0.2 + 0.4 * w, 0, 0.5));
      cc.lerp(WT.c, WT.k);
      if (cN && SU.native) cc.lerp(cN, clamp(SU.native * (0.75 + 0.5 * nz2(e * 0.004 + 1, n * 0.004 + 2)), 0, 1));
      const o = (j * M + i) * 4; id.data[o] = cc.r * 255; id.data[o + 1] = cc.g * 255; id.data[o + 2] = cc.b * 255; id.data[o + 3] = 255;
    }
    g.putImageData(id, 0, 0); return cv;
  }
  function estateBuild(holder, R, S, th, size, ground, light) {
    // round 24: 4096 px (was 2048, about a metre a pixel, soft from the flyover's height) where the phone allows it
    const D = R.d, px = light ? 1024 : (renderer.capabilities.maxTextureSize || 0) >= 4096 ? 4096 : 2048, cv = document.createElement('canvas'); cv.width = cv.height = px;
    const g = cv.getContext('2d'), k = px / size; g.setTransform(k, 0, 0, k, 0, size * k);   // course space (x, z) -> pixels
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.fillStyle = css(th.rough); g.fillRect(0, -size, size, size);
    g.imageSmoothingEnabled = true; g.drawImage(surroundField(S, th, size), 0, -size, size, size);   // round 20: the land round the course
    // the sea and low ground on the coasts painted from the survey's heights (the ocean is the survey's own low ground there)
    const co = th.coast;
    if (co && co.h != null) {   // a soft-edged mask from the heights, scaled up smoothly
      const M = 512, mc = document.createElement('canvas'); mc.width = mc.height = M; const mg = mc.getContext('2d'), id = mg.createImageData(M, M), cf = new THREE.Color(th.water);
      for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const e = (i + 0.5) / M * size, n = size - (j + 0.5) / M * size, o = (j * M + i) * 4; id.data[o] = cf.r * 255; id.data[o + 1] = cf.g * 255; id.data[o + 2] = cf.b * 255; id.data[o + 3] = ground(e, n) < co.h ? 255 : 0; }
      mg.putImageData(id, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(mc, 0, -size, size, size);
    }
    // the native ground beyond the rough (as each hole paints it): native everywhere, then a rough band round the fairways, greens and tees
    // round 20: only in a band round the holes (as each hole paints it), fading out, not over the whole survey
    const feat = mapPath(D.fair.concat(D.greens, D.tees), 0.1);
    if (S.native && S.native.colour) {
      const to = S.native.to || 85, SU = (SCN.fill && SCN.fill.SU) || {}, NC = 320, nk = NC / size, nc = document.createElement('canvas'); nc.width = nc.height = NC;
      const ng = nc.getContext('2d'); ng.setTransform(nk, 0, 0, nk, 0, size * nk); ng.lineJoin = ng.lineCap = 'round'; ng.strokeStyle = css(nativeC(S, th));
      for (const [w, a] of [[to + 20, 0.4], [to, 1]]) { ng.globalAlpha = a; ng.lineWidth = 2 * w; ng.stroke(feat); }
      if (SU.straw) { const mc = document.createElement('canvas'); mc.width = mc.height = NC; const mg = mc.getContext('2d'); mg.setTransform(nk, 0, 0, nk, 0, size * nk); mg.fillStyle = '#fff'; for (const t of R.trees2) { mg.beginPath(); mg.arc(t[0], -t[1], 24, 0, 6.2832); mg.fill(); } ng.setTransform(1, 0, 0, 1, 0, 0); ng.globalAlpha = 1; ng.globalCompositeOperation = 'destination-in'; ng.drawImage(mc, 0, 0); }
      g.globalAlpha = 1; g.imageSmoothingEnabled = true; g.drawImage(nc, 0, -size, size, size);
      const bw = Math.max(16, (S.native.from || 40) * 1.4); g.strokeStyle = css(th.rough); g.lineWidth = bw;
      g.stroke(mapPath(D.fair, 0.1)); g.stroke(mapPath(D.greens.concat(D.tees), 0.1)); g.fillStyle = css(th.rough); g.fill(mapPath(D.fair, 0.1));
    } else { g.strokeStyle = css(th.rough); for (const [w, a] of [[80, 0.35], [60, 1]]) { g.globalAlpha = a; g.lineWidth = 2 * w; g.stroke(feat); } g.globalAlpha = 1; }
    g.fillStyle = css(th.straw); g.fill(mapPath(D.woods, 0.1));
    const water = mapPath(D.water.map((w) => w.p), 0.1);
    g.lineWidth = 3; g.strokeStyle = css(th.bank); g.stroke(water); g.fillStyle = css(th.water); g.fill(water);
    const fw = mapPath(D.fair, 0.1);
    g.lineWidth = 5; g.strokeStyle = css(th.first); g.stroke(fw); g.fillStyle = css(th.fairway); g.fill(fw);
    if (D.fairHoles.length) { g.fillStyle = css(th.rough); g.fill(mapPath(D.fairHoles, 0.1)); }
    const gr = mapPath(D.greens.concat(D.others), 0.1); g.lineWidth = 3.6; g.strokeStyle = css(th.fringe); g.stroke(gr); g.fillStyle = css(th.green); g.fill(gr);
    g.fillStyle = css(th.tee); g.fill(mapPath(D.tees, 0.1));
    const sd = mapPath(R.bunkers, 0.1); g.lineWidth = 0.8; g.strokeStyle = css(th.sandRim); g.stroke(sd); g.fillStyle = css(th.sand); g.fill(sd);
    paintExtras(g, (e, n) => [e, -n], 1);
    // the trees' soft shadows, thrown away from the course's sun
    const az = ((S.light && S.light.az) != null ? S.light.az : 200) * D2R, sx = -Math.sin(az), sz = Math.cos(az);   // course space: north = -z
    g.fillStyle = 'rgba(22,52,20,0.26)';
    const FT = (SCN.fill && SCN.fill.trees) || [];
    for (const L of [R.trees2, FT]) for (const t of L) { const r = Math.min(t[3], 8), o = t[2] * 0.45; g.beginPath(); g.ellipse(t[0] + sx * o, -t[1] + sz * o, r, r * 0.85, 0, 0, 6.2832); g.fill(); }
    { const ev = (S.light && S.light.elev) || [27, 45], k = 1 / Math.tan((ev[0] + ev[1]) / 2 * D2R);   // round 26: the structures', the sun at its middle height
      paintShadowTris(g, SCN.shTris, (e, n, q) => { q[0] = e; q[1] = -n; }, sx * k, sz * k, null, 'rgba(22,40,20,0.3)'); }
    // round 20: under the filled-in woods the ground is the woods' own (shaded, a little of the crowns' colour), so from afar, where
    // only the nearest of them stand as trees, the woods still read as woods
    g.globalAlpha = 0.55;
    for (const t of FT) { const ed = Math.min(t[0], t[1], size - t[0], size - t[1]); g.globalAlpha = 0.55 * clamp(ed / 160, 0, 1); g.fillStyle = css(new THREE.Color(t[5]).lerp(new THREE.Color(th.deep || th.rough), 0.5).multiplyScalar(0.72).getHex()); g.beginPath(); g.arc(t[0], -t[1], t[3] * 1.25, 0, 6.2832); g.fill(); }   // faded out toward the survey's edge, where the far land takes over
    g.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(cv); tex.flipY = false; tex.anisotropy = maxAniso; SCN.tex = tex; SCN.estateCanvas = cv;
    // the mesh: the survey's ground (a little under the hole's own, which sits on it), a coarser grid
    const cell = Math.max(light ? 12 : 8, size / (light ? 90 : 150)), n = Math.ceil(size / cell), NV = (n + 1) * (n + 1);
    const pos = new Float32Array(NV * 3), uv = new Float32Array(NV * 2), sea = co && co.h != null ? co.h : null;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const e = Math.min(i * cell, size), nn = Math.min(j * cell, size), q = j * (n + 1) + i; let y = ground(e, nn) - 0.8;
      if (sea != null && y < sea - 0.8) y = Math.min(y, co.y - 0.6);
      pos[q * 3] = e; pos[q * 3 + 1] = y; pos[q * 3 + 2] = -nn; uv[q * 2] = e / size; uv[q * 2 + 1] = (size - nn) / size;
    }
    const idx = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    SHARED.add(geo); SCN.geos.push(geo);
    const mat = matEstate; mat.map = tex; mat.needsUpdate = true;
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; holder.add(m);
    SCN.estate = { geo, n, cell, size, mesh: m };
  }
  // round 20: a flower bed (Augusta's azaleas, the yellow bed at Founders Circle) painted as shrubs in flower, a dark green bed
  // with the bloom in clumps, not one flat saturated shape (round 18's hot-pink ovals)
  function floralC(hex) { const c = new THREE.Color(hex), hsl = {}; c.getHSL(hsl); const hd = hsl.h * 360; return hsl.s > 0.45 && hsl.l > 0.3 && hsl.l < 0.85 && (hd >= 280 || hd <= 62); }
  function bedPaint(g, A, P, k, col, bb) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < A.p.length; i += 2) { const p = P(A.p[i], A.p[i + 1]); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    if (bb && (x1 < bb.minX || x0 > bb.maxX || y1 < bb.minZ || y0 > bb.maxZ)) return;   // off this hole's picture
    g.save(); g.clip();
    g.fillStyle = '#3c6b34'; g.fill();
    const rnd = E.mulberry32(((A.p[0] * 131 + A.p[1] * 7) | 0) >>> 0), c0 = new THREE.Color(col), cs = [c0.clone().lerp(new THREE.Color(0x4a7a3a), 0.12), c0.clone().multiplyScalar(0.82), c0.clone().lerp(new THREE.Color(0xffffff), 0.18)], st = 0.85 * k;
    const n = Math.min(4000, Math.ceil((x1 - x0) * (y1 - y0) / (st * st)));
    for (let i = 0; i < n; i++) { g.fillStyle = css(cs[i % 3].getHex()); const x = lerp(x0, x1, rnd()), y = lerp(y0, y1, rnd()), r = st * (0.45 + rnd() * 0.5); g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); }
    g.restore();
  }
  // round 18: cart paths, ground paint and the roads, in whichever picture: P(e, n) -> canvas coordinates, k = metres per unit
  function paintExtras(g, P, k, bb) {
    const S = SCN.S || {}, PS = S.pathStyle || {}, w = (PS.w || 2.4) * k, path = (L) => { g.beginPath(); for (const a of L) { let p = P(a[0], a[1]); g.moveTo(p[0], p[1]); for (let i = 2; i < a.length; i += 2) { p = P(a[i], a[i + 1]); g.lineTo(p[0], p[1]); } } };
    for (const R of SCN.roads || []) { path([R.p]); g.lineCap = 'butt'; g.lineWidth = (R.w || 7) * k + 1.2 * k; g.strokeStyle = 'rgba(60,62,58,0.35)'; g.stroke(); g.lineWidth = (R.w || 7) * k; g.strokeStyle = css(hexN(R.colour, 0x5a5c5e)); g.stroke(); if (R.line) { g.lineWidth = 0.2 * k; g.strokeStyle = css(hexN(R.line)); g.setLineDash([3 * k, 3 * k]); g.stroke(); g.setLineDash([]); } }
    for (const A of SCN.paint || []) {
      g.beginPath(); let p = P(A.p[0], A.p[1]); g.moveTo(p[0], p[1]); for (let i = 2; i < A.p.length; i += 2) { p = P(A.p[i], A.p[i + 1]); g.lineTo(p[0], p[1]); } g.closePath();
      const col = hexN(A.colour, 0xb8b2a4);
      if (floralC(col)) { bedPaint(g, A, P, k, col, bb); continue; }   // round 20
      g.fillStyle = css(col); g.fill(); if (A.edge) { g.lineWidth = 0.4 * k; g.strokeStyle = css(hexN(A.edge)); g.stroke(); }
    }
    if (SCN.paths && SCN.paths.length) { path(SCN.paths); g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = w + 0.5 * k; g.strokeStyle = css(hexN(PS.edge, 0x9c967f)); g.stroke(); g.lineWidth = w; g.strokeStyle = css(hexN(PS.colour, 0xcfc8b6)); g.stroke(); }
  }
  // the land out to the horizon: rings round the horizon file's centre from the survey's edge out to 20 km (past 4 km drawn nearer
  // and lower, keeping each ridge's angle above the course), sea where the file says, coloured toward the haze with distance
  // round 26: the far land's haze stops short of the sky's colour (was 0.85; with the land lit from above again it read as a white
  // strip on the hazier courses, Santaluz most)
  const FAR_HAZE = 0.68;
  function farLandBuild(holder, S, th, size, GR, co) {
    const F = S.far, c = F ? F.c : [size / 2, size / 2], ground = GR.ground, eye = ground(c[0], c[1]) + 25;
    const RR = [0, 90, 180, 280, 400, 550, 720, 920, 1150, 1450, 1800, 2250, 2800, 3400, 4000, 5000, 6500, 8000, 10000, 13000, 16500, 20000], NA = 144;
    const fogC = new THREE.Color(th.fog), cLand = new THREE.Color(th.deep || th.rough).lerp(new THREE.Color(th.land || th.far), 0.35), cHill = new THREE.Color(th.hill).multiplyScalar(0.85), cRough = new THREE.Color(th.rough).multiplyScalar(0.92), cSea = new THREE.Color(co ? th.far : th.water);
    const nz = E.makeNoise(E.mulberry32(77)), L = S.light || {}, fN = L.fogNear || 450, fF = (L.fogFar || 2300) * 1.6, WT = woodsTint(S, th);
    const pos = [], posR = [], col = [], cc = new THREE.Color(), seaY = co ? co.y - 0.6 : 0, ins = [], FH = new Float32Array(RR.length * NA);
    for (let j = 0; j < RR.length; j++) for (let k = 0; k < NA; k++) {
      const b = k / NA * 6.2832, d = RR[j], e = c[0] + Math.sin(b) * d, n = c[1] + Math.cos(b) * d;
      let y, isSea = false;
      if (GR.inSurvey(e, n, 3)) { y = ground(e, n) - 1.5; ins.push(1); }
      else { ins.push(0); y = ground(e, n); isSea = (d >= 250 && GR.seaAtFar(e, n)) || (co && co.h != null && y < co.h); if (isSea) y = seaY - (co && co.lines && d < 3600 ? 6 : 1); }   // round 20: well under the coastline's water plane (which covers it to 4.8 km), not 1 m: the two fought for depth far out (olive streaks on the Torrey sea)
      FH[j * NA + k] = y;
      let dd = d, yy = y;
      if (d > 4000) { dd = 4000 + (d - 4000) * 0.045; yy = eye + (y - eye) * dd / d; }
      pos.push(c[0] + Math.sin(b) * dd, yy, -(c[1] + Math.cos(b) * dd)); posR.push(e, y, -n);
      if (isSea) cc.copy(cSea); else { const v = nz(e * 0.0016 + 3, n * 0.0016 - 7), w = nz(e * 0.006 - 2, n * 0.006 + 5); cc.copy(cLand).lerp(cRough, clamp(0.3 + 0.5 * v, 0, 0.7)).lerp(cHill, clamp(0.2 + 0.4 * w, 0, 0.5)).lerp(WT.c, WT.k); }   // round 20: toward the woods
      cc.lerp(fogC, clamp((d - fN) / (fF - fN), 0, FAR_HAZE)); col.push(cc.r, cc.g, cc.b);
    }
    // no triangle wholly inside the survey (a long one would cut through the course's valleys)
    const idx = [], tri = (a, b2, c) => { if (!(ins[a] && ins[b2] && ins[c])) idx.push(a, b2, c); };
    for (let j = 0; j < RR.length - 1; j++) for (let k = 0; k < NA; k++) { const a = j * NA + k, b2 = j * NA + (k + 1) % NA; tri(a, a + NA, b2); tri(b2, a + NA, b2 + NA); }
    // round 26: lit as the land really lies. Past 4 km the rings are drawn nearer and lifted toward the eye, a steep strip that
    // the sun lit as a dark wall at the horizon (Taylor's jagged band): the normals come from the land's true shape instead
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(posR, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    { // the rings are wound facing down, so the land was lit from below wherever its front faces showed: every normal faces up, leaning
      // a little with the true slope (matFarLand lights both sides alike), so the hills keep a touch of shape and none goes dark
      const N = geo.attributes.normal.array;
      for (let i = 0; i < N.length; i += 3) { let x = N[i], y = N[i + 1], z = N[i + 2]; if (y < 0) { x = -x; y = -y; z = -z; } x *= 0.45; z *= 0.45; y = y * 0.45 + 0.55; const l = Math.hypot(x, y, z) || 1; N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l; }
      geo.attributes.normal.needsUpdate = true;
    }
    // the mesh's own height at a point (so the trees past the course stand on what is drawn, not on the finer ground under it)
    SCN.farMeshH = (e, n) => {
      const de = e - c[0], dn = n - c[1], d = Math.hypot(de, dn); if (d >= 4000) return ground(e, n);
      let j = 0; while (j < RR.length - 2 && RR[j + 1] < d) j++;
      const t = (d - RR[j]) / (RR[j + 1] - RR[j]), a = (((Math.atan2(de, dn)) / 6.2832 + 1) % 1) * NA, k0 = Math.floor(a) % NA, k1 = (k0 + 1) % NA, u = a - Math.floor(a);
      const h0 = lerp(FH[j * NA + k0], FH[j * NA + k1], u), h1 = lerp(FH[(j + 1) * NA + k0], FH[(j + 1) * NA + k1], u); return lerp(h0, h1, t);
    };
    SHARED.add(geo); SCN.geos.push(geo); const m = new THREE.Mesh(geo, matFarLand); m.frustumCulled = false; m.renderOrder = -5; holder.add(m);
  }
  // round 18: the hole's part of the course scenery: the course meshes placed in the hole's frame, the far trees (every surveyed tree
  // outside this hole's own box, drawn simply), the skyline's tree line on flat wooded courses
  const FAR_TPL = { blob: new THREE.IcosahedronGeometry(1, 0), cone: new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0), stick: new THREE.CylinderGeometry(0.6, 1, 1, 5, 1, true).translate(0, 0.5, 0) };
  for (const k in FAR_TPL) SHARED.add(FAR_TPL[k]);
  function sceneryHole(hole, group, th) {
    const C = sceneryCourse(hole); if (!C) return false;
    courseXform(hole, C.holder); group.add(C.holder);
    // the course picture's mesh without the cells under this hole's own ground (drawn there by the hole's sharper terrain)
    if (C.estate) {
      const Es = C.estate, n = Es.n, cell = Es.cell, bq = hole.bounds, qq = { x: 0, z: 0 }, idx = [];
      const inside = (e, nn) => { map2hole(hole, e, nn, qq); return qq.x > bq.minX + 6 && qq.x < bq.maxX - 6 && qq.z > bq.minZ + 6 && qq.z < bq.maxZ - 6; };
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const e0 = i * cell, n0 = j * cell, e1 = Math.min(Es.size, e0 + cell), n1 = Math.min(Es.size, n0 + cell);
        if (inside(e0, n0) && inside(e1, n0) && inside(e0, n1) && inside(e1, n1)) continue;
        const a = j * (n + 1) + i, b2 = a + 1, c = a + n + 1, d = c + 1; idx.push(a, b2, c, b2, d, c);
      }
      Es.geo.setIndex(idx); Es.geo.index.needsUpdate = true;
      // round 19: in tiles (cullTiles), so the course mesh behind and beside the camera is skipped
      if (Es.tiles) for (const m of Es.tiles) C.holder.remove(m);
      Es.tiles = null; if (Es.mesh) Es.mesh.visible = true;
      if (CULL.on && Es.mesh && idx.length) { Es.tiles = cullTiles(Es.geo, matEstate, Math.max(250, Es.size / 6), { minX: 0, maxX: Es.size, minZ: -Es.size, maxZ: 0 }); for (const m of Es.tiles) C.holder.add(m); Es.mesh.visible = false; }
    }
    // far trees
    const b = hole.bounds, S = C.S, R = C.R, q = { x: 0, z: 0 }, rMax = C.light ? 650 : 1400, cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const L = { blob: [], cone: [], stick: [] }, cand = [];
    for (let i = 0; i < R.trees2.length; i++) {
      const [e, n, h, r] = R.trees2[i]; map2hole(hole, e, n, q);
      if (q.x > b.minX + 4 && q.x < b.maxX - 4 && q.z > b.minZ + 4 && q.z < b.maxZ - 4) continue;   // drawn in full by the hole
      const dd = Math.hypot(q.x - cx, q.z - cz) - Math.hypot(b.maxX - b.minX, b.maxZ - b.minZ) / 2; if (dd > rMax) continue;
      if (h > 40 || Math.abs(C.ground(e + 3, n) - C.ground(e - 3, n)) + Math.abs(C.ground(e, n + 3) - C.ground(e, n - 3)) > 9) continue;   // the survey's false "trees" on cliff faces
      cand.push([dd, i, q.x, q.z]);
    }
    // the nearest few hundred to a couple of thousand only (Scenery: Light keeps fewer); past them the land's colour carries the woods
    cand.sort((a, c) => a[0] - c[0]); cand.length = Math.min(cand.length, C.light ? 400 : 1600);
    for (const [dd, i, qx, qz] of cand) {
      const [e, n, h, r] = R.trees2[i]; q.x = qx; q.z = qz;
      const kit = R.kit[i] || (h > 13 || h > r * 4 ? 'pine-cone' : 'oak-round'), t = kitShapeFar(kit, h, r), Q = (S.trees && R.rule[i] >= 0 && S.trees[R.rule[i]]) || {};
      const fol = Q.foliage && Q.foliage.length ? hexN(Q.foliage[i % Q.foliage.length]) : (t.cone ? th.pine[i % th.pine.length] : th.leaves[i % th.leaves.length]);
      const y = C.ground(e, n) - 0.3;
      if (t.cone) L.cone.push([q.x, y + t.base, q.z, t.cr, t.ch, fol]);
      else { L.blob.push([q.x, y + t.cy, q.z, t.cr, t.cr * t.ey, kit === 'flowering' && Q.bloom && (i % 2) ? farBloom(fol, hexN(Q.bloom)) : fol]); if (t.trunk > 0.5) L.stick.push([q.x, y, q.z, t.tr, t.trunk, hexN(Q.trunk, th.trunk)]); }
    }
    // round 20: the nearest of the filled-in trees round the course (surroundBuild), the same simple shapes
    const FT = (C.fill && C.fill.trees) || [], fc = [];
    for (let i = 0; i < FT.length; i++) { map2hole(hole, FT[i][0], FT[i][1], q); const dd = Math.hypot(q.x - cx, q.z - cz) - Math.hypot(b.maxX - b.minX, b.maxZ - b.minZ) / 2; if (dd < rMax) fc.push([dd, i, q.x, q.z]); }
    fc.sort((a, c) => a[0] - c[0]); fc.length = Math.min(fc.length, C.light ? 600 : 3200);
    for (const [dd, i, qx, qz] of fc) {
      const [e, n, h, r, kit, fol, bloom] = FT[i], t = kitShapeFar(kit, h, r), y = C.ground(e, n) - 0.3;
      if (t.cone) L.cone.push([qx, y + t.base, qz, t.cr, t.ch, fol]);
      else { L.blob.push([qx, y + t.cy, qz, t.cr, t.cr * t.ey, bloom != null && (i % 3 === 0) ? farBloom(fol, bloom) : fol]); if (t.trunk > 0.5) L.stick.push([qx, y, qz, t.tr, t.trunk, th.trunk]); }
    }
    for (const k of ['blob', 'cone', 'stick']) {
      const A = L[k]; if (!A.length) continue;
      const m = new THREE.InstancedMesh(FAR_TPL[k], k === 'stick' ? matBackTree : matFarTree, A.length); m.frustumCulled = false;
      A.forEach((p, i) => { _obj.position.set(p[0], p[1], p[2]); _obj.rotation.set(0, (i * 2.399) % 6.283, 0); _obj.scale.set(p[3], p[4], p[3]); _obj.updateMatrix(); m.setMatrixAt(i, _obj.matrix); tmpC.setHex(p[5]).multiplyScalar(0.92 + ((i * 7) % 13) / 60); m.setColorAt(i, tmpC); });
      m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; group.add(cullInst(m));   // round 19
    }
    G.farTrees = L.blob.length + L.cone.length;
    return true;
  }
  const matFarTree = new THREE.MeshLambertMaterial({ color: 0xffffff }); matFarTree.flatShading = true;
  matFarTree.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', '  gl_FragColor.rgb += diffuseColor.rgb * vec3(0.3, 0.29, 0.18);\n' + FAR_FOG); };   // round 20: FAR_FOG
  matFarTree.customProgramCacheKey = () => 'fartree20';
  // round 20: a flowering tree seen from afar: its leaves toned toward the bloom, not a blob of the bloom colour alone (Augusta's
  // pink and magenta dogwoods and redbuds read as flat hot-pink ovals)
  const farBloom = (fol, bloom) => new THREE.Color(fol).lerp(new THREE.Color(bloom), 0.55).getHex();
  function kitShapeFar(kit, h, r) {   // the far tree's simple shape, from the same rule as the engine's kitShape
    if (kit === 'cedar-column') return { cone: true, cr: Math.min(r, h * 0.2 + 0.6, 3.2), ch: h * 0.95, base: h * 0.05 };
    if (kit === 'pine-cone') return { cone: true, cr: Math.min(r, 5, h * 0.34), ch: h * 0.85, base: h * 0.15 };
    const flat = { 'live-oak': 1, 'cypress-windswept': 1, 'torrey-pine': 1, 'tea-tree': 1 }[kit], palm = /^palm/.test(kit), low = kit === 'gorse' || kit === 'shrub';
    const cr = low ? Math.min(r, Math.max(1, Math.min(h, 4.5) * 0.9)) : palm ? Math.min(r, 3.2, h * 0.28) : kit === 'pine-tall' ? Math.min(r, h * 0.24, 5) : flat ? Math.min(r * 1.05, h * 0.75, 11) : Math.min(r, h * 0.6, 12);
    const ey = low ? 0.6 : palm ? 0.5 : flat ? 0.55 : kit === 'pine-tall' ? 0.75 : kit === 'eucalyptus' ? 0.95 : kit === 'monterey-pine' ? 0.8 : clamp(h * 0.35 / Math.max(0.5, cr), 0.7, 1.45);
    return { cr, ey, cy: low ? cr * ey : h - cr * ey, trunk: low ? 0 : h - cr * ey * 1.4, tr: palm ? 0.22 : 0.3 };
  }
  // round 18: the cart paths inside a hole's ground as runs of points (hole frame) for the gallery's walkers, where they are rough
  function cartPathRuns(hole, ok) {
    const S = sceneryOf(hole); if (!S || !S.paths || !S.paths.length || !hole.real || !hole.real.frame) return [];
    const runs = [], q = { x: 0, z: 0 };
    for (const P of S.paths) {
      let run = [];
      const flush = () => { if (run.length >= 7) runs.push(run); run = []; };
      for (let i = 0; i + 3 < P.length; i += 2) {
        const L = Math.hypot(P[i + 2] - P[i], P[i + 3] - P[i + 1]), k = Math.max(1, Math.round(L / 4));
        for (let j = 0; j < k; j++) { map2hole(hole, lerp(P[i], P[i + 2], j / k), lerp(P[i + 1], P[i + 3], j / k), q); if (ok(q.x, q.z)) run.push([q.x, q.z]); else flush(); }
      }
      flush();
    }
    return runs;
  }
  /* ---- round 18: Canada geese (Franklin Bridge; scenery `geese`). They graze and wander on the grass by the water, and when a ball
     comes down near them they run a few steps, honk and fly off away from it ---- */
  const GOOSE = (() => {
    const B = new GB(), body = new THREE.Color(0x7d6d5a), breast = new THREE.Color(0xc9bfae), black = new THREE.Color(0x1d1d1c), white = new THREE.Color(0xf1efe8);
    // the goose faces +z (forward), 1 unit = 1 m: an egg of a body, a long black neck, black head with the white chin strap, black tail
    const egg = (cx, cy, cz, rx, ry, rz, top, bot) => { for (let i = 0; i < ICO.length; i += 9) { const vs = [0, 3, 6].map((o) => [cx + ICO[i + o] * rx, cy + ICO[i + o + 1] * ry, cz + ICO[i + o + 2] * rz]); const y = (ICO[i + 1] + ICO[i + 4] + ICO[i + 7]) / 3; B.tri(vs[0], vs[1], vs[2], y > -0.1 ? top : bot); } };
    egg(0, 0.32, 0, 0.2, 0.17, 0.42, body, breast);
    egg(0, 0.36, -0.42, 0.12, 0.08, 0.14, black, white);
    const neck = [[0, 0.42, 0.3], [0, 0.62, 0.38], [0, 0.8, 0.4]]; for (let i = 0; i < 2; i++) { const a = neck[i], b = neck[i + 1]; B.cyl(a[0], a[1], a[2], 0.055, 0.05, b[1] - a[1], 5, black); }
    egg(0, 0.84, 0.46, 0.06, 0.06, 0.1, black, black); egg(0.045, 0.82, 0.44, 0.02, 0.035, 0.05, white, white); egg(-0.045, 0.82, 0.44, 0.02, 0.035, 0.05, white, white);
    B.tri([0, 0.83, 0.55], [0.025, 0.83, 0.62], [-0.025, 0.83, 0.62], black);
    for (const x of [-0.07, 0.07]) B.cyl(x, 0, 0.02, 0.018, 0.018, 0.2, 4, black);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3)); geo.computeVertexNormals(); SHARED.add(geo);
    const W = new GB(), wc = new THREE.Color(0x6a5c4c), tip = new THREE.Color(0x2a2724);   // a wing: +x from the shoulder
    W.quad([0, 0, 0.15], [0.55, 0, 0.1], [0.55, 0, -0.18], [0, 0, -0.2], wc); W.quad([0.55, 0, 0.1], [0.85, 0, -0.02], [0.82, 0, -0.2], [0.55, 0, -0.18], tip);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(W.p, 3)); wg.setAttribute('color', new THREE.Float32BufferAttribute(W.c, 3)); wg.computeVertexNormals(); SHARED.add(wg);
    return { geo, wg };
  })();
  const matGoose = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const GS = { list: [], body: null, wl: null, wr: null };
  function buildGeese(hole, group) {
    GS.list = []; GS.body = GS.wl = GS.wr = null;
    const S = sceneryOf(hole), C = SCN.ready ? SCN : null; if (!S || !S.geese || !C) return;
    const rnd = E.mulberry32(hole.cfg.seed ^ 0x600e), q = { x: 0, z: 0 }, b = hole.bounds;
    for (const F of S.geese) {
      map2hole(hole, F.e, F.n, q); if (q.x < b.minX - 250 || q.x > b.maxX + 250 || q.z < b.minZ - 250 || q.z > b.maxZ + 250) continue;
      const inB = (x, z) => x > b.minX + 2 && x < b.maxX - 2 && z > b.minZ + 2 && z < b.maxZ - 2;
      for (let k = 0, tries = 0; k < (F.count || 8) && tries < 200; tries++) {
        const a = rnd() * 6.283, r = Math.sqrt(rnd()) * (F.r || 12), x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r;
        if (inB(x, z)) { const sf = hole.surface(x, z); if (sf === S_.WATER || sf === S_.GREEN || sf === S_.SAND || sf === S_.TEE) continue; if (Math.hypot(x - G.ball.x, z - G.ball.z) < 30) continue; }
        GS.list.push({ x, z, cx: q.x, cz: q.z, h: rnd() * 6.283, mode: 'graze', t: rnd() * 4, wait: rnd() * 3, sp: 0, y: 0, vy: 0, alt: 0, flap: rnd() * 6, fx: 0, fz: 0, gone: false, inB: inB(x, z), flock: F });
        k++;
      }
    }
    if (!GS.list.length) return;
    const N = GS.list.length;
    GS.body = new THREE.InstancedMesh(GOOSE.geo, matGoose, N); GS.wl = new THREE.InstancedMesh(GOOSE.wg, matGoose, N); GS.wr = new THREE.InstancedMesh(GOOSE.wg, matGoose, N);
    for (const m of [GS.body, GS.wl, GS.wr]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(m); }
    GS.hole = hole; stepGeese(0);
  }
  const S_ = E.S, _gq = new THREE.Quaternion(), _gq2 = new THREE.Quaternion(), _gE = new THREE.Euler(), _gUp = new V3(0, 1, 0);
  function geeseGround(g) { return g.inB ? GS.hole.height(g.x, g.z) : SCN.ground ? (() => { const F = GS.hole.real.frame, e = F.oE - g.x * F.fN + g.z * F.fE, n = F.oN + g.x * F.fE + g.z * F.fN; return SCN.ground(e, n); })() : 0; }
  function geeseAlarm(x, z, r) {
    let any = false;
    for (const g of GS.list) if (g.mode !== 'fly' && g.mode !== 'run' && Math.hypot(g.x - x, g.z - z) < (r || 22)) {
      for (const o of GS.list) if (o.flock === g.flock && o.mode !== 'fly' && o.mode !== 'run') { const dx = o.x - x, dz = o.z - z, l = Math.hypot(dx, dz) || 1; o.fx = dx / l; o.fz = dz / l; o.mode = 'run'; o.t = -Math.random() * 0.5; o.h = Math.atan2(o.fx, o.fz); any = true; }
    }
    if (any) Snd.play('honk', 1);
  }
  function stepGeese(dt) {
    if (!GS.body) return;
    const L = GS.list;
    if (G.mode === 'flight' && G.ball.y - (G.hole.height(G.ball.x, G.ball.z) || 0) < 4) geeseAlarm(G.ball.x, G.ball.z, 16);
    for (let i = 0; i < L.length; i++) {
      const g = L[i]; g.t += dt;
      if (g.mode === 'graze' || g.mode === 'walk') {
        g.wait -= dt;
        if (g.wait <= 0) { if (g.mode === 'graze' && Math.random() < 0.6) { g.mode = 'walk'; g.h += (Math.random() - 0.5) * 1.6; g.wait = 1.5 + Math.random() * 3; } else { g.mode = 'graze'; g.wait = 2 + Math.random() * 5; } }
        if (g.mode === 'walk') { const nx = g.x + Math.sin(g.h) * 0.35 * dt, nz = g.z + Math.cos(g.h) * 0.35 * dt; const sf = g.inB ? GS.hole.surface(nx, nz) : 0; if (sf === S_.WATER || sf === S_.GREEN || sf === S_.SAND || Math.hypot(nx - g.cx, nz - g.cz) > (g.flock.r || 12) * 1.6) { g.h += 2.5; } else { g.x = nx; g.z = nz; } }
      } else if (g.mode === 'run') {
        if (g.t > 0) { g.sp = Math.min(6, g.sp + 9 * dt); g.x += g.fx * g.sp * dt; g.z += g.fz * g.sp * dt; if (g.t > 0.55) { g.mode = 'fly'; g.t = 0; } }
      } else if (g.mode === 'fly' && !g.gone) {
        g.sp = Math.min(12, g.sp + 4 * dt); g.alt += (1.5 + Math.min(3.5, g.t * 2)) * dt; g.x += g.fx * g.sp * dt; g.z += g.fz * g.sp * dt; g.flap += dt * 22;
        if (g.t > 12) g.gone = true;
      }
      const y = (g.gone ? -500 : geeseGround(g) + g.alt), graze = g.mode === 'graze' ? 0.45 + 0.1 * Math.sin(g.t * 2.3 + i) : 0, pitch = g.mode === 'fly' ? -0.18 : graze;
      _gE.set(pitch, g.h, 0, 'YXZ'); _gq.setFromEuler(_gE);
      _obj.position.set(g.x, y, g.z); _obj.quaternion.copy(_gq); _obj.scale.set(1, 1, 1); _obj.updateMatrix(); GS.body.setMatrixAt(i, _obj.matrix);
      const flap = g.mode === 'fly' ? Math.sin(g.flap) * 0.85 : g.mode === 'run' ? Math.sin(g.t * 26) * 0.6 + 0.4 : -1.35;
      for (const [m, sd] of [[GS.wr, 1], [GS.wl, -1]]) {
        _gE.set(pitch, g.h, 0, 'YXZ'); _gq.setFromEuler(_gE); _gq2.setFromAxisAngle(new V3(0, 0, 1), sd > 0 ? flap : Math.PI - flap);
        _obj.position.set(g.x, y + 0.42, g.z).add(new V3(sd * 0.1, 0, 0).applyQuaternion(_gq)); _obj.quaternion.copy(_gq).multiply(_gq2); _obj.updateMatrix(); m.setMatrixAt(i, _obj.matrix);
      }
    }
    GS.body.instanceMatrix.needsUpdate = true; GS.wl.instanceMatrix.needsUpdate = true; GS.wr.instanceMatrix.needsUpdate = true;
  }

  /* ---- round 20: the hole intro and the course flyover, rebuilt as calm moves (round 18's swung the look 180 deg over the pin,
     spun overhead and ran up to 300 m/s; Taylor: "disorienting... doesn't look very streamlined").
     Hole intro, the same on every hole: the camera starts at rest high behind the tee looking down the hole, glides forward at
     one height over the line of play (eased in and out; it turns only as much as the hole bends), stops short of the green
     looking at the pin, dips to the haze for a moment and lands on the ball's address. Tap skips (straight to the address).
     Course flyover (a new round's first hole, the scenery file's `intro`): the same kind of move through the file's landmarks:
     one cruising height, one speed, the look turning at most INTRO.flyTurn deg/s and never away from the way it flies; it ends
     at rest exactly where hole 1's intro starts. Hold = 3x, Skip ends it, as round 18 ---- */
  const INTRO = { dip: 0.16, land: 0.5, landBack: 6, landUp: 2.2, ramp: 0.7, stop: 0.8, flyTurn: 18, flyPitchTurn: 8, flyV: 36, flyVMax: 50, flyMax: 16 };
  const D2D = 180 / Math.PI;
  // a smoothed copy: max over +-r (so the result never dips under the input), then the mean over +-r
  function liftSmooth(a, r) {
    const n = a.length, m = new Float32Array(n), o = new Float32Array(n);
    for (let i = 0; i < n; i++) { let v = -1e9; for (let k = Math.max(0, i - r); k <= Math.min(n - 1, i + r); k++) v = Math.max(v, a[k]); m[i] = v; }
    for (let i = 0; i < n; i++) { let v = 0, c = 0; for (let k = i - r; k <= i + r; k++) { v += m[clamp(k, 0, n - 1)]; c++; } o[i] = v / c; }
    return o;
  }
  function boxSmooth(a, r) { const n = a.length, o = new Float32Array(n); for (let i = 0; i < n; i++) { let v = 0, c = 0; for (let k = i - r; k <= i + r; k++) { v += a[clamp(k, 0, n - 1)]; c++; } o[i] = v / c; } return o; }
  // distance fraction at time t of a move of length T: eased in over `ra` s and out over `rb` s (sine ramps), constant speed between
  function trapU(t, T, ra, rb) {
    const v = 1 / (T - (ra + rb) / 2); t = clamp(t, 0, T);
    if (t < ra) return v / 2 * (t - ra / Math.PI * Math.sin(Math.PI * t / ra));
    const tb = T - t; if (tb < rb) return 1 - v / 2 * (tb - rb / Math.PI * Math.sin(Math.PI * tb / rb));
    return v * (ra / 2 + t - ra);
  }
  function introPlan(h) {
    const b = G.ball, A = addrFor(G.club), ax = Math.sin(G.aim), az = Math.cos(G.aim), P = h.pts, Ls = Math.max(30, P[P.length - 1].s), pin = h.pin;
    const lineAt = (s, o) => {   // the line of play at s (straight on behind the tee)
      if (s <= 0) { const a = P[0], c = P[1], l = Math.hypot(c.x - a.x, c.z - a.z) || 1; o.x = a.x + (c.x - a.x) / l * s; o.z = a.z + (c.z - a.z) / l * s; return o; }
      let i = 0; while (i < P.length - 2 && P[i + 1].s < s) i++;
      const a = P[i], c = P[i + 1], t = clamp((s - a.s) / Math.max(1e-6, c.s - a.s), 0, 1); o.x = lerp(a.x, c.x, t); o.z = lerp(a.z, c.z, t); return o;
    };
    // height over the (smoothed) ground, start behind the tee, stop short of the pin, how far ahead the look leads
    const H = clamp(14 + Ls * 0.075, 22, 50), s0 = -clamp(Ls * 0.07, 18, 32), s1 = Math.max(Ls * 0.45, Ls - clamp(H * 1.6, 40, 80)), La = clamp(Ls * 0.42, 55, 190);
    const N = Math.max(30, Math.ceil((s1 - s0) / 3)), q = { x: 0, z: 0 }, X = new Float32Array(N + 1), Z = new Float32Array(N + 1), Gd = new Float32Array(N + 1), Yw = new Float32Array(N + 1), Pt = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) {
      const s = lerp(s0, s1, i / N); let x = 0, z = 0;
      for (let k = -4; k <= 4; k++) { lineAt(Math.min(Ls, s + k * 6), q); x += q.x / 9; z += q.z / 9; }   // the line smoothed over +-24 m
      const w = 1 - E.smoothstep(0, 70, s); x = lerp(x, b.x + ax * s, w); z = lerp(z, b.z + az * s, w);   // on the aim line off the tee
      X[i] = x; Z[i] = z;
      let g = h.height(x, z);   // the ground, and the tops of the hole's trees near the track (6 m clear)
      for (const t of h.trees) { const dx = t.x - x, dz = t.z - z; if (dx * dx + dz * dz < 196) { const top = (t.y != null ? t.y : h.height(t.x, t.z)) + (t.h != null ? t.h : (t.cy || 0) + (t.cr || 0)); if (top > g + H - 6) g = top + 6 - H; } }
      Gd[i] = g;
    }
    const Y = liftSmooth(Gd, 24); for (let i = 0; i <= N; i++) Y[i] += H;
    for (let i = 0; i <= N; i++) {   // the look: a point La ahead on the line, sliding onto the pin as the green nears
      const s = lerp(s0, s1, i / N); lineAt(Math.min(Ls, s + La), q); const wp = E.smoothstep(Ls - La * 0.6, Ls, s + La);
      const lx = lerp(q.x, pin.x, wp), lz = lerp(q.z, pin.z, wp), ly = lerp(h.height(q.x, q.z), pin.y, wp);
      Yw[i] = Math.atan2(lx - X[i], lz - Z[i]); Pt[i] = Math.atan2(ly - Y[i], Math.hypot(lx - X[i], lz - Z[i]));
      if (i > 0) Yw[i] = Yw[i - 1] + ((Yw[i] - Yw[i - 1] + 3 * Math.PI) % (2 * Math.PI) - Math.PI);   // unwrapped
    }
    const Tg = clamp(2.0 + Ls / 360, 2.4, 3.3);
    return { h, N, X, Y, Z, yaw: boxSmooth(boxSmooth(Yw, 12), 12), pitch: boxSmooth(boxSmooth(Pt, 8), 8), Tg, T: Tg + INTRO.land,
      endP: new V3(b.x - ax * A.back, b.y + A.up, b.z - az * A.back), endL: new V3(b.x + ax * ADDR.ahead, b.y - A.down, b.z + az * ADDR.ahead), fov: A.fov, ax, az };
  }
  // the camera on a sampled track at index position f (0..N): position, and a look point 60 m along its heading
  function trackAt(I, f, outP, outL) {
    f = clamp(f, 0, I.N); const i = Math.min(I.N - 1, Math.floor(f)), u = f - i, yw = lerp(I.yaw[i], I.yaw[i + 1], u), pt = lerp(I.pitch[i], I.pitch[i + 1], u);
    outP.set(lerp(I.X[i], I.X[i + 1], u), lerp(I.Y[i], I.Y[i + 1], u), lerp(I.Z[i], I.Z[i + 1], u));
    outL.set(outP.x + Math.sin(yw) * Math.cos(pt) * 60, outP.y + Math.sin(pt) * 60, outP.z + Math.cos(yw) * Math.cos(pt) * 60);
  }
  // the dip to the haze between the glide and the landing (a plain layer over the 3D view, under the HUD)
  let fadeEl = null;
  function introFade(a, th) {
    if (!fadeEl) { const fx = $('fx'); if (!fx || !fx.parentNode) return; fadeEl = document.createElement('div'); fadeEl.id = 'introFade';
      fadeEl.style.cssText = 'position:absolute;left:0;top:0;right:0;bottom:0;pointer-events:none;opacity:0'; fx.parentNode.insertBefore(fadeEl, fx.nextSibling); }
    if (th) fadeEl.style.background = css(th.fog || 0xd6e9ef);
    const v = a > 0.001 ? a.toFixed(3) : '0'; if (fadeEl._a !== v) { fadeEl._a = v; fadeEl.style.opacity = v; }
  }
  function introStep(dt) {
    const h = G.hole;
    if (!G.introP || G.introP.h !== h) G.introP = introPlan(h);
    const I = G.introP; G.timer += dt;
    if (G.timer >= I.T) {   // the end (or a tap: straight to the address)
      cam.tPos.copy(I.endP); cam.tLook.copy(I.endL); cam.tFov = I.fov; camHardSet(); introFade(0);
      G.mode = 'aim'; G.introP = null; updateHUD(true); return;
    }
    if (G.timer < I.Tg) {   // the glide
      trackAt(I, trapU(G.timer, I.Tg, INTRO.ramp, INTRO.stop) * I.N, cam.tPos, cam.tLook); cam.tFov = ADDR.fov0;
      introFade(E.smoothstep(I.Tg - INTRO.dip, I.Tg, G.timer), themeFor(h));
    } else {   // the landing: from a little back and up onto the address, as the haze clears
      const u = clamp((G.timer - I.Tg) / INTRO.land, 0, 1), e = 1 - Math.pow(1 - u, 3), k = (1 - e);
      cam.tPos.set(I.endP.x - I.ax * INTRO.landBack * k, I.endP.y + INTRO.landUp * k, I.endP.z - I.az * INTRO.landBack * k); cam.tLook.copy(I.endL); cam.tFov = I.fov;
      introFade(1 - E.smoothstep(0, 0.45, u));
    }
    camHardSet(); cam.k = 12;
  }

  const FLY = { on: false, t: 0, T: 0, P: null, caps: null, hold: false, title: null };
  function flyBuild(hole) {
    const S = sceneryOf(hole), I0 = S && S.intro, C = SCN.ready ? SCN : null;
    if (!I0 || !I0.path || I0.path.length < 1 || !C) return null;
    const q = { x: 0, z: 0 }, wps = [];
    // keep the camera well clear of roofs: 18 m over any building within 40 m of the track (30 m over named ones within 60 m),
    // and 10 m over any tree top within 18 m
    const tops = (S.structures || []).filter((s) => s.kind === 'building' || s.kind === 'footprint' || s.kind === 'tower' || s.kind === 'grandstand').map((s) => { let e = s.e, n = s.n; if (s.p) { e = 0; n = 0; const k = s.p.length / 2; for (let i = 0; i < k; i++) { e += s.p[2 * i] / k; n += s.p[2 * i + 1] / k; } } return [e, n, C.ground(e, n) + (s.h || 6) + (s.roofH || 3) + (s.name ? 30 : 18), s.name ? 60 : 40]; });
    for (const t of C.R.trees2) if (t[2] > 9) tops.push([t[0], t[1], C.ground(t[0], t[1]) + t[2] + 10, 18]);
    const tH = tops.map((t) => { map2hole(hole, t[0], t[1], q); return [q.x, q.z, t[2], t[3]]; });
    // where it ends: hole 1's intro start, at rest
    const IP = introPlan(hole), eP = new V3(), eL = new V3(); trackAt(IP, 0, eP, eL);
    const eYaw = IP.yaw[0], ePitch = IP.pitch[0], eDir = new V3(Math.sin(eYaw), 0, Math.cos(eYaw));
    for (const w of I0.path) { map2hole(hole, w.p[0], w.p[1], q); const px = q.x, pz = q.z; map2hole(hole, w.look[0], w.look[1], q); wps.push({ x: px, z: pz, agl: w.p[2] || 60, lx: q.x, lz: q.z, ly: C.ground(w.look[0], w.look[1]) + (w.look[2] || 0), cap: w.caption || null }); }
    // a last landmark ahead of the end (over hole 1's own fairway) would make the camera back into place: leave it out
    while (wps.length > 1) { const w = wps[wps.length - 1], dx = w.x - eP.x, dz = w.z - eP.z, f = dx * eDir.x + dz * eDir.z; if (f > 25 && Math.abs(dx * eDir.z - dz * eDir.x) < 160) wps.pop(); else break; }
    // the track: a centripetal Catmull-Rom curve through the landmarks and the end (arriving along the end's heading), sampled every 2 m
    const K = wps.map((w) => [w.x, w.z]); K.push([eP.x, eP.z]);
    const ctl = [[2 * K[0][0] - K[1][0], 2 * K[0][1] - K[1][1]], ...K, [eP.x + eDir.x * 40, eP.z + eDir.z * 40]];
    const tr = [];
    for (let i = 1; i < ctl.length - 2; i++) {
      const p0 = ctl[i - 1], p1 = ctl[i], p2 = ctl[i + 1], p3 = ctl[i + 2], kk = (a, c) => Math.max(1e-3, Math.sqrt(Math.hypot(c[0] - a[0], c[1] - a[1])));
      const t0 = 0, t1 = t0 + kk(p0, p1), t2 = t1 + kk(p1, p2), t3 = t2 + kk(p2, p3), n = Math.max(4, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 2));
      for (let j = (i === 1 ? 0 : 1); j <= n; j++) {
        const t = lerp(t1, t2, j / n), L = (a, c, ta, tb) => [((tb - t) * a[0] + (t - ta) * c[0]) / (tb - ta), ((tb - t) * a[1] + (t - ta) * c[1]) / (tb - ta)];
        const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3), B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3), Cc = L(B1, B2, t1, t2);
        tr.push({ x: Cc[0], z: Cc[1], k: i - 1 + j / n });   // k: the landmark index it is at (fraction between)
      }
    }
    let len = 0; tr[0].s = 0; for (let i = 1; i < tr.length; i++) { len += Math.hypot(tr[i].x - tr[i - 1].x, tr[i].z - tr[i - 1].z); tr[i].s = len; }
    // the time: one speed, eased in and out; no longer than INTRO.flyMax s (faster then, up to flyVMax m/s)
    const ra = 1.6, rb = 2.2; let T = len / INTRO.flyV + (ra + rb) / 2; if (T > INTRO.flyMax) T = Math.max(INTRO.flyMax, len / INTRO.flyVMax + (ra + rb) / 2); T = Math.max(T, 7);
    const DT = 1 / 30, NS = Math.ceil(T / DT), X = new Float32Array(NS + 1), Z = new Float32Array(NS + 1), Gr = new Float32Array(NS + 1), Kk = new Float32Array(NS + 1);
    let j = 0;
    for (let i = 0; i <= NS; i++) {
      const s = trapU(i * DT, T, ra, rb) * len; while (j < tr.length - 2 && tr[j + 1].s < s) j++;
      const a = tr[j], c = tr[j + 1], u = clamp((s - a.s) / Math.max(1e-6, c.s - a.s), 0, 1); X[i] = lerp(a.x, c.x, u); Z[i] = lerp(a.z, c.z, u); Kk[i] = lerp(a.k, c.k, u);
    }
    // one cruising height over the ground (the file's middle height, 50-80 m), clear of roofs and trees, smoothed over ~8 s of flight;
    // the last part eases down to the intro's start height
    const ags = wps.map((w) => w.agl).sort((a, c) => a - c), Hc = clamp(ags[ags.length >> 1], 50, 80);
    const Cl = new Float32Array(NS + 1);   // the height the roofs and tree tops ask for
    for (let i = 0; i <= NS; i++) { Gr[i] = hole.height(X[i], Z[i]) + Hc; let y = -1e9; for (const t of tH) if (Math.abs(t[0] - X[i]) < t[3] && Math.abs(t[1] - Z[i]) < t[3]) y = Math.max(y, t[2]); Cl[i] = y; }
    const Yc = liftSmooth(Gr, Math.round(4 / DT)), D0 = new Float32Array(NS + 1), nEnd = Math.round(Math.min(T * 0.5, 6) / DT);
    for (let i = 0; i <= NS; i++) D0[i] = lerp(Yc[i], eP.y, E.smoothstep(NS - nEnd, NS, i));
    const need = new Float32Array(NS + 1); for (let i = 0; i <= NS; i++) need[i] = Math.max(0, Cl[i] - D0[i]);
    const lift = liftSmooth(need, Math.round(1.5 / DT)), Ys = new Float32Array(NS + 1), nL = Math.round(2 / DT);
    for (let i = 0; i <= NS; i++) Ys[i] = D0[i] + lift[i] * (1 - E.smoothstep(NS - nL, NS, i));   // the intro's start is clear by its own rule
    Ys[NS] = eP.y;
    // the look: toward each landmark's own look point (blended between them), never more than 70 deg off the way it flies and
    // 6-36 deg down; smoothed over ~2 s, turning at most flyTurn deg/s, ending on the intro's heading
    const yawD = new Float32Array(NS + 1), pitD = new Float32Array(NS + 1), nW = wps.length;
    for (let i = 0; i <= NS; i++) {
      const kf = Math.min(Kk[i], nW), k0 = Math.floor(kf), u = E.smoothstep(0.25, 1, kf - k0), A = wps[Math.min(k0, nW - 1)], Bw = k0 + 1 < nW ? wps[k0 + 1] : null;
      let lx = A.lx, ly = A.ly, lz = A.lz; if (Bw) { lx = lerp(A.lx, Bw.lx, u); ly = lerp(A.ly, Bw.ly, u); lz = lerp(A.lz, Bw.lz, u); } else if (k0 >= nW - 1) { lx = lerp(A.lx, eL.x, u); ly = lerp(A.ly, eL.y, u); lz = lerp(A.lz, eL.z, u); }
      const i2 = Math.min(NS, i + 3), i1 = Math.max(0, i2 - 6), mv = Math.atan2(X[i2] - X[i1], Z[i2] - Z[i1]);
      let yw = Math.atan2(lx - X[i], lz - Z[i]); const off = ((yw - mv + 3 * Math.PI) % (2 * Math.PI)) - Math.PI; if (Math.abs(off) > 70 / D2D) yw = mv + Math.sign(off) * 70 / D2D;
      yawD[i] = i ? yawD[i - 1] + ((yw - yawD[i - 1] + 3 * Math.PI) % (2 * Math.PI) - Math.PI) : yw;
      pitD[i] = clamp(Math.atan2(ly - Ys[i], Math.hypot(lx - X[i], lz - Z[i])), -36 / D2D, -6 / D2D);
    }
    // the end heading, unwrapped next to the last sample
    const eY = yawD[NS] + ((eYaw - yawD[NS] + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
    const nB = Math.round(Math.min(3, T * 0.3) / DT); for (let i = NS - nB; i <= NS; i++) { const w = E.smoothstep(NS - nB, NS, i); yawD[i] = lerp(yawD[i], eY, w); pitD[i] = lerp(pitD[i], ePitch, w); }
    let Yw = boxSmooth(boxSmooth(yawD, 30), 30), Pt = boxSmooth(boxSmooth(pitD, 24), 24);
    const lim = (a, rate, a0, a1) => { const m = rate / D2D * DT; a[0] = a0; for (let i = 1; i < a.length; i++) a[i] = clamp(a[i], a[i - 1] - m, a[i - 1] + m); a[a.length - 1] = a1; for (let i = a.length - 2; i >= 0; i--) a[i] = clamp(a[i], a[i + 1] - m, a[i + 1] + m); };
    lim(Yw, INTRO.flyTurn, Yw[0], eY); lim(Pt, INTRO.flyPitchTurn, Pt[0], ePitch);
    // captions: each landmark's when the camera comes level with it
    const caps = wps.map((w, i) => ({ cap: w.cap, t: (() => { for (let n = 0; n <= NS; n++) if (Kk[n] >= i) return n * DT; return 0; })() })).filter((c) => c.cap);
    return { N: NS, X, Y: Ys, Z, yaw: Yw, pitch: Pt, DT, T: NS * DT, caps, title: I0.title || E.COURSES[hole.course].name, sub: I0.sub || '', len, intro: IP };
  }
  function flyAt(t, outP, outL) {
    const P = FLY.P; trackAt(P, t / P.DT, outP, outL);
    let cap = null; for (const c of P.caps) if (t >= c.t && t - c.t < 2.8) cap = c.cap;
    return cap;
  }
  function flyStart(hole) {
    FLY.P = flyBuild(hole); if (!FLY.P) return false;
    FLY.on = true; FLY.t = 0; FLY.hold = false; FLY.capShown = null; G.mode = 'flyover';
    flyCaption(FLY.P.title, FLY.P.sub, true); $('btnSkip').hidden = false; hudVis();
    return true;
  }
  function flyCaption(t, s, big) {
    const el = $('flyCap'); if (!el) return;
    if (!t) { el.classList.remove('on'); return; }
    $('flyT').textContent = t; $('flyS').textContent = s || ''; el.classList.toggle('big', !!big); el.classList.add('on');
  }
  function flyStep(dt) {
    FLY.t += dt * (FLY.hold ? 3 : 1);
    const cap = flyAt(Math.min(FLY.t, FLY.P.T), cam.tPos, cam.tLook);
    camHardSet(); cam.tFov = ADDR.fov0; cam.k = 12;
    const want = FLY.t < 3.6 ? 'title' : cap;
    if (want !== FLY.capShown) { FLY.capShown = want; if (want === 'title') flyCaption(FLY.P.title, FLY.P.sub, true); else flyCaption(want, '', false); }
    if (FLY.t >= FLY.P.T) flyEnd();
  }
  function flyEnd() {
    if (!FLY.on) return;
    FLY.on = false; flyCaption(null); $('btnSkip').hidden = true;
    G.mode = 'intro'; hudVis(); G.timer = 0; G.fromFly = true; G.introP = FLY.P && FLY.P.intro && FLY.P.intro.h === G.hole ? FLY.P.intro : null;   // round 20
    const h = G.hole; if (!introCut(G.holeIdx)) showBanner('HOLE ' + holeNo(G.holeIdx), 'PAR ' + h.par + ' · ' + fmtD(h.len).toUpperCase(), '', 2600);
  }
  // career round: the first-tee cutscene before round 1 of a tour event plays here, on the built first hole (after the flyover,
  // or in its place), then the hole's own intro and banner run as usual. A token makes a stale done (the hole replaced) do nothing
  function introCut(i) {
    const P = G.introStop;
    if (!P || i !== 0 || G.scores.length || !G.def || G.def.kind !== 'career' || G.def.stop !== P.stop || G.def.r !== 0) return false;
    G.introStop = null;
    const tok = G.introTok = {};
    const wel = window.Pros && CS[P.stop] && Pros.cast(CS[P.stop].id, P.seed, 'welcome');   // round 27: the Augusta welcome
    const go = () => {
      if (G.introTok !== tok) return; G.introTok = null;
      G.mode = 'intro'; G.timer = 0; G.introP = null; G.fromFly = false;   // round 20's intro plans its own move from where the scene left the camera
      // round 26: put the camera on the intro's first spot now. A scene that ends by itself hands back inside this frame's update,
      // after the mode switch, so the frame was drawn from the camera saved before the scene (with no flyover: the pin view
      // startHole parks it at) - a one-frame flash of the green between the scene and the intro
      introStep(0);
      const h = G.hole; showBanner('HOLE ' + holeNo(G.holeIdx), 'PAR ' + h.par + ' · ' + fmtD(h.len).toUpperCase(), '', 2600);
    };
    cutscene('intro', { stop: P.stop, seed: P.seed }, () => { if (G.introTok !== tok) return; if (wel && CUT.ended !== 'skip') cutscene('intro', { stop: P.stop, seed: P.seed, welcome: true }, go); else go(); });
    return true;
  }

  function buildPin(hole, th, group) {
    const pin = hole.pin, depth = 0.102;
    // a real cup: white liner, dark soil below, and a depth-only lid that stops the green drawing over it
    const wg = new THREE.CylinderGeometry(E.CUP_R, E.CUP_R, depth, 32, 24, true).translate(0, -depth / 2, 0);
    const wp = wg.attributes.position, wc = [];
    for (let i = 0; i < wp.count; i++) {
      const y = wp.getY(i);
      if (y > -0.026) wc.push(0.94, 0.94, 0.92);
      else { const k = 0.34 - 0.18 * (-y / depth); wc.push(k, k * 0.78, k * 0.58); }
    }
    wg.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3));
    const wall = new THREE.Mesh(wg, matCupWall); wall.position.set(pin.x, pin.y + 0.001, pin.z); wall.renderOrder = -3; group.add(wall);
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(E.CUP_R, 32).rotateX(-Math.PI / 2), matCupBottom);
    bottom.position.set(pin.x, pin.y - depth + 0.001, pin.z); bottom.renderOrder = -3; group.add(bottom);
    const lid = new THREE.Mesh(new THREE.CircleGeometry(E.CUP_R * 0.995, 32).rotateX(-Math.PI / 2), matCupMask);
    const n = hole.normal(pin.x, pin.z, { x: 0, y: 0, z: 0 });
    lid.quaternion.setFromUnitVectors(new V3(0, 1, 0), new V3(n.x, n.y, n.z));
    lid.position.set(pin.x, pin.y + 0.0015, pin.z); lid.renderOrder = -2; group.add(lid);
    // round 16.2: the cup's cut edge: a thin soft ring of darker soil and bruised turf round the hole, so the cup reads as cut into
    // the green, not drawn on it (a dark-to-clear gradient, multiplied so it keeps the green's own shade)
    { const N = 40, P = [], C = [], I = [];
      for (const [r, k] of [[1, 0.62], [1.12, 0.8], [1.32, 1]]) for (let j = 0; j < N; j++) { const a = j / N * Math.PI * 2; P.push(Math.sin(a) * E.CUP_R * r, 0, Math.cos(a) * E.CUP_R * r); C.push(k, k * 1.01, k * 0.97); }
      for (let rr = 0; rr < 2; rr++) for (let j = 0; j < N; j++) { const a = rr * N + j, b = rr * N + (j + 1) % N; I.push(a, a + N, b, b, a + N, b + N); }
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); rg.setIndex(I);
      const rim = new THREE.Mesh(rg, matMark); rim.quaternion.copy(lid.quaternion); rim.position.set(pin.x, pin.y + 0.002, pin.z); rim.renderOrder = 2; group.add(rim); }
    const flag = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 2.4, 8).translate(0, 1.1, 0), matPole);
    // round 16.2: a dark ferrule where the stick meets the cup, and a thin band at the top under the flag
    pole.add(new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0135, 0.05, 8).translate(0, -0.07, 0), matFerrule));
    pole.add(new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0135, 0.03, 8).translate(0, 2.29, 0), matFerrule));
    // the cloth: the same plane twice, back to back, the back one with its winding reversed and its u mirrored, so the logo
    // reads the right way round from both sides (both halves wave together: the wave moves every vertex by its x)
    const fg = flagGeometry();
    if (matFlag.map) matFlag.map.dispose();
    // round 13.1: on a real course the flag carries the course's name and the hole number, in the course's own flag colours
    // (THEMES[key].flag, else white with dark green lettering); plain lettering only, no club's emblem. Generated courses keep the G$
    const FL = hole.real ? courseFlag(hole, th) : null;
    matFlag.map = FL ? flagTextureCourse(FL, hole.cfg.index + 1) : flagTexture(th.accent); matFlag.color.setHex(0xffffff);
    matFlag.emissive.setHex(FL ? new THREE.Color(FL.bg).multiplyScalar(0.16).getHex() : 0x3a2a00); matFlag.needsUpdate = true;
    flag.add(pole); flag.add(new THREE.Mesh(fg, matFlag));
    flag.position.set(pin.x, pin.y, pin.z);
    group.add(flag);
    world.flag = flag; world.flagGeo = fg; world.flagBase = Float32Array.from(fg.attributes.position.array);
  }

  function flagGeometry() {
    const pg = new THREE.PlaneGeometry(0.62, 0.42, 8, 2).translate(0.31, 2.08, 0);
    const p = pg.attributes.position.array, uv = pg.attributes.uv.array, ix = pg.index.array, n = p.length / 3;
    const P = new Float32Array(n * 6), U = new Float32Array(n * 4), Nn = new Float32Array(n * 6), I = new Uint16Array(ix.length * 2);
    P.set(p); P.set(p, n * 3);
    for (let i = 0; i < n; i++) { U[i * 2] = uv[i * 2]; U[i * 2 + 1] = uv[i * 2 + 1]; U[(n + i) * 2] = 1 - uv[i * 2]; U[(n + i) * 2 + 1] = uv[i * 2 + 1]; Nn[i * 3 + 2] = 1; Nn[(n + i) * 3 + 2] = -1; }
    for (let t = 0; t < ix.length; t += 3) { I[t] = ix[t]; I[t + 1] = ix[t + 1]; I[t + 2] = ix[t + 2]; I[ix.length + t] = ix[t] + n; I[ix.length + t + 1] = ix[t + 2] + n; I[ix.length + t + 2] = ix[t + 1] + n; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    pg.dispose(); return g;
  }
  // the flag's G$ mark: G in the brand face, S with the menu logo's club through it (same paths, same placement, the club's
  // cut-out stroke in the flag colour), green on the flag colour, the mark FEEL.flagMark.h of the flag's height
  const CLUB_PATHS = ['M41 80 L59 80 L58 250 L42 250 Z', 'M33 17 A17 17 0 0 1 67 17 L67 75 A17 17 0 0 1 33 75 Z', 'M60 236 L60 268 C60 284 54 292 40 292 L-4 292 C-16 292 -22 284 -20 274 C-18 266 -10 262 0 262 L34 262 C40 262 42 258 42 252 L42 236 Z'];
  // round 13.1: a real course's flag: { bg, ink, name } for this hole. `byHole` (the Old Course) gives other colours to some holes
  function courseFlag(hole, th) {
    const F = th.flag || {}, n = hole.cfg.index + 1, o = (F.byHole && F.byHole(n)) || {};
    return { bg: o.bg != null ? o.bg : F.bg != null ? F.bg : 0xffffff, ink: o.ink != null ? o.ink : F.ink != null ? F.ink : PALETTE.green, name: F.script ? (F.name || E.COURSES[hole.course].name) : (F.name || E.COURSES[hole.course].name).toUpperCase(), emblem: F.emblem || null, pattern: F.pattern || null, bg2: F.bg2, fly: F.fly != null ? F.fly : null, script: !!F.script };
  }
  function flagTextureCourse(F, num) {
    const W = 512, Hc = Math.round(512 * 0.42 / 0.62), c = document.createElement('canvas'); c.width = W; c.height = Hc;
    const g = c.getContext('2d'), pad = 34;
    g.fillStyle = css(F.bg); g.fillRect(0, 0, W, Hc);
    // round 18: a checkerboard (Cypress Point), a band of colour at the fly end (Royal Melbourne)
    if (F.pattern === 'checker') { const nx = 5, ny = 4; g.fillStyle = css(F.bg2 != null ? F.bg2 : 0xffffff); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if ((i + j) % 2) g.fillRect(i * W / nx, j * Hc / ny, W / nx + 1, Hc / ny + 1); }
    const flyW = F.fly != null ? W * 0.2 : 0; if (flyW) { g.fillStyle = css(F.fly); g.fillRect(W - flyW, 0, flyW, Hc); }
    const cx = (W - flyW) / 2, outline = F.pattern === 'checker';
    const txt = (str, x, y) => { if (outline) { g.lineWidth = 10; g.lineJoin = 'round'; g.strokeStyle = css(F.bg2 != null ? F.bg2 : 0xffffff); g.strokeText(str, x, y); } g.fillText(str, x, y); };
    g.fillStyle = css(F.ink); g.textAlign = 'center';
    // the hole number, big, in the brand's display face
    g.textBaseline = 'alphabetic'; g.font = 'italic 900 ' + Math.round(Hc * 0.6) + 'px Fraunces, Georgia, serif';
    txt(String(num), cx + (F.emblem === 'acorn' ? W * 0.1 : 0), Hc * 0.8);
    // the course's name across the top, sized to fit (in script for a club whose flag writes it that way)
    const face = F.script ? ((w) => '700 ' + w + 'px "Dancing Script", "Snell Roundhand", cursive') : ((w) => '800 ' + w + 'px Archivo, system-ui, sans-serif');
    let fs = F.script ? 64 : 46; g.font = face(fs);
    while (fs > 18 && g.measureText(F.name).width > W - flyW - pad * 2) { fs -= 2; g.font = face(fs); }
    g.textBaseline = 'top'; txt(F.name, cx, F.script ? 6 : 16);
    // round 18: Grey Oaks: a simple acorn of our own under the name, beside the number
    if (F.emblem === 'acorn') {
      const ax = W * 0.12, ay = Hc * 0.68, r = Hc * 0.11;
      g.fillStyle = '#9a6332'; g.beginPath(); g.ellipse(ax, ay + r * 0.35, r * 0.78, r, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#c48a4e'; g.beginPath(); g.ellipse(ax - r * 0.25, ay + r * 0.2, r * 0.18, r * 0.45, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#5b3a1e'; g.beginPath(); g.ellipse(ax, ay - r * 0.45, r * 0.95, r * 0.5, 0, Math.PI, Math.PI * 2); g.lineTo(ax + r * 0.95, ay - r * 0.35); g.lineTo(ax - r * 0.95, ay - r * 0.35); g.closePath(); g.fill();
      g.strokeStyle = '#5b3a1e'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(ax, ay - r * 0.9); g.quadraticCurveTo(ax + r * 0.15, ay - r * 1.3, ax + r * 0.4, ay - r * 1.4); g.stroke();
      // the little red and gold flag beside the acorn (Taylor: "has a red gold flag on it too")
      const px = ax + r * 1.25, top = ay - r * 1.5, bot = ay + r * 1.3, fw = r * 1.1, fh = r * 0.8;
      g.strokeStyle = '#3a3a3a'; g.lineWidth = 4; g.beginPath(); g.moveTo(px, top); g.lineTo(px, bot); g.stroke();
      g.fillStyle = '#c8202e'; g.fillRect(px, top, fw, fh / 2); g.fillStyle = '#d9a520'; g.fillRect(px, top + fh / 2, fw, fh / 2);
    }
    // round 18: Franklin Bridge's flag: a simple red bridge of our own under the name (a humped deck, rails and posts), the number beside it
    if (F.emblem === 'bridge') {
      const bx = W * 0.2, by = Hc * 0.74, bw = W * 0.24, rise = Hc * 0.12; g.strokeStyle = '#c0322b'; g.fillStyle = '#c0322b'; g.lineCap = 'round';
      g.lineWidth = 9; g.beginPath(); g.moveTo(bx - bw / 2, by); g.quadraticCurveTo(bx, by - rise * 2, bx + bw / 2, by); g.stroke();
      g.lineWidth = 5; g.beginPath(); g.moveTo(bx - bw / 2, by - rise * 0.75); g.quadraticCurveTo(bx, by - rise * 2.7, bx + bw / 2, by - rise * 0.75); g.stroke();
      for (let k = 0; k <= 4; k++) { const u = k / 4, x = bx - bw / 2 + bw * u, y0 = by - rise * 2 * 2 * u * (1 - u), y1 = by - rise * 0.75 - rise * 1.95 * 2 * u * (1 - u) * 1.0; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); }
      g.lineWidth = 3; g.strokeStyle = 'rgba(70,110,140,0.55)'; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(bx - bw * 0.42, by + 10 + k * 8); g.quadraticCurveTo(bx, by + 6 + k * 8, bx + bw * 0.42, by + 10 + k * 8); g.stroke(); }
    }
    const t = new THREE.CanvasTexture(c); t.anisotropy = maxAniso; return t;
  }
  function flagTexture(bg) {
    const W = 512, Hc = Math.round(512 * 0.42 / 0.62), c = document.createElement('canvas'); c.width = W; c.height = Hc;
    const g = c.getContext('2d'), FM = FEEL.flagMark;
    g.fillStyle = css(bg); g.fillRect(0, 0, W, Hc);
    // em size from the mark's height: the club runs from 1.036 em above the baseline to 0.124 em below (1.16 em)
    const em = FM.h * Hc / 1.16, font = 'italic 900 ' + em.toFixed(1) + 'px Fraunces, Georgia, serif';
    g.font = font; g.textBaseline = 'alphabetic';
    const wG = g.measureText('G').width, wS = g.measureText('S').width, mL = 0.05 * em, mR = 0.02 * em;
    const total = wG + mL + wS + mR, x0 = (W - total) / 2 + FM.dx * em, base = Hc / 2 + (1.036 - 0.58) * em;
    g.fillStyle = css(PALETTE.green);
    g.fillText('G', x0, base);
    const xS = x0 + wG + mL; g.fillText('S', xS, base);
    // the club: the logo's SVG box (height 1.16 em, width 0.3867 em, top 1.036 em above the baseline, centred on the S) and its rotate(13 50 150)
    const k = 1.16 * em / 300, bx = xS + wS / 2 - 0.1933 * em + 0.01 * em, by = base - 1.036 * em;
    g.save(); g.translate(bx, by); g.scale(k, k); g.translate(50, 150); g.rotate(13 * Math.PI / 180); g.translate(-50, -150);
    g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = css(bg); g.fillStyle = css(PALETTE.green);
    for (const d of CLUB_PATHS) { const p2 = new Path2D(d); g.stroke(p2); g.fill(p2); }
    g.restore();
    const t = new THREE.CanvasTexture(c); t.anisotropy = maxAniso; return t;
  }

  // round 13.1: tee markers. They were 16 cm yellow boxes 2.6 m out to each side, at the very edge of the levelled tee, so on a sloping
  // real tee one sank into the bank and the other stood alone (a "random yellow box"). Now a pair of round markers on a short peg, as
  // real ones are, 2 m either side of the ball's line and a metre ahead of it, on the flat of the tee
  function buildTee(hole, th, group) {
    const head = new THREE.IcosahedronGeometry(0.07, 1).scale(1, 0.85, 1).translate(0, 0.085, 0), peg = new THREE.CylinderGeometry(0.012, 0.012, 0.05, 6).translate(0, 0.025, 0);
    const mat = new THREE.MeshLambertMaterial({ color: th.accent }), matPeg = new THREE.MeshLambertMaterial({ color: 0x3a3a34 });
    const r = hole.tee.rot, fx = Math.sin(r), fz = Math.cos(r), sx = Math.cos(r), sz = -Math.sin(r);
    for (const sd of [-1, 1]) {
      const x = hole.tee.x + sx * 2.0 * sd + fx * 1.0, z = hole.tee.z + sz * 2.0 * sd + fz * 1.0, y = hole.height(x, z);
      for (const [g, m] of [[head, mat], [peg, matPeg]]) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); group.add(o); }
    }
  }

  // slope read for putting: drifting dots plus a draped grid
  function buildDots(hole, group) {
    const pts = [], dat = [], step = 0.85, R = Math.max(hole.grx, hole.grz) + 1, n = { x: 0, y: 0, z: 0 };
    for (let x = hole.green.x - R; x <= hole.green.x + R; x += step) for (let z = hole.green.z - R; z <= hole.green.z + R; z += step) {
      if (hole.greenQ(x, z) > 0.97) continue;
      hole.normal(x, z, n);
      const sl = Math.sqrt(n.x * n.x + n.z * n.z) / n.y, l = Math.hypot(n.x, n.z) || 1;
      // round 5: on the drawn (exaggerated) surface, dropping at its steeper drawn slope; the flow speed is still the real slope
      const m = 1 + (reliefOf(hole) - 1) * greenW(hole, x, z);
      dat.push({ x, z, y: hVis(x, z, hole), dx: n.x / l, dz: n.z / l, sl, slv: sl * m, ph: hash2(x, z) });
      pts.push(x, 0, z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.05, map: dotTex, alphaTest: 0.2, transparent: true, opacity: 0.8, depthWrite: false });
    const P = new THREE.Points(geo, mat); P.frustumCulled = false; P.renderOrder = 4; P.visible = false;
    group.add(P);
    world.dots = P; world.dotData = dat;
    // slope grid (round 5): on the drawn surface, as screen-space ribbons (see matGrid)
    const L = [], GS = FEEL.green.gridGap, seg = 0.3, Rg = Math.max(hole.grx, hole.grz) + 0.5;
    const line = (fx) => {
      for (let a = -Rg; a <= Rg; a += GS) {
        let prev = null;
        for (let b = -Rg; b <= Rg; b += seg) {
          const [x, z] = fx(a, b);
          if (hole.greenQ(x, z) < 0.985) { const y = hVis(x, z, hole) + 0.012; if (prev) L.push(prev[0], prev[1], prev[2], x, y, z); prev = [x, y, z]; } else prev = null;
        }
      }
    };
    const ox = Math.round(hole.green.x / GS) * GS, oz = Math.round(hole.green.z / GS) * GS;
    line((a, b) => [ox + a, hole.green.z + b]); line((a, b) => [hole.green.x + b, oz + a]);
    const nS = L.length / 6, gp = new Float32Array(nS * 12), go = new Float32Array(nS * 12), gs = new Float32Array(nS * 4), gi = [];
    for (let i = 0; i < nS; i++) {
      const A = L.slice(i * 6, i * 6 + 3), B = L.slice(i * 6 + 3, i * 6 + 6);
      [[A, B, 1], [A, B, -1], [B, A, -1], [B, A, 1]].forEach(([p, o, sd], k) => { gp.set(p, (i * 4 + k) * 3); go.set(o, (i * 4 + k) * 3); gs[i * 4 + k] = sd; });
      const v = i * 4; gi.push(v, v + 1, v + 3, v, v + 3, v + 2);
    }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(gp, 3)); gg.setAttribute('other', new THREE.BufferAttribute(go, 3));
    gg.setAttribute('side', new THREE.BufferAttribute(gs, 1)); gg.setIndex(gi);
    matGrid.uniforms.uW.value = FEEL.green.gridW; matGrid.uniforms.uA.value = FEEL.green.gridA;
    const grid = new THREE.Mesh(gg, matGrid); grid.frustumCulled = false; grid.renderOrder = 4; grid.visible = false;
    group.add(grid); world.grid = grid;
  }

  /* ---- clouds ---- */
  const CLOUD = {
    meadow: { n: 26, lit: 0xffffff, shade: 0xc4d0de, base: 0xaebccc, h0: 170, h1: 430 },
    links: { n: 36, lit: 0xf3f5f7, shade: 0xb7c1cc, base: 0xa1abb7, h0: 130, h1: 320 },
    desert: { n: 10, lit: 0xfffaf3, shade: 0xdbd1c7, base: 0xc9bbad, h0: 260, h1: 540 },
    autumn: { n: 22, lit: 0xfdfcfa, shade: 0xc3c8d1, base: 0xadb3bf, h0: 190, h1: 440 },
  };
  // round 11
  CLOUD['pebble-beach'] = CLOUD['cypress-point'] = CLOUD['torrey-south'] = CLOUD['torrey-north'] = { n: 20, lit: 0xffffff, shade: 0xc9d3de, base: 0xb3bfcc, h0: 190, h1: 460 };
  CLOUD['sawgrass-stadium'] = { n: 30, lit: 0xffffff, shade: 0xc2ccd8, base: 0xa9b6c4, h0: 230, h1: 520 };
  CLOUD['old-course'] = CLOUD.links;
  CLOUD['royal-melbourne-west'] = CLOUD['royal-melbourne-composite'] = { n: 24, lit: 0xffffff, shade: 0xc7d0da, base: 0xb0bccb, h0: 200, h1: 480 };   // round 13
  const cloudSrc = new THREE.IcosahedronGeometry(1, 1).attributes.position.array;
  const matCloud = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  function buildClouds(hole, th, group, sun) {
    const cfg = CLOUD[hole.courseKey] || CLOUD.meadow;
    const rand = E.mulberry32(hole.cfg.seed ^ 0xc10d);
    const cx = hole.green.x / 2, cz = hole.green.z / 2, baseY = hole.tee.y;
    const cLit = new THREE.Color(cfg.lit), cSh = new THREE.Color(cfg.shade), cBase = new THREE.Color(cfg.base), cHz = new THREE.Color(th.fog);
    const col = new THREE.Color();
    const list = [];
    const a = new V3(), b = new V3(), c = new V3(), n = new V3(), t2 = new V3();
    for (let k = 0; k < cfg.n; k++) {
      const ang = rand() * Math.PI * 2, rad = 520 + Math.pow(rand(), 0.75) * 1750;
      const W = 60 + rand() * 150;
      const yaw = rand() * Math.PI * 2, cyw = Math.cos(yaw), syw = Math.sin(yaw);
      const nb = 4 + Math.floor(rand() * 5);
      const haze = clamp((rad - 650) / 2600, 0, 0.42);
      const pos = [], cols = [];
      for (let i = 0; i < nb; i++) {
        const t = i / (nb - 1);
        const r = W * 0.2 * (0.55 + 0.6 * Math.sin(Math.PI * t)) * (0.8 + rand() * 0.45);
        const bx = (t - 0.5) * W * 0.85 + (rand() - 0.5) * W * 0.08;
        const bz = (rand() - 0.5) * W * 0.28;
        const by = r * (0.08 + rand() * 0.3), ry = r * (0.72 + rand() * 0.22);
        for (let v = 0; v < cloudSrc.length; v += 9) {
          const P = [a, b, c];
          for (let q = 0; q < 3; q++) {
            const lx = bx + cloudSrc[v + q * 3] * r, ly = Math.max(0, by + cloudSrc[v + q * 3 + 1] * ry), lz = bz + cloudSrc[v + q * 3 + 2] * r;
            P[q].set(lx * cyw + lz * syw, ly, -lx * syw + lz * cyw);
          }
          n.subVectors(b, a).cross(t2.subVectors(c, a));
          const nl = n.length(); if (nl < 1e-6) continue;
          n.divideScalar(nl);
          if (n.y < -0.6) col.copy(cBase);
          else {
            const lam = Math.max(0, n.dot(sun));
            col.copy(cSh).lerp(cLit, clamp(0.28 + 0.6 * lam + 0.22 * Math.max(0, n.y), 0, 1));
            if (n.y < 0) col.lerp(cBase, -n.y * 0.6);
          }
          col.lerp(cHz, haze);
          for (const p of P) { pos.push(p.x, p.y, p.z); cols.push(col.r, col.g, col.b); }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      const m = new THREE.Mesh(geo, matCloud);
      m.position.set(cx + Math.sin(ang) * rad, baseY + cfg.h0 + rand() * (cfg.h1 - cfg.h0), cz + Math.cos(ang) * rad);
      m.renderOrder = -50;
      group.add(m); list.push(m);
    }
    return list;
  }
  function updateClouds(dt) {
    const h = G.hole; if (!h || !world.clouds) return;
    const w = h.wind, sp = 0.8 + w.speed * 0.35;
    const dx = w.speed > 0.1 ? w.x / w.speed : 0.7, dz = w.speed > 0.1 ? w.z / w.speed : 0.7;
    const cx = h.green.x / 2, cz = h.green.z / 2;
    for (const m of world.clouds) {
      m.position.x += dx * sp * dt; m.position.z += dz * sp * dt;
      if ((m.position.x - cx) * dx + (m.position.z - cz) * dz > 2300) { m.position.x -= dx * 4500; m.position.z -= dz * 4500; }
    }
  }

  /* ---- rough lie (round 4): one flat, soft-edged dark ellipse under the ball while it rests in the rough; the ball is drawn
     sunk into it (updateBallVisual). Nothing else marks the rough: no grass blades ---- */
  const _lieN = { x: 0, y: 1, z: 0 };
  // show the lie at (x, z) if the ball rests there in the rough, else hide it
  // round 16.2: in a bunker the ball sits down in the sand (FEEL.sandLie: deeper if it came in hard, a plug), in its little crater
  function sandLie(x, z) {
    const h = G.hole, b = G.ball, L = FEEL.sandLie;
    craterMesh.visible = false; G.lieSand = 0;
    if (!h || x == null || Math.hypot(b.x - x, b.z - z) > 0.05 || h.surface(x, z) !== S.SAND) return;
    const hard = G.shot && G.shot.sandHit ? clamp(G.shot.sandHit / L.plugV, 0, 1) : 0;
    h.normal(x, z, _lieN); craterMesh.quaternion.setFromUnitVectors(_up, _v.set(_lieN.x, _lieN.y, _lieN.z));
    craterMesh.rotateY(G.shot ? Math.atan2(Math.sin(G.shot.aim), Math.cos(G.shot.aim)) : 0);
    const r = lerp(L.rest[0], L.rest[1], hard);
    craterMesh.position.set(x, h.height(x, z) + 0.003, z); craterMesh.scale.set(r, 1, r * 1.15); craterMesh.visible = true;
    G.lieSand = lerp(L.sink[0], L.sink[1], hard); G.lieK = 0;
  }
  function lieDecal(x, z) {
    const h = G.hole, b = G.ball, L = FEEL.lie;
    lieMesh.visible = false; G.lieRough = false;
    sandLie(x, z);
    if (!h || x == null || Math.hypot(b.x - x, b.z - z) > 0.05 || h.surface(x, z) !== S.ROUGH) return;
    h.normal(x, z, _lieN);
    lieMesh.quaternion.setFromUnitVectors(_up, _v.set(_lieN.x, _lieN.y, _lieN.z));
    lieMesh.rotateY(Math.atan2(h.pin.x - x, h.pin.z - z));
    lieMesh.position.set(x, h.height(x, z) + 0.002, z); lieMesh.scale.set(L.wid, 1, L.len);
    lieMesh.visible = true; G.lieRough = true; G.lieK = 0;
  }

  /* ---- impact debris and divots ---- */
  const PART_MAX = 260;
  const partMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), new THREE.MeshLambertMaterial({ color: 0xffffff }), PART_MAX);
  partMesh.frustumCulled = false; partMesh.setColorAt(0, new THREE.Color(1, 1, 1)); partMesh.count = 0; scene.add(partMesh);
  const parts = [];
  function spawnDebris(lie, club, x, y, z, dx, dz, pw) {
    const th = world.th; if (!th) return;
    let n, cols, size, up, fwd, spread;
    if (lie === S.SAND) { n = 110; cols = [th.sand, th.sandRim, 0xf5ecd0]; size = 0.012; up = 4.5; fwd = 3.5; spread = 2.6; }
    else if (club.id === 'DR' || club.id === '3W') { n = 14; cols = th.grass; size = 0.01; up = 1.5; fwd = 3; spread = 1; }
    else if (lie === S.ROUGH) { n = 50; cols = th.grass; size = 0.012; up = 2.8; fwd = 5; spread = 1.6; }
    else { n = 44; cols = [th.fairway, th.fairway2, 0x6a5232, 0x5a4428]; size = 0.014; up = 2.6 + pw; fwd = 6 * pw + 2; spread = 1.1; }
    for (let i = 0; i < n; i++) {
      const rx = (Math.random() - 0.5) * spread, f = fwd * (0.4 + Math.random() * 0.9);
      parts.push({
        x: x + dx * 0.05, y: y + 0.01, z: z + dz * 0.05,
        vx: dx * f + dz * rx * f * 0.4, vy: up * (0.4 + Math.random() * 0.9), vz: dz * f - dx * rx * f * 0.4,
        life: 0.9 + Math.random() * 0.8, s: size * (0.6 + Math.random() * 0.9), c: cols[i % cols.length], r: Math.random() * 6, w: (Math.random() - 0.5) * 20,
      });
    }
    if (parts.length > PART_MAX) parts.splice(0, parts.length - PART_MAX);
  }
  function updateParticles(dt) {
    if (!parts.length) { partMesh.count = 0; return; }
    const h = G.hole;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt; if (p.life <= 0) { parts.splice(i, 1); continue; }
      if (p.float) { const dr = Math.exp(-dt * 3); p.vx *= dr; p.vz *= dr; p.vy *= dr; } else p.vy -= 9.8 * dt;   // round 16.2: the sand cloud floats
      const drag = Math.exp(-dt * 1.4); p.vx *= drag; p.vz *= drag;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.w * dt;
      const gh = h ? hFast(p.x, p.z) : 0;
      if (p.y < gh + p.s) { p.y = gh + p.s; p.vx *= 0.2; p.vz *= 0.2; p.vy = 0; p.w *= 0.3; }
    }
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      _obj.position.set(p.x, p.y, p.z); _obj.rotation.set(p.r, p.r * 0.7, 0);
      _obj.scale.setScalar(p.s * Math.min(1, p.life * 2)); _obj.updateMatrix();
      partMesh.setMatrixAt(i, _obj.matrix); partMesh.setColorAt(i, tmpC.setHex(p.c));
    }
    partMesh.count = parts.length;
    partMesh.instanceMatrix.needsUpdate = true; if (partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;
  }
  // round 13.1: the divot. It was one flat dark-brown oval, which read as a hole in the ground. Now a torn scar: a squarish, ragged
  // strip of bare soil (lighter in the middle, darker at the torn edge) inside a thin ring of bruised turf that fades into the grass,
  // a little scuffed on the near side, plus the lifted piece of turf lying upside down a short way ahead. Shaded per vertex (one
  // small mesh each); the turf colours come from the course's theme
  const divotGeo = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2); SHARED.add(divotGeo);
  const matDivotV = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 });
  const divotProbe = new THREE.Mesh(divotGeo, matDivot); divotProbe.visible = false; scene.add(divotProbe); // lets compile() cover matDivot
  const divotProbe2 = new THREE.Mesh(divotGeo, matDivotV); divotProbe2.visible = false; scene.add(divotProbe2);
  const turfGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); SHARED.add(turfGeo);
  function divotGeom(rnd, turf) {
    const N = 18, P = [0, 0, 0], C = [], I = [], col = (hx, k) => { const c = new THREE.Color(hx); return [c.r * k, c.g * k, c.b * k]; };
    const soil = [0.5, 0.38, 0.25], soilD = [0.36, 0.27, 0.17], bruise = col(turf, 0.78), edge = col(turf, 1);
    C.push(...soil);
    const rad = [];
    for (let j = 0; j < N; j++) {
      const a = j / N * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      // a superellipse (squarish, as a clubface cuts it) with a ragged edge
      const r = Math.pow(Math.pow(Math.abs(ca), 3) + Math.pow(Math.abs(sa), 3), -1 / 3) * (0.86 + 0.24 * rnd());
      rad.push([sa * r, ca * r]);
    }
    for (const [k, c] of [[0.6, soil], [1, soilD], [1.22, bruise], [1.5, edge]]) for (let j = 0; j < N; j++) {
      const q = rad[j], back = q[1] < 0 ? 1 + 0.25 * -q[1] : 1;   // the near end (z < 0) is scuffed longer
      P.push(q[0] * k, 0, q[1] * k * (k > 1 ? back : 1)); C.push(...c);
    }
    for (let j = 0; j < N; j++) I.push(0, 1 + j, 1 + (j + 1) % N);
    for (let ring = 0; ring < 3; ring++) for (let j = 0; j < N; j++) {
      const a = 1 + ring * N + j, b = 1 + ring * N + (j + 1) % N; I.push(a, a + N, b, b, a + N, b + N);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  function addDivot(x, z, aim, pw, lie) {
    if (!world.group || !world.th) return;
    const th = world.th, rnd = E.mulberry32((Math.random() * 1e9) | 0), turf = lie === S.ROUGH ? th.rough : th.fairway;
    // round 13.1 (Taylor): it shows at contact, then fades as if it had been fixed (each divot has its own material to fade)
    const mat = matDivotV.clone(), matT = matDivot.clone(); mat.transparent = matT.transparent = true;
    const m = new THREE.Mesh(divotGeom(rnd, turf), mat);
    const L = 0.07 + 0.05 * pw, Wd = 0.026 + 0.012 * pw, ax = x + Math.sin(aim) * (0.06 + L), az = z + Math.cos(aim) * (0.06 + L);
    m.position.set(ax, G.hole.height(ax, az) + 0.003, az); m.rotation.y = aim;
    m.scale.set(Wd, 1, L);
    world.group.add(m);
    // the turf it took, upside down (soil up) a short way along the shot, turned at random
    const tl = 0.7 + 1.1 * pw * rnd(), side = (rnd() - 0.5) * 0.5, tx = ax + Math.sin(aim) * tl + Math.cos(aim) * side, tz = az + Math.cos(aim) * tl - Math.sin(aim) * side;
    const tm = new THREE.Mesh(turfGeo, matT);
    tm.position.set(tx, G.hole.height(tx, tz) - 0.002, tz); tm.rotation.set(0, aim + (rnd() - 0.5) * 2.4, (rnd() - 0.5) * 0.3);
    tm.scale.set(Wd * 1.6, 0.012, L * 1.5);
    world.group.add(tm);
    divots.push({ t: 0, mats: [mat, matT], meshes: [m, tm], group: world.group });
  }
  const divots = [];
  // fade each divot out FEEL.divot.hold s after it was made, over FEEL.divot.fade s, then remove it
  function updateDivots(dt) {
    const D = FEEL.divot;
    for (let i = divots.length - 1; i >= 0; i--) {
      const v = divots[i]; v.t += dt;
      const a = 1 - E.smoothstep(D.hold, D.hold + D.fade, v.t);
      for (const mt of v.mats) mt.opacity = a;
      if (a <= 0 || v.group !== world.group) {
        for (const ms of v.meshes) { if (ms.parent) ms.parent.remove(ms); if (!SHARED.has(ms.geometry)) ms.geometry.dispose(); }
        for (const mt of v.mats) mt.dispose();
        divots.splice(i, 1);
      }
    }
  }

  // round 8: a small puff of grass where the ball lands (more, and higher, the harder it lands), kicked a little along its way
  function spawnPuff(surf, x, z, vx, vz, amt) {
    const th = world.th, L = FEEL.land; if (!th) return;
    const y = hFast(x, z), n = Math.round(lerp(L.n0, L.n1, amt)), cols = surf === S.GREEN ? [th.green, th.green2, th.fringe] : surf === S.FAIRWAY || surf === S.TEE ? [th.fairway, th.fairway2, th.first] : th.grass;
    const px = camera.position.distanceTo(_v.set(x, y, z)) * 2 * Math.tan(camera.fov * D2R / 2) / VH, r0 = Math.max(L.r, L.minPx / 2 * px);
    // the bits are lighter and darker than the turf under them: in its own colours the puff couldn't be seen
    const tone = (c, k) => k > 0 ? new THREE.Color(c).lerp(new THREE.Color(0xf2f0b8), k).getHex() : new THREE.Color(c).multiplyScalar(1 + k).getHex();
    const sp = Math.hypot(vx, vz) || 1, f = Math.min(1.6, sp * 0.12), up = Math.max(L.up, Math.sqrt(2 * E.G * L.minRise * px)) * (0.45 + 0.55 * amt);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, o = (0.2 + Math.random() * 0.8) * up * 0.6;
      parts.push({ x, y: y + 0.01, z, vx: vx / sp * f * Math.random() + Math.cos(a) * o, vy: up * (0.35 + Math.random() * 0.65), vz: vz / sp * f * Math.random() + Math.sin(a) * o,
        life: lerp(L.life[0], L.life[1], Math.random()), s: r0 * (0.6 + Math.random() * 0.8), c: tone(cols[i % cols.length], L.tones[i % L.tones.length]), r: Math.random() * 6, w: (Math.random() - 0.5) * 20 });
    }
    if (parts.length > PART_MAX) parts.splice(0, parts.length - PART_MAX);
  }
  // round 16.2: landings by lie. Sand: a spray of grains thrown up and forward, a soft pale cloud that hangs a moment, and a small
  // crater (a dark dish with a lighter thrown-up rim) left where it landed; the ball sits down in it (sandLie). One shared texture
  const craterTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 30, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(70,52,28,0.55)'); gr.addColorStop(0.45, 'rgba(90,70,40,0.35)'); gr.addColorStop(0.62, 'rgba(255,248,225,0.42)');
    gr.addColorStop(0.8, 'rgba(255,248,225,0.18)'); gr.addColorStop(1, 'rgba(255,248,225,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const matCrater = new THREE.MeshBasicMaterial({ map: craterTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -18 });
  const craterGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); SHARED.add(craterGeo);
  const craterMesh = new THREE.Mesh(craterGeo, matCrater); craterMesh.visible = false; craterMesh.renderOrder = 2; scene.add(craterMesh);
  function addCrater(x, z, vx, vz, amt) {
    if (!world.group) return;
    const L = FEEL.sandLie, m = new THREE.Mesh(craterGeo, matCrater), r = lerp(L.crater[0], L.crater[1], amt);
    m.quaternion.setFromUnitVectors(_up, _v.set(hFast(x - 0.1, z) - hFast(x + 0.1, z), 0.2, hFast(x, z - 0.1) - hFast(x, z + 0.1)).normalize());
    m.rotateY(Math.atan2(vx, vz)); m.position.set(x, hFast(x, z) + 0.003, z); m.scale.set(r, 1, r * 1.35); m.renderOrder = 2;
    world.group.add(m);
  }
  function spawnSand(x, z, vx, vz, amt) {
    const th = world.th, L = FEEL.sandLie; if (!th) return;
    const y = hFast(x, z), sp = Math.hypot(vx, vz) || 1, ux = vx / sp, uz = vz / sp;
    const px = camera.position.distanceTo(_v.set(x, y, z)) * 2 * Math.tan(camera.fov * D2R / 2) / VH, g0 = Math.max(L.grain, L.minPx / 2 * px);
    const cols = [th.sand, th.sandRim, 0xf5ecd0, th.sand];
    const n = Math.round(lerp(L.n[0], L.n[1], amt));
    for (let i = 0; i < n; i++) {   // grains: a cone up and on along the ball's way, some back and to the sides
      const a = (Math.random() - 0.5) * 2.4, f = (0.3 + Math.random()) * lerp(1.2, 3.2, amt), side = Math.sin(a), fw = Math.cos(a) * (Math.random() < 0.8 ? 1 : -0.5);
      parts.push({ x: x + (Math.random() - 0.5) * 0.06, y: y + 0.01, z: z + (Math.random() - 0.5) * 0.06, vx: (ux * fw - uz * side) * f, vy: lerp(1.6, 3.6, amt) * (0.4 + Math.random() * 0.8), vz: (uz * fw + ux * side) * f,
        life: 0.5 + Math.random() * 0.6, s: g0 * (0.5 + Math.random() * 0.9), c: cols[i % cols.length], r: Math.random() * 6, w: (Math.random() - 0.5) * 20 });
    }
    for (let i = 0; i < L.puffs; i++) {   // the cloud: a few big pale soft-cornered bits that drift up slowly and shrink away
      const a = Math.random() * 6.283, o = 0.25 + Math.random() * 0.4;
      parts.push({ x, y: y + 0.03, z, vx: Math.cos(a) * o + ux * 0.6, vy: 0.5 + Math.random() * 0.5, vz: Math.sin(a) * o + uz * 0.6, life: 0.45 + Math.random() * 0.35,
        s: Math.max(L.puffR, 4 * px) * (0.7 + Math.random() * 0.6) * (0.6 + amt * 0.6), c: 0xf1e7cc, r: Math.random() * 6, w: (Math.random() - 0.5) * 3, float: true });
    }
    if (parts.length > PART_MAX) parts.splice(0, parts.length - PART_MAX);
  }
  // round 8: the ball mark. Round 13.1: it read as a second cup (a near-black disc). Now a small soft dent that only darkens the
  // green under it (multiplied, so it keeps the green's own shade and tint): darkest in the middle, gone at the rim, a touch deeper
  // on the side the ball came from
  const markGeo = (() => {
    const N = 16, M = 0.78, P = [0, 0, 0], C = [M, M * 1.02, M * 0.96], I = [];
    for (const [r, k] of [[0.55, 0.45], [1, 0]]) for (let j = 0; j < N; j++) {
      const a = j / N * Math.PI * 2, back = Math.max(0, -Math.cos(a)) * 0.35; P.push(Math.sin(a) * r, 0, Math.cos(a) * r);
      const v = 1 - (1 - M) * k * (1 + back); C.push(v, v * 1.01, v * 0.98);
    }
    for (let j = 0; j < N; j++) { const a = 1 + j, b = 1 + (j + 1) % N; I.push(0, a, b, a, a + N, b, b, a + N, b + N); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
  })(); SHARED.add(markGeo);
  const matMark = new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.MultiplyBlending, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -20 });
  const markProbe = new THREE.Mesh(markGeo, matMark); markProbe.visible = false; scene.add(markProbe);   // so compile() covers it
  // round 16.2: the fairway scuff: the same dent, blended toward white so it only darkens about half as much (MultiplyBlending ignores opacity)
  const matScuff = matMark.clone(); matScuff.color = new THREE.Color(1, 1, 1);
  matScuff.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(vec3(1.0), diffuseColor.rgb, 0.5);'); };
  const scuffProbe = new THREE.Mesh(markGeo, matScuff); scuffProbe.visible = false; scene.add(scuffProbe);
  function addBallMark(x, z, vx, vz, amt, k) {
    if (!world.group) return;
    const L = FEEL.land, m = new THREE.Mesh(markGeo, k ? matScuff : matMark), r = lerp(L.markR[0], L.markR[1], amt) * (k ? 1.3 : 1), d = 0.1;
    m.quaternion.setFromUnitVectors(_up, _v.set(hFast(x - d, z) - hFast(x + d, z), 2 * d, hFast(x, z - d) - hFast(x, z + d)).normalize());
    m.rotateY(Math.atan2(vx, vz)); m.position.set(x, hFast(x, z) + 0.004, z); m.scale.set(r, 1, r * 1.25); m.renderOrder = 2;
    world.group.add(m); G.ballMarks = (G.ballMarks || 0) + 1;
  }

  function clearWorld() {
    if (!world.group) return;
    scene.remove(world.group); CULL.list.length = 0;   // round 19
    world.group.traverse((o) => {
      if (o.geometry && !SHARED.has(o.geometry)) o.geometry.dispose();
      if (o.isInstancedMesh && o.dispose) o.dispose();
    });
    world.group = null;
  }

  function buildWorld(hole) {
    clearWorld();
    const th = themeFor(hole);   // round 18: the scenery file's palette over THEMES[key]
    world.th = th;
    applyTheme(th);
    if (hole.real) sceneryCourse(hole);   // round 18: the course's own meshes and lists, once per course (before the ground is painted)
    const sr = E.mulberry32(hole.cfg.seed ^ 0x51f3);
    let az = sr() * Math.PI * 2, el = (27 + sr() * 18) * D2R;
    let sun = new V3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    // round 18: the course's own sun: its bearing in the map (scenery light.az) turned into the hole's frame, its height in light.elev
    const SL = sceneryOf(hole) && sceneryOf(hole).light;
    if (SL && SL.az != null && hole.real.frame) {
      const F = hole.real.frame, ev = SL.elev || [27, 45]; el = lerp(ev[0], ev[1], sr()) * D2R;
      const be = Math.sin(SL.az * D2R), bn = Math.cos(SL.az * D2R); sun = new V3(Math.cos(el) * (-be * F.fN + bn * F.fE), Math.sin(el), Math.cos(el) * (be * F.fE + bn * F.fN));
    }
    sunL.position.copy(sun); skyMat.uniforms.sunDir.value.copy(sun); matWater.uniforms.sunDir.value.copy(sun);
    const g = new THREE.Group();
    const plants = makePlants(hole, th);
    makeCrowd(hole, g, plants.shadows);   // round 17: the gallery (tour events), its shadows painted with the trees'
    const oldTex = world.tex;
    world.tex = paintCourse(hole, th, sun, plants.shadows);
    world.near = (n) => paintCourse(hole, th, sun, plants.shadows, n); NEAR.x = 1e9; NEAR.rect.value.w = 0;
    const t = buildTerrain(hole, g, world.tex);
    world.terrain = t.mesh; world.farY = t.farY;
    world.greenMesh = buildGreen(hole, g, world.tex);
    if (oldTex) oldTex.dispose();
    buildWater(hole, th, g);
    buildVegetation(plants.list, g);
    buildStakes(hole, g);
    buildBackdrop(hole, th, g, t.farY);
    world.clouds = buildClouds(hole, th, g, sun);
    buildPin(hole, th, g);
    buildTee(hole, th, g);
    buildDots(hole, g);
    scene.fog.near = 380; scene.fog.far = Math.max(hole.len * 0.55 + 650, 950) + 700;
    if (world.th && world.th.coast && world.th.coast.lines) { scene.fog.near = 600; scene.fog.far = 4600; }   // round 11: clear sea air, so the ocean below the cliffs reaches the horizon
    if (SL && SL.fogFar) { scene.fog.near = Math.max(scene.fog.near, SL.fogNear || 380); scene.fog.far = Math.max(scene.fog.far, SL.fogFar); }   // round 18
    buildGeese(hole, g);   // round 18
    scene.add(g);
    world.group = g;
    lieMesh.visible = false; G.lieRough = false; craterMesh.visible = false; G.lieSand = 0; parts.length = 0; partMesh.count = 0;
    // r128's compile() walks hidden objects too, so the tracer, rings, particles and divot probe are covered.
    // Club models live outside the scene until used, so they hang under the (hidden) club root for the compile
    const extra = [];
    for (const k in clubModels) if (!clubModels[k].grp.parent) { planeG.add(clubModels[k].grp); extra.push(clubModels[k].grp); }
    renderer.compile(scene, camera);
    for (const x of extra) planeG.remove(x);
    // round 19: send the hole's course picture (4096 px) and the course's (2048 px) to the GPU now, while the hole loads. They went
    // up the first frame the ground was in view, which in the flyover is a second or two in: a 70 MB upload mid-flight
    for (const t of [world.tex, SCN.tex]) if (t && renderer.initTexture) renderer.initTexture(t);
  }

  /* =================== club =================== */
  // Swing feel. Every tuning number for the club's motion, contact and shaft lives here.
  // Angles are degrees, times seconds, omegas rad/s.
  const FEEL = {
    addressOmega: 10,                                      // club easing back to address
    // round 9: the club rides with the thumb: its target moves smoothly between finger samples and the spring is fed the target's
    // own speed (low-passed over ffTau s), so it no longer trails (it was ~100 ms behind)
    back: { omega: 20, zeta: 1.0, putterOmega: 18, ffTau: 0.02, ff: 0.75, hingeFrom: 0.15, hingeTo: 0.9 },
    // round 22 (Taylor: Golf Dreams "feels heavier and the club hinges at the edge of the grip ... much less mechanical"). His second-phone
    // videos: their club reaches the top ~0.7 s after the finger stops, the shaft hinges at the bottom of the grip, folds past at the top,
    // settles with one bob, trails on the way down and whips through. on: false = round 21's thumb-tracking club (`back` above).
    //  arm: a spring to the finger's pull with no feed-forward (omega rad/s, zeta); per club class x k (woods slower, wedges quicker).
    //  hinge: a pendulum, b'' = w^2 (bRest(a) - b) - 2 z w b' - k a'' (kAcc while the arm speeds up, kDec while it slows), so the head trails
    //    the takeaway and folds on past the top; held within maxK x bTop. Downswing: the same pendulum with downK, blended onto the
    //    round 4 lag curve from rel[0] to rel[1] of the downswing clock, so it is square at the ball.
    //  topShare: the arm counts as at the top within this share of its target (FEEL.hold's clock starts there, not when the finger parks).
    //  load: a flick long before the club has loaded costs a little power (their "Swing Load"): nothing from a reached share of `free`,
    //    then down to `min` at a share of `low`. Gentle on purpose: Taylor's logged rhythm flicks with the heavy club ~60% loaded.
    heavy: { on: true, omega: 4.9, zeta: 0.85, k: { wood: 0.95, iron: 1, wedge: 1.1 },
      hinge: { omega: 13, zeta: 0.42, kAcc: 1.5, kDec: 5, maxK: 1.35, downK: 0.3, rel: [0.5, 0.97] },
      topShare: 0.96, load: { free: 0.7, low: 0.3, min: 0.85, from: 0.75 },
      // the club keeps its backswing momentum longer over the top (topDecay), and meets the ball a beat after the thumb crosses its
      // start line (arrive), no sooner than floor s after the turn (Golf Dreams: contact 0.2-0.4 s after the finger starts up)
      down: { topDecay: 0.08, arrive: 0.08, floor: 0.24 } },
    // downswing (non-putters): starts on the first finger sample revPx above the lowest point. The club runs on a smooth time
    // curve, not on finger position: angle = a0*(1 - tau^2) + v0*t*exp(-t/topDecay), where a0 and v0 are the club's angle and
    // speed at the reversal (the second term carries the backswing's last motion over the top, so nothing snaps) and tau runs
    // 0 -> 1. T_est is the predicted time from the reversal to the finger reaching the start line (least-squares quadratic through
    // every sample since the lowest point; fewer than 3 samples: the last three) plus `arrive` s, low-passed with tauLP s, clamped
    // to Tmin..Tmax (the first one to Tmax0). tau advances at (1 - tau)/(T_est - t) per second: 1/T_est while on schedule; a new
    // estimate changes the pace, never the position. predictMin/Max clamp the touch-interval estimate (kept for the test hook)
    down: { revPx: 3, tauLP: 0.03, arrive: 0.025, Tmin: 0.04, Tmax: 1, Tmax0: 0.4, remMin: 0.012, topDecay: 0.04, predictMin: 1 / 120, predictMax: 1 / 60, bEase: 0.04, impactGain: 1.15, putterOmega: 19, putterExp: 1.35, lagExp: 0.5 },
    // commit after the finger crosses: from the downswing it is always speed-matched (the club keeps its speed, rising by
    // down.impactGain, into the ball); a gap that would take longer than `max` s is covered in `max` s at constant acceleration
    // floor (round 9): from the reversal to the ball takes at least this long, however fast the flick: a shorter downswing is only a few
    // frames of a huge arc and reads as choppy
    commit: { floor: 0.21, base: 0.015, perDeg: 1 / 4000, min: 0.02, max: 0.032, v1Gain: 2.3, v1Add: 200 },   // max: brief said 0.05; 0.032 keeps contact within 2 frames of a fast flick
    // putter (round 8): it meets the ball at the ball's speed / smash, at constant acceleration, in min..max s (was 0.09-0.3 s whatever
    // the putt, so the ball left 117-183 ms after the flick, off a putter that was hardly moving)
    putterCommit: { min: 0.03, max: 0.075, smash: 1.65 },
    follow: { Tf: 0.95, nMin: 2.5, nMax: 5, putterTf: 0.55, putterN: 1.6, putterNMax: 6, putterOver: 1.15, settleDeg: 5, settleRate: 2.5,   // round 9: nMax 14 -> 5, Tf 0.8 -> 0.95 (putters still use Tf, n and over)
      // round 16 (full swings): the club carries its contact speed through the ball, stops hard at the end of the arc, rocks back and
      // settles, as Golf Dreams does. The arm and wrists turn together through over x past the finish at a speed that falls as
      // 1 - k^m (k = t / T: near full speed for most of the way, then a sharp stop), starting at speedK x the club's own speed over
      // the last frame before contact (speedWin s; Golf Dreams' head runs at about half its downswing speed after the ball). T = (m + 1)/m x angle / speed, held in Tmin..Tmax. Then an
      // underdamped spring (omega rad/s, zeta) brings it back to the finish
      m: 3, over: 0.06, speedWin: 1 / 60, speedK: 0.45, Tmin: 0.1, Tmax: 0.36, omega: 12, zeta: 0.7 },
    // round 8: no slow motion at contact. The ball, its sound and the club happen on the contact frame; the rest follows one job a
    // frame (afterContact): debris, divot, card swap, then the popup after a frame's rest. The camera holds the address view for
    // camHold s, then its target eases over to the flight view in camEase s (putts: at once, over puttEase s)
    // round 16 (full shots): the camera stays exactly where it was through the swing and camHold s past contact (Golf Dreams holds
    // 0.8 s in every swing we measured). Round 16.1: then it glides to the flight view over glide s (ease in and out, drawn exactly,
    // no spring lag), handing over at the flight camera's own speed; glide 0 = round 16's one-frame cut (Taylor: too harsh).
    // cut: false = the round 8 ease over camEase s
    contact: { camHold: 0.8, glide: 0.45, camEase: 0.5, cut: true, puttEase: 0.6,
      // round 16.2 (Taylor: the 16.1 glide was still harsh and disorienting: the camera rushed 40 m in 0.4 s at up to 150 m/s, then
      // dropped back to 10): one continuous move. The camera holds `hold` s, then the place it's drawn at slides from the address spot
      // to the flight camera's spot behind the ball over `ramp` s (ease in and out), along the ball's line, so it never rushes to catch
      // up; its look turns onto the ball over look[0]..look[1] s. Drawn exactly, then the follow spring carries on from its speed.
      // follow: null = round 16.1's hold and glide (camHold, glide)
      follow: { hold: 0.2, ramp: 2.4, look: [0.08, 1.3], fov: [0.2, 1.6] } },
    // motion blur (round 9): a soft swept fan behind the moving club, over the last `win` s, from `from` x the shaft's length down to
    // the head; its strength follows the club's speed (deg/s) between v0 and v1
    blur: { win: 0.034, from: 0.3, alpha: 0.85, v0: 350, v1: 1900 },
    // power you can feel (round 9): the lens closes in by loadFov (share) as the club loads, and opens by kickFov degrees x power^2 at
    // contact, easing back over kickTau s; a soft tick when the pull reaches 100%
    power9: { loadFov: 0, kickFov: 0, kickTau: 0.16, loadTau: 0.09 },   // round 16: no lean-in and no kick (were 0.045 and 3), the lens holds still; the 100% tick stays
    // swing path (round 5): f = tan(phi), phi = the flick's angle from straight up (lowest point -> where it crosses the start
    // line, right +). |f| <= dead: dev 0; else dev = sign(f)(|f| - dead)/span, clamped to +-max. PURE needs |f| <= pure (plus
    // power, tempo and lie). The club's sideways tilt uses the same mapping once the finger has risen minRise px, low-passed
    // (tiltTau s). Direction fan over the ball (full swings): radii fanR0..fanR1 x swingLen, half-angle = the STRAIGHT window
    // atan(dead + 0.12 span), the PURE band atan(pure); alphas; fade in fanIn s from the press, out fanOut s from contact
    // round 16, your natural line: the median flick of your last n full swings (pulls of minPull or more, flicks within +-keep, so a
    // swipe you meant isn't counted) is taken as straight, k of it, at most cap (about 20 px over a full driver flick), from min swings.
    // It applies in full from a pull of `to`, fading out below `from` (Taylor's first shot log: his long swings flick about 0.1 left
    // of his pull line, his chips don't)
    learn: { n: 15, min: 5, k: 0.9, cap: 0.1, keep: 0.3, minPull: 0.85, from: 0.55, to: 0.9 },
    // round 22, draws and fades from the slant (Taylor: "A right leaning slant is a draw and a fade is left leaning. The degree of the
    // spin is determine by the degree of slant"). The slant is the mean of the backswing's line (press -> lowest point) and the flick's
    // (lowest point -> start line), as tan from straight up, right +. Less your natural slant (the median of your last n clean swings,
    // pulls from minPull, within keep of it, at most cap; natural0 until min swings: a right thumb's arc leans left), past `dead` it is
    // a shape of (|x| - dead) / span, at most max: + = draw, - = fade (E.SHAPE: 1 = about 19 yd of bend with the driver). It counts
    // in full from a pull of `to`, fading in from `from`. A gap between the two lines is still a miss (FEEL.path, as before).
    // baseMax: with slants on, a backswing line up to this tilt is matched by the flick (FEEL.path.baseMax 0.36 without).
    // The natural slant counts in full from a pull of natTo, fading out to none at natFrom (a short chip barely shows the thumb's arc).
    // labelMin: the shape that says DRAW / FADE on the toast
    slant: { on: true, baseMax: 0.6, dead: 0.05, span: 0.3, max: 1.5, natural0: -0.08, n: 15, min: 5, keep: 0.12, cap: 0.25, minPull: 0.85, from: 0.3, to: 0.6, labelMin: 0.33, natFrom: 0.3, natTo: 0.85 },
    path: { dead: 0.06, span: 0.9, fanLean: false, max: 1.6, pure: 0.05, baseMax: 0.36, tiltTau: 0.06, minRise: 12,
      fanR0: 0.30, fanR1: 0.55, fanA: 0.30, fanPureA: 0.45, fanLineA: 0.55, fanLineW: 1.5, fanIn: 0.25, fanOut: 0.15 },
    // camera: critically damped spring on position and look target, rate = cam.k * kToOmega (matches the old lerp's arrival
    // time); after a shot, a new aim more than orbitDeg off the camera's heading swings the camera round the ball over orbitT s
    cam: { kToOmega: 1.5, orbitDeg: 60, orbitT: 1.1, flightTopPad: 14, tiltEase: 6, tiltRise: 1.2, tiltSoft: 0.04, backT: 0.45, backOrbitT: 0.55 },
    // round 20 (Taylor, Dec 27: shorter waits): after the ball stops, settle s (putts settlePutt), then one eased move of cam.backT s to the
    // next address (an orbit round the ball adds up to cam.backOrbitT for a half turn); a hole-out shows the score for holed s before the
    // card. The shot's result toast stays up at least toastMin s (it sits above the horizon at address), until the next touch
    flow: { settle: 0.5, settlePutt: 0.4, holed: 1.4, toastMin: 1.8 },   // round 5: in flight the ball stays flightTopPad px below the HUD cards
    // round 19: the tilt starts tiltSoft rad before the ball reaches that line and blends in (need = (x + s)^2 / 4s for |x| < s), so the
    // camera's turn builds up over a few frames instead of jumping from 0 to the ball's own climb rate (a sand wedge: 6 -> 41 deg/s in
    // one frame). The ball is never higher than before (the blend is always >= the old need)
    // shaft bend (drawing only): bend'' = -w^2 (bend + c*alpha*g) - 2 z w bend', alpha = angular accel of a+b; g drops to 0
    // over releaseWidth s once the club is releaseLead s from the ball (round 5: timed by the downswing's own clock), stays 0 for
    // releaseHold s after contact so the shaft whips through the ball, then comes back over releaseBack s. droop: toe-down bow
    // out of the swing plane, as a share of the in-plane bend (so the bend reads from behind the ball)
    flex: { omega: 42, zeta: 0.2, finishZeta: 0.45, alphaTau: 0.01, alphaMax: 900, releaseLead: 0.046, releaseWidth: 0.006, releaseHold: 0.08, releaseBack: 0.12, droop: 0.5,
      c: { driver: 5.9e-4, wood: 4.4e-4, iron: 3.1e-4, wedge: 2.35e-4, putter: 0 } },   // round 8: 1.3x round 5 (peak tip about 0.23 m driver, 0.11 m irons); same spring, so it settles as fast
    tempoLift: 5.38,   // round 13.1: x0.7 with the shorter pull (7.68 before)                                       // px: the downswing clock starts at the last sample this close to the lowest point (round 7: 6 x 1.28, with the pull)
    // sounds. Impacts: noise burst (0.3 ms attack, `burst` s) through resonant bandpass modes [Hz, Q, gain]; `decay` = time to
    // -40 dB; `crack` = a direct high-passed click; `gain` = level at full strike. Turf, sand and rough are filtered noise.
    sound: {
      // round 8: real recordings (sounds.js, sources in SOUNDS.md). Every clip is cut to the same loudness; these set how loud each
      // plays (the clubs, trees and cup at the level of the synthesized sounds they replace). min: share left on the softest hit.
      // Hits play at up to +-vary of their pitch, so no two are identical
      vary: 0.025,
      // round 17: the crowd (synthesized at load). gain: every clip; murmur: the bed at a big gallery (Augusta x1.6), ducked to 15%
      // at address; distMin: the quietest share far away (gain x clamp(25 m / distance, distMin, 1), low-passed past 120 m)
      crowd: { gain: 0.55, murmur: 0.05, distMin: 0.3 },
      driver: { gain: 1.2, min: 0.35 }, wood: { gain: 1.0, min: 0.35 }, iron: { gain: 0.7, min: 0.35 }, wedge: { gain: 0.5, min: 0.35 },
      putt: { gain: 0.4, min: 0.15, vFull: 4.5 },          // vFull: ball speed (m/s) for full volume
      rough: { club: 0.75, swish: 0.3 }, bunker: { club: 0.12, sand: 0.6 },   // the lie's own sound with the strike
      land: { fairway: 0.4, green: 0.3, sand: 0.4, under: 0.2, swish: 0.16, min: 0.15 },   // soft; under + swish: the rough
      canopy: { gain: 0.3, min: 0.4 }, trunk: { gain: 0.35, min: 0.45 }, cup: { gain: 0.4, min: 0.35 }, rattle: { gain: 0.14, min: 0.3 },
      pin: { gain: 0.25, min: 0.3 }, lip: { gain: 0.25, min: 1 }, water: { gain: 0.5, min: 1 },
      birds: 0.12, breeze: { base: 0.08, perWind: 0.03, max: 0.3 },   // the background, always quiet
      // whoosh gain = gain * power * min(1, club speed / vRef)^2; its bandpass slides f0 -> f1 with speed; tau = smoothing (s)
      whoosh: { gain: 0.22, vRef: 3000, f0: 250, f1: 1600, q: 1.1, tau: 0.008, fall: 0.12 },   // fall: fade time after contact (s)
      treeGap: 0.25, treeVRef: 45,                         // at most one tree sound per treeGap s; hit speed (m/s) for full level
    },
    tree: E.TREE,                                          // the engine's tree response (canopy e, keepT, scatterDeg, spin, ignore; trunk): changing it here changes the physics
    // hole-out: the ball keeps its speed and falls under gravity in the cup; walls (radius CUP_R - BALL_R) and the flagstick
    // bounce it (wallE, poleE), the bottom (depth) bounces it (bottomE) and takes friction; it is still by `settle` s.
    // An engine capture point outside the wall is eased back inside at no more than `push` m/s (never a jump)
    holeOut: { depth: 0.102, wallE: 0.3, poleE: 0.3, poleR: 0.0125, bottomE: 0.3, bottomFric: 0.4, rollTau: 0.07, settle: 0.6, push: 0.6, hitMin: 0.02, rattleMin: 0.1, rattleGap: 0.04, step: 0.001 },   // hitMin: slower wall contact is rolling along it
    ballCapEase: 0.3,                                      // s: ball size cap transition
    divot: { hold: 3, fade: 2.5 },                          // round 13.1: a divot shows hold s, then fades over fade s (as if it was fixed)
    map: { fov: 40, hK: 1.34, ball: 7, ring: 10 },            // round 13.1: the hole map's lens and height factor; ball marker and landing ring radii (CSS px)
    clearAim: { maxDeg: 25 },                              // round 13.1: the opening aim turns up to this far (deg) to miss the trees (E.clearAim)
    ballPx: { px: 7, maxK: 30, pinNear: 0.8, pinFar: 2.5 },   // round 13.1: the ball's smallest on-screen size (CSS px across) outside putting; at most maxK x real; faded out within pinNear..pinFar m of the pin
    ballGreenK: E.BALL_GREEN_K,                                      // round 7: the ball's drawn size on the green and during putts (x real; 1 in round 6). Round 8: the engine's own number, so the cup check uses the ball you see
    // round 8: a rolling ball is turned by its real roll up to about spinMax rad/s, easing to that limit above it. Unlimited, a putt
    // turned the markings 71-144 deg a frame, which strobes (putting's choppiness)
    spinMax: 400,                                          // round 16.2: 20 -> 400 (a guard only): the ball turns at its real roll, blurred (ballBlur)
    ballBlur: { shutter: 0.6 },                            // round 16.2: the markings' blur spans this share of the frame's turn
    tracer: { wPerM: 0.004, wMin: 0.025, wMax: 1.6, start: 0.3, coreA: 0.5, headBoost: 0.25, ballMax: 0.8, hold: 0.7, fade: 0.6 },   // half-width per m from the camera (min, max m); start taper; core alpha, x(1 + headBoost) at the flying ball; core at the ball <= ballMax x ball diameter; s (round 4: no edge, hold 1.2 -> 0.7; round 7: no glow, coreA 0.94 -> 0.5, headBoost 1.0 -> 0.25)
    // swingLen = len x height, clamped to lenMin..lenMax px (round 5). Round 6: no zone; any press can start a swing (FEEL.gesture).
    // Round 7: a longer pull for full power, 25% -> 32% of the height (lenMin / lenMax x 1.28 too: 140 / 260 px in round 6)
    // round 15 (Taylor: chips and putts too easy to overhit): the pull for full power is longer on the short clubs (`clubK`: x1 woods,
    // irons to x1.15 at the PW, wedges x1.3, putter x1.5, capped at capMax px, the rounds 7-12 length), and the wedges' power curve is
    // gentler at the low end (power.wedgeExp), so a small pull is a small chip
    swingZone: { len: 0.224, lenMin: 125.4, lenMax: 233, clubK: [1, 1, 1, 1.02, 1.04, 1.06, 1.08, 1.11, 1.15, 1.3, 1.3, 1.3, 1.5], capMax: 332.8 },   // round 13.1: 30% shorter (0.32, 179.2 / 332.8 px in rounds 7-12.2) so a comfortable thumb pull reaches full
    // round 7: power from the pull fraction f = pull / swingLen on full swings: f^exp up to 1 (exp 1 = linear, as round 6), then
    // linear to the same 1.12 cap at the same full-overswing pull (f 1.12). Putts keep power = f (their roll is dMax x f^2)
    power: { exp: 1.25, wedgeExp: 1.55 },
    // tempo (lift to the start line, full swings): at most `slow` s is OK; past it the shot loses perS per s, to at least `min`.
    // Round 7: slow and perS scaled by the pull's 1.28 so the same thumb speed scores the same (round 6: 0.34 s, 0.75 /s)
    // round 10: overswing exaggerates the swipe you made (x(1 + gain (power - 1))) with a little looseness either way; it has no side of its own.
    // A quick flick (upstroke q0 -> q1 s) on a near-full swing adds up to `add` power and exaggerates the swipe by `wild`
    over: { gain: 2.5, rnd: 0.5, dead: 0.6, max: 0.15 },   // round 16.1: from 1.6 x (his second log: full pulls 1.18-1.58, 4 of 8 past 1.45). Round 16: on the thumb's real pull, not the 1.12 cap: overswing from 1.45 x swingLen (Taylor's log: his full pulls run 1.06-1.43, median 1.2; round 15: dead 0.05 of the capped pull, 28 of his 30 full swings)   // round 15: the first 5% past full costs nothing (a natural full pull runs a little past)
    quick: { q0: 0.2, q1: 0.1, add: 0.03, wild: 0.2, p0: 0.85 },
    // round 10, the top of the swing: after `free` s of holding, the coil slowly lets go: power eases to 1 - lose over about tau s and the
    // club sinks with it (never on putts); sway: the club breathes by this share of its backswing while held
    hold: { free: 0.6, lose: 0.3, tau: 1.6, sink: 0.55, sway: 0.012, slack: 4 },
    // the wrists are a spring of their own: they lag the arms going back and fold on over the top after the hands have stopped
    arms: { fold: 0.5, from: 0.1, drop: 1.45 },
    wrist: { omega: 13, zeta: 0.62, carry: 0.05 },
    tempo: { slow: 0.3046, perS: 0.837, min: 0.6 },   // round 13.1: x0.7 / /0.7 with the shorter pull (round 7-12.2: 0.4352 s, 0.586 /s)
    // round 6 gestures: a one-finger press anywhere but a button waits for decidePx of movement; within swingDeg of straight
    // down it is a swing (the press point is the start line), anything else turns the aim. A tap does nothing in aim
    gesture: { decidePx: 10, swingDeg: 35 },
    // aim drag: rad per px of sideways drag (putter puttSens); on release the aim coasts at its last speed (measured over velWin
    // s, capped at coastMax rad/s), slowing with time constant coastTau s and stopping coastT s after release. The address
    // camera's yaw springs to the aim at camOmega rad/s (critically damped)
    // round 9: slower and speed-sensitive: a slow drag turns `slow` x sens, a quick one up to sens (finger px/s between v0 and v1), so
    // small corrections are fine and a big turn still takes one swipe; the drag is eased over tau s and glides further when let go
    aim: { sens: 0.0021, puttSens: 0.0009, slow: 0.45, v0: 120, v1: 1100, tau: 0.05, velWin: 0.08, coastMax: 0.9, coastTau: 0.14, coastT: 0.7, camOmega: 9 },
    // aim beam (round 6, replaces the always-on aim line): shows while dragging and holdT s after, then fades over fadeT s. Cream,
    // alpha at the ball (fading to fadeTo x along it), soft edges; width w0 m at the ball + wK m per m, at most wMax m
    // It ends at the full-power landing spot (with the Landing guide on, round 8: no ring there; off: lenNoGuide m) or puttPast m
    // past the cup (putts, at most puttMax m); it fades in over the first inMax m (at most 12% of it)
    beam: { holdT: 0.6, fadeT: 0.3, alpha: 0.4, fadeTo: 0.25, w0: 0.25, wK: 0.03, wMax: 6, step: 1.2, lift: 0.08, start: 0.35, inMax: 4,
      lenNoGuide: 40, puttPast: 0.5, puttMax: 30, puttW: 0.09, puttStep: 0.15, puttLift: 0.012 },
    // look mode (round 6): fly in over inT s to back/up m from the club's full-power landing spot, looking `ahead` m past it;
    // fly back over outT s. One-finger drag pans (panK x the ground under the finger), pinch zooms zoomMin..zoomMax; pan is
    // kept within panMax m. Putts: the whole green, puttBack / puttUp x its radius behind and above its centre. FOV fov
    // From that height the slope grid (12 mm above the drawn green) loses the depth test to the green itself, so in look mode
    // only it is drawn with a depth bias (gridBias: polygon offset factor, units); at address it is drawn as round 5
    look: { inT: 0.9, outT: 0.5, back: 30, up: 24, ahead: 8, fov: 52, panK: 1, panMax: 160, zoomMin: 0.5, zoomMax: 2.2, puttBack: 1.4, puttUp: 2.0, gridBias: [-4, -40],
      btnY: [0.3, 0.62] },   // the look button's centre: on the address view's horizon, kept between these shares of the height
    // address chevron (round 6): under the ball (`below` x height down), moved up if a full pull from there wouldn't fit above
    // the bottom edge (fitPad px); half-width and bob in px; "PULL DOWN · FLICK UP" under it for the first textShots shots
    hint: { chev: 9, bob: 3, below: 0.05, fitPad: 8, fitK: 1.12, textShots: 3 },   // round 7: the chevron sits where a fitK x swingLen pull fits
    // putting (round 6): one curve. Flat roll = dMax x p^2 m, p = pull / swingLen (to the 1.12 cap); E.puttSpeed turns it into
    // the ball speed for this green's stimp. No tempo penalty on putts
    putt: { dMax: 24 },
    // round 25 (Taylor, Dec 28: "a little more feel based and less just like looking at the numbers"): putts by feel. No roll or
    // "plays" numbers on the pull, no putt target dashes, the green read in words; the putter has weight like round 22's clubs: the
    // head trails the thumb on a slower spring (omega, zeta; tops 120-280 ms after the thumb parks), swings through on a slower
    // spring (downOmega), meets the ball a beat after the flick (commit s; in practice the max, ~0.12 s) and follows through longer
    // (followTf). A stroke flicked before the head has got back keeps less pace: under load.free of the pull's reach, the pull is cut
    // toward load.min (at load.low); roll goes with pull^2, so at most ~19% of the roll (Taylor's quick 4 ft rhythm: ~5% short).
    // Same curve and physics as before, the same every round. on: false = round 22's putting
    puttFeel: { on: true, omega: 10, zeta: 0.9, downOmega: 12, commit: { min: 0.06, max: 0.12 }, followTf: 0.7,
      load: { free: 0.9, low: 0.5, min: 0.9 }, read: { flat: 0.05, slight: 0.15, steep: 0.35, offMin: 0.5 } },
    // flight strip (round 6): clubhead speed = launch ball speed / smash (by club class)
    stats: { smash: { driver: 1.48, wood: 1.45, hybrid: 1.40, iron: 1.35, wedge: 1.25 } },
    // round 12: shot callouts (CALLOUTS holds the lines). slice / hook are the shot's own label; pure (12.2) is a PURE label (which itself now
    // needs power >= purePow on a full swing) with the flick within purePath of the pull line (tan, 0.035 = 2 deg). The intended distance is
    // the pin, or the club's full carry (lie and power upgrades) when the pin is further. fat ("Chunked it"): a full swing that
    // finishes under fatFrac of that, and at least fatMin m short; thin ("Skulled it"): finishes off the green at least
    // thinFrac of the pin's distance, and thinMin m, past the pin along the line. longDrive: driver off the tee, total >= driveK x
    // its 100% carry with the power upgrades (a pure 100% drive on flat ground runs about 1.08x, so it takes a bigger swing or
    // help from the slope or wind); stuck (12.2): from off the green, stuckFrom m or more out, finishes on the green within
    // stuckK x the start distance of the pin, but never more than stuckMax or less than stuckMin (a 15 m chip: 0.9 m, 3 ft; 50 yd: 2.7 m);
    // longPutt: long by >= longM and >= longFrac of the putt; shortPutt: short by >= shortM and >= shortFrac; holed: a hole-out
    // that wasn't a putt, or a putt from holedFrom m or more. A shot that hit a tree is never fat or thin
    callout: { wildM: 40, wildFrac: 0.2, purePow: 0.9, purePath: 0.035, driveK: 1.15, stuckFrom: 10, stuckK: 0.06, stuckMin: 0.9, stuckMax: 3.0, fatFrac: 0.6, fatMin: 10, thinFrac: 0.25, thinMin: 15,
      longM: 2.4, longFrac: 0.35, shortM: 0.9, shortFrac: 0.25, holedFrom: 1.8,
      // round 15 (Taylor): "Yanked it" only for a snap hook: a full swing swiped yankDev or more to the hook side (a hook is 0.42), in
      // place of the hook line. Pulling past full and putts no longer yank. Results win over the swing: a tree hit says so in flight
      // (the tree pool), and a ball that ends up behind where it started (backM m back along the aim) or barely moves (a full swing
      // under dribbleFrac of where it was going, dribbleMin m short and under dribbleMax m in all) gets its own line at the end
      yankDev: 0.62, backM: 0.5, dribbleFrac: 0.3, dribbleMin: 20, dribbleMax: 40 },
    // distance label (round 6): rides gap px above the drawn ball (h px tall, font px Archivo 700) in flight and on the roll;
    // at rest it holds restT s, then fades over fadeT s
    label: { gap: 6, h: 16, font: 14, restT: 1, fadeT: 0.4 },
    hudSwingDim: 0.4,                                       // bottom buttons' opacity while swinging (round 5)
    fontWait: 1.5,                                         // s: longest wait for the brand face before the game starts without it
    pinMarker: { far: 60, near: 40, h: 18 },               // flag glyph over the pin: full above `far` m from the camera, gone under `near`; px tall
    club: { shaftR: [0.0126, 0.0075], gripR: [0.019, 0.0146], putterGripR: [0.022, 0.0177], head: 1.25, headWood: 1.35, headH: { wood: 0.5, iron: 0.65, putter: 0.5 }, putterNeckX: 0.03, seg: 8,   // round 7: putter 0.6 -> 0.5, neck 0.014 -> 0.03 m toward the heel
      // driver and woods (round 4): outline points [u, v] in (L, Dp) from the toe-face corner round the face, heel, back and toe;
      // the first faceN segments are the face. Rings: [scale toward the crown centre, height x Hh]. mark: [z0, z1 (x Dp), y0, y1 (x Hh), width m]
      wood: { outline: [[-0.46, -0.03], [-0.3, 0.008], [-0.1, 0.016], [0.1, 0.016], [0.28, 0.008], [0.43, -0.035], [0.51, -0.16], [0.53, -0.34], [0.48, -0.55], [0.35, -0.75], [0.14, -0.88], [-0.1, -0.89], [-0.31, -0.78], [-0.45, -0.58], [-0.5, -0.32]],
        faceN: 6, crown: [0.01, -0.45], sole: 0.9, skirt: 0.32, edge: [0.985, 0.62], line: [0.955, 0.7], c1: [0.78, 0.88], c2: [0.45, 0.97], bulgeZ: 0.016,
        mark: [-0.1, -0.3, 0.905, 0.985, 0.006], hosel: [0.44, 0.62, -0.1] } },   // m: shaft and grip radii (top, bottom); head scale (woods: headWood); head height factor by class (keeps the ball visible at address); radial segments
    swingSteep: { deg: [2, 0, -3, -5, -6, -7, -8, -9, -10, -10, -10, -10], from: 0, to: 0.5 },   // drawing only: degrees added to the address plane as the club goes back. Round 10: flatter, round the body (round 7 had the long clubs 4-17 steeper)
    green: { tintA: 0.30, tintH: 0.10, stripeAlpha: 0.35,   // stripeAlpha: rounds 5-16.1's single stripes (unused from round 16.2: `mow`)
      // round 16.2 turf (greenTurf): mower bands `band` m wide, the two passes' darkening a1 / a2 (green2 over green); clean-up pass
      // cleanW m wide inside the edge at cleanA; collar: the inner collarIn of it lightened collarLift toward a warm white
      mow: { band: 0.9, a1: 0.24, a2: 0.24, cleanW: 0.55, cleanA: 0.28, collarIn: 0.42, collarLift: 0.07 },
      // round 7 tint: 0.30 / 0.10 (round 6: 0.14 / 0.2; the brief's start 0.15 gave 1.9-2.2x the spread)  // height tint: x(1 + tintA*tanh((y - pin.y)/tintH)); stripes 1.7-1.9% contrast by theme
      // round 5, drawing only: the green's height difference from the cup is drawn `relief` times larger (weight w: 1 on the
      // green, 0 at the fringe's outer edge); a ball fades out of it between reliefFade[0] and [1] m above the surface.
      // Slope grid: cream lines every gridGap m, gridW CSS px wide, gridA opacity, on the exaggerated surface
      relief: 3.5, reliefReal: 1.5, reliefFade: [0.3, 1.0], gridGap: 0.9, gridW: 2.5, gridA: 0.85 },   // round 8: relief 2.5 -> 3.5, gridW 1.5 -> 2.25, gridA 0.35 -> 0.55
    roughPaint: { bandW: 6, bandContrast: 0.022, shadeW: 0.6, shadeDark: 0.08 },   // rough mowing bands (m, luma contrast) and the darker band outside the first cut (m, fraction darker)
    // rough lie decal: ellipse length along the line and width (m), darkening, soft rim (share of the radius); ball drawn sink x
    // its diameter lower, eased over sinkT s. At rest in the rough the decal stands in for the ball's contact shadow
    lie: { len: 0.36, wid: 0.28, dark: 0.12, soft: 0.45, sink: 0.25, sinkT: 0.15 },
    // round 8 landings: a bounce at least puffMin m/s hard throws n0..n1 bits of grass (radius: at least minPx CSS px across on
    // screen), up to `up` m/s, gone in life s. The first landing on the green at least markMin m/s hard leaves a ball mark, markR m
    land: { puffMin: 2.5, full: 22, n0: 7, n1: 20, r: 0.008, minPx: 5, up: 2.2, minRise: 26, life: [0.35, 0.75], tones: [0.6, -0.2, 0.4], markMin: 5, markR: [0.018, 0.027],
      scuffMin: 8 },   // round 16.2: a fairway or tee landing harder than scuffMin m/s leaves a faint scuff (matScuff: half as dark as a pitch mark)
    // round 16.2: sand landings (spawnSand, addCrater) and the lie (sandLie): grains n[0..1] by impact (full m/s), at least minPx CSS px;
    // `puffs` cloud bits of puffR m; crater radius (m) at the landing; at rest the dish is rest[0..1] m and the ball sits sink[0..1] of its
    // diameter into the sand, soft to plugged (plugV m/s impact or more)
    sandLie: { full: 18, n: [26, 70], grain: 0.006, minPx: 3, puffs: 6, puffR: 0.05, crater: [0.05, 0.09], rest: [0.045, 0.07], sink: [0.18, 0.4], plugV: 16 },   // round 13.1: marks were 0.028-0.045 m and near-black; now smaller and multiplied (x0.78 at the middle, markGeo)
    flagMark: { h: 0.6, dx: 0 },                          // G$ on the flag: mark height as a share of the flag's height; nudge right (em)
  };
  // rough lie decal (see lieDecal): built here, after FEEL
  const lieTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(1 - FEEL.lie.soft, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
  })();
  // black at `dark` opacity over the rough: 12% darker where it is solid, fading out over the soft rim
  const matLie = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: FEEL.lie.dark, alphaMap: lieTex, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -14 });
  const lieMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), matLie);
  lieMesh.renderOrder = 3; lieMesh.visible = false; scene.add(lieMesh);
  // clubs: flat-shaded Lambert in the brand palette, lit by the same sun and sky as the course (no chrome, no reflections).
  // Each club is three meshes on one vertex-coloured material: grip (static), shaft (bent on the CPU), head + ferrule (rides
  // the tip). r128's Lambert lights per vertex, so the facets come from un-indexed geometry with one normal per face.
  const matClub = new THREE.MeshLambertMaterial({ vertexColors: true }); matClub.flatShading = true; matClub.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', '  gl_FragColor.rgb += diffuseColor.rgb * 0.42;\n#include <fog_fragment>'); };   // r128's Lambert takes no flatShading option, so it is set directly
  const _cc = new THREE.Color();
  // add one part: col is a palette colour or fn(cx, cy, cz, nx, ny, nz) -> colour per face, in the part's own frame; m places it
  function clubPart(list, geo, col, m) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.computeVertexNormals();
    const p = g.attributes.position.array, nn = g.attributes.normal.array, c = new Float32Array(p.length);
    for (let i = 0; i < p.length; i += 9) {
      const hex = typeof col === 'function' ? col((p[i] + p[i + 3] + p[i + 6]) / 3, (p[i + 1] + p[i + 4] + p[i + 7]) / 3, (p[i + 2] + p[i + 5] + p[i + 8]) / 3, nn[i], nn[i + 1], nn[i + 2]) : col;
      _cc.setHex(hex); for (let k = 0; k < 9; k += 3) { c[i + k] = _cc.r; c[i + k + 1] = _cc.g; c[i + k + 2] = _cc.b; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    if (m) { g.applyMatrix4(m); g.computeVertexNormals(); }
    list.push(g); geo.dispose();
  }
  function mergeParts(list) {
    let n = 0; for (const g of list) n += g.attributes.position.count;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let o = 0;
    for (const g of list) { P.set(g.attributes.position.array, o); N.set(g.attributes.normal.array, o); C.set(g.attributes.color.array, o); o += g.attributes.position.array.length; g.dispose(); }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('color', new THREE.BufferAttribute(C, 3));
    return out;
  }

  const CLUB_HEAD = 0xF0692E;   // round 10: a bright head, so the eye can follow it round
  // round 14: the catalog head in a slot (null for the House set, which keeps the round 13 look), and its finish colours
  function clubHead(i) { const id = E.CLUBS[i].item, h = id && B.HEAD[id]; return h && h.maker !== 'house' ? h : null; }
  const FINISH = { chrome: [0xD5DADF, 0xA9B0B7], satin: [0xB9BEC3, 0x8E959C], black: [0x3A3D41, 0x232527], raw: [0x9C8F7E, 0x6F6558] };
  // round 15: shape presets. Woods by outline, irons by construction, wedges by sole grind, putters by head and neck. Only shapes,
  // sizes and plain colours: no marks of any kind
  const WOOD_DIMS = [[0.122, 0.062, 0.115], [0.104, 0.043, 0.088], [0.094, 0.04, 0.064]], WOOD_CC = [460, 170, 110];
  const IRON_TYPE = {   // sx, sy: head size; T: face plate; flD / flH: sole flange depth and height; cav: perimeter frame; mus: muscle pad; back: closed hollow back
    blade: { sx: 0.95, sy: 0.95, T: 0.0072, flD: 0.010, flH: 0.010, cav: 0, mus: 1, back: 0, top: 0.0012 },
    muscle: { sx: 0.97, sy: 0.97, T: 0.0072, flD: 0.013, flH: 0.012, cav: 0.5, mus: 1, back: 0, top: 0.0016 },
    cavity: { sx: 1, sy: 1, T: 0.0062, flD: 0.018, flH: 0.013, cav: 1, mus: 0, back: 0, top: 0.0022 },
    hollow: { sx: 1.02, sy: 1, T: 0.0062, flD: 0.02, flH: 0.013, cav: 0, mus: 0, back: 0.012, top: 0.0026 },
    wide: { sx: 1.08, sy: 1.06, T: 0.0062, flD: 0.026, flH: 0.015, cav: 1, mus: 0, back: 0, top: 0.0032 },
  };
  const TOPLINE = { thin: 0.7, mid: 1, thick: 1.45 };
  const SOLE = { full: 0.02, narrow: 0.013, crescent: 0.016, wide: 0.026, thin: 0.009, cambered: 0.024 };   // wedge flange depth by grind
  // graphite shafts take their colour from the model's name (Ventus Blue, Tensei White...); steel stays bright
  const SHAFT_HUE = [['black', 0x1E1F22], ['onyx', 0x1E1F22], ['blue', 0x2A5CAA], ['red', 0xB0262A], ['white', 0xF0F0EC], ['orange', 0xE0702A], ['green', 0x2E7D4A],
    ['violet', 0x6A3FA0], ['purple', 0x6A3FA0], ['silver', 0xB8BEC4], ['frost', 0xC9CED3], ['charcoal', 0x3A3D40], ['smoke', 0x34373A], ['gold', 0xC9A227], ['teal', 0x2A9D9A],
    ['slate', 0x5A6670], ['grey', 0x8A8F94], ['gray', 0x8A8F94], ['pink', 0xD9839F], ['yellow', 0xD8B53A]];
  function shaftColour(sh) {
    if (!sh) return 0xE6F1F4;
    const n = (sh.model + ' ' + (sh.maker || '')).toLowerCase();
    const steel = sh.kind === 'putter' ? !/carbon|graphite|accra|gears|tpt|diamana|tour ad|lab|bgt/.test(n) : sh.kind === 'iron' && !/graphite|mmt|recoil|cypher|alta|axiom|mci|speeder|tensei|ust|helium|elevate graph/.test(n);
    if (steel) return /black|onyx|black pvd|matte black/.test(n) ? 0x2A2C2F : 0xE6F1F4;
    for (const [w, c] of SHAFT_HUE) if (n.indexOf(w) >= 0) return c;
    return 0x2B2D31;
  }
  const lighten = (hex, k) => { _cc.setHex(hex); _cc.r += (1 - _cc.r) * k; _cc.g += (1 - _cc.g) * k; _cc.b += (1 - _cc.b) * k; return _cc.getHex(); };
  const darken = (hex, k) => { _cc.setHex(hex); _cc.multiplyScalar(1 - k); return _cc.getHex(); };
  function clubSpec(i) {
    const c = E.CLUBS[i], hd = clubHead(i), vis = Object.assign({}, c.vis);
    if (vis.shaft) vis.shaftHex = shaftColour(B.SHAFT[vis.shaft]);
    if (c.putter) return { type: 'putter', th: 73, rArm: 0.52, Ls: 0.72, loft: 3, aTop: 26, bTop: 0, aFin: 30, bFin: 0, look: hd && hd.look, vis, cat: !!hd };
    if (i <= 2 && !(hd && hd.kind !== 'wood')) {
      // round 15: woods are drawn at their own size (cc; 460cc = the round 13 driver) and outline preset
      const lk = hd && hd.look, base = WOOD_DIMS[i];
      let dims = base;
      if (lk && i === 0 && lk.dims) dims = lk.dims.map((v, k) => clamp(v, base[k] * 0.78, base[k] * 1.12));
      else if (lk && lk.cc) { const k = clamp(Math.cbrt(lk.cc / WOOD_CC[i]), 0.82, 1.1); dims = base.map((v) => v * k); }
      if (lk && (lk.shape === 'compact' || lk.shape === 'mini')) dims = [dims[0] * 0.97, dims[1] * 1.03, dims[2] * 0.94];
      return {
        type: 'wood', th: [48, 50, 53][i], rArm: 0.68, Ls: [1.0, 0.95, 0.9][i], loft: [10, 15, 21][i], graphite: true,
        dims, aTop: 122, bTop: 112, aFin: 155, bFin: 95, look: lk, vis, cat: !!hd,
      };
    }
    const t = Math.max(0, (i - 3) / 8);
    return { type: 'iron', th: lerp(56, 62, t), rArm: lerp(0.66, 0.62, t), Ls: lerp(0.85, 0.775, t), loft: c.loft * 1.2 + 6, wedge: i >= 9 || (hd && hd.kind === 'wedge'), aTop: lerp(116, 104, t), bTop: lerp(106, 98, t), aFin: lerp(150, 135, t), bFin: 92, look: hd && hd.look, vis, cat: !!hd };
  }

  const _m4 = new THREE.Matrix4(), _yAxis = new V3(0, 1, 0);
  function shearLoft(geo, loft) { const p = geo.attributes.position, k = Math.tan(loft * D2R); for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - p.getY(i) * k); return geo; }
  // a hosel: cylinder from base along dir
  function neckGeo(base, dir, len, r0, r1, seg) { const g = new THREE.CylinderGeometry(r1, r0, len, seg).translate(0, len / 2, 0); g.applyMatrix4(_m4.compose(base, new THREE.Quaternion().setFromUnitVectors(_yAxis, dir), new V3(1, 1, 1))); return g; }
  const boxAt = (w, h, d, x, y, z, rx) => { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); return g.translate(x, y, z); };
  const fract = (v) => v - Math.floor(v);
  // round 15: the grip's colours and pattern (plain shapes and bands only), per face in the grip's own frame (axis y)
  function gripColour(g, y0, y1) {
    const base = g.base, band = g.band, pat = g.pattern || 'plain', dk = darken(base, 0.18);
    return (cx, cy, cz) => {
      const a = Math.atan2(cz, cx) / (2 * Math.PI) + 0.5, v = (cy - y0) / (y1 - y0);   // a: round the grip 0..1, v: 0 at the bottom, 1 at the cap
      if (v > 0.93) return band;                                     // the band at the cap
      if (pat === 'wrap') return fract(a * 2 + v * 9) < 0.22 ? band : base;
      if (pat === 'cord') return fract(v * 34 + a * 6) < 0.5 ? dk : base;
      if (pat === 'stripes') return fract(v * 5) < 0.12 ? band : base;
      if (pat === 'twotone') return v < 0.45 ? band : base;
      if (pat === 'align') return Math.abs(a - 0.5) < 0.07 ? band : base;
      if (pat === 'dots') return fract(v * 12) < 0.35 && fract(a * 8) < 0.35 ? band : base;
      if (pat === 'hex') return (Math.floor(v * 16) + Math.floor(a * 8)) % 2 ? dk : base;
      return v < 0.06 ? band : base;                                 // plain: a thin band at the bottom too
    };
  }
  // woods: the outline preset bends the round 13 pear outline (points [u, v] in (L, Dp); x toward the heel, v back from the face)
  function woodOutline(O, shape) {
    if (!shape || shape === 'pear') return O;
    return O.map(([u, v]) => {
      const back = clamp((-v - 0.2) / 0.6, 0, 1);
      if (shape === 'square') return [u < 0 ? u * (1 + 0.1 * back) : u * (1 + 0.04 * back), v < -0.8 ? v * 0.985 : v];
      if (shape === 'triangle') { const b2 = clamp((-v - 0.5) / 0.4, 0, 1); return [u * (1 + 0.04 * (1 - back)) * (1 - 0.32 * b2), v * (1 + 0.05 * b2)]; }
      if (shape === 'round') { const a = Math.atan2(v + 0.45, u), r = 0.48; return [lerp(u, Math.cos(a) * r, 0.45), lerp(v, -0.45 + Math.sin(a) * 0.46, 0.45)]; }
      if (shape === 'compact' || shape === 'mini') return [u * 0.98, v * (1 - 0.03 * back)];
      return [u, v];
    });
  }
  // club frame: hands at the origin, shaft running down -y to the hosel; x = target direction in the swing plane
  // head frame: x toward the heel, y up, z out of the face; the sole sits on y = 0 and the face on z = 0
  function buildClubModel(i) {
    const sp = clubSpec(i), grp = new THREE.Group(), K = FEEL.club, PL = PALETTE, HS = sp.type === 'wood' ? K.headWood : K.head, SEG = K.seg;
    const th = sp.th * D2R, s = Math.sin(th), c = Math.cos(th), shaftDir = new V3(c, s, 0), vis = sp.vis || {};
    const top = 0.13, len = sp.Ls + top;
    // shaft: round 15 takes the fitted shaft's colour (graphite by its name, steel bright), bent on the CPU
    // round 22: the shaft starts just inside the grip's bottom (it hinges there; a full-length shaft poked out of the grip as a stub)
    const sTop = top - 0.27 + 0.01, sLen = sp.Ls + sTop;
    const shaftL = []; clubPart(shaftL, new THREE.CylinderGeometry(K.shaftR[0], K.shaftR[1], sLen, SEG, 12, true).translate(0, sTop - sLen / 2, 0), sp.cat && vis.shaftHex != null ? vis.shaftHex : 0xE6F1F4);
    const shaft = new THREE.Mesh(mergeParts(shaftL), matClub); grp.add(shaft);
    const tipG = new THREE.Group(); tipG.position.set(0, -sp.Ls, 0); grp.add(tipG);
    const flex = { tip: tipG, Ls: sp.Ls, gb: top - 0.27, Lf: sp.Ls + top - 0.27, last: 0, defs: [] };
    const bendable = (mesh) => { const at = mesh.geometry.attributes.position; flex.defs.push({ attr: at, base: Float32Array.from(at.array) }); };
    bendable(shaft);
    // grip: round 15 draws the fitted grip (colourway, pattern, size; putters pistol / flat / round); the House set keeps green
    const gv = vis.grip, gripL = [];
    let gr = sp.type === 'putter' ? K.putterGripR : K.gripR;
    if (gv) {
      const sz = { undersize: 0.96, standard: 1, midsize: 1.06, jumbo: 1.12, oversize: 1.12 }[gv.size] || (sp.type === 'putter' && /^\d(\.\d)?$/.test(gv.size || '') ? 0.95 + 0.06 * parseFloat(gv.size) : sp.type === 'putter' && /xl|large|jumbo|oversize/i.test(gv.size || '') ? 1.15 : 1);
      gr = sp.type === 'putter' && (gv.taper === 'none' || gv.shape === 'flat' || gv.shape === 'paddle') ? [gr[0] * sz, gr[0] * sz * 0.97] : [gr[0] * sz, gr[1] * sz];
      const g = new THREE.CylinderGeometry(gr[0], gr[1], 0.27, Math.max(SEG, 12), 16).translate(0, top - 0.135, 0);
      if (sp.type === 'putter') { const sxz = gv.shape === 'flat' || gv.shape === 'paddle' ? [1.35, 0.82] : gv.shape === 'pistol' || gv.shape === 'claw' ? [1.12, 0.9] : [1, 1]; g.scale(sxz[1], 1, sxz[0]); }
      clubPart(gripL, g, gripColour(gv, top - 0.27, top));
      clubPart(gripL, new THREE.CylinderGeometry(gr[0] * 1.04, gr[0] * 1.04, 0.012, SEG).translate(0, top + 0.004, 0), gv.band);
    } else {
      clubPart(gripL, new THREE.CylinderGeometry(gr[0], gr[1], 0.27, SEG).translate(0, top - 0.135, 0), PL.green);
      clubPart(gripL, new THREE.CylinderGeometry(gr[0] * 1.06, gr[0] * 1.06, 0.014, SEG).translate(0, top + 0.004, 0), PL.cream);
    }
    const gripMesh = new THREE.Mesh(mergeParts(gripL), matClub); grp.add(gripMesh);   // round 22: its own transform, so it turns with the arms and the shaft hinges at its bottom end
    // head parts, built in the head frame at 1x and scaled by HS about the sole/face origin
    const H = [], k = Math.tan(sp.loft * D2R), fN = new V3(0, Math.sin(sp.loft * D2R), Math.cos(sp.loft * D2R));
    let Ph, cp;
    if (sp.type === 'wood') {
      // pear-shaped head: an outline (wider at the back and heel, a flatter face; round 15: bent by the model's preset), lofted through
      // rings from the sole to a low domed crown. Colours by part: face, top-line, crown (carbon crowns: the rear panel a shade lighter), sole
      const L = sp.dims[0], Hh = sp.dims[1] * K.headH.wood, Dp = sp.dims[2], W = K.wood, lk = sp.look;
      const O = woodOutline(W.outline, lk && lk.shape), N = O.length, cx = W.crown[0] * L, cz = W.crown[1] * Dp;
      const ring = (sc, y) => O.map(([u, v]) => [cx + (u * L - cx) * sc, y, cz + (v * Dp - cz) * sc]);
      const Rg = { sole: ring(W.sole, 0), skirt: ring(1, W.skirt * Hh), edge: ring(W.edge[0], W.edge[1] * Hh), line: ring(W.line[0], W.line[1] * Hh), c1: ring(W.c1[0], W.c1[1] * Hh), c2: ring(W.c2[0], W.c2[1] * Hh) };
      const topP = [cx, Hh, cz], front = (j) => j < W.faceN;   // outline segments 0..faceN-1 run along the face
      const groups = { face: [], line: [], crown: [], crown2: [], sole: [] }, weave = lk && lk.carbon;
      const tri = (g, a, b, c2) => g.push(a[0], a[1], a[2], b[0], b[1], b[2], c2[0], c2[1], c2[2]);
      const band = (A, Bq, gFront, gBack, wv) => { for (let j = 0; j < N; j++) { const q = (j + 1) % N, g = front(j) ? gFront : gBack; tri(wv && j % 2 ? groups.crown2 : g, A[j], Bq[q], Bq[j]); tri(wv && j % 2 === 0 ? groups.crown2 : g, A[j], A[q], Bq[q]); } };
      band(Rg.sole, Rg.skirt, groups.face, groups.crown);      // lower body: the face at the front, crown colour round the sides
      band(Rg.skirt, Rg.edge, groups.face, groups.crown);
      band(Rg.edge, Rg.line, groups.line, groups.crown);       // the thin top-line along the face only
      band(Rg.line, Rg.c1, groups.crown, groups.crown);
      band(Rg.c1, Rg.c2, groups.crown, groups.crown);
      for (let j = 0; j < N; j++) { const q = (j + 1) % N; tri(weave ? groups.crown2 : groups.crown, Rg.c2[j], Rg.c2[q], topP); tri(groups.sole, Rg.sole[q], Rg.sole[j], [cx, 0, cz]); }   // round 15: a carbon crown's rear panel a shade lighter
      const mk = (arr) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); return shearLoft(g, sp.loft); };
      const crownC = lk ? lk.crown : CLUB_HEAD;
      H.push([mk(groups.face), lk ? lk.face : PL.green], [mk(groups.line), lk ? lk.accent : PL.cream], [mk(groups.crown), crownC], [mk(groups.sole), lk ? lk.sole : PL.cream2]);
      if (groups.crown2.length) H.push([mk(groups.crown2), lighten(crownC, 0.07)]);
      // alignment mark: a short bar on the crown, just behind the top-line, along the target line (catalog heads: a plain light grey)
      { const z0 = W.mark[0] * Dp, z1 = W.mark[1] * Dp, y0 = W.mark[2] * Hh, y1 = W.mark[3] * Hh, ml = Math.hypot(z1 - z0, y1 - y0);
        const g = new THREE.BoxGeometry(W.mark[4] * (lk ? 0.6 : 1), 0.0016, ml * (lk ? 0.7 : 1)); g.rotateX(Math.atan2(y1 - y0, -(z1 - z0))); g.translate(cx * 0.2, (y0 + y1) / 2 + 0.0004, (z0 + z1) / 2);
        H.push([shearLoft(g, sp.loft), lk ? 0xD9DCDF : PL.yellow]); }
      // round 15: sole weight ports and a weight track (plain discs and a rail)
      if (lk && lk.ports) for (let p = 0; p < Math.min(4, lk.ports); p++) {
        const g = new THREE.CylinderGeometry(0.0075, 0.0075, 0.0016, 10).translate(cx + (p - (lk.ports - 1) / 2) * L * 0.28, -0.0006, cz - Dp * (p % 2 ? 0.15 : 0.32));
        H.push([shearLoft(g, sp.loft), lk.accent]);
      }
      if (lk && (lk.track === 'front' || lk.track === 'back')) { const g = boxAt(L * 0.62, 0.0018, 0.008, cx, -0.0006, lk.track === 'front' ? -Dp * 0.12 : -Dp * 0.78); H.push([shearLoft(g, sp.loft), lighten(lk.sole, 0.25)]); }
      const base = new V3(L * W.hosel[0], Hh * W.hosel[1], Dp * W.hosel[2] - Hh * W.hosel[1] * k);
      H.push([neckGeo(base, shaftDir, 0.034, 0.0078, 0.0068, SEG), lk ? darken(lk.accent, 0.2) : PL.cream2]);
      Ph = base.clone().addScaledVector(shaftDir, 0.034);
      // contact point: on the face (its bulge included) at the ball's centre height, a touch toward the toe
      cp = new V3(-L * 0.02 * HS, E.BALL_R, W.bulgeZ * Dp * HS - E.BALL_R * k);
    } else if (sp.type === 'iron') {
      // round 15: the construction preset (blade, muscle cavity, cavity back, hollow body, wide-sole game improvement) sets the head's
      // size, the face plate, the sole flange, the perimeter frame and the top-line; wedges take their sole width from the grind
      const lk = sp.look, ty = IRON_TYPE[(lk && lk.type) || (sp.wedge ? 'blade' : 'cavity')] || IRON_TYPE.cavity;
      const sx = (sp.wedge ? 1.05 : 1) * (sp.cat ? ty.sx : 1), sy = (sp.wedge ? 1.14 : 1) * K.headH.iron * (sp.cat ? ty.sy : 1);
      const off = sp.cat ? -clamp(lk.offset != null ? lk.offset : 0.3, 0, 1) * 0.004 : 0;   // offset: the blade sits behind the hosel
      const P = (x, y) => [x * sx, y * sy];
      const sh = new THREE.Shape();
      sh.moveTo(...P(0.03, 0)); sh.lineTo(...P(-0.028, 0));
      sh.quadraticCurveTo(...P(-0.044, 0.001), ...P(-0.045, 0.02));
      sh.quadraticCurveTo(...P(-0.046, 0.046), ...P(-0.03, 0.05));
      sh.lineTo(...P(0.024, 0.037));
      sh.quadraticCurveTo(...P(0.034, 0.035), ...P(0.035, 0.026));
      sh.lineTo(...P(0.035, 0.008)); sh.quadraticCurveTo(...P(0.035, 0), ...P(0.03, 0));
      const T = sp.cat ? ty.T + (ty.back || 0) : 0.0085;
      const blade = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false, curveSegments: 3 });
      blade.translate(0, 0, -T + off); shearLoft(blade, sp.loft);
      const fk = vis.finish || (lk && lk.finish), fin = lk && (FINISH[fk] || FINISH.chrome);   // round 14: the line's finish; round 15: the finish you picked
      const bodyC = lk ? (vis.finishHex != null ? vis.finishHex : lk.body != null && !vis.finish ? lk.body : fin[0]) : CLUB_HEAD, faceC = lk ? (vis.finishHex != null ? darken(vis.finishHex, 0.18) : fin[1]) : PL.cream2;
      const badgeC = lk ? (lk.badge != null ? lk.badge : lk.accent) : PL.green;
      H.push([blade, (cx, cy, cz, nx, ny, nz) => nx * fN.x + ny * fN.y + nz * fN.z > 0.82 ? faceC : bodyC]);
      // sole flange: depth by construction (or the wedge's grind), narrower toward the toe on a crescent sole
      const flD = sp.cat ? (sp.wedge && vis.sole && SOLE[vis.sole] ? SOLE[vis.sole] : ty.flD) : 0.018, flH = sp.cat ? ty.flH : 0.015;
      const cres = vis.sole === 'crescent' || vis.sole === 'thin' ? 0.6 : 1;
      const fl = new THREE.Shape();
      fl.moveTo(...P(0.028, 0)); fl.lineTo(...P(-0.03, 0)); fl.quadraticCurveTo(...P(-0.043, 0.002), ...P(-0.042, flH * cres));
      fl.lineTo(...P(0.03, flH)); fl.quadraticCurveTo(...P(0.032, 0.004), ...P(0.028, 0));
      const flange = new THREE.ExtrudeGeometry(fl, { depth: flD, bevelEnabled: false, curveSegments: 3 });
      flange.translate(0, 0, -flD - T * 0.6 + off); shearLoft(flange, sp.loft * 0.5);
      H.push([flange, vis.sole === 'cambered' ? lighten(bodyC, 0.08) : bodyC]);
      if (sp.cat) {
        const zb = -T + off - 0.0009;   // just behind the face plate
        const tl = ty.top * (TOPLINE[lk.topline] || 1);   // top-line: a strip along the top edge
        { const ax = -0.03 * sx, ay = 0.05 * sy, bx = 0.024 * sx, by = 0.037 * sy, ln = Math.hypot(bx - ax, by - ay), g = new THREE.BoxGeometry(ln, 0.0022, tl * 2 + 0.002);
          g.rotateZ(Math.atan2(by - ay, bx - ax)); g.translate((ax + bx) / 2, (ay + by) / 2 - 0.0011, zb - tl); H.push([shearLoft(g, sp.loft), bodyC]); }
        if (ty.cav) {   // perimeter frame round the toe and along the top of the cavity
          const d = 0.006 * ty.cav;
          H.push([shearLoft(boxAt(0.006 * sx, 0.034 * sy, d, -0.04 * sx, 0.024 * sy, zb - d / 2), sp.loft), bodyC]);
          H.push([shearLoft(boxAt(0.05 * sx, 0.004 * sy, d, -0.004 * sx, 0.041 * sy, zb - d / 2), sp.loft), bodyC]);
        }
        if (ty.mus) H.push([shearLoft(boxAt(0.05 * sx, 0.014 * sy, 0.004, -0.006 * sx, 0.016 * sy, zb - 0.002), sp.loft), bodyC]);   // a muscle pad low behind the sweet spot
        H.push([shearLoft(boxAt((ty.back ? 0.05 : 0.026) * sx, (ty.back ? 0.022 : 0.013) * sy, 0.0018, -0.004 * sx, 0.026 * sy, zb - (ty.mus ? 0.004 : ty.cav ? 0.002 : 0) - 0.0002), sp.loft), badgeC]);   // a plain colour panel (no marks)
      } else { const y = 0.024 * sy; H.push([boxAt(0.026 * sx, 0.013 * sy, 0.002, -0.004, y, -T - 0.0009 - y * k, -sp.loft * D2R), badgeC]); }   // House: the round 13 back panel
      for (let g = 0; g < 4; g++) { const y = (0.012 + g * 0.0065) * sy; H.push([boxAt(0.046 * sx, 0.0013, 0.0012, -0.006, y, 0.0005 - y * k + off, -sp.loft * D2R), lk ? darken(faceC, 0.35) : PL.green]); }   // grooves
      const base = new V3(0.031 * sx, 0.03 * sy, -0.005 - 0.03 * sy * k);
      H.push([neckGeo(base, shaftDir, 0.058, 0.0076, 0.0066, SEG), lk ? bodyC : PL.cream2]);
      Ph = base.clone().addScaledVector(shaftDir, 0.058);
      cp = new V3(-0.006 * HS, E.BALL_R, -E.BALL_R * k + off * HS);
    } else {
      // round 15: putter heads by shape (blade, Anser-style, mid mallet, fang, big mallet, L.A.B. styles), drawn low (headH) so the
      // ball shows above them at address; neck by type; sight lines, dots or an arc in the model's paint colour
      const pl = sp.look, Hh = 0.024 * K.headH.putter;
      const shape = pl ? pl.shape : 'house', D0 = pl && pl.dims ? pl.dims : null;
      const Lp = clamp(D0 ? D0[0] : shape === 'blade' || shape === 'anser' || shape === 'labblade' ? 0.09 : shape === 'midmallet' ? 0.095 : 0.105, 0.08, 0.125);
      const Dp = clamp(D0 ? D0[2] : { blade: 0.03, anser: 0.03, labblade: 0.032, midmallet: 0.06, fang: 0.09, mallet: 0.09, labdf: 0.1, labmezz: 0.075, house: 0.074 }[shape] || 0.074, 0.026, 0.115);
      const bodyC = pl ? (vis.finishHex != null ? vis.finishHex : pl.body) : PL.green, faceC = pl ? pl.face : PL.green2, sightC = pl ? pl.sight : PL.cream, inlayC = pl && pl.inlay != null ? pl.inlay : null;
      const ext = (shp, h, y0) => { const g = new THREE.ExtrudeGeometry(shp, { depth: h, bevelEnabled: false, curveSegments: 5 }); g.rotateX(-Math.PI / 2); if (y0) g.translate(0, y0, 0); return g; };
      const half = Lp / 2;
      const outline = (pts) => { const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); for (let q = 1; q < pts.length; q++) { const p = pts[q]; if (p.length === 4) sh.quadraticCurveTo(p[0], p[1], p[2], p[3]); else sh.lineTo(p[0], p[1]); } return sh; };
      let alignLen = Dp * 0.6, prongX = null;
      if (shape === 'house') {   // the round 7 mallet
        const sh = new THREE.Shape(); sh.moveTo(0.056, 0); sh.lineTo(-0.056, 0); sh.bezierCurveTo(-0.064, 0.03, -0.05, 0.072, 0, 0.074); sh.bezierCurveTo(0.05, 0.072, 0.064, 0.03, 0.056, 0);
        H.push([ext(sh, Hh), bodyC]);
      } else if (shape === 'blade' || shape === 'anser' || shape === 'labblade') {
        // a face bar the full height, a lower flange behind it, and heel and toe bumpers (Anser-style: squarer and a touch longer)
        const r = shape === 'anser' ? 0.004 : 0.008, fb = 0.011;
        H.push([ext(outline([[half, 0], [-half, 0], [-half, fb], [half, fb]]), Hh), bodyC]);
        H.push([ext(outline([[half - 0.002, fb], [-half + 0.002, fb], [-half + 0.002, Dp - r], [-half + 0.002 + r, Dp, -half + r * 2, Dp], [half - r * 2, Dp], [half - 0.002, Dp, half - 0.002, Dp - r]]), Hh * 0.5), inlayC != null ? inlayC : bodyC]);
        for (const sx2 of [-1, 1]) H.push([ext(outline([[sx2 * half, fb], [sx2 * (half - 0.014), fb], [sx2 * (half - 0.014), Dp * 0.85], [sx2 * half, Dp * 0.85]]), Hh * 0.9), bodyC]);
        if (shape === 'labblade') H.push([boxAt(0.01, Hh * 0.8, Dp * 0.5, half - 0.02, Hh * 1.2, -Dp * 0.4), bodyC]);   // the heel riser
        alignLen = fb * 0.9;
      } else if (shape === 'midmallet' || shape === 'labmezz') {
        const back = shape === 'labmezz' ? [[half, 0], [-half, 0], [-half, Dp * 0.45, -half * 0.95, Dp * 0.95], [-half * 0.3, Dp, 0, Dp * 0.86], [half * 0.3, Dp, half * 0.95, Dp * 0.95], [half, Dp * 0.45, half, 0]]
          : [[half, 0], [-half, 0], [-half, Dp * 0.55, -half * 0.7, Dp], [half * 0.7, Dp], [half, Dp * 0.55, half, 0]];
        H.push([ext(outline(back), Hh), bodyC]);
        if (inlayC != null) H.push([ext(outline([[half * 0.6, Dp * 0.3], [-half * 0.6, Dp * 0.3], [-half * 0.45, Dp * 0.8], [half * 0.45, Dp * 0.8]]), 0.0008, Hh), inlayC]);
      } else if (shape === 'fang') {
        const fb = 0.022, pw = 0.02;
        H.push([ext(outline([[half, 0], [-half, 0], [-half, fb], [half, fb]]), Hh), bodyC]);
        for (const sx2 of [-1, 1]) H.push([ext(outline([[sx2 * half, fb], [sx2 * (half - pw), fb], [sx2 * (half - pw * 0.8), Dp], [sx2 * (half - 0.004), Dp, sx2 * half, Dp * 0.85]]), Hh * 0.85), inlayC != null ? inlayC : bodyC]);
        H.push([ext(outline([[0.012, fb], [-0.012, fb], [-0.008, Dp * 0.55], [0.008, Dp * 0.55]]), Hh * 0.55), bodyC]);   // the centre spine
        prongX = half - pw * 0.45;
      } else if (shape === 'labdf') {   // a wide, flat, deep head with a scooped back
        H.push([ext(outline([[half, 0], [-half, 0], [-half, Dp * 0.7, -half * 0.75, Dp], [-half * 0.2, Dp, 0, Dp * 0.8], [half * 0.2, Dp], [half * 0.75, Dp, half, Dp * 0.7], [half, 0]]), Hh), bodyC]);
        if (inlayC != null) H.push([ext(outline([[half * 0.75, Dp * 0.25], [-half * 0.75, Dp * 0.25], [-half * 0.6, Dp * 0.7], [half * 0.6, Dp * 0.7]]), 0.0008, Hh), inlayC]);
        alignLen = Dp * 0.75;
      } else {   // mallet: a big rounded high-MOI head
        H.push([ext(outline([[half, 0], [-half, 0], [-half * 1.02, Dp * 0.6, -half * 0.75, Dp], [half * 0.75, Dp], [half * 1.02, Dp * 0.6, half, 0]]), Hh), bodyC]);
        if (inlayC != null) H.push([ext(outline([[half * 0.7, Dp * 0.35], [-half * 0.7, Dp * 0.35], [-half * 0.55, Dp * 0.88], [half * 0.55, Dp * 0.88]]), 0.0008, Hh), inlayC]);
      }
      const Hi = Math.min(0.016, Hh * 0.9);                                                                       // round 7: the insert no taller than the body
      H.push([boxAt(Lp * 0.82, Hi, 0.0018, 0, Hi / 2 + 0.002, 0.0006), faceC]);                                 // face insert
      const al = pl ? pl.align || 'line' : 'house', yT = (shape === 'blade' || shape === 'anser' || shape === 'labblade' ? Hh : Hh) + 0.0004;
      if (al === 'house') for (const x of [-0.0058, 0.0058]) H.push([boxAt(0.0026, 0.0008, 0.058, x, Hh + 0.0003, -0.036), sightC]);
      else if (al === 'line') H.push([boxAt(0.0022, 0.0008, alignLen, 0, yT, -alignLen / 2 - 0.002), sightC]);
      else if (al === 'lines') for (const x of [-0.0065, 0, 0.0065]) H.push([boxAt(0.0018, 0.0008, alignLen * (x ? 0.85 : 1), x, yT, -alignLen / 2 - 0.002), sightC]);
      else if (al === 'dots') for (const z of [0.4, 0.75]) H.push([new THREE.CylinderGeometry(0.0105, 0.0105, 0.0008, 16).translate(0, yT, -Dp * z), sightC]);
      else if (al === 'arc') { H.push([new THREE.CylinderGeometry(0.0105, 0.0105, 0.0008, 16, 1, false, Math.PI / 2, Math.PI).translate(0, yT, -Dp * 0.45), sightC]); H.push([boxAt(0.0018, 0.0008, Dp * 0.3, 0, yT, -Dp * 0.25), sightC]); }
      if (prongX != null && al !== 'none') for (const x of [-prongX, prongX]) H.push([boxAt(0.0018, 0.0008, Dp * 0.55, x, Hh * 0.85 + 0.0004, -Dp * 0.55), sightC]);
      // necks: plumber's and L-necks rise from the heel on a short post; centre and onset necks sit near the middle; slant and flow
      // necks come straight off the heel
      const neck = pl ? pl.neck || 'plumber' : 'house', nx = neck === 'center' ? 0.012 : neck === 'onset' ? 0.016 : neck === 'single' || neck === 'double' ? 0.026 : K.putterNeckX;
      let base = new V3(nx, Hh - 0.002, -0.009), nl = 0.056;
      if (neck === 'plumber' || neck === 'lneck' || neck === 'jet' || neck === 'double') {
        const ph = neck === 'jet' ? 0.006 : 0.011;
        H.push([boxAt(0.007, ph, 0.006, nx - 0.004, Hh + ph / 2 - 0.001, -0.006), bodyC]);
        H.push([boxAt(0.01, 0.005, 0.006, nx, Hh + ph - 0.002, -0.006), bodyC]);
        base = new V3(nx + 0.002, Hh + ph - 0.001, -0.006); nl = 0.05 - ph;
      } else if (neck === 'flow' || neck === 'slant') { base = new V3(nx - 0.004, Hh - 0.002, -0.012); nl = 0.05; }
      H.push([neckGeo(base, shaftDir, nl, 0.0056, 0.005, SEG), pl ? bodyC : PL.cream2]);
      Ph = base.clone().addScaledVector(shaftDir, nl);
      cp = new V3(0, E.BALL_R, 0);
    }
    // head axes in the club frame: heel-ward (0, c, -s), up (0, s, c), face normal (1, 0, 0); scaled by HS about its origin
    const hq = new THREE.Quaternion().setFromRotationMatrix(_m4.makeBasis(new V3(0, c, -s), new V3(0, s, c), new V3(1, 0, 0)));
    const hp = Ph.clone().multiplyScalar(HS).applyQuaternion(hq).negate();
    const hm = new THREE.Matrix4().compose(hp, hq, new V3(HS, HS, HS));
    const headL = [];
    for (const [g, col] of H) clubPart(headL, g, col, hm);
    // ferrule where the shaft meets the hosel (tip frame): yellow on the House set, black on catalog clubs
    clubPart(headL, new THREE.CylinderGeometry(K.shaftR[1] * 1.25, K.shaftR[1] * 1.35, 0.03, SEG).translate(0, 0.015, 0), sp.cat ? 0x141414 : PL.yellow);
    tipG.add(new THREE.Mesh(mergeParts(headL), matClub));
    return { grp, gripMesh, sp, flex, meshes: 3, cp: cp.clone().applyQuaternion(hq).add(hp).add(tipG.position) };
  }

  const clubRoot = new THREE.Group(), planeG = new THREE.Group();
  clubRoot.add(planeG); scene.add(clubRoot); clubRoot.visible = false;
  const clubModels = {};
  let curClub = null;
  // a: arm angle and b: wrist hinge, both in degrees (+ back, - through). alpha: path tilt from finger drift
  const CV = { ci: -1, spec: null, a: 0, v: 0, b: 0, phase: 'address', aS: 0, bS: 0, v0: 0, v1: 0, t: 0, Tc: 0.1, Tf: 0.7, nF: 4, aFin: 0, bFin: 0, alpha: 0, shot: null, hit: false,
    bend: 0, bendV: 0, flexC: 0, flexTh: 0, flexW: 0, flexAl: 0, flexInit: false,
    pseq: -1, tSub: 0, bBack: false, vAppr: 0, flexAa: 0, flexVp: null,
    tau: 0, Test: 0, Traw: 0, tr0: 0, a0: 0, v0top: 0, alphaT: 0, subRem: 0, hitSince: null };
  function flexClass(i) { const c = E.CLUBS[i]; return c.putter ? 'putter' : i === 0 ? 'driver' : i <= 2 ? 'wood' : i >= 8 ? 'wedge' : 'iron'; }
  function stepFlex(h) {
    const F = FEEL.flex, th = (CV.a + CV.b) * D2R;
    if (!CV.flexInit) { CV.flexInit = true; CV.flexTh = th; CV.flexW = 0; CV.flexAl = 0; }
    const w = (th - CV.flexTh) / h;
    const al = clamp((w - CV.flexW) / h, -F.alphaMax, F.alphaMax);   // clip the spikes at the kinematic joins
    CV.flexTh = th; CV.flexW = w;
    if (CV.flexVp != null) CV.flexAa += ((CV.v - CV.flexVp) / h - CV.flexAa) * (1 - Math.exp(-h / 0.01));
    CV.flexVp = CV.v;
    CV.flexAl += (al - CV.flexAl) * (1 - Math.exp(-h / F.alphaTau));
    // release: once the club is within releaseLead s of the ball, the lag drive switches off over releaseWidth s, so the loaded
    // shaft swings through and kicks forward at impact. Round 5: the time to the ball comes from the downswing's own clock (tau
    // reaches 1 at T_est; in the commit, Tc - t), and the drive stays off for releaseHold s after contact, then returns
    let g = 1;
    if (F.releaseLead > 0 && CV.spec && CV.spec.type !== 'putter') {
      if (CV.phase === 'down' || CV.phase === 'commit') {
        const tau = CV.phase === 'commit' ? Math.max(0, CV.Tc - CV.t) : Math.max(0, CV.Test - (CV.tSub - CV.tr0));
        g = E.smoothstep(Math.max(0, F.releaseLead - F.releaseWidth), F.releaseLead, tau);
        CV.flexTau = tau;
      } else if (CV.phase === 'follow') g = E.smoothstep(F.releaseHold, F.releaseHold + F.releaseBack, CV.t);
    }
    CV.flexG = g;
    const zt = CV.phase === 'finish' && CV.thF ? F.finishZeta : F.zeta;   // round 16: the shaft's wobble off the hard stop dies out in about two swings
    const acc = -F.omega * F.omega * (CV.bend + CV.flexC * CV.flexAl * g) - 2 * zt * F.omega * CV.bendV;
    CV.bendV += acc * h; CV.bend += CV.bendV * h;
  }
  // quadratic bow from the bottom of the grip (0) to the hosel (full); head and ferrule ride the tip
  // round 5: plus a toe-down droop out of the swing plane (club-frame -z), FEEL.flex.droop x |bend|, with the same quadratic bow
  function applyFlex(m, bend) {
    const fl = m.flex;
    if (Math.abs(bend - fl.last) < 1e-5) return;
    fl.last = bend;
    const dr = FEEL.flex.droop * Math.abs(bend);
    for (const d of fl.defs) {
      const a = d.attr.array, b0 = d.base;
      for (let i = 0; i < a.length; i += 3) {
        const y = b0[i + 1];
        const s = fl.gb - y, q = s > 0 ? (s / fl.Lf) * (s / fl.Lf) : 0;
        a[i] = b0[i] - bend * q;
        a[i + 2] = b0[i + 2] - dr * q;
      }
      d.attr.needsUpdate = true;
    }
    fl.tip.position.set(-bend, -fl.Ls, -dr);
    fl.tip.rotation.set(2 * dr / fl.Lf, 0, -2 * bend / fl.Lf);
  }
  function setupClub(i) {
    pBeg('setupClub');
    if (!clubModels[i]) clubModels[i] = buildClubModel(i);
    if (curClub) planeG.remove(curClub.grp);
    curClub = clubModels[i]; planeG.add(curClub.grp);
    const sp = curClub.sp; CV.spec = sp; CV.ci = i;
    CV.flexC = FEEL.flex.c[flexClass(i)]; CV.bend = 0; CV.bendV = 0; CV.flexInit = false;
    // hands at address put the face's contact point just behind the ball; the swing centre is an arm's length above them
    const hands0 = new V3(-(E.BALL_R + 0.003), 0, 0).sub(curClub.cp);
    const C = hands0.clone(); C.y += sp.rArm;
    CV.planeC = C; CV.steep = FEEL.swingSteep.deg[i] || 0; CV.stD = 0; setPlane(sp.th);
    pEnd('setupClub');
  }
  // the swing plane at thDeg from the ground, turned about the target line through the ball
  const _pe1 = new V3(), _pe2 = new V3(), _pe3 = new V3();
  function setPlane(thDeg) {
    const th = thDeg * D2R, s = Math.sin(th), c = Math.cos(th), C = CV.planeC;
    // clubRoot sits at the ball centre: +z down the target line, +x toward the golfer (right-handed stance)
    const e1 = _pe1.set(0, 0, 1), e2 = _pe2.set(c, s, 0), e3 = _pe3.crossVectors(e1, e2);
    planeG.position.set(0, 0, 0).addScaledVector(e1, C.x).addScaledVector(e2, C.y).addScaledVector(e3, C.z);
    planeG.quaternion.setFromRotationMatrix(_m4.makeBasis(e1, e2, e3));
  }
  function resetClub() { Object.assign(CV, { a: 0, v: 0, b: 0, phase: 'address', t: 0, alpha: 0, alphaT: 0, shot: null, hit: false, bend: 0, bendV: 0, wv: 0, wv0: 0, flexInit: false, tau: 0, hitSince: null }); }
  // swing path mapping (FEEL.path): finger drift as a fraction of swingLen -> path value (+ = drift right). dev = -pathMap(f)
  function pathMap(f) { const P = FEEL.path, a = Math.abs(f); return a <= P.dead ? 0 : Math.sign(f) * Math.min(P.max, (a - P.dead) / P.span); }
  // tan of the flick's angle from straight up, from the swing's lowest point to (x, y) (round 5)
  // round 10: measured against the thumb's own pull line, not straight up: a thumb pivots, so it pulls down-right and flicks back up-left
  function backTan(s) { const B = FEEL.slant.on ? FEEL.slant.baseMax : FEEL.path.baseMax, h = s.yLow - s.y0; return h > 1 ? clamp((s.x0 - s.xLow) / h, -B, B) * E.smoothstep(12, 40, h) : 0; }
  function flickTan(x, y, s) { return (x - s.xLow) / Math.max(1, s.yLow - y) - backTan(s); }
  // round 22: the swipe's slant (FEEL.slant): mean of the backswing's and the flick's lines, tan from straight up, right +
  function slantOf(s, ix) {
    const h = s.yLow - s.y0, tB = h > 1 ? (s.x0 - s.xLow) / h * E.smoothstep(12, 40, h) : 0, tF = (ix - s.xLow) / Math.max(1, h);
    return (tB + tF) / 2;
  }
  function slantNatural() {
    const L = FEEL.slant, q = save.slantLearn; if (!q || q.length < L.min) return L.natural0;
    const v = q.slice().sort((a, b) => a - b), m = v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
    return clamp(m, -L.cap, L.cap);
  }
  function slantShape(sl, pull) {
    const L = FEEL.slant; if (!L.on || isPutter()) return 0;
    const x = sl - slantNatural() * E.smoothstep(L.natFrom, L.natTo, pull), a = Math.abs(x); if (a <= L.dead) return 0;
    return Math.sign(x) * Math.min(L.max, (a - L.dead) / L.span) * E.smoothstep(L.from, L.to, pull);
  }
  function slantLearn(sl, f, pull) {
    const L = FEEL.slant, q = save.slantLearn = Array.isArray(save.slantLearn) ? save.slantLearn : [];
    // the first `min` clean swings teach it whatever their slant; after that only swings near what it has learned (a meant shape isn't counted)
    if (isPutter() || pull < L.minPull || Math.abs(f) > FEEL.learn.keep || (q.length >= L.min && Math.abs(sl - slantNatural()) > L.keep)) return; q.push(+sl.toFixed(4)); while (q.length > L.n) q.shift(); persist();
  }
  // round 16: the player's own straight line (FEEL.learn), kept in the save
  function flickBias(pull) {
    const L = FEEL.learn, q = save.flickLearn; if (isPutter() || !q || q.length < L.min) return 0;
    const w = E.smoothstep(L.from, L.to, pull == null ? 1 : pull); if (w <= 0) return 0;
    const v = q.slice().sort((a, b) => a - b), m = v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
    return clamp(m * L.k, -L.cap, L.cap) * w;
  }
  function flickLearn(f, pull) {
    const L = FEEL.learn; if (isPutter() || Math.abs(f) > L.keep || pull < L.minPull) return;
    const q = save.flickLearn = Array.isArray(save.flickLearn) ? save.flickLearn : []; q.push(+f.toFixed(4)); while (q.length > L.n) q.shift(); persist();
  }
  // predicted time (s, on the touch clock) the finger reaches the start line, from the samples since its lowest point
  function fingerCross(s) {
    const q = s.ls;
    if (q && q.n >= 3) {
      // least-squares quadratic u = c0 + c1 x + c2 x^2 (x = t - q.t0, s) through every sample since the lowest point
      const A = q.S0, B = q.S1, C = q.S2, Dd = q.S3, Ee = q.S4;
      const det = A * (C * Ee - Dd * Dd) - B * (B * Ee - Dd * C) + C * (B * Dd - C * C);
      if (Math.abs(det) > 1e-18) {
        const c0 = (q.U0 * (C * Ee - Dd * Dd) - B * (q.U1 * Ee - Dd * q.U2) + C * (q.U1 * Dd - C * q.U2)) / det;
        const c1 = (A * (q.U1 * Ee - Dd * q.U2) - q.U0 * (B * Ee - Dd * C) + C * (B * q.U2 - q.U1 * C)) / det;
        const c2 = (A * (C * q.U2 - q.U1 * Dd) - B * (B * q.U2 - q.U1 * C) + q.U0 * (B * Dd - C * C)) / det;
        const x = q.xl, u = c0 + c1 * x + c2 * x * x, uv = c1 + 2 * c2 * x, ua = 2 * c2;
        return q.t0 + x + fingerRem(u, Math.max(0, uv), ua);
      }
    }
    return s.ut / 1000 + fingerRem(s.u, s.uv, s.ua);
  }
  // time for the finger to cover the rest of the way at speed uv and acceleration ua (progress units per s)
  function fingerRem(u, uv, ua) {
    const r = 1 - u; if (r <= 0) return 0;
    if (ua > 1e-6) return (-uv + Math.sqrt(uv * uv + 2 * ua * r)) / ua;
    if (ua < -1e-6) { const d = uv * uv + 2 * ua * r; return d >= 0 && uv > 0 ? (-uv + Math.sqrt(d)) / ua : FEEL.down.Tmax; }   // slowing: first time it gets there
    return uv > 1e-6 ? r / uv : FEEL.down.Tmax;
  }
  function springTo(target, w, dt, zeta) { const acc = w * w * (target - CV.a) - 2 * (zeta || 1) * w * CV.v; CV.v += acc * dt; CV.a += CV.v * dt; }

  // round 22: the heavy club's numbers when it is on (full swings only; putters keep round 8's stroke)
  function heavyOn() { return FEEL.heavy.on && CV.spec && CV.spec.type !== 'putter'; }
  function downPar(k) { return heavyOn() ? FEEL.heavy.down[k] : k === 'floor' ? FEEL.commit.floor : FEEL.down[k]; }
  // round 22: the hinge at the bottom of the grip, a pendulum on the arm (see FEEL.heavy.hinge). rest: where the wrists would sit;
  // acc / vel: the arm's angular acceleration and speed (deg/s^2, deg/s); k: the arm's pull on the head
  function hingeStep(rest, dt, acc, k) {
    const H = FEEL.heavy.hinge, w = H.omega, bT = Math.max(CV.spec.bTop, 1);
    CV.wv += (w * w * (rest - CV.b) - 2 * H.zeta * w * CV.wv - k * clamp(acc, -30000, 30000)) * dt; CV.b += CV.wv * dt;
    if (CV.b > H.maxK * bT) { CV.b = H.maxK * bT; CV.wv = Math.min(0, CV.wv); } else if (CV.b < -0.5 * bT) { CV.b = -0.5 * bT; CV.wv = Math.max(0, CV.wv); }
  }
  function stepClub(dt) {
    const sp = CV.spec; if (!sp) return;
    const s = G.swing;
    switch (CV.phase) {
      case 'address':
        if (G.mode === 'swing' && s) { CV.phase = 'back'; CV.wv = 0; CV.aPeak = 0; CV.topT = null; CV.tgRev = null; CV.aAcc = 0; }
        springTo(0, FEEL.addressOmega, dt); CV.b += (0 - CV.b) * (1 - Math.exp(-dt * FEEL.addressOmega));
        break;
      case 'back': {
        if (!s) { CV.phase = 'address'; break; }
        if (sp.type === 'putter' ? s.phase === 'down' : s.rev) {
          const hv = heavyOn();
          CV.phase = 'down'; CV.aS = Math.max(CV.a, 1); CV.bS = CV.b; CV.wv0 = sp.type === 'putter' || hv ? 0 : CV.wv; if (!hv) CV.wv = 0; CV.t = 0;
          CV.tgRev = CV.tg; CV.vPrevD = null;   // round 22: the pull's target at the turn (for the club's load) and the hinge keeps its swing
          CV.pseq = s.useq; CV.dn = false; CV.bBack = false; CV.vAppr = 0;
          if (sp.type !== 'putter') {
            // the club's own clock starts at this substep; tau from 0, T_est from the finger samples so far
            const D = FEEL.down;
            CV.tau = 0; CV.tr0 = CV.tSub - dt; CV.a0 = CV.a; CV.v0top = CV.v;
            CV.Traw = clamp(fingerCross(s) + downPar('arrive') - CV.tr0, downPar('floor'), D.Tmax0); CV.Test = CV.Traw;
            Snd.whooshStart(Math.min(s.power, 1));
          }
        }
        // the club follows the finger: its backswing is the pull fraction (round 7: the shot's power is curved, the club is not)
        // round 22 (FEEL.heavy): a heavy club, no feed-forward and a slow spring, so it gets to the top on its own time
        const HV = FEEL.heavy, hv = heavyOn();
        {
          const kc = hv ? (HV.k[sp.type === 'wood' ? 'wood' : sp.wedge ? 'wedge' : 'iron'] || 1) : 1;
          const pf = sp.type === 'putter' && FEEL.puttFeel.on, PF = FEEL.puttFeel;   // round 25: the putter's own weight
          const w = hv ? HV.omega * kc : pf ? PF.omega : sp.type === 'putter' ? FEEL.back.putterOmega : FEEL.back.omega, z = hv ? HV.zeta : pf ? PF.zeta : FEEL.back.zeta, ff = hv || pf ? 0 : FEEL.back.ff;
          CV.tg += (CV.tgV || 0) * dt; CV.tgV2 += ((CV.tgV || 0) - CV.tgV2) * (1 - Math.exp(-dt / FEEL.back.ffTau));
          const v0 = CV.v;
          CV.v += (w * w * (CV.tg - CV.a) + 2 * z * w * (CV.tgV2 * ff - CV.v)) * dt; CV.a += CV.v * dt;
          CV.aAcc = (CV.v - v0) / dt; if (CV.a > (CV.aPeak || 0)) CV.aPeak = CV.a;
          // the top of the swing: the club, not the finger (FEEL.hold's clock starts here)
          if (hv) { if (CV.tg > 2 && CV.a >= HV.topShare * CV.tg) { if (CV.topT == null) CV.topT = CV.tSub * 1000; } else if (CV.a < 0.9 * CV.tg) CV.topT = null; }
        }
        const bT = sp.bTop * E.smoothstep(FEEL.back.hingeFrom, FEEL.back.hingeTo, CV.a / sp.aTop);
        // back from an aborted downswing: the wrists ease onto the backswing hinge instead of snapping
        if (CV.bBack) { CV.b += (bT - CV.b) * (1 - Math.exp(-dt / FEEL.down.bEase)); if (Math.abs(bT - CV.b) < 0.1) CV.bBack = false; }
        else if (hv) hingeStep(bT, dt, CV.aAcc, CV.aAcc * CV.v >= 0 ? HV.hinge.kAcc : HV.hinge.kDec);   // round 22: the head trails, then folds past the top
        else { const W = FEEL.wrist; CV.wv += (W.omega * W.omega * (bT - CV.b) - 2 * W.zeta * W.omega * CV.wv) * dt; CV.b += CV.wv * dt; }
        break;
      }
      case 'down': {
        if (!s) { CV.phase = 'address'; break; }
        if (sp.type === 'putter') {
          if (s.phase === 'back') { CV.phase = 'back'; break; }
          const frac = clamp((s.y - s.y0) / Math.max(1, s.maxDy), 0, 1);
          springTo(CV.aS * Math.pow(frac, FEEL.down.putterExp), FEEL.puttFeel.on ? FEEL.puttFeel.downOmega : FEEL.down.putterOmega, dt);   // round 25: slower through
          if (CV.a > (CV.aPeak || 0)) CV.aPeak = CV.a;   // round 25 review: the heavier head can still be rising after the turn
          CV.b = CV.bS * Math.pow(clamp(CV.a / CV.aS, 0, 1), FEEL.down.lagExp);
          break;
        }
        // finger went back down to its lowest point: the backswing spring takes over from the club's current angle and speed
        if (!s.rev) { CV.phase = 'back'; CV.bBack = true; break; }
        const D = FEEL.down;
        CV.t += dt;
        // a new finger sample only moves the predicted arrival; T_est follows it through a low-pass, so it changes the pace
        if (s.useq !== CV.pseq) { CV.pseq = s.useq; CV.Traw = clamp(fingerCross(s) + downPar('arrive') - CV.tr0, downPar('floor'), D.Tmax); }
        CV.Test += (CV.Traw - CV.Test) * (1 - Math.exp(-dt / D.tauLP));
        const el = CV.tSub - CV.tr0;
        CV.tau = Math.min(1, CV.tau + (1 - CV.tau) / Math.max(CV.Test - el, D.remMin) * dt);
        let aN = CV.a0 * (1 - CV.tau * CV.tau) + CV.v0top * el * Math.exp(-el / downPar('topDecay'));
        // once on its way down, the club never steps back up
        if (CV.dn && aN > CV.a) aN = CV.a; else if (aN < CV.a) CV.dn = true;
        CV.v = (aN - CV.a) / dt; CV.a = aN;
        if (CV.a > 0.03 * CV.aS) CV.vAppr = Math.max(0, -CV.v);   // speed on the way in, kept for the commit if the club gets to the ball first
        if (CV.a > (CV.aPeak || 0)) CV.aPeak = CV.a;
        if (heavyOn()) {
          // round 22: the hinge stays a pendulum: the arm's pull down leaves the head back (the V), then it is blended onto the lag
          // curve over the end of the downswing clock, so it is square at the ball
          const H = FEEL.heavy.hinge, acc = CV.vPrevD == null ? 0 : (CV.v - CV.vPrevD) / dt; CV.vPrevD = CV.v;
          const rest = CV.bS * Math.pow(clamp(CV.a / CV.aS, 0, 1), D.lagExp), bp = CV.bp == null || CV.t <= dt + 1e-9 ? CV.b : CV.bp;
          CV.b = bp; hingeStep(rest, dt, acc, H.downK); CV.bp = CV.b;
          const R = E.smoothstep(H.rel[0], H.rel[1], CV.tau); CV.b = CV.bp * (1 - R) + rest * R;
        } else CV.b = CV.bS * Math.pow(clamp(CV.a / CV.aS, 0, 1), D.lagExp) + CV.wv0 * el * Math.exp(-el / FEEL.wrist.carry) * (1 - CV.tau);
        break;
      }
      case 'commit': {
        // the club finishes the downswing on its own, accelerating into the ball (cubic Hermite)
        CV.t += dt; const k = Math.min(1, CV.t / CV.Tc), k2 = k * k, k3 = k2 * k;
        CV.a = (2 * k3 - 3 * k2 + 1) * CV.aS + (k3 - 2 * k2 + k) * CV.Tc * CV.v0 + (k3 - k2) * CV.Tc * CV.v1;
        CV.b = CV.bS * Math.pow(clamp(CV.a / Math.max(CV.aS, 1e-3), 0, 1), FEEL.down.lagExp);
        if (k >= 1) {
          // contact fell inside this substep: the time past it is not lost, the follow-through starts that far in
          const over = Math.max(0, CV.t - CV.Tc);
          CV.a = 0; CV.b = 0; CV.hitSince = over + CV.subRem; clubImpact();
          CV.t = over; followPose();
        }
        break;
      }
      case 'follow': {
        CV.t += dt; followPose();
        break;
      }
      case 'finish':
        CV.t += dt;
        if (sp.type !== 'putter') {
          // round 16: the rock back off the hard stop, an underdamped spring from the overshoot (at rest) to the finish
          const F = FEEL.follow, w = F.omega, z = F.zeta, wd = w * Math.sqrt(1 - z * z), x = Math.exp(-z * w * CV.t) * (Math.cos(wd * CV.t) + z * w / wd * Math.sin(wd * CV.t));
          const th = CV.thF * (1 + F.over * x); CV.a = -th * CV.aFin / CV.thF; CV.b = -th * CV.bFin / CV.thF;
        }
        break;
    }
  }
  function followPose() {
    if (CV.thF) {
      // round 16: carry, then a hard stop past the finish (see FEEL.follow.m)
      const m = FEEL.follow.m, k = Math.min(1, CV.t / CV.Tf), g = (m + 1) / m * (k - Math.pow(k, m + 1) / (m + 1)), th = CV.thF * (1 + FEEL.follow.over) * g;
      CV.a = -th * CV.aFin / CV.thF; CV.b = -th * CV.bFin / CV.thF;
      if (k >= 1) { CV.phase = 'finish'; CV.t = 0; }
      return;
    }
    const k = Math.min(1, CV.t / CV.Tf), e = 1 - Math.pow(1 - k, CV.nF);
    CV.a = -CV.aFin * e;
    CV.b = -CV.bFin * E.smoothstep(0.05, 0.7, e);
    if (k >= 1) { CV.phase = 'finish'; CV.t = 0; }
  }
  // round 22 review: a flick that turns and crosses the start line inside one frame commits straight from the backswing; with the heavy
  // club it still takes the downswing floor and counts its load
  function clubCommit() {
    puttLoad();   // round 25
    const hb = heavyOn() && CV.phase === 'back';
    if (hb && CV.tgRev == null) CV.tgRev = CV.tg;
    clubCommit0();
    if (hb && CV.Tc < downPar('floor')) { const C = FEEL.commit; CV.Tc = downPar('floor'); CV.v0 = clamp(CV.v, -2.5 * CV.aS / CV.Tc, 0); CV.v1 = -C.v1Gain * CV.aS / CV.Tc - C.v1Add; }
  }
  // round 25: a putt flicked before the putter head got back keeps less pace (FEEL.puttFeel.load). Reach = the head's furthest angle /
  // the pull's target at the turn. Applied at the flick, so the stroke the club then makes is the one the ball gets
  function puttLoad() {
    const P = G.pendingShot, PF = FEEL.puttFeel;
    if (!P || !PF.on || !CV.spec || CV.spec.type !== 'putter' || P.loadK != null) return;
    const tg = CV.phase === 'back' || CV.tgRev == null ? CV.tg : CV.tgRev, Lq = PF.load;   // review: a flick straight from the backswing uses this pull
    if (!(tg > 0.5)) return;
    const sh = clamp((CV.aPeak || 0) / tg, 0, 1), k = 1 - (1 - Lq.min) * clamp((Lq.free - sh) / (Lq.free - Lq.low), 0, 1);
    P.power *= k; P.loadK = k; P.load = sh; if (G.logIn) { G.logIn.load = +sh.toFixed(3); G.logIn.loadK = +k.toFixed(3); }
  }
  function clubCommit0() {
    const sp = CV.spec, fromDown = CV.phase === 'down';
    CV.phase = 'commit'; CV.t = 0;
    CV.aS = Math.max(CV.a, 0.5); CV.bS = CV.b;
    const PC = FEEL.putterCommit, C = FEEL.commit;
    if (sp.type === 'putter') {
      const P = G.pendingShot, vHit = P ? E.puttSpeed(G.hole, puttRoll(P.power)) / PC.smash / (sp.rArm + sp.Ls) / D2R : 0, v0 = Math.max(0, -CV.v);   // deg/s
      const PW = FEEL.puttFeel.on ? FEEL.puttFeel.commit : PC; CV.Tc = clamp(2 * CV.aS / Math.max(v0 + vHit, 1), PW.min, PW.max);   // round 25: a beat after the flick
      CV.v0 = -Math.min(v0, 2 * CV.aS / CV.Tc); CV.v1 = -(2 * CV.aS / CV.Tc + CV.v0); return;
    }
    else {
      // from the downswing the club keeps its speed into the ball, rising by impactGain; a gap too big for that within
      // commit.max is covered in commit.max at constant acceleration (the speed is still continuous)
      const vD = Math.max(-CV.v, CV.vAppr);
      if (fromDown && vD > 0) {
        const vH = vD * FEEL.down.impactGain, Tm = 2 * CV.aS / (vD + vH);
        CV.v0 = -vD;
        const el0 = CV.tSub - CV.tr0, mx = Math.max(C.max, downPar('floor') - el0, heavyOn() ? (CV.Test || 0) - el0 : 0);   // round 9 (round 22: the heavy club's floor, and it keeps to its own clock: a slow flick crosses before the club arrives)
        if (Tm <= mx) { CV.Tc = Math.max(1e-3, Tm); CV.v1 = -vH; } else { CV.Tc = mx; CV.v1 = -(2 * CV.aS / mx - vD); }
        return;
      }
      CV.Tc = clamp(C.base + CV.aS * C.perDeg, C.min, C.max); CV.v1 = -C.v1Gain * CV.aS / CV.Tc - C.v1Add;
      // a club already swinging fast keeps its speed into the ball: the small gap left is covered no slower than the
      // club is moving (speed rising by impactGain), instead of braking to fill the commit's minimum time
      const vNow = Math.max(-CV.v, fromDown ? CV.vAppr : 0), vHit = vNow * FEEL.down.impactGain;
      if (vNow > 0 && 2 * CV.aS / (vNow + vHit) < CV.Tc) { CV.Tc = Math.max(1e-3, 2 * CV.aS / (vNow + vHit)); CV.v0 = -vNow; CV.v1 = -vHit; return; }
    }
    CV.v0 = clamp(CV.v, -2.5 * CV.aS / CV.Tc, 0);
  }
  // round 16: the club's turn (arm + wrists, deg/s) over the last FEEL.follow.speedWin s before contact (it is at 0 at contact)
  function contactSpeed() {
    if (BL.n < 2) return 0;
    const at = (q) => (BL.n - 1 - q) % 32, tNow = CV.tSub, win = FEEL.follow.speedWin;
    let q = 0; while (q < 30 && q < BL.n - 1 && tNow - BL.t[at(q)] < win) q++;
    const dt = tNow - BL.t[at(q)]; return dt > 1e-4 ? Math.abs(BL.ab[at(q)]) / dt : 0;
  }
  function setFollow(power) {
    const sp = CV.spec, pw = Math.min(power, 1);
    CV.phase = 'follow'; CV.t = 0; CV.thF = 0;
    const F = FEEL.follow;
    if (sp.type === 'putter') { CV.aFin = Math.max(4, Math.max(CV.aS, 3) * F.putterOver); CV.bFin = 0; CV.Tf = FEEL.puttFeel.on ? FEEL.puttFeel.followTf : F.putterTf; CV.nF = clamp(Math.abs(CV.v1) * CV.Tf / CV.aFin, F.putterN, F.putterNMax); }
    else {
      CV.aFin = sp.aFin * (0.5 + 0.5 * pw); CV.bFin = sp.bFin * (0.6 + 0.4 * pw);
      // round 16: the follow-through starts at the club's own speed (arm + wrists) over the last frame before contact
      CV.thF = CV.aFin + CV.bFin;
      const w0 = Math.max(200, contactSpeed() * F.speedK), m = F.m;
      CV.Tf = clamp((m + 1) / m * CV.thF * (1 + F.over) / w0, F.Tmin, F.Tmax); CV.w0 = w0;
    }
  }
  function clubImpact() {
    const P = G.pendingShot; G.pendingShot = null;
    setFollow(P ? P.power : 1);
    CV.hit = true;
    if (P && !isPutter()) G.kick = FEEL.power9.kickFov * Math.min(1, P.power) ** 2;
    if (P && heavyOn() && CV.tgRev == null) CV.tgRev = CV.tg;   // round 22 review: a flick that turned and crossed in one frame
    if (P && heavyOn() && CV.tgRev > 0) {
      // round 22: a flick before the heavy club has loaded keeps (its reached share)^exp of the power (FEEL.heavy.load)
      const Lq = FEEL.heavy.load, sh = clamp((CV.aPeak || 0) / CV.tgRev, 0, 1);
      if (CV.tgRev / Math.max(1, CV.spec.aTop) >= Lq.from) { const k = 1 - (1 - Lq.min) * clamp((Lq.free - sh) / (Lq.free - Lq.low), 0, 1); P.power *= k; P.loadK = k; P.load = sh; if (G.logIn) G.logIn.load = +sh.toFixed(3); }
    }
    if (P) takeShot(P.power, P.dev, P.tempoMul, P.f, P.over, P.shape, P.loadK);
  }
  // round 9 motion blur: the club's angles over the last few substeps, and the fan they swept (in the swing plane's own frame)
  const BL = { n: 0, a: new Float32Array(32), ab: new Float32Array(32), t: new Float64Array(32), cols: 14 };
  function blurPush(t) { const i = BL.n++ % 32; BL.a[i] = CV.a; BL.ab[i] = CV.a + CV.b; BL.t[i] = t; }
  const blurMesh = (() => {
    const N = BL.cols, g = new THREE.BufferGeometry(), I = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 9), 3)); g.setAttribute('al', new THREE.BufferAttribute(new Float32Array(N * 3), 1));
    for (let i = 0; i < N - 1; i++) for (let r = 0; r < 2; r++) { const q = i * 3 + r; I.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); }
    g.setIndex(I);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { col: { value: new THREE.Color(0xfff0b0) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'attribute float al; varying float vA; void main() { vA = al; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 col; varying float vA; void main() { gl_FragColor = vec4(col, vA); }' }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 5; planeG.add(m); return m;
  })();
  // round 9: the club's shadow on the ground, one ribbon from the grip to the head thrown along the sun, laid on the drawn ground
  const SHN = 14, shadeMesh = (() => {
    const g = new THREE.BufferGeometry(), I = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SHN * 6), 3));
    for (let i = 0; i < SHN - 1; i++) { const q = i * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } g.setIndex(I);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x0c2410, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -30 }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 3; scene.add(m); return m;
  })();
  const _sa = new V3(), _sb = new V3();
  function drawClubShadow() {
    const sp = CV.spec, P = shadeMesh.geometry.attributes.position.array, L = sunL.position, k = 1 / Math.max(0.45, L.y);   // a low sun's shadow is kept from running away
    curClub.grp.updateWorldMatrix(true, true);
    const gq = Math.abs(curClub.flex.gb) / sp.Ls, gm = curClub.gripMesh || curClub.grp;   // round 22: the grip's own part of the ribbon turns with the grip
    let px = 0, pz = 0;
    for (let i = 0; i < SHN; i++) {
      const head = i >= 9, u = head ? 0.96 + (i - 9) * 0.02 : i / 8 * 0.955;
      const at = (v, q) => { v.set(-CV.bend * q * q, -sp.Ls * q, 0).applyMatrix4(q < gq ? gm.matrixWorld : curClub.grp.matrixWorld); const g0 = hFast(v.x, v.z), h = Math.max(0, v.y - g0); v.x -= L.x * k * h; v.z -= L.z * k * h; v.y = hFast(v.x, v.z) + visOff(v.x, v.z, 0) + 0.006; return v; };
      const a = at(_sa, u); if (i < SHN - 1) { const b = at(_sb, Math.min(1.06, u + 0.02)); const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz); if (l > 1e-5) { px = -dz / l; pz = dx / l; } }
      const w = head ? [0.03, 0.055, 0.06, 0.05, 0.015][i - 9] * (sp.type === 'driver' || sp.type === 'putter' ? 1.25 : 0.85) : (u < 0.28 ? 0.02 : 0.013);
      P[i * 6] = a.x + px * w; P[i * 6 + 1] = a.y; P[i * 6 + 2] = a.z + pz * w; P[i * 6 + 3] = a.x - px * w; P[i * 6 + 4] = a.y; P[i * 6 + 5] = a.z - pz * w;
    }
    shadeMesh.geometry.attributes.position.needsUpdate = true; shadeMesh.visible = true;
  }
  // round 10: the arms fold in as the club goes back (drawing only; full length at address, contact and after)
  // and the middle of the arc comes down with them, so the hands stay in front of the body instead of sweeping out of the picture
  const HP = { x: 0, y: 0 };
  function handsAt(aDeg) {
    const sp = CV.spec, F = FEEL.arms, k = aDeg <= 0 || sp.type === 'putter' ? 0 : F.fold * E.smoothstep(F.from, 1, aDeg / sp.aTop), rA = sp.rArm * (1 - k);
    HP.x = -rA * Math.sin(aDeg * D2R); HP.y = -rA * Math.cos(aDeg * D2R) - sp.rArm * k * F.drop; return HP;
  }
  function drawBlur(now) {
    const B = FEEL.blur, sp = CV.spec; blurMesh.visible = false;
    if (sp.type === 'putter' || BL.n < 32 || CV.phase === 'address' || CV.phase === 'finish') return;
    const at = (q) => (BL.n - 1 - q) % 32; let m = 0; while (m < 30 && now - BL.t[at(m + 1)] <= Math.max(B.win, Math.min(0.09, (G.lastDt || 0) * 1.6))) m++;   // at 30 frames a second the fan covers the longer gap
    if (m < 2) return;
    const swept = Math.abs(BL.ab[at(0)] - BL.ab[at(m)]), k = E.smoothstep(B.v0, B.v1, swept / Math.max(1e-3, BL.t[at(0)] - BL.t[at(m)]));
    if (k <= 0.01) return;
    const P = blurMesh.geometry.attributes.position.array, A = blurMesh.geometry.attributes.al.array, N = BL.cols, d0 = sp.Ls * B.from, d1 = sp.Ls * 0.84, d2 = sp.Ls * 1.02;
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1), f = u * m, q = Math.min(m - 1, Math.floor(f)), w = f - q, a = lerp(BL.a[at(q)], BL.a[at(q + 1)], w) * D2R, ab = lerp(BL.ab[at(q)], BL.ab[at(q + 1)], w) * D2R;
      handsAt(a / D2R); const gb = curClub.flex.gb, sx = HP.x + gb * Math.sin(a), sy = HP.y + gb * Math.cos(a), fade = (1 - u) * (1 - u) * k * B.alpha;   // round 22: from the hinge at the grip's bottom
      for (let r = 0; r < 3; r++) { const d = (r === 0 ? d0 : r === 1 ? d1 : d2) + gb, o = (i * 3 + r) * 3; P[o] = sx - d * Math.sin(ab); P[o + 1] = sy - d * Math.cos(ab); P[o + 2] = 0; A[i * 3 + r] = r === 0 ? 0 : r === 1 ? fade * 0.22 : fade; }
    }
    blurMesh.geometry.attributes.position.needsUpdate = blurMesh.geometry.attributes.al.needsUpdate = true; blurMesh.visible = true;
  }
  // round 10: holding at the top. Returns the share of the backswing the club still shows
  function stepHold(s, dt) {
    const H = FEEL.hold, now = performance.now();
    if (CV.spec.type === 'putter') return 1;
    if (s.leak == null) { s.leak = 1; s.hy = 0; s.th = now; }
    if (s.maxDy > s.hy + H.slack) { s.hy = s.maxDy; s.th = now; }
    if (!s.rev) {
      // round 22: with the heavy club the clock starts when the club gets to the top, not when the finger parks
      const t0 = heavyOn() ? (CV.topT == null ? now : Math.max(s.th, CV.topT)) : s.th;
      const h = Math.max(0, now - t0) / 1000, to = h > H.free ? 1 - H.lose * (1 - Math.exp(-(h - H.free) / H.tau)) : 1;
      s.leak += (to - s.leak) * (1 - Math.exp(-dt / 0.12)); s.power = pullPower(s.pull) * s.leak;
      s.sw = Math.sin(h * 2.4) * Math.min(1, h / 0.8) * H.sway;
    }
    return 1 - (1 - s.leak) * H.sink + (s.sw || 0);
  }
  function updateClub(dt) {
    const m = G.mode;
    let show = !!(G.round && G.hole) && (m === 'intro' || m === 'aim' || m === 'swing' || m === 'impact');
    if (CV.shot && G.shot && (m === 'flight' || m === 'settle')) show = G.shot.putt || (m === 'flight' && G.ball.t < 2.4);
    clubRoot.visible = show; if (!show) shadeMesh.visible = false;
    if (!show) return;
    if (CV.ci !== G.club && CV.phase === 'address' && !CV.shot) setupClub(G.club);
    if (!CV.spec) setupClub(G.club);
    // small fixed steps keep the springs stable at any frame rate. Contact does not stop the loop: the club carries on into the
    // follow-through for the rest of the frame (subRem: club time left in this frame after the current substep)
    CV.hit = false;
    // round 9: the backswing's target glides from where it was to the finger's latest pull over this frame
    if (G.swing && dt > 0) { const to = Math.min(G.swing.pull, 1.12) * CV.spec.aTop * stepHold(G.swing, dt); if (CV.phase === 'address') { CV.tg = Math.max(0, CV.a); CV.tgV2 = 0; } CV.tgV = (to - CV.tg) / dt; } else CV.tgV = 0;
    let rem = dt; const tEnd = performance.now() / 1000;
    while (rem > 1e-6) { const h = Math.min(rem, 1 / 240); CV.tSub = tEnd - (rem - h); CV.subRem = rem - h; stepClub(h); stepFlex(h); blurPush(CV.tSub); rem -= h; }
    // the whoosh follows the club's speed
    const ab = CV.a + CV.b;
    if (CV.phase === 'address' || CV.phase === 'finish') Snd.whooshStop();
    else if (CV.abPrev != null && G.lastDt > 0) Snd.whooshSet(Math.abs(ab - CV.abPrev) / G.lastDt, CV.phase === 'follow' ? Math.exp(-CV.t / FEEL.sound.whoosh.fall) : 1);
    CV.abPrev = ab;
    // sideways tilt: the path mapping of the finger's drift (at the line once it has crossed), low-passed so thumb wobble is not
    // copied onto the club; back to square at address
    if (m === 'swing' && G.swing && G.swing.phase === 'down' && G.swing.yLow - G.swing.y >= FEEL.path.minRise) CV.alphaT = pathMap(flickTan(G.swing.x, G.swing.y, G.swing) - flickBias(G.swing.pull));
    if (CV.phase === 'address' || CV.phase === 'back') { CV.alphaT = 0; CV.alpha *= Math.exp(-dt * 6); }
    else CV.alpha += (CV.alphaT - CV.alpha) * (1 - Math.exp(-dt / FEEL.path.tiltTau));
    const P = CV.shot || G.ball, sp = CV.spec, a = CV.a * D2R, b = CV.b * D2R;
    // round 7: on putts the face meets the drawn ball. A ball drawn k x real (its bottom on the ground) is wider at the contact
    // height R by R(sqrt(2k - 1) - 1), so the putter sits that much further back; the stroke keeps the address value
    const yaw = CV.shot ? CV.shot.yaw : addrYaw(), cOff = CV.shot ? (CV.shot.off || 0) : clubBack();
    clubRoot.position.set(P.x - Math.sin(yaw) * cOff, P.y + visOff(P.x, P.z, 0), P.z - Math.cos(yaw) * cOff);   // round 5: on the green's drawn relief
    clubRoot.rotation.set(0, yaw - CV.alpha * 0.07, 0);   // round 6: the camera's yaw at address
    // round 7 Task 4, drawing only: the long clubs (FEEL.swingSteep) go back and down on a steeper plane, eased in from the
    // takeaway and back out by contact, so address, contact and the follow-through are drawn as before
    const stD = CV.steep && CV.a > 0 ? CV.steep * E.smoothstep(FEEL.swingSteep.from, FEEL.swingSteep.to, CV.a / sp.aTop) : 0;
    if (stD !== CV.stD) { CV.stD = stD; setPlane(sp.th + stD); }
    // round 22: the shaft hinges at the bottom of the grip (flex.gb below the hands); the grip turns with the arms (a) only
    handsAt(CV.a);
    { const gb = curClub.flex.gb, ab = a + b, hx = HP.x - gb * Math.sin(-a), hy = HP.y + gb * Math.cos(-a);   // hinge point, plane frame
      curClub.grp.position.set(hx + gb * Math.sin(-ab), hy - gb * Math.cos(-ab), 0); curClub.grp.rotation.set(0, 0, -ab);
      const gm = curClub.gripMesh; if (gm) { gm.position.set(gb * Math.sin(b), gb - gb * Math.cos(b), 0); gm.rotation.set(0, 0, b); } }
    applyFlex(curClub, CV.bend);
    drawBlur(tEnd); drawClubShadow();
  }

  /* =================== audio =================== */
  const Snd = (function () {
    let ctx = null, master = null, noise = null, windG = null, birdG = null, on = save.settings.sound;
    function init() {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain(); master.gain.value = on ? 0.8 : 0; master.connect(ctx.destination);
        noise = makeNoise(ctx);
        const loop = (name) => {   // the background: a recording that runs into itself
          const g = ctx.createGain(); g.gain.value = 0; g.connect(master);
          ready.then(() => { const b = recs[name] && recs[name][0]; if (!b) return; const q = ctx.createBufferSource(), L = GolfSounds[name + 'Loop']; q.buffer = b.buf; q.loop = true; q.loopStart = L[0]; q.loopEnd = L[1]; q.connect(g); q.start(0, L[0]); });
          return g;
        };
        windG = loop('breeze'); birdG = loop('birds');
        warm();
        crowdSynth(); crowdReady();   // round 17
      } catch (e) { ctx = null; }
    }
    // the recordings, decoded once at load. at: where the hit starts (MP3 decoders add a few ms in front, and not all the same)
    const recs = {}, last = {};
    const ready = (() => {
      const GS = window.GolfSounds, OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (!GS || !OC) return Promise.resolve();
      const c = new OC(1, 1, 44100), jobs = [];
      for (const k in GS) if (typeof GS[k][0] === 'string') GS[k].forEach((b64, i) => {
        const s = atob(b64), a = new Uint8Array(s.length); for (let j = 0; j < a.length; j++) a[j] = s.charCodeAt(j);
        jobs.push(new Promise((ok) => { const done = (buf) => { if (buf) { const d = buf.getChannelData(0); let m = 0, n = 0; for (let j = 0; j < d.length; j++) m = Math.max(m, Math.abs(d[j])); while (n < d.length && Math.abs(d[n]) < m * 0.02) n++; (recs[k] = recs[k] || [])[i] = { buf, at: Math.max(0, n / buf.sampleRate - 0.0005) }; } ok(); };
          const p = c.decodeAudioData(a.buffer, done, () => done(null)); if (p && p.catch) p.catch(() => {}); }));
      });
      return Promise.all(jobs);
    })();
    function rec(c, out, t, name, gain) {
      const L = recs[name]; if (!L || !L.length || gain <= 0) return;
      let i = Math.floor(Math.random() * L.length); if (L.length > 1 && i === last[name]) i = (i + 1) % L.length; last[name] = i;   // never the same take twice running
      const q = c.createBufferSource(), g = c.createGain(); if (!L[i]) return;
      q.buffer = L[i].buf; q.playbackRate.value = 1 + (Math.random() * 2 - 1) * FEEL.sound.vary; g.gain.value = gain; q.connect(g); g.connect(out); q.start(t, L[i].at);
    }
    function env(g, t, a, peak, dec) {
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
    }
    function tone(t, f0, f1, dur, peak, type) {
      const o = ctx.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t);
      if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = ctx.createGain(); o.connect(g); g.connect(master); env(g, t, 0.004, peak, dur);
      o.start(t); o.stop(t + dur + 0.05);
    }
    function play(name, amt) {
      if (!ctx || !on) return;
      amt = amt == null ? 1 : amt;
      const t = ctx.currentTime;
      switch (name) {
        case 'rattle': case 'cup': case 'canopy': case 'trunk': case 'pin': case 'lip': case 'water': fxVoice(ctx, master, t, name, amt); break;
        case 'chime': [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.09, f, 0, 0.35, 0.14, 'sine')); break;
        case 'fanfare': [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(t + i * 0.08, f, 0, 0.55, 0.13, 'triangle')); break;
        case 'sad': [392, 330, 262].forEach((f, i) => tone(t + i * 0.14, f, 0, 0.3, 0.09, 'sine')); break;
        case 'tick': tone(t, 1900, 0, 0.025, 0.04, 'sine'); break;
        case 'honk': for (let k = 0; k < 4; k++) {   // round 18: Canada geese taking off: short nasal honks
          const tt = t + k * 0.21 + Math.random() * 0.06, f = 330 + Math.random() * 70, o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
          o.type = 'sawtooth'; o.frequency.setValueAtTime(f, tt); o.frequency.exponentialRampToValueAtTime(f * 0.8, tt + 0.15);
          bp.type = 'bandpass'; bp.frequency.value = 1150; bp.Q.value = 2.2; o.connect(bp); bp.connect(g); g.connect(master); env(g, tt, 0.012, 0.055 * amt, 0.16); o.start(tt); o.stop(tt + 0.25);
        } break;
      }
    }
    function landInto(c, out, t, surf, amt) {
      const L = FEEL.sound.land, a = L.min + (1 - L.min) * clamp(amt, 0, 1);
      if (surf === S.SAND) rec(c, out, t, 'sand', L.sand * a);
      else if (surf === S.GREEN || surf === S.FRINGE) rec(c, out, t, 'green', L.green * a);
      else if (surf === S.ROUGH || surf === S.OB) { rec(c, out, t, 'green', L.under * a); rec(c, out, t, 'swish', L.swish * a); }
      else if (surf !== S.WATER) rec(c, out, t, 'fairway', L.fairway * a);
    }
    function land(surf, amt) { if (ctx && on) landInto(ctx, master, ctx.currentTime, surf, amt); }
    function setWind(w) {
      if (!windG || !ctx) return; const B = FEEL.sound.breeze, t = ctx.currentTime;
      windG.gain.setTargetAtTime(Math.min(B.max, B.base + w * B.perWind), t, 0.6); birdG.gain.setTargetAtTime(FEEL.sound.birds, t, 0.6);
    }
    function setOn(v) { on = v; if (master) master.gain.value = v ? 0.8 : 0; }

    function makeNoise(c) { const len = Math.floor(c.sampleRate * 2), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0), r = E.mulberry32(0x5eed); for (let i = 0; i < len; i++) d[i] = r() * 2 - 1; return b; }
    // kind: 'driver' | 'wood' | 'iron' | 'wedge' | 'putt'; lie: S.*; amt: 0..1 strike size (putts: stroke length)
    function voice(c, out, t, kind, lie, amt) {
      const V = FEEL.sound, v = V[kind], g = v.gain * (v.min + (1 - v.min) * clamp(amt, 0, 1));
      const sand = kind !== 'putt' && lie === S.SAND, rough = kind !== 'putt' && lie === S.ROUGH;
      rec(c, out, t, kind, g * (sand ? V.bunker.club : rough ? V.rough.club : 1));
      if (sand) rec(c, out, t, 'sand', V.bunker.sand * (0.35 + 0.65 * amt));
      if (rough) rec(c, out, t, 'swish', V.rough.swish * (0.35 + 0.65 * amt));
    }
    function impact(kind, lie, amt) { if (!ctx || !on) return; voice(ctx, master, ctx.currentTime, kind, lie, amt); }
    function fxVoice(c, out, t, kind, amt) { const v = FEEL.sound[kind], a = clamp(amt == null ? 1 : amt, 0, 1); rec(c, out, t, kind, v.gain * (v.min + (1 - v.min) * a)); }
    // tests: render a voice into another context (an OfflineAudioContext), by default at t = 0.01 s
    function renderInto(c, kind, lie, amt, pw, t, dest) {
      const out = dest || c.destination, t0 = t == null ? 0.01 : t;
      if (kind === 'land') landInto(c, out, t0, lie, amt);
      else if (/^(canopy|trunk|cup|rattle|pin|lip|water)$/.test(kind)) fxVoice(c, out, t0, kind, amt);
      else voice(c, out, t0, kind, lie, amt);
    }

    // ---- swing whoosh: starts at the club's reversal, follows club speed (rising to impact), falls through the follow-through
    let wh = null;
    function whooshStart(power) {
      whooshStop();
      if (!ctx || !on) return;
      const W = FEEL.sound.whoosh, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.Q.value = W.q; f.frequency.value = W.f0; g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(master); s.start(ctx.currentTime, Math.random() * 1.5);
      wh = { s, f, g, power, gain: 0, speed: 0 };
    }
    function whooshSet(speed, fade) {
      if (!wh) return;
      const W = FEEL.sound.whoosh, k = Math.min(1, speed / W.vRef), t = ctx.currentTime;
      wh.speed = speed; wh.gain = W.gain * Math.min(1, wh.power) * k * k * (fade == null ? 1 : fade);
      wh.g.gain.setTargetAtTime(wh.gain, t, W.tau); wh.f.frequency.setTargetAtTime(W.f0 + (W.f1 - W.f0) * k, t, W.tau);
    }
    function whooshStop() {
      if (!wh) return;
      const t = ctx.currentTime; wh.g.gain.setTargetAtTime(0, t, 0.04); wh.s.stop(t + 0.3); wh = null;
    }
    // first use of every voice costs a few ms (node setup, compiling the code paths); do it silently up front
    function warm() {
      if (!ctx) return;
      const sink = ctx.createGain(); sink.gain.value = 0; sink.connect(ctx.destination);
      const t = ctx.currentTime + 0.02;
      ready.then(() => { for (const k in recs) if (k !== 'birds' && k !== 'breeze') rec(ctx, sink, ctx.currentTime, k, 1); });
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.connect(f); f.connect(g); g.connect(sink);
      g.gain.setTargetAtTime(0, t, 0.01); f.frequency.setTargetAtTime(500, t, 0.01); s.start(t); s.stop(t + 0.05);
      setTimeout(() => sink.disconnect(), 1500);
    }
    // ---- round 17: the crowd. Made here, not recorded: freesound.org (where every other sound came from) could not be
    // reached from the round 17 build, so the gallery is synthesized once at load (FEEL.sound.crowd sets the mix). The
    // clips: clap, applause, cheer, groan, aww, ooh, aah, gasp, and the murmur bed (a loop). A later round can swap in
    // CC0 recordings (patrons SPEC section 5) through tools/sounds_gen.py without touching the callers
    const crowdBufs = {}, crowdRaw = {}; let crowdG = null, crowdBedG = null, crowdMade = false, crowdDone = false;
    // made in small jobs while the clubhouse menu is up (no audio context needed), turned into buffers once sound starts
    function crowdSynth() {
      if (crowdMade) return; crowdMade = true;
      const SR = 22050, R = E.mulberry32(0xc20d), rr = (a, b) => a + (b - a) * R();
      const buf = (sec) => new Float32Array(Math.floor(sec * SR));
      // a two-pole resonator (bandpass, unit peak) over a block, in place
      function reson(x, f, q, out, gain) {
        const w = 2 * Math.PI * f / SR, a = Math.sin(w) / (2 * q), b0 = a / (1 + a), a1 = -2 * Math.cos(w) / (1 + a), a2 = (1 - a) / (1 + a);
        let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
        for (let i = 0; i < x.length; i++) { const y = b0 * x[i] - b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; out[i] += y * gain; }
      }
      function claps(sec, n, rate, envA, envD) {
        const o = buf(sec);
        for (let c = 0; c < n; c++) {
          const f = rr(900, 2600), q = rr(1.5, 3), per = 1 / (rate * rr(0.8, 1.2)), amp = rr(0.4, 1);
          let t = rr(0, 0.35) + rr(0, per);
          const stop = sec - envD * rr(0.3, 1);
          const one = new Float32Array(Math.floor(0.03 * SR)); for (let i = 0; i < one.length; i++) one[i] = (R() * 2 - 1) * Math.exp(-i / (0.004 * SR));
          const tmp = new Float32Array(one.length);
          while (t < stop) {
            tmp.fill(0); reson(one, f * rr(0.9, 1.1), q, tmp, 1);
            const s0 = Math.floor(t * SR), e = Math.min(1, t / envA) * (t > stop - envD ? Math.max(0, (stop - t) / envD) : 1);
            for (let i = 0; i < tmp.length && s0 + i < o.length; i++) o[s0 + i] += tmp[i] * amp * e;
            t += per * rr(0.85, 1.15);
          }
        }
        return o;
      }
      // a crowd of voices on one vowel glide (F1, F2 from v0 to v1), each with its own pitch, contour and start
      function voices(sec, n, v0, v1, contour, breath) {
        const o = buf(sec);
        for (let k = 0; k < n; k++) {
          const male = R() < 0.6, f0 = male ? rr(95, 140) : rr(180, 250), st = rr(0, 0.18), len = sec * rr(0.6, 0.95), amp = rr(0.5, 1);
          const L = Math.floor(len * SR), src = new Float32Array(L);
          let ph = 0; const vib = rr(4, 6), vibA = rr(0.01, 0.03);
          for (let i = 0; i < L; i++) {
            const u = i / L, f = f0 * contour(u) * (1 + vibA * Math.sin(2 * Math.PI * vib * i / SR)) * (1 + (R() - 0.5) * 0.02);
            ph += f / SR; if (ph >= 1) ph -= 1;
            const env = Math.min(1, u / 0.12) * Math.min(1, (1 - u) / 0.35);
            src[i] = ((ph * 2 - 1) * (1 - breath) + (R() * 2 - 1) * breath * 0.7) * env;
          }
          const tmp = new Float32Array(L), half = Math.floor(L / 2);
          // the vowel glides: two halves, each through its own formant pair, crossfaded
          const ff = (u) => [v0[0] + (v1[0] - v0[0]) * u, v0[1] + (v1[1] - v0[1]) * u];
          const a = ff(0.15), b = ff(0.85), sA = src.slice(0, Math.min(L, half + 2000)), sB = src.slice(Math.max(0, half - 2000));
          const tA = new Float32Array(sA.length), tB = new Float32Array(sB.length);
          reson(sA, a[0] * (male ? 1 : 1.15), 6, tA, 1); reson(sA, a[1] * (male ? 1 : 1.15), 9, tA, 0.6);
          reson(sB, b[0] * (male ? 1 : 1.15), 6, tB, 1); reson(sB, b[1] * (male ? 1 : 1.15), 9, tB, 0.6);
          for (let i = 0; i < L; i++) {
            const ia = i, ib = i - Math.max(0, half - 2000), x = clamp((i - (half - 2000)) / 4000, 0, 1);
            tmp[i] = (ia < tA.length ? tA[ia] : 0) * (1 - x) + (ib >= 0 && ib < tB.length ? tB[ib] : 0) * x;
          }
          const s0 = Math.floor(st * SR); for (let i = 0; i < L && s0 + i < o.length; i++) o[s0 + i] += tmp[i] * amp;
        }
        return o;
      }
      function room(x) {   // a little open-air space: two short echoes
        const o = new Float32Array(x.length), d1 = Math.floor(0.043 * SR), d2 = Math.floor(0.097 * SR);
        for (let i = 0; i < x.length; i++) o[i] = x[i] + (i >= d1 ? x[i - d1] * 0.22 : 0) + (i >= d2 ? x[i - d2] * 0.12 : 0);
        return o;
      }
      function norm(x, peak) { let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i])); const k = m > 0 ? peak / m : 0; for (let i = 0; i < x.length; i++) x[i] *= k; return x; }
      const mix = (a, b, kb) => { const o = new Float32Array(Math.max(a.length, b.length)); for (let i = 0; i < o.length; i++) o[i] = (a[i] || 0) + (b[i] || 0) * kb; return o; };
      const make = (name, data) => { crowdRaw[name] = data; };
      let vA = null;
      const jobs = [
        () => make('clap', norm(room(claps(3.4, 26, 3.6, 0.25, 1.2)), 0.9)),
        () => make('applause', norm(room(claps(4.6, 70, 5.2, 0.15, 1.6)), 0.9)),
        () => { vA = voices(3.2, 17, [530, 1840], [730, 1090], (u) => 1.25 + 0.45 * Math.sin(Math.PI * Math.min(1, u * 1.6)) - 0.25 * u, 0.25); },
        () => { vA = mix(vA, voices(3.2, 17, [530, 1840], [730, 1090], (u) => 1.25 + 0.45 * Math.sin(Math.PI * Math.min(1, u * 1.6)) - 0.25 * u, 0.25), 1); },
        () => { make('cheer', norm(room(mix(vA, claps(3.6, 50, 5.5, 0.2, 1.4), 0.5)), 0.95)); vA = null; },
        () => make('groan', norm(room(voices(1.9, 26, [570, 840], [500, 760], (u) => 1.05 - 0.3 * u, 0.3)), 0.8)),
        () => make('aww', norm(room(voices(1.6, 26, [730, 1090], [570, 840], (u) => 1.3 - 0.45 * u, 0.28)), 0.85)),
        () => make('ooh', norm(room(voices(1.9, 28, [380, 940], [300, 870], (u) => 0.95 + 0.4 * u, 0.22)), 0.85)),
        () => make('aah', norm(room(voices(1.7, 24, [700, 1150], [690, 1100], (u) => 1.2 - 0.25 * u, 0.3)), 0.8)),
        () => make('gasp', norm(room(voices(0.8, 22, [650, 1250], [700, 1100], (u) => 1.3 + 0.2 * u, 0.7)), 0.8)),
        () => {   // the murmur: many people talking low (short vowel blips), a 10 s loop crossfaded into itself
          const sec = 10.5, o = buf(sec), V = [[730, 1090], [530, 1840], [270, 2290], [570, 840], [300, 870], [660, 1720]];
          for (let k = 0; k < 18; k++) {
            const male = R() < 0.55, f0 = male ? rr(95, 135) : rr(175, 235); let t = rr(0, 1);
            while (t < sec - 0.3) {
              const d = rr(0.08, 0.26), L = Math.floor(d * SR), src = new Float32Array(L), v = V[Math.floor(R() * V.length)]; let ph = 0;
              for (let i = 0; i < L; i++) { const u = i / L; ph += f0 * (1 + 0.1 * Math.sin(u * 3)) / SR; if (ph >= 1) ph -= 1; src[i] = ((ph * 2 - 1) * 0.6 + (R() * 2 - 1) * 0.4) * Math.sin(Math.PI * u); }
              const tmp = new Float32Array(L); reson(src, v[0] * (male ? 1 : 1.15), 5, tmp, 1); reson(src, v[1] * (male ? 1 : 1.15), 8, tmp, 0.5);
              const s0 = Math.floor(t * SR), a = rr(0.3, 1); for (let i = 0; i < L && s0 + i < o.length; i++) o[s0 + i] += tmp[i] * a;
              t += d + (R() < 0.3 ? rr(0.3, 1.4) : rr(0.02, 0.12));
            }
          }
          const lp = new Float32Array(o.length); let y = 0; for (let i = 0; i < o.length; i++) { y += (o[i] - y) * 0.25; lp[i] = y; }
          const X = Math.floor(0.5 * SR), N = lp.length - X, loop = new Float32Array(N);
          for (let i = X; i < N; i++) loop[i] = lp[i];
          for (let i = 0; i < X; i++) loop[i] = lp[i] * (i / X) + lp[N + i] * (1 - i / X);
          make('murmur', norm(loop, 0.7));
        },
      ];
      const next = () => { const j = jobs.shift(); if (!j) { crowdDone = true; crowdReady(); return; } try { j(); } catch (e) { /* no crowd sound */ } setTimeout(next, 40); };
      setTimeout(next, 60);
    }
    function crowdReady() {
      if (!ctx || !crowdDone || crowdBedG) return;
      for (const k in crowdRaw) { const d = crowdRaw[k], b = ctx.createBuffer(1, d.length, 22050); b.getChannelData(0).set(d); crowdBufs[k] = b; }
      if (!crowdBufs.murmur) return;
      crowdG = ctx.createGain(); crowdG.gain.value = 1; crowdG.connect(master);
      crowdBedG = ctx.createGain(); crowdBedG.gain.value = 0; crowdBedG.connect(crowdG);
      const q = ctx.createBufferSource(); q.buffer = crowdBufs.murmur; q.loop = true; q.connect(crowdBedG); q.start(0, Math.random() * 8);
    }
    // a crowd clip: gain 0..1, lp: a low-pass in Hz (far away), rise: s to ramp up over (the "ooh" that follows the ball)
    function crowd(name, gain, lp, rise) {
      if (!ctx || !on || !crowdG || !crowdBufs[name] || !(gain > 0)) return null;
      const t = ctx.currentTime, q = ctx.createBufferSource(), g = ctx.createGain();
      q.buffer = crowdBufs[name]; q.playbackRate.value = 1 + (Math.random() * 2 - 1) * 0.04;
      if (rise) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + rise); } else g.gain.value = gain;
      let tail = g;
      if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; g.connect(f); tail = f; }
      q.connect(g); tail.connect(crowdG); q.start(t);
      return { stop: (s) => { const t1 = ctx.currentTime; g.gain.setTargetAtTime(0.0001, t1, s || 0.15); q.stop(t1 + (s || 0.15) * 6); } };
    }
    function crowdBed(gain, tau) { if (crowdBedG && ctx) crowdBedG.gain.setTargetAtTime(Math.max(0, gain), ctx.currentTime, tau || 0.4); }
    return { recs, ready, init, play, land, setWind, setOn, impact, renderInto, whooshStart, whooshSet, whooshStop, warm, crowd, crowdBed, crowdSynth, crowdBufs, whoosh: () => (wh ? { gain: wh.gain, speed: wh.speed, power: wh.power } : null) };
  })();

  /* =================== game state =================== */
  const G = {
    mode: 'boot', hole: null, ball: new E.Ball(), strokes: 0, lie: S.TEE, aim: 0, club: 0,
    round: null, def: null, scores: [], holeIdx: 0, time: 0, timer: 0, acc: 0, ff: false, map: false,
    shot: null, prevPos: null, evq: [], preview: null, previewDirty: true, swing: null, aimDrag: null,
    keys: {}, flash: null, menuAng: 0, paused: false, lastPutt: false,
    pendingShot: null, after: [], hold: false, camFrom: null, sinkT0: 0, ip: { x: 0, y: 0, z: 0 }, bd: { x: 0, y: 0, z: 0 }, ipAlpha: 1, camOrbit: null, bprev: { x: 0, y: 0, z: 0, ok: false }, flashAt: null,
    ballCap: 1.5, capFrom: 1.5, capTo: 1.5, capT: 1, ballScale: 1,
    manual: false,
    // round 6: the pending press (before it becomes a swing or an aim drag), the aim coast, the beam's clock, look mode, the
    // map / look pan and zoom, the address camera's yaw and hold, the last gesture decision (for tests)
    press: null, aimCoast: null, beamT: 99, look: null, view: { px: 0, pz: 0, zoom: 1 }, camYaw: null, camYawV: 0, camLock: false, camKey: '', gesture: null,
  };

  /* =================== perf readout =================== */
  // off by default (pause menu). Section timers only run while it is on, or while a test turns them on.
  const PERF_KEYS = ['computePreview', 'setupClub', 'takeShot', 'spawnDebris', 'addDivot', 'Snd.play', 'toast/HUD', 'updateAimVisuals', 'updateTracer', 'updateParticles', 'updateHUD', 'drawFX', 'render', 'crowd'];
  const PERF = { on: !!save.settings.perf, cur: {}, beg: {}, ring: [], ri: 0, fpsN: 0, fpsT: 0, fps: 0, shownT: 0, log: null };
  for (const k of PERF_KEYS) { PERF.cur[k] = 0; PERF.beg[k] = 0; }
  for (let i = 0; i < 720; i++) PERF.ring.push({ t: -1, ms: 0, mode: '', key: '', keyMs: 0 });
  function pBeg(k) { if (PERF.on) PERF.beg[k] = performance.now(); }
  function pEnd(k) { if (PERF.on) PERF.cur[k] += performance.now() - PERF.beg[k]; }
  function perfFrame(frameMs, now) {
    if (!PERF.on) return;
    let key = '', km = 0;
    for (let i = 0; i < PERF_KEYS.length; i++) { const v = PERF.cur[PERF_KEYS[i]]; if (v > km) { km = v; key = PERF_KEYS[i]; } }
    if (PERF.log) { const row = { mode: G.mode, ms: frameMs }; for (const k of PERF_KEYS) row[k] = PERF.cur[k]; PERF.log.push(row); }
    const r = PERF.ring[PERF.ri]; PERF.ri = (PERF.ri + 1) % PERF.ring.length;
    r.t = now; r.ms = frameMs; r.mode = G.mode; r.key = key; r.keyMs = km;
    for (let i = 0; i < PERF_KEYS.length; i++) PERF.cur[PERF_KEYS[i]] = 0;
    PERF.fpsN++; PERF.fpsT += frameMs;
    if (PERF.fpsT >= 1000) { PERF.fps = PERF.fpsN * 1000 / PERF.fpsT; PERF.fpsN = 0; PERF.fpsT = 0; }
    if (now - PERF.shownT > 250) { PERF.shownT = now; showPerf(now); }
  }
  function showPerf(now) {
    let w = null;
    for (let i = 0; i < PERF.ring.length; i++) { const r = PERF.ring[i]; if (r.t >= 0 && now - r.t <= 5000 && (!w || r.ms > w.ms)) w = r; }
    $('perf').textContent = Math.round(PERF.fps) + ' fps' + (w ? ' · worst ' + Math.round(w.ms) + ' ms · ' + w.mode + (w.key ? ' · ' + w.key + ' ' + w.keyMs.toFixed(1) + ' ms' : '') : '') + (CR.size ? ' · crowd ' + CR.drawN + CR.autoMsg : '');   // round 17
  }
  function setPerf(on) { PERF.on = on; $('perf').hidden = !on; for (const r of PERF.ring) r.t = -1; PERF.fpsN = 0; PERF.fpsT = 0; sizeInfoDirty(); }
  // round 6: the size readout (Pause -> Perf): display mode, window, #app, screen, visual viewport, safe-area insets, pixel ratios
  function sizeInfo() {
    const px = (v) => Math.round(parseFloat(v) || 0), ps = getComputedStyle($('safeProbe')), vv = window.visualViewport;
    const standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
    return { mode: standalone ? 'standalone' : 'browser', inner: [innerWidth, innerHeight], app: [app.clientWidth, app.clientHeight], screen: [screen.width, screen.height],
      vv: vv ? [Math.round(vv.width), Math.round(vv.height)] : null, safe: { top: px(ps.paddingTop), right: px(ps.paddingRight), bottom: px(ps.paddingBottom), left: px(ps.paddingLeft) },
      dpr: window.devicePixelRatio || 1, gl: renderer.getPixelRatio(), size: [VW, VH], canvas: [glc.width, glc.height] };
  }
  // the bottom safe-area inset (CSS px), read from #safeProbe once per size change
  let sbKey = '', sbVal = 0;
  function safeBottom() { const k = VW + 'x' + VH; if (k !== sbKey) { sbKey = k; sbVal = parseFloat(getComputedStyle($('safeProbe')).paddingBottom) || 0; } return sbVal; }
  function sizeInfoDirty() {
    const el = $('sizeInfo'); if (!el) return;
    el.hidden = !save.settings.perf; if (el.hidden) return;
    const s = sizeInfo();
    el.textContent = 'display  ' + s.mode + '\nwindow   ' + s.inner.join(' × ') + '\n#app     ' + s.app.join(' × ') + '\nscreen   ' + s.screen.join(' × ') +
      '\nvisual   ' + (s.vv ? s.vv.join(' × ') : '—') + '\nsafe     top ' + s.safe.top + ' · right ' + s.safe.right + ' · bottom ' + s.safe.bottom + ' · left ' + s.safe.left +
      '\npixels   device ' + s.dpr + ' · renderer ' + s.gl + ' · canvas ' + s.canvas.join(' × ');
  }
  const cam = { pos: new V3(0, 30, -60), look: new V3(0, 0, 100), tPos: new V3(), tLook: new V3(), k: 4, vel: new V3(), lvel: new V3(),
    fov: 52, tFov: 52, fovV: 0 };   // vertical fov (deg), sprung like the position (round 5: no lens shift)

  function distToPin() { return Math.hypot(G.hole.pin.x - G.ball.x, G.hole.pin.z - G.ball.z); }
  // round 16.2: what this putt plays like (E.puttPlays: the rise or fall to the hole and the fringe on the line, in roll-card units),
  // worked out once per ball position; null off the green and fringe
  let playsMemo = null;
  function puttPlays() {
    const b = G.ball, h = G.hole; if (!h || !b) return null;
    const lie = h.surface(b.x, b.z); if (lie !== S.GREEN && lie !== S.FRINGE) return null;
    if (playsMemo && playsMemo.h === h && playsMemo.x === b.x && playsMemo.z === b.z) return playsMemo.r;
    const r = E.puttPlays(h, b.x, b.z, h.pin.x, h.pin.z);
    playsMemo = { h, x: b.x, z: b.z, r }; return r;
  }
  // round 25: the green read by eye, in words: "Flat", "Slight uphill", "Downhill", "Steep downhill", plus "· fringe" when the
  // line crosses more than read.offMin m off the green (fringe, collar, any grass that isn't green; a ball already on the fringe gets no
  // suffix, the card says Fringe). Short so it fits the lie card (and #lieDet ellipsises). Memoised per ball position like puttPlays
  let readMemo = null;
  function puttReadWords() {
    const b = G.ball, h = G.hole; if (!h || !b) return '';
    const lie = h.surface(b.x, b.z); if (lie !== S.GREEN && lie !== S.FRINGE) return '';
    if (readMemo && readMemo.h === h && readMemo.x === b.x && readMemo.z === b.z) return readMemo.w;
    const r = E.puttRead(h, b.x, b.z, h.pin.x, h.pin.z), R = FEEL.puttFeel.read, a = Math.abs(r.slope), dir = r.slope > 0 ? 'uphill' : 'downhill';
    let w = a < R.flat ? 'Flat' : a < R.slight ? 'Slight ' + dir : a < R.steep ? dir[0].toUpperCase() + dir.slice(1) : 'Steep ' + dir;
    if (lie === S.GREEN && r.off > R.offMin) w += ' · fringe';
    readMemo = { h, x: b.x, z: b.z, w }; return w;
  }
  // the rise to the hole for the cards: whole inches (metric: cm), with an arrow; '' when under half an inch
  function fmtRise(m) {
    const a = Math.abs(m); if (a < 0.0127) return '';
    const t = yd() ? Math.round(a / 0.0254) + ' in' : Math.round(a * 100) + ' cm';
    return (m > 0 ? '↑' : '↓') + t;
  }
  function lieMul(c, lie) {
    const kp = E.lieKeep(c, lie).ls;   // round 15: the wedge's grind and bounce
    if (lie === S.SAND && c.sand) return 0.88 * kp;
    return E.SP[lie].ls * (c.id === 'DR' && lie !== S.TEE ? 0.9 : 1) * kp;
  }
  function effCarry(c) { return c.fullCarry * lieMul(c, G.lie); }
  function isPutter() { return E.CLUBS[G.club].putter; }
  // round 6 putting: flat roll (m) for a pull p (share of swingLen, to the 1.12 cap); and the pull for a flat roll
  function puttRoll(p) { const q = clamp(p, 0, 1.12); return FEEL.putt.dMax * q * q; }
  function puttPull(d) { return Math.sqrt(Math.max(0, d) / FEEL.putt.dMax); }
  // whole feet (metric: 0.1 m) for putt distances in the round 6 cards, toast and label
  function fmtFt(m) { return yd() ? Math.round(m * 3.2808) + ' ft' : (m < 10 ? m.toFixed(1) : Math.round(m)) + ' m'; }
  // clubhead speed from launch ball speed (round 6 flight strip): smash factor by club class
  function smashFor(c) { const S2 = FEEL.stats.smash, id = c.id; return id === 'DR' ? S2.driver : /^\dW$/.test(id) ? S2.wood : /^\dH$/.test(id) ? S2.hybrid : /^\dI$/.test(id) ? S2.iron : S2.wedge; }   // PW GW SW LW: wedges

  function autoClub() {
    const dist = distToPin();
    if (G.lie === S.GREEN || (G.lie === S.FRINGE && dist < 16) || (G.lie !== S.SAND && G.lie !== S.ROUGH && dist < 5)) return PT;
    const n = E.CLUBS.length - 1;
    let longest = -1;   // round 14: empty slots are skipped
    for (let i = n - 1; i >= 0; i--) {
      if (E.CLUBS[i].empty) continue;
      if (i === 0 && G.lie !== S.TEE) { if (longest < 0) longest = i; continue; }
      longest = i;
      if (effCarry(E.CLUBS[i]) >= dist * 0.96) return i;
    }
    if (G.lie === S.TEE && !E.CLUBS[0].empty) return 0;
    for (let i = 1; i < n; i++) if (!E.CLUBS[i].empty) return i;
    return longest >= 0 ? longest : PT;
  }
  // round 20: the rule lives in the engine (E.autoAim): the putter and any club that reaches aim at the flag; out of reach, a lay-up
  // down the line of play, turned off a tree (round 13.1)
  function autoAim() {
    const b = G.ball, c = E.CLUBS[G.club];
    G.aim = E.autoAim(G.hole, b.x, b.y, b.z, c, G.lie, c.putter ? 0 : effCarry(c), FEEL.clearAim.maxDeg).aim;
  }

  /* =================== rounds =================== */
  function todayStr() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  // round 8: the tour is E.TOUR (ten of the events, by their old ids, so old results still count). An event opens once the one before
  // it, or any later one in an old save, has been passed; Augusta is open from the start
  // round 11: every real course is one 18-hole event, open from the start, outside the unlock chain (as Augusta was)
  const TOUR = E.TOUR, realEv = (i) => E.isReal(E.EVENTS[i].course);
  const CHAIN = TOUR.filter((i) => !realEv(i));   // the six-hole events, unlocked one after another
  const evNo = (i) => TOUR.indexOf(i) + 1;   // 0: an event the tour no longer lists
  function eventUnlocked(i) {
    const k = CHAIN.indexOf(i); if (k <= 0 || realEv(i)) return true;
    for (const e in save.events) if (!realEv(+e) && +e >= CHAIN[k - 1] && save.events[e].passed) return true;
    return false;
  }
  function highestUnlocked() { let k = 0; for (const i of CHAIN) if (eventUnlocked(i)) k = i; return k; }
  function nextEvent(i) { return CHAIN.find((e) => e > i); }
  function totalStars() { let s = 0; for (const i of TOUR) s += (save.events[i] && save.events[i].stars) || 0; return s; }

  function defFor(kind, idx) {
    if (kind === 'tour') { const ev = E.EVENTS[idx]; return { kind, idx, seed: 'tour-' + idx, tier: ev.tier, course: ev.course }; }
    if (kind === 'daily') { const d = todayStr(), h = E.hashStr('daily' + d); return { kind, date: d, seed: 'daily-' + d, tier: 2.5 + (h % 60) / 10, course: h % 4 }; }
    const hu = highestUnlocked();
    const seed = 'quick-' + Date.now() + '-' + Math.floor(Math.random() * 1e6);
    return { kind: 'quick', seed, tier: Math.min(9, 1.6 + hu * 0.36), course: Math.floor(Math.random() * Math.min(4, Math.floor(hu / 6) + 1)) };
  }
  function roundTitle(def) {
    if (def.kind === 'tour') return (evNo(def.idx) ? 'Event ' + evNo(def.idx) + ' · ' : '') + E.EVENTS[def.idx].name;
    if (def.kind === 'daily') return 'Daily Round · ' + def.date + ' · ' + E.COURSES[def.course].name;
    if (def.kind === 'career') { const St = CAR.STOPS[def.stop]; return St.event + (def.playoff ? ' · Playoff' : St.rounds > 1 ? ' · Round ' + (def.r + 1) : ''); }
    if (def.kind === 'range') return 'Driving Range';   // career round: the driving range
    return 'Quick Play · ' + E.COURSES[def.course].name + (def.nine ? (def.nine === 'back' ? ' · Back 9' : ' · Front 9') : '');
  }

  // round 11: a real course's file loads the first time it's played (the service worker then keeps it for offline play).
  // build.py gives each file a versioned address in window.COURSE_FILES
  const courseLoads = {};
  function loadCourse(idx) {
    const C = E.COURSES[idx];
    if (E.realReady(idx) || !C.file) return Promise.resolve(E.realReady(idx));
    if (courseLoads[C.key]) return courseLoads[C.key];
    const url = (window.COURSE_FILES && window.COURSE_FILES[C.key]) || C.file;
    return (courseLoads[C.key] = new Promise((res) => {
      const sc = document.createElement('script'); sc.src = url; sc.async = true;
      sc.onload = () => res(E.realReady(idx));
      sc.onerror = () => { delete courseLoads[C.key]; sc.remove(); res(false); };
      document.head.appendChild(sc);
    }));
  }
  // round 18: a real course's scenery file (scenery/<key>.js), loaded with the course the first time it's played. Without it (offline,
  // or it failed) the course plays as before
  const sceneryLoads = {};
  // round 19: the 12 s give-up starts once the course's own file is in (`after`): both download together, and on a slow phone
  // connection the 2 MB course file used to run the scenery's clock out, so hole 1 was drawn without it (the old made-up hills)
  // and the holes after it with it
  function loadScenery(key, after) {
    if ((window.CourseScenery && window.CourseScenery[key]) || !window.SCENERY_FILES || !window.SCENERY_FILES[key]) return Promise.resolve(true);
    if (sceneryLoads[key]) return sceneryLoads[key];
    return (sceneryLoads[key] = new Promise((res) => {
      const sc = document.createElement('script'); sc.src = window.SCENERY_FILES[key]; sc.async = true; let done = false;
      const fin = (ok) => { if (done) return; done = true; if (!ok) sc.remove(); res(ok); };
      sc.onload = () => fin(true); sc.onerror = () => fin(false); (after || Promise.resolve()).then(() => setTimeout(() => fin(false), 12000));
      document.head.appendChild(sc);
    }));
  }
  function startRound(def, scores) {
    Snd.init();
    { const C = E.COURSES[def.course];
      if (C && C.real && window.SCENERY_FILES && window.SCENERY_FILES[C.key] && !(window.CourseScenery && window.CourseScenery[C.key]) && !sceneryLoads[C.key + ':done']) {
        if (G.loadingCourse) return;
        G.loadingCourse = true; const ld = $('loading'); ld.textContent = 'LOADING ' + C.name.toUpperCase() + '…'; ld.hidden = false;
        const courseP = C.file ? loadCourse(def.course) : Promise.resolve(true);
        Promise.all([loadScenery(C.key, courseP), courseP]).then(() => { sceneryLoads[C.key + ':done'] = true; G.loadingCourse = false; ld.hidden = true; startRound(def, scores); });
        return;
      } }
    if (E.isReal(def.course) && !E.realReady(def.course)) {
      const C = E.COURSES[def.course];
      if (!C.file) { alert(C.name + ' has not finished downloading. Open the game once while online, then try again.'); return; }   // round 8: Augusta's data file didn't arrive
      if (G.loadingCourse) return;
      G.loadingCourse = true; const ld = $('loading'); ld.textContent = 'LOADING ' + C.name.toUpperCase() + '…'; ld.hidden = false;
      loadCourse(def.course).then((ok) => {
        G.loadingCourse = false; ld.hidden = true;
        if (ok) startRound(def, scores); else alert(C.name + ' needs a connection the first time you play it. Try again once you are online.');
      });
      return;
    }
    G.def = def;
    G.flyPending = !(scores && scores.length) && save.settings.flyover !== false;   // round 18: the course flyover before a new round's first hole
    G.round = subsetRound(E.makeRound(def.seed, def.tier, def.course), def);   // career round: a nine, or a playoff's one hole
    G.scores = scores ? scores.slice() : [];
    G.bonus = scores && save.round && save.round.bonus ? save.round.bonus.slice() : [];
    G.noPayHole = scores && save.round && save.round.paidHole === scores.length ? scores.length : -1;
    G.marks = null;
    if (def.kind === 'career' && !def.playoff) {   // career round: the field plays these holes' pars; the long drive and closest-to-the-pin holes
      const ev = save.career.ev, pars = G.round.holes.map((h) => h.par);
      if (ev && ev.stop === def.stop && !ev.pars && CAR.STOPS[def.stop].level !== 'masters') ev.pars = pars;
      G.marks = CAR.marks(pars);
    }
    // round 14: a resumed round plays the clubs it started with; a new one takes a snapshot of the bag
    const eqSnap = scores && save.round && save.round.eq && save.round.eq.inv ? save.round.eq : B.snapshot(save.eq);
    save.round = { def, scores: G.scores.slice(), eq: eqSnap, bonus: G.bonus.slice() }; persist();
    applyBag(eqSnap);
    hideScreens();
    if (G.scores.length >= G.round.holes.length) { if (!G.hole) { G.hole = E.buildHole(G.round.holes[0]); buildWorld(G.hole); } finishRound(); return; }
    startHole(G.scores.length);
  }

  function startHole(i) {
    G.introTok = null; if (CUT.on) cutEnd('abort');   // career round: a new hole ends any cutscene (its done is then a no-op)
    G.holeIdx = i;
    const cfg = G.round.holes[i];
    G.hole = E.buildHole(cfg);
    buildWorld(G.hole);
    G.ball.place(G.hole, 0, 0.6);
    paintNear(0, 0.6);
    G.ball.path = [];
    G.strokes = 0; G.lie = S.TEE; G.map = false; G.lastPutt = null;
    resetClub(); G.pendingShot = null; G.after.length = 0; G.hold = false; G.camFrom = null; G.camGlide = null; G.bprev.ok = false; G.sinkS = null;
    addrReset();
    G.club = autoClub(); autoAim();
    lieDecal(null);
    G.previewDirty = true;
    tracer.begin(); tracer.end();
    G.mode = 'intro'; G.timer = 0; G.introP = null; introFade(0);
    const h = G.hole;
    cam.pos.set(h.pin.x, h.pin.y + 30, h.pin.z + 40); cam.look.set(h.pin.x, h.pin.y, h.pin.z); cam.vel.set(0, 0, 0); cam.lvel.set(0, 0, 0); G.camOrbit = null; G.backMove = null;
    showHUD(true);
    Snd.setWind(h.wind.speed); Snd.warm();
    G.fromFly = false;
    if (G.flyPending && i === 0 && flyStart(h)) G.flyPending = false;   // round 18: the banner waits for the flyover's end
    else { G.flyPending = false; if (!introCut(i)) showBanner('HOLE ' + holeNo(i), 'PAR ' + h.par + ' · ' + fmtD(h.len).toUpperCase(), '', 2600); }
    crowdHoleStart();   // round 17
    updateHUD(true);
  }

  /* =================== shots =================== */
  // round 12: shot callouts. One pool of lines per outcome; add a line to a pool, or a pool with its rule in shotCalls /
  // endCalls (thresholds in FEEL.callout). A line is never shown twice in a row (across every pool). Later rounds (crowds)
  // can read the outcome kinds from G.shot.calls.
  const CALLOUTS = {
    pure: ['Flushed it', "You're an absolute stick piece", 'Pure', 'Slotted', 'Striped it', 'Piped', 'Nutted it', 'Laced it', 'Butter'],
    slice: ['Stay on the planet', 'Banana ball', 'Hello, parking lot', 'Out of the area code'],
    hook: ['Stay on the planet', 'You hooked it', 'Shut the face', 'Turned it over. A lot.'],
    fat: ['Chunked it', 'Laid the sod over it'],
    thin: ['Skulled it', 'Worm burner'],
    longDrive: ['Mashed', 'Sent it', "That's a cart ride"],
    yank: ['Yanked it', 'Snap hook', 'Duck hook'],   // round 15 (Taylor): only a snap hook, right to left way too far (FEEL.callout.yankDev)
    tree: ['Timber', "Tree'd it", 'Found the lumber', 'Knock on wood'],   // round 15: the ball hit a tree (said in flight)
    dribble: ['Dribbler', 'Barely moved it', 'Did that count?', 'Swing harder'],   // round 15: a full swing that barely went anywhere
    backwards: ['Wrong way', 'Went backwards', 'Reverse gear', 'Other way, champ'],   // round 15: finished behind where it started
    wild: ["That's a cart ride"],   // round 13.1 (Taylor): also for really errant shots (FEEL.callout.wildM / wildFrac, or out of bounds)
    stuck: ['Dotted', 'Stuck it', 'Kick-in range'],
    longPutt: ['Hammer hands', 'Easy, big dog', 'Bring a lunch'],
    shortPutt: ['Never up, never in', 'Hit it, Alice'],
    holed: ['Drained', 'Wet', 'Cash', 'Bottom of the cup'],
  };
  let calloutLast = '';
  function callout(kind) {
    const pool = CALLOUTS[kind];
    if (!pool || !pool.length) return '';
    const opts = pool.length > 1 ? pool.filter(l => l !== calloutLast) : pool;
    const line = opts[Math.floor(Math.random() * opts.length)];
    calloutLast = line;
    if (G.shot) (G.shot.calls || (G.shot.calls = [])).push(kind);
    return line.toUpperCase();
  }

  function gauss() { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); }

  // pathF: finger drift / swingLen at the line (for PURE); without it (a direct call) it is recovered from rawDev
  // round 14: the putter's share of a stroke's aim error. puttDevMul from the catalog (1 = the old putter); on a poor stroke a high-MOI
  // head twists less and a low one more, and a torque-free head (L.A.B., Spider ZT) keeps its face square: its face share of the
  // error (80%) is cut to 0.65 (SPEC.md 7.3)
  function puttAimK(club, dev) {
    let k = club.puttDevMul != null ? club.puttDevMul : 1;
    const bad = clamp((Math.abs(dev) - 0.15) / 0.35, 0, 1);
    k *= 1 + bad * (club.moi === 'high' ? -0.06 : club.moi === 'low' ? 0.08 : 0);
    if (club.torqueFree) k *= 1 - bad * 0.8 * (club.fitted ? 0.35 : 0.15);   // round 15: L.A.B.'s face share cut is 0.65 fitted, 0.85 unfitted (SPEC.md 7.3)
    return k;
  }
  function takeShot(power, rawDev, tempoMul, pathF, over, shapeIn, loadK) {
    const shapeS = shapeIn || 0;   // round 22: the slant's draw (+) or fade (-)
    pBeg('takeShot');
    const club = E.CLUBS[G.club], b = G.ball;
    if (club.putter) tempoMul = 1;   // round 6: no tempo penalty on putts (the flick angle still pushes and pulls)
    let dev = rawDev;
    const tags = [];
    // round 13.1: full swings stop at 100% power; the overswing (the pull past full, or a direct call's power past 1) still exaggerates the swipe
    const ov = Math.min(FEEL.over.max, Math.max(0, (over != null ? over : Math.max(0, power - 1)) - FEEL.over.dead));
    if (!club.putter) power = Math.min(power, 1);
    if (ov > 0) { dev = dev * (1 + ov * FEEL.over.gain) + clamp(gauss(), -2, 2) * ov * FEEL.over.rnd; tags.push('OVERSWING'); }
    const thumbDev = dev;   // round 22 (F-017): the label comes from the thumb (swipe, overswing), never the lie's scatter
    if (tempoMul < 0.96) tags.push('SLOW TEMPO');
    const ld = E.SP[G.lie].ld * (club.sand && G.lie === S.SAND ? 0.5 : 1) * E.lieKeep(club, G.lie).ld;   // round 15: the sole's contact from this lie
    if (!club.putter && ld) dev += gauss() * ld;
    let perfect = false;
    const fAbs = pathF != null ? Math.abs(pathF) : (rawDev ? Math.abs(rawDev) * FEEL.path.span + FEEL.path.dead : 0);
    // round 12.2: a full swing's PURE also needs FEEL.callout.purePow (90%) of power; putts as before
    if (fAbs <= FEEL.path.pure && ov <= 0 && (club.putter || power / (loadK || 1) >= FEEL.callout.purePow) && tempoMul >= 0.96 && Math.abs(dev) < 0.12) { dev *= 0.3; perfect = true; }
    G.prevPos = { x: b.x, z: b.z, lie: G.lie };
    if (CV.ci !== G.club) setupClub(G.club);
    CV.shot = { x: b.x, y: b.y, z: b.z, yaw: G.aim, off: clubBack() };
    if (CV.phase !== 'follow') setFollow(power);
    const shotLie = G.lie, after = G.after; after.length = 0;
    save.shots = (save.shots || 0) + 1;
    G.strokes++;
    lieDecal(null);   // the lie decal goes as soon as the ball moves
    G.shot = { club: club.id, putt: !!club.putter, sx: b.x, sy: b.y, sz: b.z, aim: G.aim, lie: G.lie, power, dev, tempo: tempoMul, landed: false, carry: 0, calls: [] };
    // the swing's back and through angles for the flight strip (fire() leaves them; a direct call has none)
    const sw = G.swingStats; G.swingStats = null;
    G.shot.log = shotLogStart(club, power, rawDev, dev, tempoMul, ov, shotLie); G.logIn = null;
    if (club.putter) {
      // round 6: one curve, the same for every putt length; E.puttSpeed gives the speed for this green's stimp
      let target = puttRoll(power);
      // round 15: an off-centre (poorly swiped) stroke loses a little pace, less with a high-MOI head, a steadier shaft or grip
      // (the putter's speedNoiseMul; the House putter has none and keeps the old behaviour)
      if (club.speedNoiseMul != null) { const bad = clamp((Math.abs(dev) - 0.15) / 0.35, 0, 1); target *= 1 - bad * 0.07 * clamp(club.speedNoiseMul - 0.8, 0, 0.3) / 0.2 * (1 + (club.puttLaunch || 0) * 0.08); }
      // round 16.2: paced for the surfaces this line really crosses (a fringe putt no longer dies ~25% short of its roll card)
      const pAim = G.aim + dev * 1.7 * Math.PI / 180 * puttAimK(club, dev), sp = E.puttSpeedLine(G.hole, b.x, b.z, pAim, target);
      G.shot.stats = { putt: true, roll: target, through: sw ? sw.phi : null };
      G.lastPutt = target;
      if (G.shot.log) { const pl = puttPlays(); if (pl) { G.shot.log.plays = +pl.plays.toFixed(2); G.shot.log.rise = +pl.rise.toFixed(3); } G.shot.log.roll = +target.toFixed(2); }
      b.putt(G.hole, sp, pAim);
      pBeg('Snd.play'); Snd.impact('putt', shotLie, clamp(sp / FEEL.sound.putt.vFull, 0, 1)); pEnd('Snd.play');   // louder the harder it is struck
      G.shot.label = Math.abs(dev) > 0.3 ? (dev < 0 ? 'PUSHED' : 'PULLED') : '';
    } else {
      const sp = E.shotParams(club, power * E.tempoKeep(club, tempoMul), dev, G.lie, null, shapeS);   // round 22: + the slant's shape   // round 14: the club's mishitKeep softens a slow tempo
      b.launch(sp.speed, sp.launch, G.aim + sp.aimOff, sp.spin, sp.side);
      if (G.shot.log) G.shot.log.launch = { mps: +sp.speed.toFixed(2), deg: +sp.launch.toFixed(2), rpm: Math.round(sp.spin), side: Math.round(sp.side), startDeg: +(-sp.aimOff * 180 / Math.PI).toFixed(2) };   // + = starts right of the aim
      // round 6 flight strip: clubhead mph = launch ball speed / smash
      G.shot.stats = { putt: false, ball: sp.speed, speed: sp.speed * 2.23694 / smashFor(club), power: power * 100, over: ov > 0, back: sw ? sw.beta : null, through: sw ? sw.phi : null, slow: tempoMul < 0.96 };
      const pw = clamp(power, 0.1, 1.12);
      pBeg('Snd.play'); Snd.impact(flexClass(G.club), shotLie, clamp(sp.speed / 65, 0.2, 1), Math.min(pw, 1)); pEnd('Snd.play');
      // round 8: the debris and the divot come on the next two frames (from where the ball was)
      const x0 = b.x, y0 = b.y - E.BALL_R, z0 = b.z, aim = G.aim, pd = Math.min(pw, 1), dig = G.club >= 3 && (shotLie === S.FAIRWAY || shotLie === S.ROUGH || shotLie === S.TEE || shotLie === S.FRINGE);
      after.push(() => { pBeg('spawnDebris'); spawnDebris(shotLie, club, x0, y0, z0, Math.sin(aim), Math.cos(aim), pd); pEnd('spawnDebris'); });
      after.push(() => { pBeg('addDivot'); if (dig) addDivot(x0, z0, aim, pd, shotLie); pEnd('addDivot'); });
      let shape = '';
      // round 22: from the thumb only (F-017). A slant you swiped says DRAW / FADE; a gap between the backswing and the flick says
      // PULLED / PUSHED, or SLICE / HOOK when it is big; the lie's scatter never names the shot
      const ad = Math.abs(thumbDev), SL = FEEL.slant;
      // (review: on the long clubs a gap curves more than it starts off line, so it says PULL FADE / PUSH DRAW; on the wedges PULLED / PUSHED)
      const shaped = Math.abs(shapeS) >= SL.labelMin, lean = shapeS > 0 ? 'DRAW' : 'FADE';
      if (perfect) { shape = 'PURE'; if (shaped) tags.unshift(lean); }   // a pure strike you shaped: PURE · DRAW (keeps the pure applause and bonus)
      else if (ad > 0.42) shape = thumbDev > 0 ? 'SLICE' : 'HOOK';
      else if (shaped) shape = lean;
      else if (ad >= 0.12) shape = club.loft >= 30 ? (thumbDev > 0 ? 'PULLED' : 'PUSHED') : (thumbDev > 0 ? 'PULL FADE' : 'PUSH DRAW');
      else shape = 'STRAIGHT';
      G.shot.shapeS = shapeS;
      G.shot.label = [shape].concat(tags).join(' · ');
      G.shot.shape = shape;
      G.shot.reach = effCarry(club);   // round 12: the club's full carry from this lie, for the chunked / skulled rule
      // round 12: the contact callout (pure, slice, hook, then a heavy slow-tempo strike)
      const CO = FEEL.callout, clean = shape === 'PURE' && power / (loadK || 1) >= CO.purePow && fAbs <= CO.purePath;   // round 12.2: pure lines only on a clean full swing
      const kind = clean ? 'pure' : shape === 'HOOK' && -thumbDev >= CO.yankDev ? 'yank' : shape === 'SLICE' ? 'slice' : shape === 'HOOK' ? 'hook' : '';
      if (kind) { const line = callout(kind); G.shot.callLine = line; G.shot.callLabel = (line === shape ? [line] : [line, shape]).concat(tags).join(' · '); }
    }
    G.flash = null;
    G.flashAt = null;
    // the ball moves on the contact frame by exactly the time since contact (one step now, the rest interpolated); the flight
    // update adds this frame's sdt, so it is taken back off here. A direct call (no club contact this frame) steps once
    const since = CV.hitSince; CV.hitSince = null; G.cupEntry = false; G.sinkS = null;
    G.mode = 'flight'; G.acc = since != null && G.sdt != null ? E.DT + since - G.sdt : E.DT; G.map = false;
    G.trEnd = null; G.trAim = null;
    G.ip.x = b.x; G.ip.y = b.y; G.ip.z = b.z;          // interpolation starts from the ball at rest
    tracer.begin(); tracer.end();
    G.camFrom = { pos: cam.tPos.clone(), look: cam.tLook.clone(), fov: cam.tFov, t: 0 }; G.backMove = null; G.camOrbit = null;   // round 20: a swing during the move back ends it
    crowdContact();   // round 17
    // the cards stay as they were in the swing until their turn (G.hold), then the popup after one frame's rest
    G.hold = true;
    after.push(() => { G.hold = false; pBeg('toast/HUD'); fillStats(); updateHUD(true); pEnd('toast/HUD'); }, null,
      () => { pBeg('toast/HUD'); showToast(G.shot.callLabel || G.shot.label, '', G.shot.callLabel ? 1700 : 1400, G.shot.putt ? '' : 'low', G.shot.shape === 'PURE' ? 'pure' : ''); pEnd('toast/HUD'); });
    pEnd('takeShot');
  }

  // round 8: what follows contact, one job a frame from the next frame on; all of it at once if the shot is over first
  function stepAfter() { if (G.after.length) { const f = G.after.shift(); if (f) f(); } }
  function flushAfter() { while (G.after.length) stepAfter(); }

  function handleEvents() {
    const q = G.evq;
    for (let i = 0; i < q.length; i++) {
      const e = q[i];
      crowdEvent(e);   // round 17
      if (e.type === 'bounce') {
        const L = FEEL.land, b = G.ball, amt = clamp(e.impact / L.full, 0, 1);
        if (e.impact > 1.6) Snd.land(e.surf, amt);
        if (e.impact > L.puffMin && e.surf !== S.SAND && e.surf !== S.WATER) spawnPuff(e.surf, b.x, b.z, b.vx, b.vz, amt);
        if (e.surf === S.GREEN && e.impact > L.markMin && !G.shot.marked) { G.shot.marked = true; addBallMark(b.x, b.z, b.vx, b.vz, amt); }
        // round 16.2: a hard landing on the fairway or tee leaves a faint scuff (a lighter mark than a green's pitch mark)
        if ((e.surf === S.FAIRWAY || e.surf === S.TEE) && e.impact > L.scuffMin && !G.shot.marked) { G.shot.marked = true; addBallMark(b.x, b.z, b.vx, b.vz, amt * 0.5, true); }
        // round 16.2: sand: spray, cloud and crater; the ball will sit down in it (sandLie), deeper the harder it came in
        if (e.surf === S.SAND) { const a = clamp(e.impact / FEEL.sandLie.full, 0, 1); if (!G.shot.sandHit) { spawnSand(b.x, b.z, b.vx, b.vz, a); addCrater(b.x, b.z, b.vx, b.vz, a); } G.shot.sandHit = Math.max(G.shot.sandHit || 0, e.impact); }
      }
      else if (e.type === 'land') { G.shot.landed = true; G.shot.carry = G.ball.carry; G.shot.landSurf = e.surf; geeseAlarm(G.ball.x, G.ball.z, 26); }
      else if (e.type === 'tree') {   // one sound per hit, at most one per treeGap s
        const SD = FEEL.sound;
        if (!G.shot.tree && !G.shot.putt) showToast(callout('tree'), '', 1500, 'low');   // round 15: the result wins over the swing line
        G.shot.tree = true;
        if (G.treeSndT == null || G.time - G.treeSndT >= SD.treeGap) { G.treeSndT = G.time; Snd.play(e.hard ? 'trunk' : 'canopy', clamp((e.vin || SD.treeVRef) / SD.treeVRef, 0, 1)); G.treeSnds = (G.treeSnds || 0) + 1; }
      }
      else if (e.type === 'lip') { Snd.play('lip'); if (e.sev > 0.35) showToast('LIP OUT', '', 1200); }
      else if (e.type === 'hang') G.shot.hang = { drop: e.drop, T: e.T };   // round 20: it stopped hanging over the lip (engine LIP)
      else if (e.type === 'water') Snd.play('water');
      else if (e.type === 'holed') { G.sinkT0 = G.time; if (!G.sinkS) startSink(); }   // a dunk from the air; cup and rattle sounds come from the drop itself
    }
    q.length = 0;
  }

  function shotEnded() {
    const b = G.ball, h = G.hole, shot = G.shot;
    flushAfter();
    G.trEnd = G.time;
    shotLogEnd(shot, b, h);
    if (isRange()) { rangeShotEnded(); return; }   // career round: the driving range (no score, the ball goes back to the tee)
    if (b.state === 'holed') { holeOut(); return; }
    if (b.state === 'water') {
      G.strokes++;
      const d = E.findDrop(h, b);
      G.pending = { x: d.x, z: d.z };
      lieDecal(null);
      showToast('WATER', 'Penalty stroke · drop at the hazard', 1700);
      crowdShotEnd(S.WATER); Bub.shotEnd(S.WATER);   // round 17
      G.mode = 'settle'; G.timer = 1.6; return;
    }
    const lie = h.surface(b.x, b.z);
    if (lie === S.OB) {
      G.strokes++;
      G.pending = { x: shot.sx, z: shot.sz };
      lieDecal(null);
      // round 13.1: a full shot out of bounds gets the cart-ride line, with the rule under it
      if (!shot.putt && shot.calls.indexOf('yank') < 0) showToast(callout('wild'), 'Out of bounds · penalty stroke · replay from the last spot', 2000);
      else showToast('OUT OF BOUNDS', 'Penalty stroke · replay from the last spot', 1800);
      Snd.play('sad');
      crowdShotEnd(lie); Bub.shotEnd(lie);   // round 17
      G.mode = 'settle'; G.timer = 1.7; return;
    }
    G.pending = null;
    // round 19: a ball that stopped inside a building (the engine has no walls) gets a free drop just outside it, no nearer the hole
    { const rs = E.reliefSpot && E.reliefSpot(h, b.x, b.z);
      if (rs) { G.pending = { x: rs.x, z: rs.z }; lieDecal(null); showToast('FREE DROP', 'Clear of the building · no penalty', 1700); crowdShotEnd(lie); Bub.shotEnd(lie); G.mode = 'settle'; G.timer = 1.4; return; } }
    lieDecal(b.x, b.z);
    const total = Math.hypot(b.x - shot.sx, b.z - shot.sz);
    careerShotBonus(shot, b, h, lie, total);   // career round
    if (shot.putt) {
      // round 6: how far long or short it finished, along the line from where it started to the cup
      const ux = h.pin.x - shot.sx, uz = h.pin.z - shot.sz, D = Math.hypot(ux, uz) || 1, diff = ((b.x - shot.sx) * ux + (b.z - shot.sz) * uz) / D - D;
      shot.miss = diff;
      const C = FEEL.callout, miss = fmtFt(Math.abs(diff)) + (diff >= 0 ? ' long' : ' short');
      // round 12: way past the hole, or well short of it
      const kind = diff >= C.longM && diff >= C.longFrac * D ? 'longPutt' : -diff >= C.shortM && -diff >= C.shortFrac * D ? 'shortPutt' : '';
      if (kind) showToast(callout(kind), miss + (G.ball.lipped ? ' · LIPPED' : ''), 1800);
      else showToast(G.ball.hung ? 'ON THE LIP' : miss, G.ball.hung ? 'So close · tap in next' : G.ball.lipped ? 'LIPPED' : '', 1500);   // round 20: hung on the lip and stayed out
    } else {
      const carry = shot.carry || total, C = FEEL.callout, club = E.CLUBS.find(c => c.id === shot.club);
      // round 12: what the shot came to (the contact callout already had its say)
      const dPin = Math.hypot(b.x - h.pin.x, b.z - h.pin.z), dFrom = Math.hypot(shot.sx - h.pin.x, shot.sz - h.pin.z);
      const kind = resultShot(shot, b, h, total) || (shot.tree ? '' : shot.club === 'DR' && shot.lie === S.TEE && club && total >= C.driveK * club.fullCarry ? 'longDrive'
        : lie === S.GREEN && shot.lie !== S.GREEN && dFrom >= C.stuckFrom && dPin <= clamp(C.stuckK * dFrom, C.stuckMin, C.stuckMax) ? 'stuck'
        : wildShot(shot, b, lie, total) || badShot(shot, b, h, lie, total));
      const shapeTxt = shot.label.split(' · ')[0], det = 'Carry ' + fmtD(carry) + ' · Total ' + fmtD(total) + ' · ' + E.SURF_NAMES[lie];
      if (kind) showToast(callout(kind), shapeTxt + ' · ' + det, 2400);
      else showToast(shapeTxt, det, 2200);
      if (shot.club === 'DR' && G.strokes === 1 && (lie === S.FAIRWAY) && total * E.M2YD > save.stats.longest) { save.stats.longest = Math.round(total * E.M2YD); }
    }
    crowdShotEnd(lie); Bub.shotEnd(lie);   // round 17
    G.mode = 'settle'; G.timer = shot.putt ? FEEL.flow.settlePutt : FEEL.flow.settle;
  }

  // round 15: what happened beats how it was swung: a ball that finished behind where it started, or a full swing that barely moved it
  function resultShot(shot, b, h, total) {
    if (shot.putt || shot.aim == null) return '';
    const C = FEEL.callout, along = (b.x - shot.sx) * Math.sin(shot.aim) + (b.z - shot.sz) * Math.cos(shot.aim);
    if (along <= -C.backM) return 'backwards';
    if (shot.tree) return '';
    const D = Math.hypot(h.pin.x - shot.sx, h.pin.z - shot.sz), intent = Math.min(D, shot.reach || D);
    return total < C.dribbleFrac * intent && intent - total >= C.dribbleMin && total < C.dribbleMax ? 'dribble' : '';
  }
  /* ---------- round 15: the shot log ----------
     Every swing is kept on the device (localStorage 'gstick-shotlog-v1', the newest LOG_MAX), and Settings > Send shot log shares
     everything since the last send as one JSON file (iOS share sheet, or a download), then clears what it sent. No network calls;
     nothing about the player but the swings. Format: HANDOFF.md, "Shot log". */
  const LOG_KEY = 'gstick-shotlog-v1', LOG_MAX = 600;
  function thinRaw(r) { if (r.length <= 40) return r; const out = [], k = (r.length - 1) / 39; for (let i = 0; i < 40; i++) out.push(r[Math.round(i * k)]); return out; }
  function shotLogStart(club, power, rawDev, dev, tempoMul, ov, lie) {
    const h = G.hole, b = G.ball, d = G.def || {}, pin = Math.hypot(h.pin.x - b.x, h.pin.z - b.z);
    const toPin = Math.atan2(h.pin.x - b.x, h.pin.z - b.z), aimDeg = ((toPin - G.aim) * 180 / Math.PI + 540) % 360 - 180;   // + = aimed right of the pin
    return Object.assign({ at: Math.round(Date.now() / 1000), kind: d.kind || null, ev: d.idx != null ? d.idx : null, course: (E.COURSES[d.course] || {}).key || d.course, hole: holeNo(G.holeIdx), par: h.par, stroke: G.strokes,
      club: club.id, item: club.item || null, lie: E.SURF_NAMES[lie], pinM: +pin.toFixed(2), aimDeg: +aimDeg.toFixed(2), ss: save.eq.ss, devMode: DEV || undefined,
      power: +power.toFixed(3), over: +ov.toFixed(3), devIn: +rawDev.toFixed(4), dev: +dev.toFixed(4), tempo: +tempoMul.toFixed(3), cam: save.settings.cam }, G.logIn || {});
  }
  function shotLogEnd(shot, b, h) {
    const L = shot && shot.log; if (!L || L.done) return;
    L.done = true;
    const dx = b.x - shot.sx, dz = b.z - shot.sz, ax = Math.sin(shot.aim), az = Math.cos(shot.aim);
    Object.assign(L, { label: shot.label || '', calls: (shot.calls || []).slice(), carryM: +(shot.carry || 0).toFixed(2), totalM: +Math.hypot(dx, dz).toFixed(2),
      alongM: +(dx * ax + dz * az).toFixed(2), offlineM: +(dz * ax - dx * az).toFixed(2),   /* + = right of the aim line */ end: b.state === 'holed' ? 'holed' : b.state === 'water' ? 'water' : E.SURF_NAMES[h.surface(b.x, b.z)],
      pinAfterM: +Math.hypot(h.pin.x - b.x, h.pin.z - b.z).toFixed(2), tree: !!shot.tree });
    delete L.done;
    try {
      const all = JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); all.push(L);
      while (all.length > LOG_MAX) all.shift();
      localStorage.setItem(LOG_KEY, JSON.stringify(all));
    } catch (e) { /* storage full: the log is best effort */ }
    shot.log = null;
    updateLogCount();
  }
  function logCount() { try { return JSON.parse(localStorage.getItem(LOG_KEY) || '[]').length; } catch (e) { return 0; } }
  function updateLogCount() { const el = $('tLogV'); if (el) el.textContent = logCount(); }
  async function sendShotLog() {
    let all; try { all = JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); } catch (e) { all = []; }
    if (!all.length) { showToast('NO SHOTS YET', 'Play a few holes, then send the log', 1600); return; }
    const n = all.length, now = new Date(), pad = (v) => String(v).padStart(2, '0');
    const name = 'gstick-shotlog-' + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '-' + pad(now.getHours()) + pad(now.getMinutes()) + '.json';
    const body = JSON.stringify({ v: 1, game: 'G$tick Golf', build: ($('verLabel') || {}).textContent || '', exported: now.toISOString(), screen: { w: VW, h: VH, dpr: DPR }, shots: all });
    const done = () => { try { const left = JSON.parse(localStorage.getItem(LOG_KEY) || '[]').slice(n); localStorage.setItem(LOG_KEY, JSON.stringify(left)); } catch (e) { /* ignore */ } updateLogCount(); };
    try {
      const file = typeof File !== 'undefined' ? new File([body], name, { type: 'application/json' }) : null;
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'G$tick Golf shot log' }); done(); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }   // the share sheet was closed: keep the log
    const url = URL.createObjectURL(new Blob([body], { type: 'application/json' })), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
    done();
  }
  // round 13.1: way off where it was aimed: at least wildM m and wildFrac of the shot's length off the aim line, finishing off the
  // fairway and green (never after a tree hit, which has its own bounce)
  function wildShot(shot, b, lie, total) {
    if (shot.putt || shot.tree || (shot.calls && shot.calls.indexOf('yank') >= 0) || shot.aim == null || lie === S.FAIRWAY || lie === S.GREEN || lie === S.FRINGE) return '';
    const C = FEEL.callout, off = Math.abs((b.x - shot.sx) * Math.cos(shot.aim) - (b.z - shot.sz) * Math.sin(shot.aim));
    return off >= C.wildM && off >= C.wildFrac * total ? 'wild' : '';
  }
  // round 12: a full swing that came up well short of where it was going ('fat'), or ran well past the pin and off the green ('thin')
  function badShot(shot, b, h, lie, total) {
    if (shot.putt || shot.tree || !shot.reach) return '';
    const C = FEEL.callout, ux = h.pin.x - shot.sx, uz = h.pin.z - shot.sz, D = Math.hypot(ux, uz) || 1;
    const along = ((b.x - shot.sx) * ux + (b.z - shot.sz) * uz) / D, intent = Math.min(D, shot.reach);
    if (total < C.fatFrac * intent && intent - total >= C.fatMin) return 'fat';
    const past = along - D;
    if (lie !== S.GREEN && past >= C.thinMin && past >= C.thinFrac * D) return 'thin';
    return '';
  }

  // round 6: a new address starts with the camera's yaw on the aim, nothing pressed, no coast, no beam and no look mode
  function addrReset() {
    G.camYaw = null; G.camYawV = 0; G.camLock = false; G.camKey = ''; G.press = null; G.aimDrag = null; G.aimCoast = null; G.beamT = 99;
    G.look = null; G.vptr = null; G.pinch = null; G.view = { px: 0, pz: 0, zoom: 1 };
  }
  function nextShot() {
    const h = G.hole, rng = isRange();   // career round: on the driving range every ball is teed up again, with the club and aim you had
    if (rng) { G.pending = { x: 0, z: 0.6 }; G.strokes = 0; G.sinkS = null; }
    if (G.pending) { G.ball.place(h, G.pending.x, G.pending.z); G.pending = null; }
    else G.ball.state = 'rest';
    G.lie = h.surface(G.ball.x, G.ball.z);
    if (G.lie === S.WATER || G.lie === S.OB) G.lie = S.ROUGH;
    if (G.strokes >= h.par + 5) { pickUp(); return; }
    if (rng) G.aim = G.shot && G.shot.aim != null ? G.shot.aim : 0; else { G.club = autoClub(); autoAim(); }
    resetClub(); G.bprev.ok = false;
    addrReset();
    {
      const b = G.ball, hx = b.x - cam.pos.x, hz = b.z - cam.pos.z, hl = Math.hypot(hx, hz);
      const cosA = hl > 1e-3 ? (hx * Math.sin(G.aim) + hz * Math.cos(G.aim)) / hl : 1;
      G.camOrbit = cosA < Math.cos(FEEL.cam.orbitDeg * D2R) ? { t: 0, a0: Math.atan2(cam.pos.x - b.x, cam.pos.z - b.z), r0: hl, y0: cam.pos.y - b.y } : null;
      // round 20: one timed, eased move to the address (it was the spring: ~1.15 s), drawn exactly, starting at the camera's own speed
      G.backMove = { t: 0, T: FEEL.cam.backT, pos: null };   // where it starts is taken on its first frame (addressCam), after this frame's own step
      if (G.camOrbit) { const tx = Math.atan2(-Math.sin(G.aim), -Math.cos(G.aim)); let da = tx - G.camOrbit.a0; da = Math.atan2(Math.sin(da), Math.cos(da)); G.backMove.T += FEEL.cam.backOrbitT * Math.abs(da) / Math.PI; G.camOrbit.T = G.backMove.T; }
    }
    // the lie decal normally went down at settle; after a penalty drop the ball has only just arrived
    if (!lieMesh.visible || Math.hypot(lieMesh.position.x - G.ball.x, lieMesh.position.z - G.ball.z) > 0.05) lieDecal(G.ball.x, G.ball.z);
    G.previewDirty = true;
    // round 5: the last shot's toast went as the camera moved to the new address. Round 20: with the shorter wait it stays up until it
    // has shown toastMin s (it sits above the horizon at address), or the next touch
    { const left = FEEL.flow.toastMin * 1000 - (performance.now() - toastAt); if ($('toast').classList.contains('show') && left > 0) { hideTransients('toast'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), left); } else hideTransients(); }
    G.mode = 'aim'; G.trAim = G.time; paintNear(G.ball.x, G.ball.z);
    if (rng) { G.camOrbit = null; addressCam(); camHardSet(); }   // driving range: straight back to the tee, no long camera ride
    updateHUD(true);
  }

  const NAMES = { '-4': 'CONDOR', '-3': 'ALBATROSS', '-2': 'EAGLE', '-1': 'BIRDIE', '0': 'PAR', '1': 'BOGEY', '2': 'DOUBLE BOGEY', '3': 'TRIPLE BOGEY' };
  function holeOut() { finishHole(G.strokes, false); }
  function pickUp() { finishHole(G.hole.par + 5, true); }
  function finishHole(score, picked) {
    const h = G.hole, rel = score - h.par;
    G.scores.push(score);
    // career round: money is dollars and only tour rounds pay, for the shot (birdie $10, eagle $40, albatross $100, ace $250,
    // a chip-in $15, a putt from 30 ft $10); Quick Play pays nothing
    const BN = CAR.BONUS, pay = [];
    let word, kind = '', sound = 'chime';
    if (picked) { word = 'PICKED UP'; kind = 'over'; sound = 'sad'; }
    else if (score === 1) { word = 'HOLE IN ONE'; pay.push(['Hole in one', BN.hio]); kind = 'under'; sound = 'fanfare'; save.stats.hio++; }
    else {
      word = NAMES[rel] || ('+' + rel);
      if (rel <= -2) { pay.push(rel <= -3 ? ['Albatross', BN.albatross] : ['Eagles', BN.eagle]); kind = 'under'; sound = 'fanfare'; save.stats.eagles++; }
      else if (rel === -1) { pay.push(['Birdies', BN.birdie]); kind = 'under'; save.stats.birdies++; }
      else if (rel === 1) { kind = 'over'; sound = null; }
      else if (rel > 1) { kind = 'over'; sound = 'sad'; }
    }
    const sh = G.shot;
    if (!picked && sh && score > 1) {
      if (!sh.putt) pay.push(['Chip-ins', BN.chipin]);
      else if (Math.hypot(sh.sx - h.pin.x, sh.sz - h.pin.z) * 3.2808 >= CAR.LONG_PUTT_FT) pay.push(['Long putts', BN.longPutt]);
    }
    let got = 0; for (const p of pay) got += payBonus(p[0], p[1]);
    save.round = { def: G.def, scores: G.scores.slice(), eq: save.round && save.round.eq, bonus: (G.bonus || []).slice() };
    persist();
    if (sound) setTimeout(() => Snd.play(sound), 250);
    // round 12: a hole-out from off the green, or a putt from holedFrom m or more, gets a line before the money
    const holedLine = !picked && sh && (!sh.putt || Math.hypot(sh.sx - h.pin.x, sh.sz - h.pin.z) >= FEEL.callout.holedFrom) ? callout('holed') : '';
    const sub = got ? '+' + money(got) : (picked ? 'Max score is par + 5' : '');
    showBanner(word, holedLine ? holedLine + (sub ? ' · ' + sub : '') : sub, kind, 2600);
    crowdHoled(score, rel, picked); if (!picked) Bub.holed(score, rel);   // round 17
    G.mode = 'holed'; G.timer = FEEL.flow.holed; G.orbit = 0;
    updateHUD(true);
  }

  /* =================== preview =================== */
  // The preview flight has no wind and no trees, so its shape is the same for every aim. One flight per club, lie and
  // upgrades is stepped once (over a few frames, aim = 0, no ground) and cached; an aim change walks the cached states
  // over the terrain and runs the engine's own steps from just before the first ground or water contact.
  const PVN = 4000, PVS = 10;   // per state: x, y, z, vx, vy, vz, wx, wy, wz, t
  const PV = { hole: null, ph: null, ball: new E.Ball(), ev: [], out: { x: 0, z: 0, carry: 0 }, key: '', n: 0, done: true, s: new Float64Array(PVN * PVS),
    flat: { height: () => -1e6, trees: [], wind: { x: 0, z: 0, speed: 0 }, pondAt: () => null } };
  function pvRec() { const b = PV.ball, s = PV.s, o = PV.n * PVS; s[o] = b.x; s[o + 1] = b.y; s[o + 2] = b.z; s[o + 3] = b.vx; s[o + 4] = b.vy; s[o + 5] = b.vz; s[o + 6] = b.wx; s[o + 7] = b.wy; s[o + 8] = b.wz; s[o + 9] = b.t; PV.n++; }
  function pvBuild(maxSteps) {
    const pb = PV.ball, ev = PV.ev;
    for (let k = 0; k < maxSteps; k++) {
      if (PV.n >= PVN || pb.state !== 'air' || pb.y < -80) { PV.done = true; return; }
      ev.length = 0; pb.step(PV.flat, E.DT * 2, ev); pvRec();
    }
  }
  function pvSet(i, bx, by, bz, c, sn) {
    const pb = PV.ball, s = PV.s, o = i * PVS;
    pb.x = bx + s[o] * c + s[o + 2] * sn; pb.y = by + s[o + 1]; pb.z = bz - s[o] * sn + s[o + 2] * c;
    pb.vx = s[o + 3] * c + s[o + 5] * sn; pb.vy = s[o + 4]; pb.vz = -s[o + 3] * sn + s[o + 5] * c;
    pb.wx = s[o + 6] * c + s[o + 8] * sn; pb.wy = s[o + 7]; pb.wz = -s[o + 6] * sn + s[o + 8] * c;
    pb.t = s[o + 9]; pb.state = 'air'; pb.landed = false; pb.bounces = 0; pb.sx = bx; pb.sz = bz; pb.maxY = pb.y; pb.carry = 0; pb.path = null;
  }
  function computePreview() {
    G.previewDirty = false;
    const club = E.CLUBS[G.club], h = G.hole, b = G.ball;
    if (club.putter) { G.preview = null; return; }
    if (PV.hole !== h) { PV.hole = h; PV.ph = Object.create(h); PV.ph.trees = []; PV.ph.wind = { x: 0, z: 0, speed: 0 }; PV.ph.pin = { x: 1e9, z: 1e9, y: 0 }; PV.ph.height = hFast; }
    const ph = PV.ph, pb = PV.ball;
    const key = G.club + '|' + G.lie + '|' + bagKey;   // round 14: the club in the slot and the swing speed, in place of the upgrades
    if (key !== PV.key) {
      PV.key = key; PV.n = 0; PV.done = false; G.preview = null;
      const sp = E.shotParams(club, 1, 0, G.lie, null);
      pb.x = 0; pb.y = 0; pb.z = 0; pb.launch(sp.speed, sp.launch, 0, sp.spin, 0); pb.path = null;
      pvRec();
    }
    // a new flight takes a few frames to cache after a club or lie change; the guide waits for it
    if (!PV.done) { pvBuild(150); if (!PV.done) return; }
    const by = h.height(b.x, b.z) + E.BALL_R, c = Math.cos(G.aim), sn = Math.sin(G.aim), s = PV.s, R = E.BALL_R;
    let hit = PV.n - 1;
    for (let i = 1; i < PV.n; i++) {
      const o = i * PVS, x = b.x + s[o] * c + s[o + 2] * sn, z = b.z - s[o] * sn + s[o + 2] * c, y = by + s[o + 1], gh = hFast(x, z);
      if (y - R < gh + 0.05 || (y < gh + 3 && ph.pondAt(x, z))) { hit = i; break; }
    }
    pvSet(Math.max(0, hit - 2), b.x, by, b.z, c, sn);
    const ev = PV.ev;
    for (let n = 0; n < PVN && pb.state === 'air' && !pb.landed; n++) { ev.length = 0; pb.step(ph, E.DT * 2, ev); }
    const P = PV.out; P.x = pb.x; P.z = pb.z; P.carry = Math.hypot(pb.x - b.x, pb.z - b.z);
    G.preview = P;
  }

  /* =================== visuals per frame =================== */
  const _v = new V3(), _w = new V3();
  function drapeLine(strip, x0, z0, dirx, dirz, len, step, w0, w1, dashed, lift) {
    const h = G.hole;
    const sx = dirz, sz = -dirx;
    let has = false, px = 0, py = 0, pz = 0, pw = 0;
    for (let d = 0, k = 0; d <= len; d += step, k++) {
      const x = x0 + dirx * d, z = z0 + dirz * d, y = hFast(x, z) + lift;
      const w = lerp(w0, w1, d / Math.max(len, 1)) / 2;
      if (has && (!dashed || (k & 1))) strip.quad(px, py, pz, sx * pw, 0, sz * pw, x, y, z, sx * w, 0, sz * w);
      has = true; px = x; py = y; pz = z; pw = w;
    }
  }
  function drapeRing(strip, cx, cz, r, w, lift) {
    const N = Math.min(strip.max, 48), lf = lift == null ? 0.12 : lift;
    let has = false, px = 0, py = 0, pz = 0, pc = 0, ps = 0;
    for (let k = 0; k <= N; k++) {
      const a = k / N * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const x = cx + ca * r, z = cz + sa * r, y = hFast(x, z) + lf;
      if (has) strip.quad(px, py, pz, pc * w, 0, ps * w, x, y, z, ca * w, 0, sa * w);
      has = true; px = x; py = y; pz = z; pc = ca; ps = sa;
    }
  }

  // round 6: nothing is drawn on the course at rest or in the swing. While the aim is turned (drag, coast, keys or wheel) and
  // holdT s after, a soft beam runs from the ball along the aim, then fades over fadeT s. It is drawn along the aim itself while
  // the camera's yaw catches up, so it leans the way you're turning. The Landing guide decides whether it ends at the full-power
  // landing spot. Round 8: no ring at its end and none while pulling; the distance is in the top-left card
  function updateAimVisuals() {
    ring.begin();
    const B = FEEL.beam;
    G.beamT = (G.beamT == null ? 99 : G.beamT) + (G.lastDt || 0);
    if (G.aimDrag || (G.keys.left || G.keys.right)) G.beamT = 0;
    const fade = 1 - E.smoothstep(B.holdT, B.holdT + B.fadeT, G.beamT);
    // the full-power landing spot (the beam's end and the look view's target) is kept current whenever the aim or club changes
    if (G.mode === 'aim' && !G.paused && !isPutter() && (G.previewDirty || !PV.done)) { pBeg('computePreview'); computePreview(); pEnd('computePreview'); }
    const show = G.mode === 'aim' && !G.paused && !G.map && !G.look && fade > 0.001;
    if (!show) {
      beam.mesh.visible = false;
      // look mode: the ring marks the full-power landing spot (the canvas adds the club and the distance to the pin)
      if (G.look && G.mode === 'aim' && !isPutter() && G.preview) { const P = G.preview, rr = clamp(P.carry * 0.028, 1.5, 7); drapeRing(ring, P.x, P.z, rr, Math.max(0.18, rr * 0.09)); matRing.opacity = 0.95; }
      ring.end(); return;
    }
    const b = G.ball;
    if (isPutter()) {
      { const lm = E.CLUBS[G.club].lineMul || 1; drawBeam(Math.min(distToPin() * lm + B.puttPast, B.puttMax * lm), 0.08, B.puttW, B.puttW, B.puttStep, B.puttLift, fade); }   // round 15: a big putter grip shows the line a little further
    } else {
      const P = G.preview;
      if (save.settings.guide && P) {
        drawBeam(Math.max(P.carry, B.start + 1), B.start, B.w0, B.wMax, B.step, B.lift, fade);
      } else if (!save.settings.guide || PV.done) drawBeam(B.lenNoGuide, B.start, B.w0, B.wMax, B.step, B.lift, fade);
      else beam.mesh.visible = false;
    }
    ring.end();
  }
  // the beam from `start` m to `len` m along the aim: width w0 at the ball growing wK per m (at most wMax), soft edges, alpha
  // falling to fadeTo x along it, faded in over the first inMax m
  function drawBeam(len, start, w0, wMax, step, lift, fade) {
    const B = FEEL.beam, b = G.ball, dx = Math.sin(G.aim), dz = Math.cos(G.aim), sx = dz, sz = -dx;
    const n = Math.min(TR_MAX, Math.max(2, Math.ceil((len - start) / step) + 1)), P = beam.pos, A = beam.al, fin = Math.min(B.inMax, (len - start) * 0.12);
    for (let i = 0; i < n; i++) {
      const d = start + (len - start) * i / (n - 1), x = b.x + dx * d, z = b.z + dz * d, y = hFast(x, z) + lift;
      const w = Math.min(w0 + B.wK * d, wMax) / 2, o = i * 9;
      P[o] = x - sx * w; P[o + 1] = y; P[o + 2] = z - sz * w;
      P[o + 3] = x; P[o + 4] = y; P[o + 5] = z;
      P[o + 6] = x + sx * w; P[o + 7] = y; P[o + 8] = z + sz * w;
      const k = i / (n - 1), q = i * 3;
      A[q] = 0; A[q + 1] = B.alpha * lerp(1, B.fadeTo, k) * E.smoothstep(start, start + fin, d); A[q + 2] = 0;
    }
    beam.pa.needsUpdate = beam.aa.needsUpdate = true;
    beam.geo.setDrawRange(0, (n - 1) * beam.perSeg); beam.mesh.visible = true; matBeam.uniforms.uFade.value = fade;
  }

  function updateTracer() {
    const b = G.ball, F = FEEL.tracer, sh = G.shot;
    const live = sh && !sh.putt && b.path && b.path.length >= 2 && G.mode !== 'swing' && G.mode !== 'impact';
    // fade: holds `hold` s after the ball comes to rest, then fades over `fade` s; also out within `fade` s of the next address
    let fade = 1;
    if (live && G.trEnd != null) fade = 1 - E.smoothstep(F.hold, F.hold + F.fade, G.time - G.trEnd);
    if (live && G.mode === 'aim' && G.trAim != null) fade = Math.min(fade, 1 - E.smoothstep(0, F.fade, G.time - G.trAim));
    if (!live || fade <= 0.001) { if (trCore.mesh.visible) tracer.end(); return; }
    matTrace.uniforms.uFade.value = fade;
    // points: the recorded path (thinned to fit), then the ball as drawn, stopping at its back so the ribbon never covers it
    const P = b.path, np = P.length, stride = Math.max(1, Math.ceil(np / (TR_MAX - 2))), X = TRP.x, Y = TRP.y, Z = TRP.z;
    let n = 0;
    for (let i = 0; i < np; i += stride) { const q = P[i]; X[n] = q[0]; Y[n] = q[1]; Z[n] = q[2]; n++; }
    const flying = G.mode === 'flight' && (b.state === 'air' || b.state === 'roll'), bd = G.bd;
    {
      const vr = E.BALL_R * G.ballScale, lx = X[n - 1], ly = Y[n - 1], lz = Z[n - 1];
      let dx = bd.x - lx, dy = bd.y - ly, dz = bd.z - lz; const dl = Math.hypot(dx, dy, dz);
      if (dl > vr * 1.5) { dx /= dl; dy /= dl; dz /= dl; X[n] = bd.x - dx * vr; Y[n] = bd.y - dy * vr; Z[n] = bd.z - dz * vr; n++; }
    }
    if (n < 2) { tracer.end(); return; }
    TRP.cum[0] = 0; for (let i = 1; i < n; i++) TRP.cum[i] = TRP.cum[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1], Z[i] - Z[i - 1]);
    const Ltot = TRP.cum[n - 1], dBall = 2 * E.BALL_R * G.ballScale, cp = camera.position;
    const pure = !!(sh.label && sh.label.indexOf('PURE') === 0);
    if (tracer.pure !== pure || tracer.n !== n) setTraceColours(pure, n);
    const cpz = trCore.pos, ca = trCore.al, PL = F;
    for (let i = 0; i < n; i++) {
      const i0 = i > 0 ? i - 1 : 0, i1 = i < n - 1 ? i + 1 : n - 1;
      const tx = X[i1] - X[i0], ty = Y[i1] - Y[i0], tz = Z[i1] - Z[i0];
      const vx = cp.x - X[i], vy = cp.y - Y[i], vz = cp.z - Z[i], dist = Math.sqrt(vx * vx + vy * vy + vz * vz);
      let sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx; const sl = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1;
      sx /= sl; sy /= sl; sz /= sl;
      const fromHead = Ltot - TRP.cum[i], k = i / (n - 1);
      // half-width from camera distance, tapering from `start` at the shot's start to full at the ball; at the ball the core
      // is held to ballMax of the drawn ball's diameter
      let hw = clamp(dist * PL.wPerM, PL.wMin, PL.wMax) * (PL.start + (1 - PL.start) * k);
      hw = Math.min(hw, 0.5 * PL.ballMax * dBall + 0.15 * fromHead);
      const head = flying ? 1 - E.smoothstep(0, Math.max(4, Ltot * 0.08), fromHead) : 0;   // brighter near the ball while it flies
      let o = i * 6;
      cpz[o] = X[i] - sx * hw; cpz[o + 1] = Y[i] - sy * hw; cpz[o + 2] = Z[i] - sz * hw;
      cpz[o + 3] = X[i] + sx * hw; cpz[o + 4] = Y[i] + sy * hw; cpz[o + 5] = Z[i] + sz * hw;
      const a = PL.coreA * (1 + PL.headBoost * head); o = i * 2; ca[o] = ca[o + 1] = a;   // round 7: the head boost is on the core
    }
    trCore.pa.needsUpdate = trCore.aa.needsUpdate = true;
    trCore.geo.setDrawRange(0, (n - 1) * trCore.perSeg); trCore.mesh.visible = true;
    tracer.n = n;
  }
  // colours only change with the shot (pure: yellow core) or the point count, so they are written then and not every frame
  const TRC = { y: new THREE.Color(PALETTE.yellow), cream: new THREE.Color(PALETTE.cream) };
  function setTraceColours(pure, n) {
    const cc = trCore.col, cCore = pure ? TRC.y : TRC.cream;
    for (let i = tracer.n > 0 && tracer.pure === pure ? tracer.n : 0; i < n; i++) {
      for (let j = 0; j < 2; j++) { const q = (i * 2 + j) * 3; cc[q] = cCore.r; cc[q + 1] = cCore.g; cc[q + 2] = cCore.b; }
    }
    trCore.ca.needsUpdate = true; tracer.pure = pure;
  }

  // render interpolation: physics runs at a fixed 240 Hz, so between steps the ball is drawn at
  // prev + (cur - prev) * acc/DT. Only while it flies or rolls; holed, sink and placement snap to the ball itself.
  function ballInterp() {
    const b = G.ball, d = G.bd, p = G.ip;
    if (G.mode === 'flight' && (b.state === 'air' || b.state === 'roll')) {
      const al = clamp(G.acc / E.DT, 0, 1); G.ipAlpha = al;
      d.x = p.x + (b.x - p.x) * al; d.y = p.y + (b.y - p.y) * al; d.z = p.z + (b.z - p.z) * al;
    } else { G.ipAlpha = 1; d.x = b.x; d.y = b.y; d.z = b.z; p.x = b.x; p.y = b.y; p.z = b.z; }
  }
  const _q = new THREE.Quaternion(), _ax = new V3(), _up = new V3(0, 1, 0);
  // round 6: the address ball's size factor: enough for ADDR.ballMinPx CSS px across at this camera distance, 1 .. ballMaxK
  function clubBack() { if (!isPutter()) return 0; const k = Math.max(1, G.ballScale || 1); return E.BALL_R * (Math.sqrt(2 * k - 1) - 1); }   // putts only (round 7 Task 2)
  function addrBallK(cd) { const px = 2 * E.BALL_R / Math.max(cd, 0.1) * VH / (2 * Math.tan(camera.fov * D2R / 2)); return clamp(ADDR.ballMinPx / px, 1, ADDR.ballMaxK); }
  // the drawn turn (rad) for a ball rolling d m this frame: its drawn size's real roll, easing to FEEL.spinMax rad/s (round 8)
  function rollTurn(d, dt) { const m = FEEL.spinMax * Math.max(dt || 0, 1e-3); return m * Math.tanh(d / (E.BALL_R * Math.max(1, G.ballScale || 1)) / m); }
  // round 16.2: the blur's axis in the ball's own frame and its span (a smooth fade in and out with the turn per frame)
  const _qi = new THREE.Quaternion();
  function setBallBlur() {
    const a = (ballBlur.turn || 0) * FEEL.ballBlur.shutter;
    ballBlur.ang.value = ballBlur.ang.value * 0.5 + a * 0.5;   // a frame's change halved, so it doesn't flicker on uneven frames
    if (a > 0) { _qi.copy(ballMesh.quaternion).invert(); ballBlur.ax.value.copy(ballBlur.axis).applyQuaternion(_qi).normalize(); }
  }
  function updateBallVisual(sdt) {
    const b = G.ball, h = G.hole, bd = G.bd;
    const show = G.mode !== 'menu';
    // resting in the rough the lie decal stands in for the ball's contact shadow (one draw instead of two)
    ballMesh.visible = show; shadowMesh.visible = show && b.state !== 'holed' && !((G.lieRough || G.lieSand) && b.state === 'rest');
    if (!show) return;
    // rolling: turn the ball by the distance it travelled; in the air, show (capped) spin
    const p = G.bprev;
    ballBlur.turn = 0;
    if (p.ok) {
      const dx = bd.x - p.x, dz = bd.z - p.z, d = Math.hypot(dx, dz);
      if (b.state === 'air') {
        const w = Math.hypot(b.wx, b.wy, b.wz);
        if (w > 1) { _ax.set(b.wx / w, b.wy / w, b.wz / w); _q.setFromAxisAngle(_ax, Math.min(w, 40) * (sdt != null ? sdt : G.lastDt)); ballMesh.quaternion.premultiply(_q); }
      } else if (d > 1e-5 && d < 2 && b.state !== 'holed') {
        _ax.set(dz / d, 0, -dx / d); const tr = rollTurn(d, G.lastDt); _q.setFromAxisAngle(_ax, tr); ballMesh.quaternion.premultiply(_q);
        ballBlur.turn = tr; ballBlur.axis.copy(_ax);
      }
    }
    p.x = bd.x; p.y = bd.y; p.z = bd.z; p.ok = true;
    // on the green the ball is marked and lined up with the putt, like a player would
    if ((G.mode === 'aim' || G.mode === 'swing') && isPutter()) {
      _ax.set(-Math.cos(G.aim), 0, Math.sin(G.aim));
      ballMesh.quaternion.setFromUnitVectors(_up, _ax);
    }
    setBallBlur();
    if (G.sinkS && (b.state === 'holed' || b.state === 'roll')) {
      const q = G.sinkS;
      // the animation runs on the same clock as the drawn ball (one physics step behind); after the hole-out, on frame time
      if (b.state !== 'holed' || !q.holedSeen) { q.tt = b.t - q.t0 - E.DT + G.acc; if (b.state === 'holed') q.holedSeen = true; }
      else q.tt += G.lastDt || 0;
      stepSink(q.tt);
      shadowMesh.visible = false;
      // roll the ball by the way it moved
      const dx = q.x - q.px, dz = q.z - q.pz, d = Math.hypot(dx, dz);
      if (d > 1e-6) { _ax.set(dz / d, 0, -dx / d); _q.setFromAxisAngle(_ax, rollTurn(d, G.lastDt)); ballMesh.quaternion.premultiply(_q); }
      q.px = q.x; q.pz = q.z;
      // the green's drawn relief fades out as the ball drops below the rim (the cup is drawn flat at the pin's height)
      let yd = q.y + visOff(q.x, q.z, 0) * E.smoothstep(0, q.rd, q.y - q.rimY);
      // above the rim's plane the drawn ball (relief offset included) never dips through the rim's edge
      if (q.y > q.rimY) { const e = E.CUP_R - Math.hypot(q.x - h.pin.x, q.z - h.pin.z); if (Math.abs(e) < q.rd) yd = Math.max(yd, q.rimY + Math.sqrt(q.rd * q.rd - e * e)); }
      ballMesh.position.set(q.x, yd, q.z); ballMesh.scale.setScalar(q.rd); G.ballScale = q.rd / E.BALL_R;
      return;
    }
    const cd = camera.position.distanceTo(_v.set(bd.x, bd.y, bd.z));
    // size rules: in the air keep a minimum on-screen size, capped at 4x; on the ground off the green at most 1.5x.
    // On the green and during every putt the ball is drawn FEEL.ballGreenK x real (round 7: 1.25, so the ball-to-cup ratio is
    // real golf's with our 1.25x cup; round 6: 1), always, with no easing; across the fringe the cap blends greenK -> 1.5 and the
    // floor greenK -> 1 by position. Other cap changes ease (~0.3 s).
    const gh = h.height(bd.x, bd.z), GK = FEEL.ballGreenK;
    const sh = G.mode === 'flight' ? G.shot : null;
    const qF = 1 + h.fringeW / Math.min(h.grx, h.grz), fringeK = (x, z) => E.smoothstep(1, qF, h.greenQ(x, z));
    const groundCap = (x, z) => GK + (1.5 - GK) * fringeK(x, z), groundFloor = (x, z) => GK + (1 - GK) * fringeK(x, z);
    const putting = !!(sh && sh.putt) || ((G.mode === 'aim' || G.mode === 'swing' || G.mode === 'impact') && isPutter());
    const onGreen = h.greenQ(bd.x, bd.z) <= 1 && b.state !== 'air';
    let capT = groundCap(bd.x, bd.z);
    if (b.state === 'air' && !(sh && (sh.putt || sh.landed))) {
      capT = 4;
      // shrink ahead of touchdown so the ball is already at the landing spot's ground cap when it lands
      if (b.vy < 0) { const v = -b.vy, hg = Math.max(0, b.y - E.BALL_R - gh), tl = (Math.sqrt(v * v + 19.62 * hg) - v) / 9.81; if (tl < 0.34) capT = groundCap(bd.x + b.vx * tl, bd.z + b.vz * tl); }
    }
    if (Math.hypot(b.x - h.pin.x, b.z - h.pin.z) < 1) capT = GK;
    if (G.mode === 'aim' || G.mode === 'swing' || G.mode === 'impact') capT = addrBallK(cd);   // round 6: at least ballMinPx at address
    if (putting) capT = GK;
    if (putting || onGreen) { G.ballCap = G.capFrom = G.capTo = capT; G.capT = FEEL.ballCapEase; }
    else {
      // a step in the cap restarts the ease; the fringe blend's small per-frame drift just moves the target
      if (Math.abs(capT - G.capTo) > 0.05) { G.capFrom = G.ballCap; G.capT = 0; }
      G.capTo = capT;
      G.capT += G.lastDt || 0;
      G.ballCap = lerp(G.capFrom, G.capTo, E.smoothstep(0, FEEL.ballCapEase, G.capT));
    }
    let vr = putting ? GK * E.BALL_R : Math.max(groundFloor(bd.x, bd.z) * E.BALL_R, Math.min(Math.max(E.BALL_R, cd * 0.0042), G.ballCap * E.BALL_R));
    // round 13.1: one on-screen floor everywhere but putting: at least FEEL.ballPx.px CSS px across, in the air and on the ground alike,
    // so the ball no longer shrank to 1-2 px as it came down on a far fairway or green (and looked big again at the putt). Within
    // a couple of metres of the pin it fades back to the green's size, so the ball and the cup still match up close
    if (!putting) {
      const BP = FEEL.ballPx, dp = Math.hypot(bd.x - h.pin.x, bd.z - h.pin.z);
      const rf = BP.px / 2 * cd * 2 * Math.tan(camera.fov * D2R / 2) / VH * E.smoothstep(BP.pinNear, BP.pinFar, dp);
      vr = Math.max(vr, Math.min(rf, BP.maxK * E.BALL_R));
    }
    G.ballScale = vr / E.BALL_R;
    let y = bd.y + (vr - E.BALL_R);
    if (b.drop) y -= b.drop;
    // round 7: over the hole (a lip, or a roll across it) the drawn ball rests on the rim's edge, never through it (applied with
    // the relief offset below)
    let yRim = -Infinity;
    { const e = E.CUP_R - Math.hypot(bd.x - h.pin.x, bd.z - h.pin.z); if (Math.abs(e) < vr && b.state !== 'holed') yRim = h.pin.y + 0.001 + Math.sqrt(vr * vr - e * e); }
    // resting in the rough: drawn sunk into the lie (drawing only), eased in
    if (G.lieRough && b.state === 'rest') { G.lieK = Math.min(1, (G.lieK || 0) + (G.lastDt || 0) / FEEL.lie.sinkT); y -= FEEL.lie.sink * 2 * vr * E.smoothstep(0, 1, G.lieK); }
    if (G.lieSand && b.state === 'rest') { G.lieK = Math.min(1, (G.lieK || 0) + (G.lastDt || 0) / FEEL.lie.sinkT); y -= G.lieSand * 2 * vr * E.smoothstep(0, 1, G.lieK); }   // round 16.2
    const hag = bd.y - E.BALL_R - gh, vo = visOff(bd.x, bd.z, hag);   // round 5: the green's drawn relief
    G.ballVis = vo;
    ballMesh.position.set(bd.x, Math.max(y + vo, yRim), bd.z); ballMesh.scale.setScalar(vr);
    shadowMesh.position.set(bd.x, gh + 0.012 + visOff(bd.x, bd.z, 0), bd.z);
    shadowMesh.scale.setScalar(vr * 1.1 * (1 + hag * 0.02));
    matShadow.opacity = 0.34 * clamp(1 - hag / 40, 0.12, 1);
  }

  // ---- hole-out: real motion from the engine's capture point and speed (b.sink). Fixed 1 ms steps; lateral constraint
  // (cup wall CUP_R - BALL_R below the rim, the rim edge above it, the flagstick in the middle), gravity, a bouncing bottom
  // the engine is deterministic, so a copy of the ball stepped ahead says whether this roll over the rim drops; if it does,
  // the drop is animated from here (the rim, no overlap) instead of from the engine's capture point
  const _look = new E.Ball(), _lookEv = [];
  function sinkLookahead() {
    const b = G.ball, c = Object.assign(_look, b); c.path = null;
    for (let n = 0; n < 400 && c.state === 'roll' && c.cupT > 0; n++) { _lookEv.length = 0; c.step(G.hole, E.DT, _lookEv); }
    if (c.state === 'holed') startSinkAt(b.x, b.y - (b.drop || 0), b.z, b.vx, -E.G * b.cupT, b.vz, b.t);
  }
  // a dunk from the air (no roll over the rim): from the engine's capture point, keeping the ball's own vertical speed
  function startSink() {
    const b = G.ball, sk = b.sink;
    if (!sk) { G.sinkS = null; return; }
    startSinkAt(sk.x, sk.y, sk.z, sk.vx || 0, G.ivAir ? Math.min(0, G.ivy || 0) : 0, sk.vz || 0, b.t);
  }
  // round 7: the drop runs with the drawn radius rd (FEEL.ballGreenK x real), so the drawn ball meets the wall, the flagstick and
  // the bottom; it starts from the drawn centre (the physical one + rd - R)
  function startSinkAt(x, y, z, vx, vy, vz, t0) {
    const h = G.hole, H = FEEL.holeOut, rd = FEEL.ballGreenK * E.BALL_R, rimY = h.pin.y + 0.001;   // round 7: the drawn cup wall's top
    y += rd - E.BALL_R;
    { const e = E.CUP_R - Math.hypot(x - h.pin.x, z - h.pin.z); if (Math.abs(e) < rd) y = Math.max(y, rimY + Math.sqrt(rd * rd - e * e)); }   // no overlap with the rim's edge at the start
    G.sinkS = { x, y, z, vx, vy, vz, px: x, pz: z, t: 0, t0, tt: 0, holedSeen: false, rimY, rd, yb: rimY - H.depth + rd,
      first: true, lastHitT: -1, rattles: 0, hits: [], still: false, log: G.sinkLog ? [[0, x - h.pin.x, y - rimY, z - h.pin.z]] : null };
  }
  function sinkHit(q, kind, v) {
    const H = FEEL.holeOut;
    q.hits.push([+(q.t * 1000).toFixed(1), kind, +v.toFixed(3)]);
    if (kind === 'pole') Snd.play('pin', clamp(v / 2, 0, 1));   // round 8: the flagstick has its own sound
    if (q.first) { q.first = false; q.lastHitT = q.t; Snd.play('cup', clamp(v / 1.5, 0, 1)); return; }
    if (v >= H.rattleMin && q.t - q.lastHitT >= H.rattleGap) { q.lastHitT = q.t; q.rattles++; Snd.play('rattle', clamp(v / 0.8, 0, 1)); }
  }
  // advance the drop to animation time `to` (s from its start) in fixed steps
  function stepSink(to) {
    const q = G.sinkS, h = G.hole, H = FEEL.holeOut, R = q.rd, px = h.pin.x, pz = h.pin.z, rw = E.CUP_R - R, ri = H.poleR + R;
    if (q.still) return;
    while (q.t + H.step <= to + 1e-9 && !q.still) {
      const s = H.step; q.t += s;
      q.vy -= E.G * s;
      q.x += q.vx * s; q.y += q.vy * s; q.z += q.vz * s;
      let ox = q.x - px, oz = q.z - pz, r = Math.hypot(ox, oz) || 1e-9;
      // outer limit: the wall below the rim, the rim's edge above it (round 7: with the drawn radius R)
      const hy = q.y - q.rimY, rc = hy <= 0 ? rw : hy < R ? E.CUP_R - Math.sqrt(R * R - hy * hy) : Infinity;
      if (r > rc) {
        const nx = ox / r, nz = oz / r, vr = q.vx * nx + q.vz * nz;
        if (vr > 0) { q.vx -= (1 + H.wallE) * vr * nx; q.vz -= (1 + H.wallE) * vr * nz; if (vr > H.hitMin) sinkHit(q, 'wall', vr); }
        const c = Math.min(r - rc, H.push * s); q.x -= nx * c; q.z -= nz * c;
        ox = q.x - px; oz = q.z - pz; r = Math.hypot(ox, oz) || 1e-9;
      }
      // the flagstick
      if (r < ri) {
        const nx = ox / r, nz = oz / r, vr = q.vx * nx + q.vz * nz;
        if (vr < 0) { q.vx -= (1 + H.poleE) * vr * nx; q.vz -= (1 + H.poleE) * vr * nz; if (-vr > H.hitMin) sinkHit(q, 'pole', -vr); }
        const c = Math.min(ri - r, H.push * s); q.x += nx * c; q.z += nz * c;
      }
      // the bottom
      if (q.y <= q.yb) {
        const vi = -q.vy; q.y = q.yb;
        if (vi > 0.05) { q.vy = H.bottomE * vi; q.vx *= 1 - H.bottomFric; q.vz *= 1 - H.bottomFric; sinkHit(q, 'bottom', vi); }
        else { q.vy = 0; const k = Math.exp(-s / H.rollTau); q.vx *= k; q.vz *= k; }
      }
      // by `settle` s it has stopped rolling; it stays where it is (it does not slide to the centre)
      if (q.t >= H.settle) { q.vx = q.vz = 0; if (q.y <= q.yb + 1e-5 && Math.abs(q.vy) < 0.05) { q.y = q.yb; q.vy = 0; q.still = true; } }
      if (q.log && (q.log.length === 0 || q.t - q.log[q.log.length - 1][0] >= 0.004 - 1e-9)) q.log.push([+q.t.toFixed(4), q.x - px, q.y - q.rimY, q.z - pz]);
    }
  }

  function updateFlag(t) {
    if (!world.flag) return;
    const h = G.hole, f = world.flag;
    // real size in play; the far pin is found by the marker glyph (drawPinMarker). The menu flyover keeps its old rule
    const sc = G.mode === 'menu' || !G.round ? Math.max(1, camera.position.distanceTo(_v.set(h.pin.x, h.pin.y, h.pin.z)) / 45) : 1;
    f.scale.setScalar(sc);
    // face the wind
    f.rotation.y = Math.atan2(h.wind.x, h.wind.z) - Math.PI / 2;
    const pos = world.flagGeo.attributes.position, base = world.flagBase;
    const amp = 0.04 + h.wind.speed * 0.012;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3];
      pos.array[i * 3 + 2] = base[i * 3 + 2] + Math.sin(t * (4 + h.wind.speed * 0.6) - x * 9) * amp * (x / 0.62);
    }
    pos.needsUpdate = true;
  }

  // the green (its centre or any of four points on its edge) is on screen
  const _gv = new V3();
  function greenInView() {
    const h = G.hole, R = Math.max(h.grx, h.grz); camera.updateMatrixWorld();
    for (const [ox, oz] of [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]]) { _gv.set(h.green.x + ox, h.height(h.green.x + ox, h.green.z + oz), h.green.z + oz).project(camera); if (_gv.z < 1 && Math.abs(_gv.x) <= 1 && Math.abs(_gv.y) <= 1) return true; }
    return false;
  }
  function updateDots(t) {
    if (!world.dots) return;
    const show = ((G.mode === 'aim' || G.mode === 'swing' || G.mode === 'impact' || (G.mode === 'flight' && G.shot && G.shot.putt)) && (G.lie === S.GREEN || G.lie === S.FRINGE || distToPin() < 30))
      || !!(G.look && G.mode === 'aim' && greenInView());   // round 6: look mode, whenever the green is on screen (a boolean: three.js draws anything not === false)
    world.dots.visible = show; if (world.grid) world.grid.visible = show;
    if (!show) return;
    const lk = !!G.look; matGrid.polygonOffset = lk; matGrid.polygonOffsetFactor = lk ? FEEL.look.gridBias[0] : 0; matGrid.polygonOffsetUnits = lk ? FEEL.look.gridBias[1] : 0;
    matGrid.uniforms.uRes.value.set(VW, VH);
    const arr = world.dots.geometry.attributes.position.array, D = world.dotData;
    for (let i = 0; i < D.length; i++) {
      const d = D[i];
      const ph = (t * (0.25 + d.sl * 18) + d.ph) % 1;
      const off = ph * 0.6;
      arr[i * 3] = d.x + d.dx * off; arr[i * 3 + 1] = d.y + 0.02 - d.slv * off; arr[i * 3 + 2] = d.z + d.dz * off;
    }
    world.dots.geometry.attributes.position.needsUpdate = true;
    world.dots.material.opacity = 0.75;
  }

  /* =================== camera =================== */
  // full-swing address camera (round 5): on the target line behind the ball, so the ball is centred and the aim line runs
  // straight up the screen; no lens shift. Per club: back/up from the ball (m), the look point `ahead` m down the line and
  // `down` m below the ball, vertical fov (deg). Chosen so the ball sits 62% down the screen at real size (>= 8 CSS px on
  // 390x844), the whole club is inside the frame at address with >= 5% margin and clear of the HUD cards and bottom buttons,
  // and the horizon stays under the card band (toasts and popups sit in the sky). Shorter clubs sit closer
  // putt: the crouched putting camera (back/up grow with the putt length up to dMax m; look ahead/down), as round 4
  // round 4: back 3.3, up 2.0, down 8.5, fov 43, shift 0.28 (one camera for every club)
  // round 5: per club address framing (m behind the ball, m above it, look-at depth below the ball 30 m ahead, vertical FOV).
  // The camera sits on the target line, 17.5 deg above the ball, so the ball is centred at 62% of the height, the horizon
  // falls at 37% (below the card band under the HUD cards, even with the iPhone's top inset), and the whole club at address
  // keeps >= 5.2% margin; shorter clubs sit closer, so their ball shows bigger (DR 8.0 px .. LW 13.0 px at 390x844).
  // round 6: the Standard preset, framed like the reference: the camera 9.61 m back and 1.12 m up on the target line, FOV 40,
  // so the ball is centred 66.4% down, the horizon 50.5% down and a 7-iron at address spans 13.2% of the height (every club at
  // the same scale, so each spans by its real length). 13.2% is the low end of the 13-16% asked for: 8% further back than the
  // 14.2% first tried keeps the whole 7-iron to lob wedge on screen through the downswing (a 7-iron at 14.2% left the screen's
  // left edge by up to 12 px early in the downswing). The ball is drawn at least ballMinPx CSS px across, up to ballMaxK x
  // real size. Presets: Close is the same view 1/1.4 as far away (everything 1.4x bigger, the ball and horizon where they
  // were); High keeps Standard's distance and swings the camera up until the horizon is at horizonY (the ball where it was).
  // `down` is re-solved for every preset so the ball stays at ballY: down = (back + ahead) tan(atan(up/back) - ab) - up,
  // ab = atan((2 ballY - 1) tan(fov / 2)). Putts: the round 4 putting camera is Standard; Close brings it 1/1.4 nearer, High
  // raises it puttHighK x
  // round 5 (replaced): per club back 2.15-3.47 m, up 0.68-1.10 m, FOV 64, ball 62% down, horizon 37.4%
  const ADDR = { ahead: 30, fov0: 52, ballY: 0.665, ballMinPx: 7, ballMaxK: 1.5,
    club: {
      DR: { back: 9.61, up: 1.119, down: -1.263, fov: 40 }, '3W': { back: 9.61, up: 1.119, down: -1.263, fov: 40 },
      '4H': { back: 9.61, up: 1.119, down: -1.263, fov: 40 }, '5I': { back: 9.61, up: 1.119, down: -1.263, fov: 40 },
      '6I': { back: 9.61, up: 1.119, down: -1.263, fov: 40 }, '7I': { back: 9.61, up: 1.119, down: -1.263, fov: 40 },
      '8I': { back: 9.61, up: 1.119, down: -1.263, fov: 40 }, '9I': { back: 9.61, up: 1.119, down: -1.263, fov: 40 },
      PW: { back: 9.61, up: 1.119, down: -1.263, fov: 40 }, GW: { back: 9.61, up: 1.119, down: -1.263, fov: 40 },
      SW: { back: 9.61, up: 1.119, down: -1.263, fov: 40 }, LW: { back: 9.61, up: 1.119, down: -1.263, fov: 40 } },
    preset: { close: { k: 1 / 1.4 }, std: { horizonY: 0.42 }, high: { horizonY: 0.335 } }   /* round 9: all three higher (std was 0.505, high 0.375) */, puttHighK: 1.7,
    putt: { back0: 1.9, backK: 0.2, up0: 1.05, upK: 0.095, dMax: 4, look0: 1.2, lookK: 0.75, lookMax: 10, lookDown: 0.2 },
    puttBall: { gap: 0.1, min: 0.6, max: 0.78 } };   // round 13.1: the putting ball at least gap x the height above the club button (share of the height: min..max)
  const CAM_PRESETS = ['close', 'std', 'high'], CAM_NAMES = { close: 'Close', std: 'Standard', high: 'High' };
  function camPreset() { return CAM_PRESETS.includes(save.settings.cam) ? save.settings.cam : 'std'; }
  function solveDown(back, up, fov) { const ab = Math.atan((2 * ADDR.ballY - 1) * Math.tan(fov * D2R / 2)); return (back + ADDR.ahead) * Math.tan(Math.atan2(up, back) - ab) - up; }
  // the address camera for club ci in a preset (default: the saved one)
  const _addr = { back: 0, up: 0, down: 0, fov: 0 };
  function addrFor(ci, preset) {
    const A = ADDR.club[E.CLUBS[ci].id] || ADDR.club.DR, p = preset || camPreset(), o = _addr;
    o.fov = A.fov;
    {
      const t = Math.tan(A.fov * D2R / 2), d = Math.hypot(A.back, A.up) * (p === 'close' ? ADDR.preset.close.k : 1), hy = (p === 'high' ? ADDR.preset.high : ADDR.preset.std).horizonY;
      const dep = Math.atan((2 * ADDR.ballY - 1) * t) + Math.atan((1 - 2 * hy) * t);
      o.back = d * Math.cos(dep); o.up = d * Math.sin(dep); o.down = solveDown(o.back, o.up, o.fov);
    }
    return o;
  }
  // the putting camera for a putt of d m (above the ball, behind it along the line): address and the roll share it
  // round 6 presets: Close brings it 1/1.4 nearer, High raises it puttHighK x; the look point's drop below the ball (`down`) is
  // re-solved so the ball stays where the Standard putting camera puts it on screen (la: how far ahead it looks)
  // round 13.1: the top of the club button (CSS px from the top of the game), read at most twice a second; the putting camera keeps
  // the ball and the putter head above it (on long putts the ball sat behind the button)
  let ctlTopV = 0, ctlTopT = -1e9;
  function ctlTop() {
    const now = performance.now();
    if (now - ctlTopT > 500) {
      ctlTopT = now;
      const el = document.querySelector('.clubball'), ar = app.getBoundingClientRect();
      if (el) { const r = el.getBoundingClientRect(); if (r.height > 0) ctlTopV = r.top - ar.top; }
    }
    return ctlTopV > 0 ? ctlTopV : VH * 0.85;
  }
  // the lowest the ball may sit on screen while putting (share of the height): PB.gap x the height above the club button
  function puttBallMaxY() { return clamp((ctlTop() - ADDR.puttBall.gap * VH) / VH, ADDR.puttBall.min, ADDR.puttBall.max); }
  function puttCam(d) {
    const P = ADDR.putt, k = Math.min(d, P.dMax), p = camPreset();
    let back0 = P.back0 + k * P.backK, up0 = P.up0 + k * P.upK, abFix = null;
    const la = Math.min(d, P.lookMax) * P.lookK + P.look0;
    {
      // round 13.1: past about 3 m the standard camera put the ball below puttBallMaxY (behind the club button). Keep the view's pitch
      // (so the horizon and the cup stay where they were) and lower the camera's angle over the ball, at the same distance, until
      // the ball sits at that line
      const t = Math.tan(ADDR.fov0 * D2R / 2), th = Math.atan2(up0 + P.lookDown, back0 + la), ab0 = Math.atan2(up0, back0) - th;
      const abMax = Math.atan((2 * puttBallMaxY() - 1) * t);
      if (ab0 > abMax) { const r = Math.hypot(back0, up0), dl = th + abMax; back0 = r * Math.cos(dl); up0 = r * Math.sin(dl); abFix = abMax; }
    }
    let back = back0, up = up0;
    if (p === 'close') { back *= ADDR.preset.close.k; up *= ADDR.preset.close.k; } else if (p === 'high') up *= ADDR.puttHighK;
    const ab = abFix != null ? abFix : Math.atan2(up0, back0) - Math.atan2(up0 + P.lookDown, back0 + la);   // the ball's angle below the view's centre
    return { back, up, la, down: (back + la) * Math.tan(Math.atan2(up, back) - ab) - up };
  }
  // round 6: the address camera turns round the ball by its own yaw, which springs to the aim (FEEL.aim.camOmega): while the aim
  // is dragged the ball and club stay put on screen and the aim line leans the way you're turning. Once the camera has
  // arrived it is held exactly on its target (no position spring), so the ball can't drift
  function stepCamYaw(dt) {
    if (G.camYaw == null) { G.camYaw = G.aim; G.camYawV = 0; }
    const T = G.camYaw + Math.atan2(Math.sin(G.aim - G.camYaw), Math.cos(G.aim - G.camYaw));
    const r = springAxis(G.camYaw, G.camYawV || 0, T, FEEL.aim.camOmega, dt); G.camYaw = r[0]; G.camYawV = r[1];
  }
  function addrYaw() { return G.camYaw != null ? G.camYaw : G.aim; }
  // the address camera's target (cam.tPos / tLook / tFov) for the club, the camera's yaw and the preset. Returns a key: when it
  // changes (club, putter, preset) the hold is released and the camera moves on its spring
  function addrTarget() {
    const b = G.ball, yaw = addrYaw(), dx = Math.sin(yaw), dz = Math.cos(yaw);
    const by = b.y + visOff(b.x, b.z, 0);   // round 5: the drawn ball on the green's relief
    if (isPutter()) {
      // crouched behind the ball, reading the line
      const d = distToPin(), P = ADDR.putt, pc = puttCam(d);
      cam.tPos.set(b.x - dx * pc.back, by + pc.up, b.z - dz * pc.back);
      cam.tLook.set(b.x + dx * pc.la, by - pc.down, b.z + dz * pc.la);
      cam.tFov = ADDR.fov0;
      return 'putt' + camPreset();
    }
    const A = addrFor(G.club);
    cam.tPos.set(b.x - dx * A.back, by + A.up, b.z - dz * A.back);
    cam.tLook.set(b.x + dx * ADDR.ahead, by - A.down, b.z + dz * ADDR.ahead);
    cam.tFov = A.fov;
    return [A.back, A.up, A.down, A.fov].join();
  }
  // the map (round 6: look only): over the middle of ball and pin, panned and zoomed by G.view
  function mapTarget() {
    const b = G.ball, h = G.hole, px = h.pin.x, pz = h.pin.z;
    const mx = (b.x + px) / 2, mz = (b.z + pz) / 2;
    const span = Math.max(Math.hypot(px - b.x, pz - b.z), 40);
    const asp = VW / VH;
    // round 13.1: a narrower lens from higher up (FOV 52 -> 40, height x tan 26 / tan 20), so trees and slopes lean less and the
    // picture reads more like a plan
    const V = G.view, H = (span * (asp < 1 ? 1.35 : 1.15) + 45) * V.zoom * FEEL.map.hK;
    const ux = (px - b.x) / span, uz = (pz - b.z) / span;
    const cx = mx + ux * span * 0.04 + V.px, cz = mz + uz * span * 0.04 + V.pz;
    cam.tPos.set(cx - ux * span * 0.12 * V.zoom, h.height(mx, mz) + H, cz - uz * span * 0.12 * V.zoom);
    cam.tLook.set(cx, h.height(mx, mz), cz);
    cam.tFov = FEEL.map.fov;
  }
  function addressCam() {
    const b = G.ball;
    let key;
    if (G.map) { mapTarget(); key = 'map'; G.camOrbit = null; G.backMove = null; } else key = addrTarget();
    cam.k = 5;
    if (key !== G.camKey) { G.camKey = key; G.camLock = false; }
    const O = G.camOrbit, M = G.backMove;
    if (M) {
      // round 20: the move back to the address, timed and eased (smootherstep, plus the camera's speed at the start fading out so it
      // doesn't stop dead first); round the ball at a blended radius when the aim turned far (camOrbit)
      if (!M.pos) {
        M.pos = cam.pos.clone(); M.look = cam.look.clone(); M.fov = cam.fov; M.v = cam.vel.clone(); M.lv = cam.lvel.clone();
        if (O) { const by0 = b.y + visOff(b.x, b.z, 0); O.a0 = Math.atan2(cam.pos.x - b.x, cam.pos.z - b.z); O.r0 = Math.hypot(cam.pos.x - b.x, cam.pos.z - b.z); O.y0 = cam.pos.y - by0; }
      }
      M.t += G.lastDt || 0;
      const u = clamp(M.t / M.T, 0, 1), e = u * u * u * (u * (u * 6 - 15) + 10), hv = u * (1 - u) * (1 - u) * (1 - u) * M.T;   // smootherstep: no jolt at either end; hv: the start speed, gone by the end
      if (O) {
        const by = b.y + visOff(b.x, b.z, 0), tx = cam.tPos.x - b.x, tz = cam.tPos.z - b.z, aT = Math.atan2(tx, tz), rT = Math.hypot(tx, tz), yT = cam.tPos.y - by;
        let da = aT - O.a0; da = Math.atan2(Math.sin(da), Math.cos(da));
        const an = O.a0 + da * e, r = lerp(O.r0, rT, e);
        cam.tPos.set(b.x + Math.sin(an) * r, by + lerp(O.y0, yT, e), b.z + Math.cos(an) * r);
      } else cam.tPos.lerpVectors(M.pos, cam.tPos, e);
      cam.tPos.addScaledVector(M.v, hv);
      cam.tLook.lerpVectors(M.look, cam.tLook, e).addScaledVector(M.lv, hv); cam.tFov = lerp(M.fov, cam.tFov, e);
      if (u >= 1) { G.backMove = null; G.camOrbit = null; camHardSet(); G.camLock = true; G.camGlide = null; return; }
      G.camGlide = 'on'; G.camLock = false; return;
    }
    if (O) {
      // swing round the ball at a constant height-blended radius instead of cutting through it
      const by = b.y + visOff(b.x, b.z, 0);
      O.t += G.lastDt || 0; const e = E.smoothstep(0, 1, O.t / FEEL.cam.orbitT);
      const tx = cam.tPos.x - b.x, tz = cam.tPos.z - b.z, aT = Math.atan2(tx, tz), rT = Math.hypot(tx, tz), yT = cam.tPos.y - by;
      let da = aT - O.a0; da = Math.atan2(Math.sin(da), Math.cos(da));
      const an = O.a0 + da * e, r = lerp(O.r0, rT, e);
      cam.tPos.set(b.x + Math.sin(an) * r, by + lerp(O.y0, yT, e), b.z + Math.cos(an) * r);
      if (O.t >= FEEL.cam.orbitT) G.camOrbit = null;
      G.camLock = false; return;
    }
    // round 6: once the camera has arrived it is held exactly on its target (no position spring), so while the aim is dragged
    // it turns round the ball with its yaw spring alone and the ball can't drift
    if (!G.camLock && cam.pos.distanceTo(cam.tPos) < 0.01 && cam.look.distanceTo(cam.tLook) < 0.05 && Math.abs(cam.fov - cam.tFov) < 0.05) G.camLock = true;
    if (G.camLock) { cam.pos.copy(cam.tPos); cam.look.copy(cam.tLook); cam.vel.set(0, 0, 0); cam.lvel.set(0, 0, 0); cam.fov = cam.tFov; cam.fovV = 0; }
  }
  // the address view's horizon, as a share of the height from the top (the look button sits on it)
  function addrHorizonY() {
    let pitch, fov;
    if (isPutter()) { const pc = puttCam(distToPin()); pitch = Math.atan2(pc.up + pc.down, pc.back + pc.la); fov = ADDR.fov0; }
    else { const A = addrFor(G.club); pitch = Math.atan2(A.up + A.down, A.back + ADDR.ahead); fov = A.fov; }
    return 0.5 - Math.tan(pitch) / (2 * Math.tan(fov * D2R / 2));
  }

  // ---- look mode (round 6). The look button flies the camera (inT s, smoothstep) along the aim line to above the selected
  // club's full-power landing spot, looking down the line at it; putts: the whole green from above and behind. One finger
  // pans, two pinch to zoom; the aim and club never change and no swing can start. Tapping it again flies back (outT s)
  const _lf = { pos: new V3(), look: new V3(), fov: 52 };
  function camSnap() { return { pos: cam.pos.clone(), look: cam.look.clone(), fov: cam.fov }; }
  // the selected club's full-power landing spot: the preview point (before it is ready: the full carry straight down the aim)
  function lookSpot() {
    if (G.preview) return G.preview;
    const c = E.CLUBS[G.club], d = effCarry(c), b = G.ball; return { x: b.x + Math.sin(G.aim) * d, z: b.z + Math.cos(G.aim) * d, carry: d };
  }
  function lookTarget() {
    const L = FEEL.look, h = G.hole, Lk = G.look, dx = Math.sin(G.aim), dz = Math.cos(G.aim), z = Lk.zoom;
    if (isPutter()) {
      const R = Math.max(h.grx, h.grz) + h.fringeW, cx = h.green.x + Lk.px, cz = h.green.z + Lk.pz, cy = h.height(h.green.x, h.green.z);
      _lf.pos.set(cx - dx * R * L.puttBack * z, cy + R * L.puttUp * z, cz - dz * R * L.puttBack * z);
      _lf.look.set(cx, cy, cz);
    } else {
      const P = lookSpot(), sx = P.x + Lk.px, sz = P.z + Lk.pz, sy = h.height(sx, sz);
      _lf.pos.set(sx - dx * L.back * z, sy + L.up * z, sz - dz * L.back * z);
      _lf.look.set(sx + dx * L.ahead, sy, sz + dz * L.ahead);
    }
    _lf.fov = L.fov;
    return _lf;
  }
  function lookCam(dt) {
    const Lk = G.look, L = FEEL.look, F = Lk.from;
    Lk.t += dt;
    let e;
    if (Lk.phase === 'out') {
      const key = addrTarget(); e = E.smoothstep(0, 1, Lk.t / L.outT);
      cam.pos.copy(F.pos).lerp(cam.tPos, e); cam.look.copy(F.look).lerp(cam.tLook, e); cam.fov = lerp(F.fov, cam.tFov, e);
      if (Lk.t >= L.outT) { G.lookLast = { inS: Lk.inS, outS: Lk.t }; G.look = null; G.camKey = key; G.camLock = true; updateHUD(true); }
    } else {
      const T = lookTarget(); e = Lk.phase === 'in' ? E.smoothstep(0, 1, Lk.t / L.inT) : 1;
      cam.pos.copy(F.pos).lerp(T.pos, e); cam.look.copy(F.look).lerp(T.look, e); cam.fov = lerp(F.fov, T.fov, e);
      if (Lk.phase === 'in' && Lk.t >= L.inT) { Lk.phase = 'on'; Lk.inS = Lk.t; }
    }
    // the camera follows the fly exactly (no spring)
    cam.tPos.copy(cam.pos); cam.tLook.copy(cam.look); cam.tFov = cam.fov;
    cam.vel.set(0, 0, 0); cam.lvel.set(0, 0, 0); cam.fovV = 0; cam.k = 5;
  }
  function toggleLook() {
    if (G.mode !== 'aim' || G.map || G.paused) return;
    if (!G.look) {
      G.press = null; G.aimDrag = null; G.aimCoast = null; G.beamT = 99; G.vptr = null; G.pinch = null; G.camOrbit = null; G.backMove = null; G.camGlide = null;
      G.look = { phase: 'in', t: 0, px: 0, pz: 0, zoom: 1, from: camSnap(), inS: null };
      hideTransients();
    } else if (G.look.phase !== 'out') { G.look.phase = 'out'; G.look.t = 0; G.look.from = camSnap(); G.vptr = null; G.pinch = null; }
    else return;
    Snd.play('tick'); updateHUD(true);
  }
  function flightCam() {
    const b = G.ball, s = G.shot, bd = G.bd;
    if (s.putt) {
      const dx = Math.sin(G.aim), dz = Math.cos(G.aim);
      // the putting camera stays where it was at address (round 4: same height, so the stroke doesn't move it)
      const pc = puttCam(Math.hypot(G.hole.pin.x - s.sx, G.hole.pin.z - s.sz));
      // round 5: from the drawn surface, looking at the drawn ball
      cam.tPos.set(s.sx - dx * pc.back, hVis(s.sx, s.sz) + E.BALL_R + pc.up, s.sz - dz * pc.back);
      cam.tLook.set(bd.x, bd.y + (G.ballVis || 0), bd.z); cam.k = 3; return;
    }
    // round 16.2: the line from the start to the ball, leaning on the aim while the ball is near (it switched at 5 m before: a jolt)
    let dx = bd.x - s.sx + Math.sin(s.aim) * 4, dz = bd.z - s.sz + Math.cos(s.aim) * 4; { const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
    G.flightDir = G.flightDir || { x: 0, z: 1 }; G.flightDir.x = dx; G.flightDir.z = dz;
    const gh = G.hole.height(bd.x, bd.z);
    const settled = b.state === 'rest' || G.mode === 'settle';
    const back = settled ? 9 : 15, up = settled ? 4 : 5;
    cam.tPos.set(bd.x - dx * back, Math.max(bd.y, gh) + up, bd.z - dz * back);
    cam.tLook.set(bd.x + dx * 8, bd.y - 1, bd.z + dz * 8);
    cam.k = 3.2;
  }
  // round 8: after contact the camera's target eases from the address view to the flight view instead of jumping there: the
  // position and look point (putts: the look point only jumped, from far down the line to the ball) and the field of view
  function easeCam() {
    const F = G.camFrom; if (!F) return;
    const C = FEEL.contact, putt = G.shot && G.shot.putt; F.t += G.lastDt || 0;
    if (!putt && C.follow) {
      // round 16.2: one continuous move from the address view onto the ball (FEEL.contact.follow)
      const Fo = C.follow, sh = G.shot, bd = G.bd, d = G.flightDir, dt = G.lastDt || 0;
      // the follow spring trails a moving target by 2 v / omega once it's settled, so the move ends where the spring would be, not on
      // its target: handed over there at the target's speed, it carries straight on (ending on the target, it slowed to a third first)
      const om = cam.k * FEEL.cam.kToOmega;
      if (!F.pT) { F.pT = cam.tPos.clone(); F.pL = cam.tLook.clone(); F.vT = new THREE.Vector3(); F.vL = new THREE.Vector3(); }
      else if (dt > 0) {
        const kk = 1 - Math.exp(-dt / 0.08);
        F.vT.lerp(_v.subVectors(cam.tPos, F.pT).multiplyScalar(1 / dt), kk); F.vL.lerp(_v.subVectors(cam.tLook, F.pL).multiplyScalar(1 / dt), kk);
        F.pT.copy(cam.tPos); F.pL.copy(cam.tLook);
      }
      cam.tPos.addScaledVector(F.vT, -2 / om); cam.tLook.addScaledVector(F.vL, -2 / om);
      if (F.t < Fo.hold) { cam.tPos.copy(F.pos); cam.tLook.copy(F.look); cam.tFov = F.fov; G.camGlide = 'on'; return; }
      const e = E.smoothstep(Fo.hold, Fo.hold + Fo.ramp, F.t), eL = E.smoothstep(Math.max(Fo.look[0], Fo.hold), Fo.look[1], F.t), eF = E.smoothstep(Math.max(Fo.fov[0], Fo.hold), Fo.fov[1], F.t);   // round 19: from the hold's end (the look stepped 2.7% of its turn on the first frame after the hold)
      if (e >= 1 && eL >= 1 && eF >= 1) { G.camFrom = null; G.camGlide = null; return; }   // the spring steps on from last frame's speed (cam.vel)
      // how far behind the ball, along its line: the address spot's distance (so at e = 0 the camera stays put) blended to the flight
      // camera's; the address spot's sideways offset from that line fades out with it
      const bF = (bd.x - cam.tPos.x) * d.x + (bd.z - cam.tPos.z) * d.z;
      const aAlong = (bd.x - F.pos.x) * d.x + (bd.z - F.pos.z) * d.z, aSide = (F.pos.x - bd.x) * d.z - (F.pos.z - bd.z) * d.x;
      const B = lerp(aAlong, bF, e), side = aSide * (1 - e);
      cam.tPos.set(bd.x - d.x * B + d.z * side, lerp(F.pos.y, cam.tPos.y, e), bd.z - d.z * B - d.x * side);
      cam.tLook.lerpVectors(F.look, cam.tLook, eL); cam.tFov = lerp(F.fov, cam.tFov, eF);
      G.camGlide = 'on'; return;
    }
    if (!putt && C.cut) {
      // round 16: hold the address view exactly, then cut to the flight view, moving with the ball from its first frame
      if (F.t < C.camHold) { cam.tPos.copy(F.pos); cam.tLook.copy(F.look); cam.tFov = F.fov; return; }
      if (C.glide > 0) {
        // round 16.1: glide from the held view onto the flight view
        const e = E.smoothstep(C.camHold, C.camHold + C.glide, F.t);
        if (e >= 1) { G.camFrom = null; G.camGlide = 'end'; return; }
        cam.tPos.lerpVectors(F.pos, cam.tPos, e); cam.tLook.lerpVectors(F.look, cam.tLook, e); cam.tFov = lerp(F.fov, cam.tFov, e); G.camGlide = 'on'; return;
      }
      G.camFrom = null; G.camCut = true; return;
    }
    const e = putt ? E.smoothstep(0, C.puttEase, F.t) : E.smoothstep(C.camHold, C.camHold + C.camEase, F.t);
    if (e >= 1) { G.camFrom = null; return; }
    cam.tPos.lerpVectors(F.pos, cam.tPos, e); cam.tLook.lerpVectors(F.look, cam.tLook, e); cam.tFov = lerp(F.fov, cam.tFov, e);
  }
  // critically damped spring, solved exactly for a target held over dt: x = T + (d + (v + w d) t) e^-wt. The velocity carries
  // across target changes, so every camera move eases in and out; it is stable at any frame time
  function springAxis(x, v, T, w, dt) {
    const d = x - T, c = v + w * d, e = Math.exp(-w * dt);
    return [T + (d + c * dt) * e, (v - w * c * dt) * e];
  }
  function springV3(p, vel, T, w, dt) {
    let r = springAxis(p.x, vel.x, T.x, w, dt); p.x = r[0]; vel.x = r[1];
    r = springAxis(p.y, vel.y, T.y, w, dt); p.y = r[0]; vel.y = r[1];
    r = springAxis(p.z, vel.z, T.z, w, dt); p.z = r[0]; vel.z = r[1];
  }
  // round 5: while a full shot is in the air the camera tilts up just enough that the ball never climbs behind the HUD cards
  // (the follow spring lags a fast climb), and eases back once it isn't needed. A rotation about the camera's own x axis moves
  // every point's vertical view angle by the same amount, so the needed tilt is exact
  const _ft = new THREE.Vector3(); let hudTopKey = '', hudTopY = 0;
  function hudTopBottom() {
    const key = VW + 'x' + VH + ($('hudTop').hidden ? 'h' : 'v') + ($('hudStats').hidden ? 'h' : 'v');   // round 6: or the flight strip
    if (key !== hudTopKey) { hudTopKey = key; hudTopY = 0; document.querySelectorAll('#hudTop .card, #hudStats .card').forEach((e) => { const r = e.getBoundingClientRect(); if (r.height > 0) hudTopY = Math.max(hudTopY, r.bottom); }); }
    return hudTopY;
  }
  function flightTilt(dt) {
    if (G.paused) { if ((G.camTilt || 0) > 1e-5) camera.rotateX(G.camTilt); return; }
    let need = 0;
    const FoT = FEEL.contact.follow, holding = G.camFrom && (FoT ? G.camFrom.t < FoT.hold : FEEL.contact.cut);
    if (G.mode === 'flight' && G.shot && !G.shot.putt && !holding) {   // round 16: not while the camera holds still (16.1: or glides; 16.2: only the hold)
      camera.updateMatrixWorld(); _ft.set(G.bd.x, G.bd.y + (G.ballVis || 0), G.bd.z).project(camera);
      // round 6: room for the distance label that rides above the ball, too
      const top = 1 - 2 * (hudTopBottom() + FEEL.cam.flightTopPad + FEEL.label.gap + FEEL.label.h) / VH, t = Math.tan(camera.fov * D2R / 2);
      if (_ft.z < 1) { const x = Math.atan(_ft.y * t) - Math.atan(top * t), m = FEEL.cam.tiltSoft || 0; need = x >= m ? x : x > -m ? (x + m) * (x + m) / (4 * m) : 0; }
    }
    const cur = G.camTilt || 0;
    // round 16.1: after the hold and glide the tilt eases up at most tiltRise rad/s instead of jumping (it was always small before)
    G.camTilt = need >= cur ? (G.shot && !G.shot.putt && FEEL.contact.cut ? Math.min(need, cur + dt * FEEL.cam.tiltRise) : need) : need + (cur - need) * Math.exp(-dt * FEEL.cam.tiltEase);
    if (G.camTilt > 1e-5) camera.rotateX(G.camTilt);
  }
  function camHardSet() { cam.pos.copy(cam.tPos); cam.look.copy(cam.tLook); cam.vel.set(0, 0, 0); cam.lvel.set(0, 0, 0); cam.fov = cam.tFov; cam.fovV = 0; }
  function applyLens() {
    const f = cam.fov * (1 - FEEL.power9.loadFov * (G.load || 0)) + (G.kick || 0);   // round 9: the lens leans in with the pull and opens at contact
    if (Math.abs(camera.fov - f) > 1e-6) { camera.fov = f; camera.updateProjectionMatrix(); }
  }
  function stepPower9(dt) {
    const P = FEEL.power9, full = !isPutter(), s = G.swing, to = full && (G.mode === 'swing' && s || G.mode === 'impact') ? Math.min(1, s ? s.pull : CV.a / CV.spec.aTop) : 0;
    G.load = (G.load || 0) + (to - (G.load || 0)) * (1 - Math.exp(-dt / P.loadTau)); if (G.load < 1e-4) G.load = 0;
    G.kick = (G.kick || 0) * Math.exp(-dt / P.kickTau); if (G.kick < 1e-3) G.kick = 0;
    if (G.mode === 'swing' && s && full) { if (s.pull >= 1 && !s.tick9) { s.tick9 = true; Snd.play('tick'); } else if (s.pull < 0.97) s.tick9 = false; }
  }
  function updateCamera(dt) {
    if (CUT.on) return;   // career round: a cutscene sets the camera itself
    if (G.freeCam) { camera.position.copy(G.freeCam.pos); camera.lookAt(G.freeCam.look); return; }
    const w = cam.k * FEEL.cam.kToOmega;
    if (G.camCut) {
      // round 16: the cut after contact: straight onto the flight view, already moving at the ball's speed
      G.camCut = false; camHardSet(); G.camTilt = 0;
      const b = G.ball; if (b && b.state === 'air') { cam.vel.set(b.vx, 0, b.vz); cam.lvel.set(b.vx, b.vy, b.vz); }
    }
    if (G.camGlide && dt > 0) {
      // round 16.1: the glide is drawn exactly; the spring takes over afterwards from the glide's own speed
      cam.vel.subVectors(cam.tPos, cam.pos).multiplyScalar(1 / dt); cam.lvel.subVectors(cam.tLook, cam.look).multiplyScalar(1 / dt);
      cam.pos.copy(cam.tPos); cam.look.copy(cam.tLook); cam.fov = cam.tFov; cam.fovV = 0;
      if (G.camGlide === 'end') G.camGlide = null; else G.camGlide = G.camFrom ? G.camGlide : null;
    } else { springV3(cam.pos, cam.vel, cam.tPos, w, dt); springV3(cam.look, cam.lvel, cam.tLook, w, dt); }
    if (G.hole) {
      const gh = G.hole.height(cam.pos.x, cam.pos.z) + 0.35;
      if (cam.pos.y < gh) { cam.pos.y = gh; if (cam.vel.y < 0) cam.vel.y = 0; }
    }
    camera.position.copy(cam.pos);
    camera.lookAt(cam.look);
    flightTilt(dt);
    // fov eases with the same spring
    const r = springAxis(cam.fov, cam.fovV, cam.tFov, w, dt); cam.fov = r[0]; cam.fovV = r[1];
    applyLens();
  }

  /* =================== CROWD + PATRON LINES: BEGIN (rounds 17-20) ===================
     Everything about the galleries and what they say lives between this line and "CROWD + PATRON LINES: END" below:
       PAT (figures), CLIPS / CROWD_U / patronShader (poses on the graphics card), CROWD_SIZE / crowdSizeFor (who comes to which event),
       CR (the crowd's state), placeCrowd (where they stand), ROPE / ropeOff / buildRopes (the gallery rope, round 20), makeCrowd,
       updateCrowd and the crowd* reactions, Bub (patron lines: speech bubbles and the crowd cam, round 20's every-other-hole plan
       PLAN / makePlan, reading times readT / showT, holds / tap / hurry), safeTop.
     Hooks outside it (calls only): world build -> makeCrowd; startHole -> crowdHoleStart; the shot -> crowdContact, crowdEvent,
       crowdFlight, crowdPuttWatch, crowdShotEnd + Bub.shotEnd, crowdHoled + Bub.holed; the settle / holed timers -> Bub.holds;
       onDown -> Bub.tap / Bub.hurry; swing start -> Bub.swingStart; drawFX -> Bub.draw; CULL (cullNear, the patrons' planes);
       Snd's crowd sounds (crowdSynth, crowd, crowdBed); FEEL.sound.crowd; Pause -> Crowd / Patron chatter; save.crowdSeen.
     Round 17: patrons (crowds).
     Galleries at tour events: low-poly figures along the ropes, round the greens and behind the tees. They hush at address,
     follow the ball, then clap, cheer, groan, wince, duck or point. Every pose runs on the graphics card: two instanced meshes
     (far: every patron, 50 triangles; near: up to 64 within 45 m of the camera, ~260), one shared vertex shader with a
     nine-bone rig. Crowd-wide reactions are uniforms (the newest A, the one before B), rippling out from the spot.
     Speech bubbles (the crowd bank, crowd_bank.js) are drawn on the FX canvas. Spec: the project's gstick-golf/patrons/. */
  const PAT = (() => {
    // round 17.1: knees (9, 10) so people can sit and walk
    const PIVOT = [[0, 0.95, 0], [0, 1.0, 0], [0, 1.5, 0], [0.205, 1.41, 0], [0.215, 1.11, 0], [-0.205, 1.41, 0], [-0.215, 1.11, 0], [0.09, 0.93, 0], [-0.09, 0.93, 0], [0.09, 0.5, 0], [-0.09, 0.5, 0]];
    const SL = { skin: 0, shirt: 1, pants: 2, hat: 3, shoes: 4, shin: 5, cup: 6, phone: 7 }, HK = { cap: 1, bucket: 2, visor: 3, straw: 4, hair: 5, cup: 6, phone: 7 };
    function builder() {
      const P = [], B = [], S = [], H = [];
      const tri = (a, b, c, bone, slot, hk) => { P.push(a, b, c); B.push(bone, bone, bone); S.push(slot, slot, slot); H.push(hk || 0, hk || 0, hk || 0); };
      const quad = (a, b, c, d, bone, slot, hk) => { tri(a, b, c, bone, slot, hk); tri(a, c, d, bone, slot, hk); };
      function prism(n, c0, r0, c1, r1, bone, slot, caps, rot, hk) {
        const ring = (c, r) => { const o = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + (rot || 0); o.push([c[0] + Math.sin(a) * r[0], c[1], c[2] + Math.cos(a) * r[1]]); } return o; };
        const A = ring(c0, r0), Q = ring(c1, r1);
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad(A[i], A[j], Q[j], Q[i], bone, slot, hk); }
        if (caps & 1) for (let i = 1; i < n - 1; i++) tri(A[0], A[i + 1], A[i], bone, slot, hk);
        if (caps & 2) for (let i = 1; i < n - 1; i++) tri(Q[0], Q[i], Q[i + 1], bone, slot, hk);
      }
      function blob(c, r, segs, rings, bone, slot, hk) {
        const pt = (i, k) => { const th = (k / rings) * Math.PI, ph = (i / segs) * Math.PI * 2, s = Math.sin(th); return [c[0] + Math.sin(ph) * s * r[0], c[1] + Math.cos(th) * r[1], c[2] + Math.cos(ph) * s * r[2]]; };
        for (let k = 0; k < rings; k++) for (let i = 0; i < segs; i++) {
          const a = pt(i, k), b = pt(i + 1, k), cc = pt(i + 1, k + 1), d = pt(i, k + 1);
          if (k === 0) tri(a, cc, d, bone, slot, hk); else if (k === rings - 1) tri(a, b, d, bone, slot, hk); else quad(a, b, cc, d, bone, slot, hk);
        }
      }
      return { P, B, S, H, tri, quad, prism, blob };
    }
    // the reference model (patrons/reference/patron_proto.js), with the shin as its own slot (skin under shorts)
    function nearT() {
      const g = builder();
      for (const [x, bone, knee] of [[0.09, 7, 9], [-0.09, 8, 10]]) {
        g.prism(5, [x, 0.93, 0], [0.078, 0.082], [x, 0.5, 0], [0.062, 0.066], bone, SL.pants, 0, 0.6);
        g.prism(5, [x, 0.5, 0], [0.062, 0.066], [x, 0.1, 0.005], [0.05, 0.054], knee, SL.shin, 0, 0.6);
        g.prism(4, [x, 0.0, 0.03], [0.065, 0.12], [x, 0.1, 0.02], [0.055, 0.09], knee, SL.shoes, 3, Math.PI / 4);
      }
      g.prism(6, [0, 0.86, 0], [0.17, 0.11], [0, 1.0, 0], [0.18, 0.115], 0, SL.pants, 1);
      g.prism(6, [0, 0.98, 0], [0.175, 0.115], [0, 1.24, 0.01], [0.19, 0.13], 1, SL.shirt, 0);
      g.prism(6, [0, 1.24, 0.01], [0.19, 0.13], [0, 1.45, 0], [0.2, 0.11], 1, SL.shirt, 2);
      g.prism(5, [0, 1.44, 0], [0.05, 0.05], [0, 1.52, 0.005], [0.045, 0.045], 2, SL.skin, 0);
      g.blob([0, 1.62, 0.01], [0.1, 0.12, 0.11], 7, 4, 2, SL.skin);
      for (const [s, up, lo] of [[1, 3, 4], [-1, 5, 6]]) {
        g.prism(4, [s * 0.205, 1.43, 0], [0.058, 0.06], [s * 0.215, 1.12, 0], [0.048, 0.05], up, SL.shirt, 1, Math.PI / 4);
        g.prism(4, [s * 0.215, 1.12, 0], [0.042, 0.044], [s * 0.22, 0.86, 0.01], [0.034, 0.036], lo, SL.skin, 0, Math.PI / 4);
        g.blob([s * 0.222, 0.82, 0.015], [0.035, 0.05, 0.03], 4, 3, lo, SL.skin);
      }
      g.blob([0, 1.66, 0], [0.112, 0.085, 0.122], 8, 4, 2, SL.hat, HK.cap);
      { const y = 1.665, z = 0.09; g.quad([-0.09, y, z], [0.09, y, z], [0.08, y - 0.02, z + 0.11], [-0.08, y - 0.02, z + 0.11], 2, SL.hat, HK.cap); g.quad([-0.08, y - 0.02, z + 0.11], [0.08, y - 0.02, z + 0.11], [0.09, y, z], [-0.09, y, z], 2, SL.hat, HK.cap); }
      g.prism(8, [0, 1.66, 0.005], [0.118, 0.128], [0, 1.77, 0.005], [0.09, 0.1], 2, SL.hat, 2, 0, HK.bucket);
      g.prism(8, [0, 1.6, 0.005], [0.2, 0.21], [0, 1.665, 0.005], [0.118, 0.128], 2, SL.hat, 0, 0, HK.bucket);
      g.prism(8, [0, 1.66, 0.005], [0.118, 0.128], [0, 1.6, 0.005], [0.2, 0.21], 2, SL.hat, 0, 0, HK.bucket);
      g.prism(8, [0, 1.64, 0], [0.113, 0.123], [0, 1.69, 0], [0.113, 0.123], 2, SL.hat, 0, 0, HK.visor);
      { const y = 1.66, z = 0.1; g.quad([-0.1, y, z], [0.1, y, z], [0.09, y - 0.02, z + 0.12], [-0.09, y - 0.02, z + 0.12], 2, SL.hat, HK.visor); g.quad([-0.09, y - 0.02, z + 0.12], [0.09, y - 0.02, z + 0.12], [0.1, y, z], [-0.1, y, z], 2, SL.hat, HK.visor); }
      g.prism(10, [0, 1.62, 0.005], [0.31, 0.31], [0, 1.68, 0.005], [0.12, 0.13], 2, SL.hat, 0, 0, HK.straw);
      g.prism(10, [0, 1.68, 0.005], [0.12, 0.13], [0, 1.62, 0.005], [0.31, 0.31], 2, SL.hat, 0, 0, HK.straw);
      g.prism(8, [0, 1.68, 0.005], [0.12, 0.13], [0, 1.8, 0.005], [0.1, 0.11], 2, SL.hat, 2, 0, HK.straw);
      g.blob([0, 1.645, -0.005], [0.108, 0.1, 0.12], 7, 4, 2, SL.hat, HK.hair);
      // round 17.1: a cup in the left hand, a phone in the right (shown only for those who hold one)
      g.prism(6, [0.222, 0.78, 0.045], [0.032, 0.032], [0.222, 0.9, 0.045], [0.038, 0.038], 4, SL.cup, 2, 0, HK.cup);
      { const x = -0.222, y = 0.83, z = 0.05, w = 0.036, h = 0.075, d = 0.006; const P8 = []; for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) P8.push([x + a * w, y + b * h, z + c * d]);
        const F = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]; for (const f of F) g.quad(P8[f[0]], P8[f[1]], P8[f[2]], P8[f[3]], 6, SL.phone, HK.phone); }
      return geo(g);
    }
    function farT() {
      const g = builder();
      for (const [x, bone] of [[0.085, 7], [-0.085, 8]]) g.prism(4, [x, 0.0, 0], [0.085, 0.1], [x, 0.95, 0], [0.085, 0.1], bone, SL.pants, 0, Math.PI / 4);   // round 17.1: two legs, for walking
      g.prism(4, [0, 0.95, 0], [0.19, 0.12], [0, 1.45, 0], [0.21, 0.12], 1, SL.shirt, 2, Math.PI / 4);
      g.prism(4, [0, 1.5, 0], [0.1, 0.1], [0, 1.73, 0], [0.09, 0.09], 2, SL.skin, 2, Math.PI / 4);
      for (const [s, up] of [[1, 3], [-1, 5]]) g.prism(3, [s * 0.215, 1.43, 0], [0.05, 0.05], [s * 0.22, 0.85, 0], [0.04, 0.04], up, SL.shirt, 0, 0);
      g.prism(4, [0, 1.7, 0], [0.13, 0.13], [0, 1.78, 0], [0.09, 0.09], 2, SL.hat, 2, Math.PI / 4, HK.cap);
      return geo(g, true);
    }
    // drop degenerate triangles and the cap's and hair's lower half (inside the head); aRig = bone, slot, hat kind, belly
    function geo(g, far) {
      const pos = [], rig = [];
      for (let i = 0; i < g.P.length; i += 3) {
        const a = g.P[i], b = g.P[i + 1], c = g.P[i + 2];
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        if (Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) < 1e-7) continue;
        const hk = g.H[i];
        if (!far && (hk === HK.cap || hk === HK.hair) && (a[1] + b[1] + c[1]) / 3 < (hk === HK.cap ? 1.655 : 1.6)) continue;
        for (let k = 0; k < 3; k++) {
          const p = g.P[i + k]; pos.push(p[0], p[1], p[2]);
          rig.push(g.B[i + k], g.S[i + k], far && hk ? 1 : hk, g.S[i + k] === SL.shirt && p[1] > 0.98 && p[1] < 1.3 ? 1 : 0);
        }
      }
      const G2 = new THREE.BufferGeometry();
      G2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      G2.setAttribute('aRig', new THREE.Float32BufferAttribute(rig, 4));
      G2.computeVertexNormals();
      return G2;
    }
    const near = nearT(), far = farT();
    return { PIVOT, near, far, tris: { near: near.attributes.position.count / 3, far: far.attributes.position.count / 3 } };
  })();
  // the moves, in the shader's order (patrons SPEC section 4)
  const CLIPS = ['idle', 'hush', 'clap', 'applaud', 'cheer', 'groan', 'wince', 'duck', 'point', 'track', 'walk', 'sit', 'film'];   // round 17.1: walk, sit (idle styles), film
  const CLIP_LEN = { clap: 2.2, applaud: 2.6, cheer: 3.2, groan: 1.8, wince: 1.6, duck: 1.5, point: 2.4, track: 2 };
  const CROWD_U = {
    uRA: { value: new THREE.Vector4(-1, 0, 0, 0) }, uRAk: { value: new THREE.Vector4(12, 40, 0.25, 0) },
    uRB: { value: new THREE.Vector4(-1, 0, 0, 0) }, uRBk: { value: new THREE.Vector4(12, 40, 0.25, 0) },
    uHush: { value: 0 }, uBall: { value: new THREE.Vector4(0, 0, 0, 0) }, uAim: { value: new THREE.Vector4(0, 0, 40, 0) },
    // round 19: the camera's six frustum planes (world space, from cullFrame); a patron wholly outside them skips the pose
    uPl: { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector4()) }, uPlOn: { value: 0 },
  };
  function patronShader(mat, nearMesh) {
    const uNear = { value: new THREE.Vector4(0, 0, 0, nearMesh ? 0 : 1) };
    mat.userData.uNear = uNear;
    const f = (v) => (+v).toFixed(4);
    const piv = PAT.PIVOT.map((p, i) => (i ? '  else ' : '  ') + 'if (b == ' + i + ') return vec3(' + p.map(f).join(', ') + ');').join('\n');
    const GL = [
      'attribute vec4 aRig; attribute vec3 iCol0; attribute vec3 iCol1; attribute vec3 iCol2; attribute vec3 iCol3; attribute vec4 iMisc; attribute vec4 iMisc2; attribute vec3 iAct;',
      'uniform float uTime; uniform vec4 uRA; uniform vec4 uRAk; uniform vec4 uRB; uniform vec4 uRBk; uniform float uHush; uniform vec4 uBall; uniform vec4 uNear; uniform vec4 uAim;',
      'uniform vec4 uPl[6]; uniform float uPlOn;',
      'varying vec3 vPC;',
      'float pSd; float pWA; float pLA; float pWB; float pLB; float pWP; float pLP; float pHu; int pCA; int pCB; int pCP; vec3 pTrack; float pSt; float pWk;',
      'vec3 pivotOf(int b) {', piv, '  return vec3(0.0); }',
      'int parentOf(int b) { if (b == 0) return -1; if (b == 4) return 3; if (b == 6) return 5; if (b == 9) return 7; if (b == 10) return 8; if (b == 2 || b == 3 || b == 5) return 1; return 0; }',
      'float pS(float t, float f, float ph) { return sin(t * f * 6.2831853 + pSd * 6.2831853 + ph); }',
      'vec3 clipAng(int c, int b, float t) {',
      '  vec3 a = vec3(0.0); if (b == 3) a.z = 0.08; if (b == 5) a.z = -0.08;',
      // round 17.1: idle by style (pSt): 0 plain, 1 chatting, 2 a drink, 3 a phone, 4 hands on hips, 5 arms folded, 6 seated, 7 walking
      '  if (c == 0) {',
      '    float sh = pS(t, 0.11, 0.0); float lk = pS(t, 0.07, 1.0) + 0.5 * pS(t, 0.19, 2.5);',
      '    if (b == 0) a = vec3(0.0, 0.06 * sh, 0.035 * sh); else if (b == 1) a = vec3(0.03, 0.05 * pS(t, 0.09, 1.7), -0.03 * sh); else if (b == 2) a = vec3(0.04 * pS(t, 0.13, 0.4), 0.45 * lk, 0.0);',
      '    else if (b == 7) a.z = 0.05 * max(sh, 0.0); else if (b == 8) a.z = 0.05 * min(sh, 0.0); else if (b == 9) a.x = 0.12 * max(-sh, 0.0); else if (b == 10) a.x = 0.12 * max(sh, 0.0);',
      '    else if (b == 3) a.x = 0.05 * pS(t, 0.2, 0.0); else if (b == 5) a.x = 0.05 * pS(t, 0.2, 2.0);',
      '    if (pSt > 0.5 && pSt < 1.5) { if (b == 5) a = vec3(-0.35 + 0.2 * pS(t, 0.43, 0.0), 0.0, -0.1); else if (b == 6) a = vec3(-1.1 + 0.45 * pS(t, 0.81, 1.0), -0.35, 0.0); else if (b == 2) a = vec3(0.1 * pS(t, 0.6, 0.0), 0.2 * lk, 0.0); else if (b == 1) a.y = 0.08 * pS(t, 0.27, 0.0); }',
      '    else if (pSt > 1.5 && pSt < 2.5) { float ph = fract(t / 7.0 + pSd); float up = smoothstep(0.0, 0.08, ph) * (1.0 - smoothstep(0.22, 0.3, ph)); if (b == 3) a = vec3(-0.3 - 0.75 * up, 0.0, -0.05); else if (b == 4) a = vec3(-1.25 - 1.0 * up, 0.15, 0.0); else if (b == 2) a.x = mix(a.x, -0.25, up); }',
      '    else if (pSt > 2.5 && pSt < 3.5) { float ph = fract(t / 11.0 + pSd); float up = smoothstep(0.0, 0.1, ph) * (1.0 - smoothstep(0.35, 0.45, ph)); if (b == 5) a = vec3(-0.6 - 0.75 * up, 0.0, 0.05); else if (b == 6) a = vec3(-1.35 + 0.35 * up, -0.35 * (1.0 - up), 0.0); else if (b == 2) a.x = mix(0.38, -0.05, up); }',
      '    else if (pSt > 3.5 && pSt < 4.5) { if (b == 3) a = vec3(-0.1, 0.0, 0.55); else if (b == 4) a = vec3(-0.35, 0.0, -1.9); else if (b == 5) a = vec3(-0.1, 0.0, -0.55); else if (b == 6) a = vec3(-0.35, 0.0, 1.9); }',
      '    else if (pSt > 4.5 && pSt < 5.5) { if (b == 3) a = vec3(-0.45, 0.0, -0.22); else if (b == 4) a = vec3(-1.45, 0.95, 0.0); else if (b == 5) a = vec3(-0.45, 0.0, 0.22); else if (b == 6) a = vec3(-1.35, -0.95, 0.0); }',
      '    else if (pSt > 5.5 && pSt < 6.5) { if (b == 7 || b == 8) a = vec3(-1.5, 0.0, b == 7 ? 0.08 : -0.08); else if (b == 9 || b == 10) a = vec3(1.45, 0.0, 0.0); else if (b == 3) a = vec3(-0.55, 0.0, 0.0); else if (b == 5) a = vec3(-0.55, 0.0, 0.0); else if (b == 4 || b == 6) a.x = -0.7; else if (b == 1) a.x = 0.12; }',
      '  }',
      '  else if (c == 10) { float w = pS(t, 0.95, 0.0); if (b == 7) a.x = 0.42 * w; else if (b == 8) a.x = -0.42 * w; else if (b == 9) a.x = 0.55 * max(-w, 0.0) + 0.1; else if (b == 10) a.x = 0.55 * max(w, 0.0) + 0.1; else if (b == 3) a = vec3(-0.32 * w, 0.0, 0.08); else if (b == 5) a = vec3(0.32 * w, 0.0, -0.08); else if (b == 4 || b == 6) a.x = -0.25; else if (b == 1) a = vec3(0.05, 0.06 * w, 0.0); else if (b == 2) a.y = 0.15 * pS(t, 0.1, 1.0); }',
      '  else if (c == 12) { if (b == 5) a = vec3(-1.45, 0.0, 0.1); else if (b == 6) a = vec3(-0.85, -0.2, 0.0); else if (b == 3) a = vec3(-0.25, 0.0, 0.08); else if (b == 2) a.x = -0.05; }',
      '  else if (c == 1) { if (b == 3) a = vec3(-0.35, 0.0, -0.12); else if (b == 5) a = vec3(-0.35, 0.0, 0.12); else if (b == 4) a = vec3(-0.9, 0.4, 0.0); else if (b == 6) a = vec3(-0.9, -0.4, 0.0); }',
      '  else if (c == 2 || c == 3) { float hi = c == 3 ? 1.0 : 0.0; float k = 0.5 + 0.5 * pS(t, c == 3 ? 3.2 : 2.4, 0.0);',
      '    if (b == 3) a = vec3(-0.55 - 0.45 * hi, 0.0, -0.15 - 0.12 * k); else if (b == 5) a = vec3(-0.55 - 0.45 * hi, 0.0, 0.15 + 0.12 * k);',
      '    else if (b == 4) a = vec3(-1.25 - 0.2 * hi, 0.55 + 0.25 * k, 0.0); else if (b == 6) a = vec3(-1.25 - 0.2 * hi, -0.55 - 0.25 * k, 0.0); }',
      '  else if (c == 4) { if (b == 3) a.z = 2.6 + 0.2 * pS(t, 1.8, 0.0); else if (b == 5) a.z = -2.6 - 0.2 * pS(t, 1.8, 0.0); else if (b == 4) a.z = 0.25; else if (b == 6) a.z = -0.25; else if (b == 2) a.x = -0.25; else if (b == 1) a.x = -0.08; }',
      '  else if (c == 5) { if (b == 3) a = vec3(-2.4, 0.0, 0.75); else if (b == 5) a = vec3(-2.4, 0.0, -0.75); else if (b == 4) a = vec3(-1.6, 0.6, 0.0); else if (b == 6) a = vec3(-1.6, -0.6, 0.0); else if (b == 1) a.x = -0.12; else if (b == 2) a.x = -0.35; }',
      '  else if (c == 6) { if (b == 1) a = vec3(0.15, 0.5, 0.0); else if (b == 2) a = vec3(0.3, 0.4, 0.0); else if (b == 5) a.x = -1.0; else if (b == 6) a = vec3(-1.5, -0.6, 0.0); }',
      '  else if (c == 7) { if (b == 1) a.x = 0.55; else if (b == 2) a.x = 0.4; else if (b == 3) a = vec3(-2.5, 0.0, 0.5); else if (b == 5) a = vec3(-2.5, 0.0, -0.5); else if (b == 4 || b == 6) a.x = -1.9; else if (b == 7 || b == 8) a.x = 0.6; }',
      '  else if (c == 8) { if (b == 5) a = vec3(-1.45, 0.0, 0.15); else if (b == 6) a.x = -0.1; else if (b == 2) a.y = -0.25; else if (b == 1) a.y = -0.15; }',
      '  else if (c == 9) { if (b == 2) a = vec3(-0.35, 0.3, 0.0); else if (b == 3) a.x = -0.3; else if (b == 5) a.x = -0.3; else if (b == 4 || b == 6) a.x = -0.6; }',
      '  return a; }',
      'float clipLift(int c, float t) { if (c == 3) return 0.02 * abs(pS(t, 1.6, 0.0)); if (c == 4) return 0.07 * abs(pS(t, 1.8, 0.0)); if (c == 7) return -0.16; if (c == 10) return 0.025 * abs(pS(t, 1.9, 0.0)); return 0.0; }',
      'float clipLen(int c) { ' + CLIPS.map((k, i) => (CLIP_LEN[k] ? 'if (c == ' + i + ') return ' + f(CLIP_LEN[k]) + '; ' : '')).join('') + 'return 2.0; }',
      'float reactW(vec4 R, vec4 K, vec2 ip, out float lt) {',
      '  lt = 0.0; if (R.x < 0.0) return 0.0;',
      '  float d = distance(ip, R.zw); lt = uTime - R.y - (0.05 + pSd * 0.45 + d / 40.0);',
      '  float L = clipLen(int(R.x + 0.5)); float w = smoothstep(0.0, 0.3, lt) * (1.0 - smoothstep(L - 0.45, L, lt));',
      '  return w * mix(1.0, K.z, smoothstep(K.x, K.y, d)); }',
      'vec3 boneAng(int b) {',
      '  vec3 a = clipAng(0, b, uTime);',
      '  if (pWk > 0.001) a = mix(a, clipAng(10, b, uTime), pWk);',
      '  if (pSt > 5.5 && pSt < 6.5 && b >= 7) return a;',   // seated legs stay seated
      '  if (pHu > 0.001) a = mix(a, clipAng(pSt > 2.5 && pSt < 3.5 ? 12 : 1, b, uTime), pHu);',   // phones go up to film
      '  if (pWB > 0.001) a = mix(a, clipAng(pCB, b, pLB), pWB);',
      '  if (pWA > 0.001) a = mix(a, clipAng(pCA, b, pLA), pWA);',
      '  if (pWP > 0.001) a = mix(a, clipAng(pCP, b, pLP), pWP);',
      '  if (b == 2) a += pTrack;',
      '  return a; }',
      'vec3 rotE(vec3 p, vec3 e) {',
      '  float c = cos(e.z); float s = sin(e.z); p.xy = vec2(p.x * c - p.y * s, p.x * s + p.y * c);',
      '  c = cos(e.x); s = sin(e.x); p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c);',
      '  c = cos(e.y); s = sin(e.y); p.xz = vec2(p.x * c + p.z * s, -p.x * s + p.z * c);',
      '  return p; }',
      'vec3 shoeCol(float i) { if (i < 0.5) return vec3(0.94, 0.93, 0.9); if (i < 1.5) return vec3(0.16, 0.15, 0.14); if (i < 2.5) return vec3(0.45, 0.32, 0.2); return vec3(0.35, 0.38, 0.42); }',
    ].join('\n');
    const POSE = [
      // round 19: a patron wholly out of view (a sphere 1.7 x their height + 0.4 m round their middle, which holds every pose)
      // goes off screen before the pose is worked out: the same picture, without the rig's work for people the camera can't see
      '  if (uPlOn > 0.5) { vec3 pC = (modelMatrix * instanceMatrix * vec4(0.0, 0.9, 0.0, 1.0)).xyz; float pR = 1.7 * length(instanceMatrix[1].xyz) + 0.4;',
      '    for (int i = 0; i < 6; i++) if (dot(uPl[i].xyz, pC) + uPl[i].w < -pR) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; } }',
      '  pSd = iMisc.x; float pWd = iMisc.y; float hat = iMisc.w;',
      '  vec3 pP = position; vec3 pN = normal;',
      '  int bone = int(aRig.x + 0.5); float slot = aRig.y; float hk = aRig.z;',
      '  pSt = iMisc2.w;',
      '  bool hideV = hk > 5.5 ? !((hk < 6.5 && abs(pSt - 2.0) < 0.5) || (hk > 6.5 && abs(pSt - 3.0) < 0.5)) : hk > 0.5 && !(abs(hk - hat) < 0.5 || (hk > 4.5 && hat < 0.5));',
      '  vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);',
      '  if (uNear.w > 0.5 && distance(ip, uNear.xy) < uNear.z) hideV = true;',
      '  pP.x *= pWd; pP.z *= pWd * mix(1.0, iMisc.z, aRig.w);',
      '  pWA = reactW(uRA, uRAk, ip, pLA); pWB = reactW(uRB, uRBk, ip, pLB); pCA = int(uRA.x + 0.5); pCB = int(uRB.x + 0.5);',
      '  pCP = int(iAct.x + 0.5); pLP = uTime - iAct.y; pWP = iAct.z > 0.0 ? iAct.z * smoothstep(0.0, 0.25, pLP) * (1.0 - smoothstep(clipLen(pCP) - 0.4, clipLen(pCP), pLP)) : 0.0;',
      // round 17.1: attention: the swing (everyone), address (those near the ball), the ball in the air, or a reaction. Away from
      // it people stand turned to their group, chatting, drinking, on their phones; walkers walk
      '  float aimW = uAim.w * (1.0 - smoothstep(uAim.z * 0.6, uAim.z, distance(ip, uAim.xy)));',
      '  float pAtt = max(max(uHush, aimW), max(uBall.w, max(pWA, pWB)));',
      '  pWk = pSt > 6.5 ? 1.0 - pAtt : 0.0;',
      '  pHu = max(uHush, aimW) * (1.0 - max(pWA, max(pWB, pWP)));',
      '  pTrack = vec3(0.0);',
      '  if (uBall.w > 0.001) {',
      '    vec3 dB = uBall.xyz - instanceMatrix[3].xyz; float lx = dot(dB, normalize(instanceMatrix[0].xyz)); float lz = dot(dB, normalize(instanceMatrix[2].xyz));',
      '    float el = atan(dB.y - 1.6, max(length(dB.xz), 1.0));',
      '    pTrack = vec3(-clamp(el, 0.0, 0.75), clamp(atan(lx, lz), -1.3, 1.3), 0.0) * uBall.w * (1.0 - 0.6 * max(pWA, pWP));',
      '  }',
      '  int k = bone;',
      '  for (int i = 0; i < 4; i++) { if (k < 0) break; vec3 pv = pivotOf(k); pv.x *= pWd; vec3 e = boneAng(k); pP = rotE(pP - pv, e) + pv; pN = rotE(pN, e); k = parentOf(k); }',
      '  float lift = 0.0; if (pWB > 0.001) lift = mix(lift, clipLift(pCB, pLB), pWB); if (pWA > 0.001) lift = mix(lift, clipLift(pCA, pLA), pWA); if (pWP > 0.001) lift = mix(lift, clipLift(pCP, pLP), pWP);',
      '  if (pSt > 5.5 && pSt < 6.5) lift -= 0.46;',
      '  pP.y += lift;',
      '  float sy = iMisc2.z * (1.0 - pAtt); if (abs(sy) > 0.001) { float cy = cos(sy); float sn = sin(sy); pP.xz = vec2(pP.x * cy + pP.z * sn, -pP.x * sn + pP.z * cy); pN.xz = vec2(pN.x * cy + pN.z * sn, -pN.x * sn + pN.z * cy); }',
      '  if (hideV) pP = vec3(0.0, 1.5, 0.0);',
      '  vPC = slot < 0.5 ? iCol0 : slot < 1.5 ? iCol1 : slot < 2.5 ? iCol2 : slot < 3.5 ? iCol3 : slot < 4.5 ? shoeCol(iMisc2.y) : slot < 5.5 ? (iMisc2.x > 0.5 ? iCol0 : iCol2) : slot < 6.5 ? vec3(0.93, 0.92, 0.88) : vec3(0.1, 0.1, 0.12);',
      '  vec3 objectNormal = pN;',
    ].join('\n');
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = shaderTime; sh.uniforms.uNear = uNear; Object.assign(sh.uniforms, CROWD_U);
      sh.vertexShader = GL + '\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', POSE).replace('#include <begin_vertex>', 'vec3 transformed = pP;');
      sh.fragmentShader = 'varying vec3 vPC;\n' + sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vPC;');
    };
    mat.customProgramCacheKey = () => 'patron17';
  }
  const matPatronFar = new THREE.MeshLambertMaterial({ color: 0xffffff }); patronShader(matPatronFar, false);
  const matPatronNear = new THREE.MeshLambertMaterial({ color: 0xffffff }); patronShader(matPatronNear, true);
  const matRope = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x4a463c });   // round 20: a closed cord now (buildRopes); a little glow so its shaded side never reads grey
  const ROPE_POST_COL = 0x3d4b3a;   // round 20: dark green-grey posts, so the cream rope reads and the posts don't

  // gallery sizes: one row per course key (patrons per hole at Full). Taylor (Dec 26): the crowd grows event by event along the
  // tour, a handful at Sned's Tour Championship (The Little Course) up to Augusta's. The later career round can set its own
  // numbers by course here (CROWD_SIZE[key]) or per event through def.crowd (a number overrides this table)
  const CROWD_SIZE = {
    'little-course': 10, 'franklin-bridge': 24, 'legends-north': 38, 'legends-south': 52, 'grey-oaks-palm': 78, santaluz: 104,
    'sage-valley': 130, 'torrey-north': 160, 'torrey-south': 195, 'royal-melbourne-west': 230, 'royal-melbourne-composite': 265,
    'sawgrass-stadium': 300, 'old-course': 340, 'pebble-beach': 380, 'cypress-point': 420, augusta: 520,
  };
  const CROWD_GEN = (k) => 30 + 15 * k;   // the nine six-hole events on the made-up courses, by their place in the tour
  const CROWD_TIER = { full: 1, light: 0.5, off: 0 };
  function crowdSizeFor(def, hole) {
    if (!def || (def.kind !== 'tour' && def.kind !== 'career') || def.playoff) return 0;   // tour events only (Taylor's ask): no crowd in quick or daily rounds, or the menu
    if (typeof def.crowd === 'number') return def.crowd;
    const key = hole.courseKey;
    if (CROWD_SIZE[key] != null) return CROWD_SIZE[key];
    const k = E.TOUR.indexOf(def.idx); return k >= 0 && k < 9 ? CROWD_GEN(k) : 60;
  }
  const PAT_COL = {
    skin: [0xf1d3bd, 0xe0b594, 0xc99572, 0xa8714c, 0x7d5034, 0x553522],
    hair: [0x2a2018, 0x4a3322, 0x7a5432, 0xb08a58, 0x8f8a84, 0x1a1512],
    shirt: [0x23365a, 0xf4f2ec, 0xa9c8e6, 0xeaa6b8, 0xa8cf5a, 0x3f8f4e, 0xf0d36a, 0xee8a6e, 0x9aa0a6, 0x4a78b8, 0x7a5aa6],
    pants: [0xc9b48a, 0x2b3550, 0x80848a, 0xefe9dc, 0x6f7348, 0xb79c74],
    hat: [0xf4f2ec, 0x23365a, 0xc9b48a, 0x3f7a4e, 0xb3473a, 0xd9c27e],
  };
  const CR = {
    list: [], far: null, near: null, rope: null, n: 0, drawN: 0, size: 0, grid: null, hole: null,
    nearIdx: [], nearT: 0, nearPos: new V3(1e9, 0, 0), fixed: new Map(), aimKey: '', auto: 1, autoMsg: '',
    pace: { t: 0, n: 0, sum: 0, cad: 0, slow: 0, sm: 0 }, hushT: 0, ballW: 0, contactT: -1, chain: [], roarT: 0, last: null,
    bed: 0, ooh: null,
  };
  const _pm = new THREE.Matrix4(), _pq = new THREE.Quaternion(), _pv = new V3(), _ps = new V3(), _pc = new THREE.Color();
  function crowdTier() { const t = CROWD_TIER[save.settings.crowd]; return t == null ? 1 : t; }

  // ---- placement (SPEC section 3): visual only, deterministic per hole
  // round 17.1: people come in small groups (turned to each other between shots), with a style each (chatting, a drink, a
  // phone, hands on hips, arms folded), some seated in folding chairs behind the green, and some walking the gallery path
  const STYLE = { plain: 0, chat: 1, drink: 2, phone: 3, hips: 4, folded: 5, seated: 6, walk: 7 };
  function pickStyle(rnd, group) {
    const r = rnd();
    if (group > 1 && r < 0.5) return STYLE.chat;
    const q = rnd();
    return q < 0.26 ? STYLE.plain : q < 0.44 ? STYLE.chat : q < 0.62 ? STYLE.drink : q < 0.76 ? STYLE.phone : q < 0.88 ? STYLE.hips : STYLE.folded;
  }
  const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  function placeCrowd(hole, N, local) {
    const rnd = E.mulberry32((hole.cfg.seed ^ 0xC20D) >>> 0), out = [], grid = new Map(), ci = { d: 0, s: 0, side: 1 };
    const nrm = { x: 0, y: 1, z: 0 }, real = !!hole.real, tf = 1 / 0.55;
    const near = (x, z) => { const cx = Math.floor(x * tf), cz = Math.floor(z * tf); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = grid.get((cx + i) * 65536 + cz + j); if (a) for (const q of a) if ((q.x - x) * (q.x - x) + (q.z - z) * (q.z - z) < 0.3025) return true; } return false; };
    const bad = (s) => s === S.SAND || s === S.WATER || s === S.GREEN || s === S.FRINGE || s === S.OB;
    function ok(x, z) {
      if (hole.surface(x, z) !== S.ROUGH) return false;
      hole.centerInfo(x, z, ci); if (ci.d > hole.obDist - 4) return false;
      if (near(x, z)) return false;
      hole.normal(x, z, nrm); if (nrm.y < 0.944) return false;   // slope under 0.35
      for (const t of hole.treesNear(x, z)) { const r = (t.trunkR || 0.3) + 1.2; if ((t.x - x) * (t.x - x) + (t.z - z) * (t.z - z) < r * r) return false; }
      for (let a = 0; a < 4; a++) { const ang = a * 1.5708 + 0.4; if (bad(hole.surface(x + Math.sin(ang) * 3, z + Math.cos(ang) * 3))) return false; }
      return true;
    }
    const pick = (a) => a[Math.floor(rnd() * a.length) % a.length];
    function person(x, z, yaw, zone, style, soc) {
      const hatR = rnd(), hat = hatR < 0.25 ? 0 : hatR < 0.62 ? 1 : hatR < 0.74 ? 2 : hatR < 0.86 ? 3 : 4;
      const p = { x, z, y: hole.height(x, z) - 0.03, yaw, zone, h: 0.9 + rnd() * 0.18, w: 0.9 + rnd() * 0.25, belly: 1 + rnd() * 0.35, hat, seed: rnd(),
        shorts: rnd() < 0.3 ? 1 : 0, shoe: Math.floor(rnd() * 4), skin: pick(PAT_COL.skin), shirt: pick(PAT_COL.shirt), pants: pick(PAT_COL.pants),
        hatC: hat === 0 ? pick(PAT_COL.hair) : hat === 4 ? 0xd9c27e : pick(PAT_COL.hat), act: null, style, soc: soc || 0 };
      const k = Math.floor(x * tf) * 65536 + Math.floor(z * tf); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(p);
      out.push(p); return p;
    }
    // a group of 1 to 4 round a centre (fx, fz: what they watch); members face the play, turned to the centre between shots
    function group(cx, cz, fx, fz, zone, max, socK) {
      const r0 = rnd(), n = Math.min(max, r0 < 0.3 ? 1 : r0 < 0.65 ? 2 : r0 < 0.87 ? 3 : 4);
      const pts = [];
      if (n === 1) pts.push([cx, cz]);
      else { const rr = 0.48 + n * 0.08, a0 = rnd() * 6.283; for (let k = 0; k < n; k++) { const a = a0 + k * 6.283 / n + (rnd() - 0.5) * 0.4; pts.push([cx + Math.sin(a) * rr, cz + Math.cos(a) * rr]); } }
      for (const q of pts) if (!ok(q[0], q[1])) return 0;
      for (const q of pts) {
        const yaw = Math.atan2(fx - q[0], fz - q[1]) + (rnd() - 0.5) * 0.5;
        const soc = n > 1 ? wrapA(Math.atan2(cx - q[0], cz - q[1]) - yaw) * (socK || 1) : (rnd() - 0.5) * 1.4;
        person(q[0], q[1], yaw, zone, pickStyle(rnd, n), soc);
      }
      return n;
    }
    const L = hole.len, pin = hole.pin, gx = hole.green.x, gz = hole.green.z;
    const app = hole.pointAtS(Math.max(0, L - 30)), ax = app.x - gx, az = app.z - gz, aang = Math.atan2(ax, az);   // toward the fairway
    const teeDir = Math.atan2(hole.pts[Math.min(3, hole.pts.length - 1)].x, hole.pts[Math.min(3, hole.pts.length - 1)].z);
    const nWalk = !local && N >= 24 ? Math.min(40, Math.round(N * 0.08)) : 0, NS = N - nWalk;   // the walkers are part of the gallery's size
    const shares = local ? { green: 1, land: 0, tee: 0, rope: 0 } : hole.par >= 4 ? { green: 0.38, land: 0.25, tee: 0.11, rope: 0.26 } : { green: 0.5, land: 0, tee: 0.14, rope: 0.36 };
    const want = (z) => Math.round(NS * shares[z]);
    const edgeR = (ang) => { let r = 1; while (r < 70) { const s = hole.surface(gx + Math.sin(ang) * r, gz + Math.cos(ang) * r); if (s !== S.GREEN && s !== S.FRINGE) break; r += 0.6; } return r; };
    const edges = []; for (let i = 0; i < 48; i++) edges.push(edgeR(i / 48 * 6.2832));
    // seats behind the green: a short row of folding chairs at the bigger events (most at Augusta)
    const chairs = [], seatK = local || N < 100 ? 0 : hole.courseKey === 'augusta' ? 0.22 : 0.1;
    let seats = Math.round(N * shares.green * seatK), tries = 0;
    while (seats > 0 && tries++ < 400) {
      const i = Math.floor(rnd() * 48), ang = i / 48 * 6.2832; let rel = wrapA(ang - aang); if (Math.abs(rel) < 2.0) continue;
      const r = edges[i] + 6 + rnd() * 1.5, k = Math.min(seats, 2 + Math.floor(rnd() * 4)), tx = Math.cos(ang), tz = -Math.sin(ang);
      const P = []; for (let j = 0; j < k; j++) { const o = (j - (k - 1) / 2) * 0.72; P.push([gx + Math.sin(ang) * r + tx * o, gz + Math.cos(ang) * r + tz * o]); }
      if (!P.every((q) => ok(q[0], q[1]))) continue;
      for (const q of P) { const yaw = Math.atan2(pin.x - q[0], pin.z - q[1]); person(q[0], q[1], yaw, 'green', STYLE.seated, 0); chairs.push({ x: q[0], z: q[1], y: hole.height(q[0], q[1]), yaw }); }
      seats -= k;
    }
    for (const zone of ['green', 'land', 'tee', 'rope']) {
      const goal = want(zone); let n = out.filter((p) => p.zone === zone).length; tries = 0;
      while (n < goal && tries < goal * 14 + 40) {
        tries++;
        let x, z, fx, fz, max = goal - n, socK = 1;
        if (zone === 'green') {
          const i = Math.floor(rnd() * 48), ang = i / 48 * 6.2832 + (rnd() - 0.5) * 0.13;
          const rel = wrapA(ang - aang); if (Math.abs(rel) < 35 * D2R) continue;
          const behind = Math.abs(rel) > 2.2 ? 1 : 0, r = edges[i] + 6.5 + rnd() * 6 + (rnd() < 0.25 ? 2 + rnd() * 4 : 0) + behind * rnd() * 2;
          x = gx + Math.sin(ang) * r; z = gz + Math.cos(ang) * r; fx = pin.x; fz = pin.z;
        } else if (zone === 'land' || zone === 'rope') {
          const s = zone === 'land' ? 175 + rnd() * 85 : 20 + rnd() * Math.max(10, L - 45); if (s > L - (zone === 'land' ? 40 : 25)) { tries += 3; continue; }
          if (zone === 'rope' && s % 65 < 5) continue;   // a walkway gap every 65 m
          const p = hole.pointAtS(s), side = rnd() < 0.5 ? -1 : 1, front = rnd() < 0.55;
          // the front row lines the rope (singles and pairs, half turned to each other); others stand back in groups
          const off = ropeOff(hole, s) + 0.6 + (front ? rnd() * 0.3 : 1.1 + rnd() * 5.5);   // round 20: the rope's own line (ropeOff)
          if (front) { max = Math.min(max, 2); socK = 0.55; }
          x = p.x + p.nx * off * side; z = p.z + p.nz * off * side; fx = p.x; fz = p.z;
        } else {
          const ang = teeDir + Math.PI + (rnd() * 2 - 1) * (Math.PI - 70 * D2R), r = 8 + rnd() * 8;
          x = Math.sin(ang) * r; z = Math.cos(ang) * r; fx = 0; fz = 0;
        }
        n += group(x, z, fx, fz, zone, Math.max(1, max), socK);
      }
    }
    // the gallery path: one side of the hole, 6 m behind the rope line; walkers use it (painted into the ground in makeCrowd)
    const path = [];
    // round 18: the walkers use the course's real cart paths where they run through this hole's rough (scenery `paths`)
    const cartRuns = !local && N >= 24 ? cartPathRuns(hole, (x, z) => { hole.centerInfo(x, z, ci); return ci.d < hole.obDist - 3 && ci.s > -10 && ci.s < L + 10 && hole.surface(x, z) === S.ROUGH; }) : [];
    out.cart = cartRuns.reduce((a, r) => a + r.length, 0) >= 15;
    if (out.cart) path.push(...cartRuns);
    if (!local && N >= 24 && !out.cart) {
      let best = null;
      for (const side of [-1, 1]) {
        const P = [];
        for (let s = Math.max(hole.fwStart || 0, 12); s < L - 22; s += 4) { const q = hole.pointAtS(s), off = ropeOff(hole, s) + 6.5, x = q.x + q.nx * off * side, z = q.z + q.nz * off * side; hole.centerInfo(x, z, ci); P.push({ x, z, ok: hole.surface(x, z) === S.ROUGH && ci.d < hole.obDist - 3 && !hole.treesNear(x, z).some((t) => Math.hypot(t.x - x, t.z - z) < (t.trunkR || 0.3) + 1.0) }); }
        const good = P.filter((q) => q.ok).length; if (!best || good > best.good) best = { P, good, side };
      }
      // runs of good points, at least 24 m long
      let run = [];
      for (const q of best.P.concat([{ ok: false }])) { if (q.ok) run.push([q.x, q.z]); else { if (run.length >= 7) path.push(run); run = []; } }
    }
    if (!local && N >= 24) {
      // walkers: about 8% of the gallery (at most 40), some on the path
      const nW = nWalk;
      for (let k = 0, t = 0; k < nW && path.length && t < nW * 6; t++) {
        const seg = path[Math.floor(rnd() * path.length)], u = rnd() * (seg.length - 1), i = Math.floor(u), f = u - i, a = seg[i], b = seg[Math.min(i + 1, seg.length - 1)];
        const x = a[0] + (b[0] - a[0]) * f + (rnd() - 0.5) * 1.4, z = a[1] + (b[1] - a[1]) * f + (rnd() - 0.5) * 1.4;
        if (near(x, z)) continue;
        const p = person(x, z, 0, 'walk', STYLE.walk, 0); p.walk = { seg, u, dir: rnd() < 0.5 ? -1 : 1, v: 1.05 + rnd() * 0.4, side: (rnd() - 0.5) * 1.4, wait: 0 }; k++;
      }
    }
    // shuffle once, so a lower drawn count thins the whole gallery evenly (SPEC section 3)
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = out[i]; out[i] = out[j]; out[j] = t; }
    out.chairs = chairs; out.path = path;
    return out;
  }
  // round 20 (Taylor, Dec 27: "the pole doesn't look good and the whole rope system does look sloppy"): the gallery rope, redone.
  // The line runs ROPE.gap m outside the fairway's edge (at least 10 m from the centre line), smoothed along the hole (the most over
  // +-ROPE.smooth m, then the mean), so it no longer zig-zags with every bulge in the fairway; the front row of patrons and the gallery
  // path use the same line (ropeOff). Posts every ROPE.space m measured along the rope itself (even on curves), all ROPE.post m tall,
  // standing on the ground as drawn (the terrain's own triangles) and set ROPE.sink m into it. The rope hangs from just under each
  // post's top with the same sag on every span (ROPE.sag), the posts following the ground (lifted only where a hump would bring it closer than ROPE.clear),
  // drawn as a thin four-sided cord so it reads from any side. It stops before paths, roads, greens, fringes, tees, fairways, bunkers
  // and water (checked every metre along each span and ROPE.edge m either side), at the walkway gaps, and where the line doubles back
  // on a tight bend; a run of fewer than ROPE.minRun posts isn't built (no stray posts or one-span bits). Posts go through cullInst,
  // the rope through cullTiles (round 19)
  const ROPE = { gap: 10, gapMade: 9, space: 5, post: 0.95, top: 0.86, sink: 0.08, sag: 0.07, clear: 0.66, r: 0.016, edge: 1.1, smooth: 18, minRun: 3, pathPad: 1.0, walkGap: 65, walkW: 6 };
  const ropeOffC = new WeakMap();
  function ropeOff(hole, s) {
    let c = ropeOffC.get(hole);
    if (!c) {   // per metre along the hole: the fairway half-width (at least 10), its most over +-smooth, then the mean over +-smooth
      const L = Math.ceil(hole.len) + 60, raw = new Float32Array(L + 1), mx = new Float32Array(L + 1), R = ROPE.smooth;
      for (let i = 0; i <= L; i++) raw[i] = Math.max(hole.fwHalf(i - 30), 10);
      for (let i = 0; i <= L; i++) { let m = 0; for (let k = Math.max(0, i - R); k <= Math.min(L, i + R); k++) m = Math.max(m, raw[k]); mx[i] = m; }
      c = new Float32Array(L + 1);
      for (let i = 0; i <= L; i++) { let a = 0, n = 0; for (let k = Math.max(0, i - R); k <= Math.min(L, i + R); k++) { a += mx[k]; n++; } c[i] = a / n + (hole.real ? ROPE.gap : ROPE.gapMade); }
      ropeOffC.set(hole, c);
    }
    const f = clamp(s + 30, 0, c.length - 1), i = Math.min(c.length - 2, Math.floor(f));
    return lerp(c[i], c[i + 1], f - i);
  }
  // the ground as the terrain mesh draws it (buildTerrain's grid and triangles), for things that must sit on it before it's built
  function drawnGround(hole) {
    const b = hole.bounds, W = b.maxX - b.minX, D = b.maxZ - b.minZ, cell = Math.max(1.5, Math.sqrt(W * D / 72000));
    const nx = Math.ceil(W / cell), nz = Math.ceil(D / cell);
    const at = (i, j) => hole.height(Math.min(b.minX + i * cell, b.maxX), Math.min(b.minZ + j * cell, b.maxZ));
    return (x, z) => {
      const fx = (x - b.minX) / cell, fz = (z - b.minZ) / cell;
      if (fx < 1 || fz < 1 || fx > nx - 1 || fz > nz - 1) return hole.height(x, z);
      const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, a = at(i, j), bb = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
      return tx + tz <= 1 ? a + (bb - a) * tx + (c - a) * tz : d + (c - d) * (1 - tx) + (bb - d) * (1 - tz);   // triangles (a, c, b) and (b, c, d)
    };
  }
  // the hole's cart paths and roads (scenery) as segments in the hole's frame, each with the clearance the rope keeps from it
  function pathSegs(hole) {
    const S = sceneryOf(hole), out = [];
    if (!S || !hole.real || !hole.real.frame) return out;
    const PS = S.pathStyle || {}, q = { x: 0, z: 0 }, add = (p, half) => {
      for (let i = 0; i + 3 < p.length; i += 2) { map2hole(hole, p[i], p[i + 1], q); const x0 = q.x, z0 = q.z; map2hole(hole, p[i + 2], p[i + 3], q); out.push([x0, z0, q.x, q.z, half + ROPE.pathPad]); }
    };
    for (const p of S.paths || []) if (p && p.length >= 4) add(p, (PS.w || 2.4) / 2);
    for (const R of S.roads || []) if (R && R.p && R.p.length >= 4) add(R.p, (R.w || 7) / 2);
    return out;
  }
  function buildRopes(hole, group) {
    const s0 = Math.max(hole.fwStart || 0, 25), s1 = hole.len - 22, gy = drawnGround(hole), segs = pathSegs(hole);
    const nearPath = (x, z) => {
      for (const g of segs) {
        const dx = g[2] - g[0], dz = g[3] - g[1], l2 = dx * dx + dz * dz || 1e-9, u = clamp(((x - g[0]) * dx + (z - g[1]) * dz) / l2, 0, 1);
        const ex = g[0] + dx * u - x, ez = g[1] + dz * u - z; if (ex * ex + ez * ez < g[4] * g[4]) return true;
      }
      return false;
    };
    const okAt = (x, z, nx, nz) => {
      for (const k of [0, -1, 1]) if (hole.surface(x + nx * ROPE.edge * k, z + nz * ROPE.edge * k) !== S.ROUGH) return false;
      return !nearPath(x, z);
    };
    const runs = [];
    for (const side of [-1, 1]) {
      // the line, densely (every 0.5 m down the hole), then posts every ROPE.space m measured along it (placed between samples)
      const D = [];
      for (let s = s0; s < s1; s += 0.5) {
        const p = hole.pointAtS(s), off = ropeOff(hole, s) * side;
        D.push({ x: p.x + p.nx * off, z: p.z + p.nz * off, nx: p.nx, nz: p.nz, gap: (s % ROPE.walkGap) < ROPE.walkW });
      }
      let run = [], acc = 0, prevD = null, dir = null;
      const flush = () => { if (run.length >= ROPE.minRun) runs.push(run); run = []; acc = 0; };
      for (const d of D) {
        const okd = !d.gap && okAt(d.x, d.z, d.nx, d.nz);
        let sx = 0, sz = 0, sl = 0;
        if (prevD) { sx = d.x - prevD.x; sz = d.z - prevD.z; sl = Math.hypot(sx, sz); }
        if (dir && sl > 1e-3 && (sx * dir[0] + sz * dir[1]) / sl < 0.5) flush();   // the line folds back on a tight bend
        if (sl > 1e-3) dir = [sx / sl, sz / sl];
        if (!okd) { flush(); prevD = d; continue; }
        if (!run.length) { run.push({ x: d.x, z: d.z }); acc = 0; prevD = d; continue; }
        if (acc + sl >= ROPE.space) {   // the post falls between the last sample and this one
          const u = (ROPE.space - acc) / sl; run.push({ x: lerp(prevD.x, d.x, u), z: lerp(prevD.z, d.z, u) }); acc = sl * (1 - u);
        } else acc += sl;
        prevD = d;
      }
      flush();
    }
    if (!runs.length) { CR.ropes = { posts: [], spans: [] }; return null; }
    const posts = [], spans = [];
    for (const run of runs) {
      for (const p of run) { p.g = gy(p.x, p.z); posts.push(p); }
      for (let i = 0; i + 1 < run.length; i++) spans.push([run[i], run[i + 1]]);
    }
    // posts: a tapered six-sided stake, its foot under the lowest corner of the ground round it
    const pg = new THREE.InstancedMesh(GEO.ropePost, matInst, posts.length); pg.name = 'ropePosts'; pg.frustumCulled = false;
    posts.forEach((q, i) => {
      const lo = Math.min(q.g, gy(q.x + 0.05, q.z), gy(q.x - 0.05, q.z), gy(q.x, q.z + 0.05), gy(q.x, q.z - 0.05));
      _obj.position.set(q.x, lo - ROPE.sink, q.z); _obj.rotation.set(0, 0, 0); _obj.scale.set(1, (q.g + ROPE.post - (lo - ROPE.sink)) / ROPE.post, 1); _obj.updateMatrix();
      pg.setMatrixAt(i, _obj.matrix); pg.setColorAt(i, tmpC.setHex(ROPE_POST_COL));
    });
    group.add(cullInst(pg));
    // the rope: per span SUB pieces; height = the straight line between the posts' rope heights less the same sag on every span,
    // lifted only where a hump would bring it under ROPE.clear; a four-sided cord (normals out from its axis), in 200 m tiles
    const SUB = 4, pos = [], nrm = [], idx = [], C = [], r = ROPE.r;
    for (const [a, b] of spans) {
      const P = [];
      for (let k = 0; k <= SUB; k++) {
        const u = k / SUB, x = lerp(a.x, b.x, u), z = lerp(a.z, b.z, u);
        P.push([x, Math.max(lerp(a.g, b.g, u) + ROPE.top - ROPE.sag * 4 * u * (1 - u), gy(x, z) + ROPE.clear), z]);   // lifted only over a hump
      }
      const tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1, sx = -tz / tl, sz = tx / tl;   // side direction (level)
      const ring = [[sx, 0, sz], [0, 1, 0], [-sx, 0, -sz], [0, -1, 0]], v0 = pos.length / 3;
      for (const p of P) for (const n of ring) { pos.push(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r); nrm.push(n[0], n[1], n[2]); }
      for (let k = 0; k < SUB; k++) for (let j = 0; j < 4; j++) {
        const a0 = v0 + k * 4 + j, a1 = v0 + k * 4 + (j + 1) % 4, b0 = a0 + 4, b1 = a1 + 4;
        idx.push(a0, b0, a1, a1, b0, b1);
      }
      C.push(P);
    }
    const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g2.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g2.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    matRope.color.setHex(PALETTE.cream2);
    if (CULL.on) {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of posts) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
      for (const m of cullTiles(g2, matRope, 200, { minX: x0 - 1, maxX: x1 + 1, minZ: z0 - 1, maxZ: z1 + 1 })) { m.name = 'ropeLine'; group.add(m); }
    } else { const m = new THREE.Mesh(g2, matRope); m.name = 'ropeLine'; m.frustumCulled = false; group.add(m); }
    CR.ropes = { posts: posts.map((q) => [q.x, q.g, q.z]), spans: C, top: ROPE.top, post: ROPE.post };   // for tests (rig20/ropes20.js)
    return pg;
  }
  function patronMesh(tpl, cap, mat) {
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', tpl.attributes.position); g2.setAttribute('normal', tpl.attributes.normal); g2.setAttribute('aRig', tpl.attributes.aRig);
    const at = (k, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); g2.setAttribute(k, a); return a; };
    at('iCol0', 3); at('iCol1', 3); at('iCol2', 3); at('iCol3', 3); at('iMisc', 4); at('iMisc2', 4); at('iAct', 3);
    const m = new THREE.InstancedMesh(g2, mat, Math.max(1, cap)); m.frustumCulled = false; m.count = 0;
    return m;
  }
  function patronWrite(m, i, p, mat4) {
    const g2 = m.geometry, A = g2.attributes;
    m.setMatrixAt(i, mat4 || p.m);
    _pc.setHex(p.skin); A.iCol0.setXYZ(i, _pc.r, _pc.g, _pc.b);
    _pc.setHex(p.shirt); A.iCol1.setXYZ(i, _pc.r, _pc.g, _pc.b);
    _pc.setHex(p.pants); A.iCol2.setXYZ(i, _pc.r, _pc.g, _pc.b);
    _pc.setHex(p.hatC); A.iCol3.setXYZ(i, _pc.r, _pc.g, _pc.b);
    A.iMisc.setXYZW(i, p.seed, p.w, p.belly, p.hat); A.iMisc2.setXYZW(i, p.shorts, p.shoe, p.soc || 0, p.style || 0);
    if (p.act) A.iAct.setXYZ(i, p.act[0], p.act[1], p.act[2]); else A.iAct.setXYZ(i, 0, 0, 0);
  }
  function patronDirty(m) { const A = m.geometry.attributes; m.instanceMatrix.needsUpdate = true; for (const k of ['iCol0', 'iCol1', 'iCol2', 'iCol3', 'iMisc', 'iMisc2', 'iAct']) A[k].needsUpdate = true; }

  // called by buildWorld, before the course is painted (the patrons' soft shadows go into the ground)
  function makeCrowd(hole, group, shadows) {
    CR.list = []; CR.ropes = null; CR.far = CR.near = null; CR.n = CR.drawN = 0; CR.hole = hole; CR.paths = null; CR.walk = []; CR.nearSlot = new Map(); CR.nearIdx = []; CR.fixed.clear(); CR.aimKey = ''; CR.chain.length = 0;
    CROWD_U.uRA.value.x = -1; CROWD_U.uRB.value.x = -1; CROWD_U.uHush.value = 0; CROWD_U.uBall.value.w = 0; CR.ballW = 0; CR.hushT = 0;
    const size = crowdSizeFor(G.def, hole); CR.size = size;
    if (!size || crowdTier() <= 0) { setCrowdBed(); return; }
    const t0 = performance.now();
    const local = hole.courseKey === 'little-course';
    const L = placeCrowd(hole, size, local);
    CR.ms = performance.now() - t0;
    if (!L.length) { setCrowdBed(); return; }
    for (const p of L) {
      _pq.setFromAxisAngle(_pv.set(0, 1, 0), p.yaw); _ps.set(p.h, p.h, p.h); p.m = new THREE.Matrix4().compose(_pv.set(p.x, p.y, p.z), _pq, _ps);
      if (!p.walk) shadows.push({ x: p.x, z: p.z, h: (p.style === STYLE.seated ? 0.6 : 0.95) * p.h, r: 0.24 * p.w, e: 0.55, t: 0 });
    }
    CR.list = L; CR.n = L.length; CR.paths = L.path; CR.pathsCart = !!L.cart; CR.walk = [];
    L.forEach((p, i) => { if (p.walk) CR.walk.push(i); });
    if (L.chairs.length) {
      const ch = new THREE.InstancedMesh(GEO.chair, matInst, L.chairs.length); ch.frustumCulled = false;
      L.chairs.forEach((c, i) => { _obj.position.set(c.x, c.y, c.z); _obj.rotation.set(0, c.yaw, 0); _obj.scale.set(1, 1, 1); _obj.updateMatrix(); ch.setMatrixAt(i, _obj.matrix); ch.setColorAt(i, tmpC.setHex(i % 3 ? 0x3d6b4c : 0x23365a)); });
      group.add(ch);
    }
    const far = patronMesh(PAT.far, L.length, matPatronFar), near = patronMesh(PAT.near, 64, matPatronNear);
    L.forEach((p, i) => patronWrite(far, i, p)); patronDirty(far);
    CR.far = far; CR.near = near; group.add(far); group.add(near);
    // grid for the fore check (8 m cells)
    CR.grid = new Map(); L.forEach((p, i) => { const k = Math.floor(p.x / 8) * 65536 + Math.floor(p.z / 8); let a = CR.grid.get(k); if (!a) CR.grid.set(k, a = []); a.push(i); });
    if (size >= 100) buildRopes(hole, group);
    crowdCount(); CR.nearPos.set(1e9, 0, 0); CR.nearT = 0;
    setCrowdBed();
  }
  // how many are drawn: the tier (Full / Light) times the automatic step-down
  function crowdCount() {
    if (!CR.far) return;
    const t = crowdTier(); CR.drawN = Math.max(0, Math.min(CR.n, Math.round(CR.n * t * CR.auto)));
    CR.far.count = CR.drawN; CR.nearPos.set(1e9, 0, 0);
  }
  // the near set: the nearest (up to 64, 32 on Light) within 45 m of the camera, 4 times a second once the camera has moved 3 m
  function pickNear(force) {
    const far = CR.far, near = CR.near; if (!far || !near) return;
    const c = camera.position;
    if (!force && G.time - CR.nearT < 0.25) return;
    if (!force && (c.x - CR.nearPos.x) ** 2 + (c.z - CR.nearPos.z) ** 2 < 9) return;
    CR.nearT = G.time; CR.nearPos.copy(c);
    const cap = save.settings.crowd === 'light' ? 32 : 64, cand = [];
    for (let i = 0; i < CR.drawN; i++) { const p = CR.list[i], d = (p.x - c.x) ** 2 + (p.z - c.z) ** 2; if (d < 2025) cand.push([d, i]); }
    cand.sort((a, b) => a[0] - b[0]);
    const k = Math.min(cap, cand.length); CR.nearIdx = [];
    CR.nearSlot = new Map();
    for (let j = 0; j < k; j++) { const i = cand[j][1]; CR.nearIdx.push(i); CR.nearSlot.set(i, j); patronWrite(near, j, CR.list[i], CR.fixed.get(i)); }
    near.count = k; patronDirty(near);
    const R = k < cand.length ? Math.sqrt((cand[k - 1][0] + cand[k][0]) / 2) : 45;
    matPatronFar.userData.uNear.value.set(c.x, c.z, k ? R : 0, 1);
  }
  // keep-out round the resting ball (3.5 m) and the address camera's corridor (1.2 m): moved or hidden on the CPU, once a shot
  function crowdClear() {
    if (!CR.far) return;
    const b = G.ball, key = Math.round(b.x * 4) + ',' + Math.round(b.z * 4) + ',' + Math.round(G.aim * 40);
    if (key === CR.aimKey) return; CR.aimKey = key;
    const far = CR.far, dx = -Math.sin(addrYaw()), dz = -Math.cos(addrYaw()), back = 13;
    for (const i of CR.fixed.keys()) far.setMatrixAt(i, CR.list[i].m);
    CR.fixed.clear();
    for (let i = 0; i < CR.drawN; i++) {
      const p = CR.list[i], ex = p.x - b.x, ez = p.z - b.z, d = Math.hypot(ex, ez);
      if (d > 20 || p.walk) continue;
      const along = ex * dx + ez * dz, perp = Math.abs(ex * dz - ez * dx);
      if (along > -0.5 && along < back && perp < 1.4) { _ps.set(0.0001, 0.0001, 0.0001); _pq.setFromAxisAngle(_pv.set(0, 1, 0), p.yaw); CR.fixed.set(i, new THREE.Matrix4().compose(_pv.set(p.x, p.y, p.z), _pq, _ps)); }
      else if (d < 3.5) { const k = 3.5 / Math.max(d, 0.01); _pq.setFromAxisAngle(_pv.set(0, 1, 0), p.yaw); _ps.set(p.h, p.h, p.h); CR.fixed.set(i, new THREE.Matrix4().compose(_pv.set(b.x + ex * k, G.hole.height(b.x + ex * k, b.z + ez * k) - 0.03, b.z + ez * k), _pq, _ps)); }
    }
    for (const [i, m] of CR.fixed) far.setMatrixAt(i, m);
    far.instanceMatrix.needsUpdate = true; pickNear(true);
  }
  // a crowd-wide reaction at (x, z): within strongR full, fading to minStr by fadeR
  function crowdReact(clip, x, z, opt) {
    if (!CR.far || !CR.drawN) return;
    const o = opt || {}, A = CROWD_U.uRA.value, Ak = CROWD_U.uRAk.value;
    CROWD_U.uRB.value.copy(A); CROWD_U.uRBk.value.copy(Ak);
    A.set(CLIPS.indexOf(clip), shaderTime.value, x, z); Ak.set(o.r != null ? o.r : 12, o.fade != null ? o.fade : 40, o.min != null ? o.min : 0.25, 0);
    CR.last = { clip, x, z, t: G.time };
    if (o.then) CR.chain.push({ at: G.time + (CLIP_LEN[clip] || 2) - 0.25, clip: o.then, x, z, opt: Object.assign({}, o, { then: null }) });
    if (o.snd) crowdSound(o.snd, o.gain != null ? o.gain : 0.6, x, z, o.rise);
  }
  function crowdSound(name, gain, x, z, rise) {
    if (!CR.drawN) return null;
    const S2 = FEEL.sound.crowd, d = Math.hypot(camera.position.x - x, camera.position.z - z);
    const g = gain * S2.gain * clamp(25 / Math.max(d, 1), S2.distMin, 1) * clamp(0.35 + CR.drawN / 300, 0.35, 1);
    return Snd.crowd(name, g, d > 120 ? 1200 : 0, rise);
  }
  // the murmur bed: louder with the gallery, ducked at address
  function setCrowdBed() { CR.bed = CR.drawN ? FEEL.sound.crowd.murmur * (CR.hole && CR.hole.courseKey === 'augusta' ? 1.6 : 1) * clamp(CR.drawN / 260, 0.25, 1) : 0; Snd.crowdBed(CR.bed, 0.6); }

  // ---- shot hooks (SPEC section 4's reaction map)
  function crowdContact() {
    CR.contactT = G.time; CR.shotFore = false;
    if (!CR.drawN || !G.shot) return;
    const sh = G.shot, b = G.ball;
    if (sh.putt) return;
    const shp = sh.shape;
    if (shp === 'PURE') crowdReact('applaud', b.x, b.z, { r: 16, fade: 36, min: 0, snd: 'applause', gain: 0.55 });
    else if (shp === 'SLICE' || shp === 'HOOK') crowdReact('wince', b.x, b.z, { r: 14, fade: 30, min: 0, snd: 'ooh', gain: 0.35 });
    else crowdReact('clap', b.x, b.z, { r: 14, fade: 30, min: 0, snd: 'clap', gain: 0.4 });
  }
  function crowdEvent(e) {
    if (!CR.drawN || !G.shot) return;
    const b = G.ball;
    if (e.type === 'tree') { if (!G.shot.treeR) { G.shot.treeR = true; crowdReact('wince', b.x, b.z, { r: 18, fade: 40, min: 0, snd: 'ooh', gain: 0.4 }); } }
    else if (e.type === 'lip') { crowdReact('groan', b.x, b.z, { r: 16, fade: 45, min: 0.3, snd: 'aww', gain: 0.75 }); G.shot.lipR = true; }
    else if (e.type === 'water') crowdReact('groan', b.x, b.z, { r: 20, fade: 50, min: 0.2, snd: 'groan', gain: 0.6 });
    else if (e.type === 'bounce' && e.surf === S.SAND && !G.shot.sandR) { G.shot.sandR = true; crowdReact('groan', b.x, b.z, { r: 10, fade: 25, min: 0, snd: 'aww', gain: 0.3 }); }
  }
  // per frame in flight: a ball passing within 6 m of the gallery, low enough to worry them ("fore")
  function crowdFlight() {
    if (!CR.drawN || !G.shot || CR.shotFore) return;
    const b = G.ball; if (b.y - G.hole.height(b.x, b.z) > 9) return;
    const cx = Math.floor(b.x / 8), cz = Math.floor(b.z / 8);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const a = CR.grid.get((cx + i) * 65536 + cz + j); if (!a) continue;
      for (const k of a) { if (k >= CR.drawN) continue; const p = CR.list[k]; if ((p.x - b.x) ** 2 + (p.z - b.z) ** 2 < 36) { CR.shotFore = true; G.shot.fore = true; crowdReact('duck', b.x, b.z, { r: 6, fade: 8, min: 0, snd: 'gasp', gain: 0.6 }); return; } }
    }
  }
  // the putt heading for the cup: a rising "ooh" (its loudness follows closeness)
  function crowdPuttWatch() {
    if (!CR.drawN || !G.shot || !G.shot.putt || G.shot.oohR) return;
    const b = G.ball, h = G.hole, d = Math.hypot(b.x - h.pin.x, b.z - h.pin.z), v = Math.hypot(b.vx, b.vz);
    const start = Math.hypot(G.shot.sx - h.pin.x, G.shot.sz - h.pin.z);
    if (start > 3 && d < 1.6 && v > 0.25 && ((h.pin.x - b.x) * b.vx + (h.pin.z - b.z) * b.vz) > 0) { G.shot.oohR = true; CR.ooh = crowdSound('ooh', 0.5 * clamp(start / 8, 0.4, 1), h.pin.x, h.pin.z, 0.5); }
  }
  function crowdShotEnd(lie, stuck) {
    if (CR.ooh && G.ball.state !== 'holed') { CR.ooh.stop(0.2); CR.ooh = null; }
    if (!CR.drawN || !G.shot) return;
    const sh = G.shot, b = G.ball, h = G.hole;
    if (b.state === 'holed') return;   // the hole-out reaction comes from finishHole
    if (b.state === 'water') return;
    if (lie === S.OB) { crowdReact('wince', b.x, b.z, { r: 12, fade: 30, min: 0, snd: 'groan', gain: 0.3 }); return; }
    if (sh.putt) {
      const start = Math.hypot(sh.sx - h.pin.x, sh.sz - h.pin.z);
      if (sh.lipR) return;
      if (start < 1.6) crowdReact('groan', h.pin.x, h.pin.z, { r: 14, fade: 40, min: 0.3, snd: 'aww', gain: 0.5 });
      else if (sh.miss >= 2.5) crowdReact('wince', h.pin.x, h.pin.z, { r: 10, fade: 30, min: 0.15 });
      return;
    }
    const dPin = Math.hypot(b.x - h.pin.x, b.z - h.pin.z);
    if (lie === S.GREEN && sh.lie !== S.GREEN && dPin < 3) crowdReact('applaud', h.pin.x, h.pin.z, { r: 18, fade: 50, min: 0.3, snd: 'applause', gain: 0.8 });
    else if (lie === S.GREEN && sh.lie !== S.GREEN) crowdReact('clap', h.pin.x, h.pin.z, { r: 16, fade: 45, min: 0.25, snd: 'clap', gain: 0.5 });
    else if (lie === S.ROUGH && (sh.shape === 'SLICE' || sh.shape === 'HOOK' || sh.fore)) crowdReact('point', b.x, b.z, { r: 10, fade: 16, min: 0 });
  }
  function crowdHoled(score, rel, picked) {
    if (CR.ooh) { CR.ooh = null; }
    if (!CR.drawN || picked) return;
    const sh = G.shot, h = G.hole, long = sh && (!sh.putt || Math.hypot(sh.sx - h.pin.x, sh.sz - h.pin.z) >= 6);
    if (score === 1 || rel <= -2) crowdReact('cheer', h.pin.x, h.pin.z, { r: 400, fade: 500, min: 1, snd: 'cheer', gain: 1.15, then: 'applaud' });
    else if (long) crowdReact('cheer', h.pin.x, h.pin.z, { r: 24, fade: 60, min: 0.35, snd: 'cheer', gain: 0.9, then: 'applaud' });
    else if (rel === -1) crowdReact('applaud', h.pin.x, h.pin.z, { r: 20, fade: 50, min: 0.3, snd: 'applause', gain: 0.75 });
    else if (rel === 0) crowdReact('clap', h.pin.x, h.pin.z, { r: 18, fade: 45, min: 0.25, snd: 'clap', gain: 0.55 });
  }

  // ---- per frame: hush, track, chained moves, the near set, the murmur, Augusta's far-off roars, the automatic step-down
  function updateCrowd(dt) {
    if (!CR.far) return;
    pBeg('crowd');
    const m = G.mode, atRest = m === 'aim' || m === 'swing' || m === 'impact';
    // round 17.1: the whole gallery hushes for the swing; at address only those within 40 m of the ball watch you
    const hushOn = m === 'swing' || m === 'impact' || (m === 'flight' && G.time - CR.contactT < 0.3);
    const U = CROWD_U.uHush; U.value = clamp(U.value + (hushOn ? dt / 0.35 : -dt / 0.3), 0, 1);
    const UA = CROWD_U.uAim.value; UA.w = clamp(UA.w + (atRest ? dt / 0.8 : -dt / 0.5), 0, 1); UA.x = G.ball.x; UA.y = G.ball.z; UA.z = 40;
    stepWalkers(dt);
    const tracking = m === 'flight' || (m === 'settle' && G.timer > 0.6);
    if (!G.crowdCam) CR.ballW = clamp(CR.ballW + (tracking ? dt / 0.3 : -dt / 0.8), 0, 1);   // round 17.2: held while the crowd cam looks
    const bv = CROWD_U.uBall.value; bv.set(G.ip.x != null ? ballMesh.position.x : G.ball.x, ballMesh.position.y, ballMesh.position.z, CR.ballW);
    for (let i = CR.chain.length - 1; i >= 0; i--) { const c = CR.chain[i]; if (G.time >= c.at) { CR.chain.splice(i, 1); crowdReact(c.clip, c.x, c.z, c.opt); } }
    if (atRest) crowdClear();
    pickNear(false);
    Snd.crowdBed(CR.bed * (atRest ? 0.15 : 1), atRest ? 0.25 : 0.5);
    if (CR.hole.courseKey === 'augusta' && (m === 'intro' || m === 'settle')) {
      if (!CR.roarT) CR.roarT = G.time + 20 + Math.random() * 40;
      if (G.time > CR.roarT) { CR.roarT = G.time + 45 + Math.random() * 75; Snd.crowd('cheer', 0.12 * FEEL.sound.crowd.gain, 700); }
    }
    // the step-down: read the frame cadence for 2 s, then if the smoothed frame time stays over 1.2x it for 3 s, thin the crowd
    const P = CR.pace, ms = dt * 1000;
    if (ms > 0 && ms < 200) {
      if (P.t < 2) { P.t += dt; P.n++; P.sum += ms; if (P.t >= 2) { P.cad = P.sum / P.n < 22 ? 16.7 : 33.3; P.sm = P.cad; } }
      else if (m !== 'menu' && m !== 'card' && !G.paused) {
        P.sm += (ms - P.sm) * 0.05;
        if (P.sm > 1.2 * P.cad) P.slow += dt; else P.slow = Math.max(0, P.slow - dt * 2);
        if (P.slow > 3 && CR.auto > 0.25) { CR.auto = CR.auto > 0.5 ? 0.5 : 0.25; P.slow = 0; crowdCount(); setCrowdBed(); CR.autoMsg = ' (auto)'; }
      }
    }
    pEnd('crowd');
  }
  // Pause -> Crowd: Full / Light / Off, mid-hole
  function crowdRebuild() {
    if (CR.far) { crowdCount(); if (!CR.drawN) CR.near.count = 0; setCrowdBed(); return; }
    if (save.settings.crowd === 'off' || !G.hole || !world.group) return;
    makeCrowd(G.hole, world.group, []); renderer.compile(scene, camera);
  }
  // round 17.1: walkers stroll the gallery path, stop and watch when you address the ball near them or the ball is in the air,
  // and turn back at the path's ends after a short wait
  const _wm = new THREE.Matrix4();
  function stepWalkers(dt) {
    if (!CR.walk.length || !CR.far) return;
    const U = CROWD_U, ax = U.uAim.value.x, az = U.uAim.value.y, b = G.ball;
    let dirtyF = false, dirtyN = false;
    for (const i of CR.walk) {
      if (i >= CR.drawN) continue;
      const p = CR.list[i], w = p.walk, seg = w.seg;
      const aimW = U.uAim.value.w * (1 - E.smoothstep(24, 40, Math.hypot(p.x - ax, p.z - az)));
      const att = Math.max(U.uHush.value, aimW, U.uBall.value.w), go = 1 - att;
      if (w.wait > 0) { w.wait -= dt; if (w.wait <= 0) w.dir = -w.dir; continue; }
      if (go < 0.02) continue;
      const i0 = Math.floor(w.u), a = seg[i0], c = seg[Math.min(i0 + 1, seg.length - 1)], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      w.u += w.dir * w.v * go * dt / L;
      if (w.u <= 0 || w.u >= seg.length - 1) { w.u = clamp(w.u, 0, seg.length - 1.001); w.wait = 1 + Math.random() * 3; }
      const j = Math.floor(w.u), f = w.u - j, q0 = seg[j], q1 = seg[Math.min(j + 1, seg.length - 1)];
      const dx = q1[0] - q0[0], dz = q1[1] - q0[1], l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l;
      p.x = q0[0] + dx * f + nx * w.side; p.z = q0[1] + dz * f + nz * w.side; p.y = G.hole.height(p.x, p.z) - 0.03;
      p.yaw = Math.atan2(dx * w.dir, dz * w.dir);
      // never in the camera's line at address
      const ex = p.x - b.x, ez = p.z - b.z, yx = -Math.sin(addrYaw()), yz = -Math.cos(addrYaw()), al = ex * yx + ez * yz, pe = Math.abs(ex * yz - ez * yx);
      const hide = G.mode !== 'flight' && al > -0.5 && al < 13 && pe < 1.4;
      _pq.setFromAxisAngle(_pv.set(0, 1, 0), p.yaw); const k = hide ? 0.0001 : p.h; _ps.set(k, k, k); p.m.compose(_pv.set(p.x, p.y, p.z), _pq, _ps);
      CR.far.setMatrixAt(i, p.m); dirtyF = true;
      const sl = CR.nearSlot.get(i); if (sl != null) { CR.near.setMatrixAt(sl, p.m); dirtyN = true; }
    }
    if (dirtyF) CR.far.instanceMatrix.needsUpdate = true;
    if (dirtyN) CR.near.instanceMatrix.needsUpdate = true;
  }
  function crowdHoleStart() { CR.pace.t = 0; CR.pace.n = 0; CR.pace.sum = 0; CR.pace.slow = 0; CR.roarT = 0; Bub.holeStart(); }

  /* ---- speech bubbles (patrons SPEC section 6; pacing from the crowd bank's pacing.json) ---- */
  const Bub = (() => {
    const bank = window.CrowdBank || null;
    const S0 = { count: 0, per: 6, holeN: 0, holeBig: false, lastT: -99, lastStroke: -9, stroke: 0, events: 0, idleDone: false, shown: new Set(), introDone: false, plan: null };
    // round 20 (Taylor, Dec 27: "roughly every other hole... randomized"): which holes get a line, one hole of each pair (1-2, 3-4, ...),
    // picked by a generator seeded with the round, so it's never every hole and never more than two quiet holes in a row; a 9th or
    // 18th odd hole out gets one half the time. On a chatter hole one ordinary line comes, at the first moment that draws one (the
    // chance is raised: PLAN.k x the bank's, at least PLAN.min) or, failing that, at the hole-out. Big moments (BIG) speak on any hole.
    // Readability: a line holds the settle and hole-out timers until it has been read (readT by its length), a tap during the settle
    // brings a waiting line forward instead of dropping it, and a tap only closes a line once readT has passed
    const PLAN = { k: 2.5, min: 0.35 }, readT = (t) => clamp(0.9 + 0.045 * t.length, 1.4, 2.4), showT = (t) => clamp(1.6 + 0.05 * t.length, 2.2, 3.6);
    function makePlan(n) {
      let h = 2166136261; for (const ch of String((G.def && G.def.seed) || 'q') + '|' + ((save.stats && save.stats.rounds) || 0)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
      const r = E.mulberry32(h), plan = [];
      for (let i = 0; i < n; i += 2) { if (i + 1 < n) { const a = r() < 0.5; plan.push(a, !a); } else plan.push(r() < 0.5); }
      return plan;
    }
    const chatterHole = () => !!(st.plan && st.plan[G.holeIdx || 0]);
    let st = Object.assign({}, S0), cur = [], queue = [];
    const BIG = new Set(['hio', 'eagle', 'chip_in', 'putt_long_made']);
    const why = {};   // the last speaker search, for tests
    function layers(key) {
      if (!bank || !CR.hole) return [];
      const ck = CR.hole.courseKey, map = bank.map[ck] || {}, C = map.course ? bank.courses[map.course] : null, R = map.region ? bank.regions[map.region] : null;
      const hn = String((G.holeIdx || 0) + 1);
      return [[C && C.holes[hn] && C.holes[hn][key], 4, true], [C && C.pools[key], 2.5], [R && R[key], 1.5], [bank.base[key], 1]].filter((l) => l[0] && l[0].length);
    }
    const txt = (x) => (typeof x === 'string' ? x : x[0]), tagsOf = (x) => (typeof x === 'string' ? '' : x[1] || '');
    function pick(key, big) {
      const Ls = layers(key); if (!Ls.length) return null;
      const seen = new Set(save.crowdSeen || []), holeMatch = Ls.some((l) => l[2]);
      const usable = (x, ignoreSeen) => {
        const t = txt(x), tg = tagsOf(x);
        if (st.shown.has(t) || (!ignoreSeen && seen.has(t))) return false;
        if (tg.indexOf('strong') >= 0 && !big && !holeMatch) return false;
        if (tg.indexOf('event') >= 0 && st.events >= 3) return false;
        return true;
      };
      for (const ign of [false, true]) {
        const opts = Ls.map((l) => [l[0].filter((x) => usable(x, ign)), l[1]]).filter((l) => l[0].length);
        if (!opts.length) continue;
        let tot = 0; for (const o of opts) tot += o[1];
        let r = Math.random() * tot, L = opts[0]; for (const o of opts) { r -= o[1]; if (r <= 0) { L = o; break; } }
        return L[0][Math.floor(Math.random() * L[0].length)];
      }
      return null;
    }
    // round 17.2: Patron chatter is 'cam' (the crowd cam: a quick cut to the patron who speaks), 'bubbles' (round 17's) or 'off'
    function mode() { const c = save.settings.chatter; return c === false || c === 'off' ? 'off' : c === 'bubbles' ? 'bubbles' : 'cam'; }
    function on() { return !!bank && mode() !== 'off' && CR.drawN > 0; }
    // offer a moment: key from the stroke's priority list, then the chance, budget and spacing rules decide
    function offer(key, opt) {
      if (!key || !on()) return false;
      const o = opt || {}, big = BIG.has(key), P = bank.chance;
      if (o.force) { const line = pick(key, true); if (line) queue.push({ at: G.time + (o.delay || 0), line, key, big: true, two: o.two }); return !!line; }   // tests
      if (!big && (!chatterHole() || st.holeN >= 1)) return false;   // round 20: one ordinary line on a chatter hole (PLAN)
      if (st.holeN >= 2) return false;
      // the crowd cam cuts only after a shot (never in the flyover or at address), at most once a hole but for a big moment
      if (mode() === 'cam' && (key === 'intro' || key === 'idle' || (st.camN >= 1 && !big))) return false;
      if (!big && G.time - st.lastT < 12) return false;
      if (!big && o.stroke && !o.last && st.lastStroke === st.stroke - 1) return false;
      let ch = (o.first ? P.first_hole_intro : P[key]) || 0;
      if (!big && key !== 'intro' && key !== 'idle') ch = o.last ? 1 : Math.max(PLAN.min, Math.min(1, ch * PLAN.k));   // round 20: a chatter hole speaks
      if (Math.random() >= ch) return false;
      const line = pick(key, big); if (!line) return false;
      queue.push({ at: G.time + (mode() === 'cam' ? Math.min(o.delay != null ? o.delay : 0.4, o.holed ? 1.0 : 0.6) : (o.delay != null ? o.delay : 0.4)), line, key, big, two: (key === 'hio' || key === 'eagle') });
      return true;
    }
    // stroke keys (pacing.json which_key), read once the ball settles
    function strokeKey(sh, lie, b, h) {
      if (!sh) return '';
      const calls = sh.calls || [], has = (k) => calls.indexOf(k) >= 0;
      if (sh.putt) {
        if (b.state === 'holed') return '';
        if (sh.lipR || b.lipped || b.hung) return 'lipout';   // round 20: or it hung on the lip and stayed out
        if (has('longPutt')) return 'putt_long';
        if (has('shortPutt')) return 'putt_short';
        return '';
      }
      if (b.state === 'water') return 'water';
      if (lie === S.OB) return 'ob';
      if (sh.fore) return 'fore';
      if (has('wild')) return 'wild';
      if (sh.tree) return 'tree';
      if (has('stuck')) return 'stuck';
      if (lie === S.SAND) return 'bunker';
      for (const [c, k] of [['yank', 'yank'], ['slice', 'slice'], ['hook', 'hook'], ['fat', 'fat'], ['thin', 'thin'], ['longDrive', 'long_drive'], ['pure', 'pure']]) if (has(c)) return k;
      const dFrom = Math.hypot(sh.sx - h.pin.x, sh.sz - h.pin.z);
      if (sh.lie !== S.TEE && sh.lie !== S.GREEN && dFrom <= (sh.reach || 0) * 1.15) return lie === S.GREEN ? 'green_hit' : 'green_miss';
      if (sh.lie === S.TEE && h.par >= 4) return lie === S.FAIRWAY ? 'fairway' : lie === S.ROUGH ? 'rough' : '';
      return '';
    }
    function shotEnd(lie) {
      st.stroke++; st.holdT = 0;
      if (!on()) return;
      const sh = G.shot, key = strokeKey(sh, lie, G.ball, G.hole);
      if (key && offer(key, { stroke: true, callout: sh && sh.calls && sh.calls.length > 0, delay: sh && sh.calls && sh.calls.length ? 1.2 : 0.4 })) st.lastStroke = st.stroke;
    }
    function holed(score, rel) {
      st.stroke++; st.holdT = 0;
      if (!on()) return;
      const sh = G.shot, h = G.hole;
      let k = '';
      if (score === 1) k = 'hio';
      else if (sh && !sh.putt) k = 'chip_in';
      else if (sh && Math.hypot(sh.sx - h.pin.x, sh.sz - h.pin.z) >= 6) k = 'putt_long_made';
      else k = 'putt_made';
      if (score !== 1 && rel <= -2) k = 'eagle';
      else if (k === 'putt_made' && rel === -1) k = 'birdie';
      else if (k === 'putt_made' && rel >= 2) k = 'double';
      if (offer(k, { stroke: true, delay: 0.7, holed: true, last: true })) { st.lastStroke = st.stroke; return; }
      // round 20: a chatter hole still without its line takes the score's (the stroke-spacing rule doesn't apply to the last chance)
      const sk = rel === 0 ? 'par' : rel === 1 ? 'bogey' : rel >= 2 ? 'double' : rel === -1 ? 'birdie' : '';
      if (sk && sk !== k && (st.lastStroke !== st.stroke - 1 || (chatterHole() && !st.holeN))) { if (offer(sk, { delay: 0.9, holed: true, last: true })) st.lastStroke = st.stroke; }
    }
    function holeStart() {
      if (G.holeIdx === 0 || !st.roundKey || st.roundKey !== (G.def && G.def.seed)) { st = Object.assign({}, S0, { shown: new Set(), roundKey: G.def && G.def.seed }); st.plan = makePlan(G.round ? G.round.holes.length : 18); st.per = st.plan.filter(Boolean).length; }
      st.holeN = 0; st.camN = 0; st.idleDone = false; st.introDone = false; st.aimT = 0; queue.length = 0; cur.length = 0; camEnd();
    }
    function remember(t) { const a = save.crowdSeen || (save.crowdSeen = []); a.push(t); if (a.length > 120) a.splice(0, a.length - 120); }
    // who speaks: a visible patron's head inside the safe band, clear of the ball and the distance label, nearest first
    function bandTop() {
      let y = safeTop() + 166;
      for (const id of ['toast', 'banner']) { const e = $(id); if (e && e.classList.contains('show')) { const r = e.getBoundingClientRect(); if (r.height > 0 && r.height < VH * 0.4 && r.top < VH * 0.5) y = Math.max(y, r.bottom + 8); } }
      return y;
    }
    // ---- round 26 (Taylor: "sometimes it like pops up over their head, like overlapping the person ... a little bit cleaner, a
    // little bit more polished"; earlier: next to the people): the bubble sits BESIDE the speaker's head, comic style, never over
    // their head or body. figAt gives the speaker's figure on screen: the head top (1.78 h), the mouth (1.58 h) and a hull that
    // takes in the arms (a cheer raises the hands to about 2.05 h and 0.5 h out; a point keeps them within 0.32 h). fits tries
    // the side of the head toward the screen's middle, then the other side (each in the normal box, then a narrower, taller one),
    // then above the hull with a clear gap, and scores them by order, by other patrons' heads covered and by how far the box had
    // to move from its ideal spot; the side once chosen is kept while it still fits (no jumping), and draw eases the box's offset
    // from the head so a clamp never snaps it
    const _h = new V3();
    function headAt(p) { _h.set(p.x, p.y + 1.78 * p.h, p.z).project(camera); return _h.z < 1 && _h.z > -1 ? [(_h.x * 0.5 + 0.5) * VW, (0.5 - _h.y * 0.5) * VH] : null; }
    const shown = (p) => { const e = p.m && p.m.elements; return !e || e[0] * e[0] + e[1] * e[1] + e[2] * e[2] > 1e-4; };   // not hidden out of the address line
    function figAt(p, big) {
      _h.set(p.x, p.y + 1.78 * p.h, p.z).applyMatrix4(camera.matrixWorldInverse); const dep = -_h.z; if (dep < 0.05) return null;
      _h.applyMatrix4(camera.projectionMatrix); if (!(_h.z < 1 && _h.z > -1)) return null;
      const hx = (_h.x * 0.5 + 0.5) * VW, hy = (0.5 - _h.y * 0.5) * VH, s = p.h * VH / (2 * Math.tan(camera.fov * D2R / 2) * dep);   // px a model metre
      const hw = Math.max(3, (big ? 0.5 : 0.32) * s);
      return { hx, hy, s, my: hy + 0.2 * s, x0: hx - hw, x1: hx + hw, y0: hy - Math.max(2, (big ? 0.28 : 0.05) * s), y1: hy + 1.78 * s };
    }
    // other patrons' heads on screen (for the score), the speaker left out
    function headsNear(except) {
      const out = [], c = camera.position;
      for (let i = 0; i < CR.drawN; i++) { if (i === except || CR.fixed.has(i)) continue; const p = CR.list[i]; if ((p.x - c.x) ** 2 + (p.z - c.z) ** 2 > 4900 || !shown(p)) continue; const hp = headAt(p); if (hp && hp[0] > -20 && hp[0] < VW + 20 && hp[1] > -20 && hp[1] < VH + 20) out.push(hp); }
      return out;
    }
    function fits(F, lays, avoid, cam, keep, heads) {
      const top = bandTop(), bot = VH - safeBottom() - 90;
      if (!F || F.hx < 12 || F.hx > VW - 12 || F.hy > bot || F.hy < 0) return null;
      const bs = cam ? null : ballScreen(); if (bs && Math.hypot(bs[0] - F.hx, bs[1] - F.hy) < 60) return null;
      const dl = cam ? null : G.distLabel, gx = clamp(0.04 * F.s, 6, 12);
      const ok = (x, y, w, h) => {
        if (x < 12 || x + w > VW - 12 || y < top || y + h > bot) return false;
        if (x < F.x1 + 2 && x + w > F.x0 - 2 && y < F.y1 + 2 && y + h > F.y0 - 2) return false;   // the speaker
        for (const a of avoid) if (x < a.x + a.w + 6 && x + w + 6 > a.x && y < a.y + a.h + 6 && y + h + 6 > a.y) return false;
        // the ball clear of the box and of the tail's reach to the head; the distance label clear of the box
        if (bs && bs[0] > Math.min(x, F.hx) - 24 && bs[0] < Math.max(x + w, F.hx) + 24 && bs[1] > Math.min(y, F.hy) - 24 && bs[1] < Math.max(y + h, F.my) + 24) return false;
        if (dl && dl.x != null && dl.box && dl.box[0] < x + w + 12 && dl.box[2] > x - 12 && dl.box[1] < y + h + 12 && dl.box[3] > y - 12) return false;
        return true;
      };
      const tryKind = (kind, Ls) => {
        if (kind === 'above') {
          const L = Ls[0], w = L.w, h = L.h, x = clamp(F.hx - w / 2, 12, VW - 12 - w), y = F.y0 - 8 - h;
          return ok(x, y, w, h) ? { x, y, kind, lay: L, shift: Math.abs(x - (F.hx - w / 2)) } : null;
        }
        for (const L of Ls) {
          const w = L.w, h = L.h, x = kind === 'R' ? F.x1 + gx : F.x0 - gx - w, y0 = F.hy - 0.6 * h, y = clamp(y0, top, bot - h);
          if (Math.abs(y - y0) > 120) continue;
          if (ok(x, y, w, h)) return { x, y, kind, lay: L, shift: Math.abs(y - y0) };
        }
        return null;
      };
      if (keep) { const r = tryKind(keep.kind, [keep.lay]); if (r) return r; }
      const order = F.hx < VW / 2 ? ['R', 'L', 'above'] : ['L', 'R', 'above'];
      let best = null, bsc = 1e9;
      order.forEach((k, o) => {
        const r = tryKind(k, k === 'above' ? [lays[0]] : lays); if (!r) return;
        let n = 0; if (heads) for (const hp of heads) if (hp[0] > r.x - 2 && hp[0] < r.x + r.lay.w + 2 && hp[1] > r.y - 2 && hp[1] < r.y + r.lay.h + 6) n++;
        const sc = o + 1.5 * Math.min(n, 4) + r.shift / 80 + (r.lay !== lays[0] ? 0.3 : 0);
        if (sc < bsc) { bsc = sc; best = r; }
      });
      return best;
    }
    // the box for a line: the normal one (lines up to 150 px, two at most, as before) and a narrower one for beside a big head
    // (up to 106 px a line, four lines at most; null when a word won't fit)
    function layout(line, maxW, maxL) {
      fx.font = '600 13px Archivo, system-ui, sans-serif';
      const words = line.split(' '), lines = []; let s = '';
      for (const w of words) { const t = s ? s + ' ' + w : w; if (fx.measureText(t).width > (maxW || 150) && s) { lines.push(s); s = w; } else s = t; }
      if (s) lines.push(s);
      if (maxL && (lines.length > maxL || Math.max(...lines.map((t) => fx.measureText(t).width)) > maxW + 8)) return null;
      const L = lines.slice(0, maxL || 2), w = Math.min(168, Math.ceil(Math.max(...L.map((t) => fx.measureText(t).width))) + 18), h = L.length * 16 + 12;
      return { lines: L, w, h };
    }
    function lays(line) { const a = layout(line), b = layout(line, 106, 4); return b && b.w < a.w - 20 ? [a, b] : [a]; }
    function speak(q, only) {
      if (G.mode === 'swing' || G.paused || G.mode === 'card' || G.mode === 'menu' || !CR.drawN) return false;
      if (st.shown.has(txt(q.line))) { q.line = pick(q.key, q.big); if (!q.line) return false; }   // picked earlier, shown since
      why.head = 0; why.fit = 0; why.tries = (why.tries || 0) + 1;
      camera.updateMatrixWorld();
      const Ls = lays(txt(q.line)), lay = Ls[0], avoid = cur.map((c) => c.box).filter(Boolean), c = camera.position, cand = [], big = !!q.big;
      const half = q.second && cur.length ? (cur[cur.length - 1].hx < VW / 2 ? 1 : -1) : 0;
      for (let i = 0; i < CR.drawN; i++) {
        if (CR.fixed.has(i) || (only != null && i !== only)) continue;
        const p = CR.list[i], d = (p.x - c.x) ** 2 + (p.z - c.z) ** 2; if (d > 4900 || (d < 9 && only == null)) continue;
        if (!shown(p)) continue;   // round 26: hidden out of the address line
        const F = figAt(p, big); if (!F) { why.head++; continue; }
        if (half && (F.hx - VW / 2) * half < 0) continue;
        const f = fits(F, Ls, avoid, !!G.crowdCam); if (!f) { why.fit++; why.last = [Math.round(F.hx), Math.round(F.hy)]; continue; }
        cand.push([d, i, F, f]);
      }
      if (!cand.length && only != null) return false;
      if (!cand.length) {
        // the hole-out camera looks down at the cup with the gallery out of frame: a voice from the gallery, at the screen's
        // side toward the nearest patron, its tail pointing off the edge (only for the hole's own moments, never at address)
        if (G.mode !== 'holed') return false;
        let bi = -1, bd = 1e18; for (let i = 0; i < CR.drawN; i++) { const p = CR.list[i], d = (p.x - c.x) ** 2 + (p.z - c.z) ** 2; if (d < bd) { bd = d; bi = i; } }
        if (bi < 0 || bd > 6400) return false;
        const p = CR.list[bi]; _h.set(p.x - c.x, 0, p.z - c.z); const rt = new V3().setFromMatrixColumn(camera.matrixWorld, 0);
        let side = _h.dot(rt) >= 0 ? 1 : -1; if (half) side = half;
        const top = bandTop() + 6 + (avoid.length ? avoid[avoid.length - 1].h + 10 : 0), x0 = side > 0 ? VW - 14 - lay.w : 14;
        if (top + lay.h > VH - safeBottom() - 90) return false;
        cand.push([bd, bi, null, { x: x0, y: top, edge: side }]);
      }
      cand.sort((a, b) => a[0] - b[0]);
      const [, i, F] = cand[Math.floor(Math.random() * Math.min(3, cand.length))], t = txt(q.line), p = CR.list[i];
      // round 26: for the one who speaks, the spot is chosen again with the other patrons' heads counted (the cheapest first)
      let f = cand.find((x) => x[1] === i)[3]; if (F) f = fits(F, Ls, avoid, !!G.crowdCam, null, headsNear(i)) || f;
      const L = f.lay || lay, dur = showT(t);   // round 20: longer for longer lines (it was min(3.2, 1.6 + 0.04 x length))
      cur.push({ t0: G.time, dur, read: readT(t), i, big, lay: L, kind: f.kind || null, hx: F ? F.hx : f.x + (f.edge > 0 ? L.w : 0), hy: F ? F.hy : null, F, edge: f.edge || 0, box: { x: f.x, y: f.y, w: L.w, h: L.h }, ox: F ? f.x - F.hx : 0, oy: F ? f.y - F.hy : 0, lt: G.time, pop: G.time, out: null });
      st.shown.add(t); remember(t); st.count++; st.holeN++; st.lastT = G.time; if (tagsOf(q.line).indexOf('event') >= 0) st.events++;
      p.act = [CLIPS.indexOf(q.big ? 'cheer' : 'point'), shaderTime.value, 1];
      const j = CR.nearIdx.indexOf(i); if (j >= 0) { CR.near.geometry.attributes.iAct.setXYZ(j, p.act[0], p.act[1], 1); CR.near.geometry.attributes.iAct.needsUpdate = true; }
      if (q.two) queue.push({ at: G.time + 0.5, line: pick(q.key, true) || null, key: q.key, big: true, second: true });
      return true;
    }
    function step() {
      if (!on()) { cur.length = 0; queue.length = 0; if (G.crowdCam) camEnd(); return; }
      const cm = mode() === 'cam';
      for (let k = queue.length - 1; k >= 0; k--) {
        const q = queue[k]; if (G.time < q.at) continue;
        if (cm && !q.second && !G.crowdCam) { if (G.mode === 'settle' || G.mode === 'holed') { if (q.line && !camStart(q)) speak(q); } queue.splice(k, 1); continue; }   // speak(q): no clear patron to cut to
        if (cm && !q.second && G.crowdCam) continue;   // one cut at a time
        queue.splice(k, 1); if (q.line) speak(q);
      }
      if (G.crowdCam) camStep();
      // intro: during the hole flyover, after the HOLE banner
      if (G.mode === 'intro' && !st.introDone && G.timer > 2.2) { st.introDone = true; offer('intro', { first: G.holeIdx === 0, delay: 0 }); }
      // idle: sitting at address, no touch for 6 s, 25 s since the last bubble, once a hole
      if (G.mode === 'aim' && !G.press && !G.aimDrag) { st.aimT = (st.aimT || 0) + G.lastDt; if (!st.idleDone && st.aimT > 6 && G.time - st.lastT > 25) { st.idleDone = true; offer('idle', { delay: 0 }); } }
      else st.aimT = 0;
    }
    // ---- round 17.2: the crowd cam. A cut to a patron near the action (the ball after a shot, the cup at a hole-out), the
    // bubble by their head, then a cut back; the settle or hole-out timer waits meanwhile. A tap skips it
    function camStart(q) {
      const h = G.hole, b = G.ball, spot = G.mode === 'holed' ? h.pin : b, c = [];
      for (let i = 0; i < CR.drawN; i++) { const p = CR.list[i]; if (p.walk || CR.fixed.has(i)) continue; const d = Math.hypot(p.x - spot.x, p.z - spot.z); if (d < 60) c.push([d, i]); }
      c.sort((a, b2) => a[0] - b2[0]);
      for (const [, i] of c.slice(0, 14).sort(() => Math.random() - 0.5)) {
        const p = CR.list[i], yaw = p.yaw + (p.soc || 0) * (1 - CR.ballW), fx2 = Math.sin(yaw), fz2 = Math.cos(yaw), rx = fz2, rz = -fx2;
        const D = 4.3, cx = p.x + fx2 * D + rx * 0.9, cz = p.z + fz2 * D + rz * 0.9;
        // a clear view: nobody within 0.6 m of the line from the camera to them, and the camera on open ground
        let clear = h.surface(cx, cz) !== S.WATER;
        for (let j = 0; clear && j < CR.drawN; j++) { if (j === i) continue; const o = CR.list[j], ox = o.x - cx, oz = o.z - cz, L2 = (p.x - cx) ** 2 + (p.z - cz) ** 2; if (ox * ox + oz * oz < 1.4) { clear = false; break; } if (ox * ox + oz * oz > L2 + 4) continue; const t = clamp((ox * (p.x - cx) + oz * (p.z - cz)) / L2, 0, 1); if (Math.hypot(ox - (p.x - cx) * t, oz - (p.z - cz) * t) < 0.6) clear = false; }
        for (const t of h.treesNear(cx, cz)) if (Math.hypot(t.x - cx, t.z - cz) < (t.trunkR || 0.3) + 0.8) clear = false;
        if (!clear) continue;
        const gy = Math.max(h.height(cx, cz), p.y);
        G.freeCam = { pos: new V3(cx, gy + 1.75, cz), look: new V3(p.x - rx * 0.2, p.y + 1.25 * p.h, p.z - rz * 0.2) };
        G.crowdCam = { i, q, t0: G.time, talk: false };
        CR.nearT = -1; CR.nearPos.set(1e9, 0, 0); st.camN = (st.camN || 0) + 1;
        showHUD(false);   // the shot label and the hole banner stay up over the cut
        return true;
      }
      return false;
    }
    function camStep() {
      const cc = G.crowdCam;
      if (!cc.talk && G.time - cc.t0 > 0.06) { cc.talk = true; if (!speak(cc.q, cc.i)) { camEnd(); return; } }
      if (cc.talk && !cur.length && !queue.some((q) => q.second)) camEnd();
      else if (G.time - cc.t0 > 6) camEnd();
    }
    function camEnd() { if (!G.crowdCam) return; G.crowdCam = null; G.freeCam = null; cur.length = 0; queue.length = 0; CR.nearT = -1; CR.nearPos.set(1e9, 0, 0); if (G.mode === 'settle' || G.mode === 'holed') showHUD(true); }
    function skip() { for (const c of cur) if (!c.out) c.out = G.time; camEnd(); }
    // round 20: a tap closes a line only once it has been up readT s; sooner, it closes as soon as that has passed
    function tap() {
      const young = cur.filter((c) => !c.out && G.time - c.t0 < c.read);
      if (!young.length && !(G.crowdCam && !G.crowdCam.talk)) { skip(); return; }
      for (const c of cur) if (!c.out) c.dur = Math.min(c.dur, c.read);
    }
    // round 20: the settle / hole-out wait holds while a line waits to be shown or hasn't been read yet (at most 7 s)
    function holds() {
      if (!on() || G.paused) return false;
      if (G.mode !== 'settle' && G.mode !== 'holed') { st.holdT = 0; return false; }
      st.holdT = (st.holdT || 0) + (G.lastDt || 0); if (st.holdT > 7) return false;
      return queue.some((q) => q.line && !q.second) || cur.some((c) => !c.out && G.time - c.t0 < c.read);
    }
    function hurry() { for (const q of queue) if (q.at > G.time) q.at = G.time; }
    function swingStart() { for (const c of cur) if (!c.out) c.out = G.time - 0.1; queue.length = 0; }
    // career round (Taylor, Dec 27): a tap or a held thumb no longer clears a line; a small Skip pill sits by the newest line, and
    // only the pill skips (lines still leave on their own time)
    const pill = { el: null, x: -1, y: -1, on: false };
    function pillSync() {
      const el = pill.el || (pill.el = $('lineSkip')); if (!el) return;
      let top = null; for (let k = 0; k < cur.length; k++) if (!cur[k].out && cur[k].box) top = cur[k];
      const want = !!top && !G.paused && !CUT.on && !!G.hole && G.mode !== 'menu' && G.mode !== 'card' && G.mode !== 'cut';
      if (want) {
        const B = top.box, w = 74, h = 30;   // round 26: under the box's outer end (away from the speaker)
        let x = G.crowdCam ? VW - w - 16 : clamp(top.kind === 'L' ? Math.min(B.x, B.x + B.w - w) : top.kind === 'R' ? Math.max(B.x, B.x + B.w - w) : B.x + B.w - w, 8, VW - w - 8), y = G.crowdCam ? VH - h - Math.max(24, safeBottom() + 12) : B.y + B.h + 10;
        if (!G.crowdCam && y + h > VH - safeBottom() - 8) y = Math.max(8, B.y - h - 8);
        x = Math.round(x); y = Math.round(y);
        if (x !== pill.x || y !== pill.y) { pill.x = x; pill.y = y; el.style.left = x + 'px'; el.style.top = y + 'px'; }
      }
      if (want !== pill.on) { pill.on = want; el.classList.toggle('on', want); }
    }
    // round 26: the tail, from the box's edge nearest the speaker's mouth toward it, ending just off the speaker's face
    // (min 7 px, max 110 px); base on the bottom edge by the inner corner when the mouth is lower than the box, else on the side
    function tailOf(c, B) {
      const F = c.F; if (!F) return null;
      const mx = F.hx, my = F.my; let bx, by, ex = 1, ey = 0;
      if (my > B.y + B.h - 6) { bx = clamp(mx, B.x + 16, B.x + B.w - 16); by = B.y + B.h - 1; }
      else if (my < B.y + 6) { bx = clamp(mx, B.x + 16, B.x + B.w - 16); by = B.y + 1; }
      else { bx = mx < B.x + B.w / 2 ? B.x + 1 : B.x + B.w - 1; by = clamp(my, B.y + 11, B.y + B.h - 11); ex = 0; ey = 1; }
      const dx = bx - mx, dy = by - my, D = Math.hypot(dx, dy) || 1;
      let t = 1;
      // above: the space over the head is open (a cheer's hands are out to the sides), so the tail runs down to just over the head
      if (c.kind === 'above') { const ay = Math.min(F.hy - 5, by + 110); return tailPts(bx, by, bx + clamp(F.hx - bx, -12, 12), Math.max(by + 7, ay), 1, 0); }
      // beside: the tail points at the mouth and stops just off the face (it may cross a raised arm; the box never does)
      const fw = Math.max(2, 0.2 * F.s) + 3, fy0 = F.hy - 0.05 * F.s - 3, fy1 = F.hy + 0.34 * F.s + 3;
      if (dx > 0) t = Math.min(t, (mx + fw - mx) / dx); else if (dx < 0) t = Math.min(t, (mx - fw - mx) / dx);
      if (dy > 0) t = Math.min(t, (fy1 - my) / dy); else if (dy < 0) t = Math.min(t, (fy0 - my) / dy);
      const L = clamp((1 - clamp(t, 0, 1)) * D, 7, 110);
      return tailPts(bx, by, bx - dx / D * L, by - dy / D * L, ex, ey);
    }
    function tailPts(bx, by, ax, ay, ex, ey) {
      const L = Math.hypot(ax - bx, ay - by) || 1, ux = (bx - ax) / L, uy = (by - ay) / L;
      const wb = clamp(4 + L * 0.08, 5, 9), bend = 0.1 * L * (ax < bx ? 1 : -1), nx = -uy, ny = ux;
      return { bx, by, ax, ay, b1x: bx - ex * wb, b1y: by - ey * wb, b2x: bx + ex * wb, b2y: by + ey * wb,
        c1x: (bx - ex * wb + ax) / 2 + nx * bend, c1y: (by - ey * wb + ay) / 2 + ny * bend, c2x: (bx + ex * wb + ax) / 2 + nx * bend, c2y: (by + ey * wb + ay) / 2 + ny * bend };
    }
    const backOut = (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;   // a small overshoot (about 4%)
    function draw() {
      if (!cur.length) return;
      const PL = PALETTE, cam = !!G.crowdCam;
      for (let k = cur.length - 1; k >= 0; k--) {
        const c = cur[k], p = CR.list[c.i], age = G.time - c.t0, dt = Math.max(0, G.time - (c.lt || G.time)); c.lt = G.time;
        if (!p) { cur.splice(k, 1); continue; }
        if (!c.out && age > c.dur) c.out = G.time;   // (round 20: a tap shortens dur to read)
        if (c.edge) {
          // a voice from the gallery: the box stays at its edge; round 26: it eases down clear of a banner that comes up over it
          // (the hole-out's), below any earlier box on its side
          if (!c.out) {
            let y = Math.max(c.box.y, bandTop() + 6);
            for (const o of cur) if (o !== c && o.box && o.t0 <= c.t0 && o.box.x < c.box.x + c.box.w + 6 && o.box.x + o.box.w + 6 > c.box.x && y < o.box.y + o.box.h + 6 && y + c.box.h + 6 > o.box.y) y = o.box.y + o.box.h + 10;
            if (y + c.box.h > VH - safeBottom() - 90) c.out = G.time; else c.box.y += (y - c.box.y) * (1 - Math.exp(-dt * 20));
          }
        }
        else if (!c.out) {
          // round 26: the same side while it still fits; a new side only when it doesn't (with a fresh pop there, never a slide
          // across the head); the box rides with the head, its offset eased
          const F = figAt(p, c.big), others = cur.filter((o) => o !== c).map((o) => o.box);
          let f = F ? fits(F, [c.lay], others, cam, c.kind ? { kind: c.kind, lay: c.lay } : null) : null;
          if (f && f.kind !== c.kind) f = fits(F, lays(c.lay.lines.join(' ')), others, cam, null, headsNear(c.i)) || f;
          if (!f) c.out = G.time;
          else {
            if (f.kind !== c.kind || f.lay !== c.lay) { c.kind = f.kind; c.lay = f.lay; c.box.w = f.lay.w; c.box.h = f.lay.h; c.ox = f.x - F.hx; c.oy = f.y - F.hy; c.pop = G.time; }
            else { const e = 1 - Math.exp(-dt * 14); c.ox += (f.x - F.hx - c.ox) * e; c.oy += (f.y - F.hy - c.oy) * e; }
            c.box.x = clamp(F.hx + c.ox, 12, VW - 12 - c.box.w); c.box.y = clamp(F.hy + c.oy, Math.min(f.y, bandTop()), VH - safeBottom() - 90 - c.box.h);
            c.F = F; c.hx = F.hx; c.hy = F.hy;
          }
        }
        const pa = G.time - (c.pop != null ? c.pop : c.t0), fin = clamp(pa / 0.2, 0, 1), fo = c.out ? 1 - clamp((G.time - c.out) / 0.2, 0, 1) : 1;
        if (fo <= 0) { cur.splice(k, 1); continue; }
        const a = Math.min(clamp(pa / 0.1, 0, 1), fo), sc = (0.82 + 0.18 * backOut(fin)) * (0.96 + 0.04 * fo), B = c.box;
        const T = c.edge ? null : tailOf(c, B), px = T ? T.bx : B.x + B.w / 2, py = T ? T.by : B.y + B.h;
        fx.save();
        fx.globalAlpha = a;
        fx.translate(px, py); fx.scale(sc, sc); fx.translate(-px, -py);
        const shape = () => {
          roundRect(B.x, B.y, B.w, B.h, 10); fx.fill();
          fx.beginPath();
          if (c.edge) { const ex = c.edge > 0 ? B.x + B.w : B.x, ey = B.y + B.h / 2; fx.moveTo(ex - 0.5 * c.edge, ey - 6); fx.lineTo(ex + 9 * c.edge, ey - 1); fx.lineTo(ex - 0.5 * c.edge, ey + 4); }
          else if (T) { fx.moveTo(T.b1x, T.b1y); fx.quadraticCurveTo(T.c1x, T.c1y, T.ax, T.ay); fx.quadraticCurveTo(T.c2x, T.c2y, T.b2x, T.b2y); }
          fx.closePath(); fx.fill();
        };
        // one soft shadow under the box and tail together, then the box and tail again on top (no seam where they meet)
        fx.fillStyle = rgba(PL.cream, 0.97); fx.shadowColor = rgba(PL.green, 0.28); fx.shadowBlur = 7; fx.shadowOffsetY = 2; shape();
        fx.shadowColor = 'rgba(0,0,0,0)'; fx.shadowBlur = 0; fx.shadowOffsetY = 0; shape();
        fx.fillStyle = css(PL.green); fx.font = '600 13px Archivo, system-ui, sans-serif'; fx.textAlign = 'left'; fx.textBaseline = 'middle';
        c.lay.lines.forEach((t, j) => fx.fillText(t, B.x + 9, B.y + 6 + 8 + j * 16));
        fx.restore();
      }
    }
    return { offer, shotEnd, holed, holeStart, step, draw, swingStart, skip, tap, holds, hurry, camEnd, mode, pillSync, state: () => ({ count: st.count, per: st.per, plan: st.plan, holeN: st.holeN, cur: cur.map((c) => ({ text: c.lay.lines.join(' '), box: c.box, age: +(G.time - c.t0).toFixed(2), read: c.read, dur: c.dur, i: c.i, kind: c.kind, edge: c.edge })), queue: queue.length }), strokeKey, pick, layers, why };
  })();

  { const ls = $('lineSkip'); if (ls) { ls.addEventListener('pointerdown', (e) => e.stopPropagation()); ls.addEventListener('click', (e) => { e.stopPropagation(); Snd.play('tick'); Bub.skip(); }); } }   // career round: the patron-line Skip pill
  /* =================== CROWD + PATRON LINES: END =================== */

  /* =================== career round: cutscenes (one pro per scene) ===================
     The career code calls cutscene(kind, info, done): 'intro' on the first tee before round 1 of an event, 'walkoff' off the last
     green after an event's final round, 'jacket' when you win the Masters. Taylor (Dec 27): one pro per scene, cast by stop (the
     Bryan brothers on the development stops, Rose at Torrey North, Scheffler at the U.S. Open, Fowler at Sawgrass in orange,
     Spieth at The Open, Tiger at Augusta in his Sunday red); local events get a short first-tee shot of you and the crowd. Names
     only on the TV caption, never on a figure; at Augusta your caddie wears the white jumpsuit with your name on the back.
     The figures are the patrons' body (PAT.PIVOT's eleven bones) with more detail, flat-shaded with vertex colours, about 450
     triangles each, posed on the CPU (one small mesh per bone). A tap shows a "Skip" pill for 3 s; only the pill skips. done is
     called exactly once, the camera, the HUD and the game mode come back as they were, and everything made is disposed. */
  const CUT_PRO = {
    george: { name: 'G. Bryan', w: 0.95, h: 1.05, belly: 1.0, hat: 'cap', col: { skin: 0xF1C9A5, shirt: 0x2E7D4F, pants: 0xF4F1EA, hat: 0xF4F1EA, shoes: 0xFFFFFF, hair: 0x3A2A1E, belt: 0x2A2420 } },
    wesley: { name: 'W. Bryan', w: 1.1, h: 0.94, belly: 1.15, hat: 'visor', col: { skin: 0xEBC09A, shirt: 0xF4F1EA, pants: 0x2E7D4F, hat: 0x2E7D4F, shoes: 0x3A2B22, hair: 0xC9A867, collar: 0x2E7D4F, belt: 0xF4F1EA } },
    rose: { name: 'J. Rose', w: 0.93, h: 1.06, belly: 0.95, hat: null, col: { skin: 0xF4D2B3, shirt: 0x24395E, pants: 0xA9B0B6, shoes: 0xF4F1EA, hair: 0x8E8578, belt: 0x1E1E1E } },
    spieth: { name: 'J. Spieth', w: 1.0, h: 1.0, belly: 1.05, hat: 'cap', col: { skin: 0xE6B892, shirt: 0x9CC3E0, pants: 0x2A3550, hat: 0xF4F1EA, shoes: 0xFFFFFF, hair: 0x6A4A2E, belt: 0xF4F1EA } },
    scheffler: { name: 'S. Scheffler', w: 1.1, h: 1.07, belly: 1.05, hat: 'cap', col: { skin: 0xF1C9A5, shirt: 0xF4F1EA, pants: 0x1E1E1E, hat: 0x24395E, shoes: 0x1E1E1E, hair: 0x2E2018, belt: 0x1E1E1E } },
    fowler: { name: 'R. Fowler', w: 0.95, h: 0.97, belly: 0.95, hat: 'flat', col: { skin: 0xE0AC85, shirt: 0xF07A1E, pants: 0xF07A1E, hat: 0xF07A1E, shoes: 0xFFFFFF, hair: 0x4A3122, belt: 0xFFFFFF } },
    tiger: { name: 'T. Woods', w: 1.03, h: 1.0, belly: 1.0, hat: 'cap', col: { skin: 0xA0663F, shirt: 0xC8102E, pants: 0x141414, hat: 0x141414, shoes: 0x141414, sole: 0xF4F4F0, hair: 0x141414, belt: 0x141414 } },
  };
  // round 27: the looks live in pros.js (the seven above plus Schauffele, Morikawa, Matsuyama and Fleetwood)
  if (window.Pros) for (const k in Pros.LOOKS) CUT_PRO[k] = Pros.LOOKS[k];
  const CUT_YOU = { w: 1.0, h: 1.0, belly: 1.0, hat: 'cap', col: { skin: 0xF1C9A5, shirt: 0x3B6FA8, pants: 0xC8B48A, hat: 0xFFFFFF, shoes: 0xFFFFFF, hair: 0x4A3122, belt: 0x3A2B22 } };
  const CUT_CADDIE = { w: 1.02, h: 0.98, belly: 1.05, hat: 'cap', long: true, col: { skin: 0xD9A982, shirt: 0xF6F6F2, pants: 0xF6F6F2, hat: 0x1C6B44, shoes: 0x2A2A2A, hair: 0x5A4030, belt: 0xF6F6F2, collar: 0xF6F6F2 } };
  const CUT_JACKET = 0x1C6B44;
  // who you meet at each stop (by stop id); the development stops have one Bryan brother a scene
  const CUT_CAST = { 'grey-oaks': 'george', santaluz: 'wesley', 'sage-valley': ['george', 'wesley'], farmers: 'rose', 'us-open': 'scheffler', players: 'fowler', open: 'spieth', masters: 'tiger' };
  function cutCast(stop, seed, kind) {
    const St = CS[stop]; if (!St) return null;
    if (window.Pros) { const pk = Pros.cast(St.id, seed, kind || 'intro'); return pk && CUT_PRO[pk] ? pk : null; }   // round 27
    if (kind === 'welcome') return null;
    let k = CUT_CAST[St.id]; if (!k) return null;
    if (Array.isArray(k)) { let hsh = 0; for (const ch of String(seed || '')) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0; k = k[hsh % k.length]; }
    return k;
  }

  // ---- the figures: the patrons' eleven bones (PAT.PIVOT), one mesh per bone, vertex colours, one shared material
  const CUT_PARENT = [-1, 0, 1, 1, 3, 1, 5, 0, 0, 7, 8];
  const matCut = new THREE.MeshLambertMaterial({ vertexColors: true }); matCut.name = 'matCut';
  { // a hidden probe so the world's compile() builds matCut's shader up front, not in a scene's first frame
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0], 3)); g.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3)); g.computeVertexNormals();
    const pr = new THREE.Mesh(g, matCut); pr.visible = false; scene.add(pr);
  }
  function cutFigure(o, extra) {
    const C = o.col, W = o.w || 1, H = o.h || 1, BE = o.belly || 1, parts = [], jk = [];
    for (let b = 0; b < 11; b++) { parts.push({ p: [], c: [] }); jk.push({ p: [], c: [] }); }
    let out = parts, tris = 0;
    const _c = new THREE.Color();
    function tri(a, b, c, bone, col, fl, drop) {
      const u0 = b[0] - a[0], u1 = b[1] - a[1], u2 = b[2] - a[2], v0 = c[0] - a[0], v1 = c[1] - a[1], v2 = c[2] - a[2];
      if (Math.hypot(u1 * v2 - u2 * v1, u2 * v0 - u0 * v2, u0 * v1 - u1 * v0) < 1e-7) return;
      if (drop && drop((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3)) return;
      const q = out[bone], pv = PAT.PIVOT[bone]; _c.setHex(col);
      for (const v of [a, b, c]) {
        const bz = fl && v[1] > 0.98 && v[1] < 1.3 ? BE : 1;
        q.p.push((v[0] - pv[0]) * W, (v[1] - pv[1]) * H, (v[2] - pv[2]) * W * bz); q.c.push(_c.r, _c.g, _c.b);
      }
      tris++;
    }
    const quad = (a, b, c, d, bone, col, fl) => { tri(a, b, c, bone, col, fl); tri(a, c, d, bone, col, fl); };
    const quad2 = (a, b, c, d, bone, col) => { quad(a, b, c, d, bone, col); quad(d, c, b, a, bone, col); };   // both faces (brims)
    function prism(n, c0, r0, c1, r1, bone, col, caps, rot, fl) {
      const ring = (c, r) => { const q = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + (rot || 0); q.push([c[0] + Math.sin(a) * r[0], c[1], c[2] + Math.cos(a) * r[1]]); } return q; };
      const A = ring(c0, r0), Q = ring(c1, r1);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad(A[i], A[j], Q[j], Q[i], bone, col, fl); }
      if (caps & 1) for (let i = 1; i < n - 1; i++) tri(A[0], A[i + 1], A[i], bone, col, fl);
      if (caps & 2) for (let i = 1; i < n - 1; i++) tri(Q[0], Q[i], Q[i + 1], bone, col, fl);
    }
    function blob(c, r, segs, rings, bone, col, drop) {
      const pt = (i, k) => { const th = (k / rings) * Math.PI, ph = (i / segs) * Math.PI * 2, s = Math.sin(th); return [c[0] + Math.sin(ph) * s * r[0], c[1] + Math.cos(th) * r[1], c[2] + Math.cos(ph) * s * r[2]]; };
      for (let k = 0; k < rings; k++) for (let i = 0; i < segs; i++) {
        const a = pt(i, k), b = pt(i + 1, k), cc = pt(i + 1, k + 1), d = pt(i, k + 1);
        if (k === 0) tri(a, cc, d, bone, col, 0, drop); else if (k === rings - 1) tri(a, b, d, bone, col, 0, drop); else { tri(a, b, cc, bone, col, 0, drop); tri(a, cc, d, bone, col, 0, drop); }
      }
    }
    // legs, shoes (two-tone where the sole differs), hips and belt
    for (const [x, th, sh] of [[0.09, 7, 9], [-0.09, 8, 10]]) {
      prism(6, [x, 0.93, 0], [0.08, 0.085], [x, 0.5, 0], [0.064, 0.068], th, C.pants, 0, 0.5);
      prism(6, [x, 0.5, 0], [0.064, 0.068], [x, 0.1, 0.005], [0.054, 0.058], sh, C.pants, 0, 0.5);
      prism(4, [x, 0.025, 0.03], [0.066, 0.125], [x, 0.105, 0.02], [0.056, 0.095], sh, C.shoes, 2, Math.PI / 4);
      prism(4, [x, 0.0, 0.03], [0.07, 0.13], [x, 0.025, 0.03], [0.068, 0.128], sh, C.sole != null ? C.sole : C.shoes, 1, Math.PI / 4);
    }
    prism(8, [0, 0.86, 0], [0.17, 0.11], [0, 1.0, 0], [0.18, 0.115], 0, C.pants, 1);
    prism(8, [0, 0.955, 0], [0.182, 0.117], [0, 1.0, 0], [0.184, 0.119], 0, C.belt != null ? C.belt : C.pants, 0);
    // the shirt (or the caddie's jumpsuit), collar, neck and a faceless head
    prism(8, [0, 0.98, 0], [0.175, 0.115], [0, 1.24, 0.01], [0.19, 0.13], 1, C.shirt, 0, 0, 1);
    prism(8, [0, 1.24, 0.01], [0.19, 0.13], [0, 1.45, 0], [0.2, 0.11], 1, C.shirt, 2);
    prism(8, [0, 1.43, 0.005], [0.08, 0.072], [0, 1.49, 0.005], [0.066, 0.06], 1, C.collar != null ? C.collar : C.shirt, 0);
    prism(6, [0, 1.44, 0], [0.05, 0.05], [0, 1.53, 0.005], [0.046, 0.046], 2, C.skin, 0);
    blob([0, 1.62, 0.01], [0.1, 0.12, 0.11], 8, 5, 2, C.skin);
    // arms: a short sleeve (long for the caddie), the arm, a hand
    for (const [s, up, lo] of [[1, 3, 4], [-1, 5, 6]]) {
      prism(6, [s * 0.205, 1.44, 0], [0.066, 0.068], [s * 0.212, 1.25, 0], [0.058, 0.06], up, C.shirt, 1, Math.PI / 6);
      prism(6, [s * 0.212, 1.25, 0], o.long ? [0.056, 0.058] : [0.047, 0.049], [s * 0.215, 1.12, 0], o.long ? [0.05, 0.052] : [0.044, 0.046], up, o.long ? C.shirt : C.skin, 0, Math.PI / 6);
      prism(6, [s * 0.215, 1.12, 0], [0.044, 0.046], [s * 0.22, 0.87, 0.01], [0.036, 0.038], lo, o.long ? C.shirt : C.skin, 0, Math.PI / 6);
      blob([s * 0.222, 0.82, 0.015], [0.036, 0.052, 0.032], 6, 3, lo, C.skin);
    }
    // the hat: a cap (curved brim), a flat-brim cap (Rickie's), a visor, or none; hair under it or on top
    if (o.hat === 'cap' || o.hat === 'flat') {
      const flat = o.hat === 'flat';
      blob([0, 1.66, 0], [0.113, flat ? 0.1 : 0.088, 0.123], 8, 4, 2, C.hat, (x, y) => y < 1.655);
      if (flat) quad2([-0.1, 1.665, 0.085], [0.1, 1.665, 0.085], [0.098, 1.665, 0.225], [-0.098, 1.665, 0.225], 2, C.hat);
      else { quad2([-0.09, 1.665, 0.09], [0.09, 1.665, 0.09], [0.086, 1.655, 0.15], [-0.086, 1.655, 0.15], 2, C.hat); quad2([-0.086, 1.655, 0.15], [0.086, 1.655, 0.15], [0.074, 1.638, 0.2], [-0.074, 1.638, 0.2], 2, C.hat); }
      blob([0, 1.645, -0.005], [0.109, 0.1, 0.121], 8, 4, 2, C.hair, (x, y, z) => !(y < 1.64 && z < -0.01));
    } else {
      blob([0, 1.655, -0.012], [0.108, 0.1, 0.118], 8, 4, 2, C.hair, (x, y, z) => z > 0.03 && y < 1.69);
      if (o.hairLong) { prism(8, [0, 1.66, -0.035], [0.112, 0.085], [0, 1.47, -0.055], [0.1, 0.06], 2, C.hair, 2); blob([0, 1.47, -0.055], [0.1, 0.03, 0.06], 8, 2, 2, C.hair); }   // round 27
      if (o.hat === 'visor') {
        prism(8, [0, 1.64, 0], [0.116, 0.126], [0, 1.69, 0], [0.116, 0.126], 2, C.hat, 0);
        prism(8, [0, 1.69, 0], [0.114, 0.124], [0, 1.64, 0], [0.114, 0.124], 2, C.hat, 0);
        quad2([-0.1, 1.66, 0.1], [0.1, 1.66, 0.1], [0.094, 1.645, 0.165], [-0.094, 1.645, 0.165], 2, C.hat); quad2([-0.094, 1.645, 0.165], [0.094, 1.645, 0.165], [0.08, 1.628, 0.21], [-0.08, 1.628, 0.21], 2, C.hat);
      }
    }
    const nTris = tris;
    // a green jacket to put on (hidden until it goes on): a longer, roomier torso, collar and long sleeves
    if (extra && extra.jacket) {
      out = jk; const J = CUT_JACKET;
      prism(8, [0, 0.9, 0.004], [0.195, 0.132], [0, 1.24, 0.014], [0.207, 0.147], 1, J, 1, 0, 1);
      prism(8, [0, 1.24, 0.014], [0.207, 0.147], [0, 1.465, 0], [0.214, 0.124], 1, J, 2);
      prism(8, [0, 1.43, 0.004], [0.094, 0.086], [0, 1.515, 0.004], [0.078, 0.07], 1, J, 0);
      for (const [s, up, lo] of [[1, 3, 4], [-1, 5, 6]]) {
        prism(6, [s * 0.205, 1.46, 0], [0.076, 0.078], [s * 0.215, 1.12, 0], [0.062, 0.064], up, J, 1, Math.PI / 6);
        prism(6, [s * 0.215, 1.12, 0], [0.058, 0.06], [s * 0.22, 0.9, 0.01], [0.052, 0.054], lo, J, 0, Math.PI / 6);
      }
    }
    // the hierarchy: a root on the ground, a group per bone at its pivot
    const root = new THREE.Group(), bones = [], geos = [], jackets = [];
    for (let b = 0; b < 11; b++) {
      const g = new THREE.Group(), pv = PAT.PIVOT[b], pp = CUT_PARENT[b] >= 0 ? PAT.PIVOT[CUT_PARENT[b]] : [0, 0, 0];
      g.position.set((pv[0] - pp[0]) * W, (pv[1] - pp[1]) * H, (pv[2] - pp[2]) * W); g.rotation.order = 'YXZ';
      for (const [src, isJ] of [[parts[b], false], [jk[b], true]]) {
        if (!src.p.length) continue;
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(src.p, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(src.c, 3)); geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, matCut); geos.push(geo); g.add(m); if (isJ) { m.visible = false; jackets.push(m); }
      }
      bones.push(g); (CUT_PARENT[b] >= 0 ? bones[CUT_PARENT[b]] : root).add(g);
    }
    const shGeo = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2); geos.push(shGeo);
    const shadow = new THREE.Mesh(shGeo, matShadow); shadow.scale.set(0.34 * W, 1, 0.26 * W); shadow.position.y = 0.015; shadow.renderOrder = 2; root.add(shadow);
    return { root, bones, geos, jackets, tris: nTris, jTris: tris - nTris, o, A: new Float32Array(33), pos: { x: 0, z: 0, yaw: 0 }, phase: 0, keys: [], acts: [], sd: Math.random() };
  }
  // the jacket Tiger holds open before it goes on: the same jacket's body and sleeves, on its own
  function cutHeldJacket() {
    const f = cutFigure(CUT_YOU, { jacket: true }), g = new THREE.Group(), geos = [];
    f.jackets.forEach((m) => { const b = f.bones.findIndex((bg) => bg === m.parent), pv = PAT.PIVOT[b], geo = m.geometry.clone().translate(pv[0], pv[1], pv[2]); geos.push(geo); g.add(new THREE.Mesh(geo, matCut)); });
    for (const geo of f.geos) geo.dispose();
    return { root: g, geos };
  }
  // your name on the caddie's back (Augusta): a 256 x 64 canvas, green capitals
  function cutNamePlate(fig, name) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    const x = cv.getContext('2d'); if (!x) return null;
    x.clearRect(0, 0, 256, 64); x.fillStyle = '#1C6B44'; x.textAlign = 'center'; x.textBaseline = 'middle';
    let fs = 44; x.font = '800 ' + fs + 'px Archivo, system-ui, sans-serif';
    while (fs > 18 && x.measureText(name).width > 240) { fs -= 2; x.font = '800 ' + fs + 'px Archivo, system-ui, sans-serif'; }
    x.fillText(name, 128, 34);
    const tex = new THREE.CanvasTexture(cv), mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }), geo = new THREE.PlaneGeometry(0.3, 0.075);
    const m = new THREE.Mesh(geo, mat), W = fig.o.w, H = fig.o.h, pv = PAT.PIVOT[1];
    m.position.set(0, (1.3 - pv[1]) * H, -0.142 * W * (fig.o.belly || 1)); m.rotation.y = Math.PI;
    fig.bones[1].add(m);
    return { tex, mat, geo };
  }

  // ---- poses: angles per bone ([x, y, z], the patrons' shader convention: +z lifts bone 3's arm out, -x lifts an arm forward).
  // Bone 5 / 6 is the right arm, 3 / 4 the left; the figure faces +z
  const CUT_CLIP = {
    idle(t, sd, A) {
      const s1 = Math.sin(t * 0.7 + sd * 6.28), s2 = Math.sin(t * 0.45 + sd * 3.1);
      A.fill(0); A[1] = 0.03 * s1; A[2] = 0.015 * s2; A[3] = 0.02; A[4] = 0.03 * s2; A[6] = 0.03 * Math.sin(t * 1.1 + sd); A[7] = 0.12 * s2;
      A[9] = 0.03 * s1; A[11] = 0.08; A[12] = -0.12; A[15] = 0.03 * s2; A[17] = -0.08; A[18] = -0.12;
    },
    walk(ph, A, M) {
      const w = Math.sin(ph * Math.PI * 2);
      set(A, M, 7, 0.42 * w, 0, 0); set(A, M, 8, -0.42 * w, 0, 0); set(A, M, 9, 0.55 * Math.max(-w, 0) + 0.1, 0, 0); set(A, M, 10, 0.55 * Math.max(w, 0) + 0.1, 0, 0);
      set(A, M, 3, -0.3 * w, 0, 0.08); set(A, M, 5, 0.3 * w, 0, -0.08); set(A, M, 4, -0.25, 0, 0); set(A, M, 6, -0.25, 0, 0); set(A, M, 1, 0.05, 0.06 * w, 0);
    },
    // the right hand up to the brim, a small nod, then away
    tip(t, A, M) { const fl = Math.max(0, Math.sin(Math.min(1, Math.max(0, (t - 0.55) / 0.5)) * Math.PI)); set(A, M, 5, -1.9 + 0.22 * fl, 0.3, -0.4); set(A, M, 6, -1.8 - 0.12 * fl, 0.9, 0); set(A, M, 2, 0.12 * fl, 0, 0); },
    wave(t, A, M) { set(A, M, 5, -0.25, 0, -2.3); set(A, M, 6, 0, 0, -0.35 + 0.4 * Math.sin(t * 9)); set(A, M, 2, -0.05, 0, 0); },
    shake(t, A, M) { const p = 0.1 * Math.sin(Math.max(0, t - 0.35) * 14) * (t > 0.35 ? 1 : 0); set(A, M, 5, -0.75 + p, 0.48, 0); set(A, M, 6, -0.6 + p * 0.5, 0, 0); set(A, M, 1, 0.08, 0, 0); set(A, M, 2, 0.1, 0, 0); },
    applaud(t, A, M) { const k = 0.5 + 0.5 * Math.sin(t * 3.2 * Math.PI * 2); set(A, M, 3, -1.0, 0, -0.27 - 0.12 * k); set(A, M, 5, -1.0, 0, 0.27 + 0.12 * k); set(A, M, 4, -1.45, 0.55 + 0.25 * k, 0); set(A, M, 6, -1.45, -0.55 - 0.25 * k, 0); },
    cheer(t, A, M) { const b = 0.15 * Math.sin(t * 7); set(A, M, 3, 0, 0, 2.6 + b); set(A, M, 5, 0, 0, -2.6 - b); set(A, M, 4, 0, 0, 0.25); set(A, M, 6, 0, 0, -0.25); set(A, M, 2, -0.25, 0, 0); set(A, M, 1, -0.08, 0, 0); },
    hold(t, A, M) { set(A, M, 3, -1.25, -0.3, 0.15); set(A, M, 5, -1.25, 0.3, -0.15); set(A, M, 4, -0.55, 0, 0); set(A, M, 6, -0.55, 0, 0); },
    back(t, A, M) { set(A, M, 3, 0.6, 0, 0.3); set(A, M, 5, 0.6, 0, -0.3); set(A, M, 4, -0.3, 0, 0); set(A, M, 6, -0.3, 0, 0); set(A, M, 1, -0.05, 0, 0); },
    nod(t, A, M) { set(A, M, 2, 0.22 * Math.sin(Math.min(1, t / 0.8) * Math.PI), 0, 0); },
  };
  function set(A, M, b, x, y, z) { A[b * 3] = x; A[b * 3 + 1] = y; A[b * 3 + 2] = z; M[b] = 1; }
  const _cutB = new Float32Array(33), _cutM = new Uint8Array(11);
  const cutEase = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
  const cutWin = (t, t0, t1, fi, fo) => cutEase((t - t0) / fi) * (1 - cutEase((t - (t1 - fo)) / fo));
  function cutMix(A, w) { if (w <= 0) return; for (let b = 0; b < 11; b++) if (_cutM[b]) for (let k = 0; k < 3; k++) A[b * 3 + k] += (_cutB[b * 3 + k] - A[b * 3 + k]) * w; }

  // ---- a scene's frame: O on the ground, F along the scene, R to F's right; f, s, up in metres
  function cutFrame(x, z, ang) { return { x, z, F: [Math.sin(ang), Math.cos(ang)], R: [-Math.cos(ang), Math.sin(ang)], ang }; }
  const cutW = (fr, f, s) => [fr.x + fr.F[0] * f + fr.R[0] * s, fr.z + fr.F[1] * f + fr.R[1] * s];
  const cutYaw = (fr, df, ds) => Math.atan2(fr.F[0] * df + fr.R[0] * ds, fr.F[1] * df + fr.R[1] * ds);
  const cutGround = (x, z) => G.hole.height(x, z) + visOff(x, z, 0);
  // how clear a spot is for the camera: no patron within r, no tree trunk within 1.5 m, no water
  function cutClear(x, z, r) {
    const h = G.hole; let bad = 0;
    for (let i = 0; i < CR.drawN; i++) { const p = CR.list[i]; if ((p.x - x) * (p.x - x) + (p.z - z) * (p.z - z) < r * r) bad++; }
    for (const t of h.treesNear(x, z)) if ((t.x - x) * (t.x - x) + (t.z - z) * (t.z - z) < 2.25) bad++;
    if (h.surface(x, z) === S.WATER) bad += 3;
    return bad;
  }
  // the line from the camera to the figures, sampled
  function cutLine(fr, a, b, r) { let bad = 0; for (let k = 0; k <= 6; k++) { const u = k / 6, p = cutW(fr, a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u); bad += cutClear(p[0], p[1], r); } return bad; }
  // a direction from a spot (the pin) where the figures stand on the green or fringe and the camera sees them clearly
  function cutPickDir(x, z, pref, figs, cams) {
    const h = G.hole; let best = null;
    for (let k = 0; k < 24; k++) {
      const ang = pref + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 12), fr = cutFrame(x, z, ang); let sc = Math.ceil(k / 2) * 0.05;
      for (const q of figs) { const p = cutW(fr, q[0], q[1]), sf = h.surface(p[0], p[1]); if (sf !== S.GREEN && sf !== S.FRINGE) sc += sf === S.FAIRWAY || sf === S.TEE ? 0.6 : 2; }
      for (const q of cams) sc += 3 * cutLine(fr, q, [0.5, 0], 0.7) + 3 * cutClear(cutW(fr, q[0], q[1])[0], cutW(fr, q[0], q[1])[1], 1.2);
      if (!best || sc < best.sc) best = { sc, ang };
      if (sc < 0.06) break;
    }
    return best.ang;
  }

  // ---- the scenes. Each returns { dur, figs, cam(t) -> [f, s, up, lookF, lookS, lookUp, fov], events, cap }
  const CUTSC = {};
  function cutTeeTime(seed) { let h = 7; for (const ch of String(seed || 'x')) h = (h * 33 + ch.charCodeAt(0)) >>> 0; const m = 7 * 60 + 10 + (h % 38) * 11, hh = Math.floor(m / 60), mm = m % 60; return (hh > 12 ? hh - 12 : hh) + ':' + String(mm).padStart(2, '0') + (hh >= 12 ? ' PM' : ' AM'); }
  // cameras are functions of the scene's time t (s) -> [f, s, up, lookF, lookS, lookUp, fov]
  // an orbit round a point, from angle a0 at radius r0 to a1 at r1 (radians in the scene frame, 0 = along F), between t0 and t1
  function cutOrbit(c, a0, r0, a1, r1, up0, up1, fov, t0, t1) {
    return (t) => { const e = cutEase((t - t0) / (t1 - t0)), a = a0 + (a1 - a0) * e, r = r0 + (r1 - r0) * e; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, up0 + (up1 - up0) * e, c[0], c[1], c[2], fov]; };
  }
  // keyframes [t, f, s, up, lookF, lookS, lookUp, fov], eased between each pair
  function cutKeys(K) {
    return (t) => { let i = 0; while (i < K.length - 2 && K[i + 1][0] <= t) i++; const a = K[i], b = K[Math.min(i + 1, K.length - 1)], e = b === a ? 1 : cutEase((t - a[0]) / (b[0] - a[0])); const o = []; for (let k = 1; k < 8; k++) o.push(a[k] + (b[k] - a[k]) * e); return o; };
  }
  // the camera's distance (k), brought in until its spots and its line to the figures are clear of the gallery and the trees
  function cutFit(fr, mk, look) {
    for (const k of [1, 0.85, 0.7, 0.58]) {
      const f0 = mk(k); let bad = 0;
      for (const t of [0, 2.5, 99]) { const q = f0(t), p = cutW(fr, q[0], q[1]); bad += cutClear(p[0], p[1], 1.0) + cutLine(fr, [q[0], q[1]], look, 0.55); }
      if (!bad) return f0;
    }
    return mk(0.58);
  }
  // first tee, round 1: you, the stop's pro (or just you and the gallery at the local events), the TV caption
  CUTSC.intro = (info) => {
    const St = CS[info.stop], kind = info.welcome ? 'welcome' : 'intro', key = cutCast(info.stop, info.seed, kind), P = key && CUT_PRO[key], b = G.ball, fr = cutFrame(b.x, b.z, G.aim);
    if (info.welcome && !P) return null;
    const you = cutFigure(CUT_YOU), figs = [you], ev = [], aug = St.level === 'masters' && !info.welcome;
    const nm = yourName(), cap = { t0: 0.7, t: St.event.toUpperCase() + ' · ROUND 1', s: info.welcome ? 'Augusta National · the 1st tee' : cutTeeTime(info.seed) + ' · 1st tee', n: P ? nm + ', ' + P.name : nm };
    if (!P) {
      you.keys = [{ t: 0, f: -0.35, s: -0.85, yaw: cutYaw(fr, 1, 0.25) }];
      you.acts = [{ c: 'wave', t0: 1.7, t1: 3.3 }, { c: 'nod', t0: 3.4, t1: 4.2 }];
      ev.push({ t: 1.8, fn: () => crowdReact('clap', fr.x, fr.z, { r: 40, fade: 80, min: 0.3, snd: 'applause', gain: 0.45 }) });
      const cam = cutFit(fr, (k) => cutOrbit([-0.35, -0.85, 0.95], 0.45, 4.3 * k, -0.25, 3.7 * k, 1.55, 1.45, 44, 0, 5), [-0.35, -0.85]);
      return { dur: 5.0, fr, figs, cam, ev, cap };
    }
    const pro = cutFigure(P); figs.push(pro);
    // Augusta opens on a shot from behind your caddie (your name on the jumpsuit), then the same front orbit as everywhere
    const T = aug ? 2.8 : 0, dur = aug ? 8.0 : 7.0, tip = T + (aug ? 1.0 : 2.2), F0 = cutYaw(fr, 1, -0.2), F1 = cutYaw(fr, 0.6, -1), Y0 = cutYaw(fr, 1, 0.15);
    pro.keys = [{ t: 0, f: -0.25, s: 0.62, yaw: F0 }, { t: tip - 0.7, f: -0.25, s: 0.62, yaw: F0 }, { t: tip, f: -0.25, s: 0.62, yaw: F1 }, { t: tip + 1.7, f: -0.25, s: 0.62, yaw: F1 }, { t: tip + 2.4, f: -0.25, s: 0.62, yaw: F0 }];
    pro.acts = [{ c: P.hat ? 'tip' : 'wave', t0: tip + 0.1, t1: tip + 1.6 }];
    you.keys = [{ t: 0, f: -0.45, s: -0.62, yaw: Y0 }, { t: tip + 0.9, f: -0.45, s: -0.62, yaw: Y0 }, { t: tip + 1.5, f: -0.45, s: -0.62, yaw: cutYaw(fr, 0.6, 1) }];
    you.acts = [{ c: 'nod', t0: tip + 1.4, t1: tip + 2.2 }, { c: 'wave', t0: tip + 1.9, t1: tip + 3.3 }];
    ev.push({ t: tip + 0.2, fn: () => crowdReact('clap', fr.x, fr.z, { r: 40, fade: 90, min: 0.35, snd: 'applause', gain: 0.55 }) });
    const front = cutFit(fr, (k) => cutOrbit([-0.35, 0, 0.95], 0.3, 5.6 * k, -0.22, 4.9 * k, 1.6, 1.5, 44, T, dur), [-0.35, 0]);
    // round 27: the pro's line as he tips his cap (Tiger: "Big dog."; your rival's changes with your head-to-head)
    const said = window.Pros && Pros.line(key, kind, info.seed, null, save.career && save.career.rival);
    const say = said ? { t0: tip + 0.15, t1: Math.min(dur - 0.3, tip + 3.4), who: P.name, line: said } : null;
    if (!aug) return { dur, fr, figs, cam: front, ev, cap, say };
    const cad = cutFigure(CUT_CADDIE); figs.push(cad);
    cad.keys = [{ t: 0, f: -1.4, s: -1.0, yaw: cutYaw(fr, 1, 0.05) }]; cad.acts = [];
    cad.plate = cutNamePlate(cad, bibName(save.career));
    const back = cutFit(fr, (k) => cutKeys([[0, -1.4 - 3.6 * k, -1.5 - 0.4 * k, 1.6, 0, -0.2, 1.05, 44], [T, -1.4 - 3.1 * k, -1.4 - 0.3 * k, 1.55, 0, -0.15, 1.05, 44]]), [-1.4, -1.0]);
    cap.t0 = T + 0.4;
    return { dur, fr, figs, cam: (t) => (t < T ? back(t) : front(t)), ev, cap, say };
  };
  // after the final round: off the last green with that stop's pro, a handshake, a cap tip
  CUTSC.walkoff = (info) => {
    const key = cutCast(info.stop, info.seed), P = key && CUT_PRO[key]; if (!P) return null;
    const St = CS[info.stop], h = G.hole, pin = h.pin, axis = Math.atan2(pin.x, pin.z);
    const ang = cutPickDir(pin.x, pin.z, axis + Math.PI * 0.62, [[-1, -0.45], [-1, 0.45], [1, 0], [3, -0.45], [3, 0.45]], [[6.2, 2.4], [8, 1.4]]);
    const fr = cutFrame(pin.x, pin.z, ang), you = cutFigure(CUT_YOU), pro = cutFigure(P), figs = [you, pro], ev = [];
    const fwd = cutYaw(fr, 1, 0);
    you.keys = [{ t: 0, f: -1.0, s: -0.5, yaw: fwd }, { t: 0.3, f: -1.0, s: -0.5, yaw: fwd }, { t: 3.3, f: 3.0, s: -0.5, yaw: fwd }, { t: 3.9, f: 3.0, s: -0.45, yaw: cutYaw(fr, 0, 1) }, { t: 5.3, f: 3.0, s: -0.45, yaw: cutYaw(fr, 0, 1) }, { t: 5.9, f: 3.0, s: -0.45, yaw: cutYaw(fr, 1, 0.35) }];
    pro.keys = [{ t: 0, f: -1.1, s: 0.5, yaw: fwd }, { t: 0.35, f: -1.1, s: 0.5, yaw: fwd }, { t: 3.35, f: 2.95, s: 0.5, yaw: fwd }, { t: 3.95, f: 3.0, s: 0.45, yaw: cutYaw(fr, 0, -1) }, { t: 5.3, f: 3.0, s: 0.45, yaw: cutYaw(fr, 0, -1) }, { t: 5.9, f: 3.0, s: 0.45, yaw: cutYaw(fr, 1, -0.35) }];
    you.acts = [{ c: 'shake', t0: 3.9, t1: 5.3 }, { c: 'wave', t0: 5.8, t1: 7.2 }];
    pro.acts = [{ c: 'shake', t0: 3.95, t1: 5.3 }, { c: P.hat ? 'tip' : 'wave', t0: 5.7, t1: 7.1 }];
    ev.push({ t: 4.0, fn: () => crowdReact(info.won ? 'cheer' : 'applaud', fr.x, fr.z, { r: 60, fade: 120, min: 0.4, snd: info.won ? 'cheer' : 'applause', gain: info.won ? 0.9 : 0.7, then: info.won ? 'applaud' : null }) });
    // the camera backs away ahead of them as they walk, then holds on the handshake
    const cam0 = cutFit(fr, (k) => cutKeys([[0, 3 + 5 * k, 1.4 * k, 1.55, 0, 0, 1.05, 42], [7.6, 3 + 3.4 * k, 2.4 * k, 1.45, 3, 0, 1.05, 42]]), [1.5, 0]);
    const cam = (t) => { const q = cam0(t); q[3] = t < 3.3 ? -1 + 4 * cutEase((t - 0.3) / 3) : 3; return q; };
    const nm = yourName(), said = window.Pros && Pros.line(key, 'walkoff', info.seed, info.res, info.rv);   // round 27: a line on the handshake
    return { dur: 7.6, fr, figs, cam, ev, say: said ? { t0: 4.0, t1: 7.3, who: P.name, line: said } : null, cap: { t0: 0.6, t: St.event.toUpperCase() + (St.rounds > 1 ? ' · FINAL ROUND' : ''), s: (info.line ? info.line + ' · ' : '') + 'off the ' + ordinal(holeNo(G.holeIdx)) + ' green', n: nm + ', ' + P.name } };
  };
  // the green jacket: Tiger holds it open, you slip it on, a handshake, then you celebrate; your caddie with your name on the back
  CUTSC.jacket = (info) => {
    const h = G.hole, pin = h.pin, axis = Math.atan2(pin.x, pin.z);
    const ang = cutPickDir(pin.x, pin.z, axis + Math.PI, [[0, 0], [0, 1.0], [-0.6, 0.3], [1.9, -1.45]], [[4.2, -2.6], [3.2, -1.2]]);
    const fr = cutFrame(pin.x, pin.z, ang), you = cutFigure(CUT_YOU, { jacket: true }), tig = cutFigure(CUT_PRO.tiger), cad = cutFigure(CUT_CADDIE), ev = [];
    const held = cutHeldJacket(), figs = [you, tig, cad], fwd = cutYaw(fr, 1, 0);
    you.keys = [{ t: 0, f: 0, s: 0, yaw: fwd }, { t: 5.5, f: 0, s: 0, yaw: fwd }, { t: 5.9, f: 0, s: 0, yaw: cutYaw(fr, 0, 1) }, { t: 7.0, f: 0, s: 0, yaw: cutYaw(fr, 0, 1) }, { t: 7.4, f: 0, s: 0, yaw: fwd }];
    tig.keys = [{ t: 0, f: 0.1, s: 1.15, yaw: cutYaw(fr, 0.4, -1) }, { t: 1.5, f: 0.1, s: 1.15, yaw: cutYaw(fr, 0.4, -1) }, { t: 3.0, f: -0.62, s: 0.2, yaw: fwd }, { t: 4.4, f: -0.62, s: 0.2, yaw: fwd }, { t: 5.5, f: 0, s: 0.92, yaw: cutYaw(fr, 0, -1) }, { t: 7.0, f: 0, s: 0.92, yaw: cutYaw(fr, 0, -1) }, { t: 7.4, f: 0.05, s: 0.9, yaw: cutYaw(fr, 1, -0.4) }];
    cad.keys = [{ t: 0, f: 1.9, s: -1.45, yaw: cutYaw(fr, -1.9, 1.45) }];
    tig.acts = [{ c: 'hold', t0: 0, t1: 4.4, fi: 0.01 }, { c: 'shake', t0: 5.8, t1: 7.0 }, { c: 'applaud', t0: 7.4, t1: 9.2 }];
    you.acts = [{ c: 'back', t0: 3.2, t1: 4.6 }, { c: 'shake', t0: 5.8, t1: 7.0 }, { c: 'cheer', t0: 7.3, t1: 9.2 }];
    cad.acts = [{ c: 'applaud', t0: 4.4, t1: 6.6 }];
    cad.plate = cutNamePlate(cad, bibName(save.career));
    ev.push({ t: 4.15, fn: () => { for (const m of you.jackets) m.visible = true; held.root.visible = false; CUT.pop = 0.3; crowdReact('cheer', fr.x, fr.z, { r: 400, fade: 500, min: 1, snd: 'cheer', gain: 1.0, then: 'applaud' }); } });
    // the held jacket: between Tiger's hands, then onto your back
    const _a = new V3(), _b = new V3();
    const step = (t) => {
      if (!held.root.visible) return;
      const W = tig.o.w, H = tig.o.h;
      tig.bones[4].localToWorld(_a.set(0.007 * W, -0.29 * H, 0.015)); tig.bones[6].localToWorld(_b.set(-0.007 * W, -0.29 * H, 0.015));
      _a.add(_b).multiplyScalar(0.5);
      const pw = cutW(fr, -0.12, 0), gy = cutGround(pw[0], pw[1]), k = cutEase((t - 3.0) / 1.15);
      held.root.position.set(_a.x + (pw[0] - _a.x) * k, _a.y - 1.25 + (gy - _a.y + 1.25) * k, _a.z + (pw[1] - _a.z) * k);
      let dy = you.root.rotation.y - tig.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      held.root.rotation.y = tig.root.rotation.y + dy * k;
    };
    // over your caddie's shoulder (the name), in on the jacket going on, then round to you and Tiger
    const cam = cutFit(fr, (k) => cutKeys([[0, 1.25 + 3.0 * k, -1.9 - 0.8 * k, 1.5, 0, 0.35, 1.3, 44], [3.0, 1.25 + 2.6 * k, -1.9 - 0.6 * k, 1.5, 0, 0.3, 1.3, 42], [5.6, 0.6 + 2.4 * k, -1.0 * k, 1.55, 0, 0.3, 1.3, 38], [9.0, 0.4 + 2.9 * k, 0.4, 1.45, 0, 0.45, 1.25, 38]]), [0, 0.3]);
    const said = window.Pros && Pros.line('tiger', 'jacket', 'j');   // round 27
    return { dur: 9.0, fr, figs, cam, ev, extra: [held], step, say: said ? { t0: 5.6, t1: 8.8, who: CUT_PRO.tiger.name, line: said } : null, cap: { t0: 4.4, t: 'AUGUSTA NATIONAL · APRIL 2019', s: 'The green jacket', n: yourName() + ', Masters champion' } };
  };

  // ---- running a scene
  const CUT = { on: false, t: 0, sc: null, done: null, kind: null, pill: 0, saved: null, ms: 0, msMax: 0, frames: 0, pop: 0, ended: 0, wall: 0 };
  const _cp = new V3(), _cl = new V3();
  function cutPose(fg, t, dt) {
    // where it stands: the keyframes, eased; it walks while it moves
    const K = fg.keys; let i = 0; while (i < K.length - 2 && K[i + 1].t <= t) i++;
    const a = K[i], b = K[Math.min(i + 1, K.length - 1)], u = b === a || b.t <= a.t ? 1 : cutEase((t - a.t) / (b.t - a.t));
    const f = a.f + (b.f - a.f) * u, s = a.s + (b.s - a.s) * u;
    let dy = b.yaw - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); const yaw = a.yaw + dy * u;
    const p = cutW(CUT.sc.fr, f, s), moved = Math.hypot(p[0] - fg.pos.x, p[1] - fg.pos.z);
    const sp = dt > 0 && fg.posOk ? moved / dt : 0; fg.pos.x = p[0]; fg.pos.z = p[1]; fg.pos.yaw = yaw; fg.posOk = true;
    fg.walkW = (fg.walkW || 0) + (Math.min(1, sp / 0.7) - (fg.walkW || 0)) * Math.min(1, dt * 8);
    fg.phase += moved / 1.15;
    const A = fg.A; CUT_CLIP.idle(t, fg.sd, A);
    if (fg.walkW > 0.01) { _cutM.fill(0); CUT_CLIP.walk(fg.phase, _cutB, _cutM); cutMix(A, fg.walkW); }
    for (const c of fg.acts) {
      const fi = c.fi != null ? c.fi : 0.35, fo = c.fo != null ? c.fo : 0.4, w = cutWin(t, c.t0, c.t1, fi, fo); if (w <= 0) continue;
      _cutM.fill(0); CUT_CLIP[c.c](t - c.t0, _cutB, _cutM); cutMix(A, w);
    }
    const lift = fg.walkW * 0.022 * Math.abs(Math.sin(fg.phase * Math.PI * 2));
    fg.root.position.set(p[0], cutGround(p[0], p[1]) + lift, p[1]); fg.root.rotation.y = yaw;
    for (let k = 0; k < 11; k++) fg.bones[k].rotation.set(A[k * 3], A[k * 3 + 1], A[k * 3 + 2]);
  }
  function cutCam(t) {
    const sc = CUT.sc, q = sc.cam(Math.min(t, sc.dur)), fr = sc.fr, gy = cutGround(fr.x, fr.z);
    const p = cutW(fr, q[0], q[1]), l = cutW(fr, q[3], q[4]);
    const floor = cutGround(p[0], p[1]) + 0.5;
    _cp.set(p[0], Math.max(floor, gy + q[2]), p[1]); _cl.set(l[0], gy + q[5], l[1]);
    camera.position.copy(_cp); camera.lookAt(_cl);
    if (Math.abs(camera.fov - q[6]) > 1e-6) { camera.fov = q[6]; camera.updateProjectionMatrix(); }
  }
  function cutStep(dt) {
    if (!CUT.on) return;
    const t0 = performance.now();
    try {
      CUT.t += dt; const t = CUT.t, sc = CUT.sc;
      while (sc.ev.length && sc.ev[0].t <= t) { const e = sc.ev.shift(); try { e.fn(); } catch (er) { console.error(er); } }
      for (const fg of sc.figs) cutPose(fg, Math.min(t, sc.dur), dt);
      if (CUT.pop > 0) { CUT.pop = Math.max(0, CUT.pop - dt); const k = 1 + 0.25 * CUT.pop; for (const m of sc.figs[0].jackets) m.scale.set(k, 1 + 0.1 * CUT.pop, k); }
      for (const fg of sc.figs) fg.root.updateMatrixWorld(true);
      if (sc.step) sc.step(t);
      cutCam(t);
      const capOn = t >= sc.cap.t0 && t < sc.dur - 0.25; if (capOn !== CUT.capOn) { CUT.capOn = capOn; $('cutCap').classList.toggle('on', capOn); }
      const sayOn = !!(sc.say && t >= sc.say.t0 && t < sc.say.t1); if (sayOn !== CUT.sayOn) { CUT.sayOn = sayOn; $('cutSay').classList.toggle('on', sayOn); }   // round 27
      const pillOn = t < CUT.pill; if (pillOn !== CUT.pillOn) { CUT.pillOn = pillOn; $('cutSkip').classList.toggle('on', pillOn); }
      CUT.frames++;
      if (t >= sc.dur) cutEnd('done');
    } catch (e) { console.error(e); cutEnd('error'); }
    const ms = performance.now() - t0; CUT.ms += ms; if (ms > CUT.msMax) CUT.msMax = ms;
  }
  // the public hook the career code calls
  window.__cutscene = function (kind, info, done) {
    let called = false;
    const fin = () => { if (called) return; called = true; try { done && done(); } catch (e) { console.error(e); } };
    if (CUT.on) cutEnd('abort');
    let sc = null;
    try { if (G.hole && G.ball && CUTSC[kind] && info && CS[info.stop]) sc = CUTSC[kind](info); } catch (e) { console.error(e); sc = null; }
    if (!sc) { fin(); return; }
    // what to put back: the mode, the camera (spring state and lens), the HUD
    CUT.saved = { mode: G.mode, hud: hudOn, timer: G.timer, cam: { pos: cam.pos.clone(), look: cam.look.clone(), tPos: cam.tPos.clone(), tLook: cam.tLook.clone(), vel: cam.vel.clone(), lvel: cam.lvel.clone(), fov: cam.fov, tFov: cam.tFov, fovV: cam.fovV, k: cam.k },
      cpos: camera.position.clone(), cquat: camera.quaternion.clone(), cfov: camera.fov };
    if (G.crowdCam) Bub.camEnd();
    for (const fg of sc.figs) scene.add(fg.root);
    for (const x of sc.extra || []) scene.add(x.root);
    Object.assign(CUT, { on: true, t: 0, sc, done: fin, kind, pill: 0, pillOn: false, capOn: false, ms: 0, msMax: 0, frames: 0, pop: 0, wall: performance.now() });
    G.mode = 'cut';
    hideScreens(); hideTransients(); flyCaption(null); showHUD(false);
    $('cutT').textContent = sc.cap.t; $('cutS').textContent = sc.cap.s || ''; $('cutN').textContent = sc.cap.n || '';
    $('cutCap').classList.remove('on'); $('cutSkip').classList.remove('on');
    $('cutSayL').textContent = sc.say ? '\u201C' + sc.say.line + '\u201D' : ''; $('cutSayW').textContent = sc.say ? sc.say.who : ''; $('cutSay').classList.remove('on'); CUT.sayOn = false;   // round 27
    const L = $('cutLayer'); L.hidden = false; L.classList.add('on');
    cutStep(0);
    CUT.awake = 0; CUT.seenF = CUT.frames || 0; cutWatch();
  };
  // a scene that stops getting frames (an error each frame, a stalled loop) still ends, a few seconds after it should have
  function cutWatch() {
    setTimeout(() => { if (!CUT.on) return; if (!document.hidden && CUT.frames > (CUT.seenF || 0)) CUT.awake = (CUT.awake || 0) + 1500; CUT.seenF = CUT.frames; if (CUT.awake > (CUT.sc.dur + 6) * 1000 && CUT.t < CUT.sc.dur) cutEnd('watchdog'); else cutWatch(); }, 1500);   // review fix: only time on screen with frames arriving counts
  }
  function cutEnd(why) {
    if (!CUT.on) return;
    const sc = CUT.sc, S0 = CUT.saved, fin = CUT.done;
    CUT.on = false; CUT.ended = why; CUT.last = { kind: CUT.kind, why, t: CUT.t, frames: CUT.frames, ms: CUT.frames ? CUT.ms / CUT.frames : 0, msMax: CUT.msMax };
    for (const fg of sc.figs) { scene.remove(fg.root); for (const g of fg.geos) g.dispose(); if (fg.plate) { fg.plate.geo.dispose(); fg.plate.mat.dispose(); fg.plate.tex.dispose(); } }
    for (const x of sc.extra || []) { scene.remove(x.root); for (const g of x.geos) g.dispose(); }
    CUT.sc = null; CUT.done = null;
    const L = $('cutLayer'); L.classList.remove('on'); L.hidden = true; $('cutCap').classList.remove('on'); $('cutSkip').classList.remove('on'); $('cutSay').classList.remove('on'); CUT.sayOn = false;
    // the camera, its spring and its lens exactly as they were; the HUD and the mode
    const c = S0.cam; cam.pos.copy(c.pos); cam.look.copy(c.look); cam.tPos.copy(c.tPos); cam.tLook.copy(c.tLook); cam.vel.copy(c.vel); cam.lvel.copy(c.lvel); cam.fov = c.fov; cam.tFov = c.tFov; cam.fovV = c.fovV; cam.k = c.k;
    camera.position.copy(S0.cpos); camera.quaternion.copy(S0.cquat); camera.fov = S0.cfov; camera.updateProjectionMatrix();
    if (G.mode === 'cut') { G.mode = S0.mode; G.timer = S0.timer; }
    showHUD(S0.hud);
    CUT.saved = null;
    fin();
  }
  function cutTap() { if (!CUT.on) return; CUT.pill = CUT.t + 3; if (!CUT.pillOn) { CUT.pillOn = true; $('cutSkip').classList.add('on'); } }
  function cutSkip() { if (!CUT.on || !CUT.pillOn) return; Snd.play('tick'); cutEnd('skip'); }
  $('cutLayer').addEventListener('pointerdown', (e) => { if (e.target && e.target.id === 'cutSkip') return; cutTap(); });
  $('cutSkip').addEventListener('pointerdown', (e) => e.stopPropagation());
  $('cutSkip').addEventListener('click', (e) => { e.stopPropagation(); cutSkip(); });
  function safeTop() { const k = VW + 'x' + VH; if (k !== stKey) { stKey = k; stVal = parseFloat(getComputedStyle($('safeProbe')).paddingTop) || 0; } return stVal; }
  let stKey = '', stVal = 0;

  /* =================== main loop =================== */
  let last = performance.now();
  // round 16: steady frame pacing. A frame's timestamp can come a little early or late (touch handling, a busy main thread),
  // and drawing each frame with its raw time makes the club step unevenly. The game clock runs on a grid of the screen's refresh
  // period P (the median of the first frame times, then locked to the timestamps): each frame advances it by a whole number of
  // periods, and a tenth of what's left over pulls it back in phase, so the clock never drifts from real time
  const PACE = { n: 0, buf: new Float32Array(24), P: 0, ts: 0, V: 0, slowT: 0, told: false };
  function paceDt(raw) {
    const Q = PACE; Q.ts += raw;
    if (!Q.P) {
      Q.buf[Q.n++] = raw; Q.V = Q.ts;
      if (Q.n >= 16) { const v = Array.from(Q.buf.subarray(0, Q.n)).filter((x) => x > 5 && x < 60).sort((x, y) => x - y); if (v.length >= 10) Q.P = v[v.length >> 1]; else Q.n = 0; }
      return raw;
    }
    if (raw > 4 * Q.P || raw <= 0) { Q.V = Q.ts; if (raw > 0.25 * Q.P && raw < 60) Q.P = 0, Q.n = 0; return raw; }   // a long stall or a new refresh rate: start over
    const V0 = Q.V, n = Math.max(1, Math.round((Q.ts - Q.V) / Q.P)); Q.V += n * Q.P;
    const e = Q.ts - Q.V; Q.V += 0.1 * e; Q.P += 0.002 * e;
    if (Math.abs(Q.ts - Q.V) > 2 * Q.P) { Q.V = Q.ts; Q.P = 0; Q.n = 0; return raw; }
    return Q.V - V0;
  }
  // round 16: at 30 frames a second (Low Power Mode on an iPhone) say once a session why the swing looks choppier
  function paceNote(dt) {
    const Q = PACE; if (Q.told) return;
    Q.slowT = Q.P > 25 && G.mode === 'aim' && !G.paused && !menuCovers() ? Q.slowT + dt : 0;
    if (Q.slowT > 2.5) { Q.told = true; showToast('30 FPS', 'Low Power Mode caps the game at 30 frames a second. Turning it off makes the swing smoother', 3600); }
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (G.manual) { last = now; return; }
    const raw = now - last;
    const dt = Math.max(0, Math.min(0.05, paceDt(raw) / 1000)); last = now;   // round 24: never a negative step (a clock reset from a tap handler ran time backwards)
    runFrame(dt, true);
    if (DEV) markVis();   // round 24
    sharpStep(raw);
    paceNote(dt);
    perfFrame(raw, now);
  }
  function runFrame(dt, draw) {
    try { update(dt); } catch (e) { console.error(e); }
    if (draw && !menuCovers()) { sky.position.copy(camera.position); pBeg('render'); cullFrame(); renderer.render(scene, camera); pEnd('render'); }
    pBeg('drawFX'); drawFX(dt); pEnd('drawFX');
  }
  // headless tests drive frames by hand with a fixed dt
  function testTick(dt, draw) { const t0 = performance.now(); runFrame(dt, draw); perfFrame(performance.now() - t0, performance.now()); }

  function update(dt) {
    G.time += dt; G.lastDt = dt;
    shaderTime.value += dt;
    const h = G.hole;
    if (!h) return;
    if (G.paused) { if (!MK.on) updateCamera(dt); return; }   // round 24: Mark it holds the view exactly where it was
    swayAmt.value = 0.35 + h.wind.speed * 0.12;
    updateClouds(dt);
    stepGeese(dt);   // round 18
    const sdt = dt; G.sdt = sdt;   // round 8: no slow motion, the shot always runs in real time
    stepAfter();
    // the club steps before the mode logic so a contact this frame starts the ball flying this frame
    updateClub(sdt); stepPower9(sdt);
    // ambient birds

    cam.tFov = ADDR.fov0;   // the address and intro cameras set their own fov below
    if (G.mode !== 'intro' && fadeEl && fadeEl._a !== '0') introFade(0);   // round 20: the intro's dip never stays
    switch (G.mode) {
      case 'menu': {
        G.menuAng += dt * 0.045;
        const cx = (h.green.x + h.pin.x * 0) * 0.6, cz = h.len * 0.55;
        const R = h.len * 0.55 + 60;
        cam.tPos.set(cx + Math.sin(G.menuAng) * R, h.height(cx, cz) + 55 + Math.sin(G.menuAng * 1.7) * 10, cz + Math.cos(G.menuAng) * R);
        cam.tLook.set(cx, h.height(cx, cz), cz); cam.k = 1.5;
        break;
      }
      case 'flyover': flyStep(dt); break;   // round 18
      case 'cut': cutStep(dt); break;   // career round: a cutscene
      case 'intro': introStep(dt); break;   // round 20: one calm move (introPlan)
      case 'impact': stepCamYaw(dt); addressCam(); break;
      case 'aim': case 'swing': {
        const k = G.keys;
        const rate = (k.shift ? 0.12 : 0.6) * (isPutter() ? 0.25 : 1);
        if (!G.look) {
          if (k.left) { G.aim += rate * dt; G.previewDirty = true; }
          if (k.right) { G.aim -= rate * dt; G.previewDirty = true; }
        }
        // round 6: the aim coasts after a drag; the camera's yaw springs after the aim
        stepAimDrag(dt); stepAimCoast(dt); stepCamYaw(dt);
        if (G.look) lookCam(dt); else addressCam();
        break;
      }
      case 'flight': {
        G.acc += sdt * (G.ff ? 4 : 1);
        let n = 0;
        const bl = G.ball, ip = G.ip;
        while (G.acc >= E.DT && n < 200) {
          G.acc -= E.DT; n++;
          ip.x = bl.x; ip.y = bl.y; ip.z = bl.z;   // position before this step, for drawing between steps
          G.ivy = bl.vy; G.ivAir = bl.state === 'air';   // vertical speed before the step (a dunk from the air keeps it)
          G.ball.step(h, E.DT, G.evq);
          if (bl.state === 'roll' && bl.cupT > 0) { if (!G.cupEntry) { G.cupEntry = true; if (!G.sinkS) sinkLookahead(); } } else G.cupEntry = false;
          if (G.evq.length) handleEvents();
          if ((n & 7) === 1) { crowdFlight(); crowdPuttWatch(); }   // round 17
          const st = G.ball.state;
          if (st !== 'air' && st !== 'roll') { shotEnded(); break; }
        }
        ballInterp();
        if (G.mode === 'flight') { flightCam(); easeCam(); }
        break;
      }
      case 'settle': {
        flightCam(); easeCam();
        if (!G.crowdCam && !Bub.holds()) G.timer -= dt;   // round 17.2: the crowd cam holds the settle (round 20: and a line not read yet)
        if (G.timer <= 0) nextShot();
        break;
      }
      case 'holed': {
        G.orbit += dt * 0.3;
        const p = h.pin;
        cam.tPos.set(p.x + Math.sin(G.orbit) * 2.6, p.y + 1.05, p.z + Math.cos(G.orbit) * 2.6);
        cam.tLook.set(p.x, p.y + 0.05, p.z); cam.k = 2.2;
        if (!G.crowdCam && !Bub.holds()) G.timer -= dt;
        if (G.timer <= 0) { G.mode = 'card'; showCard(); }
        break;
      }
      case 'card': {
        G.orbit += dt * 0.12;
        const p = h.pin;
        cam.tPos.set(p.x + Math.sin(G.orbit) * 14, p.y + 7, p.z + Math.cos(G.orbit) * 14);
        cam.tLook.set(p.x, p.y, p.z); cam.k = 1.5;
        break;
      }
    }
    if (G.mode !== 'flight') ballInterp();
    updateCamera(dt);
    updateBallVisual(sdt);
    pBeg('updateTracer'); updateTracer(); pEnd('updateTracer');
    pBeg('updateAimVisuals'); updateAimVisuals(); pEnd('updateAimVisuals');
    updateFlag(G.time);
    pBeg('updateParticles'); updateParticles(sdt); updateDivots(sdt || 0); pEnd('updateParticles');
    updateDots(G.time);
    updateCrowd(dt); Bub.step();   // round 17
    if (G.mode === 'aim' || G.mode === 'swing' || G.mode === 'flight') updateHUD(false);
    updatePowerCard();
    hudVis();
  }

  /* =================== swing input =================== */
  const touch = $('touch');
  function swingLen() { const Z = FEEL.swingZone, k = Z.clubK[G.club] || 1; return Math.min(Z.capMax, clamp(VH * Z.len, Z.lenMin, Z.lenMax) * k); }
  // round 7: power for a pull fraction f (FEEL.power): full swings f^exp up to 1 (round 13.1: and no further; it was linear to a 1.12 cap); putts f
  function pullPower(f) { f = clamp(f, 0, 1.12); return isPutter() ? f : Math.pow(Math.min(f, 1), G.club >= 8 ? FEEL.power.wedgeExp : FEEL.power.exp); }   // round 15: PW and wedges gentler at the low end   // round 13.1: full swings stop at 100%; pulling past it only adds error (overswing)
  // the carry the card and the ring show for a full-swing power (lie and upgrades, no wind)
  function pullCarry(pw) { const c = E.CLUBS[G.club]; return E.carryFor(c, pw) * lieMul(c, G.lie); }
  // finger trail for the swing overlay, kept in fixed arrays so moving the finger allocates nothing
  const TRAIL = { x: new Float32Array(60), y: new Float32Array(60), t: new Float64Array(60), n: 0, h: 0 };
  function trailPush(x, y, t) { const i = TRAIL.h; TRAIL.x[i] = x; TRAIL.y[i] = y; TRAIL.t[i] = t; TRAIL.h = (i + 1) % 60; if (TRAIL.n < 60) TRAIL.n++; }
  // ---- round 6 gestures: one rule, no zones. A one-finger press anywhere but a button (the top cards let touches through) waits
  // for FEEL.gesture.decidePx of movement. Within swingDeg of straight down it is a swing and the press point is the start line,
  // exactly as before (the samples so far are replayed into it); anything else turns the aim (sideways movement only). A tap
  // does nothing in aim. The full pull is swingLen wherever it starts; started low, its power stops growing at the bottom edge
  function pressDecide(p, x, y) {
    const dx = x - p.x0, dy = y - p.y0, Gs = FEEL.gesture;
    if (Math.hypot(dx, dy) < Gs.decidePx) return null;
    return dy > 0 && Math.atan2(Math.abs(dx), dy) <= Gs.swingDeg * D2R + 1e-9 ? 'swing' : 'aim';   // 35 deg itself is a swing
  }
  function onDown(e) {
    Snd.init();
    if (G.paused || e.button > 0) return;
    if (G.crowdCam) return;   // career round: only the Skip pill skips a patron's line (round 17.2-20: a tap skipped the crowd cam)
    if (G.mode === 'flyover') { FLY.hold = true; return; }   // round 18: hold to go faster
    if (G.mode === 'intro') { G.timer = 99; return; }   // round 20: straight to the address
    if (G.mode === 'impact') return;
    if (G.mode === 'flight') { G.ff = true; return; }
    if (G.mode === 'settle') { G.timer = Math.min(G.timer, 0.15); Bub.hurry(); return; }   // round 20: a waiting line comes now, not never
    if (G.mode === 'holed') { G.timer = Math.min(G.timer, 0.3); Bub.hurry(); return; }
    if (G.mode !== 'aim') return;
    if ($('toast').classList.contains('show')) hideTransients('banner');   // round 20: the last shot's toast stays up at address until a touch
    const x = e.clientX, y = e.clientY;
    try { touch.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
    if (G.map || G.look) { viewDown(e.pointerId, x, y); return; }
    if (G.press || G.aimDrag) return;   // one finger at a time
    G.aimCoast = null;                  // a press catches a coasting aim
    G.press = { id: e.pointerId, x0: x, y0: y, t0: performance.now(), smp: [] };
  }
  function onMove(e) {
    if (G.vptr && G.vptr.has(e.pointerId)) { viewMove(e.pointerId, e.clientX, e.clientY); return; }
    const now = performance.now();
    // when the sample was taken: the event's own timestamp if it is on this clock (it is on phones), else the handling time.
    // Used only for the club's prediction; the shot (tempo clock, power, path) still runs on the handling time
    const tS = e.timeStamp > 0 && Math.abs(e.timeStamp - now) < 100 ? e.timeStamp : now;
    const p = G.press;
    if (p && e.pointerId === p.id) {
      p.smp.push([e.clientX, e.clientY, now, tS]);
      const k = pressDecide(p, e.clientX, e.clientY);
      if (!k) return;
      G.press = null;
      G.gesture = { kind: k, x0: p.x0, y0: p.y0, x: e.clientX, y: e.clientY, n: p.smp.length };
      if (k === 'swing') startSwing(p); else startAimDrag(p, e.clientX, now);
      return;
    }
    if (G.aimDrag && e.pointerId === G.aimDrag.id) { aimDragTo(e.clientX, now); return; }
    const s = G.swing;
    if (!s || e.pointerId !== s.id || G.mode !== 'swing') return;
    swingMove(s, e.clientX, e.clientY, now, tS);
  }
  // a swing from a decided press: the same state the press would have made, then every sample since replayed in order
  function startSwing(p) {
    const s = G.swing = { id: p.id, x0: p.x0, y0: p.y0, x: p.x0, y: p.y0, xLow: p.x0, yLow: p.y0, maxDy: 0, phase: 'back', power: 0, pull: 0, t0: p.t0, tBottom: 0, tLift: p.t0, ix: p.x0 };
    TRAIL.n = 0; trailPush(p.x0, p.y0, p.t0);
    G.mode = 'swing'; G.beamT = 99; updateHUD(true); Bub.swingStart();   // round 17: the swing fades any bubble at once
    for (const q of p.smp) { if (G.swing !== s || G.mode !== 'swing') break; swingMove(s, q[0], q[1], q[2], q[3]); }
  }
  // one finger sample of a swing (x, y CSS px; now: handling time; tS: the sample's own time)
  function swingMove(s, x, y, now, tS) {
    const px = s.x, py = s.y;
    s.x = x; s.y = y;
    if (!s.raw) s.raw = []; if (s.raw.length < 120) s.raw.push([Math.round(x - s.x0), Math.round(y - s.y0), Math.round((tS != null ? tS : now) - s.t0)]);   // round 15: the shot log keeps the raw pull
    trailPush(s.x, s.y, now);
    // touch sample interval: mean of the last 4, clamped; it sets how far the downswing is predicted past a sample
    if (s.tm != null && tS > s.tm) { s.iv = s.iv || []; s.iv.push((tS - s.tm) / 1000); if (s.iv.length > 4) s.iv.shift(); let m = 0; for (const v of s.iv) m += v; s.touchDt = clamp(m / s.iv.length, FEEL.down.predictMin, FEEL.down.predictMax); }
    s.tm = tS;
    const L = swingLen();
    const dy = s.y - s.y0;
    if (s.phase === 'back') {
      if (dy > s.maxDy) { s.maxDy = dy; s.tBottom = now; s.xLow = s.x; s.yLow = s.y; }
      // a pause at the bottom is not part of the downswing. A still finger may send no events at all,
      // so the first sample that has risen is credited at most one frame (17 ms) of travel
      if (s.maxDy - dy <= FEEL.tempoLift) { s.tLift = now; s.lifted = false; }
      else if (!s.lifted) { s.lifted = true; s.tLift = Math.max(s.tLift, now - 17); }
      s.pull = clamp(s.maxDy / L, 0, 1.12); s.pullRaw = s.maxDy / L; s.power = pullPower(s.pull) * (s.leak || 1);
      if (s.maxDy > 10 && dy < s.maxDy - Math.max(14, s.maxDy * 0.12)) { s.phase = 'down'; s.tDown = s.tLift; }
    } else if (dy > s.maxDy) { s.phase = 'back'; s.maxDy = dy; s.tBottom = now; s.tLift = now; s.lifted = false; s.pull = clamp(s.maxDy / L, 0, 1.12); s.pullRaw = s.maxDy / L; s.power = pullPower(s.pull) * (s.leak || 1); s.xLow = s.x; s.yLow = s.y; }
    // club reversal (how the club moves only; the shot's threshold above is unchanged): the first sample revPx above the
    // lowest point starts the club down, and finger progress u (0 at the lowest point, 1 at the start line) drives it
    const rise = s.maxDy - dy;
    // the last three (time, progress) samples since the lowest point, for the finger's speed and acceleration at each sample
    const uR = clamp(rise / Math.max(1, s.maxDy), 0, 1);
    if (!s.hq || dy >= s.maxDy) { s.hq = [[tS, 0]]; if (s.ls) s.ls.n = 0; }
    else {
      const q = s.hq, l = q[q.length - 1];
      if (tS - l[0] > 1e-4) {
        q.push([tS, uR]); if (q.length > 3) q.shift();
        // running sums for the least-squares fit of every sample since the lowest point (club downswing estimate only)
        if (uR > 0) {
          const L2 = s.ls || (s.ls = { n: 0 });
          if (!L2.n) { L2.t0 = tS / 1000; L2.S0 = L2.S1 = L2.S2 = L2.S3 = L2.S4 = L2.U0 = L2.U1 = L2.U2 = 0; }
          const x = tS / 1000 - L2.t0, x2 = x * x;
          L2.n++; L2.xl = x; L2.S0 += 1; L2.S1 += x; L2.S2 += x2; L2.S3 += x2 * x; L2.S4 += x2 * x2; L2.U0 += uR; L2.U1 += uR * x; L2.U2 += uR * x2;
        }
      } else l[1] = uR;
    }
    if (!s.rev) { if (s.maxDy > 10 && rise >= FEEL.down.revPx) { s.rev = true; s.tRev = now; s.u = 0; s.uv = 0; s.ua = 0; s.ut = tS; s.useq = 0; } }
    else if (rise <= 0) s.rev = false;
    if (s.rev) {
      // speed and acceleration at this sample from a quadratic through the last three samples (two: accelerating from rest)
      const q = s.hq, n = q.length;
      if (n >= 3) {
        const [a0, a1, a2] = q, f01 = (a1[1] - a0[1]) / ((a1[0] - a0[0]) / 1000), f12 = (a2[1] - a1[1]) / ((a2[0] - a1[0]) / 1000), f012 = (f12 - f01) / ((a2[0] - a0[0]) / 1000);
        s.uv = Math.max(0, f12 + f012 * (a2[0] - a1[0]) / 1000); s.ua = 2 * f012;
      } else if (n === 2) { const d = (q[1][0] - q[0][0]) / 1000; s.ua = 2 * q[1][1] / (d * d); s.uv = s.ua * d; }   // from rest at the lowest sample
      s.u = uR; s.ut = tS; s.useq = (s.useq || 0) + 1;
    }
    if (s.phase === 'down' && s.y <= s.y0) {
      // crossed the start line: impact
      const f = (py - s.y0) / Math.max(1e-3, py - s.y);
      s.ix = px + (s.x - px) * clamp(f, 0, 1);
      fire(now);
    }
  }
  // aim drag: only the sideways part turns the aim (putter finer); on release it coasts (FEEL.aim)
  function aimSens() { return isPutter() ? FEEL.aim.puttSens : FEEL.aim.sens; }
  function startAimDrag(p, x, now) { G.aimDrag = { id: p.id, x: p.x0, t: p.t0, v: 0, to: G.aim, hist: [[p.t0, G.aim]] }; aimDragTo(x, now); }
  function aimDragTo(x, now) {
    const d = G.aimDrag, A = FEEL.aim, dx = x - d.x, dtS = Math.max(0.004, (now - d.t) / 1000);
    d.v += (Math.abs(dx) / dtS - d.v) * (1 - Math.exp(-dtS / 0.04)); d.x = x; d.t = now;
    d.to -= dx * aimSens() * lerp(A.slow, 1, E.smoothstep(A.v0, A.v1, d.v)); G.beamT = 0;
    d.hist.push([now, d.to]);
    while (d.hist.length > 2 && now - d.hist[1][0] > A.velWin * 1000) d.hist.shift();   // ms clock, s tuning
  }
  // each frame: the aim eases to where the finger has put it
  function stepAimDrag(dt) {
    const d = G.aimDrag; if (!d) return;
    const e = (d.to - G.aim) * (1 - Math.exp(-dt / FEEL.aim.tau)); if (Math.abs(e) > 1e-7) { G.aim += e; G.previewDirty = true; G.beamT = 0; }
  }
  function endAimDrag(now) {
    const d = G.aimDrag; G.aimDrag = null; if (!d) return;
    const A = FEEL.aim, h = d.hist, l = h[h.length - 1];
    let v = 0;
    if (now - l[0] <= A.velWin * 1000) { const f = h[0], dt = (l[0] - f[0]) / 1000; if (dt > 1e-3) v = (l[1] - f[1]) / dt; }
    v = clamp(v, -A.coastMax, A.coastMax);
    G.aimCoast = Math.abs(v) > 1e-3 || Math.abs(d.to - G.aim) > 1e-5 ? { v, t: 0, rest: d.to - G.aim } : null; G.beamT = 0;   // rest: what the ease still owes
  }
  // the coast: aim speed v e^(-t/coastTau), stopped at coastT s (exact integral per frame)
  function stepAimCoast(dt) {
    const c = G.aimCoast; if (!c) return;
    const A = FEEL.aim, t1 = Math.min(c.t + dt, A.coastT);
    G.aim += c.v * A.coastTau * (Math.exp(-c.t / A.coastTau) - Math.exp(-t1 / A.coastTau));
    { const g = c.rest * (1 - Math.exp(-dt / A.tau)); G.aim += g; c.rest -= g; }
    c.t = t1; G.previewDirty = true;
    if (c.t >= A.coastT) G.aimCoast = null;
  }
  // look mode and the map: one finger pans (the ground follows the finger), two pinch to zoom. Nothing aims or picks a club
  function curView() { return G.look || G.view; }
  function viewDown(id, x, y) {
    if (!G.vptr) G.vptr = new Map();
    G.vptr.set(id, { x, y });
    if (G.vptr.size === 2) { const [a, b] = [...G.vptr.values()]; G.pinch = { d0: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), z0: curView().zoom }; }
  }
  function viewMove(id, x, y) {
    const P = G.vptr.get(id), V = curView(), L = FEEL.look;
    if (G.look && G.look.phase === 'out') return;
    if (G.vptr.size >= 2) {
      P.x = x; P.y = y;
      if (!G.pinch) return;
      const [a, b] = [...G.vptr.values()];
      V.zoom = clamp(G.pinch.z0 * G.pinch.d0 / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), L.zoomMin, L.zoomMax);
      return;
    }
    const dx = x - P.x, dy = y - P.y; P.x = x; P.y = y;
    viewPan(V, dx, dy);
  }
  function viewUp(id) { G.vptr.delete(id); if (G.vptr.size < 2) G.pinch = null; }
  // pan by a finger move (px): metres per px at the view's focus; screen-down moves are stretched by the ground's tilt
  function viewPan(V, dx, dy) {
    const L = FEEL.look, d = cam.pos.distanceTo(cam.look), m = d * 2 * Math.tan(camera.fov * D2R / 2) / VH * L.panK;
    const sd = Math.max(0.35, (cam.pos.y - cam.look.y) / Math.max(d, 1e-3));
    let fx = cam.look.x - cam.pos.x, fz = cam.look.z - cam.pos.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    const rx = -fz, rz = fx;   // screen right on the ground
    V.px += -rx * dx * m + fx * dy * m / sd; V.pz += -rz * dx * m + fz * dy * m / sd;
    const r = Math.hypot(V.px, V.pz); if (r > L.panMax) { V.px *= L.panMax / r; V.pz *= L.panMax / r; }
  }

  function fire(now) {
    const s = G.swing; if (!s) return;
    const L = swingLen();
    if (s.pull < 0.03) { cancelSwing(); return; }   // round 7: on the pull (3% of swingLen), not the curved power
    // club path from the flick's angle (round 5): the upstroke from the lowest point to where it crosses the start line, from
    // straight up, right +. Right-handed: right is in-to-out (push-draw), left is out-to-in (pull-fade/slice). f = tan(phi) goes
    // through FEEL.path (a dead zone, then a soft slope). The backswing's own angle (press -> lowest point) is kept for display only
    const fRaw = flickTan(s.ix, s.y0, s), bias = flickBias(s.pull), f = fRaw - bias, swipe = pathMap(f);   // round 16: less your natural line
    flickLearn(fRaw, s.pull);
    // round 22: the slant shapes the shot (a draw leaning right, a fade leaning left); learned before this swing's own sample goes in
    const slant = slantOf(s, s.ix), slantNat = slantNatural(), shape = slantShape(slant, s.pull);
    slantLearn(slant, f, s.pull);
    G.phi = Math.atan(f) * 180 / Math.PI;
    G.beta = Math.atan2(s.xLow - s.x0, Math.max(1e-3, s.yLow - s.y0)) * 180 / Math.PI;
    CV.alphaT = swipe;
    const dev = -swipe;
    const td = (now - s.tDown) / 1000;
    const TP = FEEL.tempo, tempoMul = isPutter() ? 1 : td <= TP.slow ? 1 : clamp(1 - (td - TP.slow) * TP.perS, TP.min, 1);   // round 6: no tempo on putts
    const K = FEEL.quick, qk = isPutter() ? 0 : (1 - E.smoothstep(K.q1, K.q0, td)) * E.smoothstep(K.p0, 1, s.power);
    G.swingStats = { phi: G.phi, beta: G.beta };
    G.logIn = { pull: +s.pull.toFixed(3), L: Math.round(L), pullRaw: +(s.pullRaw || s.pull).toFixed(3), f: +f.toFixed(4), fRaw: +fRaw.toFixed(4), bias: +bias.toFixed(4), swipe: +swipe.toFixed(4), td: +td.toFixed(3), tempoMul: +tempoMul.toFixed(3), qk: +qk.toFixed(3),
      slant: +slant.toFixed(4), slantNat: +slantNat.toFixed(4), shape: +shape.toFixed(3),
      press: [Math.round(s.x0), Math.round(s.y0)], low: [Math.round(s.xLow - s.x0), Math.round(s.yLow - s.y0)], cross: Math.round(s.ix - s.x0), raw: thinRaw(s.raw || []) };
    // the finger commits the swing; the shot fires when the clubhead actually reaches the ball
    G.pendingShot = { shape, power: s.power, dev: dev * (1 + K.wild * qk), tempoMul: tempoMul * (1 + K.add * qk), f, over: isPutter() ? 0 : Math.max(0, (s.pullRaw || s.pull) - 1) };   // round 16: the real pull past full   // round 13.1: over = the pull past full (power stays at 100%)
    G.flashAt = { x: s.ix, y: s.y0 };
    if (!CV.spec || CV.ci !== G.club) setupClub(G.club);
    clubCommit();
    G.swing = null;
    G.mode = 'impact';
  }
  function cancelSwing() { G.swing = null; if (G.mode === 'swing') G.mode = 'aim'; }
  function onUp(e) {
    if (G.ff) G.ff = false;
    FLY.hold = false;
    if (G.vptr && G.vptr.has(e.pointerId)) { viewUp(e.pointerId); return; }
    if (G.press && e.pointerId === G.press.id) { const p = G.press; G.press = null; G.gesture = { kind: 'tap', x0: p.x0, y0: p.y0 }; return; }   // a tap does nothing in aim
    if (G.aimDrag && e.pointerId === G.aimDrag.id) { endAimDrag(performance.now()); return; }
    const s = G.swing;
    if (!s || e.pointerId !== s.id) return;
    // released during a fast flick before crossing: count it if it was clearly moving up and near the line
    if (s.phase === 'down' && s.y < s.y0 + swingLen() * 0.22) { s.ix = s.x; fire(performance.now()); return; }
    cancelSwing();
  }
  touch.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', (e) => {
    if (G.swing && e.pointerId === G.swing.id) cancelSwing();
    if (G.press && e.pointerId === G.press.id) G.press = null;
    if (G.aimDrag && e.pointerId === G.aimDrag.id) G.aimDrag = null;
    if (G.vptr && G.vptr.has(e.pointerId)) viewUp(e.pointerId);
    G.ff = false; FLY.hold = false;
  });
  $('btnSkip').addEventListener('click', (e) => { e.stopPropagation(); flyEnd(); });   // round 18
  $('btnSkip').addEventListener('pointerdown', (e) => e.stopPropagation());
  touch.addEventListener('wheel', (e) => {
    if (G.mode !== 'aim' || G.paused) return;
    e.preventDefault();
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (G.map || G.look) { const V = curView(), L = FEEL.look; V.zoom = clamp(V.zoom * Math.exp(d * 0.002), L.zoomMin, L.zoomMax); return; }
    G.aim -= d * (isPutter() ? 0.0004 : 0.0012); G.previewDirty = true; G.beamT = 0;
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (MK.on || (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || ''))) return;   // round 24: typing a note or a name
    if (CUT.on) { if ((e.key === 'Enter' || e.key === 'Escape') && CUT.pillOn) cutSkip(); else cutTap(); e.preventDefault(); return; }   // career round: keys show the Skip pill; Enter or Esc on it skips
    if (e.key === 'ArrowLeft') G.keys.left = true;
    else if (e.key === 'ArrowRight') G.keys.right = true;
    else if (e.key === 'Shift') G.keys.shift = true;
    else if (e.key === 'ArrowUp' && G.mode === 'aim' && !G.look) { changeClub(-1); e.preventDefault(); }
    else if (e.key === 'ArrowDown' && G.mode === 'aim' && !G.look) { changeClub(1); e.preventDefault(); }
    else if ((e.key === 'm' || e.key === 'M') && G.mode === 'aim' && !G.look) toggleMap();
    else if ((e.key === 'l' || e.key === 'L') && G.mode === 'aim') toggleLook();
    else if (e.key === ' ') { if (G.mode === 'flight') G.ff = true; else if (G.mode === 'intro') G.timer = 99; else if (G.mode === 'flyover') flyEnd(); e.preventDefault(); }
    else if (e.key === 'Escape') { if (G.paused) resume(); else if (['aim', 'flight', 'settle', 'intro', 'flyover'].includes(G.mode)) pause(); }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft') G.keys.left = false;
    else if (e.key === 'ArrowRight') G.keys.right = false;
    else if (e.key === 'Shift') G.keys.shift = false;
    else if (e.key === ' ') G.ff = false;
  });

  function changeClub(d) {
    let c = G.club;
    for (let k = 0; k <= PT; k++) { c += d; if (c < 0) c = PT; if (c > PT) c = 0; if (!E.CLUBS[c].empty) break; }   // round 14: skip empty slots
    if (c === 0 && G.lie !== S.TEE && E.CLUBS[0].id === 'DR') { /* driver off the deck is allowed */ }
    G.club = c; G.previewDirty = true; Snd.play('tick'); updateHUD(true);
  }
  // round 6: the map is look-only (drag pans, pinch zooms); it opens centred and unzoomed
  function toggleMap() {
    if (G.look) return;
    G.map = !G.map; G.view = { px: 0, pz: 0, zoom: 1 }; G.press = null; G.aimDrag = null; G.aimCoast = null; G.vptr = null; G.pinch = null; G.beamT = 99;
    Snd.play('tick'); updateHUD(true);
  }
  // round 6: the camera preset (Close, Standard, High) cycles from the bottom bar and is saved; it applies at address and on putts
  function cycleCam() {
    if (G.mode !== 'aim' || G.look) return;
    const i = CAM_PRESETS.indexOf(camPreset()); save.settings.cam = CAM_PRESETS[(i + 1) % CAM_PRESETS.length]; persist();
    Snd.play('tick'); updateHUD(true);
  }
  $('clubPrev').addEventListener('click', () => { if (G.mode === 'aim' && !G.look) changeClub(-1); });
  $('clubNext').addEventListener('click', () => { if (G.mode === 'aim' && !G.look) changeClub(1); });
  $('btnMap').addEventListener('click', () => { if (G.mode === 'aim') toggleMap(); });
  $('btnPause').addEventListener('click', () => pause());
  $('btnCam').addEventListener('click', cycleCam);
  $('btnLook').addEventListener('click', toggleLook);
  // hold to fast-forward (what a tap in flight does)
  $('btnFF').addEventListener('pointerdown', (e) => { if (G.mode === 'flight') { G.ff = true; e.preventDefault(); } });
  for (const t of ['pointerup', 'pointerleave', 'pointercancel']) $('btnFF').addEventListener(t, () => { G.ff = false; });

  /* =================== FX canvas (swing meter) =================== */
  // pin marker: a small flag glyph at a constant pixel size above the pin, when the camera is far from it
  function drawPinMarker() {
    G.pinMarker = 0;
    if (!G.round || G.mode === 'menu' || G.mode === 'holed' || G.mode === 'card' || !world.flag) return;
    const P = FEEL.pinMarker, pin = G.hole.pin, d = camera.position.distanceTo(_v.set(pin.x, pin.y, pin.z));
    const a = E.smoothstep(P.near, P.far, d); if (a <= 0.001) return;
    _v.set(pin.x, pin.y + 2.3, pin.z).project(camera);
    if (_v.z >= 1 || Math.abs(_v.x) > 1 || Math.abs(_v.y) > 1) return;
    const x = (_v.x * 0.5 + 0.5) * VW, y = (0.5 - _v.y * 0.5) * VH - 3, h = P.h, k = h / 18;
    G.pinMarker = a;
    fx.save(); fx.globalAlpha = a; fx.lineJoin = 'round'; fx.lineCap = 'round';
    const glyph = () => { fx.beginPath(); fx.moveTo(x, y); fx.lineTo(x, y - h); fx.lineTo(x + 10 * k, y - h + 3.5 * k); fx.lineTo(x, y - h + 7 * k); };
    fx.strokeStyle = css(PALETTE.cream); fx.lineWidth = 4.5 * k; glyph(); fx.stroke();                     // thin cream outline
    fx.fillStyle = css(PALETTE.yellow); fx.beginPath(); fx.moveTo(x, y - h); fx.lineTo(x + 10 * k, y - h + 3.5 * k); fx.lineTo(x, y - h + 7 * k); fx.closePath(); fx.fill();
    fx.strokeStyle = css(PALETTE.green); fx.lineWidth = 2 * k; fx.beginPath(); fx.moveTo(x, y); fx.lineTo(x, y - h); fx.stroke();
    fx.restore();
  }
  // round 13.1: the hole map's overlay: the ball as a marker you can always find, the aim with the full-power landing spot (club and
  // carry), and from there to the pin with what is left. Putts: a line to the cup with the distance. Drawn on the FX canvas
  const _mp = new THREE.Vector3();
  function mapPt(x, y, z) { _mp.set(x, y, z).project(camera); return _mp.z < 1 ? [(_mp.x * 0.5 + 0.5) * VW, (0.5 - _mp.y * 0.5) * VH] : null; }
  function mapLabel(x, y, text, bg, fg) {
    fx.font = '700 12px Archivo, system-ui, sans-serif'; const w = fx.measureText(text).width + 12, hh = 20;
    const X = clamp(x - w / 2, 4, VW - w - 4), Y = clamp(y - hh / 2, 4, VH - hh - 4);
    fx.fillStyle = bg; fx.beginPath(); fx.moveTo(X + 6, Y); fx.arcTo(X + w, Y, X + w, Y + hh, 6); fx.arcTo(X + w, Y + hh, X, Y + hh, 6); fx.arcTo(X, Y + hh, X, Y, 6); fx.arcTo(X, Y, X + w, Y, 6); fx.closePath(); fx.fill();
    fx.fillStyle = fg; fx.textAlign = 'center'; fx.textBaseline = 'middle'; fx.fillText(text, X + w / 2, Y + hh / 2 + 0.5);
  }
  function drawMapOverlay() {
    const h = G.hole, b = G.ball, M = FEEL.map, PL = PALETTE, cream = css(PL.cream), green = css(PL.green), yellow = css(PL.yellow);
    camera.updateMatrixWorld();
    const by = h.height(b.x, b.z) + 0.05, B = mapPt(b.x, by, b.z), pin = h.pin, Pn = mapPt(pin.x, pin.y, pin.z);
    if (!B) return;
    const club = E.CLUBS[G.club], pv = !club.putter && G.preview;
    const dash = (A, C, w, col, a, seg) => { fx.save(); fx.globalAlpha = a; fx.strokeStyle = 'rgba(20,40,25,0.55)'; fx.lineWidth = w + 2.5; fx.setLineDash(seg); fx.beginPath(); fx.moveTo(A[0], A[1]); fx.lineTo(C[0], C[1]); fx.stroke(); fx.strokeStyle = col; fx.lineWidth = w; fx.stroke(); fx.restore(); };
    fx.save(); fx.lineCap = 'round';
    if (pv) {
      const L = mapPt(pv.x, h.height(pv.x, pv.z) + 0.05, pv.z);
      if (L) {
        dash(B, L, 2.5, cream, 0.95, [8, 6]);
        if (Pn) { const left = Math.hypot(pin.x - pv.x, pin.z - pv.z); if (left > 8) { dash(L, Pn, 1.8, cream, 0.6, [4, 6]); mapLabel((L[0] + Pn[0]) / 2, (L[1] + Pn[1]) / 2, fmtD(left), 'rgba(31,58,42,0.82)', cream); } }
        if (L[0] > -M.ring && L[0] < VW + M.ring && L[1] > -M.ring && L[1] < VH + M.ring) {   // panned or zoomed off the screen: just the line
          fx.strokeStyle = 'rgba(20,40,25,0.6)'; fx.lineWidth = 5; fx.beginPath(); fx.arc(L[0], L[1], M.ring, 0, 6.2832); fx.stroke();
          fx.strokeStyle = yellow; fx.lineWidth = 2.5; fx.stroke();
          mapLabel(L[0], L[1] - M.ring - 14, (CLUB_SHORT[club.id] || club.id) + ' · ' + fmtD(pv.carry), cream, green);
        }
      }
    } else if (Pn) {
      dash(B, Pn, 2.2, cream, 0.9, [6, 6]);
      mapLabel((B[0] + Pn[0]) / 2, (B[1] + Pn[1]) / 2, (club.putter ? fmtFt : fmtD)(distToPin()), 'rgba(31,58,42,0.82)', cream);
    }
    // the ball
    fx.fillStyle = 'rgba(20,40,25,0.55)'; fx.beginPath(); fx.arc(B[0], B[1], M.ball + 2.5, 0, 6.2832); fx.fill();
    fx.fillStyle = cream; fx.beginPath(); fx.arc(B[0], B[1], M.ball, 0, 6.2832); fx.fill();
    fx.fillStyle = green; fx.beginPath(); fx.arc(B[0], B[1], M.ball * 0.38, 0, 6.2832); fx.fill();
    fx.restore();
  }
  // the drawn ball's screen point (CSS px)
  const _bs = new THREE.Vector3();
  function ballScreen() { camera.updateMatrixWorld(); _bs.copy(ballMesh.position).project(camera); return [(_bs.x * 0.5 + 0.5) * VW, (0.5 - _bs.y * 0.5) * VH]; }
  // direction fan over the ball (round 5): the STRAIGHT window as a faint annular sector opening up the screen, a brighter
  // band for the PURE window and a thin centre line. Full swings only; fades in from the press, out from contact
  function drawFan(dt, L) {
    const P = FEEL.path, on = !isPutter() && (G.mode === 'swing' || G.mode === 'impact');
    G.fanA = on ? Math.min(1, (G.fanA || 0) + dt / P.fanIn) : Math.max(0, (G.fanA || 0) - dt / P.fanOut);
    if (G.fanA <= 0.001) return;
    const [cx, cy] = ballScreen(), r0 = P.fanR0 * L, r1 = P.fanR1 * L;
    // round 10: the guide leans along your own pull line, the line a straight flick follows back
    // round 16.1: unless FEEL.path.fanLean, the guide points straight at the target; your pull line and learned flick line are
    // taken care of in the scoring (Taylor: the lean along his down-right pull read as aiming left on every swing)
    if (G.swing) { const t = P.fanLean ? Math.atan(backTan(G.swing)) : 0; G.fanT = (G.fanT || 0) + (t - (G.fanT || 0)) * (1 - Math.exp(-dt / 0.08)); }
    const up = -Math.PI / 2 + (G.fanT || 0);
    const th = Math.atan(P.dead + 0.12 * P.span), tp = Math.atan(P.pure), a = G.fanA, PL = PALETTE;
    const sector = (t0, t1) => { fx.beginPath(); fx.arc(cx, cy, r1, up + t0, up + t1); fx.arc(cx, cy, r0, up + t1, up + t0, true); fx.closePath(); fx.fill(); };
    fx.save();
    fx.fillStyle = rgba(PL.cream, P.fanA * a); sector(-th, -tp); sector(tp, th);
    fx.fillStyle = rgba(PL.cream, P.fanPureA * a); sector(-tp, tp);
    fx.strokeStyle = rgba(PL.cream, P.fanLineA * a); fx.lineWidth = P.fanLineW;
    fx.beginPath(); fx.moveTo(cx + Math.cos(up) * r0, cy + Math.sin(up) * r0); fx.lineTo(cx + Math.cos(up) * r1, cy + Math.sin(up) * r1); fx.stroke();
    fx.restore();
  }
  // the address chevron's point (CSS px): under the ball, raised (round 7: above the ball if it has to) so a fitK x swingLen pull
  // from it ends fitPad px above the bottom edge and the bottom safe-area inset
  function chevronAt() {
    const H = FEEL.hint, bs = ballScreen(), L = swingLen();
    return [bs[0], Math.max(H.chev + 12, Math.min(bs[1] + H.below * VH, VH - safeBottom() - H.fitPad - H.fitK * L))];
  }
  // ---- round 22: target ticks (Taylor, Dec 27, on round 19's FINDINGS B1 and C1: "I guess 3 would be okay"). While the pull
  // readout shows, a small mark on the pull path at the pull that stops the ball at the pin, flanking the thumb (two short dashes
  // either side of the finger, at the start line's height plus that pull x swingLen):
  //   putts (C1): the pull whose roll card equals the "plays" readout (puttPull(plays); the readout has no past-the-hole allowance);
  //   chips and pitches (B1): pin within TICK.chipMaxD, and a PW or wedge, or an iron or hybrid whose needed pull is under
  //   TICK.chipPull (a bump and run); never the driver or a wood.
  //   The pull is found with the game's own ball: struck straight, OK tempo, from this lie and spot (E.shotParams as takeShot uses
  //   it), along the line to the pin, flown and rolled to rest on this hole (wind in, the cup moved away), bisected on the pull until
  //   it stops level with the pin (TICK.iters halvings, 0.2% of the pull). No tick when a full swing stops short (out of reach, or a
  //   tree on the line). TICK.perFrame sims a frame at address and while pulling (1-2 ms each), so nothing hitches; it is ready
  //   about 10 frames after address.
  // Within TICK.near (5%) of the target pull the mark turns yellow and the card's number green. Drawing only: no swing, shot or
  // physics change, and no gate on the Landing guide (it shows whenever the pull readout does)
  const TICK = { chipMaxD: 60, chipPull: 0.75, fMin: 0.02, iters: 9, perFrame: 1, near: 0.05, gap: 17, w: 15, lw: 2.5, a: 0.9, ballPad: 4, good: '#2E7D32' };
  const TK = { key: null, hole: null, job: null, chip: null, last: null, card: '' };
  // the chip job for this ball spot, club and lie (null when no chip tick can apply here)
  function tickChipKey() {
    const h = G.hole, b = G.ball; if (!h || !b || isPutter() || b.state !== 'rest' || !h.pin) return null;
    if (Math.hypot(h.pin.x - b.x, h.pin.z - b.z) > TICK.chipMaxD) return null;
    const c = E.CLUBS[G.club]; if (!c || c.empty || c.id === 'DR' || /^\dW$/.test(c.id)) return null;   // no chips with the driver or a wood
    return G.holeIdx + '|' + b.x + '|' + b.z + '|' + G.club + '|' + G.lie + '|' + c.speed + '|' + c.fullCarry;
  }
  // where the ball stops along the line to the pin (m from the ball) for a pull f
  function tickChipStop(J, f) {
    const club = E.CLUBS[G.club], sp = E.shotParams(club, pullPower(f), 0, J.lie, null), b = J.ball, ev = J.ev;
    b.x = J.x; b.y = J.y; b.z = J.z; b.tIgn = null; b.launch(sp.speed, sp.launch, J.a + (sp.aimOff || 0), sp.spin, sp.side || 0); b.path = null;
    let n = 0;
    for (; n < 6000 && b.state === 'air' && !b.landed; n++) { ev.length = 0; b.step(J.sim, E.DT, ev); }
    for (; n < 40000 && (b.state === 'air' || b.state === 'roll'); n++) { ev.length = 0; b.step(J.sim, E.DT, ev); }
    return (b.x - J.x) * J.ux + (b.z - J.z) * J.uz;
  }
  // a few steps of the chip job (steps = Infinity finishes it); TK.chip = { f, d, stop } once found, else null
  function tickChipStep(steps) {
    const key = tickChipKey();
    if (key !== TK.key || G.hole !== TK.hole) {
      TK.key = key; TK.hole = G.hole; TK.chip = null; TK.job = null;
      if (key) {
        const h = G.hole, b = G.ball, sim = Object.create(h), d = Math.hypot(h.pin.x - b.x, h.pin.z - b.z) || 1e-3;
        sim.pin = { x: 1e9, z: 1e9, y: 0 };   // the cup and flagstick moved away: we want where it stops, not whether it drops
        TK.job = { sim, x: b.x, y: b.y, z: b.z, d, ux: (h.pin.x - b.x) / d, uz: (h.pin.z - b.z) / d, a: Math.atan2(h.pin.x - b.x, h.pin.z - b.z), lie: G.lie, ball: new E.Ball(), ev: [], lo: TICK.fMin, hi: 1, it: -1, stop: 0 };
      }
    }
    const J = TK.job;
    for (let k = 0; J && k < steps && J.it < TICK.iters; k++) {
      if (J.it < 0) { if (tickChipStop(J, 1) < J.d) { TK.job = null; return; } J.it = 0; continue; }   // a full swing doesn't get there
      const m = (J.lo + J.hi) / 2, st = tickChipStop(J, m);
      if (st < J.d) J.lo = m; else J.hi = m;
      J.stop = st; J.it++;
    }
    if (J && J.it >= TICK.iters) { TK.last = J; const f = (J.lo + J.hi) / 2; TK.chip = (G.club >= 8 || f < TICK.chipPull) ? { f, d: J.d, stop: J.stop } : null; TK.job = null; }
  }
  // the target pull now: { kind: 'putt' | 'chip', f (share of swingLen), d (m to the pin), plays (putts) } or null
  function tickTarget() {
    if (!G.hole || !G.ball) return null;
    if (isPutter()) {
      if (FEEL.puttFeel.on) return null;   // round 25: putts by feel, no target dashes (chips keep theirs)
      const pl = puttPlays(); if (!pl) return null;
      const f = puttPull(pl.plays); return f > 0 && f <= 1.12 ? { kind: 'putt', f, d: pl.dist, plays: pl.plays } : null;
    }
    const key = tickChipKey(); if (!key || key !== TK.key || !TK.chip) return null;
    return { kind: 'chip', f: TK.chip.f, d: TK.chip.d, stop: TK.chip.stop };
  }
  function tickNear(s, t) { return !!(s && t && Math.abs((s.pull || 0) - t.f) <= TICK.near * t.f); }
  // from drawFX each frame: the chip job at address and while swinging, and the mark while the pull readout shows
  function targetTicksFX(L) {
    G.tickDrawn = null;
    if (G.mode === 'aim' && !G.map && !G.look) tickChipStep(TICK.perFrame);   // round 22 review: no sims once the swing has started
    const s = G.swing; if (G.mode !== 'swing' || !s) return;
    const t = tickTarget(); if (!t) return;
    const y = s.y0 + t.f * L, x = s.x, near = tickNear(s, t);
    if (y > VH + 4) return;
    // never over the ball: the ball's drawn disc (plus a little) is cut out of the mark
    const bs = ballScreen(), dist = camera.position.distanceTo(ballMesh.position), rpx = ballMesh.scale.x / Math.max(dist, 0.01) * VH / (2 * Math.tan(camera.fov * D2R / 2)) + TICK.ballPad;
    fx.save();
    fx.beginPath(); fx.rect(0, 0, VW, VH); fx.moveTo(bs[0] + rpx, bs[1]); fx.arc(bs[0], bs[1], rpx, 0, Math.PI * 2); fx.clip('evenodd');
    fx.globalAlpha = TICK.a; fx.shadowColor = rgba(PALETTE.green, 0.7); fx.shadowBlur = 4;
    fx.strokeStyle = css(near ? PALETTE.yellow : PALETTE.cream); fx.lineWidth = TICK.lw; fx.lineCap = 'round';
    fx.beginPath();
    fx.moveTo(x - TICK.gap - TICK.w, y); fx.lineTo(x - TICK.gap, y);
    fx.moveTo(x + TICK.gap, y); fx.lineTo(x + TICK.gap + TICK.w, y);
    fx.stroke();
    fx.restore();
    G.tickDrawn = { kind: t.kind, f: t.f, x, y, near, ball: [bs[0], bs[1], rpx] };
  }
  // from updatePowerCard: the big number green within TICK.near of the target pull (never over an overswing's warn)
  function targetTickCard() {
    const s = G.mode === 'swing' ? G.swing : null, t = s ? tickTarget() : null, el = $('pwPct');
    const v = t && tickNear(s, t) && !el.classList.contains('over') ? TICK.good : '';
    if (v !== TK.card) { TK.card = v; el.style.color = v; }
  }
  const TICK_API = { TICK, target: (full) => { if (full) tickChipStep(Infinity); return tickTarget(); }, drawn: () => G.tickDrawn || null, card: () => TK.card, chipStop: (f) => (TK.last ? tickChipStop(TK.last, f) : null) };
  // ---- end round 22: target ticks
  // a cream card (green left edge, like the HUD cards) centred on x with its bottom at y; lines: [text, font, colour, line px]
  function fxCard(x, y, lines, a) {
    fx.save(); fx.globalAlpha = a;
    let w = 0; for (const l of lines) { fx.font = l[1]; w = Math.max(w, fx.measureText(l[0]).width); }
    const lh = lines.map((l) => l[3]), H = lh.reduce((p, v) => p + v, 0) + 10, W = w + 20, x0 = Math.round(x - W / 2), y0 = Math.round(y - H);
    fx.shadowColor = rgba(PALETTE.green, 0.28); fx.shadowOffsetY = 2; fx.shadowBlur = 2;
    fx.fillStyle = css(PALETTE.cream); roundRect(x0, y0, W, H, 8); fx.fill();
    fx.shadowColor = 'transparent'; fx.fillStyle = css(PALETTE.green); fx.fillRect(x0, y0 + 4, 3, H - 8);
    let yy = y0 + 5;
    for (const l of lines) { fx.font = l[1]; fx.fillStyle = l[2]; fx.textAlign = 'center'; fx.textBaseline = 'top'; fx.fillText(l[0], x0 + W / 2 + 1.5, yy); yy += l[3]; }
    fx.restore();
    return [x0, y0, x0 + W, y0 + H];
  }
  // look mode (round 6): over the full-power landing spot, the club's short name and, under it, the distance from there to the pin
  function drawLookMarker() {
    const P = lookSpot(), h = G.hole; _v.set(P.x, h.height(P.x, P.z), P.z).project(camera);
    if (_v.z >= 1 || Math.abs(_v.x) > 1.1 || Math.abs(_v.y) > 1.1) { G.lookMarker = null; return; }
    const x = (_v.x * 0.5 + 0.5) * VW, y = (0.5 - _v.y * 0.5) * VH, c = E.CLUBS[G.club], sn = CLUB_SHORT[c.id] || c.id;
    const brand = 'italic 900 22px Fraunces, Georgia, serif', lab = '700 12px Archivo, system-ui, sans-serif';
    const r = fxCard(x, y - 16, [[sn, brand, css(PALETTE.green), 24], [fmtD(Math.hypot(h.pin.x - P.x, h.pin.z - P.z)) + ' to pin', lab, css(PALETTE.green2), 15]], 1);
    fx.save(); fx.strokeStyle = css(PALETTE.cream); fx.lineWidth = 2; fx.beginPath(); fx.moveTo(x, r[3]); fx.lineTo(x, y - 3); fx.stroke(); fx.restore();
    G.lookMarker = { x, y, box: r };
  }
  // the distance label (round 6): rides just above the drawn ball in flight and on the roll; at rest the final distance holds
  // restT s and fades. Along the ground from the start; yd (m) for full shots, ft (m) for putts
  const DL = { text: '', d: 0, x: 0, y: 0, box: [0, 0, 0, 0], ball: [0, 0, 0], a: 0 }; let dlText = '', dlW = 0;
  function drawDistLabel() {
    G.distLabel = null;
    const sh = G.shot, b = G.ball, F = FEEL.label;
    if (!sh || !(G.mode === 'flight' || G.mode === 'settle') || G.pending || b.state === 'holed' || b.state === 'water') return;
    const moving = G.mode === 'flight' && (b.state === 'air' || b.state === 'roll');
    const a = moving ? 1 : 1 - E.smoothstep(F.restT, F.restT + F.fadeT, G.time - (G.trEnd != null ? G.trEnd : G.time));
    if (a <= 0.01) return;
    const bd = moving ? G.bd : b, d = Math.hypot(bd.x - sh.sx, bd.z - sh.sz), txt = sh.putt ? fmtFt(d) : fmtD(d);
    camera.updateMatrixWorld();
    _v.copy(ballMesh.position).project(camera); if (_v.z >= 1) return;
    const x = (_v.x * 0.5 + 0.5) * VW, y = (0.5 - _v.y * 0.5) * VH;
    // the drawn ball's radius on screen
    const rv = ballMesh.scale.x, dist = camera.position.distanceTo(ballMesh.position), rpx = rv / Math.max(dist, 0.01) * VH / (2 * Math.tan(camera.fov * D2R / 2));
    const yb = y - rpx - F.gap;
    fx.save(); fx.globalAlpha = a;
    fx.font = '700 ' + F.font + 'px Archivo, system-ui, sans-serif'; fx.textAlign = 'center'; fx.textBaseline = 'bottom';
    if (txt !== dlText) { dlText = txt; dlW = fx.measureText(txt).width; }
    fx.shadowColor = rgba(PALETTE.green, 0.9); fx.shadowBlur = 4; fx.fillStyle = css(PALETTE.cream);
    fx.fillText(txt, x, yb);
    fx.restore();
    // what was drawn, for tests (one object, reused)
    DL.text = txt; DL.d = d; DL.x = x; DL.y = yb; DL.box[0] = x - dlW / 2; DL.box[1] = yb - F.h; DL.box[2] = x + dlW / 2; DL.box[3] = yb; DL.ball[0] = x; DL.ball[1] = y; DL.ball[2] = rpx; DL.a = a;
    G.distLabel = DL;
  }
  function drawFX(dt) {
    fx.clearRect(0, 0, VW, VH);
    Bub.pillSync();   // review fix: the patron-line Skip pill hides while paused or in a cutscene
    if (G.paused || !G.hole || CUT.on) return;   // career round: nothing over a cutscene
    if (G.crowdCam) { Bub.draw(); return; }   // round 17.2: the crowd cam shows only the patron's bubble
    drawPinMarker();
    const L = swingLen();
    drawFan(dt, L);
    const PL = PALETTE, cream = css(PL.cream), green = css(PL.green), yellow = css(PL.yellow), warn = css(PL.warn);
    if (G.mode === 'aim' && !G.map && !G.look) {
      // round 6: the chevron under the ball at every address (the only hint), where a full pull from it fits above the bottom
      // edge; the words under it for the first textShots shots
      const H = FEEL.hint, c = chevronAt(), cx = c[0], cy = c[1];
      fx.save();
      fx.globalAlpha = 0.6 + 0.12 * Math.sin(G.time * 2.5);
      fx.shadowColor = rgba(PL.green, 0.7); fx.shadowBlur = 4;
      fx.strokeStyle = cream; fx.lineWidth = 2.5; fx.lineCap = 'round'; fx.lineJoin = 'round';
      const bob = H.bob * Math.sin(G.time * 3);
      fx.beginPath(); fx.moveTo(cx - H.chev, cy - 8 + bob); fx.lineTo(cx, cy - 8 + H.chev * 0.7 + bob); fx.lineTo(cx + H.chev, cy - 8 + bob); fx.stroke();
      if ((save.shots || 0) < H.textShots) {
        fx.globalAlpha = 0.9; fx.fillStyle = cream;
        fx.font = '700 11px Archivo, system-ui, sans-serif'; fx.textAlign = 'center';
        fx.fillText('PULL DOWN · FLICK UP', cx, cy + H.chev + 10);
      }
      fx.restore();
    }
    G.lookMarker = null;
    if (G.look && G.mode === 'aim' && !isPutter()) drawLookMarker();
    if (G.map && G.mode === 'aim') drawMapOverlay();
    drawDistLabel();
    if (G.mode === 'swing' && G.swing) {
      // round 5: no meter, guide track, trail or finger dot over the play area (power shows in the lie card). The start line stays
      const s = G.swing;
      fx.save();
      fx.strokeStyle = cream; fx.lineWidth = 3; fx.lineCap = 'round';
      fx.beginPath(); fx.moveTo(s.x0 - 26, s.y0); fx.lineTo(s.x0 + 26, s.y0); fx.stroke();
      fx.restore();
    }
    targetTicksFX(L);   // round 22: target ticks
    Bub.draw();   // round 17: patron speech bubbles
    if (G.flash) {
      G.flash.t += dt;
      const f = G.flash, t = f.t / 0.45;
      if (t >= 1) G.flash = null;
      else {
        fx.save();
        fx.strokeStyle = rgba(f.perfect ? PALETTE.yellow : PALETTE.cream, 1 - t);
        fx.lineWidth = 4 * (1 - t) + 1;
        fx.beginPath(); fx.arc(f.x, f.y, 14 + t * 60, 0, Math.PI * 2); fx.stroke();
        fx.restore();
      }
    }
  }
  // finger trail colours, yellow when fresh to cream as it fades (16 steps, built once)
  const trailCol = [];
  for (let i = 0; i < 16; i++) { const c = new THREE.Color(PALETTE.yellow).lerp(new THREE.Color(PALETTE.cream), i / 15); trailCol.push('#' + c.getHexString()); }
  function roundRect(x, y, w, h, r) {
    fx.beginPath(); fx.moveTo(x + r, y); fx.arcTo(x + w, y, x + w, y + h, r); fx.arcTo(x + w, y + h, x, y + h, r);
    fx.arcTo(x, y + h, x, y, r); fx.arcTo(x, y, x + w, y, r); fx.closePath();
  }

  /* =================== HUD =================== */
  let hudT = 0;
  // round 6: which HUD parts show. In flight (to the next address) the strip replaces the top cards; look mode hides everything
  // but the look button; fast-forward only while the ball moves
  let hudOn = false;
  function showHUD(on) { hudOn = on; hudVis(); }
  function hudVis() {
    const on = hudOn && G.mode !== 'flyover', m = G.hold ? 'impact' : G.mode, look = !!G.look;   // round 8: nothing swaps until the cards' turn after contact
    // round 24: no HUD over the course flyover (its caption sat on the bottom buttons and Skip on the hole card)
    const strip = on && !!(G.shot && G.shot.stats) && (m === 'flight' || m === 'settle');
    hudSet('hudTop', 'hidden', !(on && !look && !strip));
    hudSet('rangeCard', 'hidden', !(on && !look && !strip && isRange() && !G.paused));   // career round: the driving range's card
    hudSet('hudStats', 'hidden', !strip);
    hudSet('hudBot', 'hidden', !(on && !look));
    // the look button stands on the horizon, where a leaning beam's far end or a moving camera's landing spot can pass, so it
    // shows once the address view has settled and the beam has faded (and always in look mode)
    const B = FEEL.beam, still = G.camLock && !G.aimDrag && !G.aimCoast && (G.beamT == null || G.beamT >= B.holdT + B.fadeT);
    hudSet('btnLook', 'hidden', !(on && m === 'aim' && !G.map && (look || still)));
    hudSet('btnFF', 'hidden', !(on && m === 'flight' && (G.ball.state === 'air' || G.ball.state === 'roll')));
    hudSet('btnCam', 'hidden', m !== 'aim' && m !== 'swing');   // the camera preset only matters at address (and keeps the low toast slot clear)
  }
  // the flight strip's values, set once at contact. Putts: power as the flat roll, and through
  function angTxt(v) { if (v == null || !isFinite(v)) return '–'; const r = Math.round(v); return Math.abs(r) + '°' + (r > 0 ? 'R' : r < 0 ? 'L' : ''); }
  function unitHtml(t) { const i = t.lastIndexOf(' '); return i < 0 ? t : t.slice(0, i) + '<small>' + t.slice(i + 1) + '</small>'; }
  function fillStats() {
    const st = G.shot && G.shot.stats; if (!st) return;
    for (const id of ['stBack', 'stTempo']) hudSet(id, 'hidden', st.putt);
    hudSet('stSpeed', 'hidden', true);   // career round (Taylor): no mph on screen; the strip keeps power, path and tempo
    hudSet('stPower', 'hidden', !!(st.putt && FEEL.puttFeel.on));   // round 25: no stroke number on a putt
    if (st.putt) hudSet('stPowerV', 'html', unitHtml(fmtFt(st.roll)));
    else {
      hudSet('stPowerV', 'html', Math.round(st.power) + '<small>%</small>');
      hudSet('stPowerV', 'class', 'brandtxt num' + (st.over ? ' warn' : ''));   // round 13.1: power stops at 100%; warn marks an overswing
      hudSet('stBackV', 'text', angTxt(st.back));
      hudSet('stTempoV', 'text', st.slow ? 'SLOW' : 'OK');
      hudSet('stTempoV', 'class', 'brandtxt num' + (st.slow ? ' warn' : ''));
    }
    if (st.putt) hudSet('stPowerV', 'class', 'brandtxt num');
    hudSet('stThruV', 'text', angTxt(st.through));
  }
  // the HUD refreshes about 8 times a second; the DOM is only touched when a value changed
  const hudLast = {};
  function hudSet(id, key, v) {
    const k = id + '.' + key; if (hudLast[k] === v) return; hudLast[k] = v;
    const el = $(id);
    if (key === 'text') el.textContent = v; else if (key === 'html') el.innerHTML = v; else if (key === 'class') el.className = v;
    else if (key === 'hidden') el.hidden = v; else if (key === 'opacity') el.style.opacity = v; else el.setAttribute(key, v);
  }
  // HUD glyph for each lie (24 px, stroked)
  const LIE_GLYPH = {
    [S.TEE]: 'M7 8h10 M12 8v12 M9.5 20h5', [S.FAIRWAY]: 'M3 19h18 M7 19l1-4 M11 19v-5 M15 19l-1-4 M18.5 19l1-3', [S.FRINGE]: 'M3 19h18 M7 19l1-4 M11 19v-5 M15 19l-1-4 M18.5 19l1-3',
    [S.ROUGH]: 'M3 20h18 M6 20l2-10 M10 20V7 M14 20l-1-11 M18 20l2-9', [S.SAND]: 'M3 18c3-5 6-7 9-7s6 2 9 7z M8 15.5h.01 M12 13.5h.01 M16 15.5h.01',
    [S.GREEN]: 'M4 17c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z M12 16V4 M12 4.5h6l-2 2 2 2h-6',
  };
  const CLUB_SHORT = { DR: 'D', PT: 'P' };
  // round 5: power in the lie card while swinging (every frame; DOM writes only when a value changes); back to the lie at contact
  function updatePowerCard() {
    const on = !!(G.round && G.hole) && ((G.mode === 'swing' && G.swing) || (G.mode === 'impact' && G.pendingShot) || (G.hold && G.shot)) && !(FEEL.puttFeel.on && E.CLUBS[G.club] && E.CLUBS[G.club].putter);   // round 25: no roll number on a putt
    // round 19: a putt's readout ("20 ft" over "roll · plays 11 ft") stacks in two lines; on one line it ran under the hole card
    hudSet('lieChip', 'class', 'card info' + (on ? ' power' : '') + (on && E.CLUBS[G.club] && E.CLUBS[G.club].putter ? ' putt' : ''));
    hudSet('liePw', 'hidden', !on);
    if (!on) return;
    const pw = Math.min((G.swing || G.pendingShot || G.shot).power, 1.12), club = E.CLUBS[G.club];
    // round 13.1: a full swing reads 100% at most; past the overswing point (round 16.1: 1.6 x the pull) the number turns warn
    const ovD = FEEL.over.dead, ovr = club.putter ? pw > 1 : G.swing ? (G.swing.pullRaw || G.swing.pull) - 1 > ovD : G.pendingShot ? G.pendingShot.over > ovD : false;   // round 16: warn only where overswing starts
    hudSet('pwPct', 'class', 'brandtxt num' + (ovr ? ' over' : ''));
    if (club.putter) {
      // round 6: the flat roll this pull gives (big) and, smaller, the last putt on this hole
      hudSet('pwPct', 'text', fmtFt(puttRoll(pw)));
      // round 16.2: next to the roll, what the putt plays like (pull until they match); off the green, the last putt as before
      const pl = puttPlays();
      hudSet('pwCarry', 'text', pl ? 'roll · plays ' + fmtFt(pl.plays) : 'roll' + (G.lastPutt != null ? ' · last ' + fmtFt(G.lastPutt) : ''));   // round 13.1: says what the big number is
    } else {
      hudSet('pwPct', 'text', Math.round(pw * 100) + '%');
      hudSet('pwCarry', 'text', fmtD(pullCarry(pw)));
    }
    targetTickCard();   // round 22: target ticks
  }
  function updateHUD(force) {
    if (!G.hole || !G.round) return;
    const now = performance.now();
    if (!force && (now - hudT < 120 || G.hold)) return;
    hudT = now;
    pBeg('updateHUD');
    const h = G.hole;
    hudSet('hHole', 'text', holeNo(G.holeIdx));
    hudSet('hL1', 'text', 'PAR ' + h.par);
    hudSet('hLen', 'text', fmtD(h.len).toUpperCase());
    const d = distToPin();
    const onG = G.lie === S.GREEN || (G.lie === S.FRINGE && d < 25);
    hudSet('hShot', 'text', 'Shot ' + (G.strokes + (G.mode === 'flight' || G.mode === 'settle' ? 0 : 1)));
    hudSet('pinDist', 'text', onG ? fmtShort(d) : fmtD(d));
    // lie: name, any penalty in warn, and the bunker / green detail
    let det = '', pen = '';
    if (G.lie === S.ROUGH) { pen = '−16%'; det = 'distance'; }
    else if (G.lie === S.SAND) { if (E.CLUBS[G.club].sand) { pen = '−12%'; det = 'with wedge'; } else { pen = '−38%'; det = 'distance'; } }
    else if (G.lie === S.GREEN) det = 'Stimp ' + h.stimp.toFixed(1);
    // round 16.2: with the putter out on the green or fringe: what the putt plays like and the rise or fall to the hole
    if ((G.lie === S.GREEN || G.lie === S.FRINGE) && E.CLUBS[G.club].putter && G.mode !== 'flight' && G.mode !== 'settle' && FEEL.puttFeel.on) { const rd = puttReadWords(); if (rd) det = rd; }   // round 25: the read in words
    else if ((G.lie === S.GREEN || G.lie === S.FRINGE) && E.CLUBS[G.club].putter && G.mode !== 'flight' && G.mode !== 'settle') { const pl = puttPlays(); if (pl) det = 'Plays ' + fmtFt(pl.plays) + (fmtRise(pl.rise) ? ' ' + fmtRise(pl.rise) : ''); }
    hudSet('lieTxt', 'text', E.SURF_NAMES[G.lie]);
    hudSet('lieDet', 'text', det); hudSet('lieDet', 'hidden', !det);
    hudSet('liePen', 'text', pen); hudSet('liePen', 'hidden', !pen);
    hudSet('lieGlyph', 'd', LIE_GLYPH[G.lie] || LIE_GLYPH[S.ROUGH]);
    // round rel
    let rel = 0; for (let i = 0; i < G.scores.length; i++) rel += G.scores[i] - G.round.holes[i].par;
    hudSet('relChip', 'text', relStr(rel));
    // wind
    const ws = h.wind.speed;
    hudSet('windSpd', 'text', yd() ? Math.round(ws * 2.237) : Math.round(ws));
    hudSet('windUnit', 'text', yd() ? 'MPH' : 'M/S');
    const aw = Math.atan2(h.wind.x, h.wind.z), rr = aw - G.aim;
    hudSet('windArrow', 'transform', 'rotate(' + (-rr * 180 / Math.PI).toFixed(1) + ')');
    let desc = 'Calm';
    if (ws > 0.6) {
      const along = Math.cos(rr), across = Math.sin(rr);
      const parts = [];
      if (Math.abs(along) > 0.38) parts.push(along > 0 ? 'Helping' : 'Into');
      if (Math.abs(across) > 0.38) parts.push(across > 0 ? 'R → L' : 'L → R');
      desc = parts.join(' · ');
    }
    hudSet('windDesc', 'text', desc);
    // club: short name on the round button, carry (putter: full-pull length) under it
    const c = E.CLUBS[G.club];
    const sn = CLUB_SHORT[c.id] || c.id;
    hudSet('clubName', 'html', /^\d[A-Z]$/.test(sn) ? sn[0] + '<i>' + sn[1] + '</i>' : sn);
    hudSet('clubCarry', 'text', c.putter ? '' : fmtD(effCarry(c)));   // round 13.1: no distance under the putter (the full-pull roll read as a third, different distance to the pin)
    hudSet('btnMap', 'class', 'rbtn map' + (G.map ? ' on' : ''));
    hudSet('btnMap', 'aria-pressed', G.map ? 'true' : 'false');
    // round 6: camera preset, look button (on the address view's horizon, below the top cards)
    hudSet('camName', 'text', CAM_NAMES[camPreset()]);
    hudSet('btnLook', 'class', 'rbtn look' + (G.look ? ' on' : ''));
    hudSet('btnLook', 'aria-pressed', G.look ? 'true' : 'false');
    if (G.mode === 'aim' && !G.look) hudSet('btnLook', 'style', 'top:' + Math.round(clamp(addrHorizonY(), FEEL.look.btnY[0], FEEL.look.btnY[1]) * VH - 26) + 'px');
    hudVis();
    const interactive = G.mode === 'aim';
    hudSet('hudBot', 'opacity', interactive ? 1 : G.mode === 'swing' ? FEEL.hudSwingDim : 0.45);
    rangeHUD();   // career round: the driving range's card in place of the hole card
    pEnd('updateHUD');
  }

  let toastTimer = 0, toastAt = -1e9;
  // one transient card at a time (round 5): a new toast or score popup replaces whatever is showing (round 6: no map hint)
  function hideTransients(keep) {
    if (keep !== 'toast') { $('toast').classList.remove('show'); clearTimeout(toastTimer); }
    if (keep !== 'banner') { $('banner').classList.remove('show'); clearTimeout(bannerTimer); }
  }
  // slot 'low' (round 5): the contact toast sits above the bottom buttons, under the ball's start, because the ball climbs
  // through the band under the HUD cards in flight; every other toast uses that band
  function showToast(q, d, ms, slot, cls) {
    // shot label in the brand face; tags after it smaller (overswing in warn); PURE underlined in yellow; penalties in warn
    const el0 = $('tQ'), parts = (q || '').split(' · '), penalty = /^(WATER|OUT OF BOUNDS)$/.test(parts[0]);
    el0.textContent = '';
    if (q) {
      const lab = document.createElement('span'); lab.className = 'lab'; lab.textContent = parts[0]; el0.appendChild(lab);
      for (let i = 1; i < parts.length; i++) { const t = document.createElement('span'); t.className = 'tag' + (parts[i] === 'OVERSWING' ? ' pen' : ''); t.textContent = ' · ' + parts[i]; el0.appendChild(t); }
    }
    el0.className = 'q brandtxt' + (parts[0] === 'PURE' || cls === 'pure' ? ' pure' : '') + (penalty ? ' pen' : '') + (parts[0].length > 14 ? ' long' : '');
    $('tD').textContent = d || '';
    $('tD').hidden = !d;
    const el = $('toast');
    if (!q && !d) { el.classList.remove('show'); return; }
    hideTransients('toast');
    el.classList.toggle('low', slot === 'low');
    el.classList.add('show'); toastAt = performance.now();
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms || 1600);
  }
  let bannerTimer = 0;
  // the score / hole popup: the toast's card. kind 'under' (yellow underline), 'over' (warn underline) or '' (none)
  function showBanner(w, s, kind, ms) {
    const q = $('bW'); q.textContent = '';
    const lab = document.createElement('span'); lab.className = 'lab'; lab.textContent = w; q.appendChild(lab);
    q.className = 'q brandtxt' + (kind ? ' ' + kind : '');
    $('bS').textContent = s || '';
    const el = $('banner'); hideTransients('banner'); el.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.classList.remove('show'), ms || 2000);
  }

  /* =================== screens =================== */
  const SCREENS = ['scrMenu', 'scrTour', 'scrShop', 'scrBag', 'scrNotice', 'scrHow', 'scrCard', 'scrResults', 'scrPause', 'scrCourses', 'scrTrophy', 'scrLetter', 'scrJacket', 'scrRange', 'scrMarks'];
  function hideScreens() { SCREENS.forEach((s) => { $(s).hidden = true; }); }
  function showScreen(id) { hideScreens(); $(id).hidden = false; $(id).scrollTop = 0; $('mSetBox').hidden = true; }
  // round 14.1: the clubhouse menu is opaque, so while it shows the 3D course isn't drawn (the flyover camera still moves)
  // round 16.3: the pro shop and the bag are opaque too
  const menuEl = $('scrMenu'), menuCovers = () => G.mode === 'menu' && (!menuEl.hidden || !$('scrShop').hidden || !$('scrBag').hidden);
  // the menu's paper grain: a 128 px tile of soft dark specks, made once (no image file, no blend mode)
  (function menuGrain() {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d'); if (!x) return;
      const im = x.createImageData(128, 128);
      for (let i = 0; i < im.data.length; i += 4) { const v = Math.random(); im.data[i] = 70; im.data[i + 1] = 52; im.data[i + 2] = 36; im.data[i + 3] = v < 0.5 ? 0 : Math.round((v - 0.5) * 70); }
      x.putImageData(im, 0, 0);
      const u = 'url(' + c.toDataURL() + ')';
      for (const id of ['mGrain', 'sGrain', 'bGrain', 'tGrain', 'qGrain', 'yGrain']) $(id).style.backgroundImage = u;   // round 16.3: the shop and the bag too
    } catch (e) { /* no canvas: no grain */ }
  })();

  function goMenu() {
    G.introTok = null; if (CUT.on) cutEnd('abort');   // career round
    G.paused = false; if (G.crowdCam) Bub.camEnd();
    if (!G.hole || !G.round) { G.hole = E.buildHole(E.makeRound('showcase', 2, 0).holes[0]); buildWorld(G.hole); }
    G.mode = 'menu'; showHUD(false);
    tracer.begin(); tracer.end();
    renderMenu(); showScreen('scrMenu');
  }
  function renderMenu() {
    $('mCoins').textContent = fmtN(save.coins);
    const cr = save.career;   // career round: the trophy count, the tour's next stop or the event in progress, a letter waiting
    $('mStars').textContent = Object.keys(cr.wins).filter((k) => cr.wins[k]).length;
    const r = save.round;
    $('mContinue').hidden = !r;
    $('mTour').classList.toggle('primary', !r);   // round 14.1: with no round to continue, the Tour is the big gold button
    if (r) $('mContinueSub').textContent = roundTitle(r.def).split(' · ').slice(0, 2).join(' · ') + ' · Hole ' + (r.def.only && r.def.only[r.scores.length] != null ? r.def.only[r.scores.length] + 1 : (r.def.nine === 'back' ? 10 : 1) + r.scores.length);   // round 23: a jump round keeps the real hole numbers
    $('mTourSub').textContent = cr.ev ? CAR.STOPS[cr.ev.stop].event + ' · round ' + (cr.ev.r + 1) : cr.beaten ? 'Champion · play any stop for money' : 'Next: ' + CAR.STOPS[cr.open].event;
    $('mLetter').hidden = !cr.letter;
    $('mQuickSub').textContent = CAR.quickCourses(cr).length + ' course' + (CAR.quickCourses(cr).length > 1 ? 's' : '') + ' opened · 18 or 9 holes';
    // round 14.1: Daily Round is off the menu. Its round kind stays (defFor, roundTitle, finishRound), so a daily round
    // saved before the update still continues and scores, and save.daily stays in the save
    $('mBagSub').textContent = bagSub();   // career round: n clubs · driver 156 yd (no mph)
    $('tSoundV').textContent = save.settings.sound ? 'On' : 'Off';
    $('tUnitsV').textContent = yd() ? 'Yards' : 'Meters';
    $('tGuideV').textContent = save.settings.guide ? 'On' : 'Off';
    if ($('tGfxV')) $('tGfxV').textContent = gfxLabel();   // round 26
    renderDev();   // round 23
  }

  /* =================== career round: the tour, Quick Play, leaderboards, trophies, sponsors and the green jacket ===================
     The logic is in career.js (window.Career); this draws it and runs the rounds. A tour round is def.kind 'career' (stop, r): the
     event's state (your cards, the cut, a playoff) is save.career.ev, and the field is rebuilt from its seed whenever it's needed.
     Quick Play replays the courses opened on the tour, all 18 or a nine, with your own clubs and no money (Taylor, Dec 27). */
  const CS = CAR.STOPS, BON = CAR.BONUS;
  const courseIdx = (key) => E.COURSES.findIndex((c) => c.key === key);
  const careerDef = (i, r, extra) => {
    const S = CS[i], ev = save.career.ev, c = courseIdx(S.course);
    return Object.assign({ kind: 'career', stop: i, r, seed: 'car-' + S.id + '-' + ev.seed + '-r' + r, tier: E.COURSES[c].tier || 6, course: c }, extra || {});
  };
  const quickDef = (course, nine) => ({ kind: 'quick', course, nine: nine || null, seed: 'quick-' + Date.now() + '-' + Math.floor(Math.random() * 1e6), tier: E.COURSES[course].tier || 6 });
  const yourName = () => save.career.name || 'You';
  // round 24: the name in two parts. c.name stays the full name (the leaderboard, old saves); c.first / c.last are the parts.
  // An old save with one name keeps it whole; the bib then shows its last word
  const nameFirst = (c) => c.first != null ? c.first : String(c.name || '').trim().split(/\s+/).slice(0, -1).join(' ') || String(c.name || '').trim();
  const nameLast = (c) => c.last != null ? c.last : (String(c.name || '').trim().split(/\s+/).length > 1 ? String(c.name).trim().split(/\s+/).pop() : '');
  const bibName = (c) => String((c && (nameLast(c) || nameFirst(c))) || 'YOU').toUpperCase();
  function nameInputs(row, c) {
    const mk = (ph, v, ac) => { const i = elx('input'); i.placeholder = ph; i.maxLength = 16; i.value = v || ''; i.setAttribute('autocomplete', ac); i.setAttribute('autocapitalize', 'words'); i.spellcheck = false; row.appendChild(i); return i; };
    const f = mk('First name', c ? nameFirst(c) : '', 'given-name'), l = mk('Last name', c ? nameLast(c) : '', 'family-name');
    f.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); l.focus(); } });
    return { f, l };
  }
  function nameSet(c, I) {
    const f = (I.f.value || '').trim().replace(/\s+/g, ' ').slice(0, 16), l = (I.l.value || '').trim().replace(/\s+/g, ' ').slice(0, 16);
    if (!f) { I.f.focus && I.f.focus(); showToast('YOUR NAME', 'Type your first name for the leaderboard', 1400); return false; }
    if (!l) { I.l.focus && I.l.focus(); showToast('LAST NAME', 'Your caddie wears your last name', 1400); return false; }
    c.first = f; c.last = l; c.name = (f + ' ' + l).slice(0, 33); persist(); return true;
  }
  const holeNo = (i) => { const h = G.round && G.round.holes[i]; return h && h.index != null ? h.index + 1 : i + 1; };
  const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const theEvent = (ev) => (/^the /i.test(ev) || /[’']/.test(ev) || !/(Open|Championship|Invitational|Classic)$/.test(ev) ? ev : 'the ' + ev);
  const trophySVG = (id, locked) => (window.Trophies ? Trophies.svg(id, { locked: !!locked }) : '');
  // a nine (Quick Play), or the playoff's one hole: the round's holes narrowed to those, keeping each hole's own number
  function subsetRound(R, def) {
    let idx = null;
    if (def.only) idx = def.only;
    else if (def.nine && R.holes.length > 9) idx = def.nine === 'back' ? [9, 10, 11, 12, 13, 14, 15, 16, 17] : [0, 1, 2, 3, 4, 5, 6, 7, 8];
    if (!idx) return R;
    R.holes = idx.map((i) => R.holes[i]).filter(Boolean); R.par = R.holes.reduce((a, h) => a + h.par, 0);
    return R;
  }
  // money paid on the spot in a tour round (Quick Play pays nothing)
  function payBonus(label, v) {
    if (!(G.def && G.def.kind === 'career') || !v) return 0;
    if (G.noPayHole === G.holeIdx) return 0;   // review fix: this hole paid before you quit; a replay of it pays nothing again
    save.coins += v; G.bonus.push([label, v]);
    if (save.round) { save.round.bonus = G.bonus.slice(); save.round.paidHole = G.holeIdx; persist(); }
    return v;
  }
  // the long drive and closest to the pin are judged on the tee shot of their marked holes; a PURE strike pays $2
  function careerShotBonus(shot, b, h, lie, total) {
    if (!(G.def && G.def.kind === 'career') || !shot || shot.putt) return;
    if (shot.shape === 'PURE') payBonus('Pure strikes', BON.pure);
    const m = G.marks, St = CS[G.def.stop];
    if (!m || G.strokes !== 1) return;
    if (G.holeIdx === m.ld && St.ld && (lie === S.FAIRWAY || lie === S.FRINGE || lie === S.GREEN)) {
      const yds = Math.round(total * E.M2YD);
      if (yds >= St.ld) { payBonus('Long drive · ' + yds + ' yd', BON.ld); setTimeout(() => showToast('LONG DRIVE · +' + money(BON.ld), yds + ' yd in the fairway', 1600), 1900); }
    }
    if (G.holeIdx === m.ctp && lie === S.GREEN) {
      const ft = Math.hypot(b.x - h.pin.x, b.z - h.pin.z) * 3.2808;
      if (ft <= CAR.CTP_FT) { payBonus('Closest to the pin · ' + Math.round(ft) + ' ft', BON.ctp); setTimeout(() => showToast('CLOSEST TO THE PIN · +' + money(BON.ctp), Math.round(ft) + ' ft', 1600), 1900); }
    }
  }
  // how many of each maker's clubs are in the bag (sponsor offers and their bag rule)
  function makerCounts() { const out = {}; for (const s of B.SLOTS) { if (s === 'PT') continue; const c = B.slotClub(save.eq, s), h = c && B.HEAD[c.item]; if (h) out[h.maker] = (out[h.maker] || 0) + 1; } return out; }
  function syncDiscount() { const d = CAR.discount(save.career); save.eq.disc = Object.keys(d).length ? d : undefined; }
  syncDiscount();

  /* ---------- the leaderboard (Taylor: it pops up like a tournament's). The Masters' is the white board with red under par ---------- */
  function boardHTML(rows, top, live, title, masters) {
    const me = rows.findIndex((r) => r.you), rv = rows.findIndex((r) => r.rival); let show = rows.slice(0, top);
    for (const k of [me, rv].filter((k) => k >= top).sort((a, b) => a - b)) show = show.concat(show[show.length - 1] === rows[k - 1] ? [rows[k]] : [{ gap: true }, rows[k]]);   // round 27: the rival too
    const fin = G.round ? G.round.holes.length : 18;
    let h = '<table class="lb' + (masters ? ' masters' : '') + '">' + (title ? '<tr><td class="ttl" colspan="4">' + esc(title) + '</td></tr>' : '') +
      '<tr><th>POS</th><th class="nm">PLAYER</th><th>TOTAL</th><th>' + (live ? 'THRU' : 'TODAY') + '</th></tr>';
    for (const r of show) {
      if (r.gap) { h += '<tr class="gap"><td colspan="4">···</td></tr>'; continue; }
      const last = live ? (r.mc ? 'CUT' : r.thru >= fin ? 'F' : r.thru) : (r.mc ? 'CUT' : r.today == null ? '' : relStr(r.today));
      h += '<tr' + (r.you ? ' class="you"' : r.mc ? ' class="mc"' : '') + '><td>' + CAR.posStr(r) + '</td><td class="nm">' + esc(r.you ? yourName() : r.name) + (r.rival ? '<span class="rv">RIVAL</span>' : '') + '</td><td' + (r.rel < 0 ? ' class="u"' : '') + '>' + relStr(r.rel) + '</td><td>' + last + '</td></tr>';
    }
    return h + '</table>';
  }

  /* ---------- the tour screen: the road, one stop at a time, and a stop's page ---------- */
  const TR = { open: null };
  function stopState(i) { const c = save.career; return i > c.open ? 'lock' : c.ev && c.ev.stop === i ? 'live' : i === c.open && !c.best[CS[i].id] ? 'next' : c.best[CS[i].id] ? 'done' : 'next'; }
  function renderTour() {
    $('tMoney').textContent = fmtN(save.coins);
    if (TR.open != null) return renderStop(TR.open);
    $('tSign').textContent = 'The Tour'; $('tCase').hidden = true; $('tourEvent').hidden = true;
    const box = $('tourList'); box.hidden = false; box.innerHTML = '';
    const c = save.career, top = elx('div', 'tr-top');
    top.appendChild(elx('div', 'tr-prog', (c.beaten ? 'Green jacket won · ' : '') + 'Stop ' + (c.open + 1) + ' of ' + CS.length));
    const seg = elx('div', 'tr-seg');
    for (const [k, nm] of [['normal', 'Game fields'], ['real', 'Real scoring']]) {
      const b = elx('button', c.mode === k ? 'on' : '', nm);
      b.onclick = () => { if (c.ev) { showToast('FIELDS', 'Change it between events', 1400); return; } c.mode = k; persist(); Snd.play('tick'); renderTour(); };
      seg.appendChild(b);
    }
    top.appendChild(seg); box.appendChild(top);
    const road = elx('div', 'tr-road');
    let lastLevel = null;
    CS.forEach((St, i) => {
      const lv = St.level === 'local' ? 'Local events' : St.level === 'dev' ? 'Pro debut' : 'The tour';
      if (lv !== lastLevel) { road.appendChild(elx('div', 'rk-h', lv)); lastLevel = lv; }
      const st = stopState(i), best = c.best[St.id], wins = c.wins[St.id] || 0, C = E.COURSES[courseIdx(St.course)];
      const el = elx('button', 'tr-stop' + (st === 'lock' ? ' lock' : st === 'next' || st === 'live' ? ' next' : ''));
      el.appendChild(elx('span', 'no', String(i + 1)));
      el.appendChild(elx('div', 'pic', trophySVG(St.trophy, !wins)));
      const mid = elx('div', '');
      mid.appendChild(elx('div', 'nm', esc(St.event)));
      mid.appendChild(elx('div', 'sb', esc(C.name + ' · ' + (St.rounds > 1 ? St.rounds + ' rounds' : (C.par === 27 ? '9 holes' : '18 holes')) + (St.level === 'major' || St.level === 'masters' ? ' · Major' : ''))));
      mid.appendChild(elx('div', 'sb', st === 'lock' ? 'Locked' : st === 'live' ? 'In progress · round ' + (c.ev.r + 1) + (c.ev.phase === 'playoff' ? ' · playoff' : '') : best ? 'Best: ' + (best.pos ? ordinal(best.pos) + ' · ' : '') + relStr(best.rel) + (wins ? ' · won ×' + wins : '') : St.target != null ? 'Target ' + relStr(St.target * St.rounds) + ' · win ' + money(St.win) : 'Win it to beat the game'));
      el.appendChild(mid);
      el.appendChild(elx('div', 'rt', st === 'lock' ? '<span class="tag">Locked</span>' : st === 'live' ? '<span class="tag">Continue</span>' : st === 'next' ? '<span class="tag">Next up</span>' : '<span class="tag">' + (wins ? 'Won' : 'Played') + '</span>'));
      el.onclick = () => { if (st === 'lock') { Snd.play('tick'); showToast('LOCKED', 'Beat the target at ' + CS[c.open].event + ' first', 1500); return; } TR.open = i; Snd.play('tick'); renderTour(); $('scrTour').scrollTop = 0; };
      road.appendChild(el);
    });
    box.appendChild(road);
  }
  function fieldPreview(i) {
    const St = CS[i];
    if (St.level === 'masters') return 'The real 2019 field: Tiger Woods, Dustin Johnson, Brooks Koepka, Xander Schauffele, Rickie Fowler, Rory McIlroy and 81 more, plus Scottie Scheffler.';
    const F = CAR.pickField(i, 'preview').slice().sort((a, b) => b.z - a.z).slice(0, 6).map((p) => p.name);
    return 'In the field: ' + F.join(', ') + (St.field - 1 > 6 ? ' and ' + (St.field - 7) + ' more.' : '.');
  }
  function renderStop(i) {
    const St = CS[i], c = save.career, C = E.COURSES[courseIdx(St.course)], st = stopState(i), best = c.best[St.id];
    $('tSign').textContent = St.event; $('tourList').hidden = true;
    const cs = $('tCase'); cs.hidden = false; cs.innerHTML = '<div class="tr-case">' + trophySVG(St.trophy, !(c.wins[St.id] || 0)) + '</div>';
    const box = $('tourEvent'); box.hidden = false; box.innerHTML = '';
    const p = elx('div', 'tr-panel');
    p.appendChild(elx('div', '', '<h3>' + esc(St.event) + '</h3><p class="sb">' + esc(C.name + ' · ' + CAR.LEVEL[St.level] + ' · ' + (St.rounds > 1 ? St.rounds + ' rounds, cut after 2' : C.par === 27 ? '9 holes' : '18 holes')) + '</p>'));
    const tgt = St.target == null ? 'Win it' : relStr(St.target * St.rounds) + ' or better';
    p.appendChild(elx('div', 'tr-facts', '<div><b>' + money(St.win) + '</b>to the winner</div><div><b>' + tgt + '</b>' + (St.target == null ? 'to beat the game' : i < CS.length - 1 ? 'opens ' + esc(CS[i + 1].event) : '') + '</div>' +
      '<div><b>' + money(Math.round(St.win * 0.3)) + '</b>for 2nd</div><div><b>' + (best ? (best.pos ? ordinal(best.pos) + ' · ' : '') + relStr(best.rel) : '–') + '</b>your best here</div>'));
    if (St.fact) p.appendChild(elx('div', 'tr-note', esc(St.fact)));
    p.appendChild(elx('div', 'tr-note', esc(fieldPreview(i))));
    if (St.prize && B.BALL[St.prize]) p.appendChild(elx('div', 'tr-note', St.prize === 'tl-prov1x' ? 'Win it for the green jacket and the green-jacket Pro V1x.' : 'Win it for the ' + esc(B.BALL[St.prize].name) + ' 4 ball.'));
    if (c.sponsor) { const T = CAR.TIERS[c.sponsor.tier]; p.appendChild(elx('div', 'tr-note', esc(CAR.BRAND_NAME[c.sponsor.brand] + ' (' + T.name.toLowerCase() + ') pays ' + money(T.per) + ' for playing' + (T.req ? ' with ' + T.req + ' of its clubs in your bag' : '') + '.'))); }
    if (best) p.appendChild(elx('div', 'tr-note', 'Replays pay half the prize money unless you beat your best finish here.'));
    let nameIn = null;
    if (!c.name) {   // round 24: first and last name (the leaderboard shows both, the caddie's bib the last)
      const row = elx('div', 'tr-name'); nameIn = nameInputs(row); p.appendChild(row);
    }
    const go = elx('button', 'tr-btn', st === 'live' ? (c.ev.phase === 'playoff' ? 'Playoff' : 'Round ' + (c.ev.r + 1)) + ' · tee off' : 'Tee off');
    go.onclick = () => {
      if (nameIn && !nameSet(c, nameIn)) return;
      startStop(i);
    };
    p.appendChild(go);
    if (st === 'live') { const w = elx('button', 'tr-btn ghost', 'Withdraw'); w.onclick = () => { if (!confirm('Withdraw from ' + St.event + '? Your rounds there won’t count.')) return; c.ev = null; dropCareerRound(); persist(); Snd.play('tick'); renderStop(i); }; p.appendChild(w); }
    box.appendChild(p);
  }
  // review fix: a career round you quit part-way is picked up where you left it, never started over
  const careerSaved = (i) => { const r = save.round, ev = save.career.ev; return !!(r && r.def && r.def.kind === 'career' && ev && r.def.stop === i && ev.stop === i && r.def.seed === careerDef(i, ev.r, ev.phase === 'playoff' ? { playoff: true } : null).seed && !!r.def.playoff === (ev.phase === 'playoff') && (r.def.playoff || r.def.r === ev.r)); };
  function dropCareerRound() { if (save.round && save.round.def && save.round.def.kind === 'career') save.round = null; }
  function startStop(i) {
    const c = save.career; let ev = c.ev; G.introStop = null;
    if (ev && ev.stop !== i) { if (!confirm('Withdraw from ' + CS[ev.stop].event + '? Your rounds there won’t count.')) return; ev = c.ev = null; dropCareerRound(); persist(); }
    if (careerSaved(i)) { Snd.init(); Snd.play('tick'); startRound(save.round.def, save.round.scores); return; }
    if (!ev) { ev = c.ev = CAR.startEvent(i, Date.now().toString(36), c.mode); persist(); }
    if (ev.phase === 'playoff') { beginRound(careerDef(i, ev.r, { playoff: true, only: [ev.po.holes[ev.po.k % ev.po.holes.length]] })); return; }
    const def = careerDef(i, ev.r);
    G.introStop = ev.r === 0 && !ev.you.length ? { stop: i, seed: ev.seed } : null;   // the first-tee cutscene plays once hole 1 is built (introCut)
    beginRound(def);
  }
  $('tBack').addEventListener('click', () => { Snd.play('tick'); if (TR.open != null) { TR.open = null; renderTour(); $('scrTour').scrollTop = 0; return; } renderMenu(); showScreen('scrMenu'); });

  /* ---------- Quick Play: the courses opened on the tour; 18 holes or the front or back nine ---------- */
  function renderCourses() {
    $('qMoney').textContent = fmtN(save.coins);
    const box = $('courseList'); box.innerHTML = '';
    { const card = elx('div', 'qp-card qp-range');   // career round: the driving range, first (Taylor: "Definitely want to include the driving range")
      card.appendChild(elx('div', '', '<div class="nm">Driving Range</div><div class="sb">Hit any club in your bag as often as you like and see how far each one really goes. No score, no money.</div>'));
      const row = elx('div', 'qp-row'), b = elx('button', 'qp-go main', 'Hit balls'); b.onclick = () => startRange(); row.appendChild(b); card.appendChild(row); box.appendChild(card); }
    const intro = elx('p', 'tr-note', 'Play any course you’ve opened on the tour, with your own clubs. Quick Play pays no money.'); intro.style.color = 'var(--cr)'; box.appendChild(intro);
    const road = elx('div', 'tr-road');
    for (const key of CAR.quickCourses(save.career)) {
      const ci = courseIdx(key), C = E.COURSES[ci], card = elx('div', 'qp-card');
      card.appendChild(elx('div', '', '<div class="nm">' + esc(C.name) + '</div><div class="sb">' + (C.par === 27 ? '9 holes · par 27' : '18 holes · par ' + (C.par || 72)) + '</div>'));
      const row = elx('div', 'qp-row');
      const opts = C.par === 27 ? [['9 holes', null]] : [['18 holes', null], ['Front 9', 'front'], ['Back 9', 'back']];
      opts.forEach(([nm, nine], k) => { const b = elx('button', 'qp-go' + (k === 0 ? ' main' : ''), nm); b.onclick = () => { if (save.round && save.round.def && save.round.def.kind === 'career' && !confirm('You have a tour round in progress. Start this one instead? The tour round stays saved until you start another round.')) return; beginRound(quickDef(ci, nine)); }; row.appendChild(b); });
      card.appendChild(row); road.appendChild(card);
    }
    const lockedN = CS.filter((St, i) => i > save.career.open).map((St) => St.course).filter((k, j, a) => a.indexOf(k) === j && CAR.quickCourses(save.career).indexOf(k) < 0).length;
    if (lockedN) { const n = elx('p', 'tr-note', lockedN + ' more course' + (lockedN > 1 ? 's open' : ' opens') + ' as you move up the tour.'); n.style.color = 'var(--cr)'; road.appendChild(n); }
    box.appendChild(road);
  }
  $('qBack').addEventListener('click', () => { Snd.play('tick'); renderMenu(); showScreen('scrMenu'); });

  /* =================== career round: the driving range ===================
     Taylor: "Definitely want to include the driving range" (earlier: "a driving range to test gear"). Quick Play's first card. A range
     session is def.kind 'range': one generated hole with cfg.range (engine.js: 400 yd long, a fairway 92 yd wide, straight, nearly
     flat, calm, no sand or water, the trees well off to the sides), with yardage flags, boards and target rings at 50 to 250 yd (or m,
     with the units setting). Any club in the bag, as many balls as you like; no score, no money, no crowd, no swing-speed growth.
     After each ball settles the toast gives its carry, total and how far left or right of your line it finished; then it is teed up
     again with the same club and aim. The session (RNG.log: every ball by club) lives only in memory. It never writes save.round
     (Continue still resumes the round that was in progress) and never touches the tour, the career or the money. */
  const RNG = { log: {}, n: 0, last: null, targets: [], tex: [], mats: [] };
  const RANGE_YDS = [50, 100, 150, 200, 250], RANGE_COLS = [0xb94529, 0xe3b93f, 0xf3ecd8, 0x2b4fb3, 0x2f5641];
  const isRange = () => !!(G.def && G.def.kind === 'range');
  function startRange() {
    if (G.loadingCourse) return;
    Snd.init(); Snd.play('tick');
    applyBag(save.eq);   // the bag as it is now (a round in progress keeps its own snapshot in save.round for Continue)
    const def = { kind: 'range', course: 0, seed: 'driving-range', tier: 1 };
    G.def = def; G.flyPending = false; G.scores = []; G.bonus = []; G.marks = null;
    G.round = { seedStr: def.seed, tier: 1, course: def.course, par: 5, holes: [{ seed: E.hashStr(def.seed), par: 5, tier: 1, course: def.course, index: 0, range: true }] };
    RNG.log = {}; RNG.n = 0; RNG.last = null;
    hideScreens();
    startHole(0);
    G.aim = 0; G.previewDirty = true;
    rangeBuild();
    showBanner('DRIVING RANGE', 'Any club in your bag · as many balls as you like', '', 2600);
    updateHUD(true);
  }
  // the targets: a flag and a ring on the line at each distance, and a board with the number just right of it, all larger the
  // farther out so the far ones still read from the tee
  function rangeBuild() {
    for (const t of RNG.tex) t.dispose(); for (const m of RNG.mats) m.dispose(); RNG.tex.length = 0; RNG.mats.length = 0; RNG.targets = [];
    const h = G.hole, grp = world.group; if (!h || !grp) return;
    const toM = yd() ? 1 / E.M2YD : 1, unit = yd() ? 'YD' : 'M';
    const mat = (o, kind) => { const m = kind === 'basic' ? new THREE.MeshBasicMaterial(o) : new THREE.MeshLambertMaterial(o); RNG.mats.push(m); return m; };
    const post = mat({ color: 0x3a3a34 }), ringM = mat({ color: 0xf6f3e6, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }, 'basic');
    RANGE_YDS.forEach((d, k) => {
      const z = d * toM, s = 0.7 + z / 110, col = RANGE_COLS[k], gy = (x) => h.height(x, z);
      // the ring on the ground (draped, so it never sinks into the turf)
      { const N = 56, R = 6.5 * s, w = 0.32 * s, P = [], I = [];
        for (let j = 0; j < N; j++) { const a = j / N * Math.PI * 2; for (const r of [R - w, R]) { const x = Math.sin(a) * r, zz = z + Math.cos(a) * r; P.push(x, h.height(x, zz) + 0.04, zz); } }
        for (let j = 0; j < N; j++) { const a = j * 2, b = ((j + 1) % N) * 2; I.push(a, b, a + 1, a + 1, b, b + 1); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
        const m = new THREE.Mesh(g, ringM); m.renderOrder = 2; grp.add(m); }
      // the flag: a pole and a coloured cloth (double sided, plain colour)
      const fl = new THREE.Group(); fl.position.set(0, gy(0), z);
      fl.add(new THREE.Mesh(new THREE.CylinderGeometry(0.035 * s, 0.035 * s, 3.2 * s, 6).translate(0, 1.6 * s, 0), post));
      fl.add(new THREE.Mesh(new THREE.PlaneGeometry(1.2 * s, 0.75 * s).translate(0.6 * s, 2.8 * s, 0), mat({ color: col, side: THREE.DoubleSide, emissive: new THREE.Color(col).multiplyScalar(0.18) })));
      grp.add(fl);
      // the board: cream with a green edge, the distance in the brand face, on two posts, facing the tee
      const c = document.createElement('canvas'); c.width = 256; c.height = 136; const g2 = c.getContext('2d');
      if (g2) {
        g2.fillStyle = css(PALETTE.cream); g2.fillRect(0, 0, 256, 136); g2.strokeStyle = css(PALETTE.green); g2.lineWidth = 12; g2.strokeRect(6, 6, 244, 124);
        g2.fillStyle = css(col === 0xf3ecd8 ? PALETTE.green2 : col); g2.fillRect(12, 104, 232, 20);
        g2.fillStyle = css(PALETTE.green); g2.textAlign = 'center'; g2.textBaseline = 'alphabetic';
        g2.font = 'italic 900 84px Fraunces, Georgia, serif'; g2.fillText(String(d), 112, 96);
        g2.font = '800 26px Archivo, system-ui, sans-serif'; g2.fillText(unit, 214, 94);
      }
      const tex = new THREE.CanvasTexture(c); tex.anisotropy = maxAniso; RNG.tex.push(tex);
      const bw = 3.4 * s, bh = bw * 136 / 256, bx = -(bw / 2 + 1.6 * s), by = gy(bx) + 0.6 * s;
      const board = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh).rotateY(Math.PI), mat({ map: tex }, 'basic')); board.position.set(bx, by + bh / 2, z); grp.add(board);
      const ph = 0.6 * s + bh * 0.5;   // the posts: from the ground to halfway up the board, just behind it
      for (const sx of [-0.36, 0.36]) grp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06 * s, 0.06 * s, ph, 6).translate(bx + sx * bw, by - 0.6 * s + ph / 2, z + 0.05), post));
      RNG.targets.push({ d, z, unit });
    });
  }
  const rangeU = (m) => (yd() ? m * E.M2YD : m);
  function rangeSide(off) {   // + = right of the line
    const v = Math.round(Math.abs(rangeU(off)));
    return v === 0 ? 'right on your line' : v + (yd() ? ' yd ' : ' m ') + (off > 0 ? 'right' : 'left') + ' of your line';
  }
  function rangeShotEnded() {
    const b = G.ball, shot = G.shot, ax = Math.sin(shot.aim), az = Math.cos(shot.aim), dx = b.x - shot.sx, dz = b.z - shot.sz;
    const total = Math.hypot(dx, dz), carry = shot.putt ? 0 : shot.landed ? shot.carry : total, off = dz * ax - dx * az;
    const c = E.CLUBS.find((k) => k.id === shot.club) || {}, rec = { c: carry, t: total, o: off, putt: !!shot.putt, item: c.item || null };
    (RNG.log[shot.club] || (RNG.log[shot.club] = [])).push(rec);
    RNG.n++; RNG.last = Object.assign({ club: shot.club }, rec);
    lieDecal(null);
    const q = shot.putt ? 'ROLLED ' + fmtD(total).toUpperCase() : (shot.label || '').split(' · ')[0];
    const det = (shot.putt ? '' : 'Carry ' + fmtD(carry) + ' · Total ' + fmtD(total) + ' · ') + rangeSide(off);
    showToast(q, det.charAt(0).toUpperCase() + det.slice(1), 2600);
    G.mode = 'settle'; G.timer = 2.2;   // a tap brings the next ball sooner
    updateHUD(true);
  }
  // per club: its last few carries and the average (putter: the roll)
  function rangeStats(id) {
    const L = RNG.log[id] || [], v = L.map((r) => (r.putt ? r.t : r.c));
    return { n: L.length, last: v.slice(-5).map((x) => Math.round(rangeU(x))), avg: L.length ? rangeU(v.reduce((a, x) => a + x, 0) / L.length) : null,
      tot: L.length ? rangeU(L.reduce((a, r) => a + r.t, 0) / L.length) : null, off: L.length ? rangeU(L.reduce((a, r) => a + Math.abs(r.o), 0) / L.length) : null, putt: !!(L[0] && L[0].putt) };
  }
  function rangeHUD() {
    const on = isRange(); hudSet('holeCard', 'hidden', on);
    if (!on || !G.hole) return;
    const c = E.CLUBS[G.club], st = rangeStats(c.id), u = yd() ? ' yd' : ' m', sn = CLUB_SHORT[c.id] || c.id;
    hudSet('rangeCard', 'html', '<span class="rh"><span class="cap">RANGE</span><b class="brandtxt">' + esc(sn) + '</b></span><span class="rb">' +
      (st.n ? '<span class="l1">' + (c.putter ? 'Avg roll' : 'Avg carry') + ' <b class="brandtxt num">' + Math.round(st.avg) + '</b>' + u + '</span><span class="l2 num">Last ' + st.last.slice(-3).join(' · ') + '</span>'
        : '<span class="l1">No balls yet</span><span class="l2">' + (c.putter ? 'Roll a few' : 'Full carry ' + fmtD(effCarry(c))) + '</span>') +
      '<span class="l3">' + RNG.n + ' ball' + (RNG.n === 1 ? '' : 's') + ' · All clubs ›</span></span>');
  }
  // the session: every club you've hit, in bag order, with its last five carries and the averages; Keep hitting or Done
  function rangeSheet(open) {
    if (!open) { $('scrRange').hidden = true; if (isRange() && G.round) { G.paused = false; showHUD(true); updateHUD(true); last = performance.now(); } return; }
    if (!isRange() || G.mode !== 'aim' || G.look || G.map) return;
    G.paused = true; G.swing = null; G.press = null; G.aimDrag = null;
    const u = yd() ? 'yd' : 'm', ids = E.CLUBS.map((k) => k.id).filter((id) => RNG.log[id] && RNG.log[id].length);
    let h = '';
    if (!ids.length) h = '<p class="lede">Hit a few balls and each club’s carries show up here, so you can see how far your clubs really go.</p>';
    else {
      h = '<table class="rg"><tr><th>CLUB</th><th>LAST</th><th>AVG</th></tr>';
      for (const id of ids) {
        const st = rangeStats(id), L = RNG.log[id], hd = L[L.length - 1].item && B.HEAD[L[L.length - 1].item];
        h += '<tr><td><b class="brandtxt">' + esc(CLUB_SHORT[id] || id) + '</b>' + (hd && hd.maker !== 'house' ? '<small>' + esc(hd.name) + '</small>' : '') + '</td><td class="num">' + st.last.join(' · ') +
          '<small>' + st.n + ' ball' + (st.n === 1 ? '' : 's') + ' · ' + Math.round(st.off) + ' ' + u + ' off line on average</small></td><td class="num"><b class="brandtxt">' + Math.round(st.avg) + '</b>' +
          '<small>' + (st.putt ? 'roll' : 'carry · total ' + Math.round(st.tot)) + '</small></td></tr>';
      }
      h += '</table>';
    }
    $('rgSub').textContent = RNG.n ? RNG.n + ' ball' + (RNG.n === 1 ? '' : 's') + ' · distances in ' + (yd() ? 'yards' : 'meters') + ' · calm and flat' : 'Calm and flat · no score';
    $('rgBody').innerHTML = h;
    showHUD(false); showScreen('scrRange');
  }
  function rangeDone() {
    for (const t of RNG.tex) t.dispose(); for (const m of RNG.mats) m.dispose(); RNG.tex.length = 0; RNG.mats.length = 0;
    Snd.play('tick'); G.round = null; goMenu(); renderCourses(); showScreen('scrCourses');
  }
  function rangePause() {
    const on = isRange(); $('pCard').hidden = on;
    if (on) { $('pauseSub').textContent = 'Driving Range · ' + RNG.n + ' ball' + (RNG.n === 1 ? '' : 's'); $('pQuit').textContent = 'Leave the range'; }
  }
  $('rangeCard').addEventListener('click', () => { if (G.mode === 'aim' && !G.look) { Snd.play('tick'); rangeSheet(true); } });
  $('rgKeep').addEventListener('click', () => { Snd.play('tick'); rangeSheet(false); });
  $('rgDone').addEventListener('click', rangeDone);

  /* ---------- the trophy room: a shelf for every stop, filled as you win; the green jacket up top ---------- */
  const DINNER = [
    { k: 'tn', name: 'Tennessee hot chicken', text: 'Nashville hot chicken, pimento mac and cheese, collards, and banana pudding.' },
    { k: 'steak', name: 'Steakhouse', text: 'Shrimp cocktail, ribeye with creamed spinach and twice-baked potatoes, and chocolate cake.' },
    { k: 'bbq', name: 'Backyard barbecue', text: 'Pulled pork and brisket, cornbread, slaw, baked beans, and peach cobbler.' },
  ];
  function renderTrophies() {
    $('yMoney').textContent = fmtN(save.coins);
    const c = save.career, box = $('trophyRoom'); box.innerHTML = '';
    if (c.jacket) {
      const j = elx('div', 'ty-jacket'), d = DINNER.find((x) => x.k === c.dinner);
      j.innerHTML = trophySVG('green-jacket') + '<div><h3>Masters champion</h3>' + esc(yourName()) + ' won the 2019 Masters and beat G$tick Golf.' + (d ? '<br><b>Champions Dinner:</b> ' + esc(d.text) : '') + '</div>';
      box.appendChild(j);
    }
    const wall = elx('div', 'ty-wall');
    CS.forEach((St) => {
      const n = c.wins[St.id] || 0, t = elx('button', 'tr-tile');
      t.innerHTML = trophySVG(St.trophy, !n) + '<div class="nm">' + esc(St.event) + '</div><div class="x">' + (n > 1 ? '×' + n : n ? 'Won' : '') + '</div>';
      t.onclick = () => { Snd.play('tick'); const b = c.best[St.id]; showToast(St.event.toUpperCase(), n ? 'Won ' + (n > 1 ? n + ' times' : 'once') : b ? 'Best: ' + (b.pos ? ordinal(b.pos) : '') + ' ' + relStr(b.rel) : 'Not won yet', 1600); };
      wall.appendChild(t);
    });
    box.appendChild(wall);
    box.appendChild(elx('p', 'rk-fine', 'Trophies are drawn to look like the real ones, without their engravings or marks. The events and their organisers aren’t connected with the game.'));
  }
  $('yBack').addEventListener('click', () => { Snd.play('tick'); renderMenu(); showScreen('scrMenu'); });
  function openTrophies() { Snd.init(); Snd.play('tick'); renderTrophies(); showScreen('scrTrophy'); }

  /* ---------- sponsor letters ---------- */
  function showLetter(back) {
    const c = save.career, o = c.letter; if (!o) return;
    const T = CAR.TIERS[o.tier], brand = CAR.BRAND_NAME[o.brand], who = T.home ? 'The pro shop at ' + E.COURSES[courseIdx(CS[o.stop].course)].name : brand + ' Golf, tour department';
    const el = $('letterBody');
    el.innerHTML = '<div class="from">' + esc(who) + '</div>' +
      '<p>Dear ' + esc(yourName()) + ',</p>' +
      '<p>' + (T.home ? 'We watched you finish at ' + esc(CS[o.stop].event) + ' and we’d love to have you as one of ours. Wear the club’s colours and the shop will look after you.'
        : 'Your play at ' + esc(CS[o.stop].event) + ' caught our eye. We’d like to offer you a ' + esc(T.name.toLowerCase()) + ' deal with ' + esc(brand) + '.') + '</p>' +
      '<div class="terms"><div><span>Signing check</span><b>' + money(T.sign) + '</b></div><div><span>Every event you play</span><b>' + money(T.per) + '</b></div><div><span>Top 10 / win bonus</span><b>' + money(T.per) + ' / ' + money(T.per * 3) + '</b></div><div><span>Off ' + (T.home ? 'the whole shop' : brand + ' clubs') + '</span><b>' + Math.round(T.disc * 100) + '%</b></div>' +
      (T.req ? '<div><span>Your bag</span><b>' + T.req + ' of 12 clubs ' + esc(brand) + '</b></div>' : '') + '</div>' +
      (c.sponsor && c.sponsor.brand !== o.brand && !CAR.TIERS[c.sponsor.tier].home ? '<p>Signing with us ends your deal with ' + esc(CAR.BRAND_NAME[c.sponsor.brand]) + '.</p>' : '') +
      '<p class="sig">' + (T.home ? 'See you on the range,' : 'Welcome to the team,') + '<br>' + esc(T.home ? 'The head pro' : 'The ' + brand + ' tour rep') + '</p>' +
      '<div class="ctarow"><button class="cta gold" id="letYes">Sign it · ' + money(T.sign) + '</button><button class="cta ghost" id="letNo">Not now</button></div>';
    $('letYes').onclick = () => { const s = CAR.accept(c, o); save.coins += s; syncDiscount(); persist(); Snd.init(); Snd.play('fanfare'); showToast('SIGNED', (T.home ? 'Pro shop' : brand) + ' · +' + money(s), 1800); back(); };
    $('letNo').onclick = () => { CAR.decline(c, o); persist(); Snd.play('tick'); back(); };
    showScreen('scrLetter');
  }

  /* ---------- the green jacket: winning the 2019 Masters beats the game ---------- */
  function showJacket() {
    const c = save.career, el = $('jacketBody');
    el.innerHTML = '<div class="jk-pics">' + trophySVG('green-jacket') + trophySVG('masters') + '</div>' +
      '<h2>' + esc(yourName()) + ', Masters champion</h2><p>You beat Tiger and the 2019 field at Augusta. You’ve beaten G$tick Golf. The jacket hangs in the clubhouse now, and every course stays open to play for money.</p>' +
      '<p><b>Pick your Champions Dinner menu.</b></p><div class="menu" id="jkMenu"></div><button class="cta gold" id="jkDone">To the clubhouse</button>';
    const m = $('jkMenu');
    for (const d of DINNER) { const b = elx('button', c.dinner === d.k ? 'on' : '', '<b>' + esc(d.name) + '</b>' + esc(d.text)); b.onclick = () => { c.dinner = d.k; persist(); Snd.play('tick'); showJacket(); }; m.appendChild(b); }
    $('jkDone').onclick = () => { Snd.play('tick'); goMenu(); };
    showScreen('scrJacket');
  }

  // cutscenes (intro on the first tee, walk-off after a final round, the jacket): drawn by the cutscene code when it's there
  function cutscene(kind, info, done) { if (window.__cutscene) window.__cutscene(kind, info, done); else done(); }

  /* ---------- a tour round ends: the leaderboard, the next round, the cut, a playoff, the money ---------- */
  function careerRoundDone() {
    const def = G.def, c = save.career, ev = c.ev, St = CS[def.stop], R = G.round;
    const total = G.scores.reduce((a, b) => a + b, 0), rel = total - R.par;
    const earn = (G.bonus || []).reduce((acc, l) => { const k = acc.find((x) => x[0] === l[0]); if (k) { k[1] += l[1]; k[2] = (k[2] || 1) + 1; } else acc.push(l.slice()); return acc; }, []);
    G.bonus = [];
    let verdict = '', ok = true, next = null, final = false, rows = null, live = false, title = St.event, after = null, walk = null, cheer = false;
    $('resLetter').hidden = true; $('resRival').hidden = true; let rivalSaid = null;   // round 27
    if (!ev || ev.stop !== def.stop || (def.playoff ? ev.phase !== 'playoff' || !ev.po : ev.phase === 'playoff' || ev.r !== def.r)) { verdict = 'Round complete.'; }
    else if (def.playoff) {
      const r = CAR.playoffHole(ev, G.scores[0]), others = Object.keys(r.scores).map((n) => n + ' ' + r.scores[n]).join(', ');
      title = St.event + ' · playoff';
      if (!r.done) { verdict = 'Still tied: ' + others + '. On to hole ' + r.hole + '.'; next = { label: 'Playoff · hole ' + r.hole, go: () => startStop(def.stop) }; }
      else { final = true; verdict = r.won ? 'You won the playoff! (' + others + ')' : 'Lost the playoff: ' + others + '.'; }
    } else {
      const out = CAR.endRound(ev, G.scores);
      rows = CAR.board(ev, ev.you[def.r], def.r, ev.you[def.r].length);
      if (St.rounds > 1) title = St.event + ' · round ' + (def.r + 1) + ' of ' + St.rounds;
      const me = rows.find((r) => r.you);
      if (out.next === 'round') { verdict = 'You’re ' + CAR.posStr(me) + ' at ' + relStr(me.rel) + ' after ' + (def.r + 1) + ' round' + (def.r ? 's' : '') + '.' + (def.r === 0 && St.rounds === 4 ? ' The cut comes after round 2.' : ''); next = { label: 'Round ' + (ev.r + 1), go: () => startStop(def.stop) }; }
      else if (out.next === 'cut') { verdict = 'Missed the cut: it fell at ' + relStr(out.line - 2 * CAR.sum(St.level === 'masters' ? CAR.data.masters19.par : ev.pars)) + '.'; final = true; ok = false; }
      else if (out.next === 'playoff') { verdict = 'Tied for the lead with ' + out.with.join(', ') + '. Sudden-death playoff!'; next = { label: 'Playoff · hole ' + (ev.po.holes[0] + 1), go: () => startStop(def.stop) }; }
      else final = true;
    }
    if (final && ev) {
      const res = CAR.result(ev), stop = ev.stop, seed = ev.seed;
      const rec = CAR.record(c, ev, res);
      if (rec.pay) { save.coins += rec.pay; earn.push(['Prize money · ' + (res.won ? 'win' : ordinal(res.pos) + (res.tie > 1 ? ' (tied)' : '')) + (rec.half ? ' · replay, half' : ''), rec.pay]); }
      const T = c.sponsor && CAR.TIERS[c.sponsor.tier], mc = makerCounts();
      const sp = CAR.sponsorPay(c, res, c.sponsor ? (T.home ? 12 : mc[c.sponsor.brand] || 0) : 0);
      if (sp.pay) save.coins += sp.pay;
      for (const l of sp.lines) earn.push(l);
      if (res.won && St.prize && B.BALL[St.prize]) { const got = B.giveBall(save.eq, St.prize), nm = St.prize === 'tl-prov1x' ? 'green-jacket Pro V1x' : B.BALL[St.prize].name + ' 4 ball'; if (got || St.prize === 'tl-prov1x') earn.push(['Prize: the ' + nm + (got ? ' (in your bag)' : ' (already in your bag)'), 0]); }   // round 27
      rows = res.board;
      verdict = (res.won ? 'You won ' + theEvent(St.event) + '!' : !res.pos ? verdict || 'Missed the cut.' : 'You finished ' + ordinal(res.pos) + (res.tie > 1 ? ' (tied)' : '') + ' at ' + relStr(res.rel) + '.');
      if (St.target != null && res.pos) verdict += res.passed ? (rec.opened != null ? ' You beat the target: ' + CS[rec.opened].event + ' is open.' : '') : ' The target was ' + relStr(res.target) + '.';
      ok = res.passed || res.won;
      if (rec.opened != null) next = { label: 'Next: ' + CS[rec.opened].event, go: () => { TR.open = rec.opened; renderTour(); showScreen('scrTour'); } };
      const o = CAR.offer(c, stop, res, mc, seed + ':' + stop);
      if (o) { c.letter = o; $('resLetter').hidden = false; }
      if (rec.jacket) after = 'jacket';
      else if (res.won && St.level === 'masters') next = { label: 'The green jacket', go: showJacket };
      cheer = !!res.won;
      if (rec.rival && window.Pros) rivalSaid = { line: Pros.rivalLine(rec.rival, St.id, seed), r: rec.rival };   // round 27
      walk = { stop, seed, won: !!res.won, res: { won: !!res.won, pos: res.pos, passed: res.passed }, rv: rec.rival, line: res.won ? 'Won at ' + relStr(res.rel) : res.pos ? ordinal(res.pos) + (res.tie > 1 ? ' (tied)' : '') + ' at ' + relStr(res.rel) : 'Missed the cut' };
    }
    if (after === 'jacket') next = { label: 'The green jacket', go: () => cutscene('jacket', { stop: def.stop }, showJacket) };
    const gain = B.growSS(save.eq, R.holes.length, 0);
    applyBag(save.eq);
    persist();
    $('resEvent').textContent = title;
    $('resRel').textContent = relStr(rel);
    $('resK').innerHTML = 'Today <b>' + total + '</b><br>Par <b>' + R.par + '</b>';
    const vEl = $('resVerdict'); vEl.textContent = verdict; vEl.className = 'verdict ' + (ok ? 'ok' : 'no');
    $('resStars').hidden = true;
    cardTable($('resTable'), G.scores.length);
    const rb = $('resBoard');
    if (rivalSaid && rivalSaid.line) {   // round 27: your rival noticed
      const rr = rivalSaid.r, first = (window.Pros ? Pros.RIVAL_NAME : 'Your rival').split(' ')[0];
      $('resRival').innerHTML = '<div class="rv-h"><span class="rv-tag">RIVAL</span><b>' + esc(window.Pros ? Pros.RIVAL_NAME : '') + '</b></div><div class="rv-l">\u201C' + esc(rivalSaid.line) + '\u201D</div><div class="rv-s">Head to head: you ' + rr.wins + ', ' + esc(first) + ' ' + rr.losses + '</div>';
      $('resRival').hidden = false;
    }
    if (rows) { rb.innerHTML = boardHTML(rows, 10, live, St.level === 'masters' ? 'Leaders' : 'Leaderboard', St.level === 'masters'); rb.hidden = false; } else rb.hidden = true;
    $('resEarn').innerHTML = earn.map((e) => '<div><span>' + esc(e[0]) + (e[2] > 1 ? ' ×' + e[2] : '') + '</span><b>' + (e[1] ? '+' + money(e[1]) : '') + '</b></div>').join('') + '<div><span>Wallet</span><b>' + money(save.coins) + '</b></div>' +
      (gain > 0 && B.driverYd ? '<div><span>Your swing grew</span><b>driver ' + Math.round(B.driverYd(save.eq.ss)) + ' yd</b></div>' : '');
    G.resNext = next ? next.go : null;
    $('resNext').hidden = !next;
    if (next) {   // round 24: a long event name ("Next: Tennessee Junior PGA Championship") takes the whole row and wraps, never runs off
      const b = $('resNext'), m = /^Next: (.+)$/.exec(next.label);
      b.innerHTML = m ? 'Next event<small>' + esc(m[1]) + '</small>' : esc(next.label); b.classList.toggle('two', !!m);
    }
    $('resAgain').hidden = !final || !ev; $('resAgain').textContent = 'Play it again';
    G.resAgainStop = def.stop;
    showHUD(false);
    G.mode = 'card';
    // the results screen, after the walk-off cutscene when the event is over (it calls this at once at a stop with no pro)
    const show = () => {
      showHUD(false); showScreen('scrResults'); G.mode = 'card';
      if (cheer) Snd.play('fanfare');
      if (!final || !ok) Snd.play(ok ? 'chime' : 'sad');
    };
    if (walk) cutscene('walkoff', walk, show); else show();
  }
  $('resLetter').addEventListener('click', () => { Snd.play('tick'); showLetter(() => { $('resLetter').hidden = true; showScreen('scrResults'); }); });
  $('mLetter').addEventListener('click', () => { Snd.init(); Snd.play('tick'); showLetter(() => { renderMenu(); showScreen('scrMenu'); }); });
  $('mTrophies').addEventListener('click', openTrophies);
  $('mTrophy').addEventListener('click', openTrophies);

  /* =================== round 14: pro shop and bag (round 16.3: "The Rack", drawn like the clubhouse menu) ===================
     The shop is a wood wall over a green panelled room: maker tabs on the wood, category chips, then the maker's clubs as cards in
     two columns (picture, three bars, price), grouped by kind. A card opens the club's page: the club in a display case (from the
     top or face-on), its carry at your speed against the club in your bag, Stats (every bar, with a mark for your club) and
     Build (the round 15 build options), and a Buy bar that stays on screen. The bag is your yardage on the range: one ball flight
     per slot to its carry; a row opens the club's page with the round 15 tuning. Pictures are the game's own club models, drawn at
     the screen's full sharpness with a dark ink outline, cached, and drawn a few at a time as the cards come into view. */
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const SHOP_CATS = [['all', 'All', null], ['DR', 'Drivers', ['DR']], ['FW', 'Woods', ['3W']], ['HY', 'Hybrids', ['4H']], ['IR', 'Irons', ['5I', '6I', '7I', '8I', '9I', 'PW']], ['WG', 'Wedges', ['GW', 'SW', 'LW']], ['PT', 'Putters', ['PT']], ['BL', 'Balls', null]];
  const catOfSlot = (sl) => SHOP_CATS.find((q) => q[2] && q[2].indexOf(sl) >= 0);
  const SHOP_MAKERS = ['all', 'titleist', 'ping', 'taylormade', 'callaway', 'lab'];   // round 15: the kids set isn't for sale (career round: All brands first, Taylor F-030)
  const makerName = (k) => (k === 'all' ? 'All' : B.MAKERS[k]);
  // career round (Taylor F-029): what each club is for, in plain words; short on a card, a full sentence on its page
  const FOR = {
    DR: ['Longest club, off the tee', 'Your longest club, for tee shots on the long holes.'],
    '3W': ['Long shots off the grass', 'Long second shots on par 5s, and tee shots that need to stay in play.'],
    '4H': ['Easy long shots', 'An easier way to hit a long shot from the fairway or the rough than a long iron.'],
    '5I': ['Long approach shots', 'Long shots into the green.'], '6I': ['Approach shots', 'Mid-length shots into the green.'], '7I': ['Approach shots', 'Mid-length shots into the green.'],
    '8I': ['Short approach shots', 'Shorter shots into the green that fly higher and stop sooner.'], '9I': ['Short approach shots', 'Shorter shots into the green that fly higher and stop sooner.'],
    PW: ['Full shots from close in', 'Full shots from close to the green, and longer chips.'],
    GW: ['Between PW and SW', 'Fills the distance between your pitching wedge and sand wedge.'],
    SW: ['Bunkers and short pitches', 'Out of the sand, and short pitches over trouble.'],
    LW: ['High, soft shots', 'Very high, soft shots that stop fast near the green.'],
    PT: ['On the green', 'Rolling the ball into the hole once you are on the green.'],
  };
  function forOf(h, long) {
    const i = long ? 1 : 0;
    if (h.kind === 'iron' && h.slots.length > 1) return long ? 'A set of irons, one for each distance into the green, long to short.' : 'A set for approach shots';
    if (h.kind === 'wedge' && h.slots.length > 1) return long ? 'Wedges for the short game: full shots from close in, chips, pitches and bunkers.' : 'Short shots and bunkers';
    const f = FOR[h.slots[0]]; return f ? f[i] : '';
  }
  // career round (Taylor F-029): the slots your bag has no club for, so the shop can say what you are missing
  function bagMissing() { const bag = save.eq && save.eq.bag; if (!bag) return []; return B.SLOTS.filter((sl) => !bag[sl]); }
  // career round: who a club is for, in plain words (the trade's names, game improvement and the rest, sit under Details)
  const TIER = { kids: 'For kids', 'game-improvement': 'Easy to hit', 'super-game-improvement': 'Easiest to hit', 'players-distance': 'Long, for good players', players: 'For good players', tour: 'For tour players' };
  const TIER_TRADE = { kids: 'Junior', 'game-improvement': 'Game improvement', 'super-game-improvement': 'Super game improvement', 'players-distance': 'Players distance', players: 'Players', tour: 'Tour' };
  const SH = { cat: 'all', maker: 'titleist', era: 'new', open: null, sel: {}, tab: 'stats', alt: false, from: null, scroll: 0, det: false };
  const ydOf = (y) => (yd() ? Math.round(y) + ' yd' : Math.round(y / E.M2YD) + ' m');
  // carry at the player's speed for one club the way it would be built (head, shaft, flex)
  function carryOf(item, slot, shaft, flex, build) {
    const fx = B.clubFx(Object.assign({ item, slot, shaft, flex }, build || {}), save.eq.ss);
    return fx && fx.carryMul ? E.BASE[B.SLOTS.indexOf(slot)].carry * fx.carryMul : null;
  }
  // career round: plain words. perksOf: what the club does for you (bag.js perks, from the numbers as built, at a fixed reference
  // speed so they don't change as you get faster); fitOf: the "Good fit for you" badge and its one-line reason (bag.js goodFit)
  function buildFx(h, b, slot) {
    const c = Object.assign({ uid: 'x', item: h.id, slot, shaft: (b && b.shaft) || h.shafts[0], flex: null }, b || {});
    c.slot = slot;
    if (b && b.wb && typeof b.wb === 'object') c.wb = b.wb[slot] || B.wedgeDefault(h, slot);
    else if (h.kind === 'wedge' && !(b && typeof b.wb === 'string')) c.wb = B.wedgeDefault(h, slot);
    if (b && b.lo && typeof b.lo === 'object') c.lo = b.lo[slot];
    return c;
  }
  function perksOf(h, b, slot) { slot = slot || h.slots[0]; return B.perks(B.clubFx(buildFx(h, b, slot), B.SS_HOUSE), h, slot); }
  function fitOf(h, slots, b) {
    const eq = save.eq, list = slots && slots.length ? slots : h.slots;
    const sl = list.find((x) => B.slotClub(eq, x)) || list[0];
    return B.goodFit(eq, h, sl, b ? buildFx(h, b, sl) : null);
  }
  // your driver's carry: how the game shows your swing speed (Taylor: no mph). With no driver in the bag, a plain adult driver's
  function myDriver() { const c = B.slotClub(save.eq, 'DR'); return c ? { yd: carryOf(c.item, 'DR', c.shaft, c.flex, c), own: true } : { yd: B.driverYd(save.eq.ss), own: false }; }
  function bagSub() {
    const eq = save.eq, n = B.SLOTS.filter((s2) => eq.bag[s2]).length, d = myDriver();
    const k = B.slotClub(eq, 'DR') || B.slotClub(eq, B.SLOTS.find((s2) => B.slotClub(eq, s2))), h = k && B.HEAD[k.item];
    return n + ' clubs · driver ' + ydOf(d.yd) + (h && h.maker === 'uskids' ? ' · U.S. Kids' : h && h.maker === 'house' ? ' · House set' : '');
  }
  // the bars' values (0 to 1) for a head as it would be built (head, slot, loft, grind, weights, grip; not the shaft fit, which the
  // flex chips show). Wedges add sand, rough and tight lies; putters show aim, pace, stability and torque-free. Same numbers as round 15
  function statsFor(h, b) {
    const cl = (v) => clamp(v, 0.04, 1);
    if (h.kind === 'putter') {
      const fx = B.clubFx(Object.assign({ uid: 'x', item: h.id, slot: 'PT', shaft: (b && b.shaft) || h.shafts[0], flex: 'STD' }, b || {}), save.eq.ss), p = h.pfx;
      return [['Aim', cl((1.06 - fx.puttDevMul) / 0.3)], ['Pace', cl((1.06 - (fx.speedNoiseMul || 1)) / 0.26)], ['Stability', p.moi === 'high' ? 0.9 : p.moi === 'mid' ? 0.6 : 0.3], ['Torque-free', p.torqueFree ? 1 : 0.05]];
    }
    const slot = (b && b.slot && h.slots.indexOf(b.slot) >= 0 && b.slot) || h.slots[Math.floor(h.slots.length / 2)];
    const c = Object.assign({ uid: 'x', item: h.id, slot, shaft: h.shafts[0], flex: null }, b || {});
    c.slot = slot;
    if (b && b.wb && typeof b.wb === 'object') c.wb = b.wb[slot] || B.wedgeDefault(h, slot);
    else if (h.kind === 'wedge' && !(b && typeof b.wb === 'string')) c.wb = B.wedgeDefault(h, slot);
    if (b && b.lo && typeof b.lo === 'object') c.lo = b.lo[slot];
    const fx = B.clubFx(c, B.SS_HOUSE) || h.fx;
    const sm = B.speedMul(slot, B.SS_HOUSE), carry = fx.carryMul / sm;
    const out = [['Distance', cl((carry - 0.92) / 0.16)], ['Forgiveness', cl(((1.15 - fx.devMul) / 0.4 + (fx.mishitKeep - 0.88) / 0.1) / 2)],
      ['Spin', cl((fx.spinMul - 0.82) / 0.4)], ['Height', cl((fx.launchDelta + 2.5) / 5)], ['Shot shaping', cl((fx.curveMul - 0.75) / 0.45)]];
    if (fx.keeps) out.push(['Sand', cl((fx.keeps.sand - 0.9) / 0.2)], ['Rough', cl((fx.keeps.rough - 0.92) / 0.14)], ['Tight lies', cl((fx.keeps.tight - 0.9) / 0.2)]);
    return out;
  }
  const SHORT = { Distance: 'Dist', Forgiveness: 'Forg', Spin: 'Spin', Aim: 'Aim', Pace: 'Pace', Stability: 'Stab', Height: 'High', 'Shot shaping': 'Shape' };
  // segmented bars; mk = the same stats for the club in your bag (a small mark over each bar)
  function barsHTML(st, mk, mini) {
    let s = '<div class="rk-bars' + (mini ? ' mini' : '') + '">';
    for (const [lb, v] of st) {
      const m = mk && mk.find((q) => q[0] === lb);
      s += '<span>' + esc(mini ? SHORT[lb] || lb : lb) + '</span><i><b style="width:' + Math.round(v * 100) + '%"></b>' + (m ? '<em style="left:' + Math.round(m[1] * 100) + '%"></em>' : '') + '</i>';
    }
    return s + '</div>';
  }
  function fitChip(info) { return '<span class="chip fit' + info.level + '" style="pointer-events:none">' + info.text + '</span>'; }
  // small builders
  const elx = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  function chipRow(items, wrap) {   // items: [label, on, fn, extraClass, disabled]
    const r = elx('div', 'chips' + (wrap ? ' wrap' : ''));
    for (const [lb, on, fn, cls, dis, deco] of items) { const b = elx('button', 'chip' + (on ? ' on' : '') + (cls ? ' ' + cls : '')); b.textContent = lb; b.disabled = !!dis; if (deco) deco(b); b.onclick = (e) => { e.stopPropagation(); if (fn) { Snd.play('tick'); fn(); } }; r.appendChild(b); }
    return r;
  }
  const secH = (t, sub) => elx('div', 'sech', esc(t) + (sub ? ' <small>' + esc(sub) + '</small>' : ''));
  const flexName = (fk) => (fk === 'K' ? 'K-Flex' : fk === 'W' ? 'Wedge' : fk);
  const hex6 = (v) => '#' + (v >>> 0).toString(16).padStart(6, '0');
  const coinHTML = '<span class="rk-coin"></span>';   // career round: a gold coin with a $ on it (money is dollars)

  // ---- club pictures: the game's own model, drawn at the screen's sharpness with an ink outline, cached by build and size ----
  const PIC = {}, picQ = [];
  let picIO = null, picBusy = false;
  const picPx = (css) => Math.min(960, Math.round(css * clamp(window.devicePixelRatio || 1, 1, 3)));
  const picView = (h, alt) => { const iron = h.kind === 'iron' || h.kind === 'wedge'; return alt ? (iron ? 'address' : 'face') : (iron ? 'back' : 'address'); };
  function picNow(h, slot, build, view, px) {
    const k = JSON.stringify([h.id, slot, build, view, px]);
    if (PIC[k] == null) { try { PIC[k] = clubShot({ item: h.id, slot, shaft: build.shaft, flex: build.flex, build }, view, px, Math.max(2, Math.round(px / 120))); } catch (e) { PIC[k] = ''; } }
    return PIC[k];
  }
  // a picture for a card or a bag row: now if it's cached, otherwise once it scrolls near the screen, a few per frame
  function lazyPic(im, h, slot, build, view, css) {
    const px = picPx(css), k = JSON.stringify([h.id, slot, build, view, px]);
    if (PIC[k] != null) { if (PIC[k]) im.src = PIC[k]; return; }
    im._pic = [h, slot, build, view, px];
    if (typeof IntersectionObserver === 'function') {
      if (!picIO) picIO = new IntersectionObserver((ents) => { for (const e of ents) if (e.isIntersecting) { picIO.unobserve(e.target); picQ.push(e.target); } picPump(); }, { rootMargin: '400px 0px' });
      picIO.observe(im);
    } else { picQ.push(im); picPump(); }
  }
  function picPump() {
    if (picBusy || !picQ.length) return;
    picBusy = true;
    requestAnimationFrame(() => {
      picBusy = false; const t0 = performance.now();
      while (picQ.length && performance.now() - t0 < 10) { const im = picQ.shift(); if (im.isConnected === false || !im._pic) continue; const url = picNow(...im._pic); if (url) im.src = url; }
      picPump();
    });
  }
  function picReset() { if (picIO) picIO.disconnect(); picQ.length = 0; }
  // the display case: the club big, a Top / Face (or Back / Address) switch, and the model year
  function caseEl(box, h, slot, build, alt, onAlt, tag) {
    box.innerHTML = '';
    const g = elx('div', 'rk-glass'), im = elx('img', 'rk-hero'); im.alt = '';
    const url = picNow(h, slot, build, picView(h, alt), picPx(300)); if (url) im.src = url;
    g.appendChild(im);
    if (tag) g.appendChild(elx('span', 'rk-year', esc(tag)));
    const iron = h.kind === 'iron' || h.kind === 'wedge', v = elx('div', 'rk-views');
    for (const [nm, a] of [[iron ? 'Back' : 'Top', false], [iron ? 'Address' : 'Face', true]]) {
      const b = elx('button', 'rk-tab sm' + (alt === a ? ' on' : '')); b.textContent = nm;
      b.onclick = (e) => { e.stopPropagation(); if (alt !== a) { Snd.play('tick'); onAlt(a); } };
      v.appendChild(b);
    }
    g.appendChild(v); box.appendChild(g);
  }

  // a plain American flag (13 stripes, a blue canton with white stars as dots), drawn at x, y, w by h
  function usFlag(g, x, y, w, h) {
    for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#c8312f'; g.fillRect(x, y + i * h / 13, w, h / 13 + 0.05); }
    const cw = w * 0.4, ch = h * 7 / 13; g.fillStyle = '#2b3f8f'; g.fillRect(x, y, cw, ch);
    g.fillStyle = '#ffffff';
    for (let r = 0; r < 4; r++) for (let q = 0; q < (r & 1 ? 2 : 3); q++) { g.beginPath(); g.arc(x + cw * ((r & 1 ? 0.33 : 0.17) + q * 0.33), y + ch * (0.15 + r * 0.23), Math.max(0.25, w * 0.022), 0, 6.2832); g.fill(); }
    g.lineWidth = Math.max(0.4, w * 0.03); g.strokeStyle = 'rgba(19,34,26,0.55)'; g.strokeRect(x, y, w, h);
  }
  // ---- round 16.3: balls. Drawn flat in 2D (a coloured ball, one ink outline, a shade, dimples, its name and number) ----
  function ballPic(bl, px) {
    const k = 'ball|' + bl.id + '|' + px;
    if (PIC[k] != null) return PIC[k];
    try {
      const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d'), L = bl.look;
      g.scale(px / 100, px / 100);
      g.beginPath(); g.arc(50, 50, 40, 0, 6.2832); g.fillStyle = L.shade; g.fill();
      g.save(); g.beginPath(); g.arc(50, 50, 40, 0, 6.2832); g.clip();
      g.beginPath(); g.arc(46, 46, 38, 0, 6.2832); g.fillStyle = L.base; g.fill();
      g.fillStyle = 'rgba(0,0,0,0.07)';
      for (let y = 12, r = 0; y < 92; y += 5.2, r++) for (let x = (r & 1) ? 12.6 : 10; x < 92; x += 5.2) { g.beginPath(); g.arc(x, y, 1.4, 0, 6.2832); g.fill(); }
      g.restore();
      g.save(); g.beginPath(); g.arc(50, 50, 40, 0, 6.2832); g.clip(); ballFace(g, L); g.restore();
      g.beginPath(); g.arc(50, 50, 40, 0, 6.2832); g.lineWidth = 3.4; g.strokeStyle = '#13221a'; g.stroke();
      PIC[k] = c.toDataURL('image/png');
    } catch (e) { PIC[k] = ''; }
    return PIC[k];
  }
  // the bars for a ball (0 to 1), spread over the small range balls have: the Range Ball low in the middle, the pink U.S. Kids Golf near the top
  function ballStats(bl) {
    const f = bl.fx, cl = (v) => clamp(v, 0.04, 1);
    return [['Distance', cl((f.carryMul - 0.99) / 0.031)], ['Spin', cl((f.spinMul - 0.95) / 0.11)], ['Straight', cl((1.03 - f.devMul) / 0.08)], ['Putting', cl((1.03 - f.puttDevMul) / 0.08)]];
  }
  function ballCard(bl) {
    const eq = save.eq, el = elx('button', 'rk-card citem ballc'), own = B.ownsBall(eq, bl.id), inPlay = B.ballOf(eq) === bl;
    const pic = elx('div', 'rk-pic'), im = elx('img'); im.alt = ''; const u = ballPic(bl, picPx(110)); if (u) im.src = u; pic.appendChild(im);
    if (inPlay) pic.appendChild(elx('span', 'rk-own', 'In play')); else if (own) pic.appendChild(elx('span', 'rk-own', 'Yours'));
    el.appendChild(pic);
    el.appendChild(elx('div', 'rk-nm', esc(bl.name)));
    el.appendChild(elx('div', 'rk-sub', esc(bl.maker + ' · ' + bl.tag)));
    el.appendChild(elx('div', 'rk-mini', barsHTML(ballStats(bl).slice(0, 3), null, true)));
    const shut = !own && !bl.prize && !B.ballOpen(save, bl);   // round 27: the ladder
    if (shut) el.classList.add('shut');
    el.appendChild(elx('div', 'rk-price' + (shut ? ' shut' : ''), bl.prize ? 'Tour prize' : shut ? 'Opens at ' + esc(stopShort(bl.opensAt)) : coinHTML + (bl.coins ? fmtN(bl.coins) : 'Free')));
    el.addEventListener('click', () => { SH.scroll = $('scrShop').scrollTop; SH.open = 'ball:' + bl.id; Snd.play('tick'); renderShop(); $('scrShop').scrollTop = 0; });
    return el;
  }
  // round 27: a stop's short name for the ball shelf (the event, or its course when the event is long)
  function stopShort(i) { const St = CS[i]; return St ? St.event.replace(/ (Championship|Invitational|Classic)$/, '').replace(/^Tennessee Junior PGA$/, 'Tennessee Junior') : 'a later stop'; }
  function renderBallPage(bl, msg) {
    const eq = save.eq, cs = $('sCase'), own = B.ownsBall(eq, bl.id), cur = B.ballOf(eq), inPlay = cur === bl;
    cs.innerHTML = '';
    const g = elx('div', 'rk-glass ball'), im = elx('img', 'rk-hero'); im.alt = ''; const u = ballPic(bl, picPx(220)); if (u) im.src = u; g.appendChild(im); cs.appendChild(g);
    const box = $('shopClub'); box.innerHTML = '';
    const top = elx('div', 'rk-title'), nm = elx('div', 'rk-tt');
    nm.appendChild(elx('h3', '', esc(bl.name)));
    nm.appendChild(elx('p', '', esc(bl.maker + ' · ' + bl.tag + (inPlay ? ' · in play' : own ? ' · yours' : ''))));
    top.appendChild(nm);
    if (bl.fx.carryMul !== 1) top.appendChild(elx('div', 'rk-carry', '+' + Math.round((bl.fx.carryMul - 1) * 1000) / 10 + '%<small>carry vs range ball</small>'));
    box.appendChild(top);
    const x = elx('div', 'rk-panel x');
    x.appendChild(elx('p', 'rk-blurb', esc(bl.blurb)));
    x.appendChild(elx('div', '', barsHTML(ballStats(bl), cur !== bl ? ballStats(cur) : null)));
    if (cur !== bl) x.appendChild(elx('div', 'rk-legend', '<em></em>Your ' + esc(cur.name)));
    box.appendChild(x);
    const bar = elx('div', 'rk-buybar'), buyB = elx('button', 'buy'), price = bl.coins;
    if (msg) bar.appendChild(elx('div', 'note', esc(msg)));
    if (inPlay) { buyB.innerHTML = '<span>In play</span>'; buyB.disabled = true; }
    else if (own) { buyB.innerHTML = '<span>Play this ball</span>'; buyB.onclick = (e) => { e.stopPropagation(); const err = B.useBall(eq, bl.id); if (!err) { persist(); if (!save.round) applyBag(); Snd.play('chime'); } renderShop(err || 'In play: ' + bl.name + '.'); }; }
    else if (bl.prize) { const st = window.Career && Career.STOPS[Career.stopIdx(bl.prize)]; buyB.innerHTML = '<span>Win ' + esc(st ? theEvent(st.event) : 'it on the tour') + ' to get it</span>'; buyB.disabled = true; }   // career round: a prize, not for sale
    else if (!B.ballOpen(save, bl)) { buyB.innerHTML = '<span>Opens when the tour reaches ' + esc(theEvent(CS[bl.opensAt].event)) + '</span>'; buyB.disabled = true; }   // round 27: the ladder
    else {
      if (save.coins < price) bar.appendChild(elx('div', 'note', 'You need ' + money(price - save.coins) + ' more.'));
      buyB.innerHTML = '<span>Buy a dozen</span><span class="pz">' + coinHTML + fmtN(price) + '</span>'; buyB.disabled = save.coins < price;
      buyB.onclick = (e) => { e.stopPropagation(); const err = B.buyBall(save, bl.id); if (!err) { persist(); if (!save.round) applyBag(); Snd.init(); Snd.play('chime'); } renderShop(err || 'In play: ' + bl.name + '.'); };
    }
    if (save.round && !inPlay) bar.appendChild(elx('div', 'note', 'Your round in progress keeps the ball it started with.'));
    bar.appendChild(buyB); box.appendChild(bar);
  }
  function makeups(h) {
    const has = RUN.filter((s) => h.slots.indexOf(s) >= 0), out = [];
    const nm = (s) => (s === '4H' ? '4' : s === 'PW' ? 'PW' : s === 'GW' ? 'GW' : s === 'SW' ? 'SW' : s[0]);
    for (const start of ['4H', '5I', '6I']) for (const end of ['PW', 'GW', 'SW']) {
      const a = RUN.indexOf(start), b2 = RUN.indexOf(end), run = RUN.slice(a, b2 + 1);
      if (run.every((s) => has.indexOf(s) >= 0) && run.length >= 4) out.push([nm(start) + '–' + nm(end), run]);
    }
    return out;
  }
  const RUN = ['4H', '5I', '6I', '7I', '8I', '9I', 'PW', 'GW', 'SW'];
  // a category shows the clubs whose main slot is in it (a fairway that also makes a 7 wood stays under Woods); wedges include a set's sold-alone wedges
  const mainSlot = (h) => (h.kind === 'iron' && h.slots.length > 1 ? '7I' : h.kind === 'wedge' ? (h.slots.indexOf('SW') >= 0 ? 'SW' : h.slots[0]) : h.slots[0]);
  function kindName(h) {
    if (h.kind === 'putter') return 'Putter';
    if (h.kind === 'wedge') return h.slots.length > 1 ? 'Wedges' : B.SLOT_NAME[h.slots[0]];
    if (h.kind === 'iron') return h.slots.length > 1 ? 'Irons' : (h.slots[0] === '4H' ? 'Utility iron' : 'Iron');
    const s = h.slots[0]; return s === 'DR' ? 'Driver' : s === '3W' ? 'Fairway' : 'Hybrid';
  }
  function renderShop(msg) {
    $('sCoins').textContent = fmtN(save.coins);
    const club = SH.open && B.HEAD[SH.open];
    $('shopMakers').hidden = !!club; $('shopBrowse').hidden = !!club; $('shopClub').hidden = !club; $('sCase').hidden = !club;
    $('sBody').classList.toggle('club', !!club);
    $('sSign').textContent = club ? B.MAKERS[club.maker] : 'Pro Shop';
    picReset();
    const ball = !club && SH.open && /^ball:/.test(SH.open) ? B.BALL[SH.open.slice(5)] : null;
    if (ball) { $('shopMakers').hidden = true; $('shopBrowse').hidden = true; $('shopClub').hidden = false; $('sCase').hidden = false; $('sBody').classList.add('club'); $('sSign').textContent = 'Balls'; renderBallPage(ball, msg); return; }
    if (club) { renderShopClub(club, msg); return; }
    const mk = $('shopMakers'); mk.innerHTML = '';
    for (const k of SHOP_MAKERS) { const b = elx('button', 'rk-tab' + (SH.maker === k ? ' on' : '')); b.textContent = makerName(k); b.onclick = () => { SH.maker = k; Snd.play('tick'); renderShop(); }; mk.appendChild(b); }
    const cats = $('shopCats'); cats.innerHTML = '';
    for (const [k, nm] of SHOP_CATS) { const b = elx('button', 'rk-chip' + (SH.cat === k ? ' on' : '')); b.textContent = nm; b.onclick = () => { SH.cat = k; Snd.play('tick'); renderShop(); }; cats.appendChild(b); }
    { const b = elx('button', 'rk-chip era' + (SH.era === 'old' ? ' on' : '')); b.textContent = 'Earlier models'; b.onclick = () => { SH.era = SH.era === 'old' ? 'new' : 'old'; Snd.play('tick'); renderShop(); }; cats.appendChild(b); }
    const box = $('shopList'); box.innerHTML = '';
    $('shopMakers').hidden = SH.cat === 'BL';
    if (SH.cat === 'BL') {
      box.appendChild(elx('div', 'rk-h', 'Golf balls'));
      const grid = elx('div', 'rk-grid');
      for (const bl of B.BALLS) grid.appendChild(ballCard(bl));   // round 27: in ladder order, the green-jacket ball last
      box.appendChild(grid);
      box.appendChild(elx('p', 'rk-note', 'Each ball opens when the tour reaches its stop, and each one up the shelf is a little better. Prices are for a dozen. A ball is yours to keep once bought, and the one in play counts on every shot.'));
      if (msg) box.appendChild(elx('p', 'rk-note', esc(msg)));
      return;
    }
    const groups = SH.cat === 'all' ? SHOP_CATS.filter((c) => c[2]) : SHOP_CATS.filter((c) => c[0] === SH.cat);
    { // career round: what your bag is missing, with a chip to the clubs that fill it
      const miss = bagMissing();
      if (miss.length) {
        const nb = elx('div', 'rk-missing'), names = miss.map((sl) => (B.SLOT_NAME[sl] || sl).toLowerCase());
        const list = names.length > 1 ? names.slice(0, -1).join(', ') + ' or ' + names[names.length - 1] : names[0];
        nb.appendChild(elx('p', '', '<b>Your bag has no ' + esc(list) + '.</b> ' + (miss.length > 1 ? 'These fill the gaps:' : 'This fills the gap:')));
        const row = elx('div', 'rk-missrow');
        for (const c of SHOP_CATS.filter((q) => q[2] && q[2].some((sl) => miss.indexOf(sl) >= 0))) { const b = elx('button', 'rk-chip' + (SH.cat === c[0] ? ' on' : '')); b.textContent = c[1]; b.onclick = () => { SH.cat = c[0]; Snd.play('tick'); renderShop(); }; row.appendChild(b); }
        nb.appendChild(row); box.appendChild(nb);
      }
    }
    let shown = 0;
    for (const [, nm, slots] of groups) {
      const list = B.HEADS.filter((h) => !h.hidden && (SH.maker === 'all' ? SHOP_MAKERS.indexOf(h.maker) > 0 : h.maker === SH.maker) && slots.indexOf(mainSlot(h)) >= 0 && (SH.era === 'old' ? !!h.prev : !h.prev))
        .sort((a, b) => (b.year - a.year) || (SH.maker === 'all' && a.maker !== b.maker ? (SHOP_MAKERS.indexOf(a.maker) - SHOP_MAKERS.indexOf(b.maker)) : 0) || (a.line < b.line ? -1 : a.line > b.line ? 1 : 0));
      if (!list.length) continue;
      box.appendChild(elx('div', 'rk-h', esc(nm)));
      const grid = elx('div', 'rk-grid');
      for (const h of list) grid.appendChild(shopCard(h));
      box.appendChild(grid); shown += list.length;
    }
    if (!shown) box.appendChild(elx('p', 'rk-note', SH.maker === 'lab' ? 'L.A.B. Golf makes putters only.' : 'Nothing here' + (SH.era === 'old' ? ' from earlier years.' : '.')));
    if (msg) box.appendChild(elx('p', 'rk-note', esc(msg)));
  }
  function shopCard(h) {
    const eq = save.eq, el = elx('button', 'rk-card citem'), own = h.slots.some((x) => B.owned(eq, h.id, x)), one = B.coinsFor(h.usd), slot = mainSlot(h);
    const pic = elx('div', 'rk-pic'), im = elx('img'); im.alt = ''; pic.appendChild(im);
    if (own) pic.appendChild(elx('span', 'rk-own', 'In your bag'));
    else if (fitOf(h).ok) pic.appendChild(elx('span', 'rk-good', 'Good fit for you'));
    lazyPic(im, h, slot, {}, picView(h, false), 150);
    el.appendChild(pic);
    el.appendChild(elx('div', 'rk-brand', esc(B.MAKERS[h.maker] || '')));   // career round (Taylor F-029): the brand on every card, in every list
    el.appendChild(elx('div', 'rk-nm', esc(h.name)));
    el.appendChild(elx('div', 'rk-sub', esc(kindName(h) + ' · ' + (TIER[h.tier] || h.tier))));
    { const f = forOf(h); if (f) el.appendChild(elx('div', 'rk-for', esc(f))); }
    const pk = perksOf(h, null, slot)[0]; if (pk) el.appendChild(elx('div', 'rk-perk', esc(pk)));
    el.appendChild(elx('div', 'rk-mini', barsHTML(statsFor(h, { slot }).slice(0, 3), null, true)));
    { const d = eq.disc ? (eq.disc[h.maker] != null ? eq.disc[h.maker] : eq.disc.all || 0) : 0, each = Math.round(one * (1 - d));   // review fix: the sponsor's price on the card too
      el.appendChild(elx('div', 'rk-price', coinHTML + fmtN(each) + (h.slots.length > 1 && h.kind !== 'wood' ? ' a club' : '') + (d > 0 ? ' <s>' + fmtN(one) + '</s>' : ''))); }
    el.addEventListener('click', () => { SH.scroll = $('scrShop').scrollTop; SH.open = h.id; SH.tab = 'stats'; SH.alt = false; Snd.play('tick'); renderShop(); $('scrShop').scrollTop = 0; });
    return el;
  }
  function shopSel(h) {
    const eq = save.eq;
    let sel = SH.sel[h.id];
    if (!sel) {
      sel = SH.sel[h.id] = { shaft: h.shafts[0], flex: null, slots: h.kind === 'wood' || h.kind === 'putter' ? [h.slots[0]] : h.slots.filter((s) => s !== '4H' && s !== 'SW' || h.kind === 'wedge'), lo: {}, wb: {}, fin: h.finishes && h.finishes[0] ? h.finishes[0].k : null, spec: null, gr: null, gc: null, gs: null, pl: null, pn: null, more: false };
      if (h.kind === 'wedge' || h.slots.length === 1 || !sel.slots.length) sel.slots = h.kind === 'wood' || h.kind === 'putter' ? [h.slots[0]] : h.slots.slice();
      if (h.kind === 'iron' && h.slots.length > 1) { const m = makeups(h).find((q) => q[1][0] === '5I' && q[1][q[1].length - 1] === 'PW'); if (m) sel.slots = m[1].slice(); }
      for (const s of h.slots) { if (h.kind === 'wedge') sel.wb[s] = B.wedgeDefault(h, s); sel.lo[s] = h.lofts[s]; }
    }
    const sh = B.SHAFT[sel.shaft]; if (!sel.flex || !sh.flexes[sel.flex]) sel.flex = B.bestFlex(sh, eq.ss);
    return sel;
  }
  function buildOf(h, sel) {
    const b = { shaft: sel.shaft, flex: sel.flex, fin: sel.fin, spec: sel.spec, gr: sel.gr, gc: sel.gc, gs: sel.gs, pl: sel.pl, pn: sel.pn };
    if (h.kind === 'wedge') b.wb = Object.assign({}, sel.wb);
    if (h.loftOpts) b.lo = Object.assign({}, sel.lo);
    for (const k of Object.keys(b)) if (b[k] == null) delete b[k];
    return b;
  }
  const showSlot = (h, sl) => (sl === '4H' && h.kind === 'iron' ? '4I' : sl);
  // the club's page: case, name and carry, Stats or Build, and the Buy bar
  function renderShopClub(h, msg) {
    const eq = save.eq, sel = shopSel(h), rr = () => renderShop(), build = buildOf(h, sel);
    const rep = sel.slots.indexOf('7I') >= 0 ? '7I' : sel.slots[0] || h.slots[0];
    const bAt = (sl) => Object.assign({}, build, { wb: build.wb ? build.wb[sl] : undefined, lo: build.lo ? build.lo[sl] : undefined });
    caseEl($('sCase'), h, rep, bAt(rep), SH.alt, (a) => { SH.alt = a; rr(); }, String(h.year));
    const box = $('shopClub'); box.innerHTML = '';
    // name, maker line, carry against the club in your bag
    const top = elx('div', 'rk-title'), nm = elx('div', 'rk-tt');
    nm.appendChild(elx('h3', '', esc(h.name)));
    nm.appendChild(elx('p', '', esc([B.MAKERS[h.maker], kindName(h), TIER[h.tier] || h.tier].concat(h.slots.some((x) => B.owned(eq, h.id, x)) ? ['In your bag'] : []).join(' · '))));
    const pk = perksOf(h, build, rep);
    if (pk.length) nm.appendChild(elx('div', 'rk-perks', pk.map((t) => '<span>' + esc(t) + '</span>').join('')));
    { const f = forOf(h, true); if (f) nm.appendChild(elx('p', 'rk-forl', esc(f))); }   // career round: what the club is for
    top.appendChild(nm);
    if (h.kind !== 'putter') {
      const cy = carryOf(h.id, rep, sel.shaft, sel.flex, bAt(rep)), oc = B.slotClub(eq, rep);
      const ocy = oc ? carryOf(oc.item, rep, oc.shaft, oc.flex, oc) : null, d = cy != null && ocy != null ? (yd() ? cy - ocy : (cy - ocy) / E.M2YD) : null;
      const what = sel.slots.length > 1 ? B.SLOT_NAME[showSlot(h, rep)] || showSlot(h, rep) : '';
      top.appendChild(elx('div', 'rk-carry', (cy ? ydOf(cy) : '–') + '<small>' + esc(what ? what.toLowerCase() + ' · ' : '') + (d == null ? 'new slot' : Math.abs(d) < 0.5 ? 'same as yours' : (d > 0 ? '+' : '−') + Math.round(Math.abs(d)) + ' on yours') + '</small>'));
    }
    box.appendChild(top);
    { const gf = fitOf(h, sel.slots, build); if (gf.ok) box.appendChild(elx('div', 'rk-goodnote', '<b>Good fit for you</b>' + esc(gf.why))); }
    // career round: your bag's yardages with this club in its place, so you see the gap it fills (Taylor)
    if (h.kind !== 'putter') box.appendChild(ladderEl(h, sel, bAt));
    // Stats | Build
    const seg = elx('div', 'rk-seg');
    for (const [k, t] of [['stats', 'Stats'], ['build', 'Build']]) { const b = elx('button', SH.tab === k ? 'on' : ''); b.textContent = t; b.onclick = () => { if (SH.tab !== k) { SH.tab = k; Snd.play('tick'); rr(); } }; seg.appendChild(b); }
    box.appendChild(seg);
    const x = elx('div', 'rk-panel x');
    if (SH.tab === 'stats') {
      if (h.blurb) x.appendChild(elx('p', 'rk-blurb', esc(h.blurb)));
      const oc = B.slotClub(eq, rep), oh = oc && B.HEAD[oc.item], mine = oh && oh.kind === h.kind && oh.id !== h.id ? statsFor(oh, Object.assign({}, oc, { slot: rep })) : null;
      x.appendChild(elx('div', '', barsHTML(statsFor(h, Object.assign(bAt(rep), { slot: rep })), mine)));
      if (mine) x.appendChild(elx('div', 'rk-legend', '<em></em>Your ' + esc(B.label(oh))));
      if (h.kind !== 'putter' && sel.slots.length > 1) x.appendChild(carriesEl(h, sel, bAt));
      x.appendChild(elx('div', 'note', 'Pick the shaft, flex and grip under Build: the bars and the carry follow.'));
    } else buildSections(x, h, sel, rr, bAt);
    box.appendChild(x);
    // the Buy bar stays at the bottom of the screen
    const slots = h.kind === 'wood' || h.kind === 'putter' ? [sel.slots[0] || h.slots[0]] : sel.slots;
    const q = B.quote(eq, h, slots, build), bar = elx('div', 'rk-buybar'), buyB = elx('button', 'buy');
    const notes = [];
    if (q.slots.length > 1) notes.push('A set of two or more is 5% off.');
    if (q.extra) notes.push('Includes ' + money(q.extra) + ' for the shaft, grip or finish.');
    if (q.slots.length && save.coins < q.price) notes.push('You need ' + money(q.price - save.coins) + ' more.');
    if (msg) notes.push(msg);
    for (const t of notes) bar.appendChild(elx('div', 'note', esc(t)));
    if (!q.slots.length) { buyB.innerHTML = 'Pick the clubs'; buyB.disabled = true; }
    else {
      const what = q.slots.length > 1 ? q.slots.length + ' clubs' : (h.kind === 'wood' || h.kind === 'putter' ? kindName(h) : B.SLOT_NAME[showSlot(h, q.slots[0])] || showSlot(h, q.slots[0]));
      buyB.innerHTML = '<span>Buy ' + esc(what) + '</span><span class="pz">' + coinHTML + (q.price ? fmtN(q.price) : 'free') + '</span>';
      buyB.disabled = save.coins < q.price;
      buyB.onclick = (e) => {
        e.stopPropagation();
        const err = B.buy(save, h.id, q.slots, sel.shaft, sel.flex, build);
        if (err) { renderShop(err); return; }
        persist(); if (!save.round) applyBag(); Snd.init(); Snd.play('chime'); delete SH.sel[h.id]; renderShop('In your bag: ' + h.name + '.');
      };
    }
    bar.appendChild(buyB); box.appendChild(bar);
  }
  // the yardage ladder: every full-swing club in your bag, longest first, with the clubs you'd buy dropped in where they'd go
  // (gold rows; "replaces" when they'd take a slot's place) and the gaps over 20 yd marked
  function ladderEl(h, sel, bAt) {
    const eq = save.eq, slots = h.kind === 'wood' ? [sel.slots[0] || h.slots[0]] : sel.slots, rows = [];
    for (const sl of B.SLOTS) {
      if (sl === 'PT') continue;
      const c = B.slotClub(eq, sl), nw = slots.indexOf(sl) >= 0;
      const old = c ? carryOf(c.item, sl, c.shaft, c.flex, c) : null;
      if (nw) rows.push({ sl: showSlot(h, sl), nm: h.name.replace(/\s+(Irons?|Wedges?|Driver|Fairway|Hybrid)$/i, ''), y: carryOf(h.id, sl, sel.shaft, sel.flex, bAt(sl)), nw: true, was: old });
      else if (c) rows.push({ sl: c.slot === '4H' && B.HEAD[c.item].kind === 'iron' && B.HEAD[c.item].slots.length > 1 ? '4I' : sl, nm: rowName(B.HEAD[c.item], c), y: old });
    }
    rows.sort((a, b) => (b.y || 0) - (a.y || 0));
    const u = (y) => (yd() ? y : y / E.M2YD), el = elx('div', 'rk-yl');
    let html = '<div class="rk-ylh">Your bag' + (slots.length ? ' with ' + (slots.length > 1 ? 'these' : 'this one') : '') + '</div>';
    rows.forEach((r, i) => {
      if (i) { const g = u(rows[i - 1].y) - u(r.y); if (g >= 20) html += '<div class="rk-gap">' + Math.round(g) + (yd() ? ' yd' : ' m') + ' gap</div>'; }
      const d = r.nw && r.was != null ? u(r.y) - u(r.was) : null;
      html += '<div class="rk-yr' + (r.nw ? ' new' : '') + '"><span class="s">' + esc(r.sl) + '</span><span class="n">' + esc(r.nm) +
        (r.nw ? '<small>' + (d == null ? 'new club' : Math.abs(d) < 0.5 ? 'same as yours' : (d > 0 ? '+' : '−') + Math.round(Math.abs(d)) + ' on yours') + '</small>' : '') + '</span><b>' + Math.round(u(r.y)) + '</b></div>';
    });
    el.innerHTML = html;
    return el;
  }
  function carriesEl(h, sel, bAt) {
    const cy = elx('div', 'carries');
    cy.innerHTML = 'Full carry: ' + sel.slots.map((sl) => showSlot(h, sl) + ' <b>' + ydOf(carryOf(h.id, sl, sel.shaft, sel.flex, bAt(sl))) + '</b>').join(' · ');
    return cy;
  }
  // the build (career round: plain choices first, then a Details toggle for lofts, grinds, loft specs, shaft weights and grip
  // sizes; everything picked under Details still counts when it's closed): which club or set, finish, shaft and flex, grip, putter length
  function detToggle(x, open, flip, what) {
    const r = elx('div', 'chips'), b = elx('button', 'chip det' + (open ? ' on' : ''));
    b.textContent = (open ? 'Hide details' : 'Show details') + (what ? ' · ' + what : '');
    b.onclick = (e) => { e.stopPropagation(); Snd.play('tick'); flip(); };
    r.appendChild(b); x.appendChild(r);
  }
  const slotWord = (h, sl) => (sl === '4H' && h.kind === 'iron' ? '4 iron' : sl === 'PW' || sl === 'GW' || sl === 'SW' || sl === 'LW' ? sl : sl[0] + ' ' + (sl[1] === 'W' ? 'wood' : sl[1] === 'H' ? 'hybrid' : 'iron'));
  function buildSections(x, h, sel, rr, bAt) {
    const slot0 = sel.slots[0] || h.slots[0], det = !!SH.det, more = [];
    if (h.kind === 'wood') {
      if (h.slots.length > 1) { x.appendChild(secH('Club')); x.appendChild(chipRow(h.slots.map((s) => [B.SLOT_NAME[s] === '4 Hybrid' ? (h.lofts[s] >= 19 && /fairway|wood/i.test(h.name) ? (h.lofts[s] >= 20 ? '7 wood' : '5 wood') : 'Long club') : B.SLOT_NAME[s], sel.slots[0] === s, () => { sel.slots = [s]; rr(); }]))); }
      const lo = h.loftOpts && h.loftOpts[slot0];
      if (lo && lo.length > 1) more.push(() => { x.appendChild(secH('Loft', 'lower flies lower and farther, higher is easier to get up')); x.appendChild(chipRow(lo.map((v) => [v + '°', sel.lo[slot0] === v, () => { sel.lo[slot0] = v; rr(); }]), true)); });
    } else if (h.kind === 'iron' && h.slots.length > 1) {
      const mu = makeups(h);
      if (mu.length) { x.appendChild(secH('Which clubs')); x.appendChild(chipRow(mu.map(([nm, run]) => [slotWord(h, run[0]) + ' to ' + run[run.length - 1], run.length === sel.slots.length && run.every((s) => sel.slots.indexOf(s) >= 0), () => { sel.slots = run.slice(); rr(); }]), true)); }
      more.push(() => {
        x.appendChild(secH('Or pick clubs', 'with each one’s loft'));
        x.appendChild(chipRow(h.slots.map((sl) => [showSlot(h, sl) + ' ' + h.lofts[sl] + '°', sel.slots.indexOf(sl) >= 0, () => { if (sel.slots.indexOf(sl) >= 0) sel.slots = sel.slots.filter((k) => k !== sl); else sel.slots.push(sl); rr(); }]), true));
        if (h.loftSpecs) { x.appendChild(secH('Loft spec')); x.appendChild(chipRow([['Standard', !sel.spec, () => { sel.spec = null; rr(); }]].concat(Object.keys(h.loftSpecs).map((k) => [h.loftSpecs[k].name || k, sel.spec === k, () => { sel.spec = k; rr(); }])), true)); }
      });
    } else if (h.kind === 'iron') {
      const lo = h.loftOpts && h.loftOpts[slot0];
      if (lo && lo.length > 1) more.push(() => { x.appendChild(secH('Loft')); x.appendChild(chipRow(lo.map((v) => [v + '°', sel.lo[slot0] === v, () => { sel.lo[slot0] = v; rr(); }]), true)); });
    } else if (h.kind === 'wedge') {
      if (h.slots.length > 1) { x.appendChild(secH('Which wedges')); x.appendChild(chipRow(h.slots.map((sl) => [B.SLOT_NAME[sl], sel.slots.indexOf(sl) >= 0, () => { if (sel.slots.indexOf(sl) >= 0) sel.slots = sel.slots.filter((k) => k !== sl); else sel.slots.push(sl); rr(); }]), true)); }
      const sum = sel.slots.map((sl) => { const g = B.grindFx(h, sel.wb[sl]); return g ? B.SLOT_NAME[sl] + ' ' + g.loft + '°' : null; }).filter(Boolean);
      if (sum.length) x.appendChild(elx('div', 'note', esc(sum.join(' · ') + '. The loft, bounce and grind (how the sole meets sand and tight lies) are under Details.')));
      more.push(() => {
        for (const sl of sel.slots) {
          const opts = B.wedgeBuilds(h, sl);
          if (opts.length < 2) continue;
          const g = B.grindFx(h, sel.wb[sl]);
          x.appendChild(secH(B.SLOT_NAME[sl], g ? g.name + ' · ' + g.bounce + '° bounce' : ''));
          x.appendChild(chipRow(opts.map((code) => { const p = B.parseWedge(code); return [p.loft + '° ' + p.code, sel.wb[sl] === code, () => { sel.wb[sl] = code; rr(); }]; }), true));
        }
      });
    }
    if (h.finishes && h.finishes.length > 1) { x.appendChild(secH('Finish')); x.appendChild(chipRow(h.finishes.map((f) => [f.name + (f.usd ? ' +' + money(B.coinsFor(f.usd)) : ''), sel.fin === f.k, () => { sel.fin = f.k; rr(); }]), true)); }
    shaftSection(x, h, slot0, sel, rr, null, det);
    gripSection(x, h, sel, rr, null, det);
    if (h.kind === 'putter' && h.putter && h.putter.lengths) {
      x.appendChild(secH('Length', h.putter.fit === 'lab' ? 'L.A.B. fits it to your stroke for free once it’s yours' : ''));
      x.appendChild(chipRow(h.putter.lengths.map((v) => [v + ' in', (sel.pl || 34) === v, () => { sel.pl = v; rr(); }])));
    }
    if (det) {
      x.appendChild(secH('Details', h.year + ' · ' + (TIER_TRADE[h.tier] || h.tier) + (h.lofts[slot0] != null ? ' · ' + B.SLOT_NAME[slot0] + ' ' + h.lofts[slot0] + '°' : '')));
      for (const f of more) f();
    }
    detToggle(x, det, () => { SH.det = !SH.det; rr(); }, h.kind === 'putter' ? '' : h.kind === 'wedge' ? 'lofts and grinds' : 'lofts and weights');
    if (h.kind !== 'putter') x.appendChild(carriesEl(h, sel, bAt));
  }
  // shafts (career round): about three a club from bag.js shopShafts: the stock one (free), one that flies higher and one lower,
  // and one more only where it keeps a flex on offer. Flexes in plain words: Fits you / Too stiff / Too soft. Weights under Details
  const SHAFT_WHY = { stock: 'Stock', higher: 'Higher flight', lower: 'Lower flight', flex: 'More flexes', yours: 'Yours' };
  function shaftSection(x, h, slot, sel, rr, owned, det) {
    const eq = save.eq, cur = sel.shaft, list = B.shopShafts(h, slot, cur), stock = (id) => h.shafts.indexOf(id) >= 0;
    const pick = (id) => { if (owned) owned.pick(id, null); else { sel.shaft = id; sel.flex = null; rr(); } };
    x.appendChild(secH('Shaft', h.kind === 'putter' ? '' : 'higher flight is easier to get up; lower flight spins less'));
    x.appendChild(chipRow(list.map((o) => { const s2 = B.SHAFT[o.id], nm = s2.maker === 'Stock' || s2.model.indexOf(s2.maker) === 0 ? s2.model : s2.maker + ' ' + s2.model;
      return [(h.kind === 'putter' ? '' : (o.why === 'stock' && !stock(o.id) ? 'Upgrade' : SHAFT_WHY[o.why]) + ' · ') + nm + (stock(o.id) || (owned && o.id === owned.c.shaft) ? '' : ' +' + money(B.shaftPrice(h, o.id))), o.id === cur, () => pick(o.id)]; }), true));
    if (h.kind === 'putter') return;
    const sh = B.SHAFT[cur], fl = owned ? owned.flex : sel.flex;
    x.appendChild(secH('Flex', 'how stiff the shaft is'));
    x.appendChild(chipRow(Object.keys(sh.flexes).map((fk) => { const fi = B.fitInfo(sh.flexes[fk].flex, eq.ss); return [flexName(fk) + (det ? ' · ' + sh.flexes[fk].g + ' g' : '') + (fi.level === 0 ? ' · fits you' : ''), fk === fl, () => { if (owned) owned.pick(cur, fk); else { sel.flex = fk; rr(); } }, 'fit' + fi.level]; })));
    const fi = B.fitInfo(sh.flexes[fl] ? sh.flexes[fl].flex : 2, eq.ss);
    x.appendChild(elx('div', '', fitChip(fi) + ' <span class="note">' + esc(fi.level === 0 ? 'Right for your swing' : 'For your swing it ' + fi.hint) + '</span>'));
  }
  // grips: the main models (bag.js shopGrips), colourway and, under Details, size; the price is the grip's own (plus the fitting on a club you own)
  function gripSection(x, h, sel, rr, owned, det) {
    const stock = h.kind === 'putter' ? 'stock-putter' : 'stock-swing', gid = sel.gr || stock, g = B.GRIP[gid], list = B.shopGrips(h, gid);
    x.appendChild(secH('Grip', g && g.blurb ? g.blurb : ''));
    const s = elx('select', 'gsel');
    for (const q of list) { const o = elx('option'); o.value = q.id; o.textContent = (q.maker === 'Stock' ? q.model : q.maker + ' ' + q.model) + (q.usd ? ' · ' + money(B.gripPrice(q.id) + (owned ? B.REGRIP_LABOR : 0)) : owned ? '' : ' · free'); o.selected = q.id === gid; s.appendChild(o); }
    s.onclick = (e) => e.stopPropagation();
    s.onchange = () => { Snd.play('tick'); const q = B.GRIP[s.value]; sel.gr = s.value; sel.gc = q.colors[0] && q.colors[0].k; sel.gs = null; if (owned) owned.preview(); rr(); };
    x.appendChild(s);
    if (g && g.colors && g.colors.length > 1) x.appendChild(chipRow(g.colors.map((c) => [c.name, (sel.gc || g.colors[0].k) === c.k, () => { sel.gc = c.k; rr(); }, 'sw', false, (b) => { b.style.setProperty('--sw', hex6(c.base)); b.style.setProperty('--sb', hex6(c.band)); }]), true));
    if (det && g && g.sizes && g.sizes.length > 1) x.appendChild(chipRow(g.sizes.map((z) => [z, (sel.gs || (g.sizes.indexOf('standard') >= 0 ? 'standard' : g.sizes[0])) === z, () => { sel.gs = z; rr(); }])));
    if (owned) {
      const row = elx('div', 'btnrow'), b = elx('button', 'buy ghost'), cost = B.regripPrice(gid);
      const same = owned.c.gr === sel.gr && owned.c.gc === sel.gc && (owned.c.gs || null) === (sel.gs || null);
      b.textContent = same ? 'This grip is on the club' : 'Fit this grip · ' + money(cost); b.disabled = same || save.coins < cost;
      b.onclick = (e) => { e.stopPropagation(); owned.done(B.regrip(save, owned.c.uid, gid, sel.gc, sel.gs), 'Re-gripped.'); };
      row.appendChild(b); x.appendChild(row);
    }
  }
  // round 15: tuning a club you own (career round: the shaft, grip and putter fitting first, in plain words; the hosel, weights
  // and bends behind "Fine-tune", which says what each does)
  function tuneSection(x, sl, c, done) {
    const eq = save.eq, h = B.HEAD[c.item], st = BG.sel[c.uid] || (BG.sel[c.uid] = { gr: c.gr || null, gc: c.gc || null, gs: c.gs || null, more: false });
    if (h.maker === 'house') return;
    const rr = () => renderBag(), det = !!BG.det;
    const L = B.headLoft(h, c), sgn = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + '°';
    // shaft: a change is the fitting labour plus the shaft's price when it isn't one of the head's stock shafts
    shaftSection(x, h, sl, { shaft: c.shaft, flex: c.flex }, rr, {
      c, flex: c.flex, pick: (id, fk) => { const sh = B.SHAFT[id]; done(B.reshaft(save, c.uid, id, fk || (sh.kind === 'putter' ? 'STD' : B.bestFlex(sh, eq.ss))), 'Re-shafted.'); },
    }, det);
    x.appendChild(elx('div', 'note', 'A new shaft or flex is ' + money(B.LABOR) + ' to fit, plus the shaft if it isn’t stock.'));
    gripSection(x, h, st, rr, { c, done, preview: () => {} }, det);
    if (h.kind === 'putter') {
      const lab = h.putter && h.putter.fit === 'lab', price = B.fitPrice(h, c);
      x.appendChild(secH('Fitting', lab ? 'L.A.B. fits it to your stroke: the face stays square more of the time' : 'a fitted putter aims a touch truer'));
      if (!c.pf) { const row = elx('div', 'btnrow'), b = elx('button', 'buy'); b.textContent = 'Get fitted · ' + (price ? money(price) : 'free'); b.disabled = save.coins < price; b.onclick = (e) => { e.stopPropagation(); done(B.fitPutter(save, c.uid, c.pl, c.pn), 'Fitted.'); }; row.appendChild(b); x.appendChild(row); }
      else x.appendChild(elx('div', 'note', 'Fitted.'));
      if (c.pf && h.putter && h.putter.lengths && h.putter.lengths.length > 1) x.appendChild(chipRow(h.putter.lengths.map((v) => [v + ' in', (c.pl || 34) === v, () => done(B.fitPutter(save, c.uid, v, c.pn), 'Length set.')])));
    }
    const hz = h.adj && h.adj.hosel, r = B.bendRange(h), opts = h.adj && h.adj.opts;
    if (!hz && !r && !opts && !(h.kind === 'wedge' && c.wb)) return;
    if (det) {
      if (h.kind === 'wedge' && c.wb) { const g = B.grindFx(h, c.wb); if (g) x.appendChild(elx('div', 'note', esc(g.loft + '° · ' + g.name + ' · ' + g.bounce + '° bounce'))); }
      if (hz) {
        const cur = c.hz || { lo: 0, li: 0 };
        x.appendChild(secH((hz.name || 'Adjustable hosel') + ' (free)', 'more loft flies higher, less flies lower · ' + (Math.round((L.lo + L.hosel) * 100) / 100) + '° now'));
        x.appendChild(chipRow(hz.loft.map((v) => [sgn(v) + ' loft', (cur.lo || 0) === v, () => done(B.setHosel(eq, c.uid, v, cur.li || 0), 'Hosel set.')])));
        if (hz.lie && hz.lie.length > 1) x.appendChild(chipRow(hz.lie.map((v) => [v === 0 ? 'Standard lie' : sgn(v) + (v > 0 ? ' upright (draws)' : ' flat (fades)'), (cur.li || 0) === v, () => done(B.setHosel(eq, c.uid, cur.lo || 0, v), 'Hosel set.')])));
      }
      if (opts) for (const g of opts) {
        const cur = (c.op && c.op[g.k]) || g.def;
        x.appendChild(secH(g.name + ' (free)', /draw|fade/i.test(g.opts.map((o) => o.name).join(' ')) ? 'moves the ball’s curve' : ''));
        x.appendChild(chipRow(g.opts.map((o) => [o.name, o.k === cur, () => done(B.setOpt(eq, c.uid, g.k, o.k), g.name + ': ' + o.name + '.')]), true));
      }
      if (r) {
        const bd = c.bd || { lo: 0, li: 0 }, steps = []; for (let v = -r; v <= r; v++) steps.push(v);
        x.appendChild(secH('Bend (' + money(B.BEND) + ')', 'stronger loft goes farther, weaker goes higher · ' + (Math.round(L.lo * 10) / 10) + '° now'));
        x.appendChild(chipRow(steps.map((v) => [sgn(v) + ' loft', bd.lo === v, () => done(B.bend(save, c.uid, v, bd.li), 'Bent.')])));
        x.appendChild(chipRow(steps.map((v) => [v === 0 ? 'Standard lie' : sgn(v) + (v > 0 ? ' upright (draws)' : ' flat (fades)'), bd.li === v, () => done(B.bend(save, c.uid, bd.lo, v), 'Bent.')])));
      }
    }
    detToggle(x, det, () => { BG.det = !BG.det; rr(); }, 'fine-tune' + (hz || opts ? ' (free)' : ''));
  }

  // the bag: swing speed and the flex it fits, then the range: one ball flight per slot to its carry, empty slots dashed
  const BG = { open: null, sel: {}, alt: false, det: false };
  function renderBag(msg) {
    const eq = save.eq, ss = eq.ss;
    $('bCoins').textContent = fmtN(save.coins);
    picReset();
    if (BG.open) { renderBagClub(BG.open, msg); return; }
    $('bSign').textContent = 'My Bag'; $('bCase').hidden = true; $('bagClub').hidden = true; $('bagMain').hidden = false; $('bSpeedRow').hidden = false;
    // career round: your swing as your driver's carry, and the flex for each driver carry (no mph anywhere; Taylor)
    const dv = myDriver(), uu = (y) => Math.round(yd() ? y : y / E.M2YD);
    $('bSpeed').innerHTML = '<small>' + (dv.own ? 'Your driver' : 'A driver') + '</small><b>' + uu(dv.yd) + '</b>' + (yd() ? 'yd' : 'm');
    const ideal = B.idealFlex(ss), bands = [['L', 0], ['A', 1], ['R', 2], ['S', 3], ['X', 4], ['TX', 5]];
    $('bFlex').innerHTML = bands.map(([k, f]) => { const w = B.flexYd(f); return '<span class="' + (Math.abs(f - ideal) <= 0.5 ? 'on' : '') + '"><b>' + k + '</b><small>' + (f < 5 ? uu(w[0]) + '–' + uu(w[1]) : uu(w[0]) + '+') + '</small></span>'; }).join('');
    $('bSpeedNote').textContent = (B.slotClub(eq, 'DR') && B.HEAD[B.slotClub(eq, 'DR').item].maker === 'uskids'
      ? 'Kids clubs fit a swing that drives about ' + ydOf(B.driverYd(B.flexWindow(0.4)[1])) + ' or less. Past that, adult clubs go farther. '
      : 'The letters are shaft flexes, from L (softest) to TX (stiffest), and the one lit fits how far you drive it. ')
      + 'Your swing gets faster every round and with every new star. The dot by each club: green fits you, gold is a bit off, red doesn’t fit.';
    $('bRoundNote').hidden = !save.round;
    // the range's scale: 0 to a little past the longest club, yardage boards every 50
    const carries = B.SLOTS.map((sl, i) => { const c = B.slotClub(eq, sl); return c && B.HEAD[c.item].kind !== 'putter' ? carryOf(c.item, c.slot, c.shaft, c.flex, c) : sl === 'PT' ? null : gapTo(i); });
    const u = (y) => (yd() ? y : y / E.M2YD), maxU = Math.max(yd() ? 260 : 240, Math.ceil(u(Math.max(...carries.filter((v) => v != null))) * 1.06 / 10) * 10);
    const lines = [], boards = [];
    for (let v = 50; v < maxU; v += 50) { const p = (v / maxU * 100).toFixed(2); lines.push('<i style="left:' + p + '%"></i>'); boards.push('<span style="left:' + p + '%">' + v + '</span>'); }
    $('bLines').innerHTML = lines.join(''); $('bBoards').innerHTML = boards.join('');
    { const bl = B.ballOf(eq), r = $('bBall'); r.innerHTML = '';
      const im = elx('img'); im.alt = ''; const u = ballPic(bl, picPx(34)); if (u) im.src = u; r.appendChild(im);
      r.appendChild(elx('span', 'rk-tt', '<small>Ball in play</small><b>' + esc(bl.name) + '</b>'));
      r.appendChild(elx('span', 'arr', 'Balls ›'));
      r.onclick = () => { Snd.play('tick'); SH.cat = 'BL'; SH.open = null; SH.from = 'bag'; renderShop(); showScreen('scrShop'); }; }
    const box = $('bagList'); box.innerHTML = '';
    B.SLOTS.forEach((sl, i) => box.appendChild(bagRow(sl, i, carries[i] != null ? u(carries[i]) / maxU : 0)));
    const lk = eq.inv.filter((c) => eq.bag[c.slot] !== c.uid), lb = $('lockerList'); lb.innerHTML = '';
    $('lockerH').hidden = !lk.length;
    for (const c of lk) lb.appendChild(lockerRow(c));
    if (msg) lb.appendChild(elx('p', 'rk-note', esc(msg)));
  }
  function gapTo(i) {   // the yardage this empty slot would cover: halfway between its neighbours in the bag
    const eq = save.eq; let lo = null, hi = null;
    for (let k = i - 1; k >= 0 && hi == null; k--) { const c = B.slotClub(eq, B.SLOTS[k]); if (c) hi = carryOf(c.item, c.slot, c.shaft, c.flex, c); }
    for (let k = i + 1; k < B.PT && lo == null; k++) { const c = B.slotClub(eq, B.SLOTS[k]); if (c) lo = carryOf(c.item, c.slot, c.shaft, c.flex, c); }
    return hi && lo ? (hi + lo) / 2 : E.BASE[i].carry * B.speedMul(B.SLOTS[i], eq.ss);
  }
  // a short name for a range row (the slot is on its badge): GTS3, T100, 56° Vokey SM11, Studio Style Newport
  function rowName(h, c) {
    let n = h.name.replace(/\s+(Irons?|Wedges?|Driver|Fairway|Hybrid|Putter)$/i, '');
    if (h.kind === 'wedge' && typeof c.wb === 'string') { const p = B.parseWedge(c.wb); if (p && p.loft) n = p.loft + '° ' + n; }   // the loft first: short rows cut the end
    if (h.maker !== 'house' && B.MAKERS[h.maker]) n = B.MAKERS[h.maker].replace(/ Golf$/, '') + ' ' + n;   // career round (Taylor F-029): the brand on every row
    return n;
  }
  function bagRow(sl, i, frac) {
    const eq = save.eq, c = B.slotClub(eq, sl), el = elx('button', 'rk-row');
    const pct = (Math.max(0.12, Math.min(1, frac)) * 100).toFixed(1) + '%';
    if (!c) {
      el.className = 'rk-row empty';
      el.innerHTML = '<span class="rk-slot">' + sl + '</span><span class="rk-th"></span><span class="rk-lane"><span class="rk-fly add" style="width:' + pct + '">+ Add a ' + esc(B.SLOT_NAME[sl].toLowerCase()) + ' · about ' + ydOf(gapTo(i)) + '</span></span>';
    } else {
      const h = B.HEAD[c.item], sh = B.SHAFT[c.shaft], fl = sh.flexes[c.flex], fi = h.kind === 'putter' ? null : B.fitInfo(fl.flex, eq.ss);
      const lab = sl === '4H' && h.kind === 'iron' && h.slots.length > 1 ? '4I' : sl;
      const th = elx('span', 'rk-th'), im = elx('img'); im.alt = ''; th.appendChild(im);
      lazyPic(im, h, sl, { shaft: c.shaft, flex: c.flex, wb: c.wb, lo: c.lo, fin: c.fin, gr: c.gr, gc: c.gc, gs: c.gs }, picView(h, false), 40);
      el.appendChild(elx('span', 'rk-slot', lab + (fi ? '<i class="f' + fi.level + '"></i>' : '')));
      el.appendChild(th);
      const lane = elx('span', 'rk-lane');
      // round 27 (F-034): the name sits above the bar, the lane's full width, so a long name in a short bar is never cut
      lane.className = 'rk-lane two';
      if (h.kind === 'putter') lane.innerHTML = '<span class="rk-nml">' + esc(rowName(h, c)) + '</span><span class="rk-fly pt"><b>Putter</b></span>';
      else {
        const cy = ydOf(carryOf(c.item, sl, c.shaft, c.flex, c)).replace(/ (yd|m)$/, '');
        lane.innerHTML = '<span class="rk-nml">' + esc(rowName(h, c)) + '</span><span class="rk-fly' + (frac < 0.3 ? ' short' : '') + '" style="width:' + pct + '"><b>' + cy + '</b></span>';
      }
      el.appendChild(lane);
    }
    el.addEventListener('click', () => { BG.open = sl; BG.alt = false; Snd.play('tick'); renderBag(); $('scrBag').scrollTop = 0; });
    return el;
  }
  // a club's page from the bag: the case, its carry, and round 15's tuning; or what fits an empty slot
  function renderBagClub(sl, msg) {
    const eq = save.eq, c = B.slotClub(eq, sl), x = elx('div', 'rk-panel x'), box = $('bagClub');
    $('bagMain').hidden = true; $('bagClub').hidden = false; $('bSpeedRow').hidden = true;
    box.innerHTML = '';
    const spare = eq.inv.filter((k) => k.slot === sl && (!c || k.uid !== c.uid));
    const btn = (txt, fn, ghost, dis) => { const b = elx('button', 'buy' + (ghost ? ' ghost' : '')); b.textContent = txt; b.disabled = !!dis; b.onclick = (e) => { e.stopPropagation(); fn(); }; return b; };
    const done = (err, ok) => { if (!err) { persist(); if (!save.round) applyBag(); Snd.play('chime'); } renderBag(err || ok); };
    const top = elx('div', 'rk-title'), nm = elx('div', 'rk-tt');
    if (c) {
      const h = B.HEAD[c.item], st = BG.sel[c.uid] || {}, sh = B.SHAFT[c.shaft];
      $('bSign').textContent = B.SLOT_NAME[sl] || sl;
      $('bCase').hidden = false;
      caseEl($('bCase'), h, sl, { shaft: c.shaft, flex: c.flex, wb: c.wb, lo: c.lo, fin: c.fin, gr: st.gr || c.gr, gc: st.gc || c.gc, gs: st.gs || c.gs, hz: c.hz, op: c.op, bd: c.bd }, BG.alt, (a) => { BG.alt = a; renderBag(); }, null);
      nm.appendChild(elx('h3', '', esc(B.label(h))));
      const fi = h.kind === 'putter' ? null : B.fitInfo(sh.flexes[c.flex].flex, eq.ss);
      nm.appendChild(elx('p', '', esc(h.kind === 'putter' ? (h.pfx.torqueFree ? 'Face stays square · ' : '') + (h.pfx.moi === 'high' ? 'Steady on mishits' : h.pfx.moi === 'low' ? 'Blade feel' : 'Mid-size head') : sh.maker + ' ' + sh.model + ' · ' + flexName(c.flex) + (/flex|wedge/i.test(flexName(c.flex)) ? '' : ' flex') + ' · ' + fi.text)));
      { const pk = perksOf(h, c, sl); if (pk.length) nm.appendChild(elx('div', 'rk-perks', pk.map((t) => '<span>' + esc(t) + '</span>').join(''))); }
      top.appendChild(nm);
      if (h.kind !== 'putter') top.appendChild(elx('div', 'rk-carry', ydOf(carryOf(c.item, sl, c.shaft, c.flex, c)) + '<small>full carry</small>'));
      box.appendChild(top);
      box.appendChild(elx('div', 'rk-panel', barsHTML(statsFor(h, Object.assign({}, c, { slot: sl })), null)));
      tuneSection(x, sl, c, done);   // round 15: hosel, weights, bends, shaft, grip, putter fitting
      const row = elx('div', 'btnrow');
      if (sl !== 'PT') row.appendChild(btn('Take out', () => done(B.unequip(eq, sl), 'In your locker.'), true));
      if (sl !== 'PT' || spare.length) row.appendChild(btn('Sell · ' + money(B.sellValue(eq, c, save.stats.rounds)), () => { if (sl === 'PT') B.equip(eq, spare[0].uid); done(B.sell(save, c.uid), 'Sold.'); }, true));
      x.appendChild(row);
    } else {
      $('bSign').textContent = B.SLOT_NAME[sl] || sl; $('bCase').hidden = true;
      nm.appendChild(elx('h3', '', esc('No ' + (B.SLOT_NAME[sl] || sl).toLowerCase() + ' yet')));
      nm.appendChild(elx('p', '', esc('About ' + ydOf(gapTo(B.SLOTS.indexOf(sl))) + ' would fill the gap between your clubs.')));
      top.appendChild(nm); box.appendChild(top);
    }
    for (const k of spare) { const r = elx('div', 'btnrow'); r.appendChild(btn('Use ' + B.label(B.HEAD[k.item]), () => done(B.equip(eq, k.uid), 'In your bag.'))); x.appendChild(r); }
    { const r = elx('div', 'btnrow'); r.appendChild(btn('Shop for a ' + B.SLOT_NAME[sl].toLowerCase(), () => { const cat = catOfSlot(sl); SH.cat = cat ? cat[0] : 'all'; SH.open = null; SH.from = 'bag'; renderShop(); showScreen('scrShop'); }, !!c)); x.appendChild(r); }
    if (msg) x.appendChild(elx('div', 'note', esc(msg)));
    box.appendChild(x);
  }
  function lockerRow(c) {
    const eq = save.eq, h = B.HEAD[c.item], el = elx('div', 'rk-lock');
    const th = elx('span', 'rk-th'), im = elx('img'); im.alt = ''; th.appendChild(im);
    lazyPic(im, h, c.slot, { shaft: c.shaft, flex: c.flex, wb: c.wb, lo: c.lo, fin: c.fin, gr: c.gr, gc: c.gc, gs: c.gs }, picView(h, false), 52);
    el.appendChild(th);
    el.appendChild(elx('div', 'rk-tt', '<b>' + esc(B.label(h)) + '</b><small>' + esc((B.SLOT_NAME[c.slot] || c.slot) + ' · in your locker') + '</small>'));
    const row = elx('div', 'btnrow');
    const mkB = (t, fn, g) => { const b = elx('button', 'buy' + (g ? ' ghost' : '')); b.textContent = t; b.onclick = fn; return b; };
    row.appendChild(mkB('Put in bag', () => { B.equip(eq, c.uid); persist(); if (!save.round) applyBag(); Snd.play('chime'); renderBag(); }));
    row.appendChild(mkB('Sell · ' + money(B.sellValue(eq, c, save.stats.rounds)), () => { B.sell(save, c.uid); persist(); Snd.play('chime'); renderBag(); }, true));
    el.appendChild(row);
    return el;
  }

  // the one-time notice after the move to round 14
  function showNotice(n) {
    if (n.kind === 'new') {
      $('nTitle').textContent = 'Your first bag';
      $('nText').textContent = 'You start with a U.S. Kids Golf UL7-63 set: driver, 4 hybrid, 6 and 8 irons, pitching and sand wedges, and a putter. Play to get faster and longer, earn prize money, and fill the empty slots in the Pro Shop.';
      $('nKeep').textContent = 'Let’s go'; $('nKids').hidden = true; $('nKidsNote').hidden = true;
    } else if (n.kind === 'kids15') {   // round 15: the House set retired; everyone plays up from the kids set
      $('nTitle').textContent = 'Back to the kids set';
      $('nText').textContent = 'Everyone now starts with the U.S. Kids Golf UL7-63 set and a beginner’s swing, so your House clubs are gone' + (n.kept ? ' and the clubs you bought stay in your bag' : '') + '. Your money and results stay. Play to grow your speed and fill the bag from the Pro Shop: every club from Titleist, PING, TaylorMade, Callaway and L.A.B. Golf is there.';
      $('nKeep').textContent = 'Let’s go'; $('nKids').hidden = true; $('nKidsNote').hidden = true;
    } else {
      $('nTitle').textContent = 'Upgrades are now clubs';
      $('nText').textContent = (n.refund ? 'Your upgrades became money: +' + money(n.refund) + ' (110% of what you spent). ' : '') + 'You start with the U.S. Kids Golf UL7-63 set and a beginner’s swing, and grow into adult clubs. You keep your money and results. Buy real clubs in the Pro Shop.';
      $('nKeep').textContent = 'Let’s go'; $('nKids').hidden = true; $('nKidsNote').hidden = true;
    }
    showScreen('scrNotice');
  }
  $('nKeep').addEventListener('click', () => { Snd.init(); Snd.play('tick'); migrateNote = null; renderMenu(); showScreen('scrMenu'); });
  $('nKids').addEventListener('click', () => {
    if (!confirm('Start over with the U.S. Kids set and a beginner’s swing? The House set goes. Your money and results stay.')) return;
    B.startKids(save); if (save.round) save.round.eq = B.snapshot(save.eq); persist(); applyBag(); Snd.init(); Snd.play('chime'); migrateNote = null; renderMenu(); showScreen('scrMenu');
  });
  $('bShop').addEventListener('click', () => { Snd.play('tick'); SH.open = null; SH.from = 'bag'; renderShop(); showScreen('scrShop'); });
  $('mBag').addEventListener('click', () => { Snd.init(); Snd.play('tick'); BG.open = null; renderBag(); showScreen('scrBag'); });
  // round 16.3: back from a club's page goes to the list; from the list, to where you came from (the menu, or the bag)
  $('sBack').addEventListener('click', () => {
    Snd.play('tick');
    if (SH.open) { SH.open = null; renderShop(); $('scrShop').scrollTop = SH.scroll || 0; return; }
    if (SH.from === 'bag') { SH.from = null; BG.open = null; renderBag(); showScreen('scrBag'); return; }
    renderMenu(); showScreen('scrMenu');
  });
  $('bBack').addEventListener('click', () => { Snd.play('tick'); if (BG.open) { BG.open = null; renderBag(); return; } renderMenu(); showScreen('scrMenu'); });

  function cardTable(el, upto) {
    const holes = G.round.holes;
    let html = '', pt = 0, st = 0; el.classList.toggle('nine', holes.length > 9);
    for (let i0 = 0; i0 < holes.length; i0 += 9) {   // round 8: 18 holes go in two nines
      let h1 = '<tr><th>HOLE</th>', h2 = '<tr><td>PAR</td>', h3 = '<tr><td>SCORE</td>', p9 = 0, s9 = 0;
      holes.slice(i0, i0 + 9).forEach((hc, k) => {
        const i = i0 + k;
        h1 += '<th>' + (hc.index != null ? hc.index + 1 : i + 1) + '</th>'; h2 += '<td>' + hc.par + '</td>'; p9 += hc.par;
        const s = G.scores[i];
        if (s != null && i < upto) {
          s9 += s; const r = s - hc.par;
          const cls = s === 1 || r <= -2 ? 'b2' : r === -1 ? 'b1' : r === 1 ? 'o1' : r >= 2 ? 'o2' : '';
          h3 += '<td><span class="mk ' + cls + '">' + s + '</span></td>';
        } else h3 += '<td><span class="mk">·</span></td>';
      });
      pt += p9; st += s9; const last = i0 + 9 >= holes.length;
      html += h1 + '<th>' + (last ? 'TOT' : 'OUT') + '</th></tr>' + h2 + '<td>' + (last ? pt : p9) + '</td></tr>' + h3 + '<td class="tot">' + ((last ? st : s9) || '–') + '</td></tr>';
    }
    el.innerHTML = html;
  }

  function showCard() {
    showHUD(false);
    cardTable($('cardTable'), G.scores.length);
    let rel = 0; G.scores.forEach((s, i) => { rel += s - G.round.holes[i].par; });
    $('cardTitle').textContent = 'Thru ' + G.scores.length + ' · ' + relStr(rel);
    $('cardSub').textContent = roundTitle(G.def);
    const last = G.scores.length >= G.round.holes.length;
    $('cardNext').textContent = last ? 'Finish round' : 'Hole ' + holeNo(G.scores.length) + ' · Par ' + G.round.holes[G.scores.length].par;
    // career round: the leaderboard pops up after every hole of a tour round, the field through the same hole as you
    const cb = $('cardBoard'), ev = save.career.ev;
    if (G.def.kind === 'career' && !G.def.playoff && ev && ev.stop === G.def.stop && (ev.pars || CAR.STOPS[ev.stop].level === 'masters')) {
      const St = CAR.STOPS[ev.stop];
      cb.innerHTML = boardHTML(CAR.board(ev, G.scores, ev.r, G.scores.length), 5, true, St.rounds > 1 ? 'Round ' + (ev.r + 1) : 'Leaderboard', St.level === 'masters'); cb.hidden = false;
    } else cb.hidden = true;
    showScreen('scrCard');
  }
  $('cardNext').addEventListener('click', () => {
    Snd.play('tick');
    if (G.paused) { $('scrCard').hidden = true; $('scrPause').hidden = false; return; }
    if (G.scores.length >= G.round.holes.length) finishRound();
    else { hideScreens(); startHole(G.scores.length); }
  });

  function finishRound() {
    const def = G.def, R = G.round;
    const total = G.scores.reduce((a, b) => a + b, 0), rel = total - R.par;
    save.stats.rounds++;
    save.round = null;
    $('resBoard').hidden = true; $('resLetter').hidden = true; $('resRival').hidden = true; $('resAgain').hidden = false; G.resNext = null;   // review fix: no leftover career widgets
    if (def.kind === 'career') { careerRoundDone(); return; }   // career round
    const earn = [];
    let verdict = '', ok = true, stars = -1, newStarsN = 0;
    $('resNext').hidden = true;
    if (def.kind === 'tour') {
      const ev = E.EVENTS[def.idx], cut = R.par + ev.cutRel;
      const made = total <= cut;
      stars = made ? 1 + (total <= cut - 2 ? 1 : 0) + (total <= cut - 4 ? 1 : 0) : 0;
      const prev = save.events[def.idx] || { best: 999, stars: 0, passed: false };
      const newStars = Math.max(0, stars - prev.stars); newStarsN = newStars;
      // career round: the old six-hole tour pays nothing now (money comes from the career)
      // round 14: prize money by finish band against the cut (half on a replay that doesn't beat your best finish)
      const band = B.finishBand(total, cut, R.holes.length), prevBand = prev.best < 999 ? B.finishBand(prev.best, cut, R.holes.length) : null;
      const pz = B.prize(def.idx, band, prevBand);
      if (false && pz) { save.coins += pz; earn.push(['Prize · ' + B.FIN[band] + (prevBand != null && band <= prevBand ? ' (replay, half)' : ''), pz]); }
      save.events[def.idx] = { best: Math.min(prev.best, total), stars: Math.max(prev.stars, stars), passed: prev.passed || made };
      ok = made;
      verdict = made ? (nextEvent(def.idx) ? 'Made the cut. Event ' + evNo(nextEvent(def.idx)) + ' unlocked.' : realEv(def.idx) ? 'Made the cut.' : 'Made the cut. Tour complete.') : 'Missed the cut by ' + (total - cut) + '.';
      $('resNext').hidden = true; $('resAgain').hidden = true;   // career round: the old tour ends here
      $('resEvent').textContent = roundTitle(def) + ' · cut ' + relStr(ev.cutRel);
    } else if (def.kind === 'daily') {
      const prev = save.daily[def.date];

      save.daily[def.date] = { rel: prev ? Math.min(prev.rel, rel) : rel };
      verdict = prev && prev.rel < rel ? 'Today’s best is still ' + relStr(prev.rel) + '.' : 'Daily best: ' + relStr(save.daily[def.date].rel) + '.';
      $('resEvent').textContent = roundTitle(def);
    } else {
      verdict = rel <= 0 ? 'Solid round.' : 'Round complete.';
      $('resEvent').textContent = roundTitle(def);
    }
    // round 14: every finished round grows the swing speed a little (more for 18 holes and new stars); the next round uses it
    const gain = B.growSS(save.eq, R.holes.length, newStarsN);
    applyBag(save.eq);
    persist();
    $('resRel').textContent = relStr(rel);
    $('resK').innerHTML = 'Total <b>' + total + '</b><br>Par <b>' + R.par + '</b>';
    const vEl = $('resVerdict'); vEl.textContent = verdict; vEl.className = 'verdict ' + (ok ? 'ok' : 'no');
    $('resStars').innerHTML = stars >= 0 ? '★'.repeat(stars) + '<span class="off">' + '★'.repeat(3 - stars) + '</span>' : '';
    $('resStars').hidden = stars < 0;
    cardTable($('resTable'), G.scores.length);
    $('resEarn').innerHTML = earn.map((e) => '<div><span>' + e[0] + '</span><b>+' + money(e[1]) + '</b></div>').join('') + '<div><span>Wallet</span><b>' + money(save.coins) + '</b></div>' +
      (gain > 0 ? '<div><span>Your swing grew</span><b>driver ' + Math.round(yd() ? B.driverYd(save.eq.ss) : B.driverYd(save.eq.ss) / E.M2YD) + (yd() ? ' yd' : ' m') + '</b></div>' : '');   // career round: dollars, and no mph
    showHUD(false);
    showScreen('scrResults');
    Snd.play(ok ? 'fanfare' : 'sad');
    G.mode = 'card';
  }
  $('resNext').addEventListener('click', () => { if (G.resNext) { const f = G.resNext; G.resNext = null; f(); return; } if (G.def && G.def.kind === 'tour') beginRound(defFor('tour', nextEvent(G.def.idx))); });
  $('resAgain').addEventListener('click', () => {
    const d = G.def;
    if (d.kind === 'career') { startStop(G.resAgainStop != null ? G.resAgainStop : d.stop); return; }   // career round: a fresh run at the stop
    beginRound(d.kind === 'quick' ? (d.course != null && E.isReal(d.course) ? Object.assign(quickDef(d.course, d.nine), d.only && d.dev ? { only: d.only.slice(), dev: true } : {}) : defFor('quick')) : d.kind === 'daily' ? defFor('daily') : defFor('tour', d.idx));
  });
  $('resMenu').addEventListener('click', () => { G.round = null; goMenu(); });

  function beginRound(def) {
    Snd.init(); Snd.play('tick');
    if (!save.seenHow) { save.seenHow = true; persist(); G.pendingDef = def; showScreen('scrHow'); $('howGo').hidden = false; return; }
    startRound(def);
  }

  // menu buttons
  $('mContinue').addEventListener('click', () => { Snd.init(); if (save.round) startRound(save.round.def, save.round.scores); });
  $('mTour').addEventListener('click', () => { Snd.init(); Snd.play('tick'); TR.open = null; renderTour(); showScreen('scrTour'); });
  // round 14.1: settings (sound, units, landing guide) sit behind the menu's gear
  $('mSet').addEventListener('click', () => { Snd.init(); Snd.play('tick'); $('mSetBox').hidden = !$('mSetBox').hidden; });
  $('mSetClose').addEventListener('click', () => { Snd.play('tick'); $('mSetBox').hidden = true; });
  $('mQuick').addEventListener('click', () => { Snd.init(); Snd.play('tick'); renderCourses(); showScreen('scrCourses'); });   // career round: Quick Play
  $('mShop').addEventListener('click', () => { Snd.init(); Snd.play('tick'); SH.open = null; SH.from = null; renderShop(); showScreen('scrShop'); });
  $('mHow').addEventListener('click', () => { Snd.init(); $('howGo').hidden = true; G.howFrom = 'menu'; showScreen('scrHow'); });
  document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => { Snd.play('tick'); renderMenu(); showScreen('scrMenu'); }));
  $('howBack').addEventListener('click', () => {
    if (G.howFrom === 'pause') { G.howFrom = null; showScreen('scrPause'); return; }
    G.pendingDef = null; renderMenu(); showScreen('scrMenu');
  });
  $('howGo').addEventListener('click', () => { const d = G.pendingDef; G.pendingDef = null; if (d) startRound(d); });
  function toggleSetting(k) {
    if (k === 'sound') { save.settings.sound = !save.settings.sound; Snd.init(); Snd.setOn(save.settings.sound); if (G.hole) Snd.setWind(G.hole.wind.speed); }
    if (k === 'units') save.settings.units = yd() ? 'm' : 'yd';
    if (k === 'guide') save.settings.guide = !save.settings.guide;
    if (k === 'perf') { save.settings.perf = !save.settings.perf; setPerf(save.settings.perf); }
    if (k === 'crowd') { const o = ['full', 'light', 'off'], c = o.indexOf(save.settings.crowd); save.settings.crowd = o[(c + 1 + o.length) % o.length]; if (G.hole && world.group) { if (CR.far || save.settings.crowd !== 'off') crowdRebuild(); } }   // round 17
    if (k === 'scenery') { save.settings.scenery = save.settings.scenery === 'light' ? 'full' : 'light'; if (G.hole && world.group && G.hole.real) { sceneryDispose(); buildWorld(G.hole); paintNear(G.ball.x, G.ball.z); } }   // round 18
    if (k === 'flyover') save.settings.flyover = save.settings.flyover === false;
    if (k === 'gfx') { const c = GFX_ORDER.indexOf(save.settings.gfx || 'balanced'); save.settings.gfx = GFX_ORDER[(c + 1) % GFX_ORDER.length]; DPR = -1; SHARP.on = false; SHARP.off = false; SHARP.n = SHARP.slow = 0; resize(); }   // round 26: Graphics
    if (k === 'chatter') { const o = ['cam', 'bubbles', 'off'], c = Bub.mode(); save.settings.chatter = o[(o.indexOf(c) + 1) % 3]; if (save.settings.chatter === 'off') Bub.camEnd(); }   // round 17.2: Crowd cam / Bubbles / Off
    persist(); renderMenu(); renderPause(); updateHUD(true);
  }
  $('tSound').addEventListener('click', () => toggleSetting('sound'));
  $('tUnits').addEventListener('click', () => toggleSetting('units'));
  $('tGuide').addEventListener('click', () => toggleSetting('guide'));
  $('tLog').addEventListener('click', () => { Snd.init(); Snd.play('tick'); sendShotLog(); });   // round 15
  updateLogCount();
  /* =================== round 23: Developer mode ===================
     The switch (menu gear > Developer mode) asks once, flips DEV_KEY and reloads, so the game boots on the test save (on) or the
     real save (off). Turning it on also copies the real save's settings (sound, units, camera...) into the test save; that is the
     only thing ever read across, and nothing is ever written to the real save while it's on. The test tools show only while on. */
  const DEV_SS = [[75, 'Kids'], [90, 'Junior'], [105, 'Adult'], [115, 'Tour']];
  function devSSLabel() { const ss = save.eq ? save.eq.ss : 75, d = B.driverYd(ss), m = DEV_SS.find((o) => Math.abs(o[0] - ss) < 0.5);
    return (m ? m[1] : Math.round(ss) + ' mph') + ' · driver ' + (yd() ? Math.round(d) + ' yd' : Math.round(d / E.M2YD) + ' m'); }
  const devCourses = () => CS.map((St) => St.course).filter((k, j, a) => a.indexOf(k) === j && courseIdx(k) >= 0);
  function devHoles(ci) { const C = E.COURSES[ci]; return C && C.par === 27 ? 9 : 18; }
  function devFillHoles() { const ci = +$('dvCourse').value, n = devHoles(ci), sel = $('dvHole'), was = +sel.value || 1; sel.innerHTML = '';
    for (let i = 1; i <= n; i++) { const o = document.createElement('option'); o.value = i; o.textContent = 'Hole ' + i; sel.appendChild(o); }
    sel.value = String(Math.min(was, n)); }
  function renderDev() {
    $('tDevV').textContent = DEV ? 'On' : 'Off'; $('tDev').classList.toggle('on', DEV);
    try { markCounts(); renderName(); } catch (e) { /* round 24: not set up yet at load */ }
    $('devBox').hidden = !DEV; $('devBadge').hidden = !DEV; delete hudLast['devBadge.hidden'];
    if (!DEV) return;
    $('tDevSSV').textContent = devSSLabel();
    const cs = $('dvCourse');
    if (!cs.options.length) { for (const k of devCourses()) { const ci = courseIdx(k), o = document.createElement('option'); o.value = ci; o.textContent = E.COURSES[ci].name; cs.appendChild(o); } devFillHoles(); }
  }
  if (DEV) { const v = $('verLabel'); if (v && !/DEV/.test(v.textContent)) v.textContent += ' · DEV'; $('devBadge').hidden = false; }
  $('tDev').addEventListener('click', () => {
    Snd.init(); Snd.play('tick');
    const msg = DEV ? 'Turn off Developer mode? The game restarts on your real career, exactly as you left it.'
      : 'Turn on Developer mode? The game restarts on a separate test save with every course open, $1,000,000 and every ball. Your real career is put away and not changed.';
    if (!confirm(msg)) return;
    try {
      if (DEV) localStorage.removeItem(DEV_KEY);
      else {
        localStorage.setItem(DEV_KEY, '1');
        try { const rs = localStorage.getItem(REAL_KEY), ds = localStorage.getItem(DEV_SAVE);   // settings follow you into the test save
          if (rs && ds) { const r = JSON.parse(rs), d = JSON.parse(ds); if (r && d && r.settings) { d.settings = r.settings; localStorage.setItem(DEV_SAVE, JSON.stringify(d)); } }
        } catch (e) { try { localStorage.removeItem(DEV_SAVE); } catch (e2) { /* ignore */ } }   // a broken save: the test save starts over as a fresh copy
      }
    } catch (e) { alert('This browser won’t let the game save, so Developer mode can’t switch.'); return; }
    location.reload();
  });
  $('tDevSS').addEventListener('click', () => {
    Snd.play('tick'); if (!DEV || !save.eq) return;
    const ss = save.eq.ss, k = DEV_SS.findIndex((o) => Math.abs(o[0] - ss) < 0.5), up = DEV_SS.findIndex((o) => o[0] > ss);
    const nx = DEV_SS[k >= 0 ? (k + 1) % DEV_SS.length : up >= 0 ? up : 0];
    save.eq.ss = nx[0]; if (save.round && save.round.eq && save.round.eq.inv) save.round.eq.ss = nx[0];   // a saved test round plays at the new speed too
    persist(); applyBag(playEq()); renderMenu();
  });
  $('dvCourse').addEventListener('change', () => devFillHoles());
  $('dvGo').addEventListener('click', () => {
    if (!DEV) return;
    const ci = +$('dvCourse').value, h = (+$('dvHole').value || 1) - 1, n = devHoles(ci), def = quickDef(ci, null);
    if (h > 0) def.only = Array.from({ length: n - h }, (_, i) => h + i);   // from this hole to the last, each keeping its own number
    def.dev = true;
    if (save.round && !confirm('You have a round in progress on the test save. Start this one instead?')) return;
    $('mSetBox').hidden = true; beginRound(def);
  });
  $('tDevReset').addEventListener('click', () => {
    Snd.play('tick'); if (!DEV) return;
    if (!confirm('Start the test save over? It becomes a fresh copy of your real career, with everything opened again. Your real career isn’t touched.')) return;
    try { localStorage.removeItem(DEV_SAVE); } catch (e) { /* ignore */ }
    location.reload();
  });
  /* ---- round 24: your name in Settings (first and last; the caddie's bib shows the last) ---- */
  const nameBoxI = (() => { const b = $('nameBox'), sv = $('nameSave'), I = nameInputs(document.createElement('div')); b.insertBefore(I.l, sv); b.insertBefore(I.f, I.l); return I; })();
  function renderName() { const c = save.career; $('tNameV').textContent = c && c.name ? c.name : 'Not set'; }
  $('tName').addEventListener('click', () => {
    Snd.play('tick'); const c = save.career; if (!c) return;
    const b = $('nameBox'), open = b.hidden; b.hidden = !open;
    if (open) { nameBoxI.f.value = nameFirst(c); nameBoxI.l.value = nameLast(c); }
  });
  $('nameSave').addEventListener('click', () => {
    const c = save.career; if (!c) return;
    if (!nameSet(c, nameBoxI)) return;
    Snd.play('tick'); $('nameBox').hidden = true; renderName(); showToast('SAVED', c.name, 1200);
  });

  /* ---- round 24: Mark it (Developer mode). A red MARK button in any round stops the game where it is; you tap the spot and
     type (or dictate) a note. Each note keeps the course, hole, the spot (hole and map metres, yards to the pin and from the
     tee, the ground there), the camera, and a picture of the screen with the spot ringed. The notes live outside both saves
     (gstick-marks-v1 for the words, IndexedDB gstick-marks for the pictures), so turning Developer mode off or resetting the
     test save never loses them; Settings > Mark it notes shows, sends (share sheet or clipboard) and deletes them ---- */
  const MARK_KEY = 'gstick-marks-v1', MARK_MAX = 200, MK = { on: false, was: null, hit: null, shot: null, tap: null };
  const markList = () => { try { const v = JSON.parse(localStorage.getItem(MARK_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const markPut = (L) => { try { localStorage.setItem(MARK_KEY, JSON.stringify(L)); return true; } catch (e) { return false; } };
  // the pictures: IndexedDB (big; localStorage is shared with the saves and stays small). Any failure just loses the picture
  let mkDB = null;
  function mkIDB() {
    if (mkDB) return mkDB;
    mkDB = new Promise((res) => {
      setTimeout(() => res(null), 3000);   // review fix: some iOS builds never answer the open
      try { const r = indexedDB.open('gstick-marks', 1); r.onupgradeneeded = () => r.result.createObjectStore('pics'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); }
    });
    return mkDB;
  }
  function mkPic(op, id, val) {
    return mkIDB().then((db) => new Promise((res) => {
      if (!db) return res(null);
      try {
        const tx = db.transaction('pics', op === 'get' ? 'readonly' : 'readwrite'), st = tx.objectStore('pics');
        const q = op === 'get' ? st.get(id) : op === 'put' ? st.put(val, id) : op === 'clear' ? st.clear() : st.delete(id);
        q.onsuccess = () => res(op === 'get' ? q.result || null : true); q.onerror = () => res(null);
      } catch (e) { res(null); }
    }));
  }
  const mkUnit = () => (yd() ? 'yd' : 'm'), mkLen = (m) => Math.round(yd() ? m * 1.09361 : m);
  const r2 = (v) => Math.round(v * 100) / 100;
  // the screen as it is now: the 3D view drawn again this instant (the buffer isn't kept), then the overlay canvas on top
  function markGrab() {
    try {
      sky.position.copy(camera.position); cullFrame(); renderer.render(scene, camera);
      const k = Math.min(1, 900 / Math.max(VW, VH)), w = Math.round(VW * k), h = Math.round(VH * k), c = document.createElement('canvas');
      c.width = w; c.height = h; const g = c.getContext('2d');
      g.drawImage(glc, 0, 0, w, h); g.drawImage(fxc, 0, 0, w, h);
      return c;
    } catch (e) { return null; }
  }
  // where a tap lands: the ray from the camera through the tap, marched over the ground (then halved down to 2 cm)
  function markPick(px, py) {
    const h = G.hole; if (!h) return null;
    const v = new V3((px / VW) * 2 - 1, -(py / VH) * 2 + 1, 0.5).unproject(camera), o = camera.position, d = v.sub(o).normalize();
    const gy = (x, z) => { const y = h.height(x, z); return isFinite(y) ? y : -1e9; };
    let t0 = 0, t = 0.25;
    while (t < 4000) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y <= gy(x, z)) { for (let i = 0; i < 30 && t - t0 > 0.02; i++) { const m = (t0 + t) / 2; if (o.y + d.y * m <= gy(o.x + d.x * m, o.z + d.z * m)) t = m; else t0 = m; } break; }
      t0 = t; t += Math.max(0.25, t * 0.012);
    }
    if (t >= 4000) return { sky: true, dir: [r2(d.x), r2(d.y), r2(d.z)] };
    const x = o.x + d.x * t, z = o.z + d.z * t;
    return { x, y: gy(x, z), z, dist: t };
  }
  // what the spot is: hole and map metres, yards to the pin / from the tee / off the tee-to-pin line, the ground, a tree there
  function markSpot(p) {
    const h = G.hole; if (!p || p.sky) return p ? { sky: true, dir: p.dir } : null;
    const pin = h.pin, L = Math.hypot(pin.x, pin.z) || 1, ux = pin.x / L, uz = pin.z / L, side = p.x * uz - p.z * ux;
    const o = { x: r2(p.x), y: r2(p.y), z: r2(p.z), toPin: r2(Math.hypot(p.x - pin.x, p.z - pin.z)), fromTee: r2(Math.hypot(p.x, p.z)), along: r2(p.x * ux + p.z * uz), side: r2(side), camDist: r2(p.dist) };
    try { const sf = h.surface(p.x, p.z); o.ground = E.SURF_NAMES ? E.SURF_NAMES[sf] : sf; } catch (e) { /* ignore */ }
    try { if (h.real && h.real.toMap) { const m = h.real.toMap(p.x, p.z); o.map = [r2(m[0]), r2(m[1])]; } } catch (e) { /* ignore */ }
    let tb = null, td = 8; for (const tr of h.trees || []) { const dd = Math.hypot(tr.x - p.x, tr.z - p.z); if (dd < td) { td = dd; tb = tr; } }
    if (tb) o.tree = { d: r2(td), kit: tb.kit || tb.kind || tb.type || null };
    return o;
  }
  function markWhereTxt(s) {
    if (!s) return '';
    if (s.sky) return 'the sky or far off the course';
    const U = mkUnit(), sd = Math.abs(s.side) < 1 ? 'on the line' : mkLen(Math.abs(s.side)) + ' ' + U + (s.side > 0 ? ' left' : ' right');
    return mkLen(s.toPin) + ' ' + U + ' to the pin · ' + mkLen(s.fromTee) + ' ' + U + ' from the tee · ' + sd + (s.ground ? ' · ' + String(s.ground).toLowerCase() : '');
  }
  const markCanOpen = () => DEV && !!G.round && !!G.hole && !MK.on && !G.paused && G.mode !== 'menu' && G.mode !== 'card' && $('scrResults').hidden && $('scrCard').hidden && !menuCovers();
  function markVis() { hudSet('btnMark', 'hidden', !markCanOpen()); hudSet('devBadge', 'hidden', !DEV || !$('hudTop').hidden || !$('markLayer').hidden); }   // the tag sat on the hole card: in play the red MARK button says Developer mode
  function markOpen() {
    if (!markCanOpen()) return;
    Snd.play('tick');
    MK.shot = markGrab();   // before anything changes on screen
    MK.on = true; MK.was = { hud: hudOn }; MK.hit = null; MK.tap = null; MK.tapR = null;
    G.paused = true; G.swing = null; G.press = null; G.aimDrag = null; if (G.mode === 'swing') G.mode = 'aim';
    MK.mode = G.mode;
    showHUD(false); $('btnMark').hidden = true; hudLast['btnMark.hidden'] = true;
    $('markDot').hidden = true; $('markSheet').hidden = true; $('markHint').hidden = false; $('markNote').value = '';
    $('markWhere').textContent = roundTitle(G.def) + ' · hole ' + holeNo(G.holeIdx);
    $('markLayer').hidden = false;
  }
  function markClose() {
    MK.on = false; MK.shot = null; $('markLayer').hidden = true; $('markNote').blur();
    G.paused = false; showHUD(MK.was ? MK.was.hud : true); if (hudOn) updateHUD(true);   // the frame clock kept running while marking
  }
  function markTap(px, py) {
    MK.tap = [px, py]; MK.tapR = [r2(px / VW), r2(py / VH)]; MK.hit = markSpot(markPick(px, py));
    const dot = $('markDot'); dot.style.left = px + 'px'; dot.style.top = py + 'px'; dot.hidden = false;
    $('markHint').hidden = true; $('markSheet').hidden = false;
    const h = G.hole;
    $('markTitle').textContent = E.COURSES[h.course].name + ' · Hole ' + holeNo(G.holeIdx) + ' · par ' + h.par;
    $('markInfo').textContent = markWhereTxt(MK.hit);
    // the sheet sits at the top; a spot under it moves the sheet to the bottom
    const sh = $('markSheet'); sh.style.top = ''; sh.style.bottom = '';
    if (py < VH * 0.42) { sh.style.top = 'auto'; sh.style.bottom = 'calc(env(safe-area-inset-bottom, 0px) + 14px)'; }
    try { $('markNote').focus(); } catch (e) { /* ignore */ }   // inside the tap, so iOS brings the keyboard up
  }
  // the picture kept with the note: the screen, the spot ringed, as a JPEG
  function markPicData() {
    const c = MK.shot; if (!c) return null;
    try {
      if (MK.tap) {
        const g = c.getContext('2d'), k = c.width / VW, x = MK.tap[0] * k, y = MK.tap[1] * k, r = Math.max(9, 16 * k);
        g.lineWidth = Math.max(2.5, 4 * k); g.strokeStyle = '#F3ECD8'; g.beginPath(); g.arc(x, y, r + 2, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = '#B94529'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#B94529'; g.beginPath(); g.arc(x, y, Math.max(2, 3 * k), 0, Math.PI * 2); g.fill();
      }
      return c.toDataURL('image/jpeg', 0.78);
    } catch (e) { return null; }
  }
  function markSave() {
    const note = ($('markNote').value || '').trim();
    if (!note) { $('markNote').focus(); showToast('YOUR NOTE', 'Say what’s off or what should change', 1400); return; }
    const L = markList(); if (L.length >= MARK_MAX) { showToast('NOTES FULL', 'Send and delete some notes first', 2200); return; }
    const h = G.hole, now = new Date(), id = 'm' + now.getTime().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    const cd = new V3(); camera.getWorldDirection(cd);
    const rec = {
      id, at: now.toISOString(), build: ($('verLabel') || {}).textContent || '', note,
      course: h.courseKey || (E.COURSES[h.course] || {}).key, courseName: (E.COURSES[h.course] || {}).name, hole: holeNo(G.holeIdx), par: h.par, len: r2(h.len || Math.hypot(h.pin.x, h.pin.z)),
      round: roundTitle(G.def), mode: MK.mode, shot: (G.strokes || 0) + 1,
      spot: MK.hit, tap: MK.tapR || null,
      cam: { pos: [r2(camera.position.x), r2(camera.position.y), r2(camera.position.z)], dir: [r2(cd.x), r2(cd.y), r2(cd.z)], fov: r2(camera.fov), preset: save.settings.cam || null },
      ball: G.ball ? [r2(G.ball.x), r2(G.ball.y), r2(G.ball.z)] : null, pin: [r2(h.pin.x), r2(h.pin.y), r2(h.pin.z)],
      screen: [VW, VH], pic: false,
    };
    const pic = markPicData(); rec.pic = !!pic;   // set now (the list shows it at once); taken off if the picture can't be kept
    L.push(rec);
    if (!markPut(L)) { showToast('NOT SAVED', 'This browser’s storage is full', 2200); return; }
    if (pic) mkPic('put', id, pic).then((ok) => { if (!ok) { const L2 = markList(), r = L2.find((q) => q.id === id); if (r) { r.pic = false; markPut(L2); } } });
    Snd.play('tick'); markClose(); showToast('MARKED', L.length + (L.length === 1 ? ' note' : ' notes') + ' · Settings > Mark it notes', 1700);
  }
  $('btnMark').addEventListener('click', (e) => { e.stopPropagation(); markOpen(); });
  $('btnMark').addEventListener('pointerdown', (e) => e.stopPropagation());
  $('markLayer').addEventListener('click', (e) => {   // review fix: a click (not pointerdown), so no follow-on click lands on the sheet
    if (!MK.on || e.target.closest('.mk-sheet') || e.target.closest('.mk-hint')) return;
    const r = app.getBoundingClientRect(); markTap(e.clientX - r.left, e.clientY - r.top);
  });
  $('markCancel0').addEventListener('click', () => { Snd.play('tick'); markClose(); });
  $('markCancel').addEventListener('click', () => { Snd.play('tick'); markClose(); });
  $('markRetap').addEventListener('click', () => { Snd.play('tick'); $('markNote').blur(); $('markSheet').hidden = true; $('markDot').hidden = true; $('markHint').hidden = false; });
  $('markSave').addEventListener('click', markSave);

  // the list: Settings > Mark it notes (menu) or Pause > Mark it notes (in a round)
  let mkFrom = 'menu';
  function markLine(r, i) {
    const U = mkUnit(), s = r.spot, d = new Date(r.at);
    const when = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ', ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    let t = '#' + (i + 1) + ' · ' + when + ' · ' + (r.courseName || r.course) + ' · Hole ' + r.hole + ' (par ' + r.par + ', ' + mkLen(r.len) + ' ' + U + ')' + ' · ' + r.mode + ', shot ' + r.shot + '\n';
    t += 'Note: ' + r.note + '\n';
    if (s && !s.sky) t += 'Spot: ' + markWhereTxt(s) + (s.tree ? ' · a tree ' + mkLen(s.tree.d) + ' ' + U + ' away' : '') + ' · hole x ' + s.x + ' z ' + s.z + ' y ' + s.y + (s.map ? ' · map e ' + s.map[0] + ' n ' + s.map[1] : '') + '\n';
    else if (s && s.sky) t += 'Spot: sky or far off the course (camera ray ' + s.dir.join(', ') + ')\n';
    t += 'Camera: at ' + r.cam.pos.join(', ') + ' looking ' + r.cam.dir.join(', ') + ' · fov ' + r.cam.fov + (r.ball ? ' · ball at ' + r.ball.join(', ') : '') + ' · ' + r.build + '\n';
    return t;
  }
  function markText(L) {
    return 'G$tick Golf · Mark it notes (' + L.length + ')\n\n' + L.map(markLine).join('\n') + '\nMARKS-JSON ' + JSON.stringify(L.map((r) => Object.assign({}, r, { pic: undefined })));
  }
  // review fix: Safari only opens the share sheet straight from a tap, so the files are made when the list opens (MKF)
  const MKF = { files: null, n: -1 };
  function dataFile(u, name) { const b = atob(u.split(',')[1]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new File([a], name, { type: 'image/jpeg' }); }
  function markFiles(L) {
    MKF.files = null; const n = L.length; MKF.n = n;
    Promise.all(L.map((r) => (r.pic ? mkPic('get', r.id) : Promise.resolve(null)))).then((P) => {
      if (MKF.n !== n) return;
      const F = []; P.forEach((u, i) => { if (u) try { F.push(dataFile(u, 'mark-' + (i + 1) + '-' + String(L[i].course || 'hole') + '-h' + L[i].hole + '.jpg')); } catch (e) { /* ignore */ } });
      MKF.files = F;
    });
  }
  function renderMarks() {
    const L = markList(), box = $('mkList'); box.innerHTML = ''; markFiles(L);
    $('mkCount').textContent = L.length; $('mkClear').hidden = !L.length; $('mkShare').disabled = !L.length; $('mkCopy').disabled = !L.length;
    if (!L.length) { box.appendChild(elx('div', 'mk-empty', 'No notes yet. In any round in Developer mode, tap the red MARK button, tap the spot and say what’s off.')); return; }
    L.slice().reverse().forEach((r) => {
      const i = L.indexOf(r), it = elx('div', 'mk-item'), img = elx(r.pic ? 'img' : 'div', r.pic ? '' : 'mk-noimg'); img.alt = '';
      if (r.pic) mkPic('get', r.id).then((u) => { if (u) img.src = u; });
      const tx = elx('div', 'mk-tx'), s = r.spot;
      tx.appendChild(elx('div', 'mk-h', esc('#' + (i + 1) + ' · ' + (r.courseName || r.course) + ' · Hole ' + r.hole)));
      tx.appendChild(elx('div', 'mk-n', esc(r.note)));
      tx.appendChild(elx('div', 'mk-d', esc(s && !s.sky ? markWhereTxt(s) : 'Off the course or the sky') + ' · ' + esc(r.mode)));
      const del = elx('button', 'mk-del', 'Delete');
      del.onclick = () => { if (!confirm('Delete note #' + (i + 1) + '?')) return; const L2 = markList().filter((q) => q.id !== r.id); markPut(L2); mkPic('del', r.id); Snd.play('tick'); renderMarks(); markCounts(); };
      tx.appendChild(del); it.appendChild(img); it.appendChild(tx); box.appendChild(it);
    });
  }
  function markCounts() { const n = markList().length; $('tMarksV').textContent = n; $('pMarksV').textContent = n; $('pMarks').hidden = !DEV; }
  function openMarks(from) { mkFrom = from; Snd.play('tick'); renderMarks(); showScreen('scrMarks'); }
  $('tMarks').addEventListener('click', () => { if (DEV) openMarks('menu'); });
  $('pMarks').addEventListener('click', () => { if (DEV) openMarks('pause'); });
  $('mkBack').addEventListener('click', () => {
    Snd.play('tick');
    if (mkFrom === 'pause' && G.round && G.paused) { renderPause(); showScreen('scrPause'); }
    else { renderMenu(); showScreen('scrMenu'); $('mSetBox').hidden = false; renderDev(); }
  });
  function mkCopyText(t) {
    const ok = () => showToast('COPIED', 'Paste them into the chat', 1600);
    const old = () => { try { const a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); a.setSelectionRange(0, t.length); const r = document.execCommand('copy'); a.remove(); if (r) ok(); else showToast('COULDN’T COPY', 'Try Send notes instead', 1800); } catch (e) { showToast('COULDN’T COPY', 'Try Send notes instead', 1800); } };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, old); else old();
  }
  $('mkCopy').addEventListener('click', () => { const L = markList(); if (L.length) mkCopyText(markText(L)); });
  $('mkShare').addEventListener('click', () => {
    const L = markList(); if (!L.length) return;
    const text = markText(L), T = 'G$tick Golf notes';
    if (!navigator.share) { mkCopyText(text); return; }
    let d = { title: T, text };
    if (MKF.files && MKF.files.length && navigator.canShare) {
      const tf = new File([text], 'mark-it-notes.txt', { type: 'text/plain' }), F = [tf].concat(MKF.files);
      if (navigator.canShare({ title: T, text, files: F })) d = { title: T, text, files: F };
      else if (navigator.canShare({ files: F })) d = { title: T, files: F };
    }
    navigator.share(d).catch((e) => { if (e && e.name === 'AbortError') return; mkCopyText(text); });
  });
  $('mkClear').addEventListener('click', () => {
    if (!confirm('Delete all ' + markList().length + ' notes? Send them first if you haven’t.')) return;
    markPut([]); mkPic('clear'); Snd.play('tick'); renderMarks(); markCounts();
  });
  markCounts(); renderName();
  $('pSound').addEventListener('click', () => toggleSetting('sound'));
  $('pGuide').addEventListener('click', () => toggleSetting('guide'));
  $('pPerf').addEventListener('click', () => toggleSetting('perf'));
  $('pCrowd').addEventListener('click', () => toggleSetting('crowd'));   // round 17
  $('pChat').addEventListener('click', () => toggleSetting('chatter'));
  $('pScen').addEventListener('click', () => toggleSetting('scenery'));   // round 18
  $('pFly').addEventListener('click', () => toggleSetting('flyover'));
  for (const id of ['pGfx', 'tGfx']) { const b = $(id); if (b) b.addEventListener('click', () => { Snd.play('tick'); toggleSetting('gfx'); }); }   // round 26

  // pause
  let quitArm = false;
  function renderPause() {
    $('pSoundV').textContent = save.settings.sound ? 'On' : 'Off';
    $('pGuideV').textContent = save.settings.guide ? 'On' : 'Off';
    $('pPerfV').textContent = save.settings.perf ? 'On' : 'Off';
    $('pCrowdV').textContent = { full: 'Full', light: 'Light', off: 'Off' }[save.settings.crowd] || 'Full';   // round 17
    $('pChatV').textContent = { cam: 'Crowd cam', bubbles: 'Bubbles', off: 'Off' }[Bub.mode()];
    $('pScenV').textContent = save.settings.scenery === 'light' ? 'Light' : 'Full'; $('pFlyV').textContent = save.settings.flyover === false ? 'Off' : 'On';   // round 18
    $('pGfxV').textContent = gfxLabel();   // round 26
    sizeInfoDirty();
    try { markCounts(); } catch (e) { /* round 24 */ }
  }
  function pause() {
    if (!G.round) return;
    G.paused = true; G.swing = null; G.press = null; G.aimDrag = null; if (G.mode === 'swing') G.mode = 'aim';
    quitArm = false; $('pQuit').textContent = 'Quit round';
    $('pauseSub').textContent = roundTitle(G.def) + ' · Hole ' + holeNo(G.holeIdx);
    rangePause();   // career round: the driving range has no hole or scorecard
    renderPause(); showHUD(false); showScreen('scrPause');
  }
  function resume() { G.paused = false; hideScreens(); showHUD(true); updateHUD(true); last = performance.now(); }
  $('pResume').addEventListener('click', resume);
  $('pCard').addEventListener('click', () => {
    cardTable($('cardTable'), G.scores.length);
    let rel = 0; G.scores.forEach((s, i) => { rel += s - G.round.holes[i].par; });
    $('cardTitle').textContent = 'Thru ' + G.scores.length + ' · ' + relStr(rel);
    $('cardSub').textContent = roundTitle(G.def);
    $('cardNext').textContent = 'Back';
    showScreen('scrCard');
  });
  $('pHow').addEventListener('click', () => { G.howFrom = 'pause'; $('howGo').hidden = true; showScreen('scrHow'); });
  $('pQuit').addEventListener('click', () => {
    if (!quitArm) { quitArm = true; $('pQuit').textContent = isRange() ? 'Tap again to leave the range' : 'Tap again to quit · progress is saved'; return; }
    G.round = null; G.paused = false; goMenu();
  });

  /* =================== boot =================== */
  // the brand face (Fraunces italic 900, axes pinned in the font request) is loaded before the first HUD or canvas draw that
  // uses it; if it cannot load (offline), the game starts after FEEL.fontWait s with the Georgia fallback
  // (G.brandFont: a Fraunces face actually loaded; fonts.check alone is also true when no Fraunces face was declared at all)
  const brandFont = document.fonts && document.fonts.load
    ? Promise.race([document.fonts.load('italic 900 24px Fraunces').then((f) => f.length > 0, () => false), new Promise((r) => setTimeout(() => r(false), FEEL.fontWait * 1000))])
    : Promise.resolve(false);
  function start() { brandFont.then((ok) => { G.brandFont = !!ok; startNow(); }); }
  function startNow() {
    $('loading').hidden = true;
    setPerf(!!save.settings.perf);
    for (let i = 0; i < E.CLUBS.length; i++) if (!clubModels[i]) clubModels[i] = buildClubModel(i);
    goMenu();
    setTimeout(() => Snd.crowdSynth(), 1500);   // round 17: the crowd's sounds, made in small jobs while the menu is up
    if (migrateNote) showNotice(migrateNote);   // round 14: once, after the move from upgrades to clubs
    requestAnimationFrame((t) => { last = t; frame(t); });
  }
  try {
    const hot = window.claude && window.claude.hot;
    if (hot && hot.snapshot) hot.snapshot(() => ({ v: 1 }));
    if (hot && hot.ready) hot.ready(() => start()); else start();
  } catch (e) { start(); }

  // debug hook for automated checks
  // round 15: a picture of one club, built the way its slot draws it, for checking the looks (debug only; test/clubsheet15.js).
  // spec { item, slot, shaft, flex, build }, view 'address' (from the golfer's eyes), 'face' or 'toe'; returns a PNG data URL
  let shotR = null;
  // round 16.3: ink = an outline in the menu's dark ink, px wide, drawn round the club (0 or none: the plain render)
  function clubShot(spec, view, size, ink) {
    size = size || 360;
    if (!shotR) { shotR = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }); shotR.setPixelRatio(1); }
    shotR.setSize(size, size, false);
    const i = B.SLOTS.indexOf(spec.slot), c = E.CLUBS[i], keep = { item: c.item, vis: c.vis };
    const h = B.HEAD[spec.item];
    const fx = B.clubFx(Object.assign({ uid: 'x', item: spec.item, slot: spec.slot, shaft: spec.shaft || h.shafts[0], flex: spec.flex || 'S' }, spec.build || {}), save.eq.ss);
    c.item = spec.item; c.vis = fx.vis;
    let m; try { m = buildClubModel(i); } finally { c.item = keep.item; c.vis = keep.vis; }
    const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xeaf6ff, 0x7f8a76, 0.42));
    const dl = new THREE.DirectionalLight(0xfff1da, 0.5); sc.add(dl); sc.add(m.grp); m.grp.updateMatrixWorld(true);
    const head = view === 'grip' ? m.grp.children[2] : m.flex.tip.children[0], bb = new THREE.Box3().setFromObject(head), ctr = bb.getCenter(new V3()), ext = bb.getSize(new V3()).length();
    const th = m.sp.th * D2R, up = new V3(0, Math.sin(th), Math.cos(th)), heel = new V3(0, Math.cos(th), -Math.sin(th)), face = new V3(1, 0, 0);
    const dir = view === 'grip' ? new V3(0, 0, 1).addScaledVector(face, 0.4) : view === 'back' ? face.clone().negate().addScaledVector(up, 0.2).addScaledVector(heel, -0.45) : view === 'face' ? face.clone().multiplyScalar(1).addScaledVector(up, 0.25) : view === 'toe' ? heel.clone().negate().addScaledVector(face, 0.5).addScaledVector(up, 0.35)
      : up.clone().multiplyScalar(1).addScaledVector(heel, 0.55).addScaledVector(face, -0.35);
    dir.normalize();
    const camS = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
    camS.position.copy(ctr).addScaledVector(dir, ext * (view === 'grip' ? 1.15 : m.sp.type === 'iron' ? 1.35 : 2.1)); camS.up.copy(view === 'grip' ? new V3(0, 1, 0) : view === 'face' || view === 'toe' || view === 'back' ? up : face); camS.lookAt(ctr);
    dl.position.copy(ctr).addScaledVector(dir, 1).addScaledVector(up, 1.2);
    shotR.setClearColor(0x000000, 0); shotR.render(sc, camS);
    let url;
    if (ink > 0) {
      const c2 = document.createElement('canvas'); c2.width = c2.height = size; const g = c2.getContext('2d'), src = shotR.domElement;
      for (let a = 0; a < 16; a++) { const t = a / 16 * 6.2832; g.drawImage(src, Math.cos(t) * ink, Math.sin(t) * ink); }
      g.globalCompositeOperation = 'source-in'; g.fillStyle = '#13221a'; g.fillRect(0, 0, size, size);
      g.globalCompositeOperation = 'source-over'; g.drawImage(src, 0, 0);
      url = c2.toDataURL('image/png');
    } else url = shotR.domElement.toDataURL('image/png');
    m.grp.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    return url;
  }
  // round 19: material names, for the perf rig's per-layer costs (names change nothing drawn)
  { const M = { matBall, matShadow, matRing, matFlag, matPole, matFerrule, matTrace, matBeam, matTerrain, matGreen, matBack, matPeak, matFar, matInst, matLeaf, matPine, matShrub, matPalm, matWood, matGrid, matCupWall, matCupBottom, matCupMask, matDivot, matWater, matBackTree, matStruct, matNet, matRoad, matEstate, matFarLand, matFarTree, matGoose, matCloud, matDivotV, matCrater, matMark, matScuff, matLie, matClub, matPatronFar, matPatronNear, matRope, skyMat }; for (const k in M) if (M[k] && !M[k].name) M[k].name = k; }
  window.__tempo = { CAR, startStop, careerRoundDone, renderTour, renderStop, renderCourses, renderTrophies, showLetter, showJacket, boardHTML, payBonus, finishHole, quickDef, careerDef, TR, holeNo,   // career round
    startRange, rangeSession: () => RNG, rangeDone, rangeSheet, rangeTargets: () => RNG.targets,   // career round: the driving range
    puttPlays, puttReadWords, ballBlur, updateHUD, clubShot, brandFont: () => G.brandFont, G, E, startRound, startHole, defFor, takeShot, save: () => save, cam, CV, stepClub, clubCommit, setupClub, PERF, setPerf, tick: testTick, renderer, FEEL, PV,
    state: () => ({ holeOut: G.sinkS ? { t: G.sinkS.t, x: G.sinkS.x, y: G.sinkS.y, z: G.sinkS.z, still: G.sinkS.still, hits: G.sinkS.hits.slice(), rattles: G.sinkS.rattles } : null, timeScale: 1, tau: CV.tau, Test: CV.Test, Traw: CV.Traw, alpha: CV.alpha, alphaT: CV.alphaT, bend: CV.bend, flagScale: world.flag ? world.flag.scale.x : null, pinMarker: G.pinMarker, ballScale: G.ballScale, mode: G.mode, phase: CV.phase, a: CV.a, b: CV.b, v: CV.v,
      rev: !!(G.swing && G.swing.rev), u: G.swing ? G.swing.u : null, tRev: G.swing ? G.swing.tRev : null, whoosh: Snd.whoosh(),
      touchDt: G.swing ? G.swing.touchDt : null, ipAlpha: G.ipAlpha, ballDrawn: { x: G.bd.x, y: G.bd.y, z: G.bd.z },
      phi: G.phi, beta: G.beta, ballVis: G.ballVis || 0, fanA: G.fanA || 0, flexG: CV.flexG, flexTau: CV.flexTau, addr: G.club != null ? addrFor(G.club) : null,
      camSpring: { omega: cam.k * FEEL.cam.kToOmega, vel: cam.vel.toArray(), lookVel: cam.lvel.toArray(), orbit: G.camOrbit ? G.camOrbit.t : null } }), Snd, greenTint, camera, ADDR, PALETTE, clubModels, snap: camHardSet, lieDecal, lieMesh, showToast, showBanner, showCard, CALLOUTS, callout, calloutLast: () => calloutLast, finishRound, world, nextShot, pathMap, ballMesh,
    addrFor, swingLen, hVis, visOff, paceDt, PACE, paceNote, flickBias, flickTan, ballScreen, sizeInfo, size: () => ({ VW, VH, DPR }),
    // round 6: the gesture decision, look mode, camera preset, putt curve, flight strip and label
    gesture: () => G.gesture, pressDecide, look: () => (G.look ? { phase: G.look.phase, t: G.look.t, px: G.look.px, pz: G.look.pz, zoom: G.look.zoom } : null), lookLast: () => G.lookLast || null,
    lookMarker: () => G.lookMarker || null, toggleLook, toggleMap, cycleCam, camPreset, addrHorizonY, addrBallK, chevronAt, puttRoll, puttPull, fmtFt,
    CULL, cullFrame,   // round 19
    CUT, CUTSC, CUT_PRO, CUT_YOU, CUT_CADDIE, cutFigure, cutCast, cutStep, cutEnd, cutTap, cutSkip, cutscene, introCut, scene, hudOn: () => hudOn,   // career round: cutscenes
    scn: () => SCN, fly: FLY, geese: GS, sceneryCourse, flyStart, flyEnd, geeseAlarm, themeFor, map2hole,   // round 18
    crowd: () => ({ size: CR.size, n: CR.n, drawn: CR.drawN, tier: save.settings.crowd, auto: CR.auto, near: CR.near ? CR.near.count : 0, nearR: matPatronFar.userData.uNear.value.z, placeMs: CR.ms, last: CR.last, hush: CROWD_U.uHush.value, ball: CR.ballW, tris: PAT.tris, fixed: CR.fixed.size, list: CR.list, bubbles: Bub.state(), ropes: CR.ropes }), CR, Bub, CROWD_U, CROWD_SIZE, crowdReact, crowdSizeFor, PAT, finishHole,
    updateHUD, stats: () => (G.shot ? G.shot.stats : null), distLabel: () => G.distLabel || null, beamT: () => G.beamT, beamOn: () => beam.mesh.visible, aimCoast: () => G.aimCoast, camYaw: () => G.camYaw, smashFor, ADDRESS: { addrTarget, lookTarget },
    // round 7: the pull -> power curve, the carry the card and ring show, the live ring (state and the points drawn), the putter's set-back
    hFast, pullPower, pullCarry, clubBack, Bag: B, applyBag, renderShop, renderBag, ballPic, setBallLook, matBall, showNotice, migrateNote: () => migrateNote, puttAimK, bagKey: () => bagKey, sinkRd: () => (G.sinkS ? G.sinkS.rd : null),
    // round 7: the putting ball's drawn scale (FEEL and now), the green tint in use, the long clubs' drawn plane steepening now (deg)
    puttBall: () => ({ k: FEEL.ballGreenK, now: G.ballScale }), tint: () => ({ tintA: greenTint.uTintA.value, tintH: greenTint.uTintH.value }), swingSteep: () => CV.stD || 0 };
  window.__tempo.ticks = TICK_API;   // round 22: target ticks
  window.__tempo.dev = { on: DEV, keys: { REAL_KEY, DEV_KEY, DEV_SAVE }, renderDev, DEV_MONEY };   // round 23
  window.__tempo.mark = { MK, list: markList, text: markText, pick: markPick, open: markOpen, close: markClose, pic: mkPic, KEY: MARK_KEY, bibName, nameFirst, nameLast, SHARP, WINB, matWinT, matWinP };   // round 24
})();
