"use client";

import { isValidElement, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { FOCUS_RING } from "../lib/focus-ring";
import { offscreenRow } from "../lib/offscreen";

/** One dense list row: leading (icon/check), body (title + meta) and trailing (time/badge). */
export interface ListRowProps {
  leading?: ReactNode;
  title: ReactNode;
  /** One line of secondary info under the title. */
  meta?: ReactNode;
  trailing?: ReactNode;
  onClick?: () => void;
  /**
   * Temporarily unpressable (e.g. while sending). Stays a focusable button with `aria-disabled`, so focus does not
   * drop to the body right after a press.
   */
  disabled?: boolean;
  /** Show a › on the right (rows that navigate elsewhere). */
  chevron?: boolean;
  /** The row currently open in a master-detail layout. Adds `aria-current` and a selection outline. */
  selected?: boolean;
  className?: string;
  /**
   * For long lists: skip rendering while offscreen (`content-visibility: auto`). The value is the row height in px.
   * Do not use for short lists (each row gets a visibility check).
   */
  offscreen?: number;
}

/**
 * Whether the trailing content is text only. Text is truncated at 40% of the row with an ellipsis; non-text content
 * (inputs, small charts) is not shrunk, since `overflow: hidden` would clip it and its focus ring.
 */
function isTextTrailing(node: ReactNode): boolean {
  if (typeof node === "string" || typeof node === "number") return true;
  if (!isValidElement<{ children?: ReactNode }>(node)) return false;
  const c = node.props.children;
  return typeof c === "string" || typeof c === "number";
}

export function ListRow({
  leading,
  title,
  meta,
  trailing,
  onClick,
  disabled = false,
  chevron = false,
  selected = false,
  className = "",
  offscreen,
}: ListRowProps) {
  const interactive = !!onClick;
  // The separator (drawn on the row's top edge by the parent `ui-rows` / `ui-group`) starts at the text column.
  // Leading widths vary, so measure where the text actually starts and pass it as `--row-inset`.
  const rowRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = rowRef.current;
    const text = textRef.current;
    if (!row || !text) return;
    const apply = () => row.style.setProperty("--row-inset", `${text.offsetLeft}px`);
    apply();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(apply);
    ro.observe(row);
    return () => ro.disconnect();
  }, []);
  const press = () => {
    if (!disabled) onClick?.();
  };

  // A `<div onClick>` is not keyboard reachable on its own (WCAG 2.1.1). It is not a `<button>` so rows can contain
  // other pressable elements (checks, badges).
  const keyboard = (e: KeyboardEvent<HTMLDivElement>) => {
    // Do not steal keys meant for buttons inside the row.
    if (e.target !== e.currentTarget) return;
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault(); // stop Space from scrolling
    press();
  };

  return (
    <div
      ref={rowRef}
      onClick={interactive ? press : undefined}
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-disabled={interactive && disabled ? true : undefined}
      aria-current={selected ? "true" : undefined}
      onKeyDown={interactive ? keyboard : undefined}
      style={offscreen ? offscreenRow(offscreen) : undefined}
      className={`flex items-center gap-3 min-h-[52px] px-4 py-1.5 ${
        interactive ? `${disabled ? "opacity-40 cursor-default" : "active:bg-fill cursor-pointer"} transition-colors ${FOCUS_RING}` : ""
      } ${selected ? "outline-2 outline-solid outline-selected -outline-offset-2" : ""} ${className}`}
    >
      {leading && <div className="shrink-0">{leading}</div>}
      <div ref={textRef} className="min-w-0 flex-1">
        <div className="truncate text-body text-fg">{title}</div>
        {meta && <div className="truncate text-footnote text-fg-2">{meta}</div>}
      </div>
      {/* Text-only trailing content is capped at 40% so a long note cannot push the title out. */}
      {trailing && (
        <div className={`${isTextTrailing(trailing) ? "min-w-0 max-w-[40%] truncate whitespace-nowrap" : "shrink-0"} text-footnote text-fg-2`}>
          {trailing}
        </div>
      )}
      {chevron && (
        <span aria-hidden className="shrink-0 -mr-1 text-body-lg text-fg-3">
          ›
        </span>
      )}
    </div>
  );
}
