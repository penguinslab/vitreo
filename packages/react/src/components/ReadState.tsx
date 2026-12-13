"use client";

import { useState, type ReactNode } from "react";
import { Button } from "./Button";
import { EmptyState } from "./EmptyState";
import { LoadGate, SkeletonRows } from "./Skeleton";
import { enText, useText, type VitreoText } from "../providers/text";

/**
 * Shared parts for the three read states (loading, failed, empty).
 *
 * - `ReadBlock`: replaces the whole body of a screen, card or list. Uses `LoadGate` for the ordering contract
 * - `ReadInline`: a single line inside a row or card (a count next to a heading). Stays at the small text size
 *
 * For a row inside a list surface (`ui-group`) use `GroupParts`.
 */

/** The ground the part sits on. Danger text and skeleton colours adapt, since the same red fails 4.5:1 on some grounds. */
export type ReadSurface = "page" | "card" | "glass" | "sheet";

/** Default failure sentence. */
export function readFailedMessage(noun: string, text: Pick<VitreoText, "readFailed"> = enText): string {
  // An empty noun is for rows whose label already says what it is.
  return text.readFailed(noun);
}

/** Busy state for a retry button (shows the press is in effect; failures stay in the caller's data layer). */
export function useRetry(onRetry: () => unknown) {
  const [busy, setBusy] = useState(false);
  const retry = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onRetry();
    } catch {
      // The caller's error state keeps the message on screen.
    } finally {
      setBusy(false);
    }
  };
  return { busy, retry: () => void retry() };
}

/**
 * Danger text per ground. page/card use danger or danger-on-tint; glass uses the glass danger; a sheet uses fg on a
 * red band (plain danger on the sheet surface fails contrast).
 */
const DANGER_TEXT: Record<ReadSurface, string> = {
  page: "text-danger",
  card: "text-danger-on-tint",
  glass: "text-[var(--glass-danger)]",
  sheet: "text-fg bg-danger/15 rounded-control-sm px-1.5",
};

/** Failure content (message, detail, retry). */
export function ReadFailure({
  message,
  detail,
  onRetry,
  surface = "page",
  retryLabel: retryLabelProp,
  retryingLabel: retryingLabelProp,
  className = "",
}: {
  message: string;
  detail?: string;
  /** Omit to hide the retry button (failures a retry cannot fix: missing, broken, signed out). */
  onRetry?: () => unknown;
  surface?: ReadSurface;
  retryLabel?: string;
  retryingLabel?: string;
  className?: string;
}) {
  const t = useText();
  const retryLabel = retryLabelProp ?? t.retry;
  const retryingLabel = retryingLabelProp ?? t.loadingEllipsis;
  const { busy, retry } = useRetry(onRetry ?? (() => {}));
  return (
    <div role="alert" className={className}>
      <p className={`text-caption ${DANGER_TEXT[surface]}`}>{message}</p>
      {detail && <p className="text-caption text-fg-2 mt-1">{detail}</p>}
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-2 min-h-11" disabled={busy} onClick={retry}>
          {busy ? retryingLabel : retryLabel}
        </Button>
      )}
    </div>
  );
}

export type ReadStatus = {
  /** Nothing in hand, fetching. */
  loading: boolean;
  /** Nothing in hand, fetch failed. */
  error: boolean;
  /** Loaded, and there are 0 items. Omit when there is no empty shape. */
  empty?: boolean;
  /** What is being read ("orders"). Used in the failure and empty sentences. */
  noun: string;
  /** Omit to hide the retry button. */
  onRetry?: () => unknown;
  /** Ground (default page). */
  surface?: ReadSurface;
};

/**
 * Replaces a body area. The surface (card) is the caller's. All three states render into the same box
 * (`className`; add `min-h-*` to keep heights equal) so the box does not come and go. The default skeleton is
 * about as tall as `EmptyState`.
 */
export function ReadBlock({
  loading,
  error,
  empty = false,
  noun,
  onRetry,
  surface = "page",
  detail,
  skeleton,
  emptyLabel,
  emptyIcon,
  emptyAction,
  className = "",
  children,
}: ReadStatus & {
  /** Extra line under the failure message. */
  detail?: string;
  /** A skeleton shaped like the content (reserves height so loading does not push things down). */
  skeleton?: ReactNode;
  /** Short empty label (not an explanation). */
  emptyLabel?: string;
  emptyIcon?: ReactNode;
  emptyAction?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const t = useText();
  return (
    <div className={className}>
      <LoadGate
        loading={loading}
        error={error}
        failed={<ReadFailure message={t.readFailed(noun)} detail={detail} onRetry={onRetry} surface={surface} />}
        skeleton={skeleton ?? <SkeletonRows count={3} rowClassName="h-14" onSurface={surface === "card"} />}
      >
        {empty ? <EmptyState label={emptyLabel ?? t.empty(noun)} icon={emptyIcon} action={emptyAction} /> : children}
      </LoadGate>
    </div>
  );
}

/**
 * A single added line. Text size follows the caller (`className`, default `text-caption`), and the retry is a
 * same-size target (its hit area grows to 44px via a pseudo element, without growing the line).
 */
export function ReadInline({
  loading,
  error,
  empty = false,
  noun,
  onRetry,
  surface = "page",
  emptyText,
  loadingText: loadingTextProp,
  loadingLabel: loadingLabelProp,
  retryLabel: retryLabelProp,
  className = "text-caption",
  children,
}: ReadStatus & {
  emptyText?: string;
  /** Loading text. For a number slot use "—" (screen readers still hear `loadingLabel`). */
  loadingText?: string;
  loadingLabel?: string;
  retryLabel?: string;
  className?: string;
  children: ReactNode;
}) {
  const t = useText();
  const loadingText = loadingTextProp ?? t.loadingEllipsis;
  const loadingLabel = loadingLabelProp ?? t.loading;
  const retryLabel = retryLabelProp ?? t.retry;
  const { busy, retry } = useRetry(onRetry ?? (() => {}));
  if (error) {
    return (
      <span role="alert" className={`inline-flex flex-wrap items-baseline gap-x-2 ${className}`}>
        <span className={DANGER_TEXT[surface]}>{t.readFailed(noun)}</span>
        {onRetry && (
          <Button
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={retry}
            className="relative py-0! text-[length:inherit]! after:absolute after:-inset-y-3 after:inset-x-0 after:content-['']"
          >
            {busy ? loadingText : retryLabel}
          </Button>
        )}
      </span>
    );
  }
  if (loading) {
    return (
      <span role="status" className={`text-fg-3 ${className}`}>
        {!/^[—\-…·・]+$/.test(loadingText) ? (
          loadingText
        ) : (
          <>
            <span aria-hidden>{loadingText}</span>
            <span className="sr-only">{loadingLabel}</span>
          </>
        )}
      </span>
    );
  }
  if (empty) return <span className={`text-fg-2 ${className}`}>{emptyText ?? t.empty(noun)}</span>;
  return <>{children}</>;
}

/**
 * A "nothing here" line at the surrounding text size, in fg-2 (fg-3 fails 3:1 on some grounds).
 * For a whole screen use `EmptyState`; inside a `ui-group` use `GroupNote`.
 */
export function EmptyNote({
  emptyText,
  hint,
  className = "text-caption",
}: {
  emptyText: string;
  /** The next step. Not an explanation. */
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <p className={`text-fg-2 ${className}`}>
      {emptyText}
      {hint && <> {hint}</>}
    </p>
  );
}
