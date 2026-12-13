"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { lightHandlers, useGlass, useLongPress, usePressLens } from "../providers/GlassProvider";

/**
 * Toggle (Liquid Glass style). Pressing swells the knob into clear glass that shows the colour below.
 * Dragging left/right also switches it.
 *
 * Reference: Apple HIG Materials / Liquid Glass.
 * Not for: three or more values (use `Segmented`), or actions that run immediately (use `Button`).
 *
 * ## Motion rules
 * - The knob animates **left / width**, not scale. With scale, the edges jump when the anchor side
 *   flips, and the knob appears to bounce left-right-left
 * - **Switch on pointerup.** If it waits for click, the knob shrinks first and slides afterwards. `click` is only used
 *   for keyboard activation (detail === 0)
 * - After switching it stays glassy and stretched for 300ms while sliding, then turns back to white
 */
export function Toggle({
  checked,
  onChange,
  label,
  labelledBy,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Accessible name. If a visible heading exists, use `labelledBy` instead. */
  label?: string;
  labelledBy?: string;
  disabled?: boolean;
}) {
  const knob = useRef<HTMLSpanElement>(null);
  const [press, setPress] = useState(false);
  const [travel, setTravel] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setTravel(true);
    const t = setTimeout(() => setTravel(false), 300);
    return () => clearTimeout(t);
  }, [checked]);
  const glassy = press || travel;
  const start = useRef<{ x: number; moved: boolean } | null>(null);
  usePressLens(knob, glassy);
  // Long press: the knob becomes a slightly larger lens (1.18x of the pressed 40x30).
  const held = useLongPress(press) !== null;
  const { light } = useGlass();
  const end = () => {
    start.current = null;
    setPress(false);
  };
  const w = press ? 40 : travel ? 44 : 28;
  const h = press ? 30 : travel ? 28 : 24;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-labelledby={labelledBy}
      disabled={disabled}
      className={`ui-toggle ${checked ? "on" : ""}`}
      onPointerDown={(e) => {
        if (disabled) return;
        start.current = { x: e.clientX, moved: false };
        setPress(true);
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!start.current) return;
        const dx = e.clientX - start.current.x;
        if (Math.abs(dx) > 12 && dx > 0 !== checked) {
          start.current.moved = true;
          start.current.x = e.clientX;
          onChange(dx > 0);
        }
      }}
      onPointerUp={() => {
        const s0 = start.current;
        end();
        if (s0 && !s0.moved) onChange(!checked);
      }}
      onPointerCancel={end}
      onClick={(e) => {
        if (e.detail === 0) onChange(!checked);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" && !checked) onChange(true);
        if (e.key === "ArrowLeft" && checked) onChange(false);
      }}
    >
      <span className="ui-toggle-track" aria-hidden />
      <motion.span
        ref={knob}
        className={`ui-toggle-knob ${glassy ? "glass-lens" : ""}`}
        aria-hidden
        {...lightHandlers(light && glassy)}
        initial={false}
        animate={{ left: checked ? 56 - w : 8, width: w, height: h, top: 22 - h / 2, borderRadius: h / 2, scale: held ? 1.18 : 1 }}
        transition={{ type: "spring", bounce: 0, visualDuration: 0.24 }}
      />
    </button>
  );
}

/** A toggle in a row. Pressing anywhere on the row switches it. */
export function ToggleRow({
  title,
  sub,
  checked,
  onChange,
  disabled,
  className = "",
}: {
  title: ReactNode;
  sub?: ReactNode;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <div
      className={`flex items-center gap-3 min-h-11 ${disabled ? "cursor-not-allowed" : "cursor-pointer"} ${className}`}
      onClick={(e) => {
        if (!disabled && !(e.target as HTMLElement).closest(".ui-toggle")) onChange(!checked);
      }}
    >
      <span className="flex-1 min-w-0 flex flex-col">
        <span id={`${id}-t`} className="text-body text-fg">{title}</span>
        {sub && <span className="text-caption text-fg-2">{sub}</span>}
      </span>
      <Toggle checked={checked} onChange={onChange} labelledBy={`${id}-t`} disabled={disabled} />
    </div>
  );
}
