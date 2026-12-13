"use client";

import { useState, type ReactNode } from "react";
import { Button } from "./Button";
import { useText } from "../providers/text";

/**
 * Non-pressable rows for inside a list surface (`ui-group`): empty, loading and failed.
 *
 * - Same 52px height as `ListRow`, 15px text
 * - Empty notes are short labels, not sentences (put explanations outside the surface)
 * - Failure is a row inside the surface with a retry button. Never show a failure as "0 items"
 */

/** An empty/note row inside a list (fg-2). Pass `role` only when needed. */
export function GroupNote({ children, role }: { children: ReactNode; role?: "status" | "alert" }) {
  return (
    <div role={role} className="flex min-h-[52px] items-center px-4 py-2 text-body text-fg-2">
      {children}
    </div>
  );
}

/** One placeholder row (two text bars). */
function SkeletonLine() {
  return (
    <>
      <div aria-hidden className="h-3 w-3/5 rounded-full bg-fill-strong" />
      <div aria-hidden className="h-2.5 w-2/5 rounded-full bg-fill" />
    </>
  );
}

/** Placeholder rows to put inside a `ui-group` (part of the list is loading). Announced once (by the first row). */
export function GroupSkeletonRows({ count = 2, label: labelProp }: { count?: number; label?: string }) {
  const t = useText();
  const label = labelProp ?? t.loading;
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} role={i === 0 ? "status" : undefined} className="flex min-h-[52px] flex-col justify-center gap-2 px-4">
          {i === 0 && <span className="sr-only">{label}</span>}
          <SkeletonLine />
        </div>
      ))}
    </>
  );
}

/** A whole `ui-group` of placeholder rows (the entire list is loading). Announced once via `role="status"`. */
export function GroupSkeleton({ count = 3, label: labelProp }: { count?: number; label?: string }) {
  const t = useText();
  const label = labelProp ?? t.loading;
  return (
    // Only rows directly under `ui-group` (its children are position: relative, so sr-only text would take a line).
    <div role="status">
      <span className="sr-only">{label}</span>
      <div className="ui-group">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="flex min-h-[52px] flex-col justify-center gap-2 px-4">
            <SkeletonLine />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * The "could not load" row. Announced with `role="alert"`, always with a retry button (disabled and relabelled while
 * retrying). Put it inside a `ui-group`; for a whole failed surface wrap it: `<div className="ui-group"><GroupFailed/></div>`.
 */
export function GroupFailed({
  what,
  onRetry,
  message,
  retryLabel: retryLabelProp,
  retryingLabel: retryingLabelProp,
}: {
  /** What failed to load ("tasks"). Used by the default message. */
  what: string;
  onRetry: () => unknown;
  /** Overrides the default "Couldn't load {what}". */
  message?: string;
  retryLabel?: string;
  retryingLabel?: string;
}) {
  const t = useText();
  const retryLabel = retryLabelProp ?? t.retry;
  const retryingLabel = retryingLabelProp ?? t.loadingEllipsis;
  const [busy, setBusy] = useState(false);
  const retry = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onRetry();
    } catch {
      // The caller's data layer surfaces the error (this row stays).
    } finally {
      setBusy(false);
    }
  };
  return (
    <div role="alert" className="flex min-h-[52px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2">
      <span className="min-w-0 flex-1 text-body text-danger-on-tint">{message ?? t.groupFailed(what)}</span>
      <Button variant="secondary" size="sm" disabled={busy} onClick={() => void retry()} className="min-h-11 shrink-0 rounded-full! px-4!">
        {busy ? retryingLabel : retryLabel}
      </Button>
    </div>
  );
}
