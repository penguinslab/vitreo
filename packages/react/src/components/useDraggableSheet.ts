"use client";
import { useCallback, useEffect, useRef } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { motionReduced } from "../engine/motion";
import { rubberband } from "../engine/glass-press";

// Physics for a draggable bottom sheet: touch and content move together, interruptible springs, velocity handoff,
// momentum projection, rubber-banding. Reduced motion skips the spring and lands immediately.
//
// Usage: GrabSheet / Modal (mobile sheet) attach sheetRef / scrimRef and control open() / close().
// Spread `dragHandlers` on the grab handle (or the sheet).
//
// Reduced motion is read on every call (so the in-app "reduced" setting applies too).

// Project the resting position with exponential decay (same shape as scroll deceleration).
const project = (v: number, d = 0.998) => (v / 1000) * d / (1 - d);

interface Options {
  onClose: () => void;
  /** Whether a fling may close it (for dirty-form guards). false = spring back instead (the caller shows a confirm). */
  canDismiss?: () => boolean;
}

export function useDraggableSheet({ onClose, canDismiss }: Options) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const raf = useRef<number | null>(null);
  const x = useRef(0); // current translateY (px)
  const v = useRef(0); // velocity (px/s)
  const h = useRef(0); // sheet height
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const canDismissRef = useRef(canDismiss);
  canDismissRef.current = canDismiss;

  const setY = useCallback((y: number) => {
    const el = sheetRef.current;
    if (el) el.style.setProperty("--sy", `${y}px`);
    const scrim = scrimRef.current;
    if (scrim) {
      const prog = h.current ? 1 - Math.min(1, Math.max(0, y / h.current)) : 0;
      scrim.style.opacity = prog.toFixed(3);
    }
  }, []);

  // Spring toward the target (no fixed duration). Grabbing again continues from the current x/v (interruptible).
  const springTo = useCallback(
    (to: number, vel?: number, closing = false) => {
      if (raf.current) {
        cancelAnimationFrame(raf.current);
        raf.current = null;
      }
      if (vel != null) v.current = vel;
      if (motionReduced()) {
        x.current = to;
        setY(to);
        if (closing) onCloseRef.current();
        return;
      }
      const w = (2 * Math.PI) / 0.42; // response .42
      const k = w * w;
      const c = 2 * 0.88 * w; // damping .88 (soft landing)
      let last: number | null = null;
      const frame = (t: number) => {
        if (last == null) last = t;
        const dt = Math.min(0.032, (t - last) / 1000);
        last = t;
        const steps = Math.max(1, Math.ceil(dt / 0.008));
        const hh = dt / steps;
        for (let i = 0; i < steps; i++) {
          const a = -k * (x.current - to) - c * v.current;
          v.current += a * hh;
          x.current += v.current * hh;
        }
        setY(x.current);
        if (Math.abs(x.current - to) < 0.4 && Math.abs(v.current) < 4) {
          x.current = to;
          v.current = 0;
          setY(to);
          raf.current = null;
          if (closing) onCloseRef.current();
          return;
        }
        raf.current = requestAnimationFrame(frame);
      };
      raf.current = requestAnimationFrame(frame);
    },
    [setY],
  );

  const open = useCallback(() => {
    const el = sheetRef.current;
    if (!el) return;
    h.current = el.offsetHeight;
    x.current = h.current * 1.12;
    v.current = 0;
    setY(x.current);
    springTo(0, 0);
  }, [setY, springTo]);

  const close = useCallback(
    (vel = 0) => {
      const el = sheetRef.current;
      if (el) h.current = el.offsetHeight || h.current;
      springTo(h.current * 1.12, vel, true);
    },
    [springTo],
  );

  // Drag: pointer capture follows 1:1 across boundaries; release velocity comes from the latest moves.
  const grab = useRef({ active: false, startPY: 0, startSY: 0, lastPY: 0, lastPT: 0 });
  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    const el = sheetRef.current;
    if (!el) return;
    h.current = el.offsetHeight;
    if (raf.current) {
      cancelAnimationFrame(raf.current); // grab mid-flight from the presentation value (interruptible)
      raf.current = null;
    }
    grab.current = { active: true, startPY: e.clientY, startSY: x.current, lastPY: e.clientY, lastPT: e.timeStamp };
    v.current = 0;
    try {
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
  }, []);

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      const g = grab.current;
      if (!g.active) return;
      let y = g.startSY + (e.clientY - g.startPY);
      if (y < 0) y = -rubberband(-y, h.current); // pulled too far up: rubber band
      const dt = e.timeStamp - g.lastPT || 16;
      v.current = ((e.clientY - g.lastPY) / dt) * 1000;
      g.lastPY = e.clientY;
      g.lastPT = e.timeStamp;
      x.current = y;
      setY(y);
    },
    [setY],
  );

  const onPointerUp = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      const g = grab.current;
      if (!g.active) return;
      g.active = false;
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        /* noop */
      }
      // Decide by where momentum would carry it, not by position.
      const projected = x.current + project(v.current);
      const wantsClose = projected > h.current * 0.4 || v.current > 750;
      if (wantsClose && (canDismissRef.current?.() ?? true)) close(v.current);
      else springTo(0, v.current);
    },
    [close, springTo],
  );

  useEffect(() => {
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, []);

  /** Place at the open position without animating (when growing from a button; the caller animates). */
  const snapOpen = useCallback(() => {
    const el = sheetRef.current;
    if (!el) return;
    h.current = el.offsetHeight;
    x.current = 0;
    v.current = 0;
    setY(0);
  }, [setY]);

  return {
    sheetRef,
    scrimRef,
    open,
    snapOpen,
    close,
    dragHandlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp },
  };
}
