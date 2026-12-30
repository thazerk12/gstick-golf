// round 14: the game in plain Node with a tiny hand-made DOM (no jsdom, no browser, nothing to install). Elements are stubs found by
// id, 2D canvases accept every call and draw nothing, and three.js runs with its renderer replaced (as test/node13_1.js does). Enough
// to boot the real game.js, run its frames, and drive the menus, the pro shop and the bag through their own functions.
// const boot = require('./stubdom14'); const { T, w, errs } = boot({ store: '<save json>' });
const path = require('path'), fs = require('fs'), vm = require('vm');
const ROOT = path.join(__dirname, '..');

function makeCtx2d() {
  const grad = { addColorStop() {} };
  const base = {
    canvas: null, measureText: (t) => ({ width: String(t).length * 7, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }),
    createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => ({}), getTransform: () => ({ a: 1, d: 1 }),
    isPointInPath: () => false, getLineDash: () => [],
  };
  return new Proxy(base, { get(t, k) { if (k in t) return t[k]; return () => {}; }, set(t, k, v) { t[k] = v; return true; } });
}

function boot(opts = {}) {
  const W = opts.w || 393, H = opts.h || 852, errs = [], byId = {}, store = {};
  if (opts.store) { store['tempo-golf-v1'] = opts.store; store['gstick-beta1-wiped'] = 'test'; }   // Beta 1: a seeded save is a device that has already had its Beta 1 wipe
  if (opts.storage) Object.assign(store, opts.storage);
  class ClassList { constructor() { this.s = new Set(); } add(...c) { c.forEach((x) => this.s.add(x)); } remove(...c) { c.forEach((x) => this.s.delete(x)); } contains(c) { return this.s.has(c); } toggle(c, f) { const on = f == null ? !this.s.has(c) : !!f; if (on) this.s.add(c); else this.s.delete(c); return on; } }
  class El {
    constructor(tag, id) { this.tagName = (tag || 'div').toUpperCase(); this.id = id || ''; this.children = []; this.style = { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } }; this.classList = new ClassList(); this.dataset = {}; this.attrs = {}; this.listeners = {}; this._html = ''; this._text = ''; this.hidden = false; this.disabled = false; this.parentNode = null; this.width = 300; this.height = 150; this.value = ''; }
    set className(v) { this.classList = new ClassList(); String(v).split(/\s+/).filter(Boolean).forEach((c) => this.classList.add(c)); }
    get className() { return [...this.classList.s].join(' '); }
    set innerHTML(v) { this._html = String(v); this.children = []; }
    get innerHTML() { return this._html + this.children.map((c) => c.outer()).join(''); }
    set textContent(v) { this._text = String(v); this._html = ''; this.children = []; }
    get textContent() { return this._text || this._html.replace(/<[^>]*>/g, '') + this.children.map((c) => c.textContent).join(''); }
    outer() { return '<' + this.tagName.toLowerCase() + (this.className ? ' class="' + this.className + '"' : '') + (this.disabled ? ' disabled' : '') + '>' + this.innerHTML + '</' + this.tagName.toLowerCase() + '>'; }
    appendChild(c) { if (c.parentNode) c.remove(); this.children.push(c); c.parentNode = this; return c; }
    insertBefore(c) { return this.appendChild(c); }
    removeChild(c) { this.children = this.children.filter((k) => k !== c); c.parentNode = null; return c; }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    append(...c) { c.forEach((k) => (typeof k === 'string' ? (this._html += k) : this.appendChild(k))); }
    setAttribute(k, v) { this.attrs[k] = v; } getAttribute(k) { return this.attrs[k]; } removeAttribute(k) { delete this.attrs[k]; }
    addEventListener(t, f) { (this.listeners[t] || (this.listeners[t] = [])).push(f); } removeEventListener() {}
    dispatch(t, ev) { ev = Object.assign({ type: t, target: this, preventDefault() {}, stopPropagation() {} }, ev || {}); for (const f of this.listeners[t] || []) f.call(this, ev); if (t === 'click' && this.onclick) this.onclick(ev); }
    click() { if (!this.disabled) this.dispatch('click', { target: this }); }
    closest(sel) { let e = this; while (e) { if (sel[0] === '.' && e.classList.contains(sel.slice(1))) return e; e = e.parentNode; } return null; }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    querySelectorAll(sel) { const out = [], cls = sel.trim().split(/\s+/).pop(); const walk = (e) => { for (const c of e.children) { if ((cls[0] === '.' && c.classList.contains(cls.slice(1))) || c.tagName === cls.toUpperCase()) out.push(c); walk(c); } }; walk(this); return out; }
    getBoundingClientRect() { if (this.classList.contains('clubball')) return { top: H * 0.855, left: W / 2 - 48, width: 96, height: 96, bottom: H * 0.855 + 96, right: W / 2 + 48, x: W / 2 - 48, y: H * 0.855 }; return { top: 0, left: 0, width: W, height: H, bottom: H, right: W, x: 0, y: 0 }; }
    get clientWidth() { return W; } get clientHeight() { return H; } get offsetWidth() { return W; } get offsetHeight() { return H; }
    focus() {} blur() {} scrollTo() {} setPointerCapture() {} releasePointerCapture() {}
    getContext(kind) { if (kind !== '2d') return null; if (!this._ctx) { this._ctx = makeCtx2d(); this._ctx.canvas = this; } return this._ctx; }
    toDataURL() { return 'data:,'; }
  }
  const body = new El('body'), docEl = new El('html');
  const document = {
    body, documentElement: docEl, head: new El('head'), hidden: false, visibilityState: 'visible',
    getElementById(id) { return byId[id] || (byId[id] = new El('div', id)); },
    createElement(tag) { return new El(tag); }, createElementNS(ns, tag) { return new El(tag); },
    querySelectorAll(sel) { if (sel === '[data-back]') return opts.backs || []; return []; }, querySelector() { return null; },
    addEventListener() {}, removeEventListener() {},
    fonts: { load: () => Promise.resolve([]), check: () => false, ready: Promise.resolve() },
  };
  const localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const win = {
    document, localStorage, navigator: { userAgent: 'node', maxTouchPoints: 5, standalone: false }, devicePixelRatio: 2, innerWidth: W, innerHeight: H,
    screen: { width: W, height: H }, visualViewport: { width: W, height: H, offsetTop: 0, addEventListener() {} },
    addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addListener() {}, addEventListener() {} }),
    requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {},
    performance: { now: () => Date.now() }, ResizeObserver: class { observe() {} }, getComputedStyle: () => ({ getPropertyValue: () => '0px' }),
    alert: (m) => errs.push('alert: ' + m), confirm: () => (opts.confirm != null ? opts.confirm : true), console, Image: class { set src(v) { this._s = v; if (this.onload) setTimeout(() => this.onload(), 0); } },
    HTMLCanvasElement: El, Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array, Uint8ClampedArray, Int8Array, Int16Array, Float64Array, ArrayBuffer, DataView,
    Math, Date, JSON, Promise, Map, Set, WeakMap, Object, Array, Number, String, Boolean, Symbol, Error, TypeError, RangeError, Proxy, Reflect, isFinite, isNaN, parseFloat, parseInt,
    AudioContext: undefined, webkitAudioContext: undefined, fetch: undefined, location: { protocol: 'http:', href: 'http://localhost/', search: '' },
    Path2D: class { constructor() {} addPath() {} moveTo() {} lineTo() {} closePath() {} rect() {} arc() {} ellipse() {} bezierCurveTo() {} quadraticCurveTo() {} },
    TextDecoder, TextEncoder, atob: (s) => Buffer.from(s, 'base64').toString('binary'), btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
  };
  win.window = win; win.self = win; win.globalThis = win;
  const ctx = vm.createContext(win);
  const run = (f) => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  run('three.min.js');
  const T3 = win.THREE;
  T3.WebGLRenderer = function () { return { domElement: document.createElement('canvas'), capabilities: { maxTextureSize: 4096, getMaxAnisotropy: () => 8 }, setPixelRatio() {}, getPixelRatio: () => 2, setSize() {}, setClearColor() {}, render() {}, compile() {}, info: { render: { triangles: 0, calls: 0 } }, shadowMap: {}, outputEncoding: 0 }; };
  for (const f of ['engine.js', 'equipment.js', 'bag.js', 'career_data.js', 'career.js', 'trophies.js', 'pros.js', 'crowd_bank.js', 'augusta.js']) if (f !== 'crowd_bank.js' || fs.existsSync(path.join(ROOT, f))) run(f);   // round 17: crowd_bank.js
  if (opts.courses) for (const f of fs.readdirSync(path.join(ROOT, 'courses')).filter((x) => x.endsWith('.js'))) run('courses/' + f);
  win.COURSE_FILES = {};
  require('./gamejs28')(ROOT);   // round 28: game.js is built from game/
  try { run('game.js'); } catch (e) { errs.push(e.stack || String(e)); }
  return { w: win, T: win.__tempo, errs, store, byId, El };
}
module.exports = boot;
