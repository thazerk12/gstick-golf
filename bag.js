/* G$tick Golf round 14: the player's bag (round 15: builds, i.e. head loft, hosel and weights, bends, wedge grinds, finishes,
   any shaft, grips and putter fitting; see the BUILD notes below). Pure logic, no drawing, so it runs in Node too (test/bag14.js).
   The catalog is equipment.js (window.Equipment); the engine (window.Engine) rebuilds its 13 clubs from bagSpec().
   Save fields (under save.eq): v, ss (swing speed, driver mph), inv (owned clubs, one entry per club), bag (slot -> uid or null),
   freeAddon (the first U.S. Kids add-on is free), next (uid counter). Rules and numbers: gstick-golf/equipment/SPEC.md. */
(function (root) {
  'use strict';
  const E = root.Engine || require('./engine.js'), Q = root.Equipment || require('./equipment.js');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const SLOTS = E.BASE.map((c) => c.id), PT = SLOTS.indexOf('PT');
  const SLOT_NAME = { DR: 'Driver', '3W': '3 Wood', '4H': '4 Hybrid', '5I': '5 Iron', '6I': '6 Iron', '7I': '7 Iron', '8I': '8 Iron', '9I': '9 Iron', PW: 'Pitching Wedge', GW: 'Gap Wedge', SW: 'Sand Wedge', LW: 'Lob Wedge', PT: 'Putter' };
  const HEAD = {}, SHAFT = {}, GRIP = {};
  for (const h of Q.HEADS) HEAD[h.id] = h;
  for (const s of Q.SHAFTS) SHAFT[s.id] = s;
  for (const g of Q.GRIPS || []) GRIP[g.id] = g;

  /* ---------- swing speed and fit ---------- */
  const SS_NEW = 75, SS_HOUSE = 105, SS_CAP = 115;
  // distance by swing speed: 105 mph is the game's adult bag (E.BASE). Career round (stats to scale): carry grows as a power of
  // the speed, fitted to TrackMan's tour averages (PGA Tour driver 113 mph -> 275 yd carry, LPGA 94 mph -> 218 yd: exponent 1.26;
  // 7 irons 90 -> 172 and 76 -> 141: 1.17; PW 136 and 107 yd). Until round 19 it was linear with half that slope (a 75 mph
  // swing carried an adult driver 196 yd; a real one carries about 160 to 165)
  const SPEED_P = { DR: 1.25, '3W': 1.2, '4H': 1.15, '5I': 1.15, '6I': 1.15, '7I': 1.15, '8I': 1.15, '9I': 1.15, PW: 1.2, GW: 1.2, SW: 1.2, LW: 1.2 };
  function speedMul(slot, ss) { return SPEED_P[slot] ? Math.pow(Math.max(30, ss) / 105, SPEED_P[slot]) : 1; }
  // U.S. Kids clubs are built for a kid's speed: at 75 mph and below they carry like an adult club at that speed (their heads take
  // a few percent off), and past 75 they gain only half as fast (light heads, short soft shafts), so faster players outgrow them
  const KIDS_SS = 75;
  function kidsSpeedMul(slot, ss) { return ss <= KIDS_SS ? speedMul(slot, ss) : speedMul(slot, KIDS_SS) * Math.pow(ss / KIDS_SS, (SPEED_P[slot] || 1) / 2); }
  // the carry of a plain fitted adult driver at a swing speed: how the game shows a swing speed (no mph on screen)
  function driverYd(ss) { return E.BASE[0].carry * speedMul('DR', ss); }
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
    // career round: plain words, no mph (Taylor: "I don't really understand miles per hour swing speed stuff")
    return { e, level: a === 0 ? 0 : a <= 1 ? 1 : 2, text: a === 0 ? 'Fits you' : e > 0 ? 'Too stiff' : 'Too soft', hint: a === 0 ? 'right for your swing' : e > 0 ? 'flies lower and leaks right' : 'flies higher and hooks left' };
  }
  // the speed windows each flex fits (shown under the speed): the flex index fits within ±0.5 of the ideal
  function flexWindow(flex) { return [66 + (flex - 0.5) * 10.8, 66 + (flex + 0.5) * 10.8]; }
  // the same windows as driver carries (yards), the way the bag screen shows them
  function flexYd(flex) { const w = flexWindow(flex); return [driverYd(w[0]), driverYd(w[1])]; }
  // the flex label of a shaft that fits a speed best
  function bestFlex(shaft, v) {
    const ideal = idealFlex(v); let best = null, bd = 1e9;
    for (const k of Object.keys(shaft.flexes)) { const d = Math.abs(shaft.flexes[k].flex - ideal); if (d < bd - 1e-9) { bd = d; best = k; } }
    return best;
  }

  /* ---------- prices ---------- */
  const round5 = (v) => Math.round(v / 5) * 5;
  function coinsFor(usd) { return Math.round(usd); }   // career round: money is dollars (it was 1 dollar = 3 coins)
  const LABOR = 20;     // a re-shaft or flex change, in dollars
  const SET_OFF = 0.05; // a whole iron or wedge set
  function priceFor(head, slots) {
    const one = coinsFor(head.usd || 0);
    return slots.length > 1 ? Math.round(one * slots.length * (1 - SET_OFF)) : one;
  }

  /* ---------- the save ---------- */
  function newEq() { return { v: 2, ss: SS_NEW, inv: [], bag: {}, freeAddon: false, next: 1 }; }
  function addClub(eq, item, slot, shaftId, flex, paid, rounds, from, build) {
    const h = HEAD[item], sh = SHAFT[shaftId || h.shafts[0]];
    const uid = 'c' + (eq.next++);
    const c = { uid, item, slot, shaft: sh.id, flex: flex && sh.flexes[flex] ? flex : bestFlex(sh, eq.ss), paid: paid || 0, at: rounds || 0, from: from || 'shop' };
    if (build) for (const k of BUILD_KEYS) if (build[k] != null) c[k] = typeof build[k] === 'object' ? JSON.parse(JSON.stringify(build[k])) : build[k];
    if (h.kind === 'wedge' && c.wb == null) { const d = wedgeDefault(h, slot); if (d) c.wb = d; }
    eq.inv.push(c);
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
    save.eq = kidsEq();   // round 15: veterans start on the kids set too (the House set is only kept for old round snapshots)
    save.upg = { power: 0, control: 0, spin: 0 };
    save.migratedV2 = true;
    return { kind: 'veteran', refund, was };
  }
  // a veteran's choice on the notice screen: swap the House set for the kids set and 75 mph (coins kept)
  function startKids(save) { save.eq = kidsEq(); }
  // round 15: the U.S. Kids set is everyone's start (Taylor, Dec 26). A save still on the House set moves to the kids set at 75 mph once:
  // the House clubs go, clubs you bought stay (in the bag where they were), coins and results stay. A round in progress keeps
  // its own snapshot, so Continue still plays the clubs it started with
  function migrate15(save) {
    const eq = save.eq;
    if (!eq || eq.v >= 2) return null;
    const hadHouse = eq.inv.some((c) => c.item.indexOf('house-') === 0);
    eq.v = 2;
    if (!hadHouse) return null;
    const keep = eq.inv.filter((c) => c.item.indexOf('house-') !== 0), inBag = {};
    for (const c of keep) if (eq.bag[c.slot] === c.uid) inBag[c.slot] = c;
    const k = kidsEq(); k.v = 2; k.freeAddon = false; k.next = Math.max(k.next, eq.next);
    const kids = k.inv.slice(); k.inv = [];
    for (const c of kids) { const n = Object.assign({}, c, { uid: 'c' + (k.next++) }); k.inv.push(n); k.bag[c.slot] = n.uid; }
    for (const c of keep) { k.inv.push(c); if (inBag[c.slot]) k.bag[c.slot] = c.uid; }
    save.eq = k;
    return { kind: 'kids15', kept: keep.length };
  }

  /* ---------- the bag the engine plays ---------- */
  const entry = (eq, uid) => uid ? eq.inv.find((c) => c.uid === uid) || null : null;
  function slotClub(eq, slot) { return entry(eq, eq.bag[slot]); }
  /* ---------- round 15: builds ----------
     An owned club (one inv entry) may carry its build:
       lo   head loft (woods sold in several lofts; irons default to the set's loft)
       wb   wedge build 'loft.bounce+grind', e.g. '54.10S' (wedges; a head's wedge.def gives the default per slot)
       hz   adjustable hosel { lo, li }: degrees of loft and of lie (+ upright) from standard; free to change
       op   movable weights and tracks { group key: option key }; free to change
       bd   loft / lie bend { lo, li } (irons and wedges, 15 coins a club a change; forged ±2°, cast ±1°)
       fin  finish key (from the head's finishes); spec  a loft spec (PING Power / Retro)
       gr, gc, gs  grip id, colourway key and size
       pl, pn, pf  putter length, shaft lean, fitted (L.A.B.'s lie-angle fitting, or a putter fitting)
     Rules (economy-and-sponsors.md 3.4, the brand files): woods +1° loft = launch +0.8, spin +4%, carry -1%; irons and wedges
     +1° = about 3 yd shorter, launch +0.8, spin +3%; 1° upright = drawBias +0.015. Grinds and bounce change spin, start-line
     error and how much a wedge keeps from sand, rough and tight lies. */
  const BUILD_KEYS = ['lo', 'wb', 'hz', 'op', 'bd', 'fin', 'spec', 'gr', 'gc', 'gs', 'pl', 'pn', 'pf'];
  const BEND = 5, FIT_PUTTER = 30, REGRIP_LABOR = 10;   // dollars
  function parseWedge(code) {
    const m = /^([\d.]+)\.(\d{2})([A-Z]+)$/.exec(code || '');
    return m ? { loft: +m[1], bounce: +m[2], grind: m[3], code: m[2] + m[3] } : null;
  }
  // the wedge builds a head sells for one slot: GW 46-52°, SW 53-56°, LW 57° and up (a one-slot wedge takes all its lofts)
  const WEDGE_RANGE = { GW: [44, 52.5], SW: [52.5, 56.5], LW: [56.5, 66] };
  function wedgeBuilds(h, slot) {
    const w = h.wedge; if (!w || !w.lofts) return [];
    const r = h.slots.length > 1 ? WEDGE_RANGE[slot] || [0, 99] : [0, 99], out = [];
    for (const lo of Object.keys(w.lofts)) if (+lo >= r[0] && +lo < r[1]) for (const code of w.lofts[lo]) out.push(lo + '.' + code);
    return out;
  }
  function wedgeDefault(h, slot) {
    const w = h.wedge; if (!w) return null;
    if (w.def && w.def[slot] && parseWedge(w.def[slot])) return w.def[slot];
    const all = wedgeBuilds(h, slot); if (!all.length) return null;
    const std = h.lofts[slot]; let best = all[0], bd = 1e9;
    for (const c of all) { const d = Math.abs(parseWedge(c).loft - std); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  // a grind's playing numbers, with the bounce mapping: each 2° above the grind's reference bounce keeps more from sand, less from tight lies
  function grindFx(h, code) {
    const p = parseWedge(code), w = h.wedge;
    if (!p || !w || !w.grinds || !w.grinds[p.grind]) return null;
    const g = w.grinds[p.grind], ref = g.bounceRef != null ? g.bounceRef : 8, st = (w.bounceStep && w.bounceStep.deg) || 2;
    const steps = (p.bounce - ref) / st, ks = w.bounceStep ? w.bounceStep.sandKeep : 0.015, kt = w.bounceStep ? w.bounceStep.tightKeep : -0.015;
    return {
      loft: p.loft, bounce: p.bounce, grind: p.grind, name: g.name || p.grind + ' grind', sole: g.sole || 'full',
      devMul: g.devMul, spinMul: g.spinMul,
      sandKeep: clamp(g.sandKeep + ks * steps, 0.88, 1.12), tightKeep: clamp(g.tightKeep + kt * steps, 0.88, 1.12), roughKeep: clamp(g.roughKeep, 0.88, 1.12),
    };
  }
  // multiply / add one fx block into another (launchDelta and drawBias add; mishitKeep adds when given as mishitAdd)
  function addFx(f, x) {
    if (!x) return f;
    for (const k of Object.keys(x)) {
      const v = x[k]; if (typeof v !== 'number') continue;
      if (k === 'launchDelta' || k === 'drawBias') f[k] = (f[k] || 0) + v;
      else if (k === 'mishitAdd') f.mishitKeep = (f.mishitKeep != null ? f.mishitKeep : 0.95) + v;
      else if (k === 'mishitKeep') f.mishitKeep = v;
      else if (k === 'carryMul' || k === 'spinMul' || k === 'devMul' || k === 'curveMul') f[k] = (f[k] != null ? f[k] : 1) * v;
    }
    return f;
  }
  function stdLoft(h, slot, spec) {
    const ls = spec && h.loftSpecs && h.loftSpecs[spec] && h.loftSpecs[spec].lofts;
    return ls && ls[slot] != null ? ls[slot] : h.lofts[slot];
  }
  // the head loft as built (woods: the head you picked; wedges: the build's loft; irons: the set's loft) plus bends
  function headLoft(h, c) {
    const std = h.lofts[c.slot];
    let lo = h.kind === 'wedge' && c.wb && parseWedge(c.wb) ? parseWedge(c.wb).loft : c.lo != null ? c.lo : stdLoft(h, c.slot, c.spec);
    if (c.bd) lo += c.bd.lo || 0;
    return { std, lo, hosel: c.hz ? c.hz.lo || 0 : 0 };
  }
  function gripOf(c, h) {
    const putter = h.kind === 'putter', g = GRIP[c.gr] || GRIP[putter ? 'stock-putter' : 'stock-swing'];
    if (!g) return null;
    const col = (g.colors || []).find((k) => k.k === c.gc) || (g.colors || [])[0] || { base: 0x1b1b1b, band: 0x3a3a3a, pattern: 'plain' };
    return { g, col, size: c.gs && g.sizes && g.sizes.indexOf(c.gs) >= 0 ? c.gs : (g.sizes && (g.sizes.indexOf('standard') >= 0 ? 'standard' : g.sizes[0])) || 'standard' };
  }
  // the final numbers for one owned club at a swing speed (shafts.md 4.6, with the caps), with its build (round 15)
  function clubFx(c, ss) {
    const h = HEAD[c.item];
    if (!h) return null;
    const house = h.maker === 'house', gp = house ? null : gripOf(c, h);
    const vis = house ? null : { grip: gp ? { base: gp.col.base, band: gp.col.band, pattern: gp.col.pattern, shape: gp.g.shape, size: gp.size, taper: gp.g.taper } : null };
    const fin = h.finishes && c.fin ? h.finishes.find((f) => f.k === c.fin) : null;
    if (vis && fin) { vis.finish = fin.finish || null; if (fin.hex != null) vis.finishHex = fin.hex; }
    if (h.kind === 'putter') {
      const sh = SHAFT[c.shaft] || SHAFT[h.shafts[0]], sp = (sh && sh.pfx) || {}, gx = (gp && gp.g.fx) || {};
      if (vis) vis.shaft = sh ? sh.id : null;
      const lab = !!(h.putter && h.putter.fit === 'lab');
      return {
        puttDevMul: clamp(h.pfx.puttDevMul * (sp.devMul || 1) * (gx.puttDevMul || 1) * (c.pf && !lab ? 0.97 : 1), 0.7, 1.1),
        speedNoiseMul: house ? null : clamp((h.pfx.speedNoiseMul || 1) * (sp.speedNoiseMul || 1) * (gx.speedNoiseMul || 1), 0.75, 1.1),
        torqueFree: !!h.pfx.torqueFree, fitted: !!c.pf, moi: h.pfx.moi, lineMul: clamp(gx.lineMul || 1, 1, 1.12), puttLaunch: gx.launchDelta || 0,
        item: h.id, label: label(h), vis,
      };
    }
    const sh = SHAFT[c.shaft] || SHAFT[h.shafts[0]], fl = sh.flexes[c.flex] || sh.flexes[bestFlex(sh, ss)];
    const ff = flexFit(fl.flex, ss, h.kind !== 'wood'), sx = sh.fx;
    // the head: its fx, the slot's own numbers, the loft spec, the weights and tracks, the hosel and bends, the grind
    const hx = Object.assign({}, h.fx, h.slotFx && h.slotFx[c.slot]);
    if (h.kind === 'iron' && c.slot === '4H' && h.slots.length > 1 && !(h.slotFx && h.slotFx['4H'])) addFx(hx, { carryMul: 0.965, launchDelta: -1.2, devMul: 1.08, mishitAdd: -0.01 });   // a set's 4 iron in the long slot
    if (c.spec && h.loftSpecs && h.loftSpecs[c.spec]) addFx(hx, h.loftSpecs[c.spec].fx);
    if (h.adj && h.adj.opts) for (const g of h.adj.opts) { const o = g.opts.find((q) => q.k === ((c.op && c.op[g.k]) || g.def)); if (o) addFx(hx, o.fx); }
    const L = headLoft(h, c), dl = (L.lo - L.std) + L.hosel, lie = (c.hz ? c.hz.li || 0 : 0) + (c.bd ? c.bd.li || 0 : 0);
    let loftCarry = 1;
    if (h.kind === 'wood') { loftCarry = 1 - 0.01 * dl; hx.launchDelta += 0.8 * dl; hx.spinMul *= 1 + 0.04 * dl; }
    else { const base = E.BASE[SLOTS.indexOf(c.slot)].carry; loftCarry = 1 - 3 * dl / base; hx.launchDelta += 0.8 * dl; hx.spinMul *= 1 + 0.03 * dl; }
    hx.drawBias += 0.015 * lie;
    let keeps = null;
    if (h.kind === 'wedge' && c.wb) {
      const g = grindFx(h, c.wb);
      if (g) { hx.devMul *= g.devMul; hx.spinMul *= g.spinMul; keeps = { sand: g.sandKeep, tight: g.tightKeep, rough: g.roughKeep }; if (vis) vis.sole = g.sole; }
    }
    // the grip: a small trade-off (a cord grip twists less but feels firmer; a jumbo quiets the hands)
    const gx = gp ? Object.assign({}, gp.g.fx) : {};
    if (gp && gp.g.sizeFx && gp.g.sizeFx[gp.size]) addFx(gx, gp.g.sizeFx[gp.size]);
    if (vis) vis.shaft = sh ? sh.id : null;
    const kids = h.maker === 'uskids';
    const out = {
      carryMul: (kids ? kidsSpeedMul : speedMul)(c.slot, ss) * clamp(loftCarry, 0.85, 1.15) * clamp(hx.carryMul * ff.carryMul, 0.85, 1.08),
      launchDelta: clamp(hx.launchDelta + (sx.launchDelta || 0) + ff.launchDelta + (gx.launchDelta || 0), -3, 3),
      spinMul: clamp(hx.spinMul * (sx.spinMul || 1) * ff.spinMul, 0.80, 1.25),
      devMul: clamp(hx.devMul * (sx.devMul || 1) * ff.devMul * (gx.devMul || 1), 0.70, 1.50),
      curveMul: clamp(hx.curveMul * (sx.curveMul || 1) * ff.curveMul * (gx.curveMul || 1), 0.40, 1.60),
      drawBias: clamp(hx.drawBias + ff.drawBias, -0.10, 0.10),
      mishitKeep: clamp(hx.mishitKeep + (gx.mishitAdd || 0), 0.85, 0.98),
      keeps, lieFx: h.lieFx || null, maxCarry: h.maxCarryYd || null,
      fit: ff.e, item: h.id, label: label(h), vis,
    };
    if (kids) {   // career round (Taylor): kids clubs much more forgiving, with less spin; applied after the adult caps
      out.devMul = Math.max(0.5, out.devMul * KIDS_FX.devMul); out.curveMul = Math.max(0.4, out.curveMul * KIDS_FX.curveMul);
      out.spinMul = Math.max(0.75, out.spinMul * KIDS_FX.spinMul); out.mishitKeep = Math.min(0.985, out.mishitKeep + KIDS_FX.mishitAdd);
    }
    return out;
  }
  // U.S. Kids clubs: round 15 made them carry 15% less (KIDS_K 0.85). The career round puts every club on the real speed scale
  // (kidsSpeedMul above does the kids' part), so KIDS_K is 1, kept for old callers. KIDS_FX: Taylor asked for "way more
  // forgiveness and less spin" on the kids clubs: a miss starts 30% nearer the line, curves 35% less and keeps more of its
  // distance; spin is 18% lower (the UL7 driver and K-Flex used to spin 18% more than an adult club, now about 4% less)
  const KIDS_K = 1;
  const KIDS_FX = { devMul: 0.7, curveMul: 0.65, spinMul: 0.82, mishitAdd: 0.025 };
  // what a build costs to buy: the head per club, a finish's surcharge, a non-stock shaft and a grip (per club)
  function shaftPrice(h, shaftId) { const sh = SHAFT[shaftId]; if (!sh || h.shafts.indexOf(shaftId) >= 0) return 0; return coinsFor(sh.msrp != null ? sh.msrp : 50); }
  function gripPrice(gr) { const g = GRIP[gr]; return g ? coinsFor(g.usd || 0) : 0; }
  function finishPrice(h, fin) { const f = h.finishes && h.finishes.find((x) => x.k === fin); return f && f.usd ? coinsFor(f.usd) : 0; }
  // shafts a head can take: its stock ones first, then every other shaft of its kind (hybrid-only shafts in the 4H slot only; L.A.B.-only putter shafts on L.A.B.)
  function shaftsFor(h, slot) {
    const kind = h.kind === 'putter' ? 'putter' : h.kind === 'wood' ? 'wood' : 'iron';
    const stock = h.shafts.filter((id) => SHAFT[id]);
    const more = Q.SHAFTS.filter((s) => s.kind === kind && stock.indexOf(s.id) < 0 && s.maker !== 'House' && s.maker !== 'U.S. Kids Golf' && s.id !== 'uskids-k'
      && (!s.only || s.only === h.maker) && (!s.hybrid || slot === '4H') && (!s.wedge || h.kind === 'wedge') && s.msrp != null);
    return { stock, more };
  }
  function gripsFor(h) { const k = h.kind === 'putter' ? 'putter' : 'swing'; return (Q.GRIPS || []).filter((g) => g.kind === k); }
  /* ---------- career round: a shorter shop list (Taylor: "just keep like the main ones in each brand ... but I do like having
     the stiffness options") ----------
     The catalog keeps every shaft and grip, so a save that owns one plays exactly as before; the shop only offers fewer.
     Shafts: about three a club, from the head's own stock lineup first: its stock shaft, one that flies higher (lighter, softer
     tip) and one that flies lower (firmer, less spin). Where the head has no such stock shaft the pick comes from each shaft
     maker's main models below. Every flex those shafts come in stays, and if the three leave out a flex that the full list had
     (an L or A for a slow swing, a TX for a fast one), one more shaft that has it is added. A club you own keeps its own shaft
     on the list. Grips: two or three main models a maker. */
  const MAIN_SHAFTS = {
    wood: ['tensei-1k-blue', 'tensei-1k-black', 'tensei-1k-red', 'fujikura-ventus-blue', 'ventus-black', 'air-speeder', 'px-hzrdus-g5-black', 'px-denali-blue', 'px-denali-red',
      'gd-tour-ad-vf', 'gd-tour-ad-di', 'ust-helium-nct', 'ust-linq-m40x-blue', 'aldila-ascent-red', 'aldila-rogue-silver-130', 'aretera-ec1-blue',
      'mitsubishi-tensei-1k-blue-hy', 'px-hzrdus-g5-black-hy', 'fujikura-air-speeder-hy', 'px-denali-red-hy'],
    iron: ['tt-dg', 'tt-dg-105', 'tt-elevate-mph-95', 'kbs-tour', 'kbs-max-85', 'kbs-tgi', 'modus-105', 'modus-120', 'nippon-950gh-neo', 'px-lz', 'px-cypher-2-iron',
      'fujikura-axiom-75', 'fujikura-mci-80', 'mitsubishi-mmt', 'ust-recoil-dart', 'tt-dg-wedge', 'kbs-hi-rev-2'],
    putter: ['kbs-ct-putter-120', 'bgt-stability-tour'],
  };
  const MAIN_GRIPS = ['stock-swing', 'golfpride-tour-velvet', 'golfpride-mcc', 'golfpride-cp2-wrap', 'lamkin-crossline', 'lamkin-utx', 'winn-dri-tac', 'winn-excel',
    'superstroke-s-tech', 'superstroke-cross-comfort', 'iomic-sticky-2-3', 'ping-dyla-wired',
    'stock-putter', 'golfpride-pro-only', 'golfpride-tour-snsr', 'lamkin-sink-fit', 'lamkin-deep-etched', 'superstroke-zenergy-tour', 'superstroke-zenergy-flatso',
    'superstroke-zenergy-pistol-gt', 'lab-press-ii-1-5', 'lab-press-ii-3', 'lab-press-pistol', 'winn-pistol', 'winn-jumbo', 'odyssey-stroke-lab-pistol', 'scotty-cameron-pistolero', 'garsen-quad-tour'];
  const shaftKind = (h) => (h.kind === 'putter' ? 'putter' : h.kind === 'wood' ? 'wood' : 'iron');
  const fitsHead = (s, h, slot) => s && s.kind === shaftKind(h) && (!s.only || s.only === h.maker) && (!s.hybrid || slot === '4H') && (!s.wedge || h.kind === 'wedge');
  const shaftHi = (s) => (s.fx.launchDelta || 0) + 4 * ((s.fx.spinMul || 1) - 1);   // how high and spinny it flies
  const flexSet = (list) => { const o = new Set(); for (const s of list) for (const k of Object.keys(s.flexes)) o.add(Math.round(s.flexes[k].flex)); return o; };
  // the shop's shafts for a head in a slot: [{ id, why }] with why 'stock' | 'higher' | 'lower' | 'flex' | 'yours'
  function shopShafts(h, slot, cur) {
    const old = shaftsFor(h, slot), stock = old.stock.map((id) => SHAFT[id]).filter((s) => fitsHead(s, h, slot) || h.shafts.indexOf(s.id) >= 0);
    const main = (MAIN_SHAFTS[shaftKind(h)] || []).map((id) => SHAFT[id]).filter((s) => s && fitsHead(s, h, slot) && stock.indexOf(s) < 0
      && (h.kind === 'wedge' ? !!s.wedge : !s.wedge));   // wedges: stock or wedge shafts; irons: no wedge-only shafts
    const out = [], have = (s) => out.some((o) => o.id === s.id);
    if (stock[0]) out.push({ id: stock[0].id, why: 'stock' });
    if (h.kind !== 'putter' && stock[0]) {
      const p0 = shaftHi(stock[0]);
      const side = (dir) => {
        const ok = (s) => !have(s) && (dir > 0 ? shaftHi(s) > p0 + 0.15 : shaftHi(s) < p0 - 0.15);
        const best = (list) => list.filter(ok).sort((a, b) => dir * (shaftHi(b) - shaftHi(a)))[0];
        return best(stock) || best(main);
      };
      const hi = side(1); if (hi) out.push({ id: hi.id, why: 'higher' });
      const lo = side(-1); if (lo) out.push({ id: lo.id, why: 'lower' });
    }
    for (const s of stock.concat(main)) { if (out.length >= 3) break; if (!have(s)) out.push({ id: s.id, why: 'stock' }); }
    // every flex the full list had stays on offer
    if (h.kind !== 'putter') {
      const all = flexSet(stock.concat(h.kind === 'wedge' ? main : old.more)), got = () => flexSet(out.map((o) => SHAFT[o.id]));
      for (let n = 0; n < 2; n++) {
        const g = got(), miss = [...all].filter((f) => !g.has(f)); if (!miss.length) break;
        const pool = stock.concat(main, old.more).filter((s) => !have(s));
        let best = null, bn = 0;
        for (const s of pool) { const fs = flexSet([s]), k = miss.filter((f) => fs.has(f)).length; if (k > bn) { bn = k; best = s; } }
        if (!best) break;
        out.push({ id: best.id, why: 'flex' });
      }
    }
    if (cur && SHAFT[cur] && !out.some((o) => o.id === cur)) out.push({ id: cur, why: 'yours' });
    return out;
  }
  // the shop's grips for a head (main models only), plus the one on your club
  function shopGrips(h, cur) {
    const list = gripsFor(h).filter((g) => MAIN_GRIPS.indexOf(g.id) >= 0);
    if (cur && GRIP[cur] && list.indexOf(GRIP[cur]) < 0 && GRIP[cur].kind === (h.kind === 'putter' ? 'putter' : 'swing')) list.push(GRIP[cur]);
    return list;
  }
  /* ---------- career round: what a club does for you, in plain words, and whether it suits you ---------- */
  // perks(fx, h): up to three short phrases from the club's numbers as built (clubFx at a 105 mph reference, so the speed
  // doesn't colour them), strongest first
  function perks(fx, h, slot) {
    if (!fx) return [];
    const out = [];
    if (h.kind === 'putter') {
      if (fx.torqueFree) out.push([3, 'Face stays square']);
      if (fx.puttDevMul <= 0.9) out.push([2.5, 'Holds its line']); else if (fx.puttDevMul <= 0.95) out.push([1.5, 'Starts putts on line']);
      if (fx.moi === 'high') out.push([2, 'Steady on mishits']); else if (fx.moi === 'low') out.push([1, 'Feels crisp, rewards a good stroke']);
      if (fx.speedNoiseMul != null && fx.speedNoiseMul <= 0.95) out.push([1.8, 'Rolls the right distance']);
      if (fx.lineMul > 1.03) out.push([1.2, 'Shows more of the line']);
    } else {
      const carry = fx.carryMul / speedMul(slot || h.slots[0], 105), kids = h.maker === 'uskids';
      if (kids) out.push([5, 'Built for a beginner’s swing']);
      if (carry >= 1.015) out.push([2 + (carry - 1) * 40, 'Goes farther']);
      if (fx.devMul <= 0.9 || fx.mishitKeep >= 0.955) out.push([2 + (0.95 - fx.devMul) * 10, 'Straighter on misses']);
      if (fx.launchDelta >= 0.8) out.push([1.5 + fx.launchDelta, 'Easier to get up']);
      if (fx.launchDelta <= -0.6 && fx.spinMul <= 0.96) out.push([1.5 - fx.launchDelta, 'Lower, boring flight']);
      if (fx.drawBias >= 0.03) out.push([1.8, 'Helps fight a slice']);
      if (fx.spinMul >= 1.05 && h.kind !== 'wood') out.push([1.5 + (fx.spinMul - 1) * 10, 'Stops quicker on greens']);   // a spinny driver is no perk
      if (fx.spinMul <= 0.94 && fx.launchDelta > -0.6) out.push([1.2, 'Less spin, more roll']);
      if (fx.curveMul >= 1.05) out.push([1.4, 'Easy to shape shots']);
      if ((fx.keeps && fx.keeps.sand >= 1.03) || (fx.lieFx && fx.lieFx.sand)) out.push([1.6, 'Good out of sand']);
      if (fx.keeps && fx.keeps.tight >= 1.03) out.push([1.4, 'Nips it off tight lies']);
      if (fx.maxCarry) out.push([3, 'Chips like a putt']);
      if (!out.length) out.push([1, carry < 0.99 ? 'Control over distance' : 'All-round']);
    }
    return out.sort((a, b) => b[0] - a[0]).slice(0, 3).map((q) => q[1]);
  }
  // the tiers each swing suits (driver carry): beginners and slow swings want help; fast swings can use a players club
  function tierFits(tier, ss) {
    if (tier === 'kids') return ss <= 80;
    if (ss < 85) return tier === 'super-game-improvement' || tier === 'game-improvement';
    if (ss < 97) return tier === 'game-improvement' || tier === 'super-game-improvement' || tier === 'players-distance';
    if (ss < 106) return tier !== 'super-game-improvement' && tier !== 'kids';
    return tier === 'players' || tier === 'tour' || tier === 'players-distance';
  }
  // is this head a good fit for you in this slot? { ok, why } where why is one plain sentence (Taylor asked how the shop knows):
  // built for your swing, and it either fills an empty slot, goes at least 3 yd farther than your club or is clearly more forgiving
  function goodFit(eq, h, slot, build) {
    if (!h || h.kind === 'putter' || h.hidden) return { ok: false, why: '' };
    if (!tierFits(h.tier, eq.ss)) return { ok: false, why: '' };
    const sl = slot || h.slots[0], b = Object.assign({ uid: 'x', item: h.id, slot: sl, shaft: (build && build.shaft) || h.shafts[0], flex: build && build.flex }, build || {});
    b.slot = sl; if (b.wb && typeof b.wb === 'object') b.wb = b.wb[sl]; if (b.lo && typeof b.lo === 'object') b.lo = b.lo[sl];
    const fx = clubFx(b, eq.ss), mine = slotClub(eq, sl), mfx = mine ? clubFx(mine, eq.ss) : null;
    if (!fx) return { ok: false, why: '' };
    const easy = h.tier === 'super-game-improvement' || h.tier === 'game-improvement' ? 'made to help a swing like yours' : 'made for a swing as fast as yours';
    if (!mfx) return { ok: true, why: 'It’s ' + easy + ' and fills the empty ' + SLOT_NAME[sl].toLowerCase() + ' slot in your bag.' };
    const base = E.BASE[SLOTS.indexOf(sl)].carry, d = base * (fx.carryMul - mfx.carryMul);
    if (d >= 3) return { ok: true, why: 'It’s ' + easy + ' and carries about ' + Math.round(d) + ' yd farther than your ' + SLOT_NAME[sl].toLowerCase() + '.' };
    if (fx.devMul <= mfx.devMul * 0.93 && d > -4) return { ok: true, why: 'It’s ' + easy + ' and keeps your misses straighter than your ' + SLOT_NAME[sl].toLowerCase() + '.' };
    return { ok: false, why: '' };
  }
  function bendRange(h) { return h.kind === 'wood' || h.kind === 'putter' ? 0 : h.forged ? 2 : 1; }
  function label(h) { return (h.maker === 'house' ? '' : Q.MAKERS[h.maker] + ' ') + h.name; }
  // one entry per slot for E.calibrateBag (null = empty), from the bag as it is or from a round's snapshot
  function bagSpec(eq) {
    const bl = ballOf(eq);
    return SLOTS.map((s) => { const c = slotClub(eq, s); return c ? withBall(clubFx(c, eq.ss), bl) : null; });
  }
  /* ---------- round 16.3: golf balls; round 27: the ball ladder ----------
     Everyone starts with the white Range Ball (it plays exactly as every ball did before). Round 27 (Taylor, Dec 28, F-033 / F-041):
     the balls are a ladder you climb with the tour. The pink U.S. Kids Golf 4 stays the prize for winning the Tennessee Junior PGA
     at Franklin Bridge and stays a good ball (straight and true), but it is no longer the best: each ball after it opens in the shop
     as you reach a later stop (opensAt, a tour stop index) and is a little better at spin or distance than the step before. The
     Titleist Pro V1 is the best you can buy; the green-jacket Pro V1x is only ever won, for winning the Masters. Effects stay small
     (about 2.4% carry at most). A ball you already own stays yours whatever the ladder says. Names are plain text, no marks */
  // looks: base colour, name and number colours, the printed name in plain text (each ball its own ordinary font: ff family, fw
  // weight, fs style, big size, sub a second line, arc the name arched over the number, mark 'b' a drawn sharp B; never a copy of a
  // maker's wordmark or logo), and optional putting lines either side of the name, an alignment track (three lines) or a flag. Real balls in their real colours; prices are one dozen at its 2026 list price in dollars (stymie.golf price chart; the Noodle
  // about $20, an estimate). The U.S. Kids Golf 4 and the green-jacket Pro V1x aren't sold: they're tour prizes
  const BALLS = [
    { id: 'range', name: 'Range Ball', maker: 'Range', coins: 0, opensAt: 0, tag: 'Practice', look: { base: '#f6f6f1', shade: '#d8d8cf', text: '#1c1c1c', num: '#1c1c1c', label: 'RANGE', no: '', ff: 'Archivo, sans-serif', fw: 800, big: 1.25 },
      blurb: 'The white range ball everyone starts with. It plays the way every ball always has.', fx: { carryMul: 1.0, spinMul: 1.0, devMul: 1.0, puttDevMul: 1.0 } },
    { id: 'uskids-4', name: 'U.S. Kids Golf', maker: 'U.S. Kids Golf', coins: 0, prize: 'tn-junior-pga', opensAt: 1, tag: 'Straight and true', look: { base: '#f0a3cb', shade: '#d982b0', text: '#2f4fb8', num: '#2f4fb8', label: 'U.S. Kids Golf', no: '4', flag: true, ff: 'Archivo, sans-serif', fw: 700 },
      blurb: 'The pink one with the flag and the blue 4. Your first prize: it flies straight and rolls true on the greens, with a touch more carry than a range ball.',
      fx: { carryMul: 1.006, spinMul: 1.015, devMul: 0.972, puttDevMul: 0.97 } },
    { id: 'tm-noodle', name: 'Noodle', maker: 'TaylorMade', coins: 20, opensAt: 2, tag: 'Long and soft', look: { base: '#f8f8f4', shade: '#d9d9d0', text: '#1c1c1c', num: '#c8312f', label: 'Noodle', no: '3', ff: "Pacifico, 'Marker Felt', cursive", fw: 400, big: 1.3 },
      blurb: 'Long and soft: more carry than the pink ball and less spin, so it runs out but checks up less.', fx: { carryMul: 1.011, spinMul: 0.975, devMul: 0.988, puttDevMul: 1.0 } },
    { id: 'bs-e6', name: 'Bridgestone e6', maker: 'Bridgestone', coins: 24, opensAt: 3, tag: 'Straight distance', look: { base: '#f8f8f4', shade: '#d9d9d0', text: '#1c1c1c', num: '#1c1c1c', label: 'B', no: '2', mark: 'b' },
      blurb: 'A plain white ball with a sharp black B. Built to go straight: low spin off the long clubs keeps it on line.', fx: { carryMul: 1.012, spinMul: 0.98, devMul: 0.978, puttDevMul: 0.99 } },
    { id: 'srixon-softfeel', name: 'Srixon Soft Feel', maker: 'Srixon', coins: 25, opensAt: 4, tag: 'Soft distance', look: { base: '#f8f8f4', shade: '#d9d9d0', text: '#1c1c1c', num: '#1c1c1c', label: 'SRIXON', sub: 'Soft Feel', no: '3', ff: 'Archivo, sans-serif', fw: 800 },
      blurb: 'Soft off the face and long: the most carry of the distance balls, with a little more grab on chips than the Noodle.', fx: { carryMul: 1.014, spinMul: 0.99, devMul: 0.978, puttDevMul: 0.985 } },
    { id: 'srixon-qstar-tour', name: 'Srixon Q-Star Tour', maker: 'Srixon', coins: 40, opensAt: 5, tag: 'Soft urethane', look: { base: '#f3e33a', shade: '#d4c425', text: '#1c1c1c', num: '#1c1c1c', label: 'Q-STAR TOUR', no: '1', ff: 'Archivo, sans-serif', fw: 800, fs: 'italic' },
      blurb: 'Tour yellow with a soft urethane cover: real spin into the greens, the first ball that beats the pink one at everything.', fx: { carryMul: 1.012, spinMul: 1.028, devMul: 0.97, puttDevMul: 0.968 } },
    { id: 'vice-tour', name: 'Vice Tour', maker: 'Vice', coins: 30, opensAt: 6, tag: 'Tour, white', look: { base: '#f8f8f4', shade: '#d9d9d0', text: '#1c1c1c', num: '#1c1c1c', label: 'Vice', no: '2', ff: "'Dancing Script', 'Snell Roundhand', cursive", fw: 700, big: 1.45 },
      blurb: 'The plain white Vice: a urethane tour cover for a bit more bite than the Q-Star.', fx: { carryMul: 1.013, spinMul: 1.034, devMul: 0.968, puttDevMul: 0.966 } },
    { id: 'cw-chrome-tt', name: 'Callaway Chrome Soft', maker: 'Callaway', coins: 58, opensAt: 7, tag: 'Tour, lines', look: { base: '#f8f8f4', shade: '#d9d9d0', text: '#1c1c1c', num: '#1c1c1c', label: 'Chrome Soft', no: '4', arc: true, track: ['#c8312f', '#2b4fb3', '#c8312f'], ff: "'Trebuchet MS', 'Liberation Sans', sans-serif", fw: 700, fs: 'italic' },
      blurb: 'The Chrome Soft with three lines round it: soft, long and spinny, and lining up the lines makes putts start truer.', fx: { carryMul: 1.015, spinMul: 1.04, devMul: 0.966, puttDevMul: 0.956 } },
    { id: 'vice-pro', name: 'Vice Pro', maker: 'Vice', coins: 40, opensAt: 8, tag: 'Tour, neon', look: { base: '#c9ef3a', shade: '#a8cc22', text: '#1c1c1c', num: '#1c1c1c', label: 'Vice Pro', no: '3', ff: "'Dancing Script', 'Snell Roundhand', cursive", fw: 700, big: 1.3 },
      blurb: 'Neon lime and a three-piece tour cover: more spin into greens than the Chrome Soft, without giving up distance.', fx: { carryMul: 1.016, spinMul: 1.046, devMul: 0.964, puttDevMul: 0.96 } },
    { id: 'tm-tp5', name: 'TaylorMade TP5', maker: 'TaylorMade', coins: 58, opensAt: 9, tag: 'Tour, five layers', look: { base: '#f8f8f4', shade: '#d9d9d0', text: '#1c1c1c', num: '#1c1c1c', label: 'TaylorMade', no: '5', lines: true, ff: "'Helvetica Neue', Arial, 'Liberation Sans', sans-serif", fw: 900 },
      blurb: 'Five layers: fast off the driver and soft with the wedges. A long putting line runs either side of the name.', fx: { carryMul: 1.019, spinMul: 1.05, devMul: 0.962, puttDevMul: 0.956 } },
    { id: 'tl-prov1', name: 'Titleist Pro V1', maker: 'Titleist', coins: 55, opensAt: 11, tag: 'The best you can buy', look: { base: '#f8f8f4', shade: '#d9d9d0', text: '#1c1c1c', num: '#1c1c1c', label: 'Titleist', sub: 'Pro V1', no: '1', ff: "Georgia, 'Times New Roman', 'Liberation Serif', serif", fw: 700, fs: 'italic', big: 1.2 },
      blurb: 'The tour standard and the best ball in the shop: long, very consistent, with lots of spin into the greens.', fx: { carryMul: 1.02, spinMul: 1.058, devMul: 0.957, puttDevMul: 0.952 } },
    { id: 'tl-prov1x', name: 'Titleist Pro V1x', maker: 'Titleist', coins: 0, prize: 'masters', opensAt: 15, tag: 'Green jacket', look: { base: '#f8f8f4', shade: '#d9d9d0', text: '#1c1c1c', num: '#1C6B44', label: 'Titleist', sub: 'Pro V1x', no: '2', track: ['#1C6B44', '#c9a74a', '#1C6B44'], ff: "Georgia, 'Times New Roman', 'Liberation Serif', serif", fw: 700, fs: 'italic', big: 1.2 },
      blurb: 'The green-jacket Pro V1x: green numbers and a green and gold line, only for Masters champions. The best ball in the game.', fx: { carryMul: 1.024, spinMul: 1.065, devMul: 0.95, puttDevMul: 0.946 } },
  ];
  const BALL = {}; for (const b of BALLS) BALL[b.id] = b;
  const ballOf = (eq) => BALL[eq && eq.ball] || BALLS[0];
  const ownsBall = (eq, id) => id === BALLS[0].id || ((eq && eq.balls) || []).indexOf(id) >= 0;
  function withBall(fx, bl) {
    if (!fx || !bl || bl === BALLS[0]) return fx;
    const f = Object.assign({}, fx), b = bl.fx;
    if (f.carryMul == null) { if (f.puttDevMul != null) f.puttDevMul *= b.puttDevMul; return f; }   // a putter
    f.carryMul *= b.carryMul; f.spinMul = (f.spinMul || 1) * b.spinMul; f.devMul = (f.devMul || 1) * b.devMul;
    return f;
  }
  function buyBall(save, id) {
    const eq = save.eq, b = BALL[id];
    if (!b) return 'Unknown ball';
    if (ownsBall(eq, id)) { eq.ball = id; return null; }
    if (b.prize) return 'Win it on the tour';
    if (!ballOpen(save, b)) return 'Not open yet';
    const price = b.coins;
    if (save.coins < price) return 'Not enough money';
    save.coins -= price; eq.balls = (eq.balls || []).concat(id); eq.ball = id;
    return null;
  }
  // round 27: a ball opens in the shop once the tour reaches its stop (save.career.open, a stop index; Developer mode opens them all)
  function ballOpen(save, b) { b = typeof b === 'string' ? BALL[b] : b; if (!b) return false; const o = save && save.career && save.career.open; return (b.opensAt || 0) <= (o || 0); }
  function giveBall(eq, id) { if (!BALL[id] || ownsBall(eq, id)) return false; eq.balls = (eq.balls || []).concat(id); return true; }
  function useBall(eq, id) { if (!BALL[id]) return 'Unknown ball'; if (!ownsBall(eq, id)) return 'Not yours yet'; eq.ball = id; return null; }
  function speedMuls(ss) { return SLOTS.map((s) => speedMul(s, ss)); }
  // a round keeps the bag it started with (Continue resumes it as it was): a snapshot of the clubs in play
  function snapshot(eq) {
    const bag = {}, inv = [];
    for (const s of SLOTS) { const c = slotClub(eq, s); bag[s] = c ? c.uid : null; if (c) inv.push(Object.assign({}, c)); }
    return { v: 1, ss: eq.ss, bag, inv, ball: eq.ball || null };
  }

  /* ---------- shop and bag actions (each returns an error string, or null when done) ---------- */
  function owned(eq, item, slot) { return eq.inv.some((c) => c.item === item && c.slot === slot); }
  function isKidsAddon(h) { return h.maker === 'uskids' && STARTER.indexOf(h.id) < 0; }
  // price of buying head h for these slots, with the first kids add-on free
  // price of buying head h for these slots (round 15: with the build's shaft, grip and finish, per club). Round 15: a club you
  // own can be bought again in another build (a second driver in another loft goes to the locker); `owned` only marks it
  function quote(eq, h, slots, build) {
    const todo = slots.slice();
    if (!todo.length) return { slots: todo, price: 0, extra: 0 };
    let price = priceFor(h, todo);
    if (eq.freeAddon && isKidsAddon(h) && todo.length === 1) price = 0;
    // career round: a sponsor's discount on its maker's clubs (eq.disc, set by the game from the deal; 'all': the home pro shop's)
    const dsc = eq.disc ? (eq.disc[h.maker] != null ? eq.disc[h.maker] : eq.disc.all || 0) : 0;
    if (dsc && h.maker !== 'uskids') price = Math.round(price * (1 - dsc));
    const b = build || {};
    const extra = todo.length * (shaftPrice(h, b.shaft) + (b.gr && b.gr !== 'stock-swing' && b.gr !== 'stock-putter' ? gripPrice(b.gr) : 0) + finishPrice(h, b.fin));
    return { slots: todo, price: price + extra, extra };
  }
  // build: { shaft, flex, lo, wb: { slot: code }, fin, spec, gr, gc, gs, pl, pn, hz, op }
  function buy(save, item, slots, shaftId, flex, build) {
    const eq = save.eq, h = HEAD[item];
    if (!h) return 'Unknown club';
    if (h.hidden) return 'Not for sale';
    slots = (slots || h.slots).filter((s) => h.slots.indexOf(s) >= 0);
    const b = Object.assign({}, build || {}, { shaft: shaftId || (build && build.shaft) || h.shafts[0] });
    const kind = h.kind === 'putter' ? 'putter' : h.kind === 'wood' ? 'wood' : 'iron', sh = SHAFT[b.shaft];
    if (!sh || sh.kind !== kind || (sh.only && sh.only !== h.maker)) return 'That shaft doesn’t fit this club';
    const q = quote(eq, h, slots, b);
    if (!q.slots.length) return 'Pick the clubs';
    if ((save.coins || 0) < q.price) return 'Not enough money';
    save.coins -= q.price;
    if (isKidsAddon(h) && q.price === 0) eq.freeAddon = false;
    const each = q.slots.length ? Math.round(q.price / q.slots.length) : 0, rounds = (save.stats && save.stats.rounds) || 0;
    for (const s of q.slots) {
      const bs = Object.assign({}, b); bs.wb = b.wb && typeof b.wb === 'object' ? b.wb[s] : b.wb;
      if (h.loftOpts && b.lo && typeof b.lo === 'object') bs.lo = b.lo[s]; else if (typeof b.lo !== 'number' || !h.loftOpts || !h.loftOpts[s] || h.loftOpts[s].indexOf(b.lo) < 0) delete bs.lo;
      eq.bag[s] = addClub(eq, item, s, b.shaft, flex || b.flex, each, rounds, 'shop', bs);   // straight into the bag; the old club goes to the locker
    }
    return null;
  }
  /* ---------- round 15: tuning an owned club ---------- */
  // the adjustable hosel and the weights are free; a bend is 15 coins a club; a grip is its price + 40; a putter fitting 90 (L.A.B.: free)
  function setHosel(eq, uid, lo, li) {
    const c = entry(eq, uid), h = c && HEAD[c.item], hz = h && h.adj && h.adj.hosel;
    if (!hz) return 'This club isn’t adjustable';
    if (hz.loft.indexOf(lo) < 0 || (li && (!hz.lie || hz.lie.indexOf(li) < 0))) return 'Not a setting';
    c.hz = lo || li ? { lo, li: li || 0 } : undefined; if (!c.hz) delete c.hz; return null;
  }
  function setOpt(eq, uid, group, key) {
    const c = entry(eq, uid), h = c && HEAD[c.item], g = h && h.adj && h.adj.opts && h.adj.opts.find((x) => x.k === group);
    if (!g || !g.opts.some((o) => o.k === key)) return 'Not a setting';
    c.op = Object.assign({}, c.op, { [group]: key }); return null;
  }
  function bend(save, uid, lo, li) {
    const c = entry(save.eq, uid), h = c && HEAD[c.item], r = h ? bendRange(h) : 0;
    if (!r) return 'This club can’t be bent';
    if (Math.abs(lo) > r || Math.abs(li) > r) return 'Bends go ±' + r + '° on this head';
    const was = c.bd || { lo: 0, li: 0 };
    if (was.lo === lo && was.li === li) return null;
    if ((save.coins || 0) < BEND) return 'Not enough money';
    save.coins -= BEND; if (lo || li) c.bd = { lo, li }; else delete c.bd; return null;
  }
  function regrip(save, uid, gr, gc, gs) {
    const c = entry(save.eq, uid), h = c && HEAD[c.item], g = GRIP[gr];
    if (!h || !g || g.kind !== (h.kind === 'putter' ? 'putter' : 'swing')) return 'That grip doesn’t fit';
    const cost = gripPrice(gr) + REGRIP_LABOR;
    if ((save.coins || 0) < cost) return 'Not enough money';
    save.coins -= cost; c.gr = gr; c.gc = gc || (g.colors[0] && g.colors[0].k); c.gs = gs || null; if (!c.gs) delete c.gs; return null;
  }
  function regripPrice(gr) { return gripPrice(gr) + REGRIP_LABOR; }
  function fitPutter(save, uid, len, lean) {
    const c = entry(save.eq, uid), h = c && HEAD[c.item];
    if (!h || h.kind !== 'putter' || h.maker === 'house') return 'Not a fitting putter';
    const cost = c.pf ? 0 : h.putter && h.putter.fit === 'lab' ? 0 : FIT_PUTTER;
    if ((save.coins || 0) < cost) return 'Not enough money';
    save.coins -= cost; c.pf = true; if (len) c.pl = len; if (lean != null) c.pn = lean; return null;
  }
  function fitPrice(h, c) { return c && c.pf ? 0 : h.putter && h.putter.fit === 'lab' ? 0 : FIT_PUTTER; }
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
    if (h.maker === 'uskids') return 15;   // career round: dollars
    if (h.maker === 'house') return 35;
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
  // a different shaft or flex: 60 coins labour, plus the shaft's price when it isn't one of the head's stock shafts (round 15: any shaft of the right kind)
  function reshaftPrice(h, shaftId) { return LABOR + shaftPrice(h, shaftId); }
  function reshaft(save, uid, shaftId, flex) {
    const eq = save.eq, c = entry(eq, uid);
    if (!c) return 'Not found';
    const h = HEAD[c.item], sh = SHAFT[shaftId], kind = h.kind === 'putter' ? 'putter' : h.kind === 'wood' ? 'wood' : 'iron';
    if (!sh || sh.kind !== kind || (sh.only && sh.only !== h.maker) || !sh.flexes[flex]) return 'Not offered';
    if (c.shaft === shaftId && c.flex === flex) return null;
    const cost = c.shaft === shaftId ? LABOR : reshaftPrice(h, shaftId);
    if ((save.coins || 0) < cost) return 'Not enough money';
    save.coins -= cost; c.shaft = shaftId; c.flex = flex; return null;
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
    SLOTS, PT, SLOT_NAME, HEAD, SHAFT, GRIP, GRIPS: Q.GRIPS || [], MAKERS: Q.MAKERS, HEADS: Q.HEADS, BEND, FIT_PUTTER, REGRIP_LABOR, KIDS_K,
    parseWedge, wedgeBuilds, wedgeDefault, grindFx, headLoft, stdLoft, gripOf, shaftsFor, gripsFor, bendRange, shaftPrice, gripPrice, finishPrice, reshaftPrice, regripPrice, fitPrice,
    setHosel, setOpt, bend, regrip, fitPutter, migrate15, STARTER, SS_NEW, SS_HOUSE, SS_CAP, LABOR, FIN,
    speedMul, speedMuls, kidsSpeedMul, driverYd, flexYd, SPEED_P, KIDS_FX, MAIN_SHAFTS, MAIN_GRIPS, shopShafts, shopGrips, perks, tierFits, goodFit, idealFlex, flexErr, flexFit, fitInfo, flexWindow, bestFlex, coinsFor, priceFor, quote,
    newEq, kidsEq, houseEq, upgSpent, refundFor, veteran, migrate, startKids,
    slotClub, entry, clubFx, bagSpec, snapshot, label, owned, isKidsAddon,
    buy, equip, unequip, sell, sellValue, reshaft, ssGain, growSS, finishBand, purse, prize,
    BALLS, BALL, ballOf, ownsBall, ballOpen, withBall, buyBall, useBall, giveBall,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Bag = api;
})(typeof window !== 'undefined' ? window : this);
