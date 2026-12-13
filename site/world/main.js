/* World time: on a globe, glass changes shape, splits, flies and joins.
   Search button -> field and cities -> a city's card -> a knob that moves the time -> search button. The browser's settings decide the language.
   Press the left drop and twelve lenses jump out (hold it, and they burst out). Each one shows the world another way: see through, by heat, as an old map, with land and sea swapped. Pull them, throw them, join them, resize them with two fingers.
   The black hole swallows what flies by. The right drop is the sun: pull it, and day and night follow. Hold the globe, and time runs.
   Pinch, scroll out or press the planets at the top, and the globe shrinks into the solar system, each planet in the direction it has from the sun today.
   Press a planet to fly to it; drag around the sun, and the years go by.
   The words are the short table in i18n.js; Intl writes times, weekdays and differences in each language, and cards are sized by measuring their content. */
import { createMorph } from './morph.js';
import { attachDrag } from './drag.js';
import { createGlobe, kindIndex } from './globe.js';
import { LANDMARKS, field } from './landmarks.js';
import { PLANETS, EARTH, lightMinutes } from './planets.js';
import { createSound } from './sound.js';
import { createGlass } from './glass.js';
import { LANGS, CITIES, text, tagOf, dirOf, cityName, matches, norm } from './i18n.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage'), live = $('live'), still = matchMedia('(prefers-reduced-motion: reduce)');
const svg = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  find: svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>'),
  x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M5.3 18.7l1.5-1.5M17.2 6.8l1.5-1.5"/>'),
  moon: svg('<path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z"/>'),
  kinds: svg('<circle cx="9" cy="9.5" r="5.5"/><circle cx="16.5" cy="15.5" r="4"/>'),
  zoom: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 8.5v7M8.5 12h7"/>'),
  flip: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor"/>'),
  back: svg('<circle cx="12" cy="12" r="8.5"/><path d="M8 12h8M13 9l3 3-3 3"/>'),
  bubble: svg('<circle cx="12" cy="12" r="8.5"/><path d="M7.5 11a5 5 0 0 1 3.5-3.6"/>'),
  xray: svg('<circle cx="12" cy="12" r="8.5"/><ellipse cx="12" cy="12" rx="3.6" ry="8.5"/><path d="M3.5 12h17"/>'),
  heat: svg('<path d="M10 13.6V5.500a2 2 0 0 1 4 0v8.100a4 4 0 1 1-4 0z"/><circle cx="12" cy="17" r="1.700" fill="currentColor"/>'),
  swap: svg('<path d="M4 9h14M14.500 5.500 18 9l-3.500 3.500M20 15.500H6M9.500 12.500 6 15.500l3.500 3.500"/>'),
  map: svg('<path d="M3.500 6.500 9 4.500l6 2 5.500-2v13l-5.500 2-6-2-5.500 2zM9 4.500v13M15 6.500v13"/>'),
  blocks: svg('<path d="M12 3.500 19.500 7.700v8.600L12 20.500l-7.500-4.200V7.700zM4.500 7.700 12 12l7.500-4.300M12 12v8.500"/>'),
  zones: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.500 2"/>'),
  gravity: svg('<path d="M3 6c6 0 6 8 9 8s3-8 9-8M3 11c5 0 6 8 9 8s4-8 9-8"/><circle cx="12" cy="8" r="2.600" fill="currentColor"/>'),
  size: svg('<circle cx="10" cy="13" r="7"/><circle cx="19.500" cy="5.500" r="1.300" fill="currentColor"/>'),
  hole: svg('<circle cx="12" cy="12" r="4.2" fill="currentColor"/><path d="M7.2 14.600C3.800 16.800 2 18.800 2.700 19.700c1 1.300 6.700-1.200 12.200-5.200S22.800 6.200 21.800 4.900c-.7-.9-3.200-.2-6.500 1.500"/>'),
  inner: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.400" fill="currentColor"/>'),
  snd: svg('<path d="M4 9.5v5h3.500L12 18.500v-13L7.500 9.500z"/><path class="wave" d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/><path class="off" d="M16 9.5l5 5M21 9.500l-5 5"/>'),
  sky: svg('<circle cx="12" cy="12" r="3.2" fill="currentColor"/><ellipse cx="12" cy="12" rx="10.2" ry="5.2" transform="rotate(-24 12 12)"/><circle cx="20" cy="6.2" r="1.9" fill="currentColor" stroke="none"/>'),
  earth: svg('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c3 2.8 4 5.5 4 8.5s-1 5.7-4 8.5c-3-2.8-4-5.5-4-8.5s1-5.7 4-8.5"/>'),
  now: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>'),
};

/* ---- language and time ---- */
// the browser's settings decide; there is no switch. ?lang= is for testing
// formats get the region as well (en-GB has a 24-hour clock). English when none of the languages is supported
function choose() {
  const forced = new URLSearchParams(location.search).get('lang');
  for (const tag of [...(forced ? [forced] : []), ...navigator.languages, 'en']) {
    const l = tag.toLowerCase().split('-')[0]; if (!LANGS.includes(l)) continue;
    try { return { lang: l, locale: l === 'zh' ? tagOf(l) : Intl.getCanonicalLocales(tag)[0] }; } catch { /* skip a malformed tag */ }
  }
}
let { lang, locale } = choose();
const homeTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
let shiftMin = 0;
const now = () => Date.now() + shiftMin * 6e4;
const t = (k) => text(k, lang);
let fmts = new Map();
function fmt(tz, kind) {
  const k = `${tz}|${kind}`;
  if (!fmts.has(k)) fmts.set(k, new Intl.DateTimeFormat(locale, { timeZone: tz, ...(kind === 'time' ? { hour: 'numeric', minute: '2-digit' } : kind === 'day' ? { weekday: 'short', hour: 'numeric', minute: '2-digit' } : kind === 'year' ? { year: 'numeric', month: 'short', day: 'numeric' } : { weekday: 'long', month: 'long', day: 'numeric' }) }));
  return fmts.get(k).format(now());
}
const parts = new Map();
function offset(tz) { // minutes from UTC; daylight saving follows the shifted date
  if (!parts.has(tz)) parts.set(tz, new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }));
  const ms = Math.floor(now() / 6e4) * 6e4, p = Object.fromEntries(parts.get(tz).formatToParts(ms).map((q) => [q.type, +q.value]));
  return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - ms) / 6e4;
}
function diff(c) {
  const h = (offset(c.tz) - offset(homeTz)) / 60; if (!h) return t('same');
  return `${t('diff')} <bdi dir="${dirOf(lang)}">${new Intl.NumberFormat(locale, { style: 'unit', unit: 'hour', unitDisplay: 'long', signDisplay: 'always', maximumFractionDigits: 2 }).format(h)}</bdi>`;
}

/* ---- glass ---- */
let m = null, phase = 'idle', glass = null;
m = createMorph(stage, { onStage: (p) => { phase = p; material(); } });
const calm = () => Object.assign(m.opts, still.matches ? { snap: true, blur: 0, rise: 0 } : { snap: false, blur: 2, rise: 0.5 });
calm(); still.addEventListener('change', calm);

const globe = createGlobe($('globe'));
let at = 'earth', planet = null; // where the camera is: 'earth' (the globe), 'sky' (the solar system) or 'planet' (close to one)
let view = 'home', city = null, hits = CITIES, side = 'up', aim = null, boxOf = null;
const marks = {}, orbs = PLANETS.map(() => document.createElement('button'));
// kinds in the order they line up, and the glass each is made of: twelve the globe draws itself, two effects from vitreo
const GLASS = { zoom: 'zoom', flip: 'flip', xray: 'xray', inner: 'inner', heat: 'heat', hole: 'black-hole', map: 'map', swap: 'swap', blocks: 'blocks', zones: 'zones', back: 'back', bubble: 'bubble', gravity: 'gravity', size: 'size' };
const KINDS = Object.keys(GLASS), EARTHLY = ['flip', 'back', 'swap', 'zones'], SPACELY = ['gravity', 'size']; // lenses that say nothing in the other place stay away from it
const sound = createSound(), snd = $('snd'); snd.innerHTML = I.snd; snd.onclick = () => snd.setAttribute('aria-pressed', String(sound.toggle()));
const buzz = (ms) => { if (!still.matches) navigator.vibrate?.(ms); };
glass = createGlass(globe, m.el, {
  kinds: KINDS.map((k) => kindIndex(GLASS[k])), hole: KINDS.indexOf('hole'), onEat: (i) => eaten(toys[i]), still: () => still.matches, onFrame: () => { placeDrops(); placeNames(); },
  onHit: (x, y, v) => { globe.ripple(x, y, Math.min(15, 5 + v * 0.006)); buzz(8); if (v > 350) glass.splash(x, y, v > 1200 ? 5 : 3, 260); sound.ting(Math.floor(Math.random() * 12), Math.min(0.35, v / 4000)); }, // a hit sends out a ripple and droplets
});
globe.onrestore = () => glass.wake();
// clear while it is empty, milky and blurred when there is something to read
function material() { if (!glass) return; const z = m.el.dataset.size; if (phase === 'morph') glass.panel(0.1, 0.4); else if (z === 'panel') glass.panel(0.7, 3.4); else glass.panel(0.45, 1.4); }
let pad = null; // slow to read every frame, so only when the width changes
const foot = () => 24 + (pad ??= parseFloat(getComputedStyle(stage).paddingBottom) || 0);
const bottom = (W, H, w, h) => ({ l: (W - w) / 2, t: H - foot() - h, w, h });
// lays the content out unseen to measure it in this language
function measure(html, lo, hi) {
  const p = document.createElement('div'); p.className = 'mshape probe';
  p.innerHTML = `<div class="mshape__c" style="position:static;transform:none;width:max-content;min-width:${lo}px;max-width:${hi}px">${html}</div>`;
  p.style.width = 'max-content'; stage.append(p); const q = p.firstChild, r = { w: Math.ceil(q.offsetWidth), h: Math.ceil(q.offsetHeight) }; p.remove(); return r;
}

const closeBtn = () => `<button class="ib" data-do="home" aria-label="${t('close')}">${I.x}</button>`;
const rows = () => (hits.length ? hits.map((c) => `<button class="row" data-do="pick" data-id="${c.id}"><b>${cityName(c, lang)}</b><i class="num" data-clock="${c.tz}" data-kind="day">${fmt(c.tz, 'day')}</i></button>`).join('') : `<div class="none">${t('none')}</div>`);
const planetName = (p) => p.names[LANGS.indexOf(lang)];
const unit = (n, u, digits = 0) => new Intl.NumberFormat(locale, { style: 'unit', unit: u, unitDisplay: 'long', maximumFractionDigits: digits }).format(n);
function facts(p) { // noon to noon, once around the sun, and how old its sunlight is
  const d = Math.abs(p.day), l = lightMinutes(p);
  return [[t('day'), d > 100 ? unit(d / 24, 'day') : unit(d, 'hour', 1)], [t('year'), p.year < 800 ? unit(p.year, 'day') : unit(p.year / 365.25, 'year', 1)], [t('light'), l < 100 ? unit(l, 'minute', l < 10 ? 1 : 0) : unit(l / 60, 'hour', 1)]];
}
const VIEWS = {
  home: () => ({ size: 'button', r: 'pill', box: (W, H) => bottom(W, H, 64, 64), html: `<button class="home" data-do="find" aria-label="${t('find')}">${I.find}</button>` }),
  find: () => ({
    size: 'panel', r: 28, anchor: 'bottom',
    box: (W, H) => bottom(W, H, Math.min(W - 24, 400), Math.min(H - foot() - 12, 64 + Math.max(1, Math.min(hits.length, 5.5)) * 48)), // the half row tells there is more
    html: `<div class="find"><div class="list">${rows()}</div><div class="field">${I.find}<input type="text" enterkeyhint="go" autocomplete="off" aria-label="${t('find')}" placeholder="${t('find')}" />${closeBtn()}</div></div>`,
  }),
  card: () => {
    const c = city, up = side === 'up';
    const html = `<div class="card"><div class="top"><b>${cityName(c, lang)}</b>${closeBtn()}</div><div class="clock" data-clock="${c.tz}" data-kind="time">${fmt(c.tz, 'time')}</div><p><span data-clock="${c.tz}" data-kind="date">${fmt(c.tz, 'date')}</span><br><span data-diff>${diff(c)}</span></p><button class="go" data-do="shift">${t('shift')}</button></div>`;
    const q = measure(html, 220, stage.clientWidth - 24);
    return {
      size: 'panel', r: 28, html,
      box: (W, H) => { const p = globe.at(c.lat, c.lon, aim || globe), r = markR() + 12;
        if (side === 'beside') return { l: p.x + r + q.w < W - 12 ? p.x + r : Math.max(12, p.x - r - q.w), t: Math.max(12, Math.min(H - 12 - q.h, p.y - r - q.h / 2)), w: q.w, h: q.h };
        return { l: Math.max(12, Math.min(W - 12 - q.w, p.x - q.w / 2)), t: Math.max(12, Math.min(H - 12 - q.h, up ? p.y - 20 - q.h : p.y + 48)), w: q.w, h: q.h }; },
    };
  },
  planet: () => {
    const p = planet, html = `<div class="card facts"><div class="top"><b>${planetName(p)}</b>${closeBtn()}</div><dl>${facts(p).map(([a, b]) => `<div><dt>${a}</dt><dd class="num">${b}</dd></div>`).join('')}</dl></div>`, q = measure(html, 240, stage.clientWidth - 24);
    return { size: 'panel', r: 28, html, box: (W, H) => (H < 520 ? { l: Math.max(12, Math.min(W - 12 - q.w, W * 0.72 - q.w / 2)), t: (H - q.h) / 2 + 16, w: q.w, h: q.h } : bottom(W, H, q.w, q.h)) };
  },
  shift: () => ({
    size: 'panel', r: 28,
    box: (W, H) => bottom(W, H, Math.min(W - 24, 400), 124),
    html: `<div class="shift"><div class="two"><span><i>${cityName(city, lang)}</i><b data-clock="${city.tz}" data-kind="day">${fmt(city.tz, 'day')}</b></span>${city.tz === homeTz ? '' : `<span><i>${t('you')}</i><b data-clock="${homeTz}" data-kind="day">${fmt(homeTz, 'day')}</b></span>`}</div><div class="line"><input type="range" min="-720" max="720" step="15" value="${shiftMin}" aria-label="${t('shift')}" aria-valuetext="${fmt(city.tz, 'day')}" /><button class="ib" data-do="now" aria-label="${t('now')}" ${shiftMin ? '' : 'disabled'}>${I.now}</button>${closeBtn()}</div></div>`,
  }),
};
const SAY = { planet: () => planetName(planet), home: () => t('title'), find: () => t('find'), card: () => `${cityName(city, lang)} ${fmt(city.tz, 'time')}`, shift: () => t('shift') };
const cur = () => m.el.querySelector('.mshape__c:not([inert])');

let pushed = false;
const remember = () => { if (!pushed) { history.pushState({ world: 1 }, ''); pushed = true; } }; // so the device's back button closes it
function show(v, { instant = false, focus = false } = {}) {
  if (v !== 'card' && v !== 'shift') { if (glass.mark) { const q = glass.mark; glass.raise(q.x, q.y + q.r, 0); } city = null; if (shiftMin) glideTime(); }
  if (v === 'find') hits = CITIES;
  view = v;
  if (v === 'home' && at === 'planet') { at = 'sky'; zoom(1); }
  if (v !== 'home' || at === 'sky') remember();
  const s = VIEWS[v](); boxOf = s.box; m.el.dataset.size = s.size; m.go(s, instant);
  live.textContent = SAY[v](); material(); setDrops(instant); placeMarks();
  if (focus) focusSoon(v);
}
function focusSoon(v) { // moves focus into the new content, only when the keyboard is in use
  const t0 = performance.now();
  const f = () => { if (view !== v) return; const c = cur(), e = c?.querySelector('input, .go') || c?.querySelector('button'); if (e) e.focus({ preventScroll: true }); else if (performance.now() - t0 < 1500) requestAnimationFrame(f); };
  requestAnimationFrame(f);
}
addEventListener('popstate', () => { pushed = false; if (view !== 'home') show('home'); else if (at === 'sky') toEarth(); else history.back(); });

/* ---- going to a city ---- */
const clampLat = (v) => Math.max(-55, Math.min(55, v));
const wrap = (d) => ((d + 540) % 360 + 360) % 360 - 180;
function open(c, k = {}) {
  if (at !== 'earth') { if (view !== 'home') show('home'); return toEarth(() => open(c, k)); }
  city = c;
  const p = globe.at(c.lat, c.lon);
  // its landmark stands above the city and the card hangs below. A city with room for both stays where it is; others are turned to the front
  const r = markR(), flat = globe.H < 520, low = 84 + r * 1.6, high = flat ? globe.H - 60 : globe.H - 60 - 230, ok = r > 30 && LANDMARKS[c.id], x = Math.max(36, r * 0.9);
  if (p.z < 0.45 || p.x < x || p.x > globe.W - x || (ok && (p.y < low || p.y > high))) {
    const y = ok ? Math.max(low, Math.min(high, globe.H * (flat ? 0.6 : 0.45))) : globe.cy - 22;
    turn({ lon: globe.lon + wrap(c.lon - globe.lon), lat: clampLat(c.lat - (Math.asin(Math.max(-1, Math.min(1, (globe.cy - y) / globe.R))) * 180) / Math.PI) });
  }
  const q = globe.at(c.lat, c.lon, aim || globe);
  const room = { up: q.y - 20 - 240 >= 56, down: q.y + 48 + 240 <= globe.H - 12 };
  const hide = (s) => CITIES.filter((o) => { if (o === c) return false; const r = globe.at(o.lat, o.lon, aim || globe); return r.z > 0.2 && Math.abs(r.x - q.x) < 150 && (s === 'up' ? r.y < q.y - 4 && r.y > q.y - 260 : r.y > q.y + 30 && r.y < q.y + 300); }).length;
  glass.raise(p.x, p.y, 0);
  side = ok && flat ? 'beside' : ok && room.down ? 'down' : room.up && room.down ? (hide('down') < hide('up') ? 'down' : 'up') : room.down && !room.up ? 'down' : 'up';
  show('card', k); fly(c);
}
// a drop of glass flies from where you are along the curve of the globe, and splashes where it lands
const vec = (o) => { const a = (o.lat * Math.PI) / 180, b = (o.lon * Math.PI) / 180; return [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)]; };
function fly(c) {
  const land = () => { const e = globe.at(c.lat, c.lon); glass.ripple(e.x, e.y, 13); glass.splash(e.x, e.y, 6, 230); sound.ting(7); arrive(c); };
  if (here.lat === undefined || here === c || still.matches) return land();
  const p = vec(here), q = vec(c), w = Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))), high = Math.min(0.3, w * 0.16); sound.drop(5);
  glass.comet((k) => {
    const a = Math.sin((1 - k) * w), b = Math.sin(k * w), v = p.map((n, i) => (n * a + q[i] * b) / Math.sin(w)), e = globe.at((Math.asin(v[2]) * 180) / Math.PI, (Math.atan2(v[1], v[0]) * 180) / Math.PI), up = 1 + high * Math.sin(k * Math.PI);
    return { x: globe.cx + (e.x - globe.cx) * up, y: globe.cy + (e.y - globe.cy) * up, on: e.z > -0.25 };
  }, land);
}
// the city's landmark springs up where the drop lands, and its show plays. Press the landmark, and it hops and plays again
const markR = () => globe.H < 520 ? Math.min(74, (globe.H - 154) / 1.7) : Math.min(92, stage.clientWidth * 0.22, (globe.H - 60 - 230 - 84) / 1.7);
function arrive(c) {
  const k = LANDMARKS[c.id]; if (!k || city !== c || side === 'up' || markR() <= 30) return;
  globe.setShape(field(c.id)); const e = globe.at(c.lat, c.lon); glass.raise(e.x, e.y - 12, markR(), k.colour); buzz(12); cheer(c, 300);
}
let encore = 0;
function cheer(c, ms = 0) { const k = LANDMARKS[c.id]; clearTimeout(encore); encore = setTimeout(() => { if (city !== c || !glass.mark) return; k.tune.forEach((n, i) => sound.drop(n, 0.45, i * 0.11)); if (!still.matches) glass.show(k.show, k.dust); }, ms); }
/* ---- the solar system ---- */
let zoomRaf = 0, zoomEnd = null;
const orbit = $('sky');
function setZoom(z) { // everything that depends on the camera
  globe.z = z; globe.place(); const space = globe.dark > 0.5;
  if (document.body.classList.contains('space') !== space) document.body.classList.toggle('space', space);
  placeDots(); glass.wake();
}
function zoom(to, end = null) { // 0: close up, 1: the whole system. It goes a little too far and comes back
  cancelAnimationFrame(zoomRaf); cancelAnimationFrame(spin); aim = null; zoomEnd = end; paintOrbit();
  const done = () => { if (at === 'sky') globe.who = EARTH; setZoom(to); placeNames(); const f = zoomEnd; zoomEnd = null; f?.(); };
  if (still.matches || Math.abs(globe.z - to) < 0.001) return done();
  const a = globe.z, t0 = performance.now(), ms = 420 + 620 * Math.min(1, Math.abs(to - a));
  const f = (n) => {
    const p = Math.min(1, Math.max(0, (n - t0) / ms)); if (p >= 1) return done();
    const q = p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2, over = Math.sin((Math.max(0, p - 0.55) / 0.45) * Math.PI) * 0.028;
    setZoom(a + (to - a) * (q + over)); zoomRaf = requestAnimationFrame(f);
  };
  zoomRaf = requestAnimationFrame(f);
}
function paintOrbit() { const k = at === 'earth' ? 'sky' : 'earth'; if (orbit.dataset.k !== k + lang) { orbit.dataset.k = k + lang; orbit.innerHTML = I[k]; orbit.setAttribute('aria-label', k === 'sky' ? t('sky') : planetName(PLANETS[EARTH - 1])); } }
function toSky() { // out to the whole system
  if (at === 'planet') return show('home');
  at = 'sky'; if (view !== 'home') show('home'); else { remember(); setDrops(); }
  live.textContent = t('sky'); buzz(12); sound.drop(1); zoom(1);
}
function toEarth(end) { // back to the globe
  const from = at; at = 'earth'; planet = null; if (view === 'planet') show('home'); if (shiftMin && !rush) { shiftMin = wrapDay(shiftMin); glideTime(); }
  if (from === 'planet') globe.z = 1;
  globe.who = EARTH; setDrops(); live.textContent = t('title'); buzz(12); sound.drop(6); zoom(0, end);
}
function toPlanet(i, k) { // fly to a planet; the Earth is the globe itself
  if (at !== 'sky' || globe.z < 0.9) return; if (i === EARTH) return toEarth();
  const b = globe.body(i); glass.ripple(b.x, b.y, 14); globe.who = i; globe.turned = 0; at = 'planet'; planet = PLANETS[i - 1]; show('planet', k);
  zoom(0, () => { const c = globe.body(i); glass.ripple(c.x, c.y, 16); glass.splash(c.x, c.y, 10, 420); sound.ting(i + 2); buzz(14); });
}
orbit.onclick = () => (at === 'earth' ? toSky() : toEarth());
const axis = () => (at === 'planet' ? globe.turns[globe.who] : globe); // what the hand turns: the globe, or the planet in front
// two fingers, or the wheel: out to the solar system, and in again
let pinch = null, wheel = 0, wheelAt = 0;
const pinchTo = (d) => setZoom(Math.max(-0.04, Math.min(1.04, pinch.z + Math.log(pinch.d / Math.max(30, d)) * 0.85)));
function pinchEnd() {
  const out = pinch.z < 0.5, z = globe.z; pinch = null;
  if (out ? z > 0.12 : z > 0.86) { if (out) toSky(); else zoom(1); } else if (out) zoom(0); else toEarth();
}
$('globe').addEventListener('wheel', (e) => {
  e.preventDefault(); if (e.timeStamp - wheelAt > 250) wheel = 0; wheelAt = e.timeStamp; if (globe.z > 0.02 && globe.z < 0.98) { wheel = 0; return; }
  wheel += e.deltaY * (e.ctrlKey ? 6 : 1); if (Math.abs(wheel) < 90) return; const out = wheel > 0; wheel = 0;
  if (out && at !== 'sky') return toSky(); if (out || at !== 'sky') return;
  let best = EARTH, min = 90; for (let i = 1; i < 9; i++) { const b = globe.body(i), d = Math.hypot(b.x - e.clientX, b.y - e.clientY); if (d < min) { min = d; best = i; } } toPlanet(best); // in, toward the planet under the pointer
}, { passive: false });
let spin = 0, vel = { x: 0, y: 0 };
function turn(to) {
  cancelAnimationFrame(spin);
  if (still.matches) { globe.lon = to.lon; globe.lat = to.lat; aim = null; turned(); return; }
  aim = to; const a = { lon: globe.lon, lat: globe.lat }, t0 = performance.now(), ms = 420 + Math.min(380, Math.hypot(to.lon - a.lon, to.lat - a.lat) * 2.4);
  const f = (n) => { const p = Math.min(1, (n - t0) / ms), e = 1 - (1 - p) ** 4; globe.lon = a.lon + (to.lon - a.lon) * e; globe.lat = a.lat + (to.lat - a.lat) * e; if (p < 1) spin = requestAnimationFrame(f); else aim = null; turned(); };
  spin = requestAnimationFrame(f);
}
function turned() { globe.dirty = true; placeDots(); glass.wake(); }
// while the globe is turned by hand, the card stays with its city, and closes when the city goes out of sight
function dragged() {
  turned();
  if (view !== 'card') return;
  if (globe.at(city.lat, city.lon).z < 0.12) show('home'); else { m.fit(); glass.wake(); }
}
let g = null;
$('globe').addEventListener('pointerdown', (e) => {
  if (!e.isPrimary) { // the second finger
    if (!g || pinch || rush) return; cancelAnimationFrame(zoomRaf); clearTimeout(g0); if (view !== 'home' && view !== 'planet') show('home');
    pinch = { id: e.pointerId, x: e.clientX, y: e.clientY, d: Math.max(40, Math.hypot(e.clientX - g.x, e.clientY - g.y)), z: globe.z }; g.on = true; $('globe').setPointerCapture(e.pointerId); return;
  } cancelAnimationFrame(spin); aim = null; g = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, on: false }; vel = { x: 0, y: 0 }; $('globe').setPointerCapture(e.pointerId);
  clearTimeout(g0); if ((view === 'home' || view === 'card' || view === 'planet') && !still.matches) g0 = setTimeout(() => { if (g && !g.on) runTime(); }, 420);
});
$('globe').addEventListener('contextmenu', (e) => e.preventDefault());
// hold the globe and time runs forward, faster and faster up to a day in about three seconds; let go and it returns to now
let g0 = 0, rush = null;
function runTime() {
  const [v0, v1, more] = at === 'sky' ? [8640, 86400, 36000] : [60, 440, 260]; // minutes per second; among the planets 6 to 60 days
  cancelAnimationFrame(glide); rush = { last: performance.now(), v: v0, at: 0, id: 0 }; buzz(12); glass.ripple(g.x, g.y, 10);
  const f = (n) => {
    if (!rush) return; const dt = Math.min(0.05, Math.max(0, n - rush.last) / 1000); rush.last = n; rush.v = Math.min(v1, rush.v + more * dt); shiftMin += rush.v * dt;
    if (n - rush.at > 90) { rush.at = n; refresh(); } else tick(); rush.id = requestAnimationFrame(f);
  };
  rush.id = requestAnimationFrame(f);
}
function stopTime() { if (!rush) return; cancelAnimationFrame(rush.id); rush = null; if (at === 'earth') shiftMin = wrapDay(shiftMin); glideTime(); }
// a step of time that only the picture shows; the words follow in refresh()
function tick() { globe.turned = planet ? (-shiftMin * 6) / planet.day : 0; globe.setTime(now()); if (at === 'sky') placeDots(); glass.wake(); }
$('globe').addEventListener('pointermove', (e) => {
  if (pinch && g && (e.pointerId === pinch.id || e.pointerId === g.id)) { const q = e.pointerId === pinch.id ? pinch : g; q.x = e.clientX; q.y = e.clientY; pinchTo(Math.hypot(pinch.x - g.x, pinch.y - g.y)); return; }
  if (!g || e.pointerId !== g.id || g.dead) return;
  if (rush) { g.x = e.clientX; g.y = e.clientY; return; }
  if (!g.on && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) < 6) return; g.on = true; clearTimeout(g0);
  if (at === 'sky') { // around the sun: a full turn is a year on Earth
    const o = globe.body(0), f = (x, y) => Math.atan2(o.y - y, x - o.x), d = f(e.clientX, e.clientY) - f(g.x, g.y); cancelAnimationFrame(glide);
    if (Math.hypot(e.clientX - o.x, e.clientY - o.y) > 24) shiftMin += (Math.atan2(Math.sin(d), Math.cos(d)) / (2 * Math.PI)) * 525960;
    g.swirl = true; Object.assign(g, { x: e.clientX, y: e.clientY, t: e.timeStamp }); tick(); return;
  }
  const ax = axis(), k = 57.3 / globe.R, dx = -(e.clientX - g.x) * k, dy = (e.clientY - g.y) * k, dt = Math.max(1, e.timeStamp - g.t);
  ax.lon += dx; ax.lat = clampLat(ax.lat + dy); vel = { x: vel.x * 0.6 + (dx / dt) * 0.4, y: vel.y * 0.6 + (dy / dt) * 0.4 }; Object.assign(g, { x: e.clientX, y: e.clientY, t: e.timeStamp }); dragged();
});
const lift = (e) => {
  if (pinch && g && (e.pointerId === pinch.id || e.pointerId === g.id)) { if (e.pointerId === g.id) g = null; else g.dead = true; return pinchEnd(); } // the finger that stays does nothing more
  if (!g || e.pointerId !== g.id) return; const q = g; g = null; clearTimeout(g0); if (rush) return stopTime(); if (q.dead) return; if (q.swirl) return glideTime();
  const o = globe.body(0); if (at === 'sky' && !q.on && e.type === 'pointerup' && Math.hypot(e.clientX - o.x, e.clientY - o.y) < Math.max(24, o.r)) { glass.ripple(o.x, o.y, 16); glass.splash(o.x, o.y, 12, 460); sound.ting(9); sound.drop(2); buzz(20); return; } // the sun flares
  const k = glass.mark; if (k && city && !q.on && e.type === 'pointerup' && Math.abs(e.clientX - k.x) < k.r && Math.abs(e.clientY - k.y) < k.r) { glass.hop(); glass.ripple(e.clientX, e.clientY, 12); buzz(10); cheer(city); return; }
  if (!q.on && e.type === 'pointerup') { glass.ripple(e.clientX, e.clientY, 14); glass.splash(e.clientX, e.clientY, 4, 170); sound.drop(Math.round((1 - e.clientY / globe.H) * 9)); buzz(6); } // a ripple from where it was touched
  if (!q.on) { if (e.type === 'pointerup' && view !== 'home' && view !== 'shift') show('home'); return; } // a tap closes what is open, except the time knob
  if (still.matches || e.timeStamp - q.t > 60) return;
  let last = performance.now(); const ax = axis();
  const f = (n) => { const dt = n - last; last = n; const k = Math.exp(-dt / 260); vel.x *= k; vel.y *= k; ax.lon += vel.x * dt; ax.lat = clampLat(ax.lat + vel.y * dt); dragged(); if (Math.hypot(vel.x, vel.y) > 0.003) spin = requestAnimationFrame(f); };
  spin = requestAnimationFrame(f);
};
$('globe').addEventListener('pointerup', lift); $('globe').addEventListener('pointercancel', lift);

/* ---- city dots ---- */
let spots = [], rev = 0, namesKey = '', tagBox = null;
function placeDots() { // where the dots are; settled before the globe is drawn
  spots = []; rev++; if (city && glass.mark) { const p = globe.at(city.lat, city.lon); glass.carry(p.x, p.y - 12); }
  const near = at === 'earth' && globe.z < 0.03, all = at === 'sky' && globe.z > 0.94;
  for (const [i, c] of PLANETS.entries()) {
    const e = orbs[i], b = globe.body(i + 1); if (e.hidden === all) e.hidden = !all; if (!all) continue;
    e.style.translate = `${b.x}px ${b.y}px`; const r = `${b.r.toFixed(1)}px`; if (e.style.getPropertyValue('--r') !== r) e.style.setProperty('--r', r); spots.push({ c, e, p: { x: b.x, y: b.y, z: i / 8, r: b.r } });
  }
  for (const [i, c] of CITIES.entries()) {
    const e = marks[c.id], p = globe.at(c.lat, c.lon), on = near && p.z > 0.12 && p.x > -20 && p.x < globe.W + 20, up = String(city === c);
    if (e.hidden === on) e.hidden = !on; if (on) { e.style.translate = `${p.x}px ${p.y}px`; spots.push({ c, e, p }); } if (e.getAttribute('aria-pressed') !== up) e.setAttribute('aria-pressed', up);
    const x = Math.fround(p.x), y = Math.fround(p.y), far = near && p.z < -0.12 ? 1 : 0; if (globe.dots[i * 3] !== x || globe.dots[i * 3 + 1] !== y) { globe.dots[i * 3] = x; globe.dots[i * 3 + 1] = y; globe.dirty = true; } globe.far[i] = far;
    glass.dot(i, !on ? 0 : city === c ? 1.5 : 1);
  }
}
function placeMarks() { placeDots(); placeNames(); }
function placeNames() { // where the names go; worked out again only when something involved has moved
  const key = [rev, view, phase, !!aim, tagKey, !!glass.mark, ...glass.drops.map((d) => (d.r.x > 4 ? `${d.x.x >> 3},${d.y.x >> 3},${d.r.x >> 2}` : ''))].join('|');
  if (key === namesKey && phase === 'idle') return; namesKey = key;
  const put = [...spots];
  // a name goes below its dot, else above, else it hides. All hide while the globe turns by itself. The chosen city comes first, then yours, then those nearest the front
  const rank = ({ c, p }) => (c === city ? 4 : 0) + (c.tz === homeTz ? 2 : 0) + p.z;
  put.sort((a, b) => rank(b) - rank(a));
  const used = put.map(({ p }) => { const r = p.r ?? 9; return [p.x - r, p.y - r, p.x + r, p.y + r]; }); if (at === 'sky') { const b = globe.body(0); used.push([b.x - b.r, b.y - b.r, b.x + b.r, b.y + b.r]); } // nor may a name cover a dot (the chosen city's may, or a neighbour's name would stand there)
  if (boxOf) { const b = boxOf(stage.clientWidth, stage.clientHeight); used.push([b.l, b.t, b.l + b.w, b.t + b.h]); } // a name under the panel would smear behind its text
  for (const d of glass.drops) if (d.r.x > 4) used.push([d.x.x - d.r.x, d.y.x - d.r.x, d.x.x + d.r.x, d.y.x + d.r.x]);
  if (glass.mark) { const q = glass.mark; used.push([q.x - q.r, q.y - q.r, q.x + q.r, q.y + q.r - 8]); }
  const top = $('repo').getBoundingClientRect(); used.push([top.left, 0, top.right, top.bottom]); // the title and the link stay clear
  if (tagBox) used.push(tagBox);
  if (phase !== 'idle') { const b = m.el.getBoundingClientRect(); used.push([b.left, b.top, b.right, b.bottom]); }
  const free = (q, own) => q[0] >= 4 && q[2] <= globe.W - 4 && q[1] >= 2 && used.every((u, i) => i === own || (i < put.length && put[own].c === city) || q[0] >= u[2] || q[2] <= u[0] || q[1] >= u[3] || q[3] <= u[1]);
  put.forEach(({ e, p }, i) => {
    const w = (e.w || 90) / 2 + 2, gap = p.r ? p.r + 3 : 12, low = [p.x - w, p.y + gap, p.x + w, p.y + gap + 25], top = [p.x - w, p.y - gap - 25, p.x + w, p.y - gap];
    const right = [p.x + gap, p.y - 12, p.x + gap + w * 2, p.y + 13], left = [p.x - gap - w * 2, p.y - 12, p.x - gap, p.y + 13];
    const q = aim ? null : [low, top, ...(p.r ? [right, left] : [])].find((b) => free(b, i));
    e.classList.toggle('quiet', !q); if (q) { for (const [k, b] of [['over', top], ['right', right], ['left', left]]) e.classList.toggle(k, q === b); used.push(q); }
  });
}
function refresh() { // the time has changed: day and night, clocks, differences
  tick(); sunTint();
  for (const e of document.querySelectorAll('[data-clock]')) { const s = fmt(e.dataset.clock, e.dataset.kind); if (e.textContent !== s) e.textContent = s; }
  const d = cur()?.querySelector('[data-diff]'); if (d && city) d.innerHTML = diff(city);
  const r = cur()?.querySelector('.shift'); if (r) { r.querySelector('input').setAttribute('aria-valuetext', fmt(city.tz, 'day')); r.querySelector('[data-do="now"]').disabled = !shiftMin; }
}
const wrapDay = (m) => ((m % 1440) + 2160) % 1440 - 720; // the same time of day within 12 hours of now, so the way back is short
function glideTime() { // day and night glide back to now
  const a = shiftMin, t0 = performance.now(), ms = still.matches ? 0 : at === 'sky' ? 1100 : 450;
  const f = (n) => { const p = ms ? Math.min(1, Math.max(0, (n - t0) / ms)) : 1; shiftMin = p < 1 ? a * (1 - p) ** 3 : 0; const i = cur()?.querySelector('.shift input'); if (i) i.value = shiftMin; refresh(); if (p < 1) glide = requestAnimationFrame(f); };
  cancelAnimationFrame(glide); glide = requestAnimationFrame(f);
}
let glide = 0;

/** Dots can stand closer than a finger is wide: a press goes to the nearest one. The keyboard (detail 0) means the button itself */
const nearest = (e, own) => (e.detail === 0 ? own : spots.reduce((a, s) => { const d = Math.hypot(s.p.x - e.clientX, s.p.y - e.clientY) - (s.p.r || 0); return d < a.d ? { d, c: s.c } : a; }, { d: e.target.closest('span') ? -1e9 : 1e9, c: own }).c); // a press on a name is clear
function setLang() {
  ({ lang, locale } = choose()); const l = lang; fmts = new Map();
  document.documentElement.lang = tagOf(l); document.documentElement.dir = dirOf(l); document.title = `${t('title')} — vitreo`;
  $('title').textContent = t('title'); snd.setAttribute('aria-label', t('sound')); dA.setAttribute('aria-label', t('kinds')); nameToys(); dB.setAttribute('aria-label', `${t('you')}: ${t('shift')}`); tagKey = '-';
  for (const c of CITIES) { const e = marks[c.id]; e.innerHTML = `<span><b>${cityName(c, l)}</b><bdi class="num" data-clock="${c.tz}" data-kind="time">${fmt(c.tz, 'time')}</bdi></span>`; e.hidden = false; e.w = e.firstChild.offsetWidth; }
  PLANETS.forEach((c, i) => { const e = orbs[i]; e.innerHTML = `<span><b>${planetName(c)}</b></span>`; e.hidden = false; e.w = e.firstChild.offsetWidth; }); paintOrbit();
  placeMarks();
}

/* ---- drops: the left one holds the kinds of glass; the right one is your time, and the sun when pulled ---- */
const dA = $('dropA'), dB = $('dropB'), tag = $('tag');
const here = CITIES.find((c) => c.tz === homeTz) || { id: 'here', tz: homeTz, names: LANGS.map((l) => text('you', l)) };
// a piece is in (put away), in the tray (lined up at the bottom) or out (at work on the globe)
const toys = KINDS.map((id, i) => { const e = document.createElement('button'); e.className = 'drop kind'; e.innerHTML = I[id]; e.inert = true; dB.before(e); return { id, e, d: glass.lenses[i], at: 'in', k: 1 }; }); // k: size set with two fingers
const toyOf = (e) => toys.find((o) => o.e === e);
const nameOf = (i) => (KINDS[i] === 'zoom' ? t('lens') : KINDS[i] === 'flip' ? new Intl.RelativeTimeFormat(locale).format(12, 'hour') : KINDS[i] === 'inner' && at !== 'earth' ? t('core') : t(KINDS[i]));
const nameToys = () => toys.forEach((o, i) => o.e.setAttribute('aria-label', nameOf(i)));
let open6 = false, last = null, peek = null; // last: the piece touched last; the tag belongs to it. peek: a piece in line under the pointer, or in focus; the tag tells its name
const look = (o) => { peek = o; placeDrops(); };
const base0 = () => { const b = bottom(stage.clientWidth, stage.clientHeight, 64, 64); return { x: b.l + 32, y: b.t + 32 }; };
const lensR = () => Math.min(78, stage.clientWidth * 0.2);
const clampTo = (o, x, y) => { const r = lensR(); return [Math.max(r * 0.5, Math.min(stage.clientWidth - r * 0.5, x)), Math.max(r * 0.8, Math.min(stage.clientHeight - r * 0.5, y))]; };
const usable = (o) => !(at === 'earth' ? SPACELY : EARTHLY).includes(o.id);
function slot(n) { // two arcs around the button, about half of the kinds on each; never an odd number on both, or the two in the middle would touch
  const row = toys.filter(usable), half = row.length % 4 === 2 ? (row.length >> 1) + 1 : row.length >> 1, i = row.indexOf(toys[n]), at0 = i < half ? i : i - half, last0 = (i < half ? half : row.length - half) - 1;
  const { x, y } = base0(), near = i < half, w = stage.clientWidth / 2 - 28, R = near ? Math.min(150, w) : Math.min(150, w) + 64;
  const edge = near ? 16 : Math.max(26, (Math.acos(Math.min(1, w / R)) * 180) / Math.PI), a = ((180 - edge - (at0 * (180 - edge * 2)) / last0) * Math.PI) / 180; return [x + R * Math.cos(a), y - R * Math.sin(a)];
}
const sizeOf = (o) => lensR() * o.k;
function mark(o, at) { o.at = at; if (at !== 'out') o.k = 1; o.e.inert = at === 'in'; o.e.classList.toggle('out', at === 'out'); glass.tint(o.d, [1, 1, 1], at === 'out' ? 0.02 : 0.5); }
function paintA() { dA.setAttribute('aria-expanded', String(open6)); const k = open6 ? 'x' : 'kinds'; if (dA.dataset.k !== k) { dA.dataset.k = k; dA.innerHTML = I[k]; } }
function spread() { // they jump out of the left drop one by one
  open6 = true; paintA(); const a = glass.A; buzz(10); glass.ripple(a.x.x, a.y.x, 12);
  toys.forEach((o, i) => { if (o.at !== 'in' || !usable(o)) return; mark(o, 'tray'); glass.put(o.d, a.x.x, a.y.x, 0, true); setTimeout(() => { if (o.at === 'tray' && open6) { glass.put(o.d, ...slot(i), 24); sound.drop(i, 0.35); } }, still.matches ? 0 : i * 32); });
}
function gather() { // put everything away
  open6 = false; last = null; paintA(); const a = glass.A;
  for (const o of toys) if (o.at !== 'in') { mark(o, 'in'); glass.put(o.d, a.x.t, a.y.t, 0); }
  sound.drop(0);
}
function blast() { // held: all of them, a little smaller, burst out in every direction
  open6 = true; last = null; paintA(); const { x, y } = glass.A; buzz(30); glass.ripple(x.x, y.x, 16); glass.splash(x.x, y.x, 10, 420);
  toys.forEach((o, i) => {
    if (!usable(o)) return; const a = (-20 - ((i + Math.random()) * 138) / KINDS.length) * (Math.PI / 180), v = 1500 + Math.random() * 1100; mark(o, 'out'); o.k = 0.5 + Math.random() * 0.25;
    if (still.matches) { glass.put(o.d, ...clampTo(o, ...slot(i)), sizeOf(o)); return; }
    glass.put(o.d, x.x, y.x, 0, true); o.d.r.t = sizeOf(o); glass.toss(o.d, Math.cos(a) * v, Math.sin(a) * v, Math.random() > 0.25); sound.drop(i, 0.3, i * 0.025);
  });
}
function send(o, x, y) { // out onto the globe; without a place, where there is most room
  const { x: hx, y: hy, R } = globe.home, busy = toys.filter((q) => q !== o && q.at === 'out'), gap = ([a, b]) => Math.min(...busy.map((q) => Math.hypot(hx + a * R - q.d.x.t, hy + b * R - q.d.y.t)), 1e4);
  const spot = [[0, -0.25], [-0.42, 0.04], [0.42, 0.04], [-0.4, -0.62], [0.4, -0.62], [0, -0.95]].reduce((a, b) => (gap(b) > gap(a) + 1 ? b : a)); // the emptiest spot
  mark(o, 'out'); last = o; glass.put(o.d, ...clampTo(o, x ?? hx + spot[0] * R, y ?? hy + spot[1] * R), sizeOf(o)); sound.ting(toys.indexOf(o)); buzz(8);
}
function back(o) { mark(o, 'tray'); if (last === o) last = toys.find((q) => q.at === 'out') || null; glass.put(o.d, ...slot(toys.indexOf(o)), 24); }
function eaten(o) { // into the black hole, and out of the left drop again
  const h = toys.find((q) => q.id === 'hole'), { x, y } = h.d; mark(o, 'tray'); if (last === o) last = h; glass.put(o.d, x.x, y.x, 0); glass.poke(h.d); glass.ripple(x.x, y.x, 14); sound.drop(0, 0.6); buzz(14);
  setTimeout(() => { if (o.at !== 'tray' || !open6 || view !== 'home') return; glass.put(o.d, glass.A.x.x, glass.A.y.x, 0, true); glass.put(o.d, ...slot(toys.indexOf(o)), 24); }, 420);
}
function setDrops(instant) {
  paintA();
  const { x, y } = base0(), on = view === 'home';
  if (on) { for (const d of [glass.A, glass.B]) if (d.r.x < 2) glass.put(d, x, y, 0, true); // drops that were gone come out of the button
    glass.put(glass.A, x - 88, y, 26, instant); if (at !== 'earth') glass.put(glass.B, x, y, 0); else if (!sunHold) glass.put(glass.B, x + 88, y, 26, instant); 
    toys.forEach((o, i) => {
      if (!usable(o)) { if (o.at !== 'in') { mark(o, 'in'); if (last === o) last = null; glass.put(o.d, o.d.x.x, o.d.y.x, 0); } return; } // not for this place
      if (o.at === 'in' && open6) { mark(o, 'tray'); glass.put(o.d, glass.A.x.x, glass.A.y.x, 0, true); } // and the ones that are
      if (o.at === 'tray' && !o.d.held) glass.put(o.d, ...slot(i), 24);
    });
    nameToys(); }
  else {
    open6 = false; last = null; paintA();
    for (const o of toys) if (o.at !== 'in') { const out = o.at === 'out'; mark(o, 'in'); glass.put(o.d, out ? o.d.x.x : x, out ? o.d.y.x : y, 0); } // pieces on the globe vanish on the spot, those lined up go into the button
    glass.put(glass.A, x, y, 0); glass.put(glass.B, x, y, 0);
  }
  dA.inert = !on; dB.inert = !on || at !== 'earth'; // the right drop is a place on Earth
}
// the city nearest the middle of a piece; for the far-side glass, a city on the far side
function under(o) {
  if (at !== 'earth') return null; const x = o.d.x.x, y = o.d.y.x, far = o.id === 'back'; let best = null, min = o.d.r.x * (o.id === 'zoom' ? 0.42 : 0.6);
  for (const c of CITIES) { const p = globe.at(c.lat, c.lon), d = Math.hypot(p.x - x, p.y - y); if ((far ? p.z < -0.12 : p.z > 0.12) && d < min) { min = d; best = c; } }
  return best;
}
const underSky = (o) => (at === 'sky' && globe.z > 0.9 ? PLANETS.findIndex((p, i) => { const b = globe.body(i + 1); return Math.hypot(b.x - o.d.x.x, b.y - o.d.y.x) < Math.max(b.r, o.d.r.x * 0.4); }) + 1 : 0); // the planet in the middle of a piece, or 0
const HALF = 720; // 12 hours
function caption() { // the tag: [words, time]
  if (rush && view !== 'home') return null;
  if (at === 'sky' && (rush || g?.swirl)) return [fmt(homeTz, 'year'), ''];
  if (sunHold || rush) return [t('you'), fmt(homeTz, 'day')];
  if (peek?.at === 'tray' && view === 'home') return [nameOf(toys.indexOf(peek)), ''];
  if (!last || last.at !== 'out') return null;
  const c = ['zoom', 'back', 'flip'].includes(last.id) ? under(last) : null, name = nameOf(toys.indexOf(last)), w = last.id === 'zoom' && underSky(last); if (w) return [planetName(PLANETS[w - 1]), ''];
  if (!c) return last.id === 'zoom' ? null : [name, ''];
  if (last.id !== 'flip') return [cityName(c, lang), fmt(c.tz, 'time')];
  shiftMin += HALF; const s = fmt(c.tz, 'time'); shiftMin -= HALF; return [`${cityName(c, lang)} · ${name}`, s];
}
let tagKey = '', tagW = 0;
function placeDrops() {
  for (const [e, d] of [[dA, glass.A], [dB, glass.B], ...toys.map((o) => [o.e, o.d])]) {
    const r = Math.max(24, d.r.x), w = `${Math.round(r * 2)}px`; e.style.translate = `${d.x.x - r}px ${d.y.x - r}px`; if (e.style.width !== w) e.style.width = e.style.height = w;
    const k = view === 'home' ? String(Math.max(0, Math.min(1, (d.r.x - 14) / 8))) : '0'; if (e.style.opacity !== k) e.style.opacity = k;
  }
  const c = caption(), k = c ? c.join('|') : '', d = (rush || g?.swirl) && g ? { x: { x: g.x }, y: { x: g.y }, r: { x: 40 } } : sunHold ? glass.B : peek?.at === 'tray' ? peek.d : last?.d;
  if (k !== tagKey) { tagKey = k; tag.classList.toggle('show', !!c); if (c) { tag.innerHTML = `<b>${c[0]}</b>${c[1] ? `<bdi class="num">${c[1]}</bdi>` : ''}`; tagW = tag.offsetWidth / 2 + 8; } if (last) last.e.setAttribute('aria-label', c ? c.join(' ') : nameOf(toys.indexOf(last))); }
  tagBox = null; if (!c) return;
  const x = Math.max(tagW, Math.min(globe.W - tagW, d.x.x)), y = d.y.x - d.r.x < 44 ? d.y.x + d.r.x + 8 : d.y.x - d.r.x - 36;
  tag.style.translate = `calc(${x}px - 50%) ${y}px`; tagBox = [x - tagW, y - 4, x + tagW, y + 32];
}
function sunTint() { // amber by day where you are, indigo by night; always amber while held as the sun
  const p = new Date(now() + offset(homeTz) * 6e4).getUTCHours(), day = !!sunHold || (p >= 6 && p < 18);
  glass.tint(glass.B, day ? [1, 0.76, 0.3] : [0.13, 0.16, 0.42], day ? 0.66 : 0.72);
  if (dB.dataset.day !== String(day)) { dB.dataset.day = day; dB.innerHTML = day ? I.sun : I.moon; }
}

/** Moves a piece with the finger; a plain press is left to click. drop() gets the speed at release, px/s */
function grab(e, d, { start, move, drop, pinch }) {
  let g = null, two = null; // two: the second finger, for the size
  const st = { slid: false };
  e.addEventListener('pointerdown', (v) => {
    if (g) { if (pinch && !two) { two = { id: v.pointerId, x: v.clientX, y: v.clientY, d0: Math.max(30, Math.hypot(v.clientX - g.x, v.clientY - g.y)) }; pinch(0); st.slid = true; e.setPointerCapture(v.pointerId); } return; }
    d.free = false; st.slid = false; g = { id: v.pointerId, dx: v.clientX - d.x.x, dy: v.clientY - d.y.x, x0: v.clientX, y0: v.clientY, x: v.clientX, y: v.clientY, on: false, log: [] }; glass.poke(d); e.setPointerCapture(v.pointerId); });
  e.addEventListener('pointermove', (v) => {
    if (g && two && (v.pointerId === two.id || v.pointerId === g.id)) { const q = v.pointerId === two.id ? two : g; q.x = v.clientX; q.y = v.clientY; pinch(Math.hypot(two.x - g.x, two.y - g.y) / two.d0); }
    if (!g || v.pointerId !== g.id) return; g.x = v.clientX; g.y = v.clientY; if (!g.on && Math.hypot(v.clientX - g.x0, v.clientY - g.y0) < 6) return;
    if (!g.on) { g.on = st.slid = true; d.held = true; start?.(); }
    g.log.push([v.timeStamp, v.clientX, v.clientY]); while (g.log.length > 2 && v.timeStamp - g.log[0][0] > 80) g.log.shift();
    move(v.clientX - g.dx, v.clientY - g.dy);
  });
  for (const k of ['pointerup', 'pointercancel']) e.addEventListener(k, (v) => {
    if (two && v.pointerId === two.id) { two = null; return; }
    if (!g || v.pointerId !== g.id) return; const q = g; g = two = null; d.held = false; if (!q.on) { if (st.slid) setTimeout(() => (st.slid = false), 60); return; } setTimeout(() => (st.slid = false), 60);
    const a = q.log[0], b = q.log.at(-1), dt = (b[0] - a[0]) / 1000, fresh = v.timeStamp - b[0] < 60 && dt > 0.008; drop(fresh ? (b[1] - a[1]) / dt : 0, fresh ? (b[2] - a[2]) / dt : 0);
  });
  return st;
}
toys.forEach((o) => {
  let k0 = 1; const resize = (k) => { if (o.at !== 'out') return; o.k = Math.max(0.5, Math.min(1.9, k)); last = o; glass.put(o.d, o.d.x.t, o.d.y.t, sizeOf(o)); };
  o.e.addEventListener('wheel', (e) => { e.preventDefault(); resize(o.k * Math.exp(-e.deltaY * 0.002)); }, { passive: false });
  const st = grab(o.e, o.d, {
    pinch: (k) => { if (k) resize(k0 * k); else k0 = o.k; }, // 0: the pinch begins
    start: () => { if (o.at === 'tray') mark(o, 'out'); last = o; },
    move: (x, y) => { if (view === 'home') glass.put(o.d, ...clampTo(o, x, y), sizeOf(o)); },
    drop: (vx, vy) => { if (view !== 'home') return; if (o.d.y.t > base0().y - 40 && Math.hypot(vx, vy) < 400) back(o); else { glass.toss(o.d, vx, vy); glass.loosen(o.d); } }, // let go near the buttons, it goes back in line
  });
  for (const [k, on] of [['pointerenter', 1], ['pointerdown', 1], ['focus', 1], ['pointerleave', 0], ['pointerup', 0], ['pointercancel', 0], ['blur', 0]]) o.e.addEventListener(k, (v) => { if (on) look(o); else if (peek === o && !(k === 'pointerup' && v.pointerType === 'mouse')) look(null); });
  o.e.addEventListener('click', (e) => {
    if (st.slid) return; if (o.at === 'tray') return send(o);
    const w = o.id === 'zoom' ? underSky(o) : 0; if (w) return toPlanet(w, { focus: e.detail === 0 });
    const c = ['zoom', 'back'].includes(o.id) ? under(o) : null; if (c) return open(c, { focus: e.detail === 0 });
    if (o.id === 'bubble') { glass.ripple(o.d.x.x, o.d.y.x, 12); glass.splash(o.d.x.x, o.d.y.x, 12, 380); sound.drop(11); buzz(12); glass.put(o.d, o.d.x.x, o.d.y.x, 0, true); } else sound.drop(2); // the soap bubble pops
    back(o);
  });
  o.e.addEventListener('keydown', (e) => { const v = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key]; if (v && o.at === 'out') { e.preventDefault(); last = o; glass.put(o.d, ...clampTo(o, o.d.x.t + v[0], o.d.y.t + v[1]), sizeOf(o)); } if (e.key === '+' || e.key === '-') resize(o.k * (e.key === '+' ? 1.15 : 0.87)); });
});
// press: line up or put away. Hold: it swells and bursts
let hold = 0, burst = false;
dA.addEventListener('pointerdown', () => { burst = false; clearTimeout(hold); glass.put(glass.A, glass.A.x.t, glass.A.y.t, 38); hold = setTimeout(() => { hold = 0; burst = true; setDrops(); blast(); }, 480); });
for (const k of ['pointerup', 'pointercancel', 'pointerleave']) dA.addEventListener(k, () => { if (!hold) return; clearTimeout(hold); hold = 0; setDrops(); });
for (const e of [dA, ...toys.map((o) => o.e)]) e.addEventListener('contextmenu', (v) => v.preventDefault());
dA.addEventListener('click', () => { if (burst) { burst = false; return; } if (open6) gather(); else spread(); });

// the right drop, pulled, is the sun: time moves until the sun stands over the longitude under the finger
let sunHold = null, sunRaf = 0;
const sunDrag = grab(dB, glass.B, {
  start: () => { cancelAnimationFrame(glide); sunHold = { lon: globe.lonAt(glass.B.x.x, glass.B.y.x), at: 0 }; sunTint(); cancelAnimationFrame(sunRaf); sunRaf = requestAnimationFrame(sunStep); },
  move: (x, y) => { if (!sunHold) return; glass.put(glass.B, x, y, 34); sunHold.lon = globe.lonAt(x, y); },
  drop: () => { sunHold = null; cancelAnimationFrame(sunRaf); glideTime(); sunTint(); if (view === 'home') setDrops(); },
});
function sunStep(n) {
  if (!sunHold) return;
  const left = wrap(globe.sun.lon - sunHold.lon) * 4; // 1 degree of longitude = 4 minutes; the sun goes west
  if (Math.abs(left) > 0.5) { shiftMin += left * 0.16; if (n - sunHold.at > 90) { sunHold.at = n; refresh(); } else { globe.setTime(now()); glass.wake(); } } else if (sunHold.at) { sunHold.at = 0; refresh(); }
  sunRaf = requestAnimationFrame(sunStep);
}
dB.addEventListener('click', (e) => { if (sunDrag.slid) return; cancelAnimationFrame(glide); city = here; show('shift', { focus: e.detail === 0 }); });

/* ---- ?fps shows the frame rate on screen (for testing; nothing is sent anywhere) ---- */
function meter() {
  const e = document.createElement('div'); e.id = 'fps'; e.dir = 'ltr'; e.textContent = '…'; stage.append(e); let log = [], at = 0;
  globe.onpace = (ms) => {
    log.push(ms); const n = performance.now(); if (n - at < 2000 || log.length < 30) return; at = n;
    const s = log.sort((a, b) => a - b), avg = s.reduce((a, b) => a + b, 0) / s.length, p95 = s[Math.floor(s.length * 0.95)]; log = [];
    e.textContent = `${Math.round(1000 / avg)} fps / p95 ${p95.toFixed(0)}ms / Lv${globe.level}`;
  };
}

/* ---- controls ---- */
attachDrag(m, { view: () => view, close: () => show('home') });
for (const k of ['pointermove', 'pointerup', 'pointercancel']) addEventListener(k, (e) => { if (e.buttons || k !== 'pointermove') glass.wake(); if (k !== 'pointermove') glass.press(false); });
m.el.addEventListener('pointerdown', (e) => { glass.wake(); if (e.target.type === 'range') glass.press(true); });
const DO = {
  find: (k) => show('find', k), home: (k) => show('home', k), shift: (k) => { cancelAnimationFrame(glide); show('shift', k); }, now: () => glideTime(),
  pick: (k, b) => open(CITIES.find((c) => c.id === b.dataset.id), k),
};
m.el.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b) DO[b.dataset.do]({ focus: e.detail === 0 }, b); }); // detail 0: from the keyboard
m.el.addEventListener('input', (e) => {
  if (e.target.type === 'range') { cancelAnimationFrame(glide); shiftMin = +e.target.value; refresh(); return; }
  const q = norm(e.target.value.trim()); hits = CITIES.filter((c) => !q || matches(c, q));
  const l = cur().querySelector('.list'); l.innerHTML = rows(); l.scrollTop = 0; m.fit(); placeMarks(); glass.wake();
});
addEventListener('keydown', (e) => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Escape' && view === 'home' && !open6 && at === 'sky') return toEarth();
  if (e.key === 'Escape' && view === 'home') { if (toys.includes(toyOf(document.activeElement))) dA.focus(); gather(); }
  if (e.key === 'Escape' && view !== 'home') show('home', { focus: true });
  if (e.key === 'Enter' && e.target.matches?.('.find input') && hits[0]) { e.preventDefault(); e.target.blur(); open(hits[0], { focus: true }); }
});
addEventListener('languagechange', () => { setLang(); show('home'); });

/* ---- start ---- */
const night = matchMedia('(prefers-color-scheme: dark)'), dusk = () => { globe.night = night.matches; setZoom(globe.z); }; night.addEventListener('change', dusk);
for (const c of CITIES) { const b = document.createElement('button'); b.className = 'city'; b.onclick = (e) => { const q = nearest(e, c); if (view === 'card' && city === q) show('home'); else open(q, { focus: e.detail === 0 }); }; marks[c.id] = b; stage.insertBefore(b, dA); }
orbs.forEach((b, i) => { b.className = 'city planet'; b.onclick = (e) => toPlanet(PLANETS.indexOf(nearest(e, PLANETS[i])) + 1, { focus: e.detail === 0 }); stage.insertBefore(b, dA); });
if (new URLSearchParams(location.search).has('fps')) { meter(); window.__world = { m, glass, toys, spread, send, gather, blast, sound, show, globe, open, toSky, toEarth, toPlanet, CITIES, PLANETS, get at() { return at; }, get view() { return view; }, get shift() { return shiftMin; }, get rushing() { return !!rush; } }; }
globe.layout(stage.clientWidth, stage.clientHeight); globe.lon = offset(homeTz) / 4; globe.lat = 18; // your time zone in front
dusk(); globe.setTime(now()); sunTint(); setLang(); show('home', { instant: true });
for (const d of [glass.A, glass.B]) glass.put(d, stage.clientWidth / 2, stage.clientHeight - foot() - 32, 0, true); setDrops(); // to begin with, the drops split off the button
// redraw the globe only when the width changes; when only the height does (an on-screen keyboard), just the glass moves
new ResizeObserver(() => { pad = null; if (stage.clientWidth !== globe.W) { globe.layout(stage.clientWidth, stage.clientHeight); gather(); turned(); glass.flush(); } else if (stage.clientHeight !== globe.H && at !== 'earth' && view !== 'find') { globe.layout(stage.clientWidth, stage.clientHeight); turned(); glass.flush(); } m.fit(); setDrops(); }).observe(stage);
const minute = () => setTimeout(() => { refresh(); minute(); }, 60050 - (Date.now() % 6e4)); minute();
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
