"use client";

/**
 * Loading placeholders, plus a gate (`LoadGate`) that never confuses failed, loading and content.
 *
 * Placeholders wait in the same place and shape as the content, and the content fades in where they were. The gate
 * requires an `error` branch, so a failed read can never be rendered as an empty list.
 *
 * Reference: Bencho "Skeleton morph" (https://bencho.dev/blocks/skeleton-morph, MIT).
 */

import type { CSSProperties, ReactNode } from "react";
import { useText } from "../providers/text";

/** Pulse only when motion is allowed (static bars under reduced motion). */
const PULSE = "motion-safe:animate-pulse";

/** One placeholder row: a title bar and a caption bar. */
function Row({ className, onSurface }: { className: string; onSurface: boolean }) {
  // The ground colour is not overridable via rowClassName (same specificity would make the winner depend on CSS order).
  const ground = onSurface ? "bg-surface-elevated" : "bg-surface-raised";
  return (
    <div className={`flex flex-col justify-center gap-2 rounded-card ${ground} px-4 ${className}`}>
      <div className="h-3 w-3/5 rounded-full bg-fill-strong" />
      <div className="h-2.5 w-2/5 rounded-full bg-fill" />
    </div>
  );
}

/**
 * Placeholder list. Announces "Loading" once (not per row).
 * `onSurface`: use inside a card (`bg-surface-raised`), so rows get a lighter ground and stay visible.
 */
export function SkeletonRows({
  count = 6,
  rowClassName = "h-16",
  className = "flex flex-col gap-2",
  label: labelProp,
  onSurface = false,
}: {
  count?: number;
  rowClassName?: string;
  className?: string;
  label?: string;
  onSurface?: boolean;
}) {
  const t = useText();
  const label = labelProp ?? t.loading;
  return (
    // Live regions read text content, not aria-label, so announce via hidden text.
    <div role="status" className={`${PULSE} ${className}`}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: count }, (_, i) => (
        <Row key={i} className={rowClassName} onSurface={onSurface} />
      ))}
    </div>
  );
}

/** A placeholder that traces a known shape (chart, number, rows). Place bars with `SkeletonBar`. */
export function SkeletonShape({
  className = "",
  label: labelProp,
  silent = false,
  children,
}: {
  className?: string;
  label?: string;
  /** Leave the announcement to an outer box (e.g. a card with `aria-busy`). */
  silent?: boolean;
  children: ReactNode;
}) {
  const t = useText();
  const label = labelProp ?? t.loading;
  return (
    <div role={silent ? "presentation" : "status"} className={`${PULSE} ${className}`}>
      {!silent && <span className="sr-only">{label}</span>}
      {children}
    </div>
  );
}

/** One bar inside `SkeletonShape`. Size via `className` (use `style` only for fixed heights). */
export function SkeletonBar({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return <div aria-hidden className={`rounded-control-sm bg-fill ${className}`} style={style} />;
}

export type LoadGateProps = {
  /** Nothing in hand, fetching. */
  loading: boolean;
  /** Nothing in hand, fetch failed. Pass separately from "0 items". */
  error: boolean;
  /** What to show on failure (should offer a retry). */
  failed: ReactNode;
  skeleton?: ReactNode;
  /** Content once loaded (the caller renders the 0-item state here too). */
  children: ReactNode;
};

/**
 * Shows exactly one of failed → loading → content. **The order is the contract**: failure is checked before
 * "0 items", and before loading so a retry does not flicker between the failure and the skeleton.
 */
export function LoadGate({ loading, error, failed, skeleton, children }: LoadGateProps) {
  if (error) return <>{failed}</>;
  if (loading) return <>{skeleton ?? <SkeletonRows />}</>;
  return <div className="animate-fade-in">{children}</div>;
}
