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
  // round 31: the four steps every brand's lineup sits on (bag.js STEP); a club's step, as a card shows it
  const stepWord = (h) => { const st = B.stepOf(h); return st == null ? (TIER[h.tier] || h.tier) : st === 0 ? 'Junior set' : B.STEP_NAME[st]; };
  const TIER_TRADE = { kids: 'Junior', 'game-improvement': 'Game improvement', 'super-game-improvement': 'Super game improvement', 'players-distance': 'Players distance', players: 'Players', tour: 'Tour' };
  const SH = { cat: 'DR', maker: 'all', era: 'new', open: null, sel: {}, tab: 'stats', alt: false, from: null, scroll: 0, det: false, what: 'new' };
  const ydOf = (y) => (yd() ? Math.round(y) + ' yd' : Math.round(y / E.M2YD) + ' m');
  // carry for one club the way it would be built (head, shaft; round 31: no swing speed or flex)
  function carryOf(item, slot, shaft, flex, build) {
    const fx = B.clubFx(Object.assign({ item, slot, shaft, flex }, build || {}));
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
  function perksOf(h, b, slot) { slot = slot || h.slots[0]; return B.perks(B.clubFx(buildFx(h, b, slot)), h, slot); }
  // round 31: a club against the one in your bag for its slot, in two plain words: "+12 yd · straighter" (null: nothing to compare)
  function vsYours(h, slot, b) {
    const eq = save.eq, mine = B.slotClub(eq, slot); if (!mine || h.kind === 'putter') return null;
    const mh = B.HEAD[mine.item]; if (!mh || mh.kind === 'putter') return null;
    if (mine.item === h.id) return 'In your bag';
    const fx = B.clubFx(buildFx(h, b, slot)), mf = B.clubFx(mine); if (!fx || !mf) return null;
    const d = E.BASE[B.SLOTS.indexOf(slot)].carry * (fx.carryMul - mf.carryMul), dy = yd() ? d : d / E.M2YD, r = fx.devMul / mf.devMul;
    // Taylor (Dec 28): "+38 on yours" was confusing, so it's said in words: "38 yd longer than your driver, but a bit wilder"
    const what = (B.SLOT_NAME[slot] || '').toLowerCase(), n = Math.round(Math.abs(dy)) + (yd() ? ' yd' : ' m');
    const dist = Math.abs(dy) < 2 ? 'About as long as your ' + what : n + (dy > 0 ? ' longer' : ' shorter') + ' than your ' + what;
    const up = Math.abs(dy) >= 2 && dy > 0;
    return dist + (r <= 0.93 ? (up ? ' and straighter' : ', but straighter') : r >= 1.07 ? (up ? ', but a bit wilder' : ' and a bit wilder') : (Math.abs(dy) < 2 ? ' and about as straight' : ', about as straight'));
  }
  function fitOf(h, slots, b) {
    const eq = save.eq, list = slots && slots.length ? slots : h.slots;
    const sl = list.find((x) => B.slotClub(eq, x)) || list[0];
    return B.goodFit(eq, h, sl, b ? buildFx(h, b, sl) : null);
  }
  // your driver's carry: how the game shows your swing speed (Taylor: no mph). With no driver in the bag, a plain adult driver's
  function myDriver() { const c = B.slotClub(save.eq, 'DR'); return c ? { yd: carryOf(c.item, 'DR', c.shaft, c.flex, c), own: true } : { yd: B.driverYd(), own: false }; }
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
      const fx = B.clubFx(Object.assign({ uid: 'x', item: h.id, slot: 'PT', shaft: (b && b.shaft) || h.shafts[0], flex: 'STD' }, b || {})), p = h.pfx;
      return [['Aim', cl((1.06 - fx.puttDevMul) / 0.3)], ['Pace', cl((1.06 - (fx.speedNoiseMul || 1)) / 0.26)], ['Stability', p.moi === 'high' ? 0.9 : p.moi === 'mid' ? 0.6 : 0.3], ['Torque-free', p.torqueFree ? 1 : 0.05]];
    }
    const slot = (b && b.slot && h.slots.indexOf(b.slot) >= 0 && b.slot) || h.slots[Math.floor(h.slots.length / 2)];
    const c = Object.assign({ uid: 'x', item: h.id, slot, shaft: h.shafts[0], flex: null }, b || {});
    c.slot = slot;
    if (b && b.wb && typeof b.wb === 'object') c.wb = b.wb[slot] || B.wedgeDefault(h, slot);
    else if (h.kind === 'wedge' && !(b && typeof b.wb === 'string')) c.wb = B.wedgeDefault(h, slot);
    if (b && b.lo && typeof b.lo === 'object') c.lo = b.lo[slot];
    const fx = B.clubFx(c) || h.fx, bb = B.bars(fx);
    // round 31: the four bars (Taylor: Golf Dreams' "different distances and spin forgiveness, and you can really notice it"), height on a club's page
    const out = [['Distance', bb.dist], ['Forgiveness', bb.forg], ['Spin', bb.spin], ['Shot shaping', bb.shape], ['Height', bb.height]];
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
  // small builders
  const elx = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  function chipRow(items, wrap) {   // items: [label, on, fn, extraClass, disabled]
    const r = elx('div', 'chips' + (wrap ? ' wrap' : ''));
    for (const [lb, on, fn, cls, dis, deco] of items) { const b = elx('button', 'chip' + (on ? ' on' : '') + (cls ? ' ' + cls : '')); b.textContent = lb; b.disabled = !!dis; if (deco) deco(b); b.onclick = (e) => { e.stopPropagation(); if (fn) { Snd.play('tick'); fn(); } }; r.appendChild(b); }
    return r;
  }
  const secH = (t, sub) => elx('div', 'sech', esc(t) + (sub ? ' <small>' + esc(sub) + '</small>' : ''));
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
    { const sp = sponsorNow(); if (sp && sp.item === 'ball' && B.BALL_BRAND[bl.maker] === sp.brand) pic.appendChild(elx('span', 'rk-sp', 'Sponsor')); }
    el.appendChild(pic);
    el.appendChild(elx('div', 'rk-nm', esc(bl.name)));
    el.appendChild(elx('div', 'rk-sub', esc(bl.maker + ' · ' + bl.tag)));
    el.appendChild(elx('div', 'rk-mini', barsHTML(ballStats(bl).slice(0, 3), null, true)));
    const shut = !own && !bl.prize && !B.ballOpen(save, bl);   // round 27: the ladder
    if (shut) el.classList.add('shut');
    el.appendChild(elx('div', 'rk-price' + (shut ? ' shut' : ''), bl.prize ? 'Tour prize' : shut ? 'Opens at ' + esc(stopShort(bl.opensAt)) : coinHTML + (bl.coins ? fmtN(B.ballPrice(eq, bl)) + (B.ballPrice(eq, bl) < bl.coins ? ' <s>' + fmtN(bl.coins) + '</s>' : '') : 'Free')));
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
    const bar = elx('div', 'rk-buybar'), buyB = elx('button', 'buy'), price = B.ballPrice(eq, bl);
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
      box.appendChild(elx('p', 'rk-note', 'Each ball up the shelf is a little better and costs more. Prices are for a dozen. The pink U.S. Kids Golf 4 and the green-jacket Pro V1x are won, not bought. A ball is yours to keep once bought, and the one in play counts on every shot.'));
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
    // round 31: browse by what a club does as well as by brand (Taylor: different clubs, different distance, spin and forgiveness)
    if (SH.cat !== 'PT') { const sel = elx('select', 'gsel rk-sort');
      for (const [k, nm] of WHAT) { const o = elx('option'); o.value = k; o.textContent = 'Show: ' + nm; o.selected = SH.what === k; sel.appendChild(o); }
      sel.onchange = () => { SH.what = sel.value; Snd.play('tick'); renderShop(); };
      box.appendChild(sel); }
    let shown = 0;
    for (const [, nm, slots] of groups) {
      let list = B.HEADS.filter((h) => !h.hidden && (SH.maker === 'all' ? SHOP_MAKERS.indexOf(h.maker) > 0 : h.maker === SH.maker) && slots.indexOf(mainSlot(h)) >= 0 && (SH.era === 'old' ? !!h.prev : !h.prev))
        .sort((a, b) => ((B.stepOf(a) || 0) - (B.stepOf(b) || 0)) || (b.year - a.year) || (SH.maker === 'all' && a.maker !== b.maker ? (SHOP_MAKERS.indexOf(a.maker) - SHOP_MAKERS.indexOf(b.maker)) : 0) || (a.line < b.line ? -1 : a.line > b.line ? 1 : 0));
      list = whatSort(list);
      if (!list.length) continue;
      box.appendChild(elx('div', 'rk-h', esc(nm)));
      // round 31: in step order the clubs sit under their step, so the ladder reads at a glance (Taylor: the shop was "confusing and overwhelming")
      const steps = SH.what === 'new' && slots.indexOf('PT') < 0 ? [...new Set(list.map((h) => B.stepOf(h)))] : [null];
      for (const st of steps) {
        const part = st == null ? list : list.filter((h) => B.stepOf(h) === st);
        if (st != null && STEP_BLURB[st]) box.appendChild(elx('div', 'rk-stepH', '<b>' + esc(B.STEP_NAME[st]) + '</b> ' + esc(STEP_BLURB[st])));
        const grid = elx('div', 'rk-grid');
        for (const h of part) grid.appendChild(shopCard(h));
        box.appendChild(grid);
      }
      shown += list.length;
    }
    if (!shown) box.appendChild(elx('p', 'rk-note', SH.maker === 'lab' ? 'L.A.B. Golf makes putters only.' : 'Nothing here' + (SH.era === 'old' ? ' from earlier years.' : '.')));
    if (msg) box.appendChild(elx('p', 'rk-note', esc(msg)));
  }
  // the "what it does" chips: each sorts the clubs by that trait (Fights a slice shows only the clubs that do); Step keeps the
  // lineup order, easiest step first. Putters keep their order
  // round 31: the step headings and the sort menu (styled here: game.src.html belonged to another round while this was built)
  // round 31: the sponsor's signature item wears a small badge, in the shop and in My Bag
  { const st = document.createElement('style'); st.textContent = '.rk-nml i.sp,.rk-tt i.sp{font-style:normal;font-size:.68em;font-weight:700;letter-spacing:.06em;text-transform:uppercase;background:#c9a227;color:#1b1b1b;border-radius:4px;padding:1px 5px;margin-left:6px;vertical-align:1px}#letterBody .cta.ghost{color:#1f3a2b;border:2px solid #1f3a2b;background:transparent}.rk-pic .rk-sp{position:absolute;left:6px;top:6px;font-size:10px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;background:#c9a227;color:#1b1b1b;border-radius:4px;padding:2px 6px}'; document.head.appendChild(st); }
  // the sponsor deal in play: { brand, item } (none for the home pro shop or no deal)
  function sponsorNow() { const c = save.career, sp = c && c.sponsor, C = window.Career; if (!sp || !C || C.TIERS[sp.tier].home) return null; return { brand: sp.brand, item: C.dealItem(sp) }; }
  // is this head the kind of thing the deal asks you to carry (any model of the brand's drivers, iron sets or putters)
  function isSponsorKind(h) {
    const sp = sponsorNow(); if (!sp || !h || h.maker !== sp.brand) return false;
    if (sp.item === 'driver') return h.slots.indexOf('DR') >= 0;
    if (sp.item === 'irons') return h.kind === 'iron' && h.slots.length > 1;
    if (sp.item === 'putter') return h.kind === 'putter';
    return false;
  }
  const SP_BADGE = '<i class="sp">Sponsor</i>';
  { const st = document.createElement('style'); st.textContent = '.rk-yr .n i.br,.rk-nml i.br{font-style:normal;font-size:.78em;letter-spacing:.06em;text-transform:uppercase;opacity:.65;margin-right:5px}.rk-stepH{margin:14px 2px 8px;font:600 13px var(--f-body);color:var(--cr2);opacity:.92}.rk-stepH b{color:var(--gold);font-weight:800;margin-right:6px}.rk-sort{margin:4px 0 2px}'; document.head.appendChild(st); }
  const STEP_BLURB = { 1: 'The most forgiving, and the shortest', 2: 'Forgiving, and longer', 3: 'Longer, but misses cost more', 4: 'Longest on a good strike, least forgiving' };
  const WHAT = [['new', 'easiest first'], ['long', 'longest first'], ['straight', 'straightest first'], ['spin', 'most spin first'], ['draw', 'fights a slice'], ['low', 'low and running first']];
  function whatSort(list) {
    if (SH.what === 'new') return list;
    const fxOf = (h) => { if (h.kind === 'putter') return null; const sl = mainSlot(h); return B.clubFx(buildFx(h, null, sl)); };
    const v = new Map(); for (const h of list) v.set(h, fxOf(h));
    const key = { long: (f) => -f.carryMul, straight: (f) => f.devMul - (f.mishitKeep - 0.9), spin: (f) => -f.spinMul, draw: (f) => -f.drawBias, low: (f) => f.spinMul + f.launchDelta / 10 }[SH.what];
    let out = list.filter((h) => v.get(h));
    if (SH.what === 'draw') out = out.filter((h) => v.get(h).drawBias >= 0.03);
    return out.sort((a, b) => key(v.get(a)) - key(v.get(b)));
  }
  function shopCard(h) {
    const eq = save.eq, el = elx('button', 'rk-card citem'), own = h.slots.some((x) => B.owned(eq, h.id, x)), one = B.unitPrice(h), slot = mainSlot(h);
    const pic = elx('div', 'rk-pic'), im = elx('img'); im.alt = ''; pic.appendChild(im);
    if (own) pic.appendChild(elx('span', 'rk-own', 'In your bag'));
    else if (fitOf(h).ok) pic.appendChild(elx('span', 'rk-good', 'Good fit for you'));
    if (isSponsorKind(h)) pic.appendChild(elx('span', 'rk-sp', 'Sponsor'));
    lazyPic(im, h, slot, {}, picView(h, false), 150);
    el.appendChild(pic);
    el.appendChild(elx('div', 'rk-brand', esc(B.MAKERS[h.maker] || '')));   // career round (Taylor F-029): the brand on every card, in every list
    el.appendChild(elx('div', 'rk-nm', esc(h.name)));
    el.appendChild(elx('div', 'rk-sub', esc(kindName(h) + ' · ' + stepWord(h))));
    // round 31: the club's one line first, then how it compares with yours, then the four bars with a mark for your club
    { const pk = perksOf(h, null, slot)[0]; if (pk) el.appendChild(elx('div', 'rk-perk', esc(pk))); }
    { const vs = vsYours(h, slot); if (vs) el.appendChild(elx('div', 'rk-for', esc(vs))); else { const f = forOf(h); if (f) el.appendChild(elx('div', 'rk-for', esc(f))); } }
    el.appendChild(elx('div', 'rk-mini', barsHTML(statsFor(h, { slot }).slice(0, 4), null, true)));
    { const d = eq.disc && h.maker !== 'uskids' ? (eq.disc[h.maker] != null ? eq.disc[h.maker] : eq.disc.all || 0) : 0, each = Math.round(one * (1 - d));   // review fix: the sponsor's price on the card too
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
    const sh = B.SHAFT[sel.shaft]; if (!sel.flex || !sh.flexes[sel.flex]) sel.flex = B.bestFlex(sh);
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
    nm.appendChild(elx('p', '', esc([B.MAKERS[h.maker], kindName(h), stepWord(h)].concat(h.slots.some((x) => B.owned(eq, h.id, x)) ? ['In your bag'] : []).join(' · '))));

    const pk = perksOf(h, build, rep);
    if (pk.length) nm.appendChild(elx('div', 'rk-perks', pk.map((t) => '<span>' + esc(t) + '</span>').join('')));
    // round 31: what the club trades for its strength, in a few words ("Long, but misses go wider")
    { const ch = B.character(h); if (ch && / but /.test(ch)) nm.appendChild(elx('p', 'rk-forl', esc(ch))); }
    { const f = forOf(h, true); if (f) nm.appendChild(elx('p', 'rk-forl', esc(f))); }   // career round: what the club is for
    top.appendChild(nm);
    if (h.kind !== 'putter') {
      const cy = carryOf(h.id, rep, sel.shaft, sel.flex, bAt(rep)), oc = B.slotClub(eq, rep);
      const ocy = oc ? carryOf(oc.item, rep, oc.shaft, oc.flex, oc) : null, d = cy != null && ocy != null ? (yd() ? cy - ocy : (cy - ocy) / E.M2YD) : null;
      const what = sel.slots.length > 1 ? B.SLOT_NAME[showSlot(h, rep)] || showSlot(h, rep) : '';
      top.appendChild(elx('div', 'rk-carry', (cy ? ydOf(cy) : '–') + '<small>' + esc(what ? what.toLowerCase() + ' · ' : '') + (d == null ? 'fills a gap' : Math.abs(d) < 1 ? 'same as yours' : Math.round(Math.abs(d)) + (yd() ? ' yd ' : ' m ') + (d > 0 ? 'longer' : 'shorter') + ' than yours') + '</small>'));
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
      x.appendChild(elx('div', 'note', 'Pick the shaft and grip under Build: the bars and the carry follow.'));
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
      if (nw) rows.push({ sl: showSlot(h, sl), br: brandOf(h), nm: shortName(h), y: carryOf(h.id, sl, sel.shaft, sel.flex, bAt(sl)), nw: true, was: old });
      else if (c) rows.push({ sl: c.slot === '4H' && B.HEAD[c.item].kind === 'iron' && B.HEAD[c.item].slots.length > 1 ? '4I' : sl, br: brandOf(B.HEAD[c.item]), nm: shortName(B.HEAD[c.item], c), y: old });
    }
    rows.sort((a, b) => (b.y || 0) - (a.y || 0));
    const u = (y) => (yd() ? y : y / E.M2YD), el = elx('div', 'rk-yl');
    let html = '<div class="rk-ylh">Your bag' + (slots.length ? ' with ' + (slots.length > 1 ? 'these' : 'this one') : '') + '</div>';
    rows.forEach((r, i) => {
      if (i) { const g = u(rows[i - 1].y) - u(r.y); if (g >= 20) html += '<div class="rk-gap">' + Math.round(g) + (yd() ? ' yd' : ' m') + ' gap</div>'; }
      const d = r.nw && r.was != null ? u(r.y) - u(r.was) : null;
      html += '<div class="rk-yr' + (r.nw ? ' new' : '') + '"><span class="s">' + esc(r.sl) + '</span><span class="n">' + (r.br ? '<i class="br">' + esc(r.br) + '</i>' : '') + esc(r.nm) +
        (r.nw ? '<small>' + (d == null ? 'new club' : Math.abs(d) < 0.5 ? 'same as yours' : Math.round(Math.abs(d)) + (d > 0 ? ' longer' : ' shorter')) + '</small>' : '') + '</span><b>' + Math.round(u(r.y)) + '</b></div>';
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
    if (h.finishes && h.finishes.length > 1) more.push(() => { x.appendChild(secH('Finish')); x.appendChild(chipRow(h.finishes.map((f) => [f.name + (f.usd ? ' +' + money(B.coinsFor(f.usd)) : ''), sel.fin === f.k, () => { sel.fin = f.k; rr(); }]), true)); });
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
    detToggle(x, det, () => { SH.det = !SH.det; rr(); }, h.kind === 'putter' ? 'finish and grip colour' : h.kind === 'wedge' ? 'lofts, grinds and finish' : 'lofts, finish and grip colour');
    if (h.kind !== 'putter') x.appendChild(carriesEl(h, sel, bAt));
  }
  // shafts (round 31, Taylor: "1 or 2 from each brand"): the head's stock shaft (free), then one or two from each shaft maker, each
  // flying higher or lower (bag.js shopShafts). No flex to pick: there is no swing speed to fit any more. Weights under Details
  const SHAFT_WHY = { stock: 'Stock', higher: 'Higher flight', lower: 'Lower, flatter', mid: 'Middle flight', yours: 'Yours' };
  function shaftSection(x, h, slot, sel, rr, owned, det) {
    const cur = sel.shaft, list = B.shopShafts(h, slot, cur), stock = (id) => h.shafts.indexOf(id) >= 0;
    const pick = (id) => { if (owned) owned.pick(id, null); else { sel.shaft = id; sel.flex = null; rr(); } };
    x.appendChild(secH('Shaft', h.kind === 'putter' ? '' : 'a higher one is easier to get up and stops sooner; a lower one flies flatter and runs'));
    const s = elx('select', 'gsel');
    for (const o of list) { const s2 = B.SHAFT[o.id], nm = s2.maker === 'Stock' || s2.model.indexOf(s2.maker) === 0 ? s2.model : s2.maker + ' ' + s2.model, op = elx('option'); op.value = o.id;
      op.textContent = (h.kind === 'putter' ? '' : SHAFT_WHY[o.why] + ' · ') + nm + (det ? ' · ' + (Object.values(s2.flexes)[0] || {}).g + ' g' : '') + (stock(o.id) || (owned && o.id === owned.c.shaft) ? '' : ' · +' + money(B.shaftPrice(h, o.id)));
      op.selected = o.id === cur; s.appendChild(op); }
    s.onclick = (e) => e.stopPropagation();
    s.onchange = () => { Snd.play('tick'); pick(s.value); };
    x.appendChild(s);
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
    if (det && g && g.colors && g.colors.length > 1) x.appendChild(chipRow(g.colors.map((c) => [c.name, (sel.gc || g.colors[0].k) === c.k, () => { sel.gc = c.k; rr(); }, 'sw', false, (b) => { b.style.setProperty('--sw', hex6(c.base)); b.style.setProperty('--sb', hex6(c.band)); }]), true));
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
      c, flex: c.flex, pick: (id, fk) => { const sh = B.SHAFT[id]; done(B.reshaft(save, c.uid, id, fk || (sh.kind === 'putter' ? 'STD' : B.bestFlex(sh))), 'Re-shafted.'); },
    }, det);
    x.appendChild(elx('div', 'note', 'A new shaft is ' + money(B.LABOR) + ' to fit, plus the shaft if it isn’t stock.'));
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
    const eq = save.eq;
    $('bCoins').textContent = fmtN(save.coins);
    picReset();
    if (BG.open) { renderBagClub(BG.open, msg); return; }
    $('bSign').textContent = 'My Bag'; $('bCase').hidden = true; $('bagClub').hidden = true; $('bagMain').hidden = false; $('bSpeedRow').hidden = false;
    // your driver's carry (round 31: the clubs set your distance, so there is no swing speed or flex chart any more)
    const dv = myDriver(), uu = (y) => Math.round(yd() ? y : y / E.M2YD);
    $('bSpeed').innerHTML = '<small>' + (dv.own ? 'Your driver' : 'A driver') + '</small><b>' + uu(dv.yd) + '</b>' + (yd() ? 'yd' : 'm');
    $('bFlex').innerHTML = ''; $('bFlex').hidden = true;
    { const dc = B.slotClub(eq, 'DR'), dh = dc && B.HEAD[dc.item], st = dh ? B.stepOf(dh) : null;
      $('bSpeedNote').textContent = st === 0 ? 'You’re on the U.S. Kids starter set. Better clubs from the Pro Shop go farther.' : 'Your clubs and ball set your distance. Better clubs from the Pro Shop go farther.'; }
    $('bRoundNote').hidden = !save.round;
    // the range's scale: 0 to a little past the longest club, yardage boards every 50
    const carries = B.SLOTS.map((sl, i) => { const c = B.slotClub(eq, sl); return c && B.HEAD[c.item].kind !== 'putter' ? carryOf(c.item, c.slot, c.shaft, c.flex, c) : sl === 'PT' ? null : gapTo(i); });
    const u = (y) => (yd() ? y : y / E.M2YD), maxU = Math.max(yd() ? 260 : 240, Math.ceil(u(Math.max(...carries.filter((v) => v != null))) * 1.06 / 10) * 10);
    const lines = [], boards = [];
    for (let v = 50; v < maxU; v += 50) { const p = (v / maxU * 100).toFixed(2); lines.push('<i style="left:' + p + '%"></i>'); boards.push('<span style="left:' + p + '%">' + v + '</span>'); }
    // round 31 (Taylor: the grid lines were "just too much information"): no yardage boards or lines, just each club's bar and number
    $('bLines').innerHTML = ''; $('bBoards').innerHTML = ''; $('bLines').hidden = true; $('bBoards').hidden = true; void lines; void boards;
    { const bl = B.ballOf(eq), r = $('bBall'); r.innerHTML = '';
      const im = elx('img'); im.alt = ''; const u = ballPic(bl, picPx(34)); if (u) im.src = u; r.appendChild(im);
      const sp = sponsorNow();
      r.appendChild(elx('span', 'rk-tt', '<small>Ball in play</small><b>' + esc(bl.name) + '</b>' + (sp && sp.item === 'ball' && B.BALL_BRAND[bl.maker] === sp.brand ? SP_BADGE : '')));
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
    return hi && lo ? (hi + lo) / 2 : E.BASE[i].carry * 0.8;
  }
  // round 31 (Taylor: "Qi4D Max Lite" alone is unclear): the brand as a small line above the model, wherever clubs are listed
  const brandOf = (h) => (h.maker === 'house' ? '' : (B.MAKERS[h.maker] || '').replace(/ Golf$/, ''));
  // a club's name for a list row (its slot is on the row's badge): the model without its club word, or for a club with no model (the
  // U.S. Kids set, Taylor: "just say U.S. Kids driver") the club itself
  function shortName(h, c) {
    let n = h.name.replace(/\s+(Irons?|Wedges?|Driver|Fairway|Hybrid|Putter)$/i, '');
    if (h.maker === 'uskids' || !n) n = h.name;
    if (h.kind === 'wedge' && h.maker !== 'uskids' && c && typeof c.wb === 'string') { const p = B.parseWedge(c.wb); if (p && p.loft) n = p.loft + '° ' + n; }
    return n;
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
      const h = B.HEAD[c.item];
      const lab = sl === '4H' && h.kind === 'iron' && h.slots.length > 1 ? '4I' : sl;
      const th = elx('span', 'rk-th'), im = elx('img'); im.alt = ''; th.appendChild(im);
      lazyPic(im, h, sl, { shaft: c.shaft, flex: c.flex, wb: c.wb, lo: c.lo, fin: c.fin, gr: c.gr, gc: c.gc, gs: c.gs }, picView(h, false), 40);
      el.appendChild(elx('span', 'rk-slot', lab));
      el.appendChild(th);
      const lane = elx('span', 'rk-lane');
      // round 27 (F-034): the name sits above the bar, the lane's full width, so a long name in a short bar is never cut
      lane.className = 'rk-lane two';
      const sp = sponsorNow(), spOn = sp && B.sponsorSlots(eq, sp.brand, sp.item).indexOf(sl) >= 0;
      const nmHTML = '<span class="rk-nml">' + (brandOf(h) ? '<i class="br">' + esc(brandOf(h)) + '</i> ' : '') + esc(shortName(h, c)) + (spOn ? SP_BADGE : '') + '</span>';
      if (h.kind === 'putter') lane.innerHTML = nmHTML + '<span class="rk-fly pt"><b>Putter</b></span>';
      else {
        const cy = ydOf(carryOf(c.item, sl, c.shaft, c.flex, c)).replace(/ (yd|m)$/, '');
        lane.innerHTML = nmHTML + '<span class="rk-fly' + (frac < 0.3 ? ' short' : '') + '" style="width:' + pct + '"><b>' + cy + '</b></span>';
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
      nm.appendChild(elx('p', '', esc(h.kind === 'putter' ? (h.pfx.torqueFree ? 'Face stays square · ' : '') + (h.pfx.moi === 'high' ? 'Steady on mishits' : h.pfx.moi === 'low' ? 'Blade feel' : 'Mid-size head') : stepWord(h) + ' · ' + sh.maker + ' ' + sh.model)));
      { const ch = B.character(h); if (ch && h.kind !== 'putter') nm.appendChild(elx('p', 'rk-forl', '<b>' + esc(ch) + '</b>')); }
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
      $('nText').textContent = 'You start with a U.S. Kids set: driver, 4 hybrid, 6 and 8 irons, pitching and sand wedges, and a putter. Earn prize money and buy longer clubs and better balls in the Pro Shop.';
      $('nKeep').textContent = 'Let’s go'; $('nKids').hidden = true; $('nKidsNote').hidden = true;
    } else if (n.kind === 'kids15') {   // round 15: the House set retired; everyone plays up from the kids set
      $('nTitle').textContent = 'Back to the kids set';
      $('nText').textContent = 'Everyone now starts with the U.S. Kids set, so your House clubs are gone' + (n.kept ? ' and the clubs you bought stay in your bag' : '') + '. Your money and results stay. Win prize money and fill the bag from the Pro Shop: every club from Titleist, PING, TaylorMade, Callaway and L.A.B. Golf is there.';
      $('nKeep').textContent = 'Let’s go'; $('nKids').hidden = true; $('nKidsNote').hidden = true;
    } else {
      $('nTitle').textContent = 'Upgrades are now clubs';
      $('nText').textContent = (n.refund ? 'Your upgrades became money: +' + money(n.refund) + ' (110% of what you spent). ' : '') + 'You start with the U.S. Kids set and buy your way into adult clubs. You keep your money and results. Buy real clubs in the Pro Shop.';
      $('nKeep').textContent = 'Let’s go'; $('nKids').hidden = true; $('nKidsNote').hidden = true;
    }
    showScreen('scrNotice');
  }
  $('nKeep').addEventListener('click', () => { Snd.init(); Snd.play('tick'); migrateNote = null; renderMenu(); showScreen('scrMenu'); });
  $('nKids').addEventListener('click', () => {
    if (!confirm('Start over with the U.S. Kids set? The House set goes. Your money and results stay.')) return;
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

