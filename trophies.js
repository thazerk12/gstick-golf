/* trophies.js - G$tick Golf clubhouse trophy shelf.
 *
 * window.Trophies.LIST        [{ id, name }]
 * window.Trophies.svg(id, o)  self-contained SVG string, viewBox 0 0 120 160.
 *                             o.locked -> flat dark silhouette (#2a3a30), no detail.
 *
 * Style: flat illustration, one dark ink outline (#1b1b17, ~2px), silver = greys with
 * one highlight band, gold = #E3B93F family, plinths wood or black, soft shadow below.
 * No logos, crests, wordmarks, sponsor marks or engraved text anywhere: plain metal only.
 * Each call gets its own gradient id prefix, so many can sit inline on one page.
 *
 * What each real trophy is based on (research Dec 2026):
 *  masters      Silver model of the Augusta National clubhouse (white two-storey house,
 *               columned porch with balcony above, hipped roof, cupola on top, chimneys)
 *               on a pedestal ringed by a silver band; base ~4 ft wide on the big one.
 *               https://thegolfnewsnet.com/ryan_ballengee/2026/04/07/masters-trophy-facts-size-weight-history-97937/
 *  green-jacket Single-breasted Masters-green blazer, notch lapels, brass buttons, flap
 *               pockets; pocket left plain (no crest). Drawn from general knowledge.
 *  us-open      Silver jug-shaped body with two handles, a lid topped by a winged female
 *               figure (Victory), round foot; laurel wreath on the side (shown as a plain
 *               ring; the golfer scene and lettering left off). 18 in tall, 6 in wide.
 *               https://thegolfnewsnet.com/ryan_ballengee/2026/06/16/us-open-trophy-facts-size-weight-history-namesake-97943/
 *  open         Claret Jug: silver wine jug, pear body, tall narrow neck, spout, hinged
 *               domed lid with knob, tall handle; sits on an expanded base with silver
 *               name rings. 20.75 in with base, body 5.5 in, base 7.25 in.
 *               https://thegolfnewsnet.com/ryan_ballengee/2026/07/13/claret-jug-facts-size-weight-history-namesake-97948/
 *  pga          Wanamaker Trophy: grand silver cup, ~28 in high, 10.5 in diameter,
 *               27 in handle to handle (so very tall, wide handles), removable lid.
 *               https://www.golfmonthly.com/tour/uspga-championship/uspga-history-and-records/remarkable-history-of-the-wanamaker-trophy-77980
 *  players      Current (2019-) Tiffany trophy: sterling silver with 24k gold vermeil
 *               (reads gold), 17 in tall, ~8 in across, a swinging golfer standing on top
 *               of the island 17th green, water inside the vessel, winners' faces in relief.
 *               https://golfdigest.com/story/players-championship-2019-a-closer-look-at-the-new-players-trophy
 *  farmers      Malcolm DeMille bronze-and-patina sculpture of a Torrey Pine on cliffs
 *               above the Pacific (waves added at the cliff foot), on a wood base.
 *               https://sportskeeda.com/golf/news-what-special-farmers-insurance-open-trophy-all-need-know-torrey-pine-sculpture
 *  aus-open     Stonehaven Cup: no written description found (Golf Australia pages only
 *               name it). Drawn from memory of presentation photos as a lidded silver
 *               two-handled cup on a tall dark plinth with silver name shields - unconfirmed.
 *               https://www.golfaustralia.com.au/stonehaven-cup
 *  mason-rudolph  No description or photo found (vucommodores.com recaps only): original
 *               college-style open silver loving cup on a walnut base.
 * Made-up / unknown events (original designs): tn-junior-pga, sned, legends-junior,
 *  grey-oaks, santaluz, sage-valley, melbourne, cypress.
 */
(function () {
  var INK = '#1b1b17', SIL = '#2a3a30';
  var uidN = 0;

  var GRADS = {
    S:  [['0', '#7d858a'], ['.22', '#c3c9cc'], ['.34', '#f7f9fa'], ['.44', '#d3d8db'], ['.78', '#a3abaf'], ['1', '#7a8286']],
    Sd: [['0', '#5f676b'], ['.4', '#8d959a'], ['1', '#5a6266']],
    G:  [['0', '#a37617'], ['.22', '#d9ad35'], ['.34', '#fbeaa8'], ['.44', '#E3B93F'], ['.78', '#c4962a'], ['1', '#94690f']],
    Gd: [['0', '#7d5a10'], ['.45', '#b58a26'], ['1', '#7a560e']],
    W:  [['0', '#5a3a22'], ['.35', '#8a5a34'], ['.5', '#9b6a40'], ['1', '#5e3d24']],
    K:  [['0', '#1e2020'], ['.35', '#3c3f40'], ['.5', '#4a4d4e'], ['1', '#1c1d1d']],
    B:  [['0', '#5e3b1c'], ['.3', '#a06a35'], ['.4', '#d39a5e'], ['1', '#6a4220']],
    P:  [['0', '#3e6b5c'], ['.35', '#6fa08e'], ['.45', '#8dbba8'], ['1', '#3a5f52']],
    J:  [['0', '#004a32'], ['.35', '#006747'], ['.45', '#0d7a55'], ['1', '#00422c']],
    Jl: [['0', '#005a3d'], ['.5', '#0b7a53'], ['1', '#005238']],
    C:  [['0', '#b9d9e4'], ['.3', '#eef8fb'], ['.4', '#ffffff'], ['.55', '#d9edf3'], ['1', '#9fc4d2']]
  };

  // Catmull-Rom through points; a point with p[2] truthy is a hard corner.
  function smooth(P, closed) {
    var n = P.length, d = 'M' + f(P[0][0]) + ' ' + f(P[0][1]);
    var last = closed ? n : n - 1;
    for (var i = 0; i < last; i++) {
      var p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
      if (!closed) { if (i === 0) p0 = p1; if (i + 2 >= n) p3 = p2; }
      var t1 = p1[2] ? 0 : 1, t2 = p2[2] ? 0 : 1;
      d += 'C' + f(p1[0] + (p2[0] - p0[0]) / 6 * t1) + ' ' + f(p1[1] + (p2[1] - p0[1]) / 6 * t1) + ' ' +
        f(p2[0] - (p3[0] - p1[0]) / 6 * t2) + ' ' + f(p2[1] - (p3[1] - p1[1]) / 6 * t2) + ' ' +
        f(p2[0]) + ' ' + f(p2[1]);
    }
    return d + (closed ? 'Z' : '');
  }
  function f(v) { return Math.round(v * 10) / 10; }

  // Symmetric solid of revolution around x=60. prof: right side [dx, y, corner?], top to bottom.
  function vase(prof) {
    var pts = [], i;
    for (i = 0; i < prof.length; i++) pts.push([60 + prof[i][0], prof[i][1], prof[i][2]]);
    for (i = prof.length - 1; i >= 0; i--) if (prof[i][0] !== 0) pts.push([60 - prof[i][0], prof[i][1], prof[i][2]]);
    return smooth(pts, true);
  }

  function Ctx(locked) {
    var id = 'tr' + (++uidN) + '-', out = [], used = {};
    function fill(k) {
      if (locked) return SIL;
      if (GRADS[k]) { used[k] = 1; return 'url(#' + id + k + ')'; }
      return k;
    }
    var c = {
      // solid part (o.d = detail: skipped when locked)
      p: function (d, k, o) {
        o = o || {};
        if (locked && o.d) return c;
        var s = locked ? SIL : (o.s || INK), w = o.w == null ? 2 : o.w;
        out.push('<path d="' + d + '" fill="' + (k === 'none' ? 'none' : fill(k)) + '"' +
          (w ? ' stroke="' + s + '" stroke-width="' + w + '" stroke-linejoin="round" stroke-linecap="round"' : '') +
          (o.op && !locked ? ' opacity="' + o.op + '"' : '') + (o.m ? ' transform="translate(120 0) scale(-1 1)"' : '') + '/>');
        if (o.both) { o.both = 0; o.m = 1; c.p(d, k, o); }
        return c;
      },
      // detail line only (no fill), hidden when locked
      l: function (d, s, w, op) {
        if (locked) return c;
        out.push('<path d="' + d + '" fill="none" stroke="' + s + '" stroke-width="' + (w || 1.5) +
          '" stroke-linecap="round" stroke-linejoin="round"' + (op ? ' opacity="' + op + '"' : '') + '/>');
        return c;
      },
      // tube: a stroked path with an ink edge (handles, stems). both: also mirrored.
      t: function (d, k, w, both) {
        var g = both ? ['', ' transform="translate(120 0) scale(-1 1)"'] : [''];
        for (var i = 0; i < g.length; i++) {
          out.push('<path d="' + d + '" fill="none" stroke="' + (locked ? SIL : INK) + '" stroke-width="' + (w + 4) +
            '" stroke-linecap="round" stroke-linejoin="round"' + g[i] + '/>');
          if (!locked) {
            // gradient on a stroke needs userSpace units; use the flat mid tone instead
            out.push('<path d="' + d + '" fill="none" stroke="' + mid(k) + '" stroke-width="' + w +
              '" stroke-linecap="round" stroke-linejoin="round"' + g[i] + '/>');
          }
        }
        return c;
      },
      r: function (x, y, w, h, k, o) { return c.p('M' + x + ' ' + y + 'h' + w + 'v' + h + 'h' + (-w) + 'Z', k, o); },
      e: function (cx, cy, rx, ry, k, o) {
        return c.p('M' + (cx - rx) + ' ' + cy + 'a' + rx + ' ' + ry + ' 0 1 0 ' + (2 * rx) + ' 0a' + rx + ' ' + ry + ' 0 1 0 ' + (-2 * rx) + ' 0Z', k, o);
      },
      shadow: function (rx, cy) {
        out.push('<ellipse cx="60" cy="' + (cy || 150) + '" rx="' + rx + '" ry="5" fill="#000" opacity="' + (locked ? '.14' : '.22') + '"/>');
        return c;
      },
      done: function () {
        var defs = '';
        for (var k in used) if (used[k]) {
          defs += '<linearGradient id="' + id + k + '" x1="0" y1="0" x2="1" y2="0">';
          for (var i = 0; i < GRADS[k].length; i++) defs += '<stop offset="' + GRADS[k][i][0] + '" stop-color="' + GRADS[k][i][1] + '"/>';
          defs += '</linearGradient>';
        }
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 160" width="120" height="160">' +
          (defs ? '<defs>' + defs + '</defs>' : '') + out.join('') + '</svg>';
      }
    };
    return c;
  }
  var MID = { S: '#c9ced1', Sd: '#8d959a', G: '#E3B93F', Gd: '#b58a26', W: '#8a5a34', K: '#3c3f40', B: '#a06a35', P: '#6fa08e', J: '#006747' };
  function mid(k) { return MID[k] || k; }

  var LINE_S = '#7d858a', LINE_G = '#9a6f14';

  var DRAW = {
    masters: function (c) {
      c.shadow(48);
      c.r(14, 128, 92, 20, 'K', {}).r(18, 132, 84, 10, 'S').l('M22 137h76', LINE_S, 1, .6);
      c.r(18, 120, 84, 8, 'S');
      // chimneys and cupola sit behind the roof
      c.r(35, 54, 7, 12, 'S').r(78, 54, 7, 12, 'S');
      c.r(50, 42, 20, 22, 'S');
      c.r(53, 47, 5, 8, '#59636a', { d: 1, w: 1 }).r(62, 47, 5, 8, '#59636a', { d: 1, w: 1 });
      c.p('M46 43L74 43L65 33L55 33Z', 'Sd');
      c.t('M60 33V25', 'S', 1.5).e(60, 24, 2, 2, 'S');
      c.p('M19 82L101 82L88 64L32 64Z', 'Sd');
      c.l('M40 70h40', '#6e777b', 1, .7);
      c.r(24, 82, 72, 38, 'S');
      // windows behind the porch columns
      for (var x = 30; x < 90; x += 10) {
        c.r(x + 1.5, 85, 5, 8, '#56606a', { d: 1, w: 0 });
        c.r(x + 1.5, 104, 5, 11, '#56606a', { d: 1, w: 0 });
      }
      c.r(22, 96, 76, 4, 'Sd');
      c.l('M26 91h68', '#8a9296', 1.2);
      for (var cx = 28; cx <= 92; cx += 8) { c.l('M' + cx + ' 84V96', '#ffffff', 1.6, .9); c.l('M' + cx + ' 100V120', '#ffffff', 1.8, .9); }
      c.r(56, 106, 8, 14, '#4a535a', { d: 1, w: 1 });
    },

    'green-jacket': function (c) {
      c.shadow(34, 152);
      c.t('M60 32V22Q60 12 68 12Q76 12 76 20', '#c79a2e', 2.5);
      c.t('M24 46L60 30L96 46', 'W', 4);
      // sleeves
      c.p('M31 40Q21 43 20 58L16 130Q22 133 29 131L33 74Z', 'J', { both: 1 });
      c.p('M48 33L72 33L89 40Q94 44 94 56L93 141Q77 145 60 143Q43 145 27 141L26 56Q26 44 31 40Z', 'J');
      c.p('M50 33L60 60L70 33Z', '#0b3a28', { d: 1 });
      // lapels
      c.p('M50 33L44 39L40 52L47 54L42 58L60 92L60 62Z', 'Jl', { both: 1 });
      c.l('M60 92V136Q62 141 67 143', INK, 1.6);
      c.l('M74 68h11', INK, 1.6);
      c.p('M34 112h18v6h-18Z', 'Jl', { d: 1, w: 1.6, both: 1 });
      c.e(62, 100, 3, 3, '#E3B93F', { d: 1, w: 1.5 }).e(62, 116, 3, 3, '#E3B93F', { d: 1, w: 1.5 });
      c.e(21, 124, 1.6, 1.6, '#E3B93F', { d: 1, w: 1, both: 1 }).e(22, 119, 1.6, 1.6, '#E3B93F', { d: 1, w: 1, both: 1 });
    },

    'us-open': function (c) {
      c.shadow(34);
      c.r(34, 132, 52, 14, 'K');
      c.t('M68 70Q85 65 85 80Q85 92 76 97', 'S', 4, true);
      c.p(vase([[9, 63, 1], [7, 70], [12, 78], [22, 88], [27, 100], [23, 112], [12, 119], [6, 122], [7, 126], [18, 130], [20, 132, 1]]), 'S');
      c.p(vase([[0, 49], [6, 51], [9, 57], [10, 63, 1]]), 'S');
      // winged Victory
      c.p('M57 38Q44 32 39 15Q50 21 59 33Z', 'S', { both: 1 });
      c.p('M56 50L64 50L64 38Q62 34 60 34Q58 34 56 38Z', 'S');
      c.t('M63 38L69 26', 'S', 1.8);
      c.e(70, 23, 3, 3, 'none', { w: 1.8 });
      c.e(60, 30, 3.5, 3.5, 'S');
      c.l('M51 100a9 10 0 1 0 18 0a9 10 0 1 0 -18 0', LINE_S, 1.6);
      c.l('M49 79h22', LINE_S, 1.2, .7);
    },

    open: function (c) {
      c.shadow(30);
      c.r(35, 136, 50, 10, 'S').r(40, 128, 40, 8, 'S');
      c.l('M38 141h44M43 132h34', LINE_S, 1, .7);
      c.t('M67 42Q91 40 89 62Q87 80 78 93', 'S', 5);
      c.p(vase([[6, 44, 1], [6, 56], [7, 67], [10, 77], [18, 88], [22, 100], [20, 112], [12, 120], [7, 123], [11, 128, 1]]), 'S');
      c.p('M52 45L68 45L69 39L50 38Q43 36 35 31Q42 41 52 45Z', 'S');
      c.p(vase([[0, 29], [5, 31], [8, 34], [9, 39, 1]]), 'S');
      c.e(60, 27, 2.5, 2.5, 'S').e(71, 35, 2.5, 2.5, 'S');
      c.l('M53 70h14', LINE_S, 1.2, .8);
      c.l('M44 110q16 6 32 0', LINE_S, 1, .6);
    },

    pga: function (c) {
      c.shadow(40);
      c.r(32, 134, 56, 12, 'K');
      c.t('M88 64Q107 60 106 80Q105 98 78 106', 'S', 5, true);
      c.p(vase([[30, 58, 1], [29, 62], [27, 72], [24, 86], [18, 98], [10, 106], [6, 110], [6, 116], [12, 124], [22, 130], [24, 134, 1]]), 'S');
      c.p(vase([[0, 43], [12, 45], [24, 51], [31, 58, 1]]), 'S');
      c.r(58, 36, 4, 8, 'S').e(60, 32, 5, 5, 'S');
      c.l('M31 66h58', LINE_S, 1.4);
      c.l('M44 96q2 6 6 9M53 98q1 6 3 9M67 98q-1 6 -3 9M76 96q-2 6 -6 9', LINE_S, 1.2, .8);
      c.l('M44 125h32', LINE_S, 1, .7);
    },

    players: function (c) {
      c.shadow(30);
      c.r(38, 134, 44, 12, 'K');
      c.p(vase([[25, 74, 1], [21, 82], [16, 96], [13, 112], [13, 124], [17, 134, 1]]), 'G');
      c.e(60, 75, 23, 4, 'Gd', { d: 1, w: 1.5 });
      c.e(60, 74, 11, 2.6, 'G', { d: 1, w: 1.2 });
      c.l('M48 86q-2 18 4 40M60 88v40M72 86q2 18 -4 40', LINE_G, 1.2, .7);
      // golfer at the finish, standing on the island green
      c.t('M80 50L52 40', 'Gd', 1.6);
      c.t('M56 72L59 58M65 72L61 58', 'G', 4);
      c.t('M60 59L61 46', 'G', 6);
      c.t('M61 47L52 40', 'G', 3);
      c.e(63, 39, 4.5, 4.5, 'G');
    },

    farmers: function (c) {
      c.shadow(42);
      c.r(22, 134, 76, 12, 'W');
      c.p('M28 134L32 116L40 108L46 112L54 98L64 96L72 104L82 100L90 112L94 134Z', 'B');
      c.l('M46 116l4 10M68 108l-3 12M84 114l2 12', '#5e3b1c', 1.4, .8);
      c.p('M23 134Q25 118 40 119Q50 120 49 129Q43 124 38 128Q35 133 44 134Z', 'P');
      c.t('M63 98Q58 84 64 74Q70 64 62 52', 'B', 5);
      c.t('M64 72Q75 66 83 57M61 61Q50 55 42 50M63 54Q66 44 70 38', 'B', 3);
      c.e(40, 48, 12, 6, 'P').e(84, 54, 13, 6, 'P').e(70, 36, 11, 5, 'P').e(57, 44, 12, 6, 'P');
      c.l('M33 46q7 -3 14 0M77 52q7 -3 14 0M63 34q7 -3 13 0M50 42q7 -3 14 0', '#a8d1c0', 1.2, .8);
    },

    'aus-open': function (c) {
      c.shadow(36);
      c.r(30, 118, 60, 8, 'K').r(26, 126, 68, 20, 'K');
      for (var x = 31; x < 90; x += 15) c.r(x, 131, 10, 9, 'S', { d: 1, w: 1.2 });
      c.t('M81 72Q96 70 94 84Q92 94 76 93', 'S', 4, true);
      c.p(vase([[22, 66, 1], [22, 72], [19, 86], [14, 96], [7, 102], [5, 106], [9, 112], [14, 116], [15, 118, 1]]), 'S');
      c.p(vase([[0, 52], [10, 54], [18, 58], [23, 66, 1]]), 'S');
      c.r(58, 46, 4, 7, 'S').e(60, 44, 4, 4, 'S');
      c.l('M39 71h42', LINE_S, 1.3);
      c.l('M44 92q16 5 32 0', LINE_S, 1, .7);
    },

    'mason-rudolph': function (c) {
      c.shadow(36);
      c.r(30, 128, 60, 18, 'W').r(34, 122, 52, 6, 'W');
      c.r(50, 133, 20, 8, 'G', { d: 1, w: 1.2 });
      c.t('M84 54Q103 53 101 70Q99 83 78 85', 'S', 5, true);
      c.p(vase([[26, 46, 1], [25, 52], [22, 70], [16, 84], [8, 92], [5, 98], [5, 108], [12, 116], [18, 122, 1]]), 'S');
      c.e(60, 47, 25, 3.6, 'Sd', { d: 1, w: 1.5 });
      c.l('M36 58h48', LINE_S, 1.3);
      c.l('M54 110h12', LINE_S, 1, .7);
    },

    'tn-junior-pga': function (c) {
      c.shadow(28);
      c.r(36, 136, 48, 10, 'K').r(40, 126, 40, 10, 'K');
      c.t('M77 78L88 78L86 92L74 94', 'G', 3, true);
      c.p(vase([[18, 72, 1], [17, 78], [14, 90], [8, 98], [4, 102], [4, 116], [10, 122], [14, 126, 1]]), 'G');
      c.p(vase([[0, 61], [8, 63], [14, 67], [19, 72, 1]]), 'G');
      c.r(57, 57, 6, 5, 'G');
      c.e(60, 50, 8, 8, '#f4f4ee');
      c.l('M56 47h.1M61 45h.1M64 50h.1M58 53h.1M55 51h.1M61 50h.1', '#a9a9a0', 1.8);
      c.l('M48 78h24', LINE_G, 1.2);
    },

    sned: function (c) {
      c.shadow(34);
      c.t('M66 80L70 30', '#f2f2ea', 2);
      c.p('M70 30L93 37L70 45Z', '#d8402f');
      c.e(50, 69, 9, 9, '#f4f4ee');
      c.l('M46 66h.1M51 64h.1M54 69h.1M48 72h.1', '#a9a9a0', 1.8);
      c.t('M84 84Q101 80 101 95Q101 109 80 106', 'G', 6, true);
      c.p(vase([[26, 76, 1], [25, 82], [22, 96], [16, 108], [8, 114], [6, 118], [10, 124], [16, 128], [18, 130, 1]]), 'G');
      c.l('M37 92h46', '#d8402f', 3.5);
      c.r(34, 130, 52, 16, 'W');
      c.e(44, 138, 2.4, 2.4, '#E3B93F', { d: 1, w: 1 }).e(76, 138, 2.4, 2.4, '#E3B93F', { d: 1, w: 1 });
    },

    'legends-junior': function (c) {
      c.shadow(28);
      c.r(38, 132, 44, 14, 'K').r(42, 124, 36, 8, 'K');
      c.t('M76 60Q90 62 85 84Q81 96 64 98', 'G', 3, true);
      c.p(vase([[16, 56, 1], [15, 64], [12, 80], [7, 90], [4, 96], [4, 112], [9, 118], [13, 124, 1]]), 'G');
      c.p(vase([[0, 45], [8, 47], [13, 51], [17, 56, 1]]), 'G');
      c.r(58, 38, 4, 8, 'G');
      c.p('M60 18L63.5 27.5L73 28L65.5 34L68 43L60 37.5L52 43L54.5 34L47 28L56.5 27.5Z', 'G');
      c.l('M48 62h24', LINE_G, 1.2);
    },

    'grey-oaks': function (c) {
      c.shadow(38);
      c.e(60, 86, 40, 40, 'S');
      c.e(60, 86, 33, 33, 'none', { d: 1, w: 1.4, s: LINE_S });
      c.e(60, 86, 27, 27, 'Sd', { d: 1, w: 1.2, op: .45 });
      c.e(60, 86, 9, 9, 'S', { d: 1, w: 1.5 });
      for (var a = 0; a < 24; a++) {
        var t = a * Math.PI / 12, x1 = 60 + Math.cos(t) * 36.5, y1 = 86 + Math.sin(t) * 36.5;
        c.l('M' + f(x1) + ' ' + f(y1) + 'h.1', '#6e777b', 1.8, .7);
      }
      c.r(28, 122, 64, 24, 'W');
      c.r(32, 122, 56, 4, '#5a3a22', { d: 1, w: 0 });
    },

    santaluz: function (c) {
      c.shadow(30);
      c.r(36, 130, 48, 16, 'K').r(40, 124, 40, 6, 'B');
      c.t('M69 60Q85 50 85 62Q85 72 79 79', 'B', 4, true);
      c.p(vase([[12, 52, 1], [10, 56], [9, 64], [14, 72], [22, 82], [24, 94], [20, 106], [12, 114], [6, 118], [8, 122], [14, 124, 1]]), 'B');
      c.p(vase([[0, 33, 1], [3, 39], [4, 44], [8, 48], [13, 52, 1]]), 'B');
      c.l('M37 94h46', '#5e3b1c', 1.8);
      c.l('M38 99h44', '#5e3b1c', 1, .6);
      c.l('M50 62h20', '#5e3b1c', 1.2);
    },

    'sage-valley': function (c) {
      c.shadow(30);
      c.r(34, 132, 52, 14, 'K').r(40, 126, 40, 6, 'S');
      c.p('M60 20Q79 49 80 80Q80 111 70 126L50 126Q40 111 40 80Q41 49 60 20Z', 'C', { op: .95 });
      c.l('M60 20Q56 70 60 126M60 20Q48 62 50 126M60 20Q72 62 70 126M42 74Q60 82 78 74', '#8fb8c7', 1.1, .9);
      c.l('M47 60Q50 46 56 36', '#ffffff', 2.4, .9);
    },

    melbourne: function (c) {
      c.shadow(40);
      c.r(30, 134, 60, 12, 'K');
      c.p(vase([[36, 72, 1], [35, 76], [32, 86], [24, 96], [12, 102], [7, 106], [7, 118], [14, 126], [22, 134, 1]]), 'S');
      c.e(60, 73, 35, 5, 'Sd', { d: 1, w: 1.5 });
      for (var x = 37; x <= 83; x += 6.5) c.l('M' + x + ' ' + (82 + Math.abs(x - 60) * 0.1) + 'q1 6 3 9', LINE_S, 1.1, .8);
      c.l('M53 112h14', LINE_S, 1, .7);
    },

    cypress: function (c) {
      c.shadow(28);
      c.r(38, 132, 44, 14, 'W').r(42, 126, 36, 6, 'W');
      c.p(vase([[14, 60, 1], [13, 66], [11, 78], [7, 88], [3, 94], [3, 114], [8, 120], [13, 126, 1]]), 'S');
      c.e(60, 104, 6, 3, 'S');
      c.p(vase([[0, 17, 1], [3, 28], [5, 40], [8, 50], [11, 56], [15, 60, 1]]), 'S');
      c.e(60, 14, 3, 3, 'S');
      c.l('M48 66h24', LINE_S, 1.3);
      c.l('M54 44h12', LINE_S, 1, .7);
    }
  };

  var LIST = [
    { id: 'masters', name: 'The Masters' },
    { id: 'green-jacket', name: 'Green Jacket' },
    { id: 'us-open', name: 'U.S. Open' },
    { id: 'open', name: 'The Open - Claret Jug' },
    { id: 'pga', name: 'PGA Championship - Wanamaker Trophy' },
    { id: 'players', name: 'THE PLAYERS Championship' },
    { id: 'farmers', name: 'Farmers Insurance Open' },
    { id: 'aus-open', name: 'Australian Open - Stonehaven Cup' },
    { id: 'mason-rudolph', name: 'Mason Rudolph Championship' },
    { id: 'tn-junior-pga', name: 'Tennessee Junior PGA Championship' },
    { id: 'sned', name: "Sned's Tour Championship" },
    { id: 'legends-junior', name: 'Legends Junior Invitational' },
    { id: 'grey-oaks', name: 'Grey Oaks Invitational' },
    { id: 'santaluz', name: 'Santaluz Invitational' },
    { id: 'sage-valley', name: 'Sage Valley Invitational' },
    { id: 'melbourne', name: 'Royal Melbourne Invitational' },
    { id: 'cypress', name: 'Cypress Point Invitational' }
  ];

  function svg(id, opts) {
    var draw = DRAW[id];
    if (!draw) return '';
    var c = Ctx(!!(opts && opts.locked));
    draw(c);
    return c.done();
  }

  var Trophies = { LIST: LIST, svg: svg };
  if (typeof window !== 'undefined') window.Trophies = Trophies;
  if (typeof module !== 'undefined' && module.exports) module.exports = Trophies;
})();
