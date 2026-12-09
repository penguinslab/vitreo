"use client";

import { useLayoutEffect, useState, type RefObject } from "react";
import { playExit, type ExitOptions } from "../engine/exit-motion";
import { pressedElement } from "../engine/motion";

/** Serial of the last surface opened per kind (if one of the same kind opens at the same moment, skip the exit motion). */
let serial = 0;
const lastMount = new Map<string, { serial: number; at: number }>();

/**
 * When a surface unmounts, animate a clone of it out (`engine/exit-motion`). Used by sheets, modals and alerts.
 *
 * - `rootRef` is the outer wrapper. Mark the moving surface with `data-exit-surface` (`"sheet"` for bottom sheets)
 *   and the backdrop with `data-exit-scrim`
 * - Lands on the button that opened it (or `origin`, e.g. a named morph origin)
 * - If a surface of the same `kind` opens in the same instant (sheet replaced by another sheet), no exit motion.
 *   Closing a stacked surface (an alert over a sheet) still animates the one below
 */
export function useExitGhost(rootRef: RefObject<HTMLElement | null>, kind: ExitOptions["kind"], opts: { origin?: () => Element | null } = {}): void {
  // Remember the opener at render time (it cannot be read later).
  const [opener] = useState(() => pressedElement());
  const origin = opts.origin;
  useLayoutEffect(() => {
    const mine = ++serial;
    lastMount.set(kind, { serial: mine, at: performance.now() });
    return () => {
      // Right before unmount (ref still attached). Read the wrapper at that moment (it can change across breakpoints).
      // eslint-disable-next-line react-hooks/exhaustive-deps
      const node = rootRef.current;
      if (!node) return;
      playExit(node, {
        kind,
        origin: () => origin?.() ?? opener,
        skip: () => {
          const m = lastMount.get(kind);
          return !!m && m.serial > mine && performance.now() - m.at < 200;
        },
      });
    };
    // Once per open (animate once on unmount).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
