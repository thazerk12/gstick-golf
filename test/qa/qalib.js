// Round 32: the AI playtest team's shared helpers (see test/qa/README.md).
// Builds on the robot kit (test/kit/lib.js): the same browser, server, Report and build info.
'use strict';
const path = require('path'), fs = require('fs');
const K = require('../kit/lib.js');

// Pillars of qa/TASTE.md (project folder). Every finding names one.
const PILLARS = {
  ship: 'Looks like it shipped', golf: 'Feels like real golf', fluid: 'Alive and fluid', clear: 'Clear at a glance',
  earn: 'Progress you earn', solid: 'Rock solid', time: 'Respects your time',
};
// Our severities map onto the kit's (blocker=high, fix=med, polish=low, note=info)
const SEV = { blocker: 'high', fix: 'med', polish: 'low', note: 'info' };

function args(name) {
  const o = K.args(name);
  const xi = (k, d) => { const i = o.extra.indexOf(k); return i >= 0 ? o.extra[i + 1] : d; };
  o.xi = xi; o.has = (k) => o.extra.includes(k);
  return o;
}

// One finding: pillar, sev (blocker|fix|polish|note), id, what (plain English), where, img / strip, numbers
class QAReport extends K.Report {
  add(pillar, sev, id, what, extra) {
    if (!PILLARS[pillar]) throw new Error('unknown pillar ' + pillar);
    return this.find(SEV[sev] || sev, id, what, Object.assign({ pillar, qsev: sev }, extra || {}));
  }
  // captures for the reviewers: { file, area, where, moment, note }
  cap(c) { (this.r.captures = this.r.captures || []).push(c); return c; }
}

// In-page: text and box checks on whatever shows now (from the kit's layout tester, round 19/24)
const CHECK = () => {
  const vw = innerWidth, vh = innerHeight, out = { overlap: [], overflow: [], offscreen: [], words: 0, buttons: 0 };
  const vis = (el) => { if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false; let op = 1; for (let e = el; e; e = e.parentElement) op *= +getComputedStyle(e).opacity; return op > 0.15; };
  const name = (el) => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '')) + (el.id ? '' : (el.closest('[id]') ? ' in #' + el.closest('[id]').id : ''));
  const txt = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const W = [];
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el); if (cs.position !== 'absolute' && cs.position !== 'fixed') continue;
    if (el.tagName === 'CANVAS' || !vis(el)) continue;
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.width * r.height > vw * vh * 0.5) continue;
    if (cs.pointerEvents === 'none' && !txt(el) && !el.querySelector('svg,img')) continue;
    W.push({ el, r });
  }
  for (let i = 0; i < W.length; i++) for (let j = i + 1; j < W.length; j++) {
    const a = W[i], b = W[j]; if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const x = Math.max(0, Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left)), y = Math.max(0, Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top)), ar = x * y;
    const small = Math.min(a.r.width * a.r.height, b.r.width * b.r.height);
    if (ar > 30 && ar > 0.15 * small) out.overlap.push({ a: name(a.el), at: txt(a.el), b: name(b.el), bt: txt(b.el), px: Math.round(ar), share: Math.round(ar / small * 100) / 100 });
  }
  for (const { el, r } of W) if (getComputedStyle(el).position === 'fixed' || el.closest('#hudTop,#hudBot')) { if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) out.offscreen.push({ el: name(el), t: txt(el), r: [r.left, r.top, r.right, r.bottom].map(Math.round) }); }
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), rg = document.createRange(); let n;
  const seen = new Set();
  while ((n = tw.nextNode())) {
    if (!n.textContent.trim()) continue; const el = n.parentElement; if (!el || seen.has(el) || !vis(el)) continue;
    rg.selectNodeContents(n); const t = rg.getBoundingClientRect(); if (t.width < 1) continue;
    if (t.bottom > 0 && t.top < vh) out.words += n.textContent.trim().split(/\s+/).length;
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    const pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0;
    let box = null; for (let e = el; e && e !== document.body; e = e.parentElement) { const c = getComputedStyle(e); if (c.overflowX !== 'visible' || c.textOverflow === 'ellipsis') { box = e; break; } }
    const clip = box ? box.getBoundingClientRect() : null;
    const over = Math.max(t.right - (r.right - pr), (r.left + pl) - t.left), ell = cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1;
    const cc = box ? getComputedStyle(box) : null, hid = (v) => v === 'hidden' || v === 'clip';
    const outClip = clip && clip.width > 0 && !(t.bottom < 0 || t.top > vh) && ((hid(cc.overflowX) && (t.right > clip.right + 2 || t.left < clip.left - 2)) || (hid(cc.overflowY) && t.bottom > clip.bottom + 6));
    if (ell || (over > 2 && cs.display !== 'inline') || outClip) { seen.add(el); out.overflow.push({ el: name(el), t: txt(el), by: Math.round(over), ellipsis: ell, clipped: !!outClip }); }
    let scroller = false; for (let e = el; e && e !== document.body; e = e.parentElement) { const c = getComputedStyle(e); if (c.overflowX === 'auto' || c.overflowX === 'scroll') { scroller = true; break; } }
    if (!scroller && t.bottom > 0 && t.top < vh && (t.right > vw + 1 || t.left < -1)) { seen.add(el); out.offscreen.push({ el: name(el), t: txt(el), r: [t.left, t.top, t.right, t.bottom].map(Math.round), text: true }); }
  }
  for (const b of document.querySelectorAll('button, [role=button], .cta')) { if (!vis(b)) continue; const r = b.getBoundingClientRect(); if (r.width > 4 && r.bottom > 0 && r.top < vh) out.buttons++; }
  return out;
};

// turn a CHECK result into findings
function checkFindings(rep, r, where, img) {
  for (const x of r.overlap) rep.add('clear', 'fix', 'text-overlap', x.a + ' ("' + x.at + '") overlaps ' + x.b + ' ("' + x.bt + '")', { where, img, numbers: x });
  for (const x of r.overflow) rep.add('clear', x.clipped || x.ellipsis ? 'fix' : 'polish', 'text-overflow', '"' + x.t + '" ' + (x.ellipsis ? 'is cut off with "..."' : x.clipped ? 'is cut off by its box' : 'runs ' + x.by + ' px past its box') + ' (' + x.el + ')', { where, img, numbers: x });
  for (const x of r.offscreen) rep.add('clear', 'fix', 'text-offscreen', '"' + x.t + '" runs off the screen (' + x.el + ')', { where, img, numbers: x });
}

// In-page: sample every moving part of the cutscene figures (generic: every mesh under each figure's root) and the camera.
// Returns one frame: { t, figs: [{ q: [qx,qy,qz,qw]*n (world), p: [x,y,z]*n, root: [x,y,z] }], cam: { p, q } }
const SAMPLE_CUT = () => {
  const T = window.__tempo, C = T.CUT, sc = C && C.sc; if (!C.on || !sc) return null;
  const figs = [];
  for (const fg of sc.figs || []) {
    const root = fg.root || fg; if (!root || !root.traverse) continue;
    root.updateMatrixWorld(true);
    const q = [], p = [], P = new root.position.constructor(), Q = new root.quaternion.constructor(), S = new root.scale.constructor();
    root.traverse((o) => { if (o === root || !o.isMesh) return; o.matrixWorld.decompose(P, Q, S); q.push(+Q.x.toFixed(5), +Q.y.toFixed(5), +Q.z.toFixed(5), +Q.w.toFixed(5)); p.push(+P.x.toFixed(4), +P.y.toFixed(4), +P.z.toFixed(4)); });
    figs.push({ q, p, root: [root.position.x, root.position.y, root.position.z].map((v) => +v.toFixed(4)), vis: root.visible !== false });
  }
  const cm = T.camera; return { t: +C.t.toFixed(4), figs, cam: { p: cm.position.toArray().map((v) => +v.toFixed(4)), q: cm.quaternion.toArray().map((v) => +v.toFixed(5)) } };
};

// Node: motion analysis of a sampled sequence (dt fixed). Returns per-scene numbers and problems.
// SNAP: a part's angular speed changes by more than SNAP_DV rad/s in one 1/60 s frame (a pop between poses)
// FROZEN: a figure whose parts all turn slower than FROZEN_W rad/s for FROZEN_T s or more while it is on screen (stiff, a statue)
// SYNC: two figures whose part motion matches closely the whole scene (robots in step)
// SLIDE: a figure root moving faster than 2.5 m/s, or teleporting > 0.4 m in a frame (outside camera cuts)
// CAM: camera jumps (cuts) and jerks (sudden turn-rate change) between cuts
const MOTION = { SNAP_DV: 9, FROZEN_W: 0.03, FROZEN_T: 2.0, TELEPORT: 0.4, CUT_DEG: 12, CUT_M: 2.0, JERK_DPS: 120 };
function qAngle(a, i, b, j) { const d = Math.abs(a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3]); return 2 * Math.acos(Math.min(1, d)); }
function analyseMotion(frames, dt) {
  const out = { frames: frames.length, dur: frames.length * dt, snaps: [], frozen: [], sync: [], teleports: [], camCuts: 0, camJerks: [], maxPartW: 0 };
  if (frames.length < 3) return out;
  const nF = Math.max(...frames.map((f) => f.figs.length));
  const speeds = [];   // per figure: array over frames of per-part angular speeds
  for (let fi = 0; fi < nF; fi++) {
    const W = []; let still = 0, stillFrom = null;
    for (let k = 1; k < frames.length; k++) {
      const a = frames[k - 1].figs[fi], b = frames[k].figs[fi]; if (!a || !b || a.q.length !== b.q.length) { W.push(null); continue; }
      const w = []; for (let i = 0; i < b.q.length; i += 4) w.push(qAngle(a.q, i, b.q, i) / dt);
      W.push(w);
      const mx = Math.max(...w); out.maxPartW = Math.max(out.maxPartW, mx);
      const tp = Math.hypot(b.root[0] - a.root[0], b.root[1] - a.root[1], b.root[2] - a.root[2]);
      if (tp > MOTION.TELEPORT) out.teleports.push({ fig: fi, t: frames[k].t, m: +tp.toFixed(2) });
      if (mx < MOTION.FROZEN_W && b.vis) { if (!still) stillFrom = frames[k].t; still += dt; } else { if (still >= MOTION.FROZEN_T) out.frozen.push({ fig: fi, from: stillFrom, s: +still.toFixed(2) }); still = 0; }
    }
    if (still >= MOTION.FROZEN_T) out.frozen.push({ fig: fi, from: stillFrom, s: +still.toFixed(2) });
    // camera cuts (a new shot or a new scene): a pose change right at a cut or a scene's first frames is not a snap
    const cutAt = new Set(); for (let k = 1; k < frames.length; k++) { const a = frames[k - 1].cam, b = frames[k].cam; if (qAngle(a.q, 0, b.q, 0) * 180 / Math.PI > MOTION.CUT_DEG || Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]) > MOTION.CUT_M || frames[k].t < frames[k - 1].t) for (let j = k - 2; j <= k + 3; j++) cutAt.add(j); }
    for (let k = 1; k < W.length; k++) {
      const a = W[k - 1], b = W[k]; if (!a || !b) continue;
      if (k < 4 || cutAt.has(k) || cutAt.has(k + 1)) continue;
      let worst = 0, part = -1; for (let i = 0; i < b.length; i++) { const d = Math.abs(b[i] - a[i]); if (d > worst) { worst = d; part = i; } }
      if (worst > MOTION.SNAP_DV) out.snaps.push({ fig: fi, part, t: frames[k + 1] ? frames[k + 1].t : frames[k].t, dv: +worst.toFixed(1) });
    }
    speeds.push(W);
  }
  // sync: figures whose per-frame speed profiles correlate > 0.97 over the scene
  for (let a = 0; a < speeds.length; a++) for (let b = a + 1; b < speeds.length; b++) {
    const xa = [], xb = []; for (let k = 0; k < speeds[a].length; k++) { const p = speeds[a][k], q = speeds[b][k]; if (!p || !q || p.length !== q.length) continue; for (let i = 0; i < p.length; i++) { xa.push(p[i]); xb.push(q[i]); } }
    if (xa.length < 60) continue; const m = (v) => v.reduce((s, x) => s + x, 0) / v.length, ma = m(xa), mb = m(xb);
    let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < xa.length; i++) { sab += (xa[i] - ma) * (xb[i] - mb); saa += (xa[i] - ma) ** 2; sbb += (xb[i] - mb) ** 2; }
    const r = sab / Math.sqrt(saa * sbb || 1); if (r > 0.97 && ma > 0.05) out.sync.push({ a, b, r: +r.toFixed(3) });
  }
  // camera: cuts and jerks
  let prevW = null;
  for (let k = 1; k < frames.length; k++) {
    const a = frames[k - 1].cam, b = frames[k].cam, ang = qAngle(a.q, 0, b.q, 0) * 180 / Math.PI, mv = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]);
    if (ang > MOTION.CUT_DEG || mv > MOTION.CUT_M) { out.camCuts++; prevW = null; continue; }
    const w = ang / dt; if (prevW != null && Math.abs(w - prevW) > MOTION.JERK_DPS) out.camJerks.push({ t: frames[k].t, dps: +Math.abs(w - prevW).toFixed(0) }); prevW = w;
  }
  return out;
}

// a short name for a file
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
function writeJSON(p, v) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(v, null, 1)); }

module.exports = Object.assign({}, K, { K, PILLARS, QSEV: SEV, args, QAReport, CHECK, checkFindings, SAMPLE_CUT, MOTION, analyseMotion, slug, writeJSON });
