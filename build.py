"""G$tick Golf build. Run `python3 build.py` from the repository root after every change.

Writes:
  - the site at the repository root, which GitHub Pages serves (https://thazerk12.github.io/gstick-golf/):
      index.html, sw.js, manifest.webmanifest, three.min.js, augusta.js, sounds.js, icons/, splash/, .nojekyll
    (fonts/ holds the free fonts, the ball pictures' two and the menus' Barlow, and is served as it is)
    (courses/*.js, the round 11 real courses, are served as they are and loaded when first played)
    This is the installable home-screen app: iOS full-screen tags, the G$ icon, iPhone launch screens, a local three.js
    (r128), and a service worker for offline play. The service worker's cache name is a hash of everything the site
    ships, so every new build replaces the old one on the player's next online launch.
  - tempo-golf.html: the page body the claude.ai artifact wraps (kept as a fallback; not committed).
  - game.js: the game's code, joined from the parts in game/ (round 28). Not committed; the tests and tools that load game.js
    read this copy, so build before running them.
"""
import hashlib, json, os, re, shutil

src = open('game.src.html').read()
# round 36: the UI kit (ui-kit.css: the shared look of every menu, UI-KIT.md) goes in right after the page's own styles, so its
# rules win over older ones of the same weight
if os.path.exists('ui-kit.css'):
    assert src.count('</style>') >= 1
    src = src.replace('</style>', '</style>\n<style id="uikit">\n' + open('ui-kit.css').read() + '</style>', 1)
eng = open('engine.js').read()
# round 28: the game's code lives in game/, one file per topic (game/README.md has the map). The parts are pieces of one script
# (the first opens it, the last closes it), joined here in file-name order into the same game.js the site always had. game.js is
# written for the tests and tools that load it, and isn't committed: edit the parts, never game.js.
GAME_DIR = 'game'
PART = re.compile(r'^\d\d[a-z]?-[a-z0-9-]+\.js$')   # NN-topic.js; a new part between two others: 04a-topic.js
parts = sorted(f for f in os.listdir(GAME_DIR) if f.endswith('.js'))
odd = [f for f in parts if not PART.match(f)]
assert parts and not odd, 'game/ holds only parts named NN-topic.js (a stray copy would be joined into the game): ' + str(odd or parts)
game = ''.join(open(os.path.join(GAME_DIR, f)).read() for f in parts)
# a game.js edited by hand since the last build would be lost here: stop and say so. .game-built.sha1 (git-ignored) holds the
# hash of the game.js this script last wrote
BUILT = '.game-built.sha1'
sha = lambda t: hashlib.sha1(t.encode()).hexdigest()
if os.path.exists('game.js') and os.environ.get('GAME_JS_OVERWRITE') != '1':
    old = open('game.js').read()
    was = open(BUILT).read().strip() if os.path.exists(BUILT) else None
    if old != game and (sha(old) != was if was else os.path.getmtime('game.js') > max(os.path.getmtime(os.path.join(GAME_DIR, f)) for f in parts)):
        raise SystemExit('build.py: game.js was changed by hand after the last build. game.js is made from game/*.js; move the change '
                         'into the right part (game/README.md), or run with GAME_JS_OVERWRITE=1 to throw it away.')
open('game.js', 'w', newline='').write(game)
open(BUILT, 'w').write(sha(game) + '\n')
# round 14: the club catalog (equipment.js) and the bag logic (bag.js) ride in the engine's script tag, after the engine
eng = eng + '\n' + open('equipment.js').read() + '\n' + open('bag.js').read()
# career round: the career's data and logic, and the trophy pictures, ride there too
eng = eng + '\n' + open('career_data.js').read() + '\n' + open('career.js').read() + '\n' + open('trophies.js').read() + '\n' + open('pros.js').read()
# round 17: the patrons' speech-bubble lines (crowd_bank.js, made by tools/crowd_bank.py) ride there too
eng = eng + '\n' + open('crowd_bank.js').read()
DATA = [f for f in ('augusta.js', 'sounds.js') if os.path.exists(f)]   # the real holes' survey data (tools/augusta_gen.py) and the recordings (tools/sounds_gen.py)
data = {f: open(f).read() for f in DATA}
out = src.replace('/*__ENGINE__*/', eng).replace('/*__GAME__*/', game)
# round 11: the real courses in courses/ (made by the course tools, see the round 11 report). They are not in the page: each
# loads the first time it's played, from a versioned address, so a new file never pairs with an old cached copy
COURSE_DIR = 'courses'
courses = sorted(f for f in os.listdir(COURSE_DIR) if f.endswith('.js')) if os.path.isdir(COURSE_DIR) else []
course_ver = {f: hashlib.sha1(open(os.path.join(COURSE_DIR, f), 'rb').read()).hexdigest()[:10] for f in courses}
course_files = '<script>window.COURSE_FILES = ' + json.dumps({f[:-3]: f'{COURSE_DIR}/{f}?v={course_ver[f]}' for f in courses}) + ';</script>'
# round 18: each real course's scenery (scenery/<key>.js: buildings, paths, trees' species, the flyover...), loaded with its course
SCN_DIR = 'scenery'
scen = sorted(f for f in os.listdir(SCN_DIR) if f.endswith('.js')) if os.path.isdir(SCN_DIR) else []
scen_ver = {f: hashlib.sha1(open(os.path.join(SCN_DIR, f), 'rb').read()).hexdigest()[:10] for f in scen}
course_files += '<script>window.SCENERY_FILES = ' + json.dumps({f[:-3]: f'{SCN_DIR}/{f}?v={scen_ver[f]}' for f in scen}) + ';</script>'

# claude.ai artifact body
assert out.count('<!--__DATA__-->') == 1
open('tempo-golf.html', 'w').write(out.replace('<!--__DATA__-->', '\n'.join('<script>' + data[f] + '</script>' for f in DATA)))

# the site: same game, with three.js served from the site itself instead of the CDN
CDN = '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>'
assert out.count(CDN) == 1
body = out.replace(CDN, '<script src="three.min.js"></script>').replace('<!--__DATA__-->', '\n'.join([f'<script src="{f}"></script>' for f in DATA] + [course_files]))   # their own files on the site
THREE_NPM = 'node_modules/three/build/three.min.js'   # r128; without node_modules the committed copy is kept
three = open(THREE_NPM if os.path.exists(THREE_NPM) else 'three.min.js', 'rb').read()

# iPhone launch screens, portrait @3x: (CSS width, CSS height, file in app_assets/)
SPLASH = [(393, 852, 'splash-1179x2556.png'), (402, 874, 'splash-1206x2622.png'), (440, 956, 'splash-1320x2868.png')]
ICONS = ['apple-touch-icon.png', 'favicon-32.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png']
splash = '\n'.join(f'<link rel="apple-touch-startup-image" media="screen and (device-width: {w}px) and (device-height: {h}px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="splash/{f}">' for w, h, f in SPLASH)
head = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="G$tick Golf">
<meta name="theme-color" content="#1F3A2A">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="32x32" href="icons/favicon-32.png">
{splash}
</head>
<body>
'''
sw_reg = '''<script>
// offline play and updates (needs http/https; skipped when the file is opened directly)
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  // round 12.1: an iPhone home-screen app is resumed, not reloaded, so a new round could wait for a full close. Coming back to
  // the app asks for a new service worker; once a new one takes over (never on the very first install), the page reloads the
  // next time it is on the main menu (a round in progress is saved after every hole)
  const hadCtl = !!navigator.serviceWorker.controller; let fresh = false;
  const atMenu = () => window.__tempo && window.__tempo.G.mode === 'menu';
  const maybeReload = () => { if (fresh && atMenu() && !document.hidden) location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtl) { fresh = true; maybeReload(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; navigator.serviceWorker.getRegistration().then((g) => g && g.update()).catch(() => {}); maybeReload(); });
  setInterval(maybeReload, 2000);
}
</script>
'''
manifest = {
    'id': './', 'name': 'G$tick Golf', 'short_name': 'G$tick Golf', 'description': 'Pull back, flick through. A physics golf game.',
    'start_url': './', 'scope': './', 'display': 'standalone', 'background_color': '#1F3A2A', 'theme_color': '#1F3A2A',
    'icons': [
        {'src': 'icons/icon-192.png', 'sizes': '192x192', 'type': 'image/png'},
        {'src': 'icons/icon-512.png', 'sizes': '512x512', 'type': 'image/png'},
        {'src': 'icons/icon-maskable-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'},
    ],
}
# round 16.3: the free (SIL OFL) fonts shipped with the site in fonts/ and precached: the ball pictures' two, and (round 36) Barlow, the menus' font
BALL_FONTS = sorted(f for f in os.listdir('fonts') if f.endswith('.woff2')) if os.path.isdir('fonts') else []
core = ['./', './index.html', './three.min.js', './manifest.webmanifest'] + ['./' + f for f in DATA] + ['./icons/' + i for i in ICONS] + ['./splash/' + f for _, _, f in SPLASH] + ['./fonts/' + f for f in BALL_FONTS]
sw = '''// G$tick Golf service worker. Build __VER__.
// The page: network first (a new round shows up as soon as you're online), the cached copy when offline or after 4 s.
// three.js, icons and launch screens: from the cache. Google Fonts: cached the first time they load, then served from the cache.
const CORE = 'gstick-core-__VER__', FONTS = 'gstick-fonts', COURSES = 'gstick-courses';
const FILES = CORE_LIST;
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CORE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('gstick-core-') && k !== CORE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));
// Safari refuses a redirected response for a page load (e.g. /gstick-golf -> /gstick-golf/): hand back a clean copy
const clean = (res) => res.redirected ? res.blob().then((b) => new Response(b, { status: res.status, statusText: res.statusText, headers: res.headers })) : res;
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (r.mode === 'navigate') {
    // round 12.1: no-cache, so the browser checks with the server instead of reusing its own copy of the page (GitHub Pages lets
    // it keep one for 10 minutes, which held a new round back after an update)
    e.respondWith(Promise.race([fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }), timeout(4000)]).then(clean).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CORE).then((c) => c.put('./index.html', copy)); }
      return res;
    }).catch(() => caches.match('./index.html', { ignoreSearch: true })));
    return;
  }
  // round 11: a real course's file (round 18: and its scenery file): cached the first time it's played, by its versioned address; older versions are dropped
  if (u.origin === self.location.origin && (u.pathname.includes('/courses/') || u.pathname.includes('/scenery/')) && u.pathname.endsWith('.js')) {
    e.respondWith(caches.open(COURSES).then((c) => c.match(r).then((m) => m || fetch(r).then((res) => {
      if (res.ok) { c.put(r, res.clone()); c.keys().then((ks) => ks.forEach((k) => { const ku = new URL(k.url); if (ku.pathname === u.pathname && ku.search !== u.search) c.delete(k); })); }
      return res;
    }))));
    return;
  }
  if (u.origin === self.location.origin) { e.respondWith(caches.match(r, { ignoreSearch: true }).then((m) => m || fetch(r))); return; }
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then((c) => c.match(r).then((m) => m || fetch(r).then((res) => { if (res.ok || res.type === 'opaque') c.put(r, res.clone()); return res; }))));
  }
});
'''
# the build's title, font links and stylesheet belong in <head>; the markup and scripts after them in <body>
cut = body.index('</style>') + len('</style>')
index = head.replace('</head>\n<body>\n', body[:cut] + '\n</head>\n<body>\n') + body[cut:] + '\n' + sw_reg + '</body>\n</html>\n'
# build version: a hash of everything the site ships
h = hashlib.sha1(index.encode() + three + json.dumps(manifest).encode() + sw.encode() + ''.join(data[f] for f in DATA).encode() + json.dumps(course_ver).encode() + b''.join(open(os.path.join('fonts', f), 'rb').read() for f in BALL_FONTS))
for f in ICONS + [f for _, _, f in SPLASH]: h.update(open('app_assets/' + f, 'rb').read())
ver = h.hexdigest()[:10]
sw = sw.replace('__VER__', ver).replace('CORE_LIST', json.dumps(core))

open('index.html', 'w').write(index)
open('three.min.js', 'wb').write(three)
open('manifest.webmanifest', 'w').write(json.dumps(manifest, indent=1) + '\n')
open('sw.js', 'w').write(sw)
for d, files in (('icons', ICONS), ('splash', [f for _, _, f in SPLASH])):
    if os.path.isdir(d): shutil.rmtree(d)
    os.makedirs(d)
    for f in files: shutil.copy('app_assets/' + f, d + '/' + f)
open('.nojekyll', 'w').write('')   # GitHub Pages: serve the files as they are
print(len(out), 'build', ver)
