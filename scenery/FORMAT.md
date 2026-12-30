# Round 18 scenery files: `scenery/<key>.js`

One file per real course (`augusta`, `little-course`, `legends-north`, `legends-south`, `franklin-bridge`, `pebble-beach`,
`cypress-point`, `torrey-south`, `torrey-north`, `santaluz`, `sage-valley`, `sawgrass-stadium`, `grey-oaks-palm`, `old-course`,
`royal-melbourne-west`, `royal-melbourne-composite`). Loaded with the course's data file the first time the course is played.
Hand-made (by the round 18 builders) from the project's `gstick-golf/scenery/<key>.md` + `.theme.json` research and
OpenStreetMap ((c) OpenStreetMap contributors, ODbL). Plain data only: no functions, no logos, no copied artwork.

```js
// Round 18 scenery: <Course name>. From the scenery research and OpenStreetMap ((c) OpenStreetMap contributors, ODbL).
(function (r) { const d = { /* fields below */ };
  if (typeof module !== 'undefined' && module.exports) module.exports = d; else (r.CourseScenery = r.CourseScenery || {})['<key>'] = d;
})(typeof window !== 'undefined' ? window : globalThis);
```

## Coordinates

Everything is in the course data's **map frame**: metres east (`e`) and north (`n`) of the survey grid's south-west corner
(the frame `line`, `greens`, `water` etc. use in `courses/<key>.js`; the data file's polygons are in decimetres, its `line`s in
metres). `geo` ties it to the world: `UTM easting = e + e0`, `UTM northing = n + n0` in UTM zone `zone`.
Heights (`h`, `y`) are metres **above the ground** at that spot unless a field says otherwise; the game drapes everything.
Headings (`rot`, `az`) are degrees clockwise from north. `rot` 0 = the building's front faces north.
Colours are `"#rrggbb"` strings. Keep them in the game's clean, slightly saturated matte register (see THEMES in game.js).

## Fields (all optional except `key` and `geo`)

| Field | What |
|---|---|
| `key` | the course key |
| `geo` | `{ zone, south, e0, n0, lat, lon, rms }` from `georef.py` (rms = metres of fit against OSM greens) |
| `theme` | palette overrides merged over `THEMES[key]` in game.js: any of fairway, fairway2, first, rough, rough2, deep, green, green2, fringe, sand, sandRim, straw, tee, bed, bank, water, waterDeep, trunk, leaves (array), pine (array), shrub (array), rock (array), hill, hill2, ridgeTop, far, land, skyTop, fog, sun, hemiSky, hemiGround |
| `flag` | `{ bg, ink, name, emblem, byHole }`: pin flag. Taylor's rule: the course name and the hole number, the real flag's colour and style, no club emblems. `emblem: "bridge"` is a simple red bridge drawing of our own (Franklin Bridge only). `byHole: { "10": { "bg": "#..", "ink": "#.." } }` |
| `light` | `{ elev: [lo, hi], az, fogNear, fogFar }`: sun elevation range (deg), the sun's bearing from the course (deg from north), fog distances (m) |
| `native` | `{ colour, alt, from, to, name }`: a band of native ground (fescue, pine straw, scrub, heath...) painted from `from` m off the line of play out to `to` m (default 85, the out-of-bounds line), under the fairways, greens, bunkers and water. `name` (gate round 2): what the lie card calls a rough lie on the band ("Pine straw"); it still plays as rough |
| `woods` | colour of the floor inside the survey's `woods` outlines (pine straw, mulch, scrub) |
| `woodsName` | what the lie card calls a rough lie inside those outlines ("Pine straw"; gate round 2) |
| `trees` | the tree rules (below) |
| `backTrees` | the trees scattered past the course: `{ n, h: [lo, hi], clump, kits: [{ kit, share, foliage: [..] }] }` |
| `structures` | buildings, bridges, walls, nets... (below) |
| `paths` | cart paths: `[[e, n, e, n, ...], ...]` polylines (m). Round 33: made by `tools/r33_cartpaths.py` (one clean route a hole, beside the tees, down one side, past the green, on to the next tee, drawn to the real OSM `golf=cartpath` ways kept in `tools/r33_cartpaths_src/`); rerun it rather than editing by hand |
| `pathStyle` | `{ colour, edge, w }`: cart path colour, edge colour, width (m, default 2.4) |
| `carts` | parked golf carts: `[[e, n, heading], ...]`, a few per hole, on or beside a path near tees and greens, never on a fairway, green, tee, bunker or in the line of play (round 33: placed by the same tool) |
| `paint` | flat ground paint: `[{ p: [e, n, ...], colour, edge }]` polygons for plazas, car parks, gravel, flower and mulch beds |
| `geese` | Canada geese flocks: `[{ e, n, r, count }]` (Franklin Bridge) |
| `intro` | the course flyover (below) |
| `holeEdits` | gameplay edits to holes (below; Little Course 4 only) |

### Trees: `trees`

Checked in order for every surveyed tree; the first rule whose `when` matches and whose `share` draw passes wins (the draw is a
fixed hash of the tree's position, so a tree is always the same). Put a catch-all last.

```js
trees: [
  { kit: 'willow', when: { nearWater: 15, hMax: 14 }, share: 0.4, foliage: ['#7fa64a'], trunk: '#6b5a44' },
  { kit: 'cedar-column', when: { ratioMin: 2.4, hMax: 16 }, foliage: ['#2f4d34', '#294433'] },
  { kit: 'oak-round', foliage: ['#4f7d36', '#5c8a3c'] },
]
```

`when` keys: `hMin`, `hMax` (tree height m), `rMin`, `rMax` (crown radius m), `ratioMin`, `ratioMax` (height / crown width),
`nearWater` (within m of the survey's water), `farWater` (more than m from water), `inWoods` (true / false), `holes` (hole
numbers whose box holds it), `near: { e, n, r }` (within r m of a point), `nearStructure` (within m of a structure),
`seaSide` (the course's sea bearing: within that many m of ground below 3 m on coasts).

Kits (low-poly models, one instanced draw each; the crown is sized from the surveyed height and width):

| kit | shape |
|---|---|
| `oak-round` | broad rounded hardwood, lumpy multi-lobe crown |
| `sycamore` | oak-round with a pale mottled trunk |
| `magnolia` | dense glossy dark round-pyramid broadleaf |
| `flowering` | small round tree in bloom (`bloom` colour: dogwood, redbud, crape myrtle) |
| `willow` | drooping crown, by water |
| `cedar-column` | narrow dark flame / column |
| `pine-cone` | full cone to the ground |
| `pine-tall` | tall bare trunk, small crown high up (loblolly, longleaf, slash) |
| `monterey-pine` | big irregular round-topped pine, dark clumps |
| `cypress-windswept` | flat-topped, layered, leaning Monterey cypress (`lean` deg toward a bearing `leanAz`) |
| `torrey-pine` | broad, open, a few twisting limbs ending in tufts |
| `live-oak` | wide, low, flat-topped spreading oak (`moss: true` for Spanish moss) |
| `eucalyptus` | tall pale trunk, sparse drooping grey-green clumps |
| `tea-tree` | low twisted dense grey-green heath tree |
| `palm-sabal` | cabbage palm: rough trunk, round head |
| `palm-royal` | smooth pale column trunk, arching fronds |
| `palm-coconut` | curved trunk, fronds |
| `palm-fan` | tall thin trunk, small fan head |
| `gorse` | low dark shrub mass (`bloom` yellow in spring) |
| `shrub` | round shrub |

Collision follows the drawn shape (sphere, flattened sphere, cone, or a small head on a palm).

### Structures: `structures`

| kind | fields |
|---|---|
| `building` | `e, n, rot, w, d, h` (eaves height), `roof`: `hip` \| `gable` \| `flat` \| `mansard`, `roofH`, `colours: { wall, roof, trim, window }`, `floors` (window rows), `windows` (true: drawn window grid), `chimneys` (count), `porch: { w, d, h, columns, pediment, colour }` (on the front, centred), `shutters` (colour), `wings: [{ dx, dz, w, d, h, roof, roofH }]` (offsets in the building's own frame: dx right, dz forward), `flagpole` (true: a US flag on a pole by the porch) |
| `footprint` | a building from an outline: `p: [e, n, ...]`, `h`, `roof` (`flat` \| `hip`), `roofH`, `colours` |
| `bridge` | `p: [e1, n1, e2, n2]` (ends), `w`, `style`: `arch` (small humped footbridge) \| `stone` (stone arch, the Swilcan) \| `trestle` (timber trestle) \| `flat` (plank / concrete deck), `rise`, `colours: { deck, rail, pier }` |
| `wall` | `p: [e, n, ...]` polyline, `h`, `t` (thickness), `style`: `stone` \| `timber` \| `bulkhead` \| `hedge` \| `fence` \| `rail`, `colour` |
| `net` | range netting: `p: [e, n, ...]`, `h`, `every` (pole spacing m), `colours: { pole, net }` |
| `grandstand` | `e, n, rot, w, d, h, colours: { seat, frame, roof }`, `roof` (true) |
| `tower` | `e, n, h, r, colour`, `style`: `lighthouse` \| `mast` \| `spire` \| `chimney` \| `water` |
| `shelter` | small hut / halfway house / starter's hut / pergola: `e, n, rot, w, d, h, roof, colours`, `style`: `hut` \| `pergola` \| `tent` |
| `houses` | a row or scatter of houses: `p: [e, n, ...]` (polyline: a row along it; closed polygon with `area: true`: scattered inside), `n` (count), `h: [lo, hi]`, `size: [lo, hi]` (footprint side m), `roof`, `colours: { walls: [..], roofs: [..] }`, `trees` (count of yard trees) |
| `town` | dense terrace blocks along a polyline: `p`, `depth`, `h: [lo, hi]`, `colours: { walls, roofs }` (St Andrews) |
| `road` | a road ribbon draped on the ground (shows past the hole's own ground too): `p`, `w`, `colour`, `line` (centre-line colour) |
| `flagpole` | `e, n, h, flag`: `us` (plain US flag) \| `white` \| `club` (plain colour `colour`) |
| `plaza` | a raised paved shape: `p`, `colour`, `edge` (the Golf House's hexagonal plaza), `pedestal: { h, r, colour }` at its centre |
| `hedge` | `p`, `h`, `t`, `colour` (boxwood rows) |
| `statue` | `e, n, h, colour` (a plain pedestal and figure block) |

Every structure takes `name` (shown as the flyover's caption when it is the shot's target) and `seen` (true when a photo backs it).

### Flyover: `intro`

Played before the first hole of a course (20 s at most; hold a finger to fast-forward, like a shot; a tap skips).

```js
intro: {
  title: 'The Little Course',            // big caption at the start
  sub: 'Franklin, Tennessee',            // small line under it
  path: [                                // the camera's waypoints: one smooth spline through them
    { p: [e, n, h], look: [e, n, h], t: 0 },     // h = metres above the ground there
    { p: [...], look: [...], t: 4, caption: 'The Golf House' },
    ...
  ],
}
```

`t` is the time (s) the camera passes each point (strictly rising, the last one at most 18: the game adds about 2 s to glide
into hole 1's own intro, which starts high behind the first green). Keep moves slow and smooth: under about 35 m/s, the look
target never swinging more than ~25 deg/s, heights 25-120 m, never through a building or a big tree's crown. Frame the
landmarks (clubhouse, bridges, the signature holes, the sea) and finish near hole 1.

### Hole edits: `holeEdits`

`{ "4": { addTrees: [[e, n, h, r, base]], addBunkers: [[e, n, e, n, ...]], removeTrees: [[e, n, r]] } }` (m). Changes the
hole's play: the new tree has collision, the new bunker plays as sand.
Also `addWater: [{ p: [e, n, ...], lev }]` (a pond; lev defaults to the lowest ground round its edge less 0.4 m) and, from Beta 1.2,
`addFair: [[e, n, ...]]` (fairway drawn and played as fairway, counted as the hole's own).
Dec 30: `removeBunkers: [[e, n, r]]` (drops a bunker whose middle is within r m), `green: { p: [e, n, ...], at: [e, n] }` (the hole's green
redrawn, its middle the line's end), `replaceFair: { index: [e, n, ...] }` (a survey fairway outline redrawn in place) and `fair: [index, ...]`
(which fairways are the hole's own). And `terrain` entries with `grade: [e, n, h, ...]` (absolute heights along a line, level across within
`w`/2, easing back over `fall` m, `keep` outlines faded out): the ground set, not raised. Little Course: tools/dec30_little.js writes them.

