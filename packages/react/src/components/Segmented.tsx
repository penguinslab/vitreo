"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { useLongPress, usePressLens } from "../providers/GlassProvider";

/**
 * Segmented control (one of 2-4 values). A floating pill on the track marks the selected option. Dragging turns the
 * pill into a glass droplet that follows the finger; the value is committed on release.
 *
 * Reference: Apple HIG Materials / Liquid Glass.
 * Not for: on/off (use `Toggle`), five or more options or long labels (use `MenuButton` / `Select`).
 *
 * - Pressing alone does not change colours (an instant black-to-white swap reads as a flash)
 * - The pill is **one element** moved across the track (with one pill per option linked by `layoutId`,
 *   one frame is drawn at the destination before the animation starts, which flickers)
 * - The selected label changes colour when the pill arrives (any sooner, its contrast with the track is too low in dark mode)
 * - Pill vs track contrast is below 3:1, so the selected label is also accent/bold, and `aria-checked` states it
 */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  hideLabel = false,
  className = "",
}: {
  label: string;
  value: T | null;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
  disabled?: boolean;
  /** Hide the label visually (kept for screen readers). Use when a heading is already nearby. */
  hideLabel?: boolean;
  className?: string;
}) {
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const pill = useRef<HTMLSpanElement>(null);
  const [press, setPress] = useState(false);
  const [hov, setHov] = useState<number | null>(null);
  const [drag, setDrag] = useState(false);
  // The value committed on release. When the caller stores the value somewhere slow (e.g. the URL), `value` arrives a
  // beat late and the pill would bounce back to the old option and then forward again. Point here until `value` catches up.
  const [pending, setPending] = useState<T | null>(null);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setPending(null);
  }
  // If the caller rejects the value (it never arrives), do not leave the pill lying: reset after 1s.
  useEffect(() => {
    if (pending === null) return;
    const t = window.setTimeout(() => setPending(null), 1000);
    return () => window.clearTimeout(t);
  }, [pending]);
  // A long press without dragging also turns the pill into a lens that magnifies the label below.
  const held = useLongPress(press && !drag) !== null;
  usePressLens(pill, drag || held);
  const pick = (e: React.PointerEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[role="radio"]');
    const i = el ? refs.current.indexOf(el as HTMLButtonElement) : -1;
    if (i >= 0) {
      setHov(i);
      if (press && i !== hov && hov != null) setDrag(true);
    }
  };
  const release = (commit: boolean) => {
    setPress(false);
    setDrag(false);
    if (commit && hov != null && options[hov][0] !== value) {
      setPending(options[hov][0]);
      onChange(options[hov][0]);
    }
    setHov(null);
  };
  const idx = options.findIndex(([v]) => v === (pending ?? value));
  const showAt = press && hov != null ? hov : idx;
  // Where the pill goes (option position and width on the track). Measured before paint (useLayoutEffect) so an
  // unmeasured frame is never shown. Option widths change with content and container, so watch them too.
  const [box, setBox] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const el = showAt >= 0 ? refs.current[showAt] : null;
    if (!el) {
      setBox(null);
      return;
    }
    const measure = () =>
      setBox((b) => (b && b.x === el.offsetLeft && b.w === el.offsetWidth ? b : { x: el.offsetLeft, w: el.offsetWidth }));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [showAt, options.length]);
  const key = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + options.length) % options.length;
    onChange(options[n][0]);
    refs.current[n]?.focus();
  };
  return (
    <div className={className}>
      <div id={`${id}-lab`} className={hideLabel ? "sr-only" : "text-caption font-semibold text-fg-2 mb-1.5"}>
        {label}
      </div>
      <div
        className={`seg ${drag || held ? "press" : ""}`}
        role="radiogroup"
        aria-labelledby={`${id}-lab`}
        aria-disabled={disabled || undefined}
        onPointerDown={(e) => {
          if (disabled) return;
          setPress(true);
          pick(e);
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => press && pick(e)}
        onPointerUp={() => release(true)}
        onPointerCancel={() => release(false)}
      >
        {/* No slide on first placement (initial={false}); otherwise it flies in from the left. */}
        {box && (
          <motion.span
            ref={pill}
            aria-hidden
            className={`pill ${drag || held ? "glass-lens" : ""}`}
            initial={false}
            animate={{
              x: box.x,
              width: box.w,
              scaleX: drag ? 1.1 : held ? 1.14 : press ? 0.96 : 1,
              scaleY: drag ? 1.22 : held ? 1.3 : press ? 0.94 : 1,
            }}
            transition={{
              x: { type: "spring", bounce: 0.18, visualDuration: 0.3 },
              width: { type: "spring", bounce: 0.18, visualDuration: 0.3 },
              default: { type: "spring", bounce: 0.25, visualDuration: 0.22 },
            }}
          />
        )}
        {options.map(([v, text], i) => (
          <button
            key={v}
            type="button"
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="radio"
            aria-checked={value === v}
            tabIndex={i === (idx < 0 ? 0 : idx) ? 0 : -1}
            disabled={disabled}
            className={`${i === showAt ? "on" : ""} ${held && i === showAt ? "lens-zoom" : ""}`}
            onClick={(e) => {
              if (e.detail === 0) onChange(v);
            }}
            onKeyDown={(e) => key(e, i)}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
