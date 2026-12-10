"use client";

/**
 * Step a value with − / +. **Tap for one step, hold to repeat with acceleration, drag the value sideways to move fast.**
 *
 * A stepper is precise but slow and a slider is fast but coarse; this offers both, chosen by how you press.
 *
 * ## It does not compute values (only calls `onStep(dir)`)
 *
 * What one step means is up to the caller (e.g. shoe sizes come in half steps). The component only knows
 * "how many steps, which way". During repeats `onStep` is called many times, so use functional updates
 * (`setX(v => next(v))`).
 *
 * Not to be confused with `Stepper` (prev/next navigation). This is value input, announced as `role="spinbutton"`.
 *
 * Reference: Bencho "Drag stepper" (https://bencho.dev/blocks/stepper, MIT).
 */

import { useCallback, useEffect, useRef } from "react";
import { Button } from "./Button";
import { FOCUS_RING } from "../lib/focus-ring";
import { useText } from "../providers/text";

/** Press duration before repeating starts. Shorter presses are a tap (one step). */
export const HOLD_DELAY_MS = 400;
/** Repeat interval. Shrinks the longer you hold (countable at first, then fast). */
const REPEAT_START_MS = 160;
const REPEAT_MIN_MS = 45;
const REPEAT_ACCEL = 0.85;
/** px of horizontal drag per step. Finer than a finger cannot be aimed. */
export const DRAG_PX_PER_STEP = 14;
/** Drag threshold (under ~10px is treated as a tap). */
const DRAG_SLOP_PX = 6;

/** Wait before the n-th repeat (0-based). Exported for tests. */
export function repeatInterval(n: number): number {
  return Math.max(REPEAT_MIN_MS, REPEAT_START_MS * REPEAT_ACCEL ** n);
}

/** Drag distance → steps. 0 inside the threshold (to tell it from a tap). */
export function dragSteps(dx: number): number {
  if (Math.abs(dx) < DRAG_SLOP_PX) return 0;
  return Math.trunc(dx / DRAG_PX_PER_STEP);
}

export type NumberStepperProps = {
  label: string;
  /** Display text ("62.5%" / "—"). Also used as the spoken value. */
  value: string;
  /** Numeric value for assistive tech (omit for non-numeric states like "—"). */
  valueNow?: number;
  onStep: (dir: 1 | -1) => void;
  decLabel: string;
  incLabel: string;
  canDec?: boolean;
  canInc?: boolean;
  /** Tooltip on the value. */
  dragHint?: string;
};

export function NumberStepper({
  label,
  value,
  valueNow,
  onStep,
  decLabel,
  incLabel,
  canDec = true,
  canInc = true,
  dragHint: dragHintProp,
}: NumberStepperProps) {
  const t = useText();
  const dragHint = dragHintProp ?? t.dragHint;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drag = useRef<{ x: number; applied: number } | null>(null);
  // Keep repeating with the latest onStep / limits even if props change mid-repeat.
  const latest = useRef({ onStep, canDec, canInc });
  latest.current = { onStep, canDec, canInc };

  const stop = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  const canGo = (dir: 1 | -1) => (dir === 1 ? latest.current.canInc : latest.current.canDec);

  /** One step on pointerdown (do not wait for click), then repeat with acceleration while held. */
  const startHold = (dir: 1 | -1) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    latest.current.onStep(dir);
    stop();
    let n = 0;
    const tick = () => {
      if (!canGo(dir)) return stop(); // reached the limit
      latest.current.onStep(dir);
      timer.current = setTimeout(tick, repeatInterval(n++));
    };
    timer.current = setTimeout(tick, HOLD_DELAY_MS);
  };

  /** Keyboard (Enter / Space) clicks skip pointerdown; detail === 0 marks them. */
  const onKeyClick = (dir: 1 | -1) => (e: React.MouseEvent<HTMLButtonElement>) => {
    if (e.detail === 0) onStep(dir);
  };

  const onValueKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const dir = ({ ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 } as const)[e.key as "ArrowUp"];
    if (dir && canGo(dir)) {
      e.preventDefault();
      onStep(dir);
    }
  };

  // Drag the value sideways; follows the finger 1:1. Vertical is left to scrolling (touch-pan-y).
  const onDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, applied: 0 };
  };
  const onDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const want = dragSteps(e.clientX - d.x);
    while (d.applied !== want) {
      const dir: 1 | -1 = want > d.applied ? 1 : -1;
      if (!canGo(dir)) {
        // At the limit, re-anchor to the current finger position so dragging back responds immediately.
        d.x = e.clientX - d.applied * DRAG_PX_PER_STEP;
        break;
      }
      latest.current.onStep(dir);
      d.applied += dir;
    }
  };
  const onDragEnd = () => {
    drag.current = null;
  };

  const btn =
    "min-h-11 w-11 shrink-0 !px-0 text-heading leading-none select-none touch-none disabled:text-fg-3 active:scale-95 transition-transform duration-fast ease-standard motion-reduce:transition-none motion-reduce:active:scale-100";

  return (
    <div>
      <div className="text-fg-2 mb-1 text-micro">{label}</div>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          aria-label={decLabel}
          disabled={!canDec}
          className={btn}
          onPointerDown={startHold(-1)}
          onPointerUp={stop}
          onPointerCancel={stop}
          onLostPointerCapture={stop}
          onClick={onKeyClick(-1)}
          onContextMenu={(e) => e.preventDefault()}
        >
          −
        </Button>
        <div
          role="spinbutton"
          tabIndex={0}
          aria-label={label}
          aria-valuenow={valueNow}
          aria-valuetext={value}
          onKeyDown={onValueKey}
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          onPointerCancel={onDragEnd}
          title={dragHint}
          className={`text-fg font-data min-w-0 flex-1 cursor-ew-resize touch-pan-y select-none rounded-control-sm text-center text-body-lg ${FOCUS_RING}`}
        >
          {value}
        </div>
        <Button
          type="button"
          aria-label={incLabel}
          disabled={!canInc}
          className={btn}
          onPointerDown={startHold(1)}
          onPointerUp={stop}
          onPointerCancel={stop}
          onLostPointerCapture={stop}
          onClick={onKeyClick(1)}
          onContextMenu={(e) => e.preventDefault()}
        >
          {t.plusSign}
        </Button>
      </div>
    </div>
  );
}
