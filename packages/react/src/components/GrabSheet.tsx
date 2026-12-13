"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useDraggableSheet } from "./useDraggableSheet";
import { useExitGhost } from "../providers/useExitGhost";
import { morph, morphFromRect, morphOrigin, pressedRect, returnFocusToOrigin } from "../engine/motion";
import Float from "../providers/Float";

/**
 * A draggable bottom sheet, mounted conditionally: `{open && <GrabSheet .../>}`.
 * Mount = shown (springs in). Closing unmounts; the exit motion is played by a clone (shrinks back into the opener).
 *
 * `children` is a render prop receiving `close`, so in-sheet "Done" / "Save" buttons close the same way as
 * drag / scrim / Esc.
 *
 * Only the top handle (and title) is draggable (`touch-action: none`). Body scrolling belongs to the children
 * (`overflow-y-auto`), so dragging and scrolling never compete.
 */
export function GrabSheet({
  onClose,
  children,
  label,
  title,
  maxWidthClass = "max-w-xl",
  zIndex = 50,
  morphFrom,
}: {
  onClose: () => void;
  children: (close: () => void) => ReactNode;
  /**
   * Accessible name. **Effectively required** when claiming `aria-modal="true"` (kept optional for convenience):
   * without a name and initial focus, assistive tech sees nothing.
   */
  label?: string;
  /** Heading shown under the grab bar (draggable too). A string also becomes the accessible name when `label` is absent. */
  title?: ReactNode;
  maxWidthClass?: string;
  zIndex?: number;
  /**
   * Grow from a named button (registered with `registerMorphOrigin`). Dragging down still slides it away.
   * Without an origin, or with reduced motion, it springs up from the bottom.
   */
  morphFrom?: string;
}) {
  const { sheetRef, scrimRef, open, snapOpen, dragHandlers } = useDraggableSheet({ onClose });
  const dialogRef = useRef<HTMLDivElement>(null);
  // Where focus was before opening (restored on close). Captured at render time: a child's autoFocus runs before
  // this component's effect, and reading it in an effect would mistake the child's input for the return target.
  // Without a named origin, grow from what was just pressed.
  const [pressOrigin] = useState(() => (morphFrom ? null : pressedRect()));
  const returnFocusRef = useRef<HTMLElement | null>(typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null));

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const el = sheetRef.current;
      if (morphFrom && el) {
        snapOpen();
        if (morph(morphFrom, el)) {
          scrimRef.current?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
          // Hide the origin button while morphed (do not stack two pressables). Restored on close (effect below).
          morphOrigin(morphFrom)?.style.setProperty("visibility", "hidden");
          return;
        }
      }
      const r = pressOrigin?.();
      if (r && el) {
        snapOpen();
        if (morphFromRect(r, el)) {
          scrimRef.current?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
          return;
        }
      }
      open();
    });
    return () => cancelAnimationFrame(raf);
  }, [open, snapOpen, morphFrom, pressOrigin, sheetRef, scrimRef]);

  // Closing via button / backdrop / Esc: unmount right away; the clone plays the exit.
  const dismiss = onClose;
  useExitGhost(dialogRef, "surface", { origin: morphFrom ? () => morphOrigin(morphFrom) : undefined });

  // Move focus into the sheet on open, restore on close. Do not steal focus from a child that autoFocused an input.
  useEffect(() => {
    const prev = returnFocusRef.current;
    if (!dialogRef.current?.contains(document.activeElement)) dialogRef.current?.focus();
    return () => {
      // Unhide the origin. If focus was lost (fell to body), return it to the origin button.
      if (morphFrom) morphOrigin(morphFrom)?.style.removeProperty("visibility");
      if (prev && prev !== document.body && prev.isConnected) prev.focus?.();
      else returnFocusToOrigin(morphFrom);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- capture the opener once
  }, []);

  useEffect(() => {
    // Capture first, so one Esc does not also close a modal underneath.
    const onKey = (e: KeyboardEvent) => {
      // Esc during IME composition cancels the composition; do not close (the half-typed word would be lost).
      if (e.key !== "Escape" || e.isComposing || e.keyCode === 229) return;
      // Leave Esc to a menu or date picker opened inside the sheet.
      if ((e.target as Element | null)?.closest?.('[role="menu"], [data-date-picker]')) return;
      e.stopPropagation();
      dismiss();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [dismiss]);

  return (
    <Float>
      <div
        ref={dialogRef}
        className="fixed inset-0 outline-none"
        style={{ zIndex }}
        role="dialog"
        aria-modal="true"
        aria-label={label ?? (typeof title === "string" ? title : undefined)}
        tabIndex={-1}
      >
        <div
          ref={scrimRef}
          data-exit-scrim=""
          onClick={dismiss}
          className="absolute inset-0 bg-scrim/60"
          style={{ opacity: 0 }}
          aria-hidden
        />
        <div
          ref={sheetRef}
          data-exit-surface="sheet"
          className={`absolute inset-x-2 bottom-2 mx-auto ${maxWidthClass} max-h-[88dvh] rounded-float glass-surface flex flex-col will-change-transform`}
          style={{ transform: "translateY(var(--sy, 100%))" }}
        >
          <div
            className="flex-none flex justify-center pt-2.5 pb-1 cursor-grab active:cursor-grabbing"
            style={{ touchAction: "none" }}
            {...dragHandlers}
          >
            <div className="h-1 w-9 rounded-chip bg-fill-strong" aria-hidden />
          </div>
          {title != null && (
            <div className="flex-none px-5 pt-1.5 pb-1 text-center text-body font-semibold text-fg" style={{ touchAction: "none" }} {...dragHandlers}>
              {title}
            </div>
          )}
          {children(dismiss)}
        </div>
      </div>
    </Float>
  );
}
