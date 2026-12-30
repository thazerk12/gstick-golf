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
  // Beta 1 (Taylor, Dec 29: "With beta 1 comes a full wipe of all my progress"): the first time a device boots Beta 1, every
  // career is cleared: the real save (tour progress, money, gear, unlocks, trophies, outfit, stats, a round in progress), the
  // Developer-mode test save and round 14's old-save backup; Developer mode goes off. The device's settings (graphics, sound,
  // units, camera, crowd) carry over into the fresh save. Once per device: WIPE_KEY marks it done, so later loads keep the new
  // progress. The saves as they were are kept once under WIPE_KEY + '-old' (never read by the game) in case one is wanted back.
  // Mark it notes and shot logs are left alone.
  const WIPE_KEY = 'gstick-beta1-wiped';
  (() => { try {
    if (localStorage.getItem(WIPE_KEY)) return;
    const old = {}; let settings = null;
    for (const k of [REAL_KEY, REAL_KEY + '-backup', DEV_SAVE, DEV_KEY]) { const v = localStorage.getItem(k); if (v != null) old[k] = v; }
    try { const r = JSON.parse(old[REAL_KEY] || 'null'); if (r && r.settings && typeof r.settings === 'object') settings = r.settings; } catch (e) { settings = null; }
    if (Object.keys(old).length) { try { localStorage.setItem(WIPE_KEY + '-old', JSON.stringify({ at: new Date().toISOString(), keys: old })); } catch (e) { /* no room: wipe anyway */ } }
    for (const k of [REAL_KEY, REAL_KEY + '-backup', DEV_SAVE, DEV_KEY]) localStorage.removeItem(k);
    if (settings) localStorage.setItem(REAL_KEY, JSON.stringify({ settings }));
    localStorage.setItem(WIPE_KEY, new Date().toISOString());
  } catch (e) { /* storage unavailable */ } })();
  // Beta 1.2 (Taylor, Dec 29: "When this next update comes out, though, I want it to reset all my settings and start from scratch"):
  // once per device, everything goes back to a new player: the real save with its settings this time (progress, money, gear, unlocks,
  // trophies, stats, a round in progress), the test save, Developer mode (off), the old-save backup and Beta 1's kept copy of the old
  // saves. The feedback notes, Mark it notes and shot logs stay
  const WIPE2_KEY = 'gstick-beta12-wiped';
  (() => { try {
    if (localStorage.getItem(WIPE2_KEY)) return;
    for (const k of [REAL_KEY, REAL_KEY + '-backup', DEV_SAVE, DEV_KEY, WIPE_KEY + '-old']) localStorage.removeItem(k);
    localStorage.setItem(WIPE2_KEY, new Date().toISOString());
  } catch (e) { /* storage unavailable */ } })();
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
      settings: { sound: true, units: 'yd', guide: true, perf: false, cam: 'std', crowd: 'full', chatter: 'cam', scenery: 'full', flyover: true, dots: 'charcoal' }, round: null, seenHow: false,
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
  function fmtPuttTo(m) { // Beta 1.2: the distance card on the green, in words ("2 feet", "14 feet")
    if (yd()) { const ft = m * 3.2808, v = ft < 10 ? Math.round(ft * 10) / 10 : Math.round(ft); return v + (v === 1 ? ' foot' : ' feet'); }
    return fmtShort(m);
  }
  function relStr(r) { return r === 0 ? 'E' : (r > 0 ? '+' + r : '−' + Math.abs(r)); }

