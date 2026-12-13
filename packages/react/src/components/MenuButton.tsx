"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotionConfig } from "motion/react";
import { useLens } from "../providers/GlassProvider";

export type MenuItem =
  | { group: string }
  | {
      label: string;
      icon?: ReactNode;
      /** When set, the item is a choice (menuitemradio) and shows a check mark. */
      on?: boolean;
      danger?: boolean;
      disabled?: boolean;
      onSelect?: () => void;
    };

/**
 * Menu (short choices and management actions). A glass panel grows out of the pressed button, in place.
 * Arrow keys move, Esc closes, a check mark shows the current choice.
 *
 * Reference: Apple HIG Materials / Liquid Glass.
 * Not for: entering values or long explanations (use a sheet).
 */
export function MenuButton({
  label,
  icon,
  items,
  align = "right",
  placement = "down",
  className = "",
  buttonClassName = "",
  id,
  disabled,
  nameFromLabel,
  buttonAttrs,
  children,
}: {
  /** Extra attributes for the button (`aria-describedby`, `aria-required`, ...). */
  buttonAttrs?: Pick<React.ButtonHTMLAttributes<HTMLButtonElement>, "aria-describedby" | "aria-required" | "aria-invalid">;
  /** Use `label` as the accessible name even when children exist (Select: children show the value). */
  nameFromLabel?: boolean;
  /** Button id (for `<label htmlFor>`). */
  id?: string;
  disabled?: boolean;
  /** Accessible name of the button (also shown when there are no children and no icon). */
  label: string;
  icon?: ReactNode;
  items: MenuItem[];
  align?: "right" | "left";
  /** Preferred direction. Buttons floating at the bottom of the screen should use "up". */
  placement?: "down" | "up";
  className?: string;
  buttonClassName?: string;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [originAt, setOriginAt] = useState<string | undefined>(undefined);
  // Direction. `placement` is the wish; if it does not fit, open the other way (decided on press). Fit is measured
  // against the nearest clipping scroll ancestor and the viewport (a menu near the bottom of a scrolling panel would be clipped).
  // The panel height is estimated from the item count.
  const [dir, setDir] = useState<"down" | "up">(placement);
  // Same horizontally: if the min width (220px) crosses the screen edge, align to the other edge.
  const [side, setSide] = useState<"right" | "left">(align);
  const pickSide = (): "right" | "left" => {
    const bt = wrap.current?.querySelector("button")?.getBoundingClientRect();
    if (!bt) return align;
    const w = Math.max(220, bt.width);
    if (align === "left" && bt.left + w > window.innerWidth - 8 && bt.right - w >= 8) return "right";
    if (align === "right" && bt.right - w < 8 && bt.left + w <= window.innerWidth - 8) return "left";
    return align;
  };
  const pickDir = (): "down" | "up" => {
    const bt = wrap.current?.querySelector("button")?.getBoundingClientRect();
    if (!bt) return placement;
    let top = 0;
    let bottom = window.innerHeight;
    for (let el = wrap.current?.parentElement; el; el = el.parentElement) {
      const oy = getComputedStyle(el).overflowY;
      if (oy === "auto" || oy === "scroll" || oy === "hidden" || oy === "clip") {
        const r = el.getBoundingClientRect();
        top = Math.max(top, r.top);
        bottom = Math.min(bottom, r.bottom);
        break;
      }
    }
    const need = Math.min(420, window.innerHeight * 0.6, items.reduce((h, it) => h + ("group" in it ? 30 : 44), 12)) + 6;
    const below = bottom - bt.bottom;
    const above = bt.top - top;
    const want = placement === "down" ? below : above;
    const other = placement === "down" ? above : below;
    if (want >= need || want >= other) return placement;
    return placement === "down" ? "up" : "down";
  };
  const wrap = useRef<HTMLSpanElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  useLens(pop, { enabled: open, frost: 18 });
  // Grows from the pressed button: starts at the button's size and shrinks back to it on close.
  // The panel size is unknown until rendered, so measure right after render (before paint) and start shrunk.
  const sx = useMotionValue(1);
  const sy = useMotionValue(1);
  // Scale to shrink back to on close (button size / panel size). Read when the exit starts.
  const backX = useMotionValue(0.4);
  const backY = useMotionValue(0.25);
  const reduced = useReducedMotionConfig();
  useLayoutEffect(() => {
    const el = pop.current;
    const bt = wrap.current?.querySelector("button")?.getBoundingClientRect();
    if (!open || !el || !bt || !el.offsetWidth || !el.offsetHeight) return;
    const fit = (v: number) => Math.min(1, Math.max(0.08, v));
    backX.set(fit(bt.width / el.offsetWidth));
    backY.set(fit(bt.height / el.offsetHeight));
    if (reduced) {
      sx.set(1);
      sy.set(1);
      return;
    }
    sx.set(backX.get());
    sy.set(backY.get());
    const spring = { type: "spring", bounce: 0.2, visualDuration: 0.3 } as const;
    const a = animate(sx, 1, spring);
    const b = animate(sy, 1, spring);
    return () => {
      a.stop();
      b.stop();
    };
  }, [open, reduced, sx, sy, backX, backY]);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    // Capture and stop Esc first, so one Esc inside a sheet or panel does not also close the surface below.
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        wrap.current?.querySelector("button")?.focus();
      }
    };
    addEventListener("pointerdown", out);
    addEventListener("keydown", esc, true);
    // Focus the checked item if any (Select opens on its current value), else the first.
    const t = setTimeout(
      () => (pop.current?.querySelector<HTMLElement>('[role^="menuitem"][aria-checked="true"]') ?? pop.current?.querySelector<HTMLElement>('[role^="menuitem"]'))?.focus(),
      0,
    );
    return () => {
      clearTimeout(t);
      removeEventListener("pointerdown", out);
      removeEventListener("keydown", esc, true);
    };
  }, [open]);
  const move = (e: React.KeyboardEvent) => {
    const d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!d || !pop.current) return;
    e.preventDefault();
    const list = [...pop.current.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
    const i = list.indexOf(document.activeElement as HTMLElement);
    list[(i + d + list.length) % list.length]?.focus();
  };
  const origin = (d: "down" | "up", sd: "right" | "left") => {
    const bt = wrap.current?.querySelector("button")?.getBoundingClientRect();
    const wr = wrap.current?.getBoundingClientRect();
    if (!bt || !wr) return undefined;
    const cx = bt.left + bt.width / 2 - wr.left;
    const x = sd === "left" ? `${cx}px` : `calc(100% - ${wr.right - (bt.left + bt.width / 2)}px)`;
    // The panel grows from the button centre: above the panel's top edge when opening down, below its bottom when up.
    const y = d === "up" ? `calc(100% + ${bt.height / 2 + 6}px)` : `-${bt.height / 2 + 6}px`;
    return `${x} ${y}`;
  };
  return (
    <span className={`ui-menu-wrap ${className}`} ref={wrap}>
      <button
        type="button"
        className={buttonClassName || "ui-menu-btn"}
        id={id}
        disabled={disabled}
        {...buttonAttrs}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={children && !nameFromLabel ? undefined : label}
        title={label}
        onClick={() => {
          const d = pickDir();
          const sd = pickSide();
          setDir(d);
          setSide(sd);
          setOriginAt(origin(d, sd));
          setOpen((v) => !v);
        }}
      >
        {icon}
        {children ?? (icon ? null : label)}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            ref={pop}
            role="menu"
            aria-label={label}
            className={`ui-menu glass-surface ${side === "left" ? "left" : ""} ${dir === "up" ? "up" : ""}`}
            onKeyDown={move}
            onBlur={(e) => {
              if (!wrap.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
            }}
            style={{ transformOrigin: originAt, scaleX: sx, scaleY: sy }}
            // The surface grows from the button. Items are a separate layer: they appear once the surface has nearly
            // arrived and disappear first on close (text distorts while x/y scales differ).
            initial="hidden"
            animate="shown"
            exit="back"
            variants={{
              hidden: { opacity: 0, borderRadius: 26 },
              shown: { opacity: 1, borderRadius: 22, transition: { opacity: { duration: 0.1 }, default: { type: "spring", bounce: 0.2, visualDuration: 0.3 } } },
              // Read when the exit starts (do not bake values at render). Reduced motion: no size change.
              back: () =>
                reduced
                  ? { opacity: 0, transition: { duration: 0.12 } }
                  : {
                      opacity: 0,
                      scaleX: backX.get(),
                      scaleY: backY.get(),
                      transition: { type: "spring", bounce: 0, visualDuration: 0.16, opacity: { duration: 0.1, delay: 0.08 } },
                    },
            }}
          >
            <motion.div
              role="none"
              variants={{
                hidden: { opacity: 0 },
                shown: { opacity: 1, transition: { duration: 0.12, delay: reduced ? 0 : 0.12 } },
                back: { opacity: 0, transition: { duration: 0.06 } },
              }}
            >
              {items.map((it, i) =>
                "group" in it ? (
                  <div key={`g${i}`} className="ui-menu-group">
                    {it.group}
                  </div>
                ) : (
                  <button
                    key={i}
                    type="button"
                    role={it.on != null ? "menuitemradio" : "menuitem"}
                    aria-checked={it.on != null ? !!it.on : undefined}
                    className={`ui-menu-item ${it.danger ? "danger" : ""}`}
                    disabled={it.disabled}
                    onClick={() => {
                      if (it.disabled) return;
                      setOpen(false);
                      wrap.current?.querySelector("button")?.focus();
                      it.onSelect?.();
                    }}
                  >
                    <span className="ui-menu-check" aria-hidden>
                      {it.on ? "✓" : ""}
                    </span>
                    <span className="ui-menu-label">{it.label}</span>
                    {it.icon && (
                      <span className="ui-menu-icon" aria-hidden>
                        {it.icon}
                      </span>
                    )}
                  </button>
                ),
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </span>
  );
}
