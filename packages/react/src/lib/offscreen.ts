import type { CSSProperties } from "react";

/**
 * Skip rendering off-screen rows (`content-visibility: auto`). Put it on **each row** of a long list.
 *
 * Why: the refraction stage (`GlassStage`, HTML-in-Canvas) re-renders the whole content into a texture whenever it
 * changes, and the cost of one upload grows **with the number of rendered rows**. Lists that keep growing as you
 * scroll get slower and slower without this (measured: 1800 rows, 100ms per frame, 55ms with this).
 *
 * - `rowPx` is a placeholder height close to the real row. `auto` remembers each row's real size, so scroll does not jump
 * - Attach it to the direct children of the list (`ui-group`). Separators are the row's `::before`, inside its box
 */
export function offscreenRow(rowPx: number): CSSProperties {
  return { contentVisibility: "auto", containIntrinsicSize: `auto ${rowPx}px` };
}
