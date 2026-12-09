"use client";

import type { ReactNode } from "react";

/** overdue / broken use danger; off_track / stale use warning. */
export type AlertKind = "overdue" | "off_track" | "stale" | "broken";

export interface AlertProps {
  kind: AlertKind;
  message: string;
  action?: ReactNode;
  className?: string;
}

const TONE: Record<AlertKind, { color: string; icon: string }> = {
  overdue: { color: "text-danger", icon: "⚠" },
  broken: { color: "text-danger", icon: "⚠" },
  off_track: { color: "text-warning", icon: "△" },
  stale: { color: "text-warning", icon: "△" },
};

/**
 * An inline anomaly notice. Meant for real anomalies only (overdue, drifting off target, data gone stale, something
 * broken), not for normal progress.
 */
export function Alert({ kind, message, action, className = "" }: AlertProps) {
  const { color, icon } = TONE[kind];
  return (
    <div role="alert" className={`flex items-center gap-2.5 rounded-control border border-separator-weak bg-surface-raised px-3.5 py-2.5 ${className}`}>
      <span className={`text-body ${color}`} aria-hidden>
        {icon}
      </span>
      <span className={`flex-1 text-body ${color}`}>{message}</span>
      {action}
    </div>
  );
}
