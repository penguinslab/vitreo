/* Liquid Glass, explained — the page. The engine (stages, lenses, liquid field, loop, jelly, glass controls)
   comes from vitreo; what is here is this page's content: languages, artwork painted under the glass,
   the playground's physics, the kit's parts, the dock and the nav. */
import '@penguinslab/vitreo/stage.css';
import './style.css';
import {
  createStage, kick, onTick, setLightSource, invalidateStages, env, springStep, jellyTarget,
  LENS_EFFECTS, attachJelly, attachPressSwell, attachGlassSlider, attachGlassSwitch, attachSegmented, attachSvgRefraction,
} from '@penguinslab/vitreo';
import I18N from './i18n.json';

const root = document.documentElement, $ = (id) => document.getElementById(id);

/* ───── languages: English is the source text and the key; each other language is a dictionary from it ───── */
const LANGS = [['en', 'English'], ['ja', '日本語'], ['zh-Hans', '简体中文'], ['ko', '한국어'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch']];
let lang = 'en';
const REV = {}, KEYS = {}, langHooks = [], TITLE = document.title, FONT = { 'zh-Hans': 'Noto+Sans+SC', ko: 'Noto+Sans+KR' };
Object.keys(I18N).forEach((l) => { Object.keys(I18N[l]).forEach((k) => { KEYS[k] = 1; REV[I18N[l][k]] = k; }); });
function tr(k) { const d = I18N[lang]; return (d && d[k]) || k; }
function keyOf(s) { return KEYS[s] ? s : REV[s]; }
/* text set by script later is found again through the reverse table, so a node needs no marking */
function localize(el) {
  el.querySelectorAll('[data-t]').forEach((e) => { if (!e._k) e._k = e.innerHTML.trim(); e.innerHTML = tr(e._k); });
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = tw.nextNode())) {
    const p = n.parentElement; if (!p || p.closest('script, style, select, [data-t]')) continue;
    const t = n.nodeValue.trim(); if (!t) continue; const k = n._k || keyOf(t); if (!k) continue;
    n._k = k; const v = tr(k); if (v !== t) n.nodeValue = n.nodeValue.split(t).join(v);
  }
  el.querySelectorAll('[aria-label], [placeholder]').forEach((e) => {
    ['aria-label', 'placeholder'].forEach((a) => { const t = e.getAttribute(a), k = t && keyOf(t); if (k) e.setAttribute(a, tr(k)); });
  });
}
function pickLang() {
  let c = [];
  try { c.push(new URLSearchParams(location.search).get('lang')); } catch (err) { /* no query */ }
  try { c.push(localStorage.getItem('lg-lang')); } catch (err) { /* no storage */ }
  c = c.concat(navigator.languages || [navigator.language]);
  for (const x of c) { const l = String(x || '').toLowerCase(); if (!l) continue; let m = l.split('-')[0]; if (m === 'zh') m = 'zh-Hans'; if (m === 'en' || I18N[m]) return m; }
  return 'en';
}
function setLang(l, save) {
  lang = l === 'en' || I18N[l] ? l : 'en'; root.lang = lang;
  if (FONT[lang] && !document.getElementById('wf-' + lang)) { const lk = document.createElement('link'); lk.id = 'wf-' + lang; lk.rel = 'stylesheet'; lk.href = 'https://fonts.googleapis.com/css2?family=' + FONT[lang] + ':wght@400;500;700&display=swap'; document.head.appendChild(lk); }
  localize(document.body); document.title = tr(TITLE);
  document.querySelectorAll('[data-lang]').forEach((e) => { e.value = lang; });
  if (save) { try { localStorage.setItem('lg-lang', lang); } catch (err) { /* no storage */ } }
  langHooks.forEach((f) => f());
}
document.querySelectorAll('[data-lang]').forEach((e) => {
  LANGS.forEach((d) => { if (d[0] !== 'en' && !I18N[d[0]]) return; const o = document.createElement('option'); o.value = d[0]; o.lang = d[0]; o.textContent = e.closest('nav') ? d[0].slice(0, 2).toUpperCase() : d[1]; o.title = d[1]; e.appendChild(o); });
  e.addEventListener('change', () => setLang(e.value, true));
});
setLang(pickLang(), false);

const calm = env.reducedMotion;
const pageDark = () => env.dark;

/* a short falling or rising tone, and a buzz where the device has one; both are off until the switch is on */
let ac = null, snd = false, lastHit = 0;
function fx(f0, f1, ms, vib, vol) {
  if (!snd) return;
  if (vib && navigator.vibrate) { try { navigator.vibrate(vib); } catch (err) { /* blocked */ } }
  if (!ac) return;
  const t = ac.currentTime, d = ms / 1000, o = ac.createOscillator(), g = ac.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol || .12, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d + .02);
}
function setSnd(on) {
  snd = on; if (!on) return true; const A = window.AudioContext || window.webkitAudioContext;
  if (!A && !navigator.vibrate) { snd = false; return false; }
  if (A) { try { if (!ac) ac = new A(); if (ac.state === 'suspended') ac.resume(); } catch (err) { ac = null; } }
  fx(520, 780, 120, 8); return true;
}
function hit(v) { const now = performance.now(); if (v < 9 || now - lastHit < 90) return; lastHit = now; fx(140 + v * 5, 90, 70, v > 22 ? 6 : 0, Math.min(.1, v * .004)); }

/* ───── artwork painted under the glass of some stages ───── */
/* clip a painter to the sandbox, so nothing busy sits under the controls */
function boxClip(g, st) { const b = st.el.querySelector('.play__box'); if (!b) return false; const s = st.el.getBoundingClientRect(), r = b.getBoundingClientRect(); g.save(); g.beginPath(); if (g.roundRect) g.roundRect(r.left - s.left, r.top - s.top, r.width, r.height, 28); else g.rect(r.left - s.left, r.top - s.top, r.width, r.height); g.clip(); return true; }
const ART = {
  type(g, w, h, col, ink, st) {
    if (!boxClip(g, st)) return; const fs = Math.max(44, Math.min(w * .1, 116)); g.fillStyle = ink; g.font = '600 ' + Math.round(fs) + 'px Figtree, sans-serif'; g.textBaseline = 'alphabetic'; if ('letterSpacing' in g) g.letterSpacing = '-0.04em';
    for (let y = fs * 1.02, r = 0; y < h + fs; y += fs * 1.1, r++) g.fillText('Liquid Glass  Liquid Glass  Liquid Glass  Liquid Glass', r % 2 ? -fs * 2.3 : -fs * .2, y);
    if ('letterSpacing' in g) g.letterSpacing = '0px'; g.restore();
  },
  grid(g, w, h, col, ink, st) {
    if (!boxClip(g, st)) return; g.strokeStyle = ink;
    for (let x = 0, i = 0; x < w; x += 28, i++) { g.globalAlpha = i % 4 ? .28 : .7; g.lineWidth = i % 4 ? 1 : 1.5; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0, j = 0; y < h; y += 28, j++) { g.globalAlpha = j % 4 ? .28 : .7; g.lineWidth = j % 4 ? 1 : 1.5; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.globalAlpha = 1; g.restore();
  },
  rings(g, w, h, col) {
    g.strokeStyle = col; g.lineWidth = 2; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(w * .5, h * .46, 60 + i * Math.max(46, w * .06), 0, 6.2832); g.stroke(); }
    g.lineWidth = 1; for (let x = 24; x < w; x += 48) for (let y = 24; y < h; y += 48) { g.fillStyle = col; g.beginPath(); g.arc(x, y, 1.6, 0, 6.2832); g.fill(); }
  },
  kit(g, w, h, col, ink, st) {
    const s = st.el.getBoundingClientRect();
    st.el.querySelectorAll('.kc__b[data-p]').forEach((b) => {
      const r = b.getBoundingClientRect(), x = r.left - s.left, y = r.top - s.top, W = r.width, H = r.height, p = b.dataset.p; let i, j;
      g.save(); g.beginPath(); if (g.roundRect) g.roundRect(x, y, W, H, 14); else g.rect(x, y, W, H); g.clip(); g.strokeStyle = g.fillStyle = ink; g.globalAlpha = .34;
      if (p === 'stripes') { g.lineWidth = 5; for (i = -H; i < W; i += 22) { g.beginPath(); g.moveTo(x + i, y + H); g.lineTo(x + i + H, y); g.stroke(); } }
      else if (p === 'dots') { for (i = 9; i < W; i += 22) for (j = 9; j < H; j += 22) { g.beginPath(); g.arc(x + i, y + j, 2.6, 0, 6.2832); g.fill(); } }
      else if (p === 'cross') { g.lineWidth = 1.5; const cx = x + W / 2, cy = y + H / 2; for (i = 1; i < 7; i++) { g.beginPath(); g.arc(cx, cy, i * 24, 0, 6.2832); g.stroke(); } g.beginPath(); g.moveTo(x, cy); g.lineTo(x + W, cy); g.moveTo(cx, y); g.lineTo(cx, y + H); g.stroke(); }
      else if (p === 'type') { g.font = '600 30px Figtree, sans-serif'; g.textBaseline = 'alphabetic'; for (j = 30, i = 0; j < H + 30; j += 38, i++) g.fillText('Liquid Glass 0123 Liquid Glass 4567', x - (i % 2) * 70, y + j); }
      g.restore();
    });
  },
  word(g, w, h, col) {
    g.fillStyle = col; g.font = '600 ' + Math.round(Math.min(w * .19, h * .62)) + 'px Figtree, sans-serif'; g.textBaseline = 'alphabetic';
    if ('letterSpacing' in g) g.letterSpacing = '-0.05em'; g.fillText('Liquid Glass', w * .02, h * .96); if ('letterSpacing' in g) g.letterSpacing = '0px';
  },
};
/* the painter follows the stage's data-art, so the playground can switch what lies under */
const paintArt = (g, info) => { const f = ART[info.stage.el.dataset.art]; if (f) f(g, info.width, info.height, info.art, info.text, info.stage); };

/* ───── stages ───── */
const COLORS = ['--bd-sky', '--bd-rose', '--bd-sun', '--bd-mint'];
const stages = Array.from(document.querySelectorAll('.stage'), (el) => createStage(el, { colors: COLORS, art: paintArt }));
const stageOf = (el) => stages.find((s) => s.el === el);
const relaidAll = () => invalidateStages();

/* ───── light: the kit's pad adds to the pointer and scroll lean that core applies ───── */
const pv = { x: 0, y: 0 };

/* ───── draggable ornaments: they stretch along the drag and wobble back like jelly ───── */
/* let go while moving, they fly on and splash where they hit the edge of their section */
document.querySelectorAll('.orn').forEach((o) => {
  const st = stageOf(o.closest('.stage')); let timer = 0;
  /* left alone for a while, it floats home, so it does not stay on top of the words */
  const wait = () => { clearTimeout(timer); timer = setTimeout(() => { if (h.dragging || h.flying) wait(); else goHome(); }, 3200); };
  const goHome = () => {
    const a = o.getBoundingClientRect(); for (const k of ['left', 'top', 'right', 'bottom', 'animation', 'transform']) o.style.removeProperty(k);
    const b = o.getBoundingClientRect(); if (env.reducedMotion) { invalidateStages(); return; }
    o.style.pointerEvents = 'none'; kick(1100);
    o.animate([{ translate: `${a.left - b.left}px ${a.top - b.top}px` }, { translate: '0 0' }], { duration: 950, easing: 'cubic-bezier(.3, 1.35, .5, 1)' }).onfinish = () => { o.style.pointerEvents = ''; };
  };
  const h = attachJelly(o, { toss: true, onGrab: () => clearTimeout(timer), onRelease: wait, onHit(x, y, v) { if (!st) return; st.ripple(x, y, Math.min(14, 5 + v * .006)); if (v > 350) st.splash(x, y, v > 1200 ? 6 : 4, 260); } });
});

/* ───── the menu grows out of its button ───── */
const more = $('more');
function setMore(open) { more.classList.toggle('open', open); more.setAttribute('aria-expanded', open ? 'true' : 'false'); kick(700); }
more.addEventListener('click', (ev) => { ev.stopPropagation(); setMore(!more.classList.contains('open')); });
document.addEventListener('click', () => { if (more.classList.contains('open')) setMore(false); });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && more.classList.contains('open')) setMore(false); });

/* ───── segmented control with a sliding glass drop, and the density slider ───── */
const cards = document.querySelectorAll('#cards .card'), bento = stageOf($('bento'));
attachSegmented($('seg'), {
  drop: $('segDrop'),
  onSelect(b) { cards.forEach((c) => { c.hidden = !(b.dataset.f === 'all' || c.dataset.c === b.dataset.f); }); if (bento) bento.invalidate(); },
});
const dens = $('dens');
function applyDens() { const t = dens.value / 100, dark = pageDark(); const fill = (dark ? .2 : .12) + (dark ? .7 : .74) * t; cards.forEach((c) => c.style.setProperty('--fill', fill.toFixed(3))); if (bento) { bento.frost = 1 + 23 * t; bento.invalidate(false); } }
attachGlassSlider(dens, $('densDrop'), { onInput: applyDens });

/* ───── playground: throwable liquid pieces, and a panel that tunes the shader live ───── */
const playEl = $('playStage'), box = $('box'), play = stageOf(playEl);
let blobs = [], grav = false, bsize = 96, hue = 0;
const gv = { x: 0, y: .6 };
const LQ = play ? play.liquid : { bevel: 30, refraction: 38, dispersion: 2.6, merge: 30, magnification: 1, frost: 0, tint: 0 };
if (play) play.clip = $('ctl');
/* on a phone the hero's pieces are as small as the heading's letters, so they bend less */
const heroSt = stageOf($('top')), small = matchMedia('(max-width: 720px)');
const HERO_DEFAULT = heroSt ? { ...heroSt.liquid } : null;
function heroLiq() { if (heroSt) { heroSt.liquid = small.matches ? { ...HERO_DEFAULT, bevel: 16, refraction: 18, dispersion: 1.6 } : { ...HERO_DEFAULT }; heroSt.invalidate(false); } }
heroLiq(); addEventListener('resize', heroLiq);
/* the pieces rest just outside the heading, whatever its width in this language */
const heroH = document.querySelector('.hero h1');
function heroFit() {
  let w = 0; const rg = document.createRange();
  heroH.querySelectorAll('span').forEach((sp) => { rg.selectNodeContents(sp); w = Math.max(w, rg.getBoundingClientRect().width); });
  if (w) heroH.closest('.hero').style.setProperty('--hw', (w / 2).toFixed(1) + 'px');
}
function relaid() { heroFit(); relaidAll(); }
heroFit(); addEventListener('resize', heroFit); if (document.fonts && document.fonts.ready) document.fonts.ready.then(heroFit);
langHooks.push(() => {
  dispatchEvent(new Event('resize')); relaid();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(relaid);
  setTimeout(() => { dispatchEvent(new Event('resize')); relaid(); }, 600); setTimeout(() => { dispatchEvent(new Event('resize')); relaid(); }, 2400);
});
function bdim(b) { const s = bsize * (b ? b.k : 1); return playEl.dataset.shape === 'pill' ? [s * 1.7, s * .62] : [s, s]; }
const ripAt = (st, x, y, amp) => { if (st) st.ripple(x, y, amp); };
/* the kind of glass: one effect for every piece, or a different one for each */
const fxSel = $('fxSel'), FX = LENS_EFFECTS.slice(1);
const FX_NAME = { none: 'Plain glass', kaleidoscope: 'Kaleidoscope', fluted: 'Fluted glass', bubble: 'Soap bubble', swirl: 'Swirl', mirror: 'Mirror ball', gem: 'Gemstone', pixel: 'Pixel art', line: 'Line drawing', 'black-hole': 'Black hole' };
let made = 0;
function setFx(el, i) { const v = fxSel.value || 'none'; el.dataset.effect = v === 'mix' ? FX[(i * 4) % FX.length] : v; }
['none', 'mix', ...FX].forEach((v) => { const o = document.createElement('option'); o.value = v; fxSel.appendChild(o); });
fxSel.value = 'mix';
function nameFx() { Array.from(fxSel.options).forEach((o) => { o.textContent = tr(o.value === 'mix' ? 'A different one each' : FX_NAME[o.value]); }); }
nameFx(); langHooks.push(nameFx);
fxSel.addEventListener('change', () => { blobs.forEach((b, i) => setFx(b.el, i)); wakeBlobs(); });
function addBlob(cx, cy, vx, vy, k) {
  if (blobs.length >= 9) blobs.shift().el.remove();
  const el = document.createElement('div'); el.className = 'glass is-thin blob'; el.setAttribute('data-lens', ''); el.setAttribute('data-liquid', ''); el.setAttribute('aria-hidden', 'true'); setFx(el, made++);
  const b = { el, k: k || 1, x: 0, y: 0, vx: vx || 0, vy: vy || 0, sx: calm ? 1 : .2, sy: calm ? 1 : .2, jx: 0, jy: 0, tx: 0, ty: 0, drag: false, ox: 0, oy: 0, tap: 0, px: 0, py: 0, born: performance.now(), rest: false };
  const d = bdim(b); el.dataset.tint = hue++ % 4;
  b.x = b.lx = cx - d[0] / 2; b.y = b.ly = cy - d[1] / 2; b.lsx = b.sx; b.lsy = b.sy; el.style.setProperty('--bk', b.k.toFixed(3));
  el.addEventListener('pointerdown', (ev) => {
    const r = box.getBoundingClientRect(), now = performance.now(), twice = now - b.tap < 340 && Math.hypot(ev.clientX - b.px, ev.clientY - b.py) < 24;
    b.tap = twice ? 0 : now; b.px = ev.clientX; b.py = ev.clientY; if (twice && split(b)) { ripAt(play, ev.clientX, ev.clientY, 10); fx(520, 250, 110, 10); return; }
    b.drag = true; b.rest = false; el.setPointerCapture(ev.pointerId); b.ox = ev.clientX - r.left - b.x; b.oy = ev.clientY - r.top - b.y; b.tx = b.x; b.ty = b.y; b.vx = b.vy = 0; b.jx += 1.4; b.jy += 1.4; kick(100);
  });
  el.addEventListener('pointermove', (ev) => { if (!b.drag) return; const r = box.getBoundingClientRect(); b.tx = ev.clientX - r.left - b.ox; b.ty = ev.clientY - r.top - b.oy; kick(100); });
  const end = () => { b.drag = false; const sp = Math.hypot(b.vx, b.vy); if (sp > 42) { b.vx *= 42 / sp; b.vy *= 42 / sp; } kick(100); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  box.appendChild(el); blobs.push(b); kick(100); return b;
}
/* a piece pressed twice in a row parts into two smaller ones */
function split(b) {
  if (b.k < .5 || blobs.length >= 9) return false;
  let d = bdim(b); const cx = b.x + d[0] / 2, cy = b.y + d[1] / 2, a = Math.random() * 6.2832, c = Math.cos(a) * 7, s = Math.sin(a) * 7;
  b.k *= .72; b.el.style.setProperty('--bk', b.k.toFixed(3)); d = bdim(b); b.x = b.lx = cx - d[0] / 2 + c; b.y = b.ly = cy - d[1] / 2 + s; b.drag = false; b.vx = c; b.vy = s; b.jx += 3; b.jy += 3; b.born = performance.now(); b.near = true; b.rest = false;
  const n = addBlob(cx - c, cy - s, -c, -s, b.k); n.sx = n.sy = n.lsx = n.lsy = 1; n.jx = n.jy = 3; n.near = true; return true;
}
function seed() { blobs.forEach((b) => b.el.remove()); blobs = []; const W = box.clientWidth, H = box.clientHeight; [[.24, .3, 1.2, .6], [.42, .34, -1, .8], [.7, .62, -.8, -.9], [.56, .7, .9, -.5]].forEach((q) => addBlob(W * q[0], H * q[1], q[2], q[3])); }
const pull = { on: false, x: 0, y: 0 }; let held = null, sub = 1, cover = 0;
const ctl = $('ctl'), narrow = matchMedia('(max-width: 900px)'), flat = matchMedia('(max-height: 480px) and (orientation: landscape)');
const BLOB_SPRING = { stiffness: 210, damping: 13 };
/* one fixed step of the sandbox; returns true while anything in it still moves */
function stepPlay() {
  const W = box.clientWidth, H = box.clientHeight - cover; let moving = false; rejoin();
  for (const b of blobs) {
    const d = bdim(b); b.lx = b.x; b.ly = b.y; b.lsx = b.sx; b.lsy = b.sy;
    if (b.drag) { const qx = (b.tx - b.x) / sub, qy = (b.ty - b.y) / sub; b.vx = b.vx * .4 + qx * .6; b.vy = b.vy * .4 + qy * .6; b.x += qx; b.y += qy; }
    else if (!calm) {
      if (pull.on) { const mx = pull.x - b.x - d[0] / 2, my = pull.y - b.y - d[1] / 2, ml = Math.hypot(mx, my) || 1; b.vx = (b.vx + mx / ml * 1.3) * .93; b.vy = (b.vy + my / ml * 1.3) * .93; }
      if (grav) { b.vx += gv.x; b.vy += gv.y; } const f = grav ? .992 : .986; b.vx *= f; b.vy *= f; b.x += b.vx; b.y += b.vy;
      if (b.x < 0) { b.x = 0; hit(Math.abs(b.vx)); b.jx -= Math.abs(b.vx) * .22; b.jy += Math.abs(b.vx) * .12; b.vx = Math.abs(b.vx) * .62; } else if (b.x > W - d[0]) { b.x = Math.max(0, W - d[0]); hit(Math.abs(b.vx)); b.jx -= Math.abs(b.vx) * .22; b.jy += Math.abs(b.vx) * .12; b.vx = -Math.abs(b.vx) * .62; }
      if (b.y < 0) { b.y = 0; hit(Math.abs(b.vy)); b.jy -= Math.abs(b.vy) * .22; b.jx += Math.abs(b.vy) * .12; b.vy = Math.abs(b.vy) * .62; } else if (b.y > H - d[1]) { b.y = Math.max(0, H - d[1]); hit(Math.abs(b.vy)); b.jy -= Math.abs(b.vy) * .22; b.jx += Math.abs(b.vy) * .12; b.vy = -Math.abs(b.vy) * .62; if (grav && gv.y > .3 && Math.abs(b.vy) < 1.2) b.vy = 0; }
    }
  }
  if (!calm) for (let i = 0; i < blobs.length; i++) for (let j = i + 1; j < blobs.length; j++) {   /* soft push, so fused pieces keep some of their own shape */
    const a = blobs[i], c = blobs[j], da = bdim(a), dc = bdim(c), dx = c.x + dc[0] / 2 - a.x - da[0] / 2, dy = c.y + dc[1] / 2 - a.y - da[1] / 2, dist = Math.hypot(dx, dy) || .01, min = (Math.min(da[0], da[1]) + Math.min(dc[0], dc[1])) * .36;
    if (dist < min && !(a.k < 1 && c.k < 1 && !a.near && !c.near)) { const pu = (min - dist) * .035, nx = dx / dist, ny = dy / dist; if (!a.drag) { a.vx -= nx * pu; a.vy -= ny * pu; } if (!c.drag) { c.vx += nx * pu; c.vy += ny * pu; } }
  }
  for (const b of blobs) {
    if (!calm) {
      const [tx, ty] = jellyTarget(b.vx, b.vy, .011, .006, 30);
      [b.sx, b.jx] = springStep(b.sx, b.jx, tx, BLOB_SPRING); [b.sy, b.jy] = springStep(b.sy, b.jy, ty, BLOB_SPRING);
      b.sx = Math.max(.2, b.sx); b.sy = Math.max(.2, b.sy);
    }
    /* a piece that has come to rest stops asking for frames (battery) */
    /* under reduced motion only a dragged piece moves */
    const busy = b.drag || (!calm && (pull.on || grav || Math.abs(b.vx) + Math.abs(b.vy) > .02 || Math.abs(b.sx - 1) + Math.abs(b.sy - 1) + Math.abs(b.jx) + Math.abs(b.jy) > .004));
    if (!busy && !b.rest) { b.vx = b.vy = b.jx = b.jy = 0; b.sx = b.sy = 1; b.rest = true; }
    else if (busy) b.rest = false;
    if (!b.rest) moving = true;
  }
  return moving;
}
function drawPlay(m) {
  for (const b of blobs) {
    const x = b.drag ? b.tx : b.lx + (b.x - b.lx) * m, y = b.drag ? b.ty : b.ly + (b.y - b.ly) * m;
    const t = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) scale(' + (b.lsx + (b.sx - b.lsx) * m).toFixed(3) + ',' + (b.lsy + (b.sy - b.lsy) * m).toFixed(3) + ')';
    if (b.el.style.transform !== t) b.el.style.transform = t;
  }
}
/* an empty spot: a short press adds a piece, a long one pulls the pieces toward the finger */
function pullTo(ev) { const r = box.getBoundingClientRect(); pull.x = ev.clientX - r.left; pull.y = ev.clientY - r.top; }
box.addEventListener('pointerdown', (ev) => { if (ev.target !== box) return; held = { x: ev.clientX, y: ev.clientY, to: setTimeout(() => { if (held) { pull.on = true; kick(100); } }, 240) }; pullTo(ev); box.setPointerCapture(ev.pointerId); });
box.addEventListener('pointermove', (ev) => { if (held) pullTo(ev); });
const letGo = (ev) => {
  if (!held) return; clearTimeout(held.to); const quick = !pull.on && ev.type === 'pointerup' && Math.hypot(ev.clientX - held.x, ev.clientY - held.y) < 10; pull.on = false; held = null;
  if (quick) { const r = box.getBoundingClientRect(); addBlob(ev.clientX - r.left, ev.clientY - r.top, 0, 0); ripAt(play, ev.clientX, ev.clientY, 12); if (play) play.splash(ev.clientX, ev.clientY, 6, 220); fx(700, 430, 70, 6); }
  kick(100);
};
box.addEventListener('pointerup', letGo); box.addEventListener('pointercancel', letGo); box.addEventListener('contextmenu', (ev) => ev.preventDefault());
const wakeBlobs = () => { blobs.forEach((b) => { b.rest = false; }); kick(100); };
$('pAdd').addEventListener('click', () => { addBlob(box.clientWidth * (.2 + Math.random() * .6), bsize * .7, (Math.random() - .5) * 10, 4); });
$('pScatter').addEventListener('click', () => { blobs.forEach((b) => { const a = Math.random() * 6.2832, sp = 14 + Math.random() * 14; b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp; }); wakeBlobs(); });
$('pGather').addEventListener('click', () => { const cx = box.clientWidth / 2, cy = box.clientHeight / 2; blobs.forEach((b) => { const d = bdim(b); b.vx = (cx - d[0] / 2 - b.x) * .07; b.vy = (cy - d[1] / 2 - b.y) * .07; }); wakeBlobs(); });
$('pReset').addEventListener('click', seed);
/* two parted pieces that are laid over each other become one again (area is kept) */
function rejoin() {
  const now = performance.now();
  for (let i = 0; i < blobs.length; i++) for (let j = i + 1; j < blobs.length; j++) {
    let a = blobs[i], c = blobs[j]; if (a.k >= 1 || c.k >= 1) continue;
    let da = bdim(a); const dc = bdim(c); let ax = a.x + da[0] / 2, ay = a.y + da[1] / 2; const cx = c.x + dc[0] / 2, cy = c.y + dc[1] / 2, gap = Math.hypot(cx - ax, cy - ay) / (Math.min(da[0], da[1]) + Math.min(dc[0], dc[1]));
    if (a.near || c.near) { if (gap > .45) a.near = c.near = false; continue; }   /* fresh halves must first move apart */
    if (gap > .3 || now - a.born < 500 || now - c.born < 500) continue;
    if (c.drag) { const t = a; a = c; c = t; ax = cx; ay = cy; }
    a.k = Math.min(1, Math.hypot(a.k, c.k)); a.el.style.setProperty('--bk', a.k.toFixed(3)); da = bdim(a); a.x = ax - da[0] / 2; a.y = ay - da[1] / 2; if (a.drag) { a.tx = a.x; a.ty = a.y; a.ox = da[0] / 2; a.oy = da[1] / 2; } a.jx += 3; a.jy += 3; a.born = now; a.rest = false;
    c.el.remove(); blobs.splice(blobs.indexOf(c), 1); const s = box.getBoundingClientRect(); ripAt(play, s.left + ax, s.top + ay, 8); fx(240, 520, 150, 14); return;
  }
}
/* gravity: off until asked for; while it is on, a phone's tilt sets its direction (the sensor is read only then) */
function onTilt(ev) {
  if (ev.beta === null || ev.gamma === null) return;
  const b = ev.beta * Math.PI / 180, g = ev.gamma * Math.PI / 180, x = Math.sin(g) * Math.cos(b), y = Math.sin(b), a = ((screen.orientation && screen.orientation.angle) || 0) * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
  gv.x = (x * c + y * sn) * .9; gv.y = (y * c - x * sn) * .9;
}
function setGrav(on) {
  grav = on; gv.x = 0; gv.y = .6; removeEventListener('deviceorientation', onTilt); wakeBlobs();
  if (!on || calm || !('DeviceOrientationEvent' in window)) return;
  const D = window.DeviceOrientationEvent, listen = () => { if (grav) addEventListener('deviceorientation', onTilt); };
  if (typeof D.requestPermission === 'function') D.requestPermission().then((r) => { if (r === 'granted') listen(); }).catch(() => {}); else listen();
}
const plate = $('plate'), pPlate = $('pPlate');
pPlate.addEventListener('click', () => { plate.hidden = !plate.hidden; pPlate.setAttribute('aria-pressed', plate.hidden ? 'false' : 'true'); pPlate.textContent = tr(plate.hidden ? 'Put the plate back' : 'Hide the plate'); kick(300); });
(() => {
  let on = false, ox = 0, oy = 0;
  plate.addEventListener('pointerdown', (ev) => { const q = plate.getBoundingClientRect(); on = true; plate.setPointerCapture(ev.pointerId); ox = ev.clientX - q.left; oy = ev.clientY - q.top; });
  plate.addEventListener('pointermove', (ev) => { if (!on) return; const r = box.getBoundingClientRect(); plate.style.right = plate.style.bottom = 'auto'; plate.style.left = Math.max(0, Math.min(r.width - plate.offsetWidth, ev.clientX - r.left - ox)) + 'px'; plate.style.top = Math.max(0, Math.min(r.height - plate.offsetHeight, ev.clientY - r.top - oy)) + 'px'; kick(200); });
  const end = () => { on = false; }; plate.addEventListener('pointerup', end); plate.addEventListener('pointercancel', end);
})();
/* the panel's sliders drive the liquid uniforms live */
const fmt = { size: (v) => v + 'px', refr: (v) => v + 'px', bevel: (v) => v + 'px', disp: (v) => (+v).toFixed(1) + 'px', mag: (v) => (+v).toFixed(2) + '×', frost: (v) => (+v).toFixed(1) + 'px', k: (v) => v + 'px' };
const LQ_KEY = { refr: 'refraction', bevel: 'bevel', disp: 'dispersion', mag: 'magnification', frost: 'frost', k: 'merge' };
const gss = Array.from(document.querySelectorAll('.gs'), (l) => {
  const inp = l.querySelector('input'), k = inp.dataset.k;
  return attachGlassSlider(inp, l.querySelector('.gs__drop'), {
    output: l.querySelector('output'), format: fmt[k],
    onInput(v) { if (k === 'size') { bsize = v; playEl.style.setProperty('--bs', v + 'px'); wakeBlobs(); } else LQ[LQ_KEY[k]] = v; },
  });
});
attachSegmented($('shapeSeg'), { onSelect(b, v) { playEl.dataset.shape = v; wakeBlobs(); } });
attachSegmented($('artSeg'), { onSelect(b, v) { playEl.dataset.art = v; if (play) play.invalidate(); } });
document.querySelectorAll('.gsw__t').forEach((t) => {
  const k = t.dataset.k;
  if (k === 'dark') t.setAttribute('aria-checked', pageDark() ? 'true' : 'false');
  attachGlassSwitch(t, {
    onChange(on) {
      if (k === 'grav') setGrav(on);
      else if (k === 'snd') return setSnd(on);
      else if (k === 'tint') LQ.tint = on ? .6 : 0;
      else { root.dataset.theme = on ? 'dark' : 'light'; applyDens(); }
    },
  });
});
/* phone: the panel is a sheet over the sandbox; one group is open at a time, and the pieces stay above it */
(() => {
  const tabs = $('ctlTabs').querySelectorAll('button');
  tabs.forEach((t) => {
    t.addEventListener('click', () => {
      const open = t.getAttribute('aria-expanded') !== 'true';
      tabs.forEach((x) => { const on = open && x === t; x.setAttribute('aria-expanded', on ? 'true' : 'false'); $(x.getAttribute('aria-controls')).classList.toggle('is-on', on); });
      dispatchEvent(new Event('resize')); kick(600); wakeBlobs();
    });
  });
})();
seed();

/* ───── kit: eleven parts, each with pointer and keyboard handling ───── */
const kitEl = $('kitStage'), kit = stageOf(kitEl);
if (kit) kit.liquid = { bevel: 14, refraction: 22, dispersion: 2, merge: 18, magnification: 1, frost: 0, tint: 0 };
function kitInk() { if (kit) kit.invalidate(); }
function whenSized(fn) { fn(); addEventListener('resize', fn); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fn); }

/* tab bar: the lens can be pressed to a tab or dragged along the bar; it settles on the nearest one */
(() => {
  const bar = $('ktab'), dr = bar.querySelector('.ktab__drop'), tabs = Array.from(bar.querySelectorAll('button')), page = $('ktabPage');
  let on = false, moved = 0, sx = 0, cur = tabs[0];
  function put() { dr.style.left = cur.offsetLeft + 'px'; dr.style.width = cur.offsetWidth + 'px'; }
  function pick(b) { cur = b; tabs.forEach((x) => { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); x.tabIndex = x === b ? 0 : -1; }); put(); if (page.textContent !== b.textContent) { page.textContent = b.textContent; kitInk(); } kick(800); }
  function near(x) { let best = tabs[0], bd = 1e9; tabs.forEach((b) => { const d = Math.abs(b.offsetLeft + b.offsetWidth / 2 - x); if (d < bd) { bd = d; best = b; } }); return best; }
  bar.addEventListener('pointerdown', (ev) => { on = true; moved = 0; sx = ev.clientX; bar.setPointerCapture(ev.pointerId); });
  bar.addEventListener('pointermove', (ev) => { if (!on) return; moved = Math.max(moved, Math.abs(ev.clientX - sx)); if (moved < 6) return; bar.classList.add('is-drag'); const r = bar.getBoundingClientRect(), w = dr.offsetWidth; dr.style.left = Math.max(5, Math.min(r.width - w - 5, ev.clientX - r.left - w / 2)) + 'px'; kick(200); });
  const end = (ev) => { if (!on) return; on = false; const r = bar.getBoundingClientRect(); bar.classList.remove('is-drag'); if (moved >= 6) pick(near(dr.offsetLeft + dr.offsetWidth / 2)); else if (ev.type === 'pointerup') pick(near(ev.clientX - r.left)); };
  bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
  bar.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b && ev.detail === 0) pick(b); });
  bar.addEventListener('keydown', (ev) => { const i = tabs.indexOf(document.activeElement), n = ev.key === 'ArrowRight' ? i + 1 : ev.key === 'ArrowLeft' ? i - 1 : -1; if (i < 0 || n < 0 || n >= tabs.length) return; ev.preventDefault(); tabs[n].focus(); pick(tabs[n]); });
  whenSized(put);
})();

/* slide: past 60% of the track it opens, otherwise it springs back */
(() => {
  const track = $('kslide'), th = track.querySelector('.kslide__t'), lab = track.querySelector('.kslide__l');
  let on = false, x0 = 0, sx = 0, x = 0, moved = 0, open = false;
  function max() { return track.clientWidth - th.offsetWidth - 8; }
  function put(v) { x = Math.max(0, Math.min(max(), v)); th.style.translate = x.toFixed(1) + 'px 0'; kick(800); }
  function setOpen(o) {
    put(o ? max() : 0); if (o === open) return; open = o; lab.textContent = tr(o ? 'Opened' : 'Slide to open'); th.setAttribute('aria-pressed', o ? 'true' : 'false'); th.setAttribute('aria-label', tr(o ? 'Close' : 'Open')); kitInk();
    if (o) { const r = track.getBoundingClientRect(); ripAt(kit, r.right - 42, r.top + r.height / 2, 9); }
  }
  th.addEventListener('pointerdown', (ev) => { on = true; moved = 0; sx = ev.clientX; x0 = ev.clientX - x; th.setPointerCapture(ev.pointerId); th.classList.add('is-drag'); });
  th.addEventListener('pointermove', (ev) => { if (!on) return; moved = Math.max(moved, Math.abs(ev.clientX - sx)); put(ev.clientX - x0); });
  const end = (ev) => { if (!on) return; on = false; th.classList.remove('is-drag'); if (moved < 6) { if (ev.type === 'pointerup') setOpen(!open); else put(open ? max() : 0); } else setOpen(x > max() * .6); };
  th.addEventListener('pointerup', end); th.addEventListener('pointercancel', end);
  th.addEventListener('click', (ev) => { if (ev.detail === 0) setOpen(!open); });
  addEventListener('resize', () => put(open ? max() : 0));
})();

/* dial: turning it changes how much the disc magnifies */
(() => {
  const el = $('kdial'), disc = el.querySelector('.kdial__disc'), dot = el.querySelector('.kdial__dot'), out = $('kdialOut');
  let v = 25, a0 = 0, on = false;
  function ang(ev) { const r = el.getBoundingClientRect(); return Math.atan2(ev.clientY - r.top - r.height / 2, ev.clientX - r.left - r.width / 2); }
  function set(n) {
    v = Math.max(0, Math.min(100, n)); const a = (-225 + v * 2.7) * Math.PI / 180, m = 1 + v * .012;
    dot.style.transform = 'translate(' + (Math.cos(a) * 87).toFixed(1) + 'px,' + (Math.sin(a) * 87).toFixed(1) + 'px)'; disc.dataset.mag = m.toFixed(3);
    out.textContent = m.toFixed(2) + '×'; el.setAttribute('aria-valuenow', Math.round(v)); el.setAttribute('aria-valuetext', m.toFixed(2) + '×'); kick(300);
  }
  el.addEventListener('pointerdown', (ev) => { on = true; a0 = ang(ev); el.setPointerCapture(ev.pointerId); el.focus({ preventScroll: true }); });
  el.addEventListener('pointermove', (ev) => { if (!on) return; const a = ang(ev); let d = a - a0; if (d > Math.PI) d -= 6.2832; if (d < -Math.PI) d += 6.2832; a0 = a; set(v + d / 4.7124 * 100); });
  const end = () => { on = false; }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('keydown', (ev) => { const k = ev.key, n = k === 'ArrowRight' || k === 'ArrowUp' ? v + 5 : k === 'ArrowLeft' || k === 'ArrowDown' ? v - 5 : k === 'Home' ? 0 : k === 'End' ? 100 : null; if (n === null) return; ev.preventDefault(); set(n); });
  set(v);
})();

/* stepper: each count is a drop; neighbours sit closer than their width, so the row reads as one piece */
(() => {
  const row = $('kstepRow'), out = $('kstepOut'), dots = [], MAXN = 6;
  function lay() { const sp = (row.clientWidth - 30) / (MAXN - 1); dots.forEach((d, i) => { d.style.transform = 'translateX(' + (i * sp).toFixed(1) + 'px)'; }); out.textContent = dots.length + ''; kick(900); }
  function add(quiet) {
    if (dots.length >= MAXN) return; const d = document.createElement('span'); d.className = 'kstep__d'; d.setAttribute('data-lens', ''); d.setAttribute('data-liquid', '');
    d.style.transform = 'translateX(' + (row.clientWidth + 22) + 'px) scale(.3)'; if (quiet) d.style.transition = 'none'; row.appendChild(d); dots.push(d); void d.offsetWidth; lay(); if (quiet) { void d.offsetWidth; d.style.transition = ''; }
  }
  function del() { if (dots.length <= 1) return; const d = dots.pop(); d.style.transform = 'translateX(-44px) scale(.2)'; d.style.opacity = '0'; setTimeout(() => d.remove(), 520); lay(); }
  $('kstepAdd').addEventListener('click', () => add(false)); $('kstepDel').addEventListener('click', del);
  add(true); add(true); add(true); addEventListener('resize', lay);
})();

/* hold: the button swells while it is held; at full size it lets go by itself and sends a ring out */
(() => {
  const b = $('khold');
  attachPressSwell(b, {
    scale: 1.7, hold: 1400,
    onPeak() { const r = b.getBoundingClientRect(); ripAt(kit, r.left + r.width / 2, r.top + r.height / 2, 16); fx(300, 90, 240, 22); },
    onScale(s) { b.dataset.mag = (1.1 + (s - 1) * .8).toFixed(3); },
  });
})();

/* sheet: three detents; it follows the finger, resists past the ends and settles on the nearest stop */
const sheet = $('ksheet').querySelector('.ksheet__s');
(() => {
  const wrap = $('ksheet'), grab = sheet.querySelector('button');
  let on = false, y0 = 0, h0 = 0, ly = 0, vy = 0, moved = 0, idx = 0;
  function det() { const H = wrap.clientHeight - 12; return [64, Math.round(H * .56), H]; }
  function go(i) { idx = Math.max(0, Math.min(2, i)); sheet.style.height = det()[idx] + 'px'; kick(900); }
  sheet.addEventListener('pointerdown', (ev) => { on = true; moved = 0; y0 = ly = ev.clientY; h0 = sheet.offsetHeight; vy = 0; sheet.setPointerCapture(ev.pointerId); sheet.classList.add('is-drag'); });
  sheet.addEventListener('pointermove', (ev) => {
    if (!on) return; const d = det(); let h = h0 + y0 - ev.clientY; moved = Math.max(moved, Math.abs(y0 - ev.clientY));
    if (h > d[2]) h = Math.min(d[2] + 6, d[2] + (h - d[2]) * .25); if (h < d[0]) h = Math.max(44, d[0] - (d[0] - h) * .25);
    sheet.style.height = h + 'px'; vy = ev.clientY - ly; ly = ev.clientY; kick(300);
  });
  const end = (ev) => {
    if (!on) return; on = false; sheet.classList.remove('is-drag');
    if (moved < 6) { go(ev.type === 'pointerup' ? (idx + 1) % 3 : idx); return; }
    const d = det(), h = sheet.offsetHeight - vy * 12; let best = 0; d.forEach((t, i) => { if (Math.abs(t - h) < Math.abs(d[best] - h)) best = i; }); go(best);
  };
  sheet.addEventListener('pointerup', end); sheet.addEventListener('pointercancel', end);
  grab.addEventListener('click', (ev) => { if (ev.detail === 0) go((idx + 1) % 3); });
  grab.addEventListener('keydown', (ev) => { if (ev.key === 'ArrowUp') { ev.preventDefault(); go(idx + 1); } else if (ev.key === 'ArrowDown') { ev.preventDefault(); go(idx - 1); } });
  addEventListener('resize', () => go(idx));
})();

/* light pad: the puck's offset from the centre is added to the light direction of every stage */
(() => {
  const pad = $('kpad'), p = pad.querySelector('.kpad__p'); let on = false;
  function set(x, y) { const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } pv.x = x; pv.y = y; p.style.transform = 'translate(' + (x * 62).toFixed(1) + 'px,' + (y * 62).toFixed(1) + 'px)'; setLightSource('pad', x * 3, y * 3); kick(500); }
  function from(ev) { const r = pad.getBoundingClientRect(); set((ev.clientX - r.left - r.width / 2) / 62, (ev.clientY - r.top - r.height / 2) / 62); }
  pad.addEventListener('pointerdown', (ev) => { on = true; pad.setPointerCapture(ev.pointerId); from(ev); });
  pad.addEventListener('pointermove', (ev) => { if (on) from(ev); });
  const end = () => { on = false; }; pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  pad.addEventListener('dblclick', () => set(0, 0));
  pad.addEventListener('keydown', (ev) => {
    const k = ev.key, dx = k === 'ArrowRight' ? .2 : k === 'ArrowLeft' ? -.2 : 0, dy = k === 'ArrowDown' ? .2 : k === 'ArrowUp' ? -.2 : 0;
    if (k === 'Home' || k === 'Escape') { ev.preventDefault(); set(0, 0); } else if (dx || dy) { ev.preventDefault(); set(pv.x + dx, pv.y + dy); }
  });
})();

/* card stack: the top card follows the finger sideways; past 70px it leaves and comes back in at the bottom */
(() => {
  const st = $('kstack'); let on = false, busy = false, x0 = 0, dx = 0, top = null;
  function lay() { const c = st.children, n = c.length; for (let i = 0; i < n; i++) { const d = n - 1 - i; c[i].classList.toggle('is-top', d === 0); c[i].style.translate = '0 ' + (24 - d * 12) + 'px'; c[i].style.scale = (1 - d * .07).toFixed(2); } kick(900); }
  function next(dir) {
    if (busy) return; busy = true; const t = st.lastElementChild; t.style.translate = (dir * 110) + 'px 24px'; t.style.opacity = '0'; kick(900);
    setTimeout(() => { t.style.transition = 'none'; st.insertBefore(t, st.firstChild); lay(); void t.offsetWidth; t.style.transition = ''; t.style.opacity = ''; busy = false; }, calm ? 0 : 260);
  }
  st.addEventListener('pointerdown', (ev) => { if (busy) return; on = true; dx = 0; x0 = ev.clientX; top = st.lastElementChild; st.setPointerCapture(ev.pointerId); top.classList.add('is-drag'); });
  st.addEventListener('pointermove', (ev) => { if (!on) return; dx = ev.clientX - x0; top.style.translate = dx.toFixed(1) + 'px 24px'; kick(300); });
  const end = (ev) => { if (!on) return; on = false; top.classList.remove('is-drag'); if (Math.abs(dx) > 70 || (Math.abs(dx) < 6 && ev.type === 'pointerup')) next(dx < 0 ? -1 : 1); else lay(); };
  st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
  st.addEventListener('keydown', (ev) => { const k = ev.key; if (k === 'ArrowRight' || k === 'ArrowLeft' || k === 'Enter' || k === ' ') { ev.preventDefault(); next(k === 'ArrowLeft' ? -1 : 1); } });
  lay();
})();

/* pull to refresh: the drop stretches away from its anchor and comes off; let go past 64px and it works, then returns */
(() => {
  const el = $('kpull'), d = el.querySelector('.kpull__d'), out = $('kpullOut'); let on = false, busy = false, y0 = 0, y = 0, n = 0;
  function put(v) { y = v; d.style.transform = 'translateY(' + v.toFixed(1) + 'px)'; kick(1000); }
  function fire() { if (busy) return; busy = true; put(Math.min(86, el.clientHeight - 60)); d.classList.add('is-busy'); setTimeout(() => { d.classList.remove('is-busy'); n++; out.textContent = n + ''; put(0); busy = false; }, calm ? 0 : 1000); }
  el.addEventListener('pointerdown', (ev) => { if (busy) return; on = true; y0 = ev.clientY; el.setPointerCapture(ev.pointerId); d.classList.add('is-drag'); });
  el.addEventListener('pointermove', (ev) => { if (!on) return; put(Math.min(el.clientHeight - 60, Math.max(0, ev.clientY - y0) * .7)); el.classList.toggle('is-armed', y >= 64); });
  const end = (ev) => { if (!on) return; on = false; d.classList.remove('is-drag'); el.classList.remove('is-armed'); if (y >= 64 && ev.type === 'pointerup') fire(); else put(0); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('keydown', (ev) => { if ((ev.key === 'Enter' || ev.key === ' ') && !ev.isComposing) { ev.preventDefault(); fire(); } });
  out.textContent = '0';
})();

/* toast: drops in from the top of its cell, leaves by itself after 4s or when it is swiped past 70px */
(() => {
  const t = $('ktoast'); let on = false, x0 = 0, dx = 0, to = 0;
  function show(o, dir) { clearTimeout(to); t.classList.toggle('is-on', o); t.style.translate = !o && dir ? (dir * 140) + 'px 0' : ''; if (o) to = setTimeout(() => show(false, 0), 4000); kick(1000); }
  $('ktoastBtn').addEventListener('click', () => show(true, 0));
  t.addEventListener('pointerdown', (ev) => { on = true; dx = 0; x0 = ev.clientX; t.setPointerCapture(ev.pointerId); t.classList.add('is-drag'); clearTimeout(to); });
  t.addEventListener('pointermove', (ev) => { if (!on) return; dx = ev.clientX - x0; t.style.translate = dx.toFixed(1) + 'px 0'; kick(300); });
  const end = () => { if (!on) return; on = false; t.classList.remove('is-drag'); if (Math.abs(dx) > 70) show(false, dx < 0 ? -1 : 1); else show(true, 0); };
  t.addEventListener('pointerup', end); t.addEventListener('pointercancel', end);
})();

/* search: the round button widens into the field */
(() => {
  const s = $('ksearch'), b = s.querySelector('.ksearch__b'), inp = s.querySelector('input'), x = s.querySelector('.ksearch__x');
  function set(o) { s.classList.toggle('is-open', o); b.setAttribute('aria-expanded', o ? 'true' : 'false'); b.setAttribute('aria-label', tr(o ? 'Close search' : 'Open search')); inp.tabIndex = x.tabIndex = o ? 0 : -1; if (o) inp.focus({ preventScroll: true }); else inp.value = ''; kick(1000); }
  b.addEventListener('click', () => set(!s.classList.contains('is-open')));
  x.addEventListener('click', () => { set(false); b.focus({ preventScroll: true }); });
  s.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && s.classList.contains('is-open')) { set(false); b.focus({ preventScroll: true }); } });
})();

/* the first time a part comes into view it moves a little, to show which way it goes */
if (!calm && 'IntersectionObserver' in window) (() => {
  let q = 0; const io = new IntersectionObserver((es) => {
    es.forEach((e) => {
      if (!e.isIntersecting) return; const c = e.target; io.unobserve(c);
      setTimeout(() => { if (c.dataset.used) return; c.classList.add('is-hint'); kick(2000); setTimeout(() => c.classList.remove('is-hint'), 2000); }, 350 + 260 * (q++ % 3));
    });
  }, { threshold: .7 });
  document.querySelectorAll('#kitStage .kc').forEach((c) => { io.observe(c); c.addEventListener('pointerdown', () => { c.dataset.used = '1'; c.classList.remove('is-hint'); }, true); });
})();

function sheetFrost() { const H = sheet.parentNode.clientHeight - 76; if (H > 0) { const f = (4 + 10 * Math.max(0, Math.min(1, (sheet.offsetHeight - 64) / H))).toFixed(1); if (sheet.dataset.frost !== f) sheet.dataset.frost = f; } }

/* ───── per-frame work for this page, on the core loop: it runs only while something here moves ───── */
const plateHidden = () => plate.hidden;
onTick(({ steps, alpha }) => {
  const pOn = !play || play.visible, kOn = !kit || kit.visible;
  let active = false;
  if (pOn) {
    const cv = narrow.matches && !flat.matches ? Math.max(0, box.getBoundingClientRect().bottom - ctl.getBoundingClientRect().top) : 0;
    const next = calm || Math.abs(cv - cover) < 1 ? cv : cover + (cv - cover) * .2;
    if (next !== cover) { cover = next; active = true; wakeBlobs(); }
    if (cover && !plateHidden()) { const pt = Math.max(0, box.clientHeight - cover - plate.offsetHeight); if (plate.offsetTop > pt) { plate.style.bottom = 'auto'; plate.style.top = pt + 'px'; } }
  }
  if (kOn) sheetFrost();
  for (let q = 0; q < steps; q++) { sub = steps - q; if (pOn && stepPlay()) active = true; }
  if (pOn) drawPlay(alpha);
  return active;
});

/* ───── dock, anchors, FAQ, pointer light ───── */
const nav = $('nav'), dock = $('dock'), label = $('dockLabel'), dots = $('dots'), foot = $('foot');
const secs = Array.from(document.querySelectorAll('[data-name]'));
secs.forEach((s, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.id = 'dot' + i; b.setAttribute('aria-label', tr(s.dataset.name)); b.appendChild(document.createElement('i'));
  b.addEventListener('click', () => s.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })); dots.appendChild(b);
});
let current = -1;
langHooks.push(() => { Array.from(dots.children).forEach((b, i) => b.setAttribute('aria-label', tr(secs[i].dataset.name))); current = -1; onScroll(); });
document.addEventListener('click', (ev) => {
  const a = ev.target.closest('a[href^="#"]'); if (!a) return; const t = document.querySelector(a.getAttribute('href')); if (!t) return;
  ev.preventDefault(); t.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
});
document.querySelectorAll('.faq__q').forEach((q) => q.addEventListener('click', () => q.setAttribute('aria-expanded', q.getAttribute('aria-expanded') === 'true' ? 'false' : 'true')));
document.querySelectorAll('.glass').forEach((g) => g.addEventListener('pointermove', (ev) => { const r = g.getBoundingClientRect(); g.style.setProperty('--x', (ev.clientX - r.left) + 'px'); g.style.setProperty('--y', (ev.clientY - r.top) + 'px'); }));
const tones = Array.from(document.querySelectorAll('[data-tone]'));
function toneAt(y) { for (let i = tones.length - 1; i >= 0; i--) { const r = tones[i].getBoundingClientRect(); if (r.top <= y && r.bottom >= y) { const t = tones[i].dataset.tone; return t === 'solid' ? (pageDark() ? 'light' : 'dark') : t; } } return ''; }
function setTone(el, t) { if ((el.dataset.theme || '') !== t) { if (t) el.dataset.theme = t; else delete el.dataset.theme; } }
let lastY = scrollY; const barEl = document.querySelector('.play__bar');
function onScroll() {
  const y = scrollY; if (y < 240 || y < lastY - 6) nav.classList.remove('is-min'); else if (y > lastY + 6) nav.classList.add('is-min');
  if (Math.abs(y - lastY) > 6) lastY = y;
  const vh = innerHeight, nr = nav.getBoundingClientRect(), dr = dock.getBoundingClientRect();
  setTone(nav, toneAt(nr.top + nr.height / 2)); setTone(dock, toneAt(dr.top + dr.height / 2));
  let idx = 0; secs.forEach((s, i) => { if (s.getBoundingClientRect().top < vh * .5) idx = i; });
  if (idx !== current) {
    current = idx; label.textContent = tr(secs[idx].dataset.name);
    if (!calm) { label.style.transition = 'none'; label.style.transform = 'translateY(14px)'; void label.offsetWidth; label.style.transition = ''; label.style.transform = ''; }
    Array.from(dots.children).forEach((b, i) => b.setAttribute('aria-current', i === idx ? 'true' : 'false'));
  }
  const off = foot.getBoundingClientRect().top < vh - 40, low = [playEl, kitEl].some((e) => { const r = e.getBoundingClientRect(); return r.top < vh - 20 && r.bottom > vh - 110; });
  dock.classList.toggle('is-off', off); dock.classList.toggle('is-low', low); dock.inert = off || low;
  const br = barEl.getBoundingClientRect(), hid = br.top < 76 && br.bottom > 12; nav.classList.toggle('is-hid', hid); nav.inert = hid;
}
let ticking = false; addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; onScroll(); }); } }, { passive: true });
addEventListener('resize', onScroll); onScroll();

/* ───── fixed nav and dock float over DOM, where WebGL cannot reach: SVG edge refraction (Chromium only) ───── */
[nav, dock].forEach((el) => attachSvgRefraction(el));

/* 08 / Use it: copy buttons on the code blocks */
document.querySelectorAll('.code__copy').forEach((b) => {
  b.addEventListener('click', async () => {
    const text = b.parentElement.querySelector('code').textContent;
    try { await navigator.clipboard.writeText(text); } catch { return; }
    const was = b.textContent; b.textContent = tr('Copied'); setTimeout(() => { b.textContent = was; }, 1600);
  });
});
