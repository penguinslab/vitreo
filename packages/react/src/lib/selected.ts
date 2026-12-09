/**
 * The look of a selected chip, tile or row. **The only place selection styling is written.**
 *
 * Do not show selection with a solid black/white fill. Use a faint accent fill (`bg-accent-tint`) + an inset 1.5px
 * accent ring + bold `fg` text. The text stays `fg` (accent text drops below 4.5:1 on overlay surfaces).
 *
 * The ring is `ring-[1.5px] ring-inset ring-accent-text`. A ring lives in `--tw-ring-shadow`, so it does not wipe
 * an element's own `shadow-*`.
 *
 * Measured (WCAG 1.4.11 asks about ring vs inner fill; alpha composited; fill = accent 14% light / 10% dark):
 * - light: card #FFF 5.05:1 / sidebar #F6F6F9 4.71:1 / ground #F2F2F7 4.57:1 / fill track #D4D4D6 3.53:1
 * - dark: card #212123 5.46:1 / fill #373739 4.09:1 / overlay #3A3A3C 3.92:1
 *
 * When used in a ternary, pass the same boolean to `aria-pressed` or `aria-current`.
 * **Do not combine with a ring-based focus style** (`focus-visible:ring-*`): they fight over the same ring.
 * Focus is drawn with `FOCUS_RING` (outline).
 */
export const SEL_ON = "bg-accent-tint ring-[1.5px] ring-inset ring-accent-text text-fg font-semibold";
/** Unselected chip: plain fill. */
export const SEL_OFF = "bg-fill text-fg-2 hover:text-fg";
/** For rows and tiles that state selection with `aria-pressed`. No ternary needed. */
export const SEL_PRESSED =
  "aria-pressed:bg-accent-tint aria-pressed:ring-[1.5px] aria-pressed:ring-inset aria-pressed:ring-accent-text aria-pressed:text-fg aria-pressed:font-semibold";
/** Same look for rows that are open (`aria-expanded`). */
export const SEL_EXPANDED =
  "aria-expanded:bg-accent-tint aria-expanded:ring-[1.5px] aria-expanded:ring-inset aria-expanded:ring-accent-text aria-expanded:text-fg aria-expanded:font-semibold";
/** For non-chip `Button` variants with `aria-pressed`; `!` beats the variant's own fill and hover. */
export const SEL_PRESSED_FORCE =
  "aria-pressed:bg-accent-tint! aria-pressed:ring-[1.5px] aria-pressed:ring-inset aria-pressed:ring-accent-text aria-pressed:text-fg! aria-pressed:hover:text-fg! aria-pressed:font-semibold";
