"use client";

import { useText } from "../providers/text";

/**
 * Current / goal / remaining as one set. The remaining amount ("N to go") is the lead; current and goal are
 * secondary. Reaching the goal is shown quietly. Numbers use the tabular data font.
 */
export interface StatProps {
  label: string;
  current: number;
  goal: number;
  unit?: string;
  /** "down": decrease towards the goal (spending, open issues). "up": increase towards it (words written). Default up. */
  direction?: "up" | "down";
  className?: string;
  /** Progress bar colour class (default `bg-info`). Pass a literal class so Tailwind can see it. */
  barClassName?: string;
  /** Remaining text. Default: `${n} to go`. */
  remainingText?: (n: string) => string;
  doneText?: string;
}

/**
 * Always rounded: `String(68.4 - 66)` is "2.4000000000000057". One decimal place; thousands separators only from
 * 1000 up.
 */
export function formatStat(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return Math.abs(rounded) >= 1000 ? rounded.toLocaleString(undefined, { maximumFractionDigits: 1 }) : String(rounded);
}

export function Stat({
  label,
  current,
  goal,
  unit = "",
  direction = "up",
  className = "",
  barClassName = "bg-info",
  remainingText: remainingProp,
  doneText: doneProp,
}: StatProps) {
  const t = useText();
  const remainingText = remainingProp ?? t.statRemaining;
  const doneText = doneProp ?? t.statDone;
  const remaining = direction === "up" ? goal - current : current - goal;
  const done = remaining <= 0;
  const progress = goal !== 0 ? Math.min(1, Math.max(0, current / goal)) : 0;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <span className="text-caption text-fg-3">{label}</span>
      <div className="flex items-baseline gap-1.5">
        {done ? (
          <span className="text-display font-semibold text-fg-2 font-data">{doneText}</span>
        ) : (
          <>
            <span className="text-display font-semibold text-fg font-data">{remainingText(formatStat(remaining))}</span>
            {unit && <span className="text-body text-fg-3">{unit}</span>}
          </>
        )}
      </div>
      <div className="flex items-center gap-2">
        <div className="flex-1 h-1 rounded-full bg-fill overflow-hidden">
          <div className={`h-full rounded-full ${barClassName}`} style={{ width: `${progress * 100}%` }} />
        </div>
        <span className="text-micro text-fg-3 font-data">
          {formatStat(current)} / {formatStat(goal)}
          {unit}
        </span>
      </div>
    </div>
  );
}
