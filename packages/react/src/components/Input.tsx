"use client";
import type { InputHTMLAttributes } from "react";
import { FOCUS_RING } from "../lib/focus-ring";

// Input. For IME (Japanese, Chinese, ...) Enter handlers, callers must check `isComposing`.
// **Only write `outline-none` together with a replacement ring** (`FOCUS_RING`): a bare `outline-none` silently
// cancels the ring in Tailwind v4.
/** Input look. Use it for <textarea> / <select> that should match (do not copy the class list). */
export const INPUT_CLASS = `w-full rounded-control bg-surface-raised border border-separator px-3 py-2 text-body text-fg placeholder:text-fg-3 outline-none transition-colors ${FOCUS_RING}`;

/** Look of fields that open something (`Select`, `DateField`): value on the left, an indicator on the right. Derived from INPUT_CLASS. */
export const FIELD_BUTTON_CLASS = `${INPUT_CLASS} min-w-0 flex items-center justify-between gap-2 text-left disabled:opacity-50 disabled:cursor-not-allowed`;

export function Input({ className = "", ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${INPUT_CLASS} ${className}`} {...rest} />;
}
