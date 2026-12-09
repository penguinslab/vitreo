"use client";

import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { morphFromRect, pressedRect } from "../engine/motion";
import { useDraggableSheet } from "./useDraggableSheet";
import { ConfirmSheet } from "./ConfirmSheet";
import Float from "../providers/Float";
import { useExitGhost } from "../providers/useExitGhost";

// Shared shell for modal overlays.
// - escClose defaults to false (opt in)
// - No body scroll lock
// - Panel look (background / radius / width) comes from className
//
// The sheet variant:
// - **Mobile (< 640px)**: a draggable bottom sheet (drag the grabber down or fling to close; `useDraggableSheet`).
//   Desktop (sm and up): a centred dialog
// - **Dirty guard**: once an input/change happens inside the sheet it counts as "touched", and every dismissal
//   (fling, backdrop click, Esc) first asks **"Discard changes?"** (ConfirmSheet). Forms do not need their own logic.
export type ModalVariant = "center" | "sheet" | "fullscreen";

/**
 * Dialog attributes for the wrapper. When passed, the wrapper gets `role="dialog"`, `aria-modal="true"` and a name.
 * **A name (label or labelledBy) is required by the type**: `aria-modal` tells AT to hide everything else, and a
 * nameless dialog is announced as nothing in particular.
 * **Modal does not move initial focus** (callers move it to their input or button).
 */
export type ModalDialog = { label: string; labelledBy?: never } | { labelledBy: string; label?: never };

/** data-* attributes for the wrapper (e.g. analytics hooks). */
export type ModalDataAttributes = Record<`data-${string}`, string>;

/** Text of the "discard changes?" confirmation. */
export type DiscardCopy = { title: string; message: string; confirm: string; cancel: string };
const DEFAULT_DISCARD: DiscardCopy = {
  title: "Discard changes?",
  message: "Anything you haven't saved will be lost.",
  confirm: "Discard",
  cancel: "Keep editing",
};

function dialogAttrs(dialog: ModalDialog | undefined) {
  if (!dialog) return {};
  return {
    role: "dialog",
    "aria-modal": "true" as const,
    "aria-label": dialog.label,
    "aria-labelledby": dialog.labelledBy,
  };
}

const MOBILE_QUERY = "(max-width: 639px)";
/** For `sheetBreakpoint="md"`: sheets whose content switches to a desktop layout at `md:`. */
const MOBILE_QUERY_MD = "(max-width: 767px)";

// Vertical placement of the sheet. Tailwind scans class names statically, so keep full names in a table.
const SHEET_ALIGN = {
  sm: { center: "items-end sm:items-center", top: "items-end sm:items-start" },
  md: { center: "items-end md:items-center", top: "items-end md:items-start" },
} as const;

export interface ModalProps {
  onClose: () => void;
  /**
   * center     ... centred modal (with backdrop)
   * sheet      ... draggable bottom sheet on mobile, centred from sm up (with backdrop)
   * fullscreen ... full screen (no backdrop; header and close button are the caller's children)
   */
  variant?: ModalVariant;
  /** Close on backdrop click (center / sheet only). Default true. */
  backdropClose?: boolean;
  /** Close on Escape. Default false. */
  escClose?: boolean;
  /** z-index class. Default "z-50". */
  zClassName?: string;
  /** Extra classes for the backdrop layer (padding, scrim strength, ...). */
  overlayClassName?: string;
  /**
   * Vertical placement for center (flex `items-*`). Default "items-center".
   * **Do not add `items-*` to overlayClassName to override it**: utilities on the same tier win by CSS output order,
   * not class order. The sheet variant ignores this.
   */
  alignClassName?: string;
  /** Sheet placement from sm up. "top" for tall forms. */
  sheetAlign?: "center" | "top";
  /** Width where the sheet switches from a mobile sheet to the desktop dialog. Default "sm" (640px). */
  sheetBreakpoint?: "sm" | "md";
  /** Panel classes (width, height, padding; the sheet variant adds the glass surface itself). */
  className?: string;
  /** Dialog attributes for the wrapper. Optional. */
  dialog?: ModalDialog;
  /** data-* attributes for the wrapper. */
  dataAttributes?: ModalDataAttributes;
  /**
   * Ask "Discard changes?" for the sheet (default true). **Use false for confirmation screens without inputs**:
   * pressing a button marks it touched and the question would appear for no reason.
   */
  dirtyGuard?: boolean;
  /** Text of the discard confirmation. */
  discardCopy?: Partial<DiscardCopy>;
  /**
   * Grow from what was just pressed and shrink back into it on close (default true).
   * Pass false when the caller animates the entrance itself.
   */
  morphFromPress?: boolean;
  children: ReactNode;
}

/** Surface for mid-height sheets and centred dialogs (glass + floating corner radius). The sheet variant applies it
 *  itself; center-variant callers that want a glass panel add it to className. */
export const SHEET_SURFACE = "glass-surface rounded-float";

export function Modal({
  onClose,
  variant = "center",
  backdropClose = true,
  escClose = false,
  zClassName = "z-50",
  overlayClassName = "",
  alignClassName = "items-center",
  sheetAlign = "center",
  sheetBreakpoint = "sm",
  className = "",
  dialog,
  dataAttributes,
  dirtyGuard = true,
  discardCopy,
  morphFromPress = true,
  children,
}: ModalProps) {
  const isSheet = variant === "sheet";
  const copy = { ...DEFAULT_DISCARD, ...discardCopy };
  // The sheet surface is owned by Modal: glass + floating radius, floating 8px from the edges on mobile.
  // className only decides width, height and padding.
  const panelClassName = isSheet ? `${SHEET_SURFACE} ${className}` : className;
  // Rect of what was just pressed (captured on open; also where it shrinks back). Fullscreen does not morph.
  const [pressOrigin] = useState(() => (morphFromPress && variant !== "fullscreen" ? pressedRect() : null));
  /** The growing panel (with the caller's className) and the overlay (background in center mode). */
  const panelRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef(false);
  /** Wrapper cloned for the exit motion (differs per layout; read at unmount). */
  const ghostRef = useRef<HTMLDivElement>(null);
  useExitGhost(ghostRef, "surface");

  // Mobile check (lazy init so the first render is right). Follows rotation etc.
  const mobileQuery = sheetBreakpoint === "md" ? MOBILE_QUERY_MD : MOBILE_QUERY;
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia(mobileQuery).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(mobileQuery);
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [mobileQuery]);

  // Whether the sheet's children received input (triggers the dirty guard).
  const [touched, setTouched] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const guardActive = isSheet && dirtyGuard && touched;

  const mobileSheet = isSheet && isMobile;
  const { sheetRef, scrimRef, open, snapOpen, dragHandlers } = useDraggableSheet({
    onClose,
    canDismiss: () => {
      // Fling to close: if touched, confirm first (spring back instead of closing).
      if (guardActive) {
        setConfirmDiscard(true);
        return false;
      }
      return true;
    },
  });

  // Mobile sheet: spring in after mount; grow from the pressed element if there is one.
  useEffect(() => {
    if (!mobileSheet) return;
    const raf = requestAnimationFrame(() => {
      const r = pressOrigin?.();
      const panel = panelRef.current;
      if (r && panel) {
        snapOpen();
        if (morphFromRect(r, panel, { radius: radiusOf(panel) })) {
          scrimRef.current?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
          // The grabber is outside the growing panel; reveal it with the same timing as the content.
          sheetRef.current?.firstElementChild?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 80, delay: 110, fill: "backwards" });
          return;
        }
      }
      open();
    });
    return () => cancelAnimationFrame(raf);
  }, [mobileSheet, open, snapOpen, scrimRef, sheetRef, pressOrigin]);

  // Centred panel: grow from the pressed element (start before paint so the final size never flashes).
  useLayoutEffect(() => {
    if (mobileSheet || variant === "fullscreen") return;
    const r = pressOrigin?.();
    const panel = panelRef.current;
    if (!r || !panel) return;
    if (morphFromRect(r, panel, { radius: radiusOf(panel) })) {
      overlayRef.current?.animate?.([{ backgroundColor: "transparent" }, {}], { duration: 200 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once on open
  }, []);

  // Close for real. Unmount right away; the clone plays the exit (shrink back into the opener).
  // A mobile sheet flung downward slides away itself (useDraggableSheet); it is off-screen, so the clone does nothing.
  const doClose = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    onClose();
  };
  const doCloseRef = useRef(doClose);
  useLayoutEffect(() => {
    doCloseRef.current = doClose;
  });
  // A dismissal request (backdrop etc.): confirm if touched, else close.
  const requestClose = () => {
    if (guardActive) setConfirmDiscard(true);
    else doClose();
  };

  // Escape (only with escClose).
  useEffect(() => {
    if (!escClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Esc during IME composition cancels the composition; do not close.
      if (e.isComposing || e.keyCode === 229) return;
      // While the discard confirmation is shown, Esc cancels the confirmation (never closes by accident).
      if (confirmDiscard) {
        setConfirmDiscard(false);
        return;
      }
      if (guardActive) setConfirmDiscard(true);
      else doCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [escClose, guardActive, mobileSheet, onClose, confirmDiscard]);

  const markTouched = () => setTouched(true);
  // Button-driven forms (choice buttons) do not fire input/change; count clicks on controls as touched too.
  // Save / cancel / close bypass the guard, so over-marking is safe.
  const markInteract = (e: ReactMouseEvent) => {
    if ((e.target as HTMLElement).closest?.("button, a, label, summary, [role='button']")) {
      setTouched(true);
    }
  };
  const confirmEl = confirmDiscard ? (
    <ConfirmSheet
      title={copy.title}
      message={copy.message}
      confirmLabel={copy.confirm}
      cancelLabel={copy.cancel}
      onConfirm={() => {
        setConfirmDiscard(false);
        doClose();
      }}
      onCancel={() => setConfirmDiscard(false)}
      zClassName="z-[210]"
    />
  ) : null;

  if (variant === "fullscreen") {
    return (
      <Float>
        <div ref={ghostRef} className={`fixed inset-0 ${zClassName} flex flex-col ${className}`} {...dialogAttrs(dialog)} {...dataAttributes}>
          {children}
        </div>
      </Float>
    );
  }

  // ── Mobile: draggable bottom sheet ──────────────────────────────────
  if (mobileSheet) {
    return (
      <Float>
        <>
          <div
            ref={ghostRef}
            className={`fixed inset-0 ${zClassName}`}
            role="dialog"
            aria-modal="true"
            aria-label={dialog?.label}
            aria-labelledby={dialog?.labelledBy}
            {...dataAttributes}
          >
            <div
              ref={scrimRef}
              data-exit-scrim=""
              onClick={backdropClose ? requestClose : undefined}
              className="absolute inset-0 bg-scrim/50"
              style={{ opacity: 0 }}
              aria-hidden
            />
            <div
              ref={sheetRef}
              data-exit-surface="sheet"
              className="absolute inset-x-2 bottom-0 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex flex-col items-center will-change-transform"
              style={{ transform: "translateY(var(--sy, 100%))" }}
            >
              {/* Grabber (drag down / fling to close). Kept outside the panel so it does not fight the panel's
                  overflow/padding, and overlaid inside the floating panel's top edge. Only the central 96px is
                  grabbable (full width would cover header buttons). */}
              <div
                className="absolute top-0 left-1/2 z-10 w-24 -translate-x-1/2 flex justify-center pt-1.5 pb-2 cursor-grab active:cursor-grabbing"
                style={{ touchAction: "none" }}
                {...dragHandlers}
              >
                <div className="h-1 w-9 rounded-full bg-wash/40" aria-hidden />
              </div>
              <div ref={panelRef} className={panelClassName} onInputCapture={markTouched} onChangeCapture={markTouched} onClickCapture={markInteract}>
                {children}
              </div>
            </div>
          </div>
          {confirmEl}
        </>
      </Float>
    );
  }

  // ── Desktop sheet and center: centred (a touched sheet confirms on backdrop click) ──
  const align = isSheet ? SHEET_ALIGN[sheetBreakpoint][sheetAlign] : alignClassName;
  return (
    <Float>
      <>
        <div
          ref={(el) => {
            overlayRef.current = el;
            ghostRef.current = el;
          }}
          className={`fixed inset-0 ${zClassName} flex ${align} justify-center ${overlayClassName}`}
          onClick={backdropClose ? (isSheet ? requestClose : doClose) : undefined}
          {...dialogAttrs(dialog)}
          {...dataAttributes}
        >
          <div
            ref={panelRef}
            data-exit-surface=""
            className={panelClassName}
            onClick={(e) => e.stopPropagation()}
            onInputCapture={isSheet ? markTouched : undefined}
            onChangeCapture={isSheet ? markTouched : undefined}
            onClickCapture={isSheet ? markInteract : undefined}
          >
            {children}
          </div>
        </div>
        {isSheet ? confirmEl : null}
      </>
    </Float>
  );
}

/** Panel corners (where growing ends and shrinking starts), read from the caller's className. */
function radiusOf(el: HTMLElement): [number, number, number, number] {
  const cs = getComputedStyle(el);
  const px = (v: string) => parseFloat(v) || 0;
  // Read all four so corners never jump while growing, whatever shape the panel has.
  return [px(cs.borderTopLeftRadius), px(cs.borderTopRightRadius), px(cs.borderBottomRightRadius), px(cs.borderBottomLeftRadius)];
}
