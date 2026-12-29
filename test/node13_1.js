// round 13.1: the game in Node, with no browser: jsdom for the page, node-canvas for every 2D canvas (the course painting, the HUD
// overlay, textures), and a stand-in for three.js's WebGL renderer (nothing is drawn in 3D). It runs the real game.js frame by frame,
// so it catches errors and checks the numbers behind what you see (camera, ball size, power, map overlay, flags, divots), and it
// saves the 2D pictures the game paints (the course textures, the HUD overlay, the flags) as PNGs.
// Needs jsdom and canvas (npm i jsdom canvas): NODE_MODS=<their node_modules> OUT=dir node test/node13_1.js
const path = require('path'), fs = require('fs'), M = process.env.NODE_MODS || '/tmp/nm/node_modules', OUT = process.env.OUT || '/tmp/n131';
const { JSDOM } = require(path.join(M, 'jsdom')), Canvas = require(path.join(M, 'canvas'));
const ROOT = path.join(__dirname, '..'); fs.mkdirSync(OUT, { recursive: true });
module.exports = async function boot(opts = {}) {
  const src = fs.readFileSync(path.join(ROOT, 'game.src.html'), 'utf8');
  const html = src.replace(/<script[\s\S]*?<\/script>/g, '');
  const W = opts.w || 393, H = opts.h || 852;
  const dom = new JSDOM(html, { pretendToBeVisual: true, runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window, errs = [];
  w.addEventListener('error', (e) => errs.push(e.error || e.message));
  w.console.error = (...a) => errs.push(a.join(' '));
  Object.defineProperty(w, 'innerWidth', { value: W }); Object.defineProperty(w, 'innerHeight', { value: H }); w.devicePixelRatio = 2;
  // layout: every element reports the game's size; the club button sits where it does on an iPhone (bottom 12% of the screen)
  w.HTMLElement.prototype.getBoundingClientRect = function () {
    if (this.classList && this.classList.contains('clubball')) return { top: H * 0.855, left: W / 2 - 48, width: 96, height: 96, bottom: H * 0.855 + 96, right: W / 2 + 48, x: W / 2 - 48, y: H * 0.855 };
    return { top: 0, left: 0, width: W, height: H, bottom: H, right: W, x: 0, y: 0 };
  };
  for (const p of ['clientWidth', 'offsetWidth']) Object.defineProperty(w.HTMLElement.prototype, p, { get() { return W; } });
  for (const p of ['clientHeight', 'offsetHeight']) Object.defineProperty(w.HTMLElement.prototype, p, { get() { return H; } });
  // Path2D for node-canvas: record the path, replay it into the context's own path for fill / stroke / clip
  class Path2D { constructor() { this.ops = []; } }
  for (const m of ['moveTo', 'lineTo', 'closePath', 'rect', 'arc', 'arcTo', 'ellipse', 'bezierCurveTo', 'quadraticCurveTo']) Path2D.prototype[m] = function (...a) { this.ops.push([m, a]); };
  Path2D.prototype.addPath = function (p) { this.ops.push(...p.ops); };
  w.Path2D = Path2D;
  const CP = Canvas.CanvasRenderingContext2D.prototype;
  for (const m of ['fill', 'stroke', 'clip', 'isPointInPath']) {
    const orig = CP[m];
    CP[m] = function (...a) {
      if (a[0] instanceof Path2D) { const p = a.shift(); this.beginPath(); for (const [op, args] of p.ops) this[op](...args); }
      return orig.apply(this, a);
    };
  }
  // a real 2D canvas behind every <canvas> (jsdom uses node-canvas when it is installed; make sure of it)
  w.requestAnimationFrame = () => 0;
  w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
  w.ResizeObserver = class { observe() {} };
  w.AudioContext = undefined; w.webkitAudioContext = undefined;
  w.fetch = undefined;
  // three.js, with the renderer replaced: no GL, but the scene graph, cameras and geometry are all real
  w.eval(fs.readFileSync(path.join(ROOT, 'three.min.js'), 'utf8'));
  const T = w.THREE;
  T.WebGLRenderer = function () { return { domElement: w.document.createElement('canvas'), capabilities: { maxTextureSize: 4096, getMaxAnisotropy: () => 8 }, setPixelRatio() {}, getPixelRatio: () => 2, setSize() {}, setClearColor() {}, render() {}, compile() {}, info: { render: { triangles: 0, calls: 0 } } }; };
  if (opts.storage) w.localStorage.setItem('tempo-golf-v1', opts.storage);   // round 14: a save to load
  for (const f of ['engine.js', 'equipment.js', 'bag.js', 'career_data.js', 'career.js', 'trophies.js', 'augusta.js', 'sounds.js']) if (f !== 'sounds.js' || opts.sounds) w.eval(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  const courses = fs.readdirSync(path.join(ROOT, 'courses')).filter((f) => f.endsWith('.js'));
  for (const f of courses) w.eval(fs.readFileSync(path.join(ROOT, 'courses', f), 'utf8'));
  w.COURSE_FILES = {};
  require('./gamejs28')(ROOT);   // round 28: game.js is built from game/
  w.eval(fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8'));
  const Tm = w.__tempo;
  if (!Tm) throw new Error('game did not start: ' + errs.join(' | '));
  return { w, T: Tm, errs, OUT, Canvas, W, H };
};
