/* Small glass controls that keep the native element underneath for keyboard and screen readers:
   a slider whose thumb is a glass drop, a switch, and a segmented control with a sliding drop. */

import { kick } from './loop';
import type { Handle } from './jelly';

function onLayout(fn: () => void): () => void {
  addEventListener('resize', fn);
  let live = true;
  document.fonts?.ready.then(() => { if (live) fn(); });
  return () => { live = false; removeEventListener('resize', fn); };
}

export interface GlassSliderOptions {
  /** where to show the formatted value */
  output?: HTMLOutputElement | HTMLElement | null;
  format?(value: number): string;
  /** width of the (hidden) native thumb, px (default 30) */
  thumb?: number;
  onInput?(value: number, fraction: number): void;
}
export interface GlassSliderHandle extends Handle { update(): void }

/**
 * Glass thumb for `<input type=range>`: positions `drop` (an absolutely positioned lens, sibling of the input)
 * over the native thumb and sets `--v` on the input to the filled percentage. Hide the native thumb in CSS.
 */
export function attachGlassSlider(input: HTMLInputElement, drop: HTMLElement, o: GlassSliderOptions = {}): GlassSliderHandle {
  const th = o.thumb ?? 30;
  const update = () => {
    const min = parseFloat(input.min || '0'), max = parseFloat(input.max || '100'), v = parseFloat(input.value);
    const t = max > min ? (v - min) / (max - min) : 0;
    input.style.setProperty('--v', t * 100 + '%');
    drop.style.left = input.offsetLeft + th / 2 + (input.offsetWidth - th) * t + 'px';
    if (o.output) o.output.textContent = o.format ? o.format(v) : String(v);
    return { v, t };
  };
  const onInput = () => { const { v, t } = update(); o.onInput?.(v, t); kick(400); };
  input.addEventListener('input', onInput);
  update();
  const off = onLayout(update);
  return { update, destroy() { input.removeEventListener('input', onInput); off(); } };
}

export interface GlassSwitchOptions {
  /** return false to refuse the change (the switch goes back) */
  onChange?(on: boolean): boolean | void;
}
export interface GlassSwitchHandle extends Handle { readonly on: boolean; set(on: boolean, silent?: boolean): void }

/** A `role="switch"` button whose drop slides on CSS; this keeps `aria-checked` and wakes the stage. */
export function attachGlassSwitch(button: HTMLElement, o: GlassSwitchOptions = {}): GlassSwitchHandle {
  const get = () => button.getAttribute('aria-checked') === 'true';
  const set = (on: boolean, silent = false) => {
    button.setAttribute('aria-checked', on ? 'true' : 'false'); kick(600);
    if (!silent && o.onChange?.(on) === false) button.setAttribute('aria-checked', on ? 'false' : 'true');
  };
  const click = () => set(!get());
  button.addEventListener('click', click);
  return { get on() { return get(); }, set, destroy() { button.removeEventListener('click', click); } };
}

export interface SegmentedOptions {
  /** the sliding lens; default the group's `.seg__drop` / `[data-drop]` child */
  drop?: HTMLElement | null;
  onSelect?(button: HTMLButtonElement, value: string | undefined): void;
}
export interface SegmentedHandle extends Handle { select(button: HTMLButtonElement): void; update(): void }

/**
 * Segmented control: buttons with `aria-pressed`; the drop slides and stretches to the pressed one.
 * `onSelect` gets the button and its `data-v` (or `data-f`).
 */
export function attachSegmented(group: HTMLElement, o: SegmentedOptions = {}): SegmentedHandle {
  const drop = o.drop ?? group.querySelector<HTMLElement>('[data-drop], .seg__drop');
  const update = () => {
    const b = group.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (b && drop) { drop.style.left = b.offsetLeft + 'px'; drop.style.width = b.offsetWidth + 'px'; }
    kick(500);
  };
  const select = (b: HTMLButtonElement) => {
    group.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
    update(); o.onSelect?.(b, b.dataset.v ?? b.dataset.f);
  };
  const click = (ev: Event) => { const b = (ev.target as Element).closest('button'); if (b && group.contains(b)) select(b); };
  group.addEventListener('click', click);
  update();
  const off = onLayout(update);
  return { select, update, destroy() { group.removeEventListener('click', click); off(); } };
}
