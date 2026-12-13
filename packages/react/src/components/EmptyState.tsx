"use client";

import type { ReactNode } from "react";

export interface EmptyStateProps {
  /** One emoji or icon. */
  icon?: ReactNode;
  /** A short label, not an explanation. */
  label: string;
  /** At most one call to action. */
  action?: ReactNode;
  className?: string;
}

/** Empty state: one symbol, one short label, optionally one action. */
export function EmptyState({ icon, label, action, className = "" }: EmptyStateProps) {
  return (
    <div className={`flex flex-col items-center justify-center h-48 gap-2 ${className}`}>
      {icon && <div className="text-hero">{icon}</div>}
      {/* fg-2, not fg-3: this is the only text and must pass 4.5:1. */}
      <p className="text-body text-fg-2">{label}</p>
      {action}
    </div>
  );
}
