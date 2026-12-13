/* What each city is drawn as: a silhouette on a 100 x 100 sheet (y down, standing on y = 97), the colour of its glass,
   the show that plays when you arrive, and a four-note tune. The silhouettes are simple drawings of old or natural things.
   A silhouette becomes a distance field, so the globe's shader can give it the same rim, bending and wobble as any other piece. */
const all = (...p) => p.join(' ');
const box = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}z`;
const ring = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

// fill: painted. line: [path, width] strokes. cut: taken out again
const SHAPES = {
  // a torii gate
  tokyo: { fill: all('M4 16Q50 28 96 16L93 30Q50 38 7 30z', box(12, 44, 76, 8), 'M23 34L33 34L31 97L19 97z', 'M67 34L77 34L81 97L69 97z', box(46, 34, 8, 12)) },
  // an old city gate with two curved roofs
  seoul: { fill: all('M8 30Q24 26 32 12L68 12Q76 26 92 30L90 36L10 36z', box(22, 34, 56, 12), 'M2 58Q18 54 26 44L74 44Q82 54 98 58L96 64L4 64z', box(12, 62, 76, 35)), cut: 'M40 97V82a10 10 0 0 1 20 0V97z' },
  // a pagoda
  shanghai: { fill: all(box(48.5, 2, 3, 14), ...[0, 1, 2, 3].map((i) => { const y = 14 + i * 20, w = 17 + i * 6; return all(`M${50 - w} ${y + 10}Q${50 - w * 0.5} ${y + 8} ${50 - w * 0.45} ${y}L${50 + w * 0.45} ${y}Q${50 + w * 0.5} ${y + 8} ${50 + w} ${y + 10}L${50 + w - 2} ${y + 14}L${50 - w + 2} ${y + 14}z`, box(50 - w * 0.6, y + 12, w * 1.2, 11)); })), cut: 'M44 97V90a6 6 0 0 1 12 0V97z' },
  // an orchid
  singapore: { fill: all('M50 38Q39 20 50 2Q61 20 50 38z', 'M50 38Q32 46 25 68Q46 60 50 38z', 'M50 38Q68 46 75 68Q54 60 50 38z', 'M50 38Q38 8 14 14Q-2 24 8 38Q26 50 50 38z', 'M50 38Q62 8 86 14Q102 24 92 38Q74 50 50 38z', 'M45 42Q36 56 43 66Q50 74 57 66Q64 56 55 42z'), cut: ring(50, 40, 3.4), line: [['M50 68Q57 84 47 97', 4.6], ['M52 86Q62 84 66 75', 5]] },
  // the harbour bridge
  sydney: { line: [['M8 78Q50 -2 92 78', 6], ['M14 80Q50 24 86 80', 4], ['M0 72H100', 6], ...[26, 38, 50, 62, 74].map((x) => [`M${x} ${x === 50 ? 38 : x === 38 || x === 62 ? 42 : 52}V72`, 2.6])], fill: all(box(6, 58, 10, 39), box(84, 58, 10, 39)) },
  // a memorial arch
  delhi: { fill: all(box(38, 8, 24, 6), box(30, 13, 40, 7), box(22, 19, 56, 8), box(26, 26, 48, 71), box(20, 92, 60, 5)), cut: 'M38 97V58a12 12 0 0 1 24 0V97z' },
  // a dhow under sail
  dubai: { fill: all('M3 66Q30 80 62 77Q84 74 98 54Q95 84 76 96H27Q9 90 3 66z', 'M88 50L34 5Q14 36 20 66Q56 68 88 50z'), line: [['M91 53L30 2', 3.2], ['M47 80L55 24', 3.2]] },
  // an acacia
  nairobi: { fill: all('M4 34Q10 20 30 18Q44 6 64 14Q88 14 96 32Q84 40 66 38Q48 44 32 39Q14 42 4 34z', 'M44 97Q48 76 46 62L54 62Q54 80 58 97z'), line: [['M48 68Q36 54 26 38', 4.4], ['M51 66Q62 52 74 37', 4.4], ['M50 66V38', 4]] },
  // pyramids
  cairo: { fill: all('M40 22L78 97H2z', 'M74 52L98 97H62z') },
  // the iron tower
  paris: { fill: all('M48 8H52L54 40Q58 70 82 97H66Q62 84 50 84Q38 84 34 97H18Q42 70 46 40z', box(40, 44, 20, 5), box(34, 64, 32, 6)), line: [['M50 2V12', 3]], cut: all('M50 52L54 62H46z', 'M50 24L51.500 40H48.500z') },
  // the clock tower
  london: { fill: all('M50 2L60 22H40z', box(37, 22, 26, 6), box(35, 27, 30, 26), box(38, 52, 24, 45), box(34, 91, 32, 6)), cut: ring(50, 40, 9.5), line: [['M50 34V40H54', 2.8]] },
  // a cup of coffee
  saopaulo: { fill: all('M16 46H74V66Q74 88 56 88H34Q16 88 16 66z', box(8, 91, 76, 6)), line: [['M74 54H82Q90 54 90 63Q90 73 78 73H72', 6], ['M34 38Q28 30 34 22T34 8', 5], ['M54 38Q48 30 54 22T54 8', 5]] },
  // a stone bridge tower with its cables
  newyork: { fill: all(box(34, 12, 32, 85), box(30, 8, 40, 7), box(30, 88, 40, 9)), cut: all('M39 70V40Q39 30 44 26Q48 30 48 40V70z', 'M52 70V40Q52 30 56 26Q61 30 61 40V70z'), line: [['M34 14Q22 56 0 66', 3.4], ['M66 14Q78 56 100 66', 3.4], ['M0 76H100', 5]] },
  // a palm
  losangeles: { fill: 'M44 97Q52 64 49 32L55 32Q60 66 57 97z', line: [['M52 32Q36 14 12 26', 7], ['M52 32Q30 28 16 48', 7], ['M52 32Q44 8 26 6', 6], ['M52 32Q70 12 92 26', 7], ['M52 32Q76 28 88 50', 7], ['M52 32Q60 8 80 6', 6]] },
};

/** colour: of the glass. show: petals, sparks, fountain, rise or orbit (glass.js). tune: notes in sound.js */
export const LANDMARKS = {
  tokyo: { colour: [0.95, 0.27, 0.2], show: 'petals', dust: [1, 0.72, 0.82], tune: [0, 3, 4, 7] },
  seoul: { colour: [0.2, 0.62, 0.52], show: 'petals', dust: [1, 1, 1], tune: [2, 4, 7, 9] },
  shanghai: { colour: [0.9, 0.36, 0.24], show: 'rise', dust: [1, 0.62, 0.2], tune: [4, 2, 4, 7] },
  singapore: { colour: [0.78, 0.36, 0.86], show: 'fountain', dust: [0.8, 0.95, 1], tune: [1, 4, 6, 9] },
  sydney: { colour: [0.36, 0.62, 0.92], show: 'sparks', dust: [1, 0.86, 0.4], tune: [0, 4, 5, 9] },
  delhi: { colour: [0.93, 0.6, 0.32], show: 'rise', dust: [1, 0.5, 0.62], tune: [3, 5, 4, 8] },
  dubai: { colour: [0.95, 0.82, 0.55], show: 'fountain', dust: [0.7, 0.92, 1], tune: [2, 3, 6, 8] },
  nairobi: { colour: [0.42, 0.68, 0.26], show: 'orbit', dust: [1, 0.78, 0.3], tune: [0, 2, 5, 7] },
  cairo: { colour: [0.96, 0.78, 0.36], show: 'orbit', dust: [1, 0.86, 0.46], tune: [1, 2, 4, 6] },
  paris: { colour: [0.8, 0.6, 0.4], show: 'rise', dust: [1, 0.93, 0.66], tune: [4, 7, 9, 11] },
  london: { colour: [0.9, 0.74, 0.42], show: 'petals', dust: [0.66, 0.84, 1], tune: [4, 2, 3, 0] },
  saopaulo: { colour: [0.62, 0.38, 0.24], show: 'rise', dust: [1, 1, 1], tune: [0, 4, 3, 5] },
  newyork: { colour: [0.58, 0.64, 0.78], show: 'sparks', dust: [1, 0.5, 0.42], tune: [5, 7, 9, 10] },
  losangeles: { colour: [0.2, 0.72, 0.42], show: 'orbit', dust: [1, 0.66, 0.26], tune: [7, 5, 4, 5] },
};

/** size of the field in texels. The 100 units of a sheet take its middle 80%, so the outside distance fits too */
export const FIELD = 256;
const FAR = 1e9;
// squared distance to the nearest zero of f along one line (Felzenszwalb and Huttenlocher)
function line(f, n, out, v, z) {
  let k = 0; v[0] = 0; z[0] = -FAR; z[1] = FAR;
  for (let q = 1; q < n; q++) {
    let s; do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (2 * (q - r)); } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = FAR;
  }
  for (let q = 0, i = 0; q < n; q++) { while (z[i + 1] < q) i++; const r = v[i]; out[q] = f[r] + (q - r) * (q - r); }
}
function distance(grid, n) {
  const f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let x = 0; x < n; x++) { for (let y = 0; y < n; y++) f[y] = grid[y * n + x]; line(f, n, d, v, z); for (let y = 0; y < n; y++) grid[y * n + x] = d[y]; }
  for (let y = 0; y < n; y++) { for (let x = 0; x < n; x++) f[x] = grid[y * n + x]; line(f, n, d, v, z); for (let x = 0; x < n; x++) grid[y * n + x] = Math.sqrt(d[x]); }
}
const made = new Map();
/** The distance field of a city's silhouette, in halves of its box (negative inside). Made on first use */
export function field(id) {
  if (made.has(id)) return made.get(id);
  const n = FIELD, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true }), s = SHAPES[id], k = (n * 0.8) / 100; g.setTransform(k, 0, 0, k, n * 0.1, n * 0.1); g.lineCap = g.lineJoin = 'round';
  if (s.fill) g.fill(new Path2D(s.fill));
  if (s.cut) { g.globalCompositeOperation = 'destination-out'; g.fill(new Path2D(s.cut)); g.globalCompositeOperation = 'source-over'; }
  for (const [p, w] of s.line || []) { g.lineWidth = w; g.stroke(new Path2D(p)); }
  const px = g.getImageData(0, 0, n, n).data, out = new Float64Array(n * n), inn = new Float64Array(n * n), d = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) { const a = px[i * 4 + 3] / 255; out[i] = a >= 1 ? 0 : a <= 0 ? 1e8 : Math.max(0, 0.5 - a) ** 2; inn[i] = a <= 0 ? 0 : a >= 1 ? 1e8 : Math.max(0, a - 0.5) ** 2; } // the edge pixels' coverage places the edge between texels
  distance(out, n); distance(inn, n);
  for (let i = 0; i < n * n; i++) d[i] = (out[i] - inn[i]) / (n / 2);
  made.set(id, d); return d;
}
