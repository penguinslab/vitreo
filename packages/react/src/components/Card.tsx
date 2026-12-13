"use client";

import type { HTMLAttributes, ReactNode } from "react";

/** raised: a normal card. overlay: one level up (a card inside a sheet). */
export type CardElevation = "raised" | "overlay";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  elevation?: CardElevation;
  /** Pressable card (adds hover/active feedback). */
  interactive?: boolean;
  children: ReactNode;
}

const BG: Record<CardElevation, string> = {
  raised: "bg-surface-raised",
  overlay: "bg-surface-overlay",
};

/** Surface container. The material (shadow vs. border) lives in one utility, `card-material`, so it can be swapped globally. */
export function Card({ elevation = "raised", interactive = false, className = "", children, ...rest }: CardProps) {
  return (
    <div
      className={`rounded-card card-material ${BG[elevation]} ${
        interactive
          ? "cursor-pointer transition-[background,box-shadow] duration-base ease-standard hover:bg-surface-elevated hover:card-material-hover"
          : ""
      } ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
