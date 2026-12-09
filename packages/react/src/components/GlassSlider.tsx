"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { lightHandlers, useGlass, usePressLens } from "../providers/GlassProvider";

/**
 * Slider with a glass-droplet thumb. While held, the thumb swells into a clear droplet that bends the track below.
 *
 * Thumb: 34x24px, ~1.7x while held.
 * Not for: a few discrete options (use `Segmented`) or stepping one at a time (use `NumberStepper`).
 *
 * ## Rules
 * - **A native `<input type="range">` does the work** (invisible, layered on top): keyboard (arrows, Home/End,
 *   PageUp/Down), screen readers, and jump-to-press on the track all come from the browser. Track, fill and thumb are drawn
 * - The focus ring shows on the thumb only (via the input's `peer`)
 * - Swell / shrink is a motion spring; `MotionConfig` in GlassProvider stops it for reduced motion
 */
export function GlassSlider({
  id,
  value,
  min,
  max,
  step = 1,
  onChange,
  disabled,
  ariaValueText,
  ariaLabel,
  className = "",
}: {
  id?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (next: number) => void;
  disabled?: boolean;
  ariaValueText?: string;
  /** Accessible name when there is no visible label (otherwise use `<label htmlFor={id}>`). */
  ariaLabel?: string;
  className?: string;
}) {
  const thumb = useRef<HTMLSpanElement>(null);
  const [held, setHeld] = useState(false);
  usePressLens(thumb, held);
  const { light } = useGlass();
  const pct = max === min ? 0 : ((value - min) / (max - min)) * 100;
  // Keep the thumb centre inside the track ends (half the 34px thumb).
  const left = `calc(17px + (100% - 34px) * ${pct / 100})`;
  const release = () => setHeld(false);
  // While held, release anywhere on screen (pointerup outside the input may not reach it).
  useEffect(() => {
    if (!held) return;
    const off = () => setHeld(false);
    window.addEventListener("pointerup", off);
    window.addEventListener("pointercancel", off);
    return () => {
      window.removeEventListener("pointerup", off);
      window.removeEventListener("pointercancel", off);
    };
  }, [held]);
  return (
    <div className={`relative h-11 w-full ${disabled ? "opacity-40" : ""} ${className}`}>
      {/* Track (fill) and filled part (accent). */}
      <span aria-hidden className="pointer-events-none absolute inset-x-[17px] top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-fill-strong" />
      <span
        aria-hidden
        className="pointer-events-none absolute left-[17px] top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-accent"
        style={{ width: `calc((100% - 34px) * ${pct / 100})` }}
      />
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-valuetext={ariaValueText}
        onChange={(e) => onChange(Number(e.currentTarget.value))}
        onPointerDown={() => !disabled && setHeld(true)}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onBlur={release}
        className="peer absolute inset-0 z-10 m-0 h-full w-full cursor-pointer appearance-none opacity-0 disabled:cursor-not-allowed"
      />
      <motion.span
        ref={thumb}
        aria-hidden
        {...lightHandlers(light && held)}
        className={`pointer-events-none absolute top-1/2 rounded-full outline-fg peer-focus-visible:outline-2 peer-focus-visible:outline-solid peer-focus-visible:outline-offset-2 ${
          held ? "ui-slider-thumb glass-lens" : "ui-slider-thumb"
        }`}
        style={{ left, width: 34, height: 24, x: "-50%", y: "-50%" }}
        initial={false}
        animate={{ scale: held ? 1.7 : 1 }}
        transition={{ type: "spring", bounce: 0.3, visualDuration: 0.28 }}
      />
    </div>
  );
}
