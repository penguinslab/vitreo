"use client";

import { enText, useText, type VitreoText } from "../providers/text";

/**
 * A 24-hour dial with an arc for "from when to when" (read only; no dragging).
 *
 * Why a circle and not a bar: ranges that cross midnight split a horizontal time axis into two pieces. On a circle
 * it stays one arc, and overlaying a target band shows the drift as an angle at a glance.
 *
 * Reference: Bencho "Range dial" (https://bencho.dev/blocks/sleep, MIT): the tick ring and the band between two points.
 */

const SIZE = 160;
const C = SIZE / 2;
const R = 62;
const TICK_OUTER = R + 12;
const TICK_INNER_MAJOR = R + 6;
const TICK_INNER_MINOR = R + 9;

/** Minutes (0..1439) → angle. Midnight at the top, clockwise. */
function angleOf(min: number): number {
  return (min / 1440) * Math.PI * 2 - Math.PI / 2;
}

/**
 * **Rounded to 2 decimals.** The last digits of trig results differ between Node and browsers, so raw values in
 * attributes would cause hydration mismatches.
 */
function point(min: number, r: number): [number, number] {
  const a = angleOf(min);
  const round = (v: number) => Math.round(v * 100) / 100;
  return [round(C + r * Math.cos(a)), round(C + r * Math.sin(a))];
}

/** One arc even across midnight (end < start wraps to the next day). */
export function arcPath(startMin: number, endMin: number, r: number): string {
  const span = (((endMin - startMin) % 1440) + 1440) % 1440;
  if (span === 0) return "";
  const [x0, y0] = point(startMin, r);
  const [x1, y1] = point(startMin + span, r);
  const large = span > 720 ? 1 : 0;
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

/** "23:40" → 1420. null if unreadable (the caller shows "no data"). */
export function minutesOf(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  if (h > 23 || mm > 59) return null;
  return h * 60 + mm;
}

function fmt(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Duration label: 430 → "7h 10m", 420 → "7h". Pass a dictionary (`jaText`) for another language: a plain function can't read `TextProvider`. */
export function durationLabel(span: number, text: Pick<VitreoText, "duration"> = enText): string {
  return text.duration(span);
}

export type ClockRangeProps = {
  /** Start and end in minutes from midnight. End before start means the range crosses midnight. */
  start: number;
  end: number;
  /** Target range (drawn as a pale band underneath). */
  target?: { start: number; end: number };
  /** Main number in the centre ("7h 10m"). Defaults to the range length. */
  center?: string;
  centerNote?: string;
  /** Accessible name ("Quiet hours"). */
  label: string;
  /** Class of the range arc (a stroke colour such as `stroke-accent`). */
  arcClassName?: string;
  /** Length label for the centre when `center` is not given. Defaults to the dictionary (`TextProvider`); in English, `durationLabel` ("7h 10m"). */
  formatDuration?: (minutes: number) => string;
  /**
   * Accessible description of the range. Receives the times already formatted as "HH:MM".
   * Defaults to "Label: 23:40 to 06:50 (target 23:00–07:00)".
   */
  describe?: (label: string, start: string, end: string, target?: { start: string; end: string }) => string;
};

export function ClockRange({
  start,
  end,
  target,
  center,
  centerNote,
  label,
  arcClassName = "stroke-accent",
  formatDuration: formatDurationProp,
  describe: describeProp,
}: ClockRangeProps) {
  const t = useText();
  const formatDuration = formatDurationProp ?? t.duration;
  const describe = describeProp ?? t.clockRange;
  const span = (((end - start) % 1440) + 1440) % 1440;
  const mainText = center ?? formatDuration(span);
  const desc = describe(label, fmt(start), fmt(end), target ? { start: fmt(target.start), end: fmt(target.end) } : undefined);

  return (
    <figure className="m-0 inline-flex flex-col items-center">
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={desc} className="block">
        {/* Hourly ticks; 0, 6, 12, 18 are long. */}
        {Array.from({ length: 24 }, (_, h) => {
          const major = h % 6 === 0;
          const [x0, y0] = point(h * 60, major ? TICK_INNER_MAJOR : TICK_INNER_MINOR);
          const [x1, y1] = point(h * 60, TICK_OUTER);
          return (
            <line
              key={h}
              x1={x0}
              y1={y0}
              x2={x1}
              y2={y1}
              strokeWidth={major ? 2 : 1}
              strokeLinecap="round"
              // Thin ticks use fg-3 too (`tick` fails 3:1 for graphics on dark grounds).
              className={major ? "stroke-fg-2" : "stroke-fg-3"}
            />
          );
        })}
        {/* Base ring */}
        <circle cx={C} cy={C} r={R} fill="none" strokeWidth={10} className="stroke-fill" />
        {target && (
          <path d={arcPath(target.start, target.end, R)} fill="none" strokeWidth={10} strokeLinecap="round" className="stroke-fill-strong" />
        )}
        <path d={arcPath(start, end, R)} fill="none" strokeWidth={6} strokeLinecap="round" className={arcClassName} />
        <text x={C} y={C - 2} textAnchor="middle" className="fill-fg font-data text-body-lg font-semibold">
          {mainText}
        </text>
        <text x={C} y={C + 16} textAnchor="middle" className="fill-fg-2 text-micro">
          {centerNote ?? `${fmt(start)}–${fmt(end)}`}
        </text>
        {/* Only 0 and 12 inside the ring; labelling all hours would outshout the arc. */}
        <text x={C} y={C - R + 22} textAnchor="middle" className="fill-fg-2 text-micro">
          0
        </text>
        <text x={C} y={C + R - 12} textAnchor="middle" className="fill-fg-2 text-micro">
          12
        </text>
      </svg>
    </figure>
  );
}
