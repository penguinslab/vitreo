"use client";

import { useRef, useState } from "react";
import { DatePicker, type DatePickerLabels } from "./DatePicker";
import { FOCUS_RING } from "../lib/focus-ring";
import { FIELD_BUTTON_CLASS } from "./Input";
import { useText } from "../providers/text";

/**
 * 2026-11-09 → a localized long date. Read as a wall-clock date (no timezone shift).
 * `short` omits the year when it is the current year (narrow fields).
 */
export function formatFieldDate(date: string, short = false, locale?: string): string {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return date;
  const thisYear = short && y === new Date().getFullYear();
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(thisYear ? {} : { year: "numeric" }),
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

/**
 * A field for one date. Pressing it opens the glass `DatePicker`. A replacement for the native `<input type="date">`.
 * Value is `YYYY-MM-DD`, or `""` for no date.
 *
 * Not for: browsing day by day (use `Stepper`) or times (keep the native `<input type="time">`).
 */
export function DateField({
  value,
  onChange,
  label,
  id,
  clearable,
  max,
  placeholder: placeholderProp,
  disabled,
  locale,
  formatDate,
  pickerLabels,
  className = "",
  buttonClassName,
}: {
  value: string;
  onChange: (value: string) => void;
  /** Accessible name (e.g. "Due"). */
  label: string;
  id?: string;
  /** Can be reset to no date (shows "No date" in the picker). */
  clearable?: boolean;
  max?: string;
  placeholder?: string;
  disabled?: boolean;
  locale?: string;
  /** Own date text instead of `Intl` (`short` = the narrow form shown in the field). Overrides `locale` for the field. */
  formatDate?: (date: string, short: boolean) => string;
  pickerLabels?: Partial<DatePickerLabels>;
  className?: string;
  buttonClassName?: string;
}) {
  const t = useText();
  const [open, setOpen] = useState(false);
  const placeholder = placeholderProp ?? t.chooseDate;
  const loc = locale ?? t.locale;
  // An explicit locale beats the dictionary's own formatter.
  const fmt = formatDate ?? (locale ? undefined : t.formatDate);
  const show = (date: string, short: boolean) => (fmt ? fmt(date, short) : formatFieldDate(date, short, loc));
  const btn = useRef<HTMLButtonElement>(null);
  return (
    <div className={`relative ${className}`}>
      {/* A field-shaped button (value left, icon right). Button variants are fills, not field shapes. */}
      <button
        ref={btn}
        type="button"
        id={id}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}: ${value ? show(value, false) : placeholder}`}
        onClick={() => setOpen((v) => !v)}
        className={`${buttonClassName ?? FIELD_BUTTON_CLASS} ${FOCUS_RING}`}
      >
        <span className={`min-w-0 flex-1 truncate font-data ${value ? "" : "text-fg-3"}`}>
          {value ? show(value, true) : placeholder}
        </span>
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className={`w-4 h-4 shrink-0 ${disabled ? "text-fg-3" : "text-fg-2"}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      </button>
      {open && (
        <DatePicker
          selected={value}
          onSelect={onChange}
          onClose={() => {
            setOpen(false);
            // Return focus to the field so keyboard users keep their place.
            btn.current?.focus();
          }}
          max={max}
          locale={loc}
          labels={pickerLabels}
          onClear={clearable && value ? () => onChange("") : undefined}
        />
      )}
    </div>
  );
}
