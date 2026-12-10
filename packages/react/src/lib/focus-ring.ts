/**
 * Keyboard focus ring shared by all components.
 *
 * Two rules (Tailwind v4):
 * 1. **Include `focus-visible:outline-solid`.** v4's `outline-2` only reads the line style from `--tw-outline-style`;
 *    an unconditional `outline-none` on the same element sets it to `none` and the ring is never drawn.
 * 2. **Set the colour unconditionally** (`outline-fg`, no `focus-visible:` prefix). A conditional colour starts from
 *    the text colour and `transition-colors` animates text colour to ring colour. While the style is `none`, the
 *    colour is invisible anyway.
 *
 * `outline-fg` is 21:1 in dark and the ink colour in light, so WCAG 1.4.11 (3:1 for UI parts) is met trivially.
 *
 * Reference: Sun* Design System Nova (https://github.com/sun-asterisk/nova, MIT), `.claude/rules/design-foundation.md` §5.1.
 */
export const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 outline-fg";
