"use client";

/**
 * A bounded number input where the row of ticks itself is the control. **The value and how far you moved it show
 * only while scrubbing**; at rest there are just the ticks and the value.
 *
 * Not a replacement for a number field: values outside the range or fine values go in a field. This is for setting
 * "about this much" in one gesture. Put it next to a number field that shares the same state.
 *
 * Reference: Bencho "Progress ticks" (https://bencho.dev/blocks/progress, MIT).
 */

import { useRef, useState } from "react";
import { FOCUS_RING } from "../lib/focus-ring";
import { useText } from "../providers/text";

export type TickScrubberProps = {
  label: string;
  value: number;
  onChange: (next: number) => void;
  min: number;
  max: number;
  step: number;
  /** Tick spacing (a multiple of step). Default: step. */
  tickEvery?: number;
  /** Every n-th tick is long. */
  majorEvery?: number;
  unit?: string;
  format?: (v: number) => string;
  /** Spoken text when the value is outside the tick range. */
  outOfRangeText?: (formatted: string) => string;
};

/** Position 0..1 → value (snapped to step, clamped). */
export function valueAt(frac: number, min: number, max: number, step: number): number {
  const f = Math.min(1, Math.max(0, frac));
  const raw = min + f * (max - min);
  const snapped = Math.round((raw - min) / step) * step + min;
  return Math.min(max, Math.max(min, Number(snapped.toFixed(6))));
}

/** Difference label. 0 is "±0" (says in numbers that nothing moved). */
export function diffLabel(d: number, format: (v: number) => string): string {
  if (d === 0) return "±0";
  return `${d > 0 ? "+" : "−"}${format(Math.abs(d))}`;
}

export function TickScrubber({
  label,
  value,
  onChange,
  min,
  max,
  step,
  tickEvery = step,
  majorEvery = 5,
  unit = "",
  format: formatProp,
  outOfRangeText: outOfRangeProp,
}: TickScrubberProps) {
  const t = useText();
  const format = formatProp ?? ((v: number) => v.toLocaleString(t.locale));
  const outOfRangeText = outOfRangeProp ?? t.outOfRange;
  const track = useRef<HTMLDivElement>(null);
  /** Value when scrubbing started. null = not touching (no difference shown). */
  const [origin, setOrigin] = useState<number | null>(null);

  const count = Math.floor((max - min) / tickEvery) + 1;
  const clamped = Math.min(max, Math.max(min, value));

  const fromPointer = (clientX: number) => {
    const r = track.current?.getBoundingClientRect();
    if (!r || r.width === 0) return;
    const v = valueAt((clientX - r.left) / r.width, min, max, step);
    if (v !== value) onChange(v);
  };

  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const by: Record<string, number> = {
      ArrowRight: step,
      ArrowUp: step,
      ArrowLeft: -step,
      ArrowDown: -step,
      PageUp: step * 10,
      PageDown: -step * 10,
    };
    let next: number | null = null;
    if (e.key in by) next = clamped + by[e.key];
    else if (e.key === "Home") next = min;
    else if (e.key === "End") next = max;
    if (next === null) return;
    e.preventDefault();
    onChange(Math.min(max, Math.max(min, next)));
  };

  const scrubbing = origin !== null;
  const span = max - min || 1; // no division by zero when min === max
  const pos = (clamped - min) / span;
  /** A value outside the ticks (typed into a field). No marker, and the spoken text says so instead of pointing at an end. */
  const outOfRange = value < min || value > max;

  return (
    <div className="select-none">
      <div className="flex items-baseline justify-between">
        <span className="text-micro text-fg-2">{label}</span>
        {/* Difference only while touching. */}
        <span
          aria-hidden
          className={`font-data text-caption text-fg-2 transition-opacity duration-fast motion-reduce:transition-none ${scrubbing ? "opacity-100" : "opacity-0"}`}
        >
          {scrubbing ? diffLabel(clamped - origin, format) + unit : " "}
        </span>
      </div>
      <div
        ref={track}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={clamped}
        aria-valuetext={outOfRange ? outOfRangeText(`${format(value)}${unit}`) : `${format(clamped)}${unit}`}
        onKeyDown={onKey}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setOrigin(clamped);
          fromPointer(e.clientX);
        }}
        onPointerMove={(e) => {
          if (origin !== null) fromPointer(e.clientX);
        }}
        onPointerUp={() => setOrigin(null)}
        onPointerCancel={() => setOrigin(null)}
        onBlur={() => setOrigin(null)}
        className={`relative mt-1 flex h-9 cursor-ew-resize touch-pan-y items-end justify-between rounded-control-sm ${FOCUS_RING}`}
      >
        {Array.from({ length: count }, (_, i) => {
          const tv = min + i * tickEvery;
          const lit = tv <= clamped;
          const major = i % majorEvery === 0;
          return (
            <span
              key={i}
              aria-hidden
              // Unreached ticks use fg-3 (`tick` fails 3:1 for graphics on sheet surfaces).
              className={`w-px rounded-full transition-colors duration-fast motion-reduce:transition-none ${major ? "h-6" : "h-3.5"} ${lit && !outOfRange ? "bg-fg" : "bg-fg-3"}`}
            />
          );
        })}
        {/* Current position. Thicker than the ticks, so it reads by shape, not only colour. */}
        {!outOfRange && (
          <span
            aria-hidden
            className="pointer-events-none absolute bottom-0 h-8 w-0.5 -translate-x-1/2 rounded-full bg-info"
            style={{ left: `${pos * 100}%` }}
          />
        )}
      </div>
      <div className="mt-0.5 flex justify-between font-data text-micro text-fg-2" aria-hidden>
        <span>{format(min)}</span>
        <span>{format(max)}</span>
      </div>
    </div>
  );
}
