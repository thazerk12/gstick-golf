// Round 13.1: put OpenStreetMap's own hole lines (golf=hole) into a real course's data file where the generated line is wrong.
// The course files' lines came from the course tools' routing (a tee paired with a green, then a path through the fairways); on
// Torrey Pines South that paired hole 1 with a tee 760 m from the real one (the hole was played backwards down the 2nd), and a few
// lines wander (the Old Course's 2nd turned 180 degrees). A line is replaced when OSM has a line with the same number and par that
// ends at this hole's green and its length is within 20% of the card's, and ours is more than `tol` m away from it anywhere (but not
// when OSM's runs more than 5% further from the card's length than ours does and its tee is within 100 m of ours: a forward tee).
// Each new line is processed as the course tools do: 97 even samples, smoothed (gaussian, 4 samples), ending on the green's middle.
// The hole's own fairways (`fair`) are re-picked from the outlines the new line runs through.
// usage: node tools/osm_lines.js courses/KEY.js osmholes.json route.json utmZone [tol=15] [--write]
// osmholes.json: the course tools' osm_holes.py output (lon/lat); route.json: the course tools' route file (tee and green, UTM)
const fs = require('fs');
const [file, osmF, routeF, zoneS, tolS] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const WRITE = process.argv.includes('--write'), zone = +zoneS, tol = +(tolS || 15);
function utm(lon, lat) {
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2), R = Math.PI / 180;
  const lon0 = (-183 + 6 * zone) * R, phi = lat * R, lam = lon * R;
  const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2), T = Math.tan(phi) ** 2, C = ep2 * Math.cos(phi) ** 2, A = Math.cos(phi) * (lam - lon0);
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * phi - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * phi) + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * phi) - (35 * e2 ** 3 / 3072) * Math.sin(6 * phi));
  const x = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
  const y = k0 * (M + N * Math.tan(phi) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720));
  return [x, lat < 0 ? y + 10000000 : y];
}
const src = fs.readFileSync(file, 'utf8'), m = src.match(/const d = (\{.*\});\n/s);
const d = JSON.parse(m[1]), route = JSON.parse(fs.readFileSync(routeF, 'utf8')), osm = JSON.parse(fs.readFileSync(osmF, 'utf8'));
// the data's map frame: route tee (UTM) minus the line's first point, the most common offset over the holes
const offs = {};
d.holes.forEach((h, i) => { const r = route[i]; if (!r || !r.txy) return; const k = Math.round(r.txy[0] - h.line[0]) + ',' + Math.round(r.txy[1] - h.line[1]); offs[k] = (offs[k] || 0) + 1; });
const [E0, N0] = Object.entries(offs).sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const polyD = (p, L) => { let b = 1e9; for (let i = 0; i + 1 < L.length; i++) b = Math.min(b, segD(p, L[i], L[i + 1])); return b; };
const plen = (L) => { let s = 0; for (let i = 0; i + 1 < L.length; i++) s += dist(L[i], L[i + 1]); return s; };
function resample(L, n) {
  const tot = plen(L), out = []; let i = 0, acc = 0;
  for (let k = 0; k < n; k++) {
    const s = tot * k / (n - 1);
    while (i < L.length - 2 && acc + dist(L[i], L[i + 1]) < s) { acc += dist(L[i], L[i + 1]); i++; }
    const l = dist(L[i], L[i + 1]) || 1, t = Math.min(1, (s - acc) / l);
    out.push([L[i][0] + (L[i + 1][0] - L[i][0]) * t, L[i][1] + (L[i + 1][1] - L[i][1]) * t]);
  }
  return out;
}
function gauss(L, sig) {   // as scipy's gaussian_filter1d on the padded line (reflect at the ends, truncate 4 sigma)
  const r = Math.ceil(4 * sig), w = []; let ws = 0; for (let k = -r; k <= r; k++) { const v = Math.exp(-k * k / (2 * sig * sig)); w.push(v); ws += v; }
  const n = L.length, at = (i) => L[i < 0 ? -i - 1 : i >= n ? 2 * n - i - 1 : i];
  return L.map((_, i) => { let x = 0, y = 0; for (let k = -r; k <= r; k++) { const p = at(i + k); x += p[0] * w[k + r]; y += p[1] * w[k + r]; } return [x / ws, y / ws]; });
}
const inPoly = (p, r) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const ax = r[j] / 10, ay = r[j + 1] / 10, bx = r[i] / 10, by = r[i + 1] / 10; if ((ay > p[1]) !== (by > p[1]) && p[0] < (bx - ax) * (p[1] - ay) / (by - ay) + ax) c = !c; } return c; };
const lines = osm.map((o) => ({ ref: String(o.ref), par: String(o.par), p: o.pts.map((q) => { const u = utm(q[0], q[1]); return [u[0] - E0, u[1] - N0]; }) }));
let changed = 0;
d.holes.forEach((h, i) => {
  const n = i + 1, L = []; for (let k = 0; k < h.line.length; k += 2) L.push([h.line[k], h.line[k + 1]]);
  const g = L[L.length - 1], cardM = (+(String(h.card || '')) || 0) * 0.9144;
  const cands = lines.filter((l) => l.ref === String(n) && l.par === String(h.par)).map((l) => {
    const p = dist(l.p[l.p.length - 1], g) <= dist(l.p[0], g) ? l.p : l.p.slice().reverse();
    return { p, gd: dist(p[p.length - 1], g), len: plen(p) };
  }).filter((c) => c.gd < 25 && (!cardM || Math.abs(c.len / cardM - 1) < 0.2)).sort((a, b) => a.gd - b.gd);
  if (!cands.length) { console.log(`hole ${n}: no OSM line`); return; }
  const o = cands[0].p, dev = Math.max(...L.map((p) => polyD(p, o)), ...o.map((p) => polyD(p, L)));
  const msg = `hole ${n}: ours ${plen(L).toFixed(0)} m, OSM ${cands[0].len.toFixed(0)} m, card ${cardM.toFixed(0)} m, tee ${dist(L[0], o[0]).toFixed(0)} m apart, lines up to ${dev.toFixed(0)} m apart`;
  if (dev <= tol) { console.log(msg + ': kept'); return; }
  // OSM's line can start on a forward tee: keep ours when it matches the card clearly better, unless our tee is plainly wrong (> 100 m off)
  const off = (len) => cardM ? Math.abs(len / cardM - 1) : 0;
  if (off(cands[0].len) > off(plen(L)) + 0.05 && dist(L[0], o[0]) <= 100) { console.log(msg + ': kept (ours is closer to the card)'); return; }
  const P = o.slice(); P[P.length - 1] = g;
  const S = resample(P, 97), pad = [...S.slice(1, 13).reverse().map((p) => [2 * S[0][0] - p[0], 2 * S[0][1] - p[1]]), ...S, ...S.slice(-13, -1).reverse().map((p) => [2 * g[0] - p[0], 2 * g[1] - p[1]])];
  const sm = gauss(pad, 4).slice(12, -12); sm[0] = P[0]; sm[sm.length - 1] = g;
  h.line = sm.flatMap((p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]);
  const fair = []; d.fair.forEach((f, k) => { const r = f.p || f; if (sm.filter((p) => inPoly(p, r)).length >= 3) fair.push(k); });
  h.fair = fair; changed++;
  console.log(msg + `: REPLACED (fairways ${JSON.stringify(fair)})`);
});
console.log('origin', E0, N0, 'changed', changed);
if (WRITE && changed) fs.writeFileSync(file, src.replace(m[1], () => JSON.stringify(d)));
