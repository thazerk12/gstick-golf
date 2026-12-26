// round 15: read a shot log Taylor sent (Settings > Send shot log) and sum it up: how often full swings run past full, how the
// swipe (devIn) spreads, how often shots start left / curve right (pull, fade), push / draw, by club group; chips and putts by pull.
// usage: node test/shotlog15.js <gstick-shotlog-....json> [--csv out.csv]
const fs = require('fs');
const file = process.argv[2]; if (!file) { console.log('usage: node test/shotlog15.js <log.json> [--csv out.csv]'); process.exit(1); }
const log = JSON.parse(fs.readFileSync(file, 'utf8')), shots = log.shots || [];
const grp = (c) => (c === 'PT' ? 'putt' : /^(DR|3W|4H)$/.test(c) ? 'woods' : /^(5I|6I|7I|8I|9I)$/.test(c) ? 'irons' : 'wedges');
const pct = (n, d) => (d ? Math.round(100 * n / d) + '%' : '-');
const med = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
console.log(log.game + ' shot log · ' + log.build + ' · ' + shots.length + ' shots · exported ' + log.exported + ' · screen ' + (log.screen ? log.screen.w + 'x' + log.screen.h : '?'));
const by = {}; for (const s of shots) (by[grp(s.club)] = by[grp(s.club)] || []).push(s);
for (const [g, list] of Object.entries(by)) {
  if (g === 'putt') {
    const miss = list.map((s) => s.pinAfterM).filter((v) => v != null), long = list.filter((s) => s.alongM > s.pinM + 0.9).length;
    console.log('putts   n ' + list.length + ' · ran past by 3 ft+ ' + pct(long, list.length) + ' · median left after ' + (med(miss) || 0).toFixed(2) + ' m · median pull ' + (med(list.map((s) => s.pull).filter((v) => v != null)) || 0).toFixed(2));
    continue;
  }
  const full = list.filter((s) => s.power >= 0.9), past = list.filter((s) => (s.pull || 0) > 1).length;
  const startL = list.filter((s) => s.launch && s.launch.startDeg < -1).length, startR = list.filter((s) => s.launch && s.launch.startDeg > 1).length;
  const fade = list.filter((s) => s.launch && s.launch.side > 150).length, draw = list.filter((s) => s.launch && s.launch.side < -150).length;
  const dev = list.map((s) => s.devIn).filter((v) => v != null);
  console.log(g.padEnd(7) + ' n ' + list.length + ' · pulled past full ' + pct(past, list.length) + ' · start left ' + pct(startL, list.length) + ' / right ' + pct(startR, list.length) +
    ' · curve right (fade/slice) ' + pct(fade, list.length) + ' / left ' + pct(draw, list.length) + ' · median swipe ' + (med(dev) || 0).toFixed(3) + ' · full swings ' + full.length);
}
const i = process.argv.indexOf('--csv');
if (i > 0) {
  const cols = ['at', 'course', 'hole', 'stroke', 'club', 'item', 'lie', 'pinM', 'aimDeg', 'ss', 'pull', 'L', 'f', 'swipe', 'td', 'power', 'over', 'devIn', 'dev', 'tempo', 'label', 'carryM', 'totalM', 'offlineM', 'end', 'pinAfterM', 'tree'];
  fs.writeFileSync(process.argv[i + 1], cols.join(',') + '\n' + shots.map((s) => cols.map((c) => JSON.stringify(s[c] == null ? '' : s[c])).join(',')).join('\n'));
  console.log('csv written: ' + process.argv[i + 1]);
}
