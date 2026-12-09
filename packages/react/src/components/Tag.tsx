"use client";

import type { ReactNode } from "react";

/** neutral: a normal tag. ai: marks AI-derived values. accent: tinted with the accent colour. */
export type TagTone = "neutral" | "ai" | "accent";

export interface TagProps {
  children: ReactNode;
  tone?: TagTone;
  className?: string;
}

// Never put same-hue text on its own tint: it fails contrast (e.g. aimark on a 15% aimark tint is ~3.9:1).
// `ai` uses the dedicated `-on-tint` token. `accent` keeps the text at fg and shows the colour only in the tint,
// which also avoids conveying meaning by hue alone (WCAG 1.4.1).
const TONE: Record<TagTone, string> = {
  neutral: "bg-fill text-fg-2",
  ai: "bg-aimark/15 text-aimark-on-tint",
  accent: "bg-accent/15 text-fg",
};

/** Classification chip. */
export function Tag({ children, tone = "neutral", className = "" }: TagProps) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-chip px-2.5 py-1 text-caption ${TONE[tone]} ${className}`}>
      {children}
    </span>
  );
}
