// Minimal no-browser rig for G$tick Golf: a tiny DOM, @napi-rs/canvas for 2D, three.js with a stub WebGL renderer.
// Runs the real game.js frame by frame on a simulated clock. Usage: const boot = require('./boot'); const g = boot(siteDir)
'use strict';
const vm = require('vm'), fs = require('fs'), path = require('path');
const NC = require(process.env.NAPI_CANVAS || '/opt/node-tools/node_modules/@napi-rs/canvas');
const W = +(process.env.RIG_W || 393), H = +(process.env.RIG_H || 852);   // round 19: RIG_W / RIG_H for a shot log's screen (402 x 874 on Taylor's iPhone)
{ const P = Object.getPrototypeOf(NC.createCanvas(1, 1).getContext('2d'));
  for (const m of ['drawImage', 'createPattern']) { const o = P[m]; P[m] = function (img, ...a) { if (img && img._nc) img = img._nc; else if (img && !(img instanceof NC.Image) && !(img && img.getContext && img.width !== undefined && img.constructor && img.constructor.name === 'CanvasElement')) { if (m === 'createPattern') return null; return; } return o.call(this, img, ...a); }; } }
function styleObj() { return new Proxy({ setProperty() {}, removeProperty() {}, getPropertyValue: () => '' }, { get: (o, k) => (k in o ? o[k] : ''), set: (o, k, v) => { o[k] = v; return true; } }); }
class ClassList { constructor(el) { this.s = new Set(); this.el = el; } add(...c) { c.forEach((x) => this.s.add(x)); } remove(...c) { c.forEach((x) => this.s.delete(x)); } toggle(c, f) { const on = f === undefined ? !this.s.has(c) : !!f; on ? this.s.add(c) : this.s.delete(c); return on; } contains(c) { return this.s.has(c); } replace(a, b) { this.s.delete(a); this.s.add(b); } get length() { return this.s.size; } toString() { return [...this.s].join(' '); } }
let doc;
class El extends EventTarget {
  constructor(tag) { super(); this.tagName = String(tag).toUpperCase(); this.nodeName = this.tagName; this.children = []; this.childNodes = this.children; this.parentNode = null; this.parentElement = null; this.style = styleObj(); this.classList = new ClassList(this); this.dataset = {}; this.attrs = {}; this._text = ''; this._html = ''; this.hidden = false; this.disabled = false; this.value = ''; this.checked = false; this.id = ''; this.scrollTop = 0; this.scrollLeft = 0; this.ownerDocument = doc; this.nodeType = 1; }
  get className() { return this.classList.toString(); } set className(v) { this.classList.s = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get textContent() { return this._text; } set textContent(v) { this._text = String(v); this.children.length = 0; }
  get innerText() { return this._text; } set innerText(v) { this.textContent = v; }
  get innerHTML() { return this._html; } set innerHTML(v) { this._html = String(v); this.children.length = 0; }
  get outerHTML() { return this._html; }
  get firstChild() { return this.children[0] || null; } get lastChild() { return this.children[this.children.length - 1] || null; } get firstElementChild() { return this.firstChild; }
  get nextSibling() { const p = this.parentNode; if (!p) return null; const i = p.children.indexOf(this); return p.children[i + 1] || null; }
  get childElementCount() { return this.children.length; } get isConnected() { return true; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'id') this.id = String(v); if (k === 'class') this.className = v; } getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; } removeAttribute(k) { delete this.attrs[k]; } hasAttribute(k) { return k in this.attrs; } toggleAttribute(k, f) { const on = f === undefined ? !(k in this.attrs) : f; on ? (this.attrs[k] = '') : delete this.attrs[k]; return on; }
  appendChild(c) { if (c && c.parentNode) c.remove(); if (c) { this.children.push(c); c.parentNode = this; c.parentElement = this; } return c; }
  append(...cs) { cs.forEach((c) => (typeof c === 'string' ? (this._text += c) : this.appendChild(c))); } prepend(...cs) { cs.forEach((c) => { if (typeof c !== 'string') { this.children.unshift(c); c.parentNode = this; } }); }
  insertBefore(c, r) { if (c.parentNode) c.remove(); const i = r ? this.children.indexOf(r) : -1; if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); c.parentNode = this; c.parentElement = this; return c; }
  insertAdjacentHTML() {} insertAdjacentElement(p, e) { this.appendChild(e); return e; }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; }
  replaceChildren(...cs) { this.children.length = 0; cs.forEach((c) => this.appendChild(c)); }
  replaceWith(e) { const p = this.parentNode; if (p) { const i = p.children.indexOf(this); p.children[i] = e; e.parentNode = p; } }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  contains(e) { for (let x = e; x; x = x.parentNode) if (x === this) return true; return false; }
  cloneNode() { const e = new El(this.tagName); e._html = this._html; e._text = this._text; return e; }
  matches(sel) { return matchOne(this, sel); }
  closest(sel) { for (let x = this; x && x instanceof El; x = x.parentNode) if (matchOne(x, sel)) return x; return null; }
  querySelectorAll(sel) { const out = []; const walk = (n) => { for (const c of n.children) { if (c instanceof El) { if (sel.split(',').some((s) => matchOne(c, s.trim()))) out.push(c); walk(c); } } }; walk(this); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  getElementsByTagName(t) { return this.querySelectorAll(t); }
  getBoundingClientRect() { if (this.classList.contains('card')) return { top: 50, left: 0, width: 120, height: 60, bottom: 110, right: 120, x: 0, y: 50 }; return { top: 0, left: 0, width: W, height: H, bottom: H, right: W, x: 0, y: 0 }; }
  get clientWidth() { return W; } get clientHeight() { return H; } get offsetWidth() { return W; } get offsetHeight() { return H; } get scrollHeight() { return H; } get scrollWidth() { return W; }
  focus() {} blur() {} click() { this.dispatchEvent(new Event('click', { bubbles: true })); } scrollTo() {} scrollIntoView() {} setPointerCapture() {} releasePointerCapture() {} hasPointerCapture() { return false; }
  animate() { return { finished: Promise.resolve(), cancel() {}, onfinish: null }; } getAnimations() { return []; }
  dispatchEvent(e) { const r = super.dispatchEvent(e); if (e.bubbles && !e._stop && this.parentNode) { try { Object.defineProperty(e, 'target', { value: e.target, configurable: true }); } catch (x) {} this.parentNode.dispatchEvent(e); } return r; }
}
function matchOne(el, sel) {
  const last = sel.trim().split(/\s+/).pop(); if (!last) return false;
  const m = last.match(/^([a-zA-Z0-9]*)((?:[#.][\w-]+|\[[^\]]+\])*)$/); if (!m) return false;
  if (m[1] && el.tagName !== m[1].toUpperCase()) return false;
  for (const p of (m[2].match(/[#.][\w-]+|\[[^\]]+\]/g) || [])) { if (p[0] === '#' && el.id !== p.slice(1)) return false; if (p[0] === '.' && !el.classList.contains(p.slice(1))) return false; if (p[0] === '[') { const [k] = p.slice(1, -1).split('='); if (!(k in el.attrs) && !(k.replace('data-', '') in el.dataset)) return false; } }
  return true;
}
function canvasEl() {
  const c = new El('canvas'); let nc = NC.createCanvas(300, 150);
  Object.defineProperty(c, 'width', { get: () => nc.width, set: (v) => { nc.width = Math.max(1, v | 0); } });
  Object.defineProperty(c, 'height', { get: () => nc.height, set: (v) => { nc.height = Math.max(1, v | 0); } });
  c.getContext = (k) => (k === '2d' ? nc.getContext('2d') : null); c.toDataURL = (...a) => nc.toDataURL(...a); c.toBlob = (f) => f(null); c._nc = nc;
  return c;
}
function boot(site, opts = {}) {
  const ids = new Map();
  doc = new EventTarget();
  const sim = { on: true, t: 1000 };
  const win = { sim };
  doc.documentElement = new El('html'); doc.head = new El('head'); doc.body = new El('body'); doc.documentElement.appendChild(doc.head); doc.documentElement.appendChild(doc.body);
  doc.createElement = (t) => (String(t).toLowerCase() === 'canvas' ? canvasEl() : new El(t));
  doc.createElementNS = (ns, t) => doc.createElement(t); doc.createTextNode = (t) => { const e = new El('#text'); e._text = t; return e; };
  doc.createDocumentFragment = () => new El('fragment');
  doc.getElementById = (id) => { if (!ids.has(id)) { const e = doc.createElement(/canvas|^c$|gl|overlay|fx/i.test(id) ? 'canvas' : 'div'); e.id = id; ids.set(id, e); doc.body.appendChild(e); } return ids.get(id); };
  doc.querySelectorAll = (s) => doc.body.querySelectorAll(s); doc.querySelector = (s) => doc.body.querySelector(s);
  doc.fonts = { ready: Promise.resolve(), load: () => Promise.resolve([]), check: () => true, add() {}, addEventListener() {} };
  doc.visibilityState = 'visible'; doc.hidden = false; doc.readyState = 'complete'; doc.activeElement = doc.body; doc.cookie = '';
  const store = new Map(); const ls = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), clear: () => store.clear(), key: (i) => [...store.keys()][i], get length() { return store.size; } };
  if (opts.storage) ls.setItem('tempo-golf-v1', opts.storage);
  const et = new EventTarget();
  Object.assign(win, {
    document: doc, localStorage: ls, sessionStorage: ls, innerWidth: W, innerHeight: H, devicePixelRatio: 2, screen: { width: W, height: H },
    navigator: { userAgent: 'rig', maxTouchPoints: 5, platform: 'iPhone', standalone: false, canShare: () => false, share: () => Promise.reject() },
    location: { href: 'http://localhost/', search: '', hash: '', origin: 'http://localhost', protocol: 'http:', reload() {} }, history: { replaceState() {}, pushState() {} },
    performance: { now: () => sim.t, mark() {}, measure() {} }, requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    setTimeout: (f, ms) => { if (opts.timers) opts.timers.push({ t: sim.t, ms }); return setTimeout(f, ms); }, clearTimeout, setInterval: () => 0, clearInterval() {}, queueMicrotask,
    matchMedia: () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {} }), ResizeObserver: class { observe() {} disconnect() {} }, IntersectionObserver: class { observe() {} disconnect() {} },
    visualViewport: Object.assign(new EventTarget(), { width: W, height: H, offsetTop: 0, offsetLeft: 0, scale: 1 }),
    getComputedStyle: () => styleObj(), addEventListener: et.addEventListener.bind(et), removeEventListener: et.removeEventListener.bind(et), dispatchEvent: et.dispatchEvent.bind(et),
    Image: class { constructor() { this.width = 1; this.height = 1; } set src(v) { this._src = v; setTimeout(() => this.onload && this.onload(), 0); } get src() { return this._src; } addEventListener(k, f) { if (k === 'load') this.onload = f; } },
    Path2D: NC.Path2D, ImageData: NC.ImageData, DOMMatrix: NC.DOMMatrix, HTMLCanvasElement: El, HTMLElement: El, Element: El, Node: El, Event, EventTarget, CustomEvent: globalThis.CustomEvent || Event,
    PointerEvent: class extends Event { constructor(t, o = {}) { super(t, o); const d = Object.assign({ pointerId: 1, clientX: 0, clientY: 0, button: 0, isPrimary: true, pointerType: 'touch' }, o); for (const k in d) if (!(k in Event.prototype)) this[k] = d[k]; } },
    MouseEvent: class extends Event { constructor(t, o = {}) { super(t, o); for (const k in o) if (!(k in Event.prototype)) this[k] = o[k]; } }, KeyboardEvent: class extends Event { constructor(t, o = {}) { super(t, o); for (const k in o) if (!(k in Event.prototype)) this[k] = o[k]; } },
    TouchEvent: class extends Event {}, Blob: globalThis.Blob, File: globalThis.File, URL: globalThis.URL, TextEncoder, TextDecoder, atob, btoa, console, fetch: undefined,
    AudioContext: undefined, webkitAudioContext: undefined, OfflineAudioContext: undefined, Promise, Intl, WebAssembly: undefined, crypto: globalThis.crypto, structuredClone,
  });
  if (opts.gl) for (const k of ['Float32Array', 'Float64Array', 'Uint8Array', 'Uint8ClampedArray', 'Uint16Array', 'Uint32Array', 'Int8Array', 'Int16Array', 'Int32Array', 'ArrayBuffer', 'DataView']) win[k] = globalThis[k];   // headless-gl only takes this realm's typed arrays
  win.window = win; win.self = win; win.globalThis = win; win.top = win; win.parent = win;
  const ctx = vm.createContext(win);
  // round 19: opts.seed makes Math.random repeatable (pictures to compare before / after a change)
  if (opts.seed != null) vm.runInContext('(() => { let a = ' + (opts.seed >>> 0) + '; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })()', ctx);
  const run = (f) => vm.runInContext(fs.readFileSync(path.join(site, f), 'utf8'), ctx, { filename: f });
  // round 19: with opts.seed, three's object ids (generateUUID) draw from their own stream, so adding objects doesn't shift the game's
  if (opts.seed != null) { let u = 7; win.__uuidRnd = () => (u = (u * 16807) % 2147483647) / 2147483647; vm.runInContext(fs.readFileSync(path.join(site, 'three.min.js'), 'utf8').split('4294967295*Math.random()').join('4294967295*__uuidRnd()'), ctx, { filename: 'three.min.js' }); }
  else run('three.min.js');
  const T3 = win.THREE;
  // round 17: opts.gl (a headless-gl context, test/rig17) gives the game a real WebGL1 renderer: real shader compiles and pictures
  if (opts.gl) { const Real = T3.WebGLRenderer, gl = opts.gl; T3.WebGLRenderer = function (p) { const cv = canvasEl(); cv.width = opts.glW || W; cv.height = opts.glH || H; try { Object.defineProperty(gl, 'canvas', { value: cv, configurable: true }); } catch (e) { gl.canvas = cv; } const r = new Real(Object.assign({}, p, { canvas: cv, context: gl })); r.setPixelRatio = () => {}; const ss = r.setSize.bind(r); r.setSize = (w, h) => ss(opts.glW || w, opts.glH || h, false); r.setSize(W, H); return r; }; }
  else T3.WebGLRenderer = function () { return { domElement: canvasEl(), capabilities: { maxTextureSize: 4096, getMaxAnisotropy: () => 8, isWebGL2: true }, extensions: { get: () => null }, setPixelRatio() {}, getPixelRatio: () => 2, setSize() {}, setClearColor() {}, setClearAlpha() {}, render() {}, compile() {}, dispose() {}, getContext: () => ({}), info: { render: { triangles: 0, calls: 0 }, memory: { geometries: 0, textures: 0 } }, shadowMap: {}, outputEncoding: 0, toneMapping: 0 }; };
  for (const f of ['engine.js', 'equipment.js', 'bag.js', 'career_data.js', 'career.js', 'trophies.js', 'crowd_bank.js', 'augusta.js']) if (fs.existsSync(path.join(site, f))) run(f);   // round 17: crowd_bank.js
  win.COURSE_FILES = {};
  require('../gamejs28')(site);   // round 28: game.js is built from game/
  run('game.js');
  if (!win.__tempo) throw new Error('game did not start');
  return { win, T: win.__tempo, sim, doc };
}
// the test kit's feel tester (test/kit/feel.js, PR #17), whose scripted thumb and analysis the rig reuses
boot.KIT = process.env.KIT || path.join(__dirname, '../kit/feel.js');
// round 19: the kit's page library and swing analysis, found by their function names (they were fixed line ranges, 96-198 and
// 201-279, which broke whenever feel.js changed above them). kitLines(src) gives the same lines as the old src.slice(95, 198)
boot.kitPart = (which) => {
  const L = fs.readFileSync(boot.KIT, 'utf8').split('\n');
  if (which === 'pageLib') { const a = L.findIndex((l) => /^function pageLib\(\) \{/.test(l)); let b = a; while (b < L.length && L[b] !== '}') b++; return L.slice(a, b + 1).join('\n'); }
  const a = L.findIndex((l) => /^function analyseSwing\(/.test(l)), b = L.findIndex((l) => /^function analysePutt\(/.test(l));
  return L.slice(a, b).join('\n');
};
module.exports = boot;
