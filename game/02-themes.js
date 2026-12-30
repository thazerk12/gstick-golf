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
  THEMES['torrey-north'] = Object.assign({}, THEMES['torrey-south'], { coast: { lines: [{ e: 130, n: 450, brg: 268 }], y: 0, haze: 0.4 }, flag: { bg: 0xffffff, ink: 0x1f3a2a, name: 'Torrey Pines North' } });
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

