"use client";

import { MenuButton } from "./MenuButton";
import { FOCUS_RING } from "../lib/focus-ring";
import { FIELD_BUTTON_CLASS } from "./Input";
import { useText } from "../providers/text";

export type SelectOption<V extends string = string> = { value: V; label: string };

/**
 * Pick one of a fixed set of options. Pressing grows a glass menu out of the field (`MenuButton`).
 *
 * A replacement for the native `<select>`, whose look differs per OS and floats as a grey box inside glass.
 *
 * - `label` is the accessible name (the field text is the current value, not the name); read as "name: value".
 *   Put a visible label next to it yourself (`<label htmlFor={id}>` also opens it on click)
 * - If `value` is not among the options, `placeholder` is shown (the value is never rewritten)
 *
 * Not for: 2-4 options you want all visible (`Segmented`), on/off (`Toggle`), free text (`Input`).
 */
export function Select<V extends string = string>({
  value,
  options,
  onChange,
  id,
  label,
  placeholder: placeholderProp,
  disabled,
  describedBy,
  required,
  className = "",
  buttonClassName,
}: {
  /** id of the element describing the field (hint). */
  describedBy?: string;
  required?: boolean;
  value: V | "";
  options: readonly SelectOption<V>[];
  onChange: (value: V) => void;
  id?: string;
  /** Accessible name (e.g. "Status"). */
  label: string;
  placeholder?: string;
  disabled?: boolean;
  /** Outer wrapper (decides width). Full width by default. */
  className?: string;
  /** Replace the field look (small fields in dense lists). The focus ring is always kept. */
  buttonClassName?: string;
}) {
  const t = useText();
  const placeholder = placeholderProp ?? t.select;
  const current = options.find((o) => o.value === value);
  return (
    <MenuButton
      id={id}
      disabled={disabled}
      label={`${label}: ${current?.label ?? placeholder}`}
      nameFromLabel
      align="left"
      className={`w-full ${className}`}
      buttonAttrs={{ "aria-describedby": describedBy, "aria-required": required || undefined }}
      // The focus ring always comes from the component (even if the replacement look carries only outline-none).
      buttonClassName={`${buttonClassName ?? FIELD_BUTTON_CLASS} ${FOCUS_RING}`}
      items={options.map((o) => ({ label: o.label, on: o.value === value, onSelect: () => onChange(o.value) }))}
    >
      <span className={`min-w-0 flex-1 truncate ${current ? "" : "text-fg-3"}`}>{current?.label ?? placeholder}</span>
      <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" className={`shrink-0 ${disabled ? "text-fg-3" : "text-fg-2"}`}>
        <path d="m7 10 5 5 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </MenuButton>
  );
}
