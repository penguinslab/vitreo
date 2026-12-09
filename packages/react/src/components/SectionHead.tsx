"use client";

import type { ReactNode } from "react";
import { Button } from "./Button";

/**
 * Section heading: a 17px bold title on the left, an optional action on the right.
 *
 * - Navigation in the corner uses `SectionLink` (accent text link). Non-navigation actions (change a goal, pick a
 *   source) use a secondary `Button` pill, so the shape tells "go somewhere" from "act here".
 * - The opaque surface below (`ui-group` / `Card`) is placed by the caller.
 */
export function SectionHead({
  title,
  id,
  icon,
  sub,
  action,
  as: Tag = "h2",
  className = "",
}: {
  title: ReactNode;
  /** Heading id (for `<section aria-labelledby>`). */
  id?: string;
  /** Icon left of the title. */
  icon?: ReactNode;
  /** Secondary text right of the title (fg-2). */
  sub?: ReactNode;
  /** Corner content (`SectionLink` or an action pill). */
  action?: ReactNode;
  as?: "h2" | "h3";
  /** Vertical margins (`mt-6 mb-1` etc.). Spacing between sections is the caller's choice. */
  className?: string;
}) {
  return (
    <div className={`flex min-h-11 items-center justify-between gap-3 px-1 ${className}`}>
      <Tag id={id} className="flex min-w-0 items-center gap-2 text-body-lg font-bold text-fg">
        {icon}
        <span className="truncate">{title}</span>
        {sub && <span className="shrink-0 text-footnote font-normal text-fg-2">{sub}</span>}
      </Tag>
      {action}
    </div>
  );
}

/** Navigation in a section corner ("See all ›"). Accent, 14px semibold, 44px hit area. */
export function SectionLink({ onClick, label, ariaLabel }: { onClick: () => void; label: ReactNode; ariaLabel?: string }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={onClick}
      aria-label={ariaLabel}
      className="min-h-11 shrink-0 rounded-full! px-3! text-footnote! font-semibold text-accent-text!"
    >
      {label} <span aria-hidden>›</span>
    </Button>
  );
}
