"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useReducedMotionConfig } from "motion/react";
import { usePressLens } from "../providers/GlassProvider";
import { ConfirmSheet } from "./ConfirmSheet";
import { FOCUS_RING } from "../lib/focus-ring";
import { useText } from "../providers/text";

/** Time to hold before it confirms (ms). */
export const HOLD_MS = 1400;
/** Releasing sooner than this counts as a plain tap, which triggers `onShortPress` (ms). */
const TAP_MS = 400;
/** Moving this far after pressing means scrolling, not holding (px). */
const MOVE_CANCEL_PX = 10;
/** Do not repeat the short-press hint more often than this (ms), e.g. when tapping several rows in a row. */
const HINT_GAP_MS = 3000;
let lastHintAt = 0;
/** Swell when fully held. Kept small so it does not cover neighbours in lists or sheets. */
const HOLD_SWELL = 0.1;
/** Max half-width of the tooltip (px). Its centre is kept this far inside the viewport edges. */
const TIP_HALF = 140;
/** Expected tooltip height (px, two lines + bar). If it does not fit above the button, it goes below. */
const TIP_ROOM = 84;
/** After releasing a pointer/key, how long the "came from holding" flag stays (ms). Touch click can arrive late. */
const HOLD_FLAG_MS = 350;

/**
 * Press and hold to confirm. While held, a glass tooltip (`hint` + a filling bar) appears above the button and a bar
 * fills along its bottom edge. After 1.4s `onConfirm` runs; releasing early cancels.
 *
 * Not for: undoable actions (use `Button` and offer undo) or confirmations the user should read first (use `ConfirmSheet`).
 *
 * ## Rules
 * - **For irreversible actions, always pass `hint` with what will be lost and that it cannot be undone.** It is
 *   readable during the 1.4s hold, and letting go stops it (this replaces a confirmation dialog)
 * - The fill is information, so it still fills with reduced motion (only the swell stops)
 * - Moving 10px after pressing cancels (it lives in scrolling lists; `touch-action: pan-y` keeps vertical scroll)
 * - Keyboard: fills while Enter/Space is held; auto-repeat is ignored
 * - **A screen reader "activate" (click only) opens a confirmation** (`hint` as body, `confirmLabel` as button)
 * - The accessible name always ends with "(press and hold to confirm)" (hidden text or `ariaLabel`)
 * - Stops if it becomes disabled while held
 */
export function HoldButton({
  children,
  onConfirm,
  variant = "primary",
  disabled,
  holdMs = HOLD_MS,
  hint,
  onShortPress,
  shortPressHint,
  confirmTitle: confirmTitleProp,
  confirmLabel,
  cancelLabel,
  holdSuffix: holdSuffixProp,
  bare = false,
  ariaLabel,
  className = "",
}: {
  children: ReactNode;
  onConfirm: () => void;
  variant?: "primary" | "danger";
  disabled?: boolean;
  holdMs?: number;
  /** Shown in the tooltip while holding (for irreversible actions: what is lost, and that it cannot be undone). Also the confirmation body. */
  hint?: string;
  /** Called with `shortPressHint` when released too early (e.g. show it in your toast). Throttled. */
  onShortPress?: (message: string) => void;
  /** Message for `onShortPress`. Default: "Press and hold for N seconds". */
  shortPressHint?: string;
  /** Title of the confirmation opened by a screen reader activation. */
  confirmTitle?: string;
  /** Confirm button label in that confirmation. Defaults to the children if a string, else "Confirm". */
  confirmLabel?: string;
  cancelLabel?: string;
  /** Appended to the accessible name. */
  holdSuffix?: string;
  /**
   * No glass background. Supply the look via `className` (a text-only "Delete", a small icon button in a row).
   * Fill bar, swell, input handling and accessibility are the same. Text colour is the caller's too.
   */
  bare?: boolean;
  /** Accessible name for icon-only buttons; the hold suffix is appended. */
  ariaLabel?: string;
  className?: string;
}) {
  const t = useText();
  const confirmTitle = confirmTitleProp ?? t.confirmTitle;
  const holdSuffix = holdSuffixProp ?? t.holdSuffix;
  const btn = useRef<HTMLButtonElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const tipBar = useRef<HTMLSpanElement>(null);
  const raf = useRef<number | null>(null);
  const startedAt = useRef<number | null>(null);
  const startPoint = useRef<{ x: number; y: number } | null>(null);
  /** Set while a hold path (pointer/key) is in progress; a click during it is ignored. */
  const viaHold = useRef(false);
  const [holding, setHolding] = useState(false);
  const [asking, setAsking] = useState(false);
  /** Where to show the tooltip (button box at press start, fixed to the viewport). */
  const [tipAt, setTipAt] = useState<{ x: number; y: number; below: boolean } | null>(null);
  const hintId = useId();
  const reduced = useReducedMotionConfig();
  usePressLens(btn, holding);

  const paint = (p: number) => {
    const q = Math.min(1, Math.max(0, p));
    if (bar.current) bar.current.style.width = `${q * 100}%`;
    if (tipBar.current) tipBar.current.style.width = `${q * 100}%`;
    if (btn.current) btn.current.style.scale = reduced ? "" : String(1 + HOLD_SWELL * q);
  };
  const stop = () => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    startedAt.current = null;
    startPoint.current = null;
    setHolding(false);
    setTipAt(null);
    paint(0);
  };
  // Stop if it becomes disabled mid-hold (disabled buttons may never get pointerup). Checked every frame.
  const disabledRef = useRef(disabled);
  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);
  const start = () => {
    if (disabled || startedAt.current !== null) return;
    viaHold.current = true;
    startedAt.current = performance.now();
    setHolding(true);
    const r = btn.current?.getBoundingClientRect();
    if (r && hint) {
      const x = Math.min(Math.max(r.left + r.width / 2, TIP_HALF + 12), window.innerWidth - TIP_HALF - 12);
      // Not enough room above (button near the top of the screen): show below.
      const below = r.top < TIP_ROOM + 16;
      setTipAt({ x, y: below ? r.bottom + 8 : r.top - 8, below });
    }
    const tick = (now: number) => {
      if (startedAt.current === null) return;
      if (disabledRef.current) {
        stop();
        return;
      }
      const p = (now - startedAt.current) / holdMs;
      paint(p);
      if (p >= 1) {
        stop();
        onConfirm();
        return;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };
  const lowerHoldFlag = () =>
    setTimeout(() => {
      viaHold.current = false;
    }, HOLD_FLAG_MS);
  /** Released. Keep the hold flag until the click that follows (same task), then lower it. */
  const endHold = () => {
    // A quick tap: tell the user a hold is needed. After a completed hold startedAt is null, so nothing fires.
    if (startedAt.current !== null && performance.now() - startedAt.current < TAP_MS && onShortPress) {
      const now = Date.now();
      if (now - lastHintAt > HINT_GAP_MS) {
        lastHintAt = now;
        onShortPress(shortPressHint ?? t.holdHint(holdMs / 1000));
      }
    }
    stop();
    lowerHoldFlag();
  };
  /** Cancelled (scrolling etc.). No hint. */
  const cancelHold = () => {
    stop();
    lowerHoldFlag();
  };
  useEffect(() => () => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
  }, []);
  // Cancel if the page scrolls while holding (the tooltip is fixed at the press position and would drift).
  useEffect(() => {
    if (!holding) return;
    const onScroll = () => cancelHold();
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", onScroll, { capture: true });
    // cancelHold only touches refs and setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holding]);

  const tone = variant === "danger" ? "text-[var(--glass-danger)]" : "text-fg";
  return (
    <>
      <button
        ref={btn}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel ? `${ariaLabel} ${holdSuffix}` : undefined}
        aria-describedby={hint ? hintId : undefined}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          startPoint.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture?.(e.pointerId);
          start();
        }}
        onPointerMove={(e) => {
          const s0 = startPoint.current;
          if (!s0) return;
          if (Math.hypot(e.clientX - s0.x, e.clientY - s0.y) >= MOVE_CANCEL_PX) cancelHold();
        }}
        onPointerUp={endHold}
        onPointerCancel={cancelHold}
        onLostPointerCapture={() => {
          if (startedAt.current !== null) cancelHold();
        }}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
            e.preventDefault();
            start();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault(); // keep Space keyup from producing a click
            endHold();
          }
        }}
        onClick={() => {
          // Clicks after a hold path are ignored. Anything else (screen reader activation) asks for confirmation.
          if (viaHold.current) {
            viaHold.current = false;
            return;
          }
          if (!disabled) setAsking(true);
        }}
        onBlur={stop}
        onContextMenu={(e) => e.preventDefault()}
        style={{ transition: holding ? "none" : "scale 0.3s cubic-bezier(0.2, 0.9, 0.2, 1)" }}
        className={`relative overflow-hidden select-none [touch-action:pan-y] [-webkit-touch-callout:none] disabled:opacity-40 ${
          bare ? "" : `glass-surface min-h-11 rounded-full px-5 text-body font-semibold ${tone}`
        } ${FOCUS_RING} ${className}`}
      >
        {children}
        {!ariaLabel && <span className="sr-only"> {holdSuffix}</span>}
        {/* Connect the warning as a description so it is announced before pressing (the tooltip is visual only). */}
        {hint && (
          <span id={hintId} className="sr-only">
            {hint}
          </span>
        )}
        {/* Fill bar. Never over the text. An fg bar is > 3:1 against the glass (UI component contrast). */}
        <span ref={bar} aria-hidden className="pointer-events-none absolute bottom-0 left-0 h-1 w-0 bg-fg" />
      </button>
      {/* Tooltip while holding (warning + fill), so even a small target shows progress not hidden by the finger. */}
      {tipAt &&
        createPortal(
          <div
            aria-hidden
            className={`glass-surface border border-tick pointer-events-none fixed z-[120] w-max max-w-[280px] -translate-x-1/2 overflow-hidden rounded-pop px-3 pb-3 pt-2 text-caption text-fg ${
              tipAt.below ? "" : "-translate-y-full"
            }`}
            style={{ left: tipAt.x, top: tipAt.y }}
          >
            {hint}
            <span aria-hidden className="absolute bottom-0 left-0 h-1 w-full bg-fill" />
            <span ref={tipBar} aria-hidden className="absolute bottom-0 left-0 h-1 w-0 bg-fg" />
          </div>,
          document.body,
        )}
      {asking && (
        <ConfirmSheet
          title={confirmTitle}
          message={hint}
          confirmLabel={confirmLabel ?? (typeof children === "string" ? children : t.confirm)}
          cancelLabel={cancelLabel}
          tone={variant === "danger" ? "danger" : "default"}
          onConfirm={() => {
            setAsking(false);
            onConfirm();
          }}
          onCancel={() => setAsking(false)}
        />
      )}
    </>
  );
}
