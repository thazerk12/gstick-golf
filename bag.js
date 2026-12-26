/* G$tick Golf round 14: the player's bag. Pure logic, no drawing, so it runs in Node too (test/bag14.js).
   The catalog is equipment.js (window.Equipment); the engine (window.Engine) rebuilds its 13 clubs from bagSpec().
   Save fields (under save.eq): v, ss (swing speed, driver mph), inv (owned clubs, one entry per club), bag (slot -> uid or null),
   freeAddon (the first U.S. Kids add-on is free), next (uid counter). Rules and numbers: gstick-golf/equipment/SPEC.md. */
(function (root) {
  'use strict';
  const E = root.Engine || require('./engine.js'), Q = root.Equipment || require('./equipment.js');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const SLOTS = E.BASE.map((c) => c.id), PT = SLOTS.indexOf('PT');
  const SLOT_NAME = { DR: 'Driver', '3W': '3 Wood', '4H': '4 Hybrid', '5I': '5 Iron', '6I': '6 Iron', '7I': '7 Iron', '8I': '8 Iron', '9I': '9 Iron', PW: 'Pitching Wedge', GW: 'Gap Wedge', SW: 'Sand Wedge', LW: 'Lob Wedge', PT: 'Putter' };
  const HEAD = {}, SHAFT = {};
  for (const h of Q.HEADS) HEAD[h.id] = h;
  for (const s of Q.SHAFTS) SHAFT[s.id] = s;

  /* ---------- swing speed and fit ---------- */
  const SS_NEW = 75, SS_HOUSE = 105, SS_CAP = 115;
  // distance by swing speed: 105 mph is the game's adult bag; slower players lose less with the short clubs (economy file 0)
  const SENS = { DR: 1, '3W': 1, '4H': 0.9, '5I': 0.75, '6I': 0.75, '7I': 0.75, '8I': 0.75, '9I': 0.75, PW: 0.6, GW: 0.5, SW: 0.5, LW: 0.5 };
  function speedMul(slot, ss) { return 1 + (SENS[slot] || 0) * 0.20 * (ss - 105) / 30; }
  // shafts.md 4.3 and 4.4: the flex that fits a driver speed, and what a mismatch does (m > 0 too stiff, m < 0 too soft)
  function idealFlex(v) { return clamp((v - 66) / 10.8, -1, 5); }
  function flexErr(flex, v) { const m = flex - idealFlex(v); return Math.sign(m) * Math.min(3, Math.max(0, Math.abs(m) - 0.5)); }
  function flexFit(flex, v, iron) {
    const e = flexErr(flex, v);
    let f;
    if (e === 0) f = { carryMul: 1, launchDelta: 0, spinMul: 1, devMul: 1, curveMul: 1, drawBias: 0 };
    else if (e > 0) f = { carryMul: 1 - 0.025 * e - 0.010 * e * e, launchDelta: -0.9 * e, spinMul: 1 - 0.04 * e, devMul: 1 + 0.06 * e, curveMul: 1 + 0.03 * e, drawBias: -0.03 * e };
    else { const s = -e; f = { carryMul: 1 - 0.015 * s - 0.008 * s * s, launchDelta: 0.8 * s, spinMul: 1 + 0.06 * s, devMul: 1 + 0.10 * s, curveMul: 1 + 0.08 * s, drawBias: 0.035 * s }; }
    if (iron) f.carryMul = 1 - (1 - f.carryMul) * 0.5;   // irons and wedges: half the distance cost (gapping matters more)
    f.e = e;
    return f;
  }
  // the fit as the bag screen shows it: 0 fitted (green), 1 a little off (amber), 2 well off (red); and a one-line hint
  function fitInfo(flex, v) {
    const e = flexErr(flex, v), a = Math.abs(e);
    return { e, level: a === 0 ? 0 : a <= 1 ? 1 : 2, text: a === 0 ? 'Fitted' : e > 0 ? 'Too stiff: lower and right' : 'Too soft: higher and left' };
  }
  // the speed windows each flex fits (shown under the speed): the flex index fits within ±0.5 of the ideal
  function flexWindow(flex) { return [66 + (flex - 0.5) * 10.8, 66 + (flex + 0.5) * 10.8]; }
  // the flex label of a shaft that fits a speed best
  function bestFlex(shaft, v) {
    const ideal = idealFlex(v); let best = null, bd = 1e9;
    for (const k of Object.keys(shaft.flexes)) { const d = Math.abs(shaft.flexes[k].flex - ideal); if (d < bd - 1e-9) { bd = d; best = k; } }
    return best;
  }

  /* ---------- prices ---------- */
  const round5 = (v) => Math.round(v / 5) * 5;
  function coinsFor(usd) { return round5(usd * 3); }   // 1 dollar = 3 coins
  const LABOR = 60;     // a re-shaft or flex change
  const SET_OFF = 0.05; // a whole iron or wedge set
  function priceFor(head, slots) {
    const one = coinsFor(head.usd || 0);
    return slots.length > 1 ? round5(one * slots.length * (1 - SET_OFF)) : one;
  }

  /* ---------- the save ---------- */
  function newEq() { return { v: 1, ss: SS_NEW, inv: [], bag: {}, freeAddon: true, next: 1 }; }
  function addClub(eq, item, slot, shaftId, flex, paid, rounds, from) {
    const h = HEAD[item], sh = SHAFT[shaftId || h.shafts[0]];
    const uid = 'c' + (eq.next++);
    eq.inv.push({ uid, item, slot, shaft: sh.id, flex: flex && sh.flexes[flex] ? flex : bestFlex(sh, eq.ss), paid: paid || 0, at: rounds || 0, from: from || 'shop' });
    return uid;
  }
  const STARTER = ['uskids-ul7-dr', 'uskids-ul7-4h', 'uskids-ul7-6i', 'uskids-ul7-8i', 'uskids-ul7-pw', 'uskids-ul7-sw', 'uskids-ul7-pt'];
  // a new player: the U.S. Kids UL7-63 seven-club set at 75 mph; the other six slots empty
  function kidsEq() {
    const eq = newEq();
    for (const s of SLOTS) eq.bag[s] = null;
    for (const id of STARTER) { const h = HEAD[id]; eq.bag[h.slots[0]] = addClub(eq, id, h.slots[0], null, null, 0, 0, 'start'); }
    return eq;
  }
  // a player from before round 14: today's 13 clubs as the unbranded House set, at 105 mph (the speed today's bag is tuned for),
  // each shaft in the flex that fits 105 mph, so every carry is exactly what it was
  function houseEq() {
    const eq = newEq(); eq.ss = SS_HOUSE; eq.freeAddon = false;
    for (const s of SLOTS) { const id = 'house-' + s.toLowerCase(); eq.bag[s] = addClub(eq, id, s, null, null, 0, 0, 'house'); }
    return eq;
  }
  // upgrade costs before round 14: 150 / 300 / 550 / 900 / 1400 per level; a migration refunds 110% of what was spent
  const UPG_COST = [150, 300, 550, 900, 1400];
  function upgSpent(upg) { let t = 0; for (const k of ['power', 'control', 'spin']) for (let l = 0; l < clamp((upg && upg[k]) | 0, 0, 5); l++) t += UPG_COST[l]; return t; }
  function refundFor(upg) { return Math.round(upgSpent(upg) * 1.1); }
  // did this save play before round 14 (anything earned or played)?
  function veteran(s) {
    if (!s) return false;
    const u = s.upg || {};
    return !!(s.coins > 0 || (s.stats && s.stats.rounds > 0) || (s.events && Object.keys(s.events).length) || u.power || u.control || u.spin || s.round);
  }
  // the one-time move to round 14 (SPEC.md 5). raw: the save as stored (null for a new player). Returns a note for the notice
  // screen, or null if nothing happened. Coins, events, daily, stats, settings, round and seenHow stay as they were
  function migrate(save, raw) {
    if (save.migratedV2 && save.eq && save.eq.inv) return null;
    if (!veteran(raw)) {
      save.eq = kidsEq(); save.upg = { power: 0, control: 0, spin: 0 }; save.migratedV2 = true;
      save.coins = Math.max(save.coins || 0, 300);
      return { kind: 'new' };
    }
    const refund = refundFor(save.upg), was = Object.assign({}, save.upg);
    save.coins = (save.coins || 0) + refund;
    save.eq = houseEq();
    save.upg = { power: 0, control: 0, spin: 0 };
    save.migratedV2 = true;
    return { kind: 'veteran', refund, was };
  }
  // a veteran's choice on the notice screen: swap the House set for the kids set and 75 mph (coins kept)
  function startKids(save) { save.eq = kidsEq(); }

  /* ---------- the bag the engine plays ---------- */
  const entry = (eq, uid) => uid ? eq.inv.find((c) => c.uid === uid) || null : null;
  function slotClub(eq, slot) { return entry(eq, eq.bag[slot]); }
  // the final numbers for one owned club at a swing speed (shafts.md 4.6, with the caps)
  function clubFx(c, ss) {
    const h = HEAD[c.item];
    if (!h) return null;
    if (h.kind === 'putter') return { puttDevMul: h.pfx.puttDevMul, torqueFree: !!h.pfx.torqueFree, moi: h.pfx.moi, item: h.id, label: label(h) };
    const sh = SHAFT[c.shaft] || SHAFT[h.shafts[0]], fl = sh.flexes[c.flex] || sh.flexes[bestFlex(sh, ss)];
    const ff = flexFit(fl.flex, ss, h.kind !== 'wood'), hx = h.fx, sx = sh.fx;
    return {
      carryMul: speedMul(c.slot, ss) * clamp(hx.carryMul * ff.carryMul, 0.85, 1.08),
      launchDelta: clamp(hx.launchDelta + (sx.launchDelta || 0) + ff.launchDelta, -3, 3),
      spinMul: clamp(hx.spinMul * (sx.spinMul || 1) * ff.spinMul, 0.80, 1.25),
      devMul: clamp(hx.devMul * (sx.devMul || 1) * ff.devMul, 0.70, 1.50),
      curveMul: clamp(hx.curveMul * (sx.curveMul || 1) * ff.curveMul, 0.40, 1.60),
      drawBias: clamp(hx.drawBias + ff.drawBias, -0.10, 0.10),
      mishitKeep: clamp(hx.mishitKeep, 0.85, 0.98),
      fit: ff.e, item: h.id, label: label(h),
    };
  }
  function label(h) { return (h.maker === 'house' ? '' : Q.MAKERS[h.maker] + ' ') + h.name; }
  // one entry per slot for E.calibrateBag (null = empty), from the bag as it is or from a round's snapshot
  function bagSpec(eq) {
    return SLOTS.map((s) => { const c = slotClub(eq, s); return c ? clubFx(c, eq.ss) : null; });
  }
  function speedMuls(ss) { return SLOTS.map((s) => speedMul(s, ss)); }
  // a round keeps the bag it started with (Continue resumes it as it was): a snapshot of the clubs in play
  function snapshot(eq) {
    const bag = {}, inv = [];
    for (const s of SLOTS) { const c = slotClub(eq, s); bag[s] = c ? c.uid : null; if (c) inv.push(Object.assign({}, c)); }
    return { v: 1, ss: eq.ss, bag, inv };
  }

  /* ---------- shop and bag actions (each returns an error string, or null when done) ---------- */
  function owned(eq, item, slot) { return eq.inv.some((c) => c.item === item && c.slot === slot); }
  function isKidsAddon(h) { return h.maker === 'uskids' && STARTER.indexOf(h.id) < 0; }
  // price of buying head h for these slots, with the first kids add-on free
  function quote(eq, h, slots) {
    const todo = slots.filter((s) => !owned(eq, h.id, s));
    if (!todo.length) return { slots: todo, price: 0 };
    let price = priceFor(h, todo);
    if (eq.freeAddon && isKidsAddon(h) && todo.length === 1) price = 0;
    return { slots: todo, price };
  }
  function buy(save, item, slots, shaftId, flex) {
    const eq = save.eq, h = HEAD[item];
    if (!h) return 'Unknown club';
    slots = (slots || h.slots).filter((s) => h.slots.indexOf(s) >= 0);
    const q = quote(eq, h, slots);
    if (!q.slots.length) return 'Already in your locker';
    if ((save.coins || 0) < q.price) return 'Not enough coins';
    if (shaftId && h.shafts.indexOf(shaftId) < 0) return 'That shaft isn’t offered';
    save.coins -= q.price;
    if (isKidsAddon(h) && q.price === 0) eq.freeAddon = false;
    const each = q.slots.length ? Math.round(q.price / q.slots.length) : 0, rounds = (save.stats && save.stats.rounds) || 0;
    for (const s of q.slots) eq.bag[s] = addClub(eq, item, s, shaftId, flex, each, rounds, 'shop');   // straight into the bag; the old club goes to the locker
    return null;
  }
  function equip(eq, uid) { const c = entry(eq, uid); if (!c) return 'Not found'; eq.bag[c.slot] = uid; return null; }
  // take a club out of the bag (to the locker): the putter stays, and so does at least one full-swing club
  function unequip(eq, slot) {
    if (slot === 'PT') return 'You need a putter';
    const full = SLOTS.filter((s) => s !== 'PT' && eq.bag[s]);
    if (full.length <= 1 && eq.bag[slot]) return 'Keep at least one club to hit full shots';
    eq.bag[slot] = null; return null;
  }
  function sellValue(eq, c, rounds) {
    const h = HEAD[c.item];
    if (!h) return 0;
    if (h.maker === 'uskids') return 50;
    if (h.maker === 'house') return 100;
    const age = Math.max(0, (rounds || 0) - (c.at || 0)), share = age <= 10 ? 0.5 : age >= 40 ? 0.35 : 0.5 - 0.15 * (age - 10) / 30;
    return round5((c.paid || 0) * share);
  }
  function sell(save, uid) {
    const eq = save.eq, c = entry(eq, uid);
    if (!c) return 'Not found';
    if (eq.bag[c.slot] === uid) { const err = unequip(eq, c.slot); if (err) return err; }
    save.coins = (save.coins || 0) + sellValue(eq, c, (save.stats && save.stats.rounds) || 0);
    eq.inv = eq.inv.filter((k) => k.uid !== uid);
    return null;
  }
  // a different stock shaft or flex: 60 coins labour
  function reshaft(save, uid, shaftId, flex) {
    const eq = save.eq, c = entry(eq, uid);
    if (!c) return 'Not found';
    const h = HEAD[c.item], sh = SHAFT[shaftId];
    if (!sh || h.shafts.indexOf(shaftId) < 0 || !sh.flexes[flex]) return 'Not offered';
    if (c.shaft === shaftId && c.flex === flex) return null;
    if ((save.coins || 0) < LABOR) return 'Not enough coins';
    save.coins -= LABOR; c.shaft = shaftId; c.flex = flex; return null;
  }

  /* ---------- swing speed growth and prize money ---------- */
  // each round adds 0.5 mph a six holes, less as the speed grows; each new star adds 0.3 (economy file 2.5)
  function ssGain(ss, holes, newStars) {
    return 0.5 * Math.max(0.25, 1 - (ss - 75) / 50) * (holes / 6) + 0.3 * (newStars || 0);
  }
  function growSS(eq, holes, newStars) {
    const before = eq.ss; eq.ss = Math.min(SS_CAP, Math.round((eq.ss + ssGain(eq.ss, holes, newStars)) * 100) / 100);
    return eq.ss - before;
  }
  // finish bands against the cut line (no field yet): 0 missed, 1 made, 2 top 10, 3 top 3, 4 win; 18 holes double the margins
  const FIN = ['Missed cut', 'Made cut', 'Top 10', 'Top 3', 'Win'], FIN_PAY = [0.25, 0.5, 0.8, 1.2, 1.6];
  function finishBand(total, cut, holes) {
    if (total > cut) return 0;
    const m = (cut - total) / (holes >= 18 ? 2 : 1);
    return m >= 4 ? 4 : m >= 2 ? 3 : m >= 1 ? 2 : 1;
  }
  // the purse: six-hole events 80 + 20 per event in order (80 to 240), the Little Course 160, the 18-hole real courses 360,
  // Augusta 500. Replays pay half unless the finish beats your best
  function purse(evIdx) {
    const ev = E.EVENTS[evIdx], co = E.COURSES[ev.course];
    if (ev.course === E.REAL) return 500;
    if (E.isReal(ev.course)) return co.key === 'little-course' || co.par < 54 ? 160 : 360;
    const chain = E.TOUR.filter((i) => !E.isReal(E.EVENTS[i].course)), n = chain.indexOf(evIdx);
    return 80 + 20 * Math.max(0, n);
  }
  function prize(evIdx, band, prevBand) {
    const full = Math.round(purse(evIdx) * FIN_PAY[band]);
    return prevBand != null && band <= prevBand ? Math.round(full * 0.5) : full;
  }

  const api = {
    SLOTS, PT, SLOT_NAME, HEAD, SHAFT, MAKERS: Q.MAKERS, HEADS: Q.HEADS, STARTER, SS_NEW, SS_HOUSE, SS_CAP, LABOR, FIN,
    speedMul, speedMuls, idealFlex, flexErr, flexFit, fitInfo, flexWindow, bestFlex, coinsFor, priceFor, quote,
    newEq, kidsEq, houseEq, upgSpent, refundFor, veteran, migrate, startKids,
    slotClub, entry, clubFx, bagSpec, snapshot, label, owned, isKidsAddon,
    buy, equip, unequip, sell, sellValue, reshaft, ssGain, growSS, finishBand, purse, prize,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Bag = api;
})(typeof window !== 'undefined' ? window : this);
