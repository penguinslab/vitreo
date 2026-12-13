/* Pull the panel and it stretches after the finger. Let go and it returns; pull it far or flick it and it closes. */
const rub = (v, lim = 110) => Math.sign(v) * lim * (1 - 1 / (Math.abs(v) / lim * 0.9 + 1));

/** m: what createMorph returns. view(): name of the current state ('home' does not close). close(): how to close */
export function attachDrag(m, { view, close }) {
  let d = null, dragged = false;
  // the click right after a pull does not count as pressing a button
  m.el.addEventListener('click', (e) => { if (dragged) { dragged = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  m.el.addEventListener('pointerdown', (e) => {
    m.press(e.clientX, e.clientY); dragged = false;
    const list = e.target.closest('.list');
    if (!e.isPrimary || e.target.closest('input') || (list && list.scrollHeight > list.clientHeight + 1)) return; // a list that overflows scrolls instead
    d = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, on: false, v: view(), px: e.clientX, py: e.clientY, pt: e.timeStamp, vel: 0 };
  });
  addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return;
    if (d.v !== view()) { d = null; return; }
    d.dx = e.clientX - d.x; d.dy = e.clientY - d.y;
    const dt = e.timeStamp - d.pt; if (dt > 0) { d.vel = Math.hypot(e.clientX - d.px, e.clientY - d.py) / dt; d.px = e.clientX; d.py = e.clientY; d.pt = e.timeStamp; }
    if (!d.on && Math.hypot(d.dx, d.dy) < 8) return;
    if (!d.on) { d.on = true; m.el.setPointerCapture(d.id); }
    const x = rub(d.dx), y = rub(d.dy), lag = 0.55; // the edge toward the finger leads, the opposite one lags
    m.hold({ l: x < 0 ? x : x * lag, r: x > 0 ? x : x * lag, t: y < 0 ? y : y * lag, b: y > 0 ? y : y * lag });
  });
  const drop = (e) => {
    if (!d || e.pointerId !== d.id) return;
    const q = d; d = null; if (!q.on) return;
    dragged = true; setTimeout(() => (dragged = false), 60);
    if (q.v !== view()) return;
    const far = Math.hypot(q.dx, q.dy), flick = q.vel > 0.6 && e.timeStamp - q.pt < 60 && far > 30;
    if (e.type === 'pointerup' && view() !== 'home' && (far > 120 || flick)) close(); else m.hold(null);
  };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
}
