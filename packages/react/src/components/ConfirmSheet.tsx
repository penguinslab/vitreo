"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotionConfig } from "motion/react";
import { morphFromRect, pressedRect } from "../engine/motion";
import { useExitGhost } from "../providers/useExitGhost";
import { useText } from "../providers/text";

/**
 * Confirmation for destructive actions: **a centred glass alert** (short yes/no questions belong in the centre).
 *
 * **Portaled to `document.body`.** Callers often live inside sheets or panels that have `transform`, and a transformed
 * ancestor becomes the containing block for `position: fixed`: the alert would be trapped in the parent's box while the
 * scrim outside stays clickable, closing the parent mid-operation and losing where `error` would be shown.
 */
export interface ConfirmSheetProps {
  title: string;
  message?: string;
  /** Confirm button label (e.g. "Delete"). */
  confirmLabel: string;
  /** Label while busy (e.g. "Deleting..."). Defaults to confirmLabel. */
  busyLabel?: string;
  busy?: boolean;
  /**
   * Why the action failed. **The alert stays open** and shows it. Silently closing on a failed destructive action
   * leaves the user unsure whether it happened.
   */
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  /** z-index class. Default "z-[200]". */
  zClassName?: string;
  /**
   * Tone of the confirm button. Default `"danger"`. **Do not paint reversible actions (restore) red**; it dilutes the
   * danger signal. The default tone uses accent fill with dark text.
   */
  tone?: "danger" | "default";
  /**
   * Already confirmed by a long press (`HoldButton`). Calls `onConfirm` on open and only shows the alert **if it
   * fails** (reason and retry). On success the caller closes it and it is never seen.
   */
  confirmed?: boolean;
  /** Cancel button label. */
  cancelLabel?: string;
  /** Status line while busy. Default: `${busyLabel ?? confirmLabel}. This can't be closed until it finishes.` */
  busyNote?: string;
}

export function ConfirmSheet({
  title,
  message,
  confirmLabel,
  busyLabel,
  busy = false,
  error = null,
  onConfirm,
  onCancel,
  zClassName = "z-[200]",
  tone = "danger",
  confirmed = false,
  cancelLabel: cancelLabelProp,
  busyNote,
}: ConfirmSheetProps) {
  const t = useText();
  const cancelLabel = cancelLabelProp ?? t.cancel;
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  /**
   * Escape. **Keep listening while busy and swallow it** (do not unsubscribe).
   * Unsubscribing lets it reach a parent panel that closes itself on Esc, unmounting this alert and the place where
   * `error` would appear. Listen in the document **capture** phase so it runs before a parent's window bubble listener.
   */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (!busy) onCancel();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [busy, onCancel]);

  /**
   * Move focus into the alert on open and restore it on close. `aria-modal="true"` tells AT to hide everything
   * outside; leaving focus outside strands the user. (Focus is not trapped; the alert sets initial focus and has a name.)
   */
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    return () => prev?.focus?.();
  }, []);

  // MotionConfig does not stop opacity, so the entrance itself is switched off for reduced motion.
  const reduceMotion = useReducedMotionConfig();
  // Grow from what was pressed (e.g. a menu item "Delete"). Without one (keyboard), scale down from slightly larger.
  const [pressOrigin] = useState(() => pressedRect());
  useLayoutEffect(() => {
    const r = pressOrigin?.();
    if (r && dialogRef.current) morphFromRect(r, dialogRef.current, { radius: 28 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once on open
  }, []);
  // **No closing while busy.** If it closed, a later failure would have nowhere to show.
  const dismiss = busy ? undefined : onCancel;
  // Exit motion: cancelling shrinks back into the opener; if the opener is gone (deleted with its parent), dissolve in place.
  const ghostRef = useRef<HTMLDivElement>(null);
  useExitGhost(ghostRef, "alert");

  // Already confirmed by long press: run once on open.
  const ran = useRef(false);
  useEffect(() => {
    if (!confirmed || ran.current) return;
    ran.current = true;
    onConfirm();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once on open
  }, []);

  // When pre-confirmed, the alert appears only after a failure, and **stays until closed** (hiding it again on retry
  // would remove the pressed button and drop focus to body).
  const [revealed, setRevealed] = useState(false);
  if (confirmed && !revealed && error && !busy) setRevealed(true);
  const shown = !confirmed || revealed;
  // Move focus when it appears after a failure (it was not visible on open).
  useEffect(() => {
    if (confirmed && shown) dialogRef.current?.focus();
  }, [confirmed, shown]);

  if (typeof document === "undefined") return null;
  // Pre-confirmed and not failed yet: while busy, show a scrim and "...ing" to block the background (closing the
  // parent unseen would lose the failure message). Keyboard too: focus the scrim and keep Tab inside it.
  if (!shown) {
    return createPortal(
      <>
        <p role="status" aria-live="polite" className="sr-only">
          {busy ? (busyLabel ?? `${confirmLabel}…`) : ""}
        </p>
        {busy && (
          <div
            ref={(el) => el?.focus()}
            tabIndex={-1}
            className={`fixed inset-0 ${zClassName} flex items-center justify-center bg-scrim/25 outline-none`}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Tab" || e.key === "Enter" || e.key === " ") e.preventDefault();
            }}
          >
            <p aria-hidden className="glass-surface rounded-pop px-4 py-2.5 text-body text-fg">
              {busyLabel ?? `${confirmLabel}…`}
            </p>
          </div>
        )}
      </>,
      document.body,
    );
  }
  return createPortal(
    // The scrim fades in; the alert scales down from slightly larger (spring bounce 0.15, 0.25s).
    <motion.div
      ref={ghostRef}
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.16 }}
      className={`fixed inset-0 ${zClassName} flex items-center justify-center px-6 bg-scrim/25`}
      // React synthetic events bubble through portals to parents; do not trigger row clicks etc.
      onClick={(e) => {
        e.stopPropagation();
        dismiss?.();
      }}
    >
      <motion.div
        ref={dialogRef}
        data-exit-surface=""
        initial={reduceMotion || pressOrigin ? false : { opacity: 0, scale: 1.12 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: "spring", bounce: 0.15, visualDuration: 0.25 }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="ui-alert-box glass-surface w-full max-w-[300px] rounded-float overflow-hidden outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 pt-5 pb-1 text-center">
          <h2 id={titleId} className="text-body-lg font-bold mb-1">{title}</h2>
          {message && <p className="text-body text-fg leading-relaxed">{message}</p>}
          {/*
            Progress and failure are shown **outside the buttons** (buttons dim while busy).
            **Live regions are always mounted; only their text changes** (many screen readers ignore regions inserted
            together with their text). No `aria-busy` on an ancestor: it suppresses live announcements.
          */}
          <p role="status" aria-live="polite" className="text-body text-fg-2 mt-2 empty:hidden">
            {busy ? (busyNote ?? t.busyNote(busyLabel ?? confirmLabel)) : ""}
          </p>
          <p role="alert" className="text-body text-danger mt-2 empty:hidden">
            {!busy && error ? error : ""}
          </p>
        </div>
        <div className="flex flex-row-reverse gap-2 p-3 pt-3" aria-busy={busy}>
          {/*
            Not `disabled`: a button that becomes disabled when pressed drops focus to body, and after an error the
            user would have to Tab through the whole background to retry. `aria-disabled` + a click guard keeps focus.
          */}
          <button
            type="button"
            onClick={busy ? undefined : onConfirm}
            aria-disabled={busy}
            className={`ui-alert-b primary ${tone === "danger" ? "danger" : ""} ${busy ? "opacity-40" : ""}`}
          >
            {busy ? (busyLabel ?? confirmLabel) : confirmLabel}
          </button>
          {/* **Cancel is never dimmed** (it would drop to ~2.2:1). The status line says why it cannot be used. */}
          <button type="button" onClick={dismiss} aria-disabled={busy} className="ui-alert-b">
            {cancelLabel}
          </button>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
