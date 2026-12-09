"use client";
import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { FOCUS_RING } from "../lib/focus-ring";
import { SEL_PRESSED } from "../lib/selected";

/** Button: `variant` sets the hierarchy, `size` the density. Colours are semantic tokens. */
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "chip";
export type ButtonSize = "sm" | "md";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
  /** React 19: `ref` is a regular prop, forwarded to <button>. */
  ref?: Ref<HTMLButtonElement>;
}

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-info-strong text-on-fill hover:opacity-90",
  secondary: "bg-fill text-fg hover:bg-fill-strong",
  ghost: "bg-transparent text-fg-2 hover:bg-fill",
  danger: "bg-danger-strong text-on-fill hover:opacity-90",
  // Filter / toggle chip. **Selection is stated with `aria-pressed`** (same state for sight and assistive tech).
  // Selected = faint accent fill + accent ring + fg text (see lib/selected). A tint alone was ~1.29:1 and unreadable,
  // so the ring, not the fill, carries the state.
  chip: `bg-fill text-fg-2 hover:text-fg ${SEL_PRESSED} aria-pressed:hover:text-fg`,
};

/** Chips have a fixed pill shape; they ignore `size`. */
const CHIP_SHAPE = "text-caption px-3 py-1 rounded-full gap-1";

const SIZE: Record<ButtonSize, string> = {
  sm: "text-caption px-2.5 py-1.5 rounded-control-sm gap-1",
  md: "text-body px-4 py-2 rounded-control gap-1.5",
};

/**
 * The Button class list. Use it to make another pressable (e.g. `HoldButton` with `bare`) match Button,
 * instead of copying classes by hand.
 */
export function buttonClasses(variant: ButtonVariant = "secondary", size: ButtonSize = "md"): string {
  return `inline-flex items-center justify-center font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none ${FOCUS_RING} ${VARIANT[variant]} ${variant === "chip" ? CHIP_SHAPE : SIZE[size]}`;
}

export function Button({ variant = "secondary", size = "md", className = "", children, ...rest }: ButtonProps) {
  return (
    <button className={`${buttonClasses(variant, size)} ${className}`} {...rest}>
      {children}
    </button>
  );
}
