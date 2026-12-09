"use client";

/**
 * Prev / next navigation (days, periods, months, weeks). Decides in one place how the end is handled, the accessible
 * names, where "back to now" sits, and where focus goes when the pressed button disappears.
 */

import { useRef, type ReactNode } from "react";
import { Button } from "./Button";

const STEP = "w-8 h-8 !px-0 !rounded-full text-body";

export type StepperReset = {
  label: string;
  onClick: () => void;
  /** Already at the reference point (today, latest). Pressing would do nothing, so it hides but keeps its space. */
  hidden: boolean;
};

export function Stepper({
  label,
  onPrev,
  onNext,
  atEnd = false,
  prevLabel,
  nextLabel,
  reset,
  className = "",
}: {
  /** The centre: text, or a button that opens a picker. */
  label: ReactNode;
  onPrev: () => void;
  onNext: () => void;
  /**
   * At the newest end (cannot go further). The › is **hidden, not dimmed, keeping its space**: do not convey
   * "cannot press" with lightness alone (WCAG 1.4.1).
   */
  atEnd?: boolean;
  /** Accessible names matching the unit ("Previous day" / "Next day", "Previous month" / "Next month"). */
  prevLabel: string;
  nextLabel: string;
  /**
   * Return to the reference point. Omit when there is none (takes no space). When given, its space stays reserved
   * even while hidden, so the ‹ does not move under repeated taps.
   */
  reset?: StepperReset;
  className?: string;
}) {
  const prevRef = useRef<HTMLButtonElement>(null);
  /**
   * If the pressed button disappears because of the press (› at the end, reset at the reference), focus would drop
   * to the body. Move it to ‹ after the next render.
   */
  const keepFocus = () =>
    requestAnimationFrame(() => {
      const a = document.activeElement;
      if (!a || a === document.body || (a instanceof HTMLElement && a.dataset.stepperHidden === "true")) {
        prevRef.current?.focus();
      }
    });

  return (
    <div className={`flex items-center gap-1 ${className}`}>
      <Button ref={prevRef} variant="ghost" size="sm" className={STEP} onClick={onPrev} aria-label={prevLabel}>
        ‹
      </Button>
      {/* No wrapping (narrow screens would split a date over two lines). */}
      <div className="min-w-0 px-1 whitespace-nowrap text-footnote font-semibold text-fg font-data">{label}</div>
      <Button
        variant="ghost"
        size="sm"
        className={`${STEP} ${atEnd ? "invisible" : ""}`}
        onClick={() => {
          onNext();
          keepFocus();
        }}
        disabled={atEnd}
        aria-hidden={atEnd || undefined}
        data-stepper-hidden={atEnd ? "true" : undefined}
        aria-label={nextLabel}
      >
        ›
      </Button>
      {reset && (
        <Button
          variant="ghost"
          size="sm"
          className={`ml-1 ${reset.hidden ? "invisible" : ""}`}
          onClick={() => {
            reset.onClick();
            keepFocus();
          }}
          disabled={reset.hidden}
          aria-hidden={reset.hidden || undefined}
          data-stepper-hidden={reset.hidden ? "true" : undefined}
        >
          {reset.label}
        </Button>
      )}
    </div>
  );
}
