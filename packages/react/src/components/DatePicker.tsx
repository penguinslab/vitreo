"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { Stepper } from "./Stepper";
import { Button } from "./Button";
import Float from "../providers/Float";
import { FOCUS_RING } from "../lib/focus-ring";

export interface DatePickerProps {
  /** Selected date, YYYY-MM-DD ("" for none). */
  selected: string;
  onSelect: (date: string) => void;
  /** Close (outside click / Esc / after selecting). */
  onClose: () => void;
  /** Dates that have data (YYYY-MM-DD). Day/month/year cells get a dot. */
  marked?: Set<string>;
  /** Legend for the dots. */
  markLabel?: string;
  /** Latest selectable date (YYYY-MM-DD). Later cells are disabled. */
  max?: string;
  /** Shows a "No date" button (for clearable fields). */
  onClear?: () => void;
  /** BCP 47 locale for month and weekday names. Defaults to the browser's. */
  locale?: string;
  labels?: Partial<DatePickerLabels>;
}

export interface DatePickerLabels {
  dialog: string;
  today: string;
  noDate: string;
  switchUnit: string;
  prevMonth: string;
  nextMonth: string;
  prevYear: string;
  nextYear: string;
  prevYears: string;
  nextYears: string;
}

const DEFAULT_LABELS: DatePickerLabels = {
  dialog: "Choose date",
  today: "Today",
  noDate: "No date",
  switchUnit: "change view",
  prevMonth: "Previous month",
  nextMonth: "Next month",
  prevYear: "Previous year",
  nextYear: "Next year",
  prevYears: "Previous 12 years",
  nextYears: "Next 12 years",
};

type Mode = "days" | "months" | "years";

const YEAR_WINDOW = 12;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}
function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}
function firstWeekday(year: number, month: number): number {
  return new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
}
/** Today as YYYY-MM-DD in local time. */
export function todayLocal(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Date picker: days → months → years, so jumping far back takes a few taps. Dates with data (`marked`) get a dot;
 * fetching that data is the caller's job.
 *
 * Positioned with `position: fixed` from an anchor left in place, so it lands in the same spot whether or not a
 * `GlassStage` portals it to the body.
 */
export function DatePicker({ selected, onSelect, onClose, marked, markLabel = "Has data", max, onClear, locale, labels }: DatePickerProps) {
  const L = { ...DEFAULT_LABELS, ...labels };
  // Opened from an empty field: show the current month (no cell is marked selected).
  const [sy, sm] = (selected || todayLocal()).split("-").map(Number);
  const [{ year, month }, setYM] = useState(() => ({ year: sy, month: sm }));
  const [mode, setMode] = useState<Mode>("days");

  // Follow external changes of `selected` while open.
  useEffect(() => {
    setYM({ year: sy, month: sm });
  }, [sy, sm]);

  const { monthsWithData, yearsWithData } = useMemo(() => {
    const months = new Set<string>();
    const years = new Set<number>();
    for (const d of marked ?? []) {
      months.add(d.slice(0, 7));
      years.add(Number(d.slice(0, 4)));
    }
    return { monthsWithData: months, yearsWithData: years };
  }, [marked]);

  const fmtMonth = useMemo(() => new Intl.DateTimeFormat(locale, { year: "numeric", month: "long", timeZone: "UTC" }), [locale]);
  const fmtMonthShort = useMemo(() => new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" }), [locale]);
  const weekdays = useMemo(() => {
    const f = new Intl.DateTimeFormat(locale, { weekday: "narrow", timeZone: "UTC" });
    // 2023-01-01 was a Sunday.
    return Array.from({ length: 7 }, (_, i) => f.format(new Date(Date.UTC(2023, 0, 1 + i))));
  }, [locale]);

  // Catch Esc in the capture phase and stop it, so one Esc does not also close a sheet underneath.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.isComposing || e.keyCode === 229) return;
      e.stopPropagation();
      onClose();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  function shiftMonth(delta: number) {
    setYM((curr) => {
      let m = curr.month + delta;
      let y = curr.year;
      if (m < 1) {
        m += 12;
        y -= 1;
      }
      if (m > 12) {
        m -= 12;
        y += 1;
      }
      return { year: y, month: m };
    });
  }
  function shiftYear(delta: number) {
    setYM((curr) => ({ ...curr, year: curr.year + delta }));
  }

  function prev() {
    if (mode === "days") shiftMonth(-1);
    else if (mode === "months") shiftYear(-1);
    else shiftYear(-YEAR_WINDOW);
  }
  function next() {
    if (mode === "days") shiftMonth(1);
    else if (mode === "months") shiftYear(1);
    else shiftYear(YEAR_WINDOW);
  }
  const today = todayLocal();
  const [ty, tm] = today.split("-").map(Number);
  const yearWindowStart = Math.floor(year / YEAR_WINDOW) * YEAR_WINDOW;

  const headerLabel =
    mode === "days"
      ? fmtMonth.format(new Date(Date.UTC(year, month - 1, 1)))
      : mode === "months"
        ? String(year)
        : `${yearWindowStart} - ${yearWindowStart + YEAR_WINDOW - 1}`;

  const dayCells: { date: string | null; key: string }[] = [];
  if (mode === "days") {
    const startWeekday = firstWeekday(year, month);
    const total = daysInMonth(year, month);
    for (let i = 0; i < startWeekday; i++) dayCells.push({ date: null, key: `pre-${i}` });
    for (let d = 1; d <= total; d++) dayCells.push({ date: `${year}-${pad(month)}-${pad(d)}`, key: `d-${d}` });
    while (dayCells.length % 7 !== 0) dayCells.push({ date: null, key: `post-${dayCells.length}` });
  }

  const anchor = useRef<HTMLSpanElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; ox: number } | null>(null);
  const reduced = useReducedMotionConfig();
  // Once placed, move focus to the selected day (else today, else the panel). The panel is at the end of the body,
  // so keyboard users could not reach it otherwise.
  const placed = pos != null;
  useEffect(() => {
    if (!placed) return;
    const el = pop.current;
    (el?.querySelector<HTMLElement>("[data-selected]") ?? el?.querySelector<HTMLElement>("[data-today]") ?? el)?.focus({ preventScroll: true });
  }, [placed]);
  // Open below the trigger; if it does not fit, above; if neither, pin to the top edge. Re-measure on resize.
  const [above, setAbove] = useState(false);
  useLayoutEffect(() => {
    const place = () => {
      const a = anchor.current;
      // Align to the nearest positioned ancestor of the anchor (the box containing the trigger).
      const host = a ? ((a.offsetParent as HTMLElement | null) ?? a.parentElement) : null;
      const box = host?.getBoundingClientRect();
      const at = a?.getBoundingClientRect();
      const w = pop.current?.offsetWidth ?? 288;
      const h = pop.current?.offsetHeight ?? 340;
      if (!box || !at) return;
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      // Phones: align to the host's left edge. sm and up: centre on the host. Keep 16px from the viewport edges.
      const want = vw >= 640 ? box.left + box.width / 2 - w / 2 : box.left;
      const left = Math.max(16, Math.min(want, vw - 16 - w));
      // Keep clear of whatever the app pins to the bottom (a tab bar): `--vitreo-bottom-inset` on :root, resolved by a
      // probe so calc() and env(safe-area-inset-bottom) work. Unset = 0.
      const probe = document.createElement("div");
      probe.style.position = "fixed";
      probe.style.bottom = "var(--vitreo-bottom-inset, 0px)";
      document.body.appendChild(probe);
      const inset = parseFloat(getComputedStyle(probe).bottom) || 0;
      probe.remove();
      const navTop = vh - inset - 16;
      const below = at.top + 8;
      const up = box.top - 8 - h;
      const openUp = below + h > navTop && up >= 16;
      const top = openUp ? up : below + h > navTop ? Math.max(16, navTop - h) : below;
      setAbove(openUp);
      // Grow out of the centre of the trigger.
      setPos({ left, top, ox: Math.max(0, Math.min(w, box.left + box.width / 2 - left)) });
    };
    place();
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, []);

  return (
    <>
      <span ref={anchor} aria-hidden className="block h-0" />
      {/* Always portal to the body: inside a glass sheet (backdrop-filter / transform) `fixed` would be relative to the sheet. */}
      <Float always>
        <>
          <div className="fixed inset-0 z-[69]" onClick={onClose} />
          <motion.div
            ref={pop}
            tabIndex={-1}
            data-date-picker=""
            className="glass-surface border border-tick fixed z-[70] outline-none w-72 max-w-[calc(100vw-2rem)] rounded-pop p-3"
            style={{
              left: pos?.left ?? 0,
              top: pos?.top ?? 0,
              visibility: pos ? "visible" : "hidden",
              transformOrigin: `${pos?.ox ?? 144}px ${above ? "calc(100% + 12px)" : "-12px"}`,
            }}
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.4 }}
            animate={pos ? { opacity: 1, scale: 1 } : undefined}
            transition={{ opacity: { duration: 0.12 }, default: { type: "spring", bounce: 0.2, visualDuration: 0.3 } }}
            role="dialog"
            aria-label={L.dialog}
          >
            {/* No end (atEnd) here: the picker is for browsing; whether a future day is selectable is up to the grid. */}
            <Stepper
              className="mb-2 justify-between"
              label={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setMode(mode === "days" ? "months" : "years")}
                  disabled={mode === "years"}
                  className="!px-3 !text-body !font-semibold !text-fg disabled:!opacity-100"
                  aria-label={`${headerLabel}, ${L.switchUnit}`}
                >
                  {headerLabel}
                </Button>
              }
              onPrev={prev}
              onNext={next}
              prevLabel={mode === "days" ? L.prevMonth : mode === "months" ? L.prevYear : L.prevYears}
              nextLabel={mode === "days" ? L.nextMonth : mode === "months" ? L.nextYear : L.nextYears}
            />

            {mode === "days" && (
              <>
                <div className="grid grid-cols-7 gap-1 text-micro text-fg-3">
                  {weekdays.map((w, i) => (
                    <div key={i} className="py-0.5 text-center">
                      {w}
                    </div>
                  ))}
                </div>
                <div className="mt-1 grid grid-cols-7 gap-1">
                  {dayCells.map(({ date, key }) =>
                    date ? (
                      <Cell
                        key={key}
                        label={String(Number(date.split("-")[2]))}
                        isToday={date === today}
                        isSelected={date === selected}
                        hasRecord={marked?.has(date) ?? false}
                        disabled={!!max && date > max}
                        onClick={() => {
                          onSelect(date);
                          onClose();
                        }}
                      />
                    ) : (
                      <div key={key} />
                    ),
                  )}
                </div>
              </>
            )}

            {mode === "months" && (
              <div className="grid grid-cols-3 gap-1.5">
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <Cell
                    key={m}
                    label={fmtMonthShort.format(new Date(Date.UTC(2000, m - 1, 1)))}
                    wide
                    isToday={year === ty && m === tm}
                    isSelected={year === sy && m === sm}
                    hasRecord={monthsWithData.has(`${year}-${pad(m)}`)}
                    disabled={!!max && `${year}-${pad(m)}` > max.slice(0, 7)}
                    onClick={() => {
                      setYM({ year, month: m });
                      setMode("days");
                    }}
                  />
                ))}
              </div>
            )}

            {mode === "years" && (
              <div className="grid grid-cols-3 gap-1.5">
                {Array.from({ length: YEAR_WINDOW }, (_, i) => yearWindowStart + i).map((y) => (
                  <Cell
                    key={y}
                    label={String(y)}
                    wide
                    isToday={y === ty}
                    isSelected={y === sy}
                    hasRecord={yearsWithData.has(y)}
                    disabled={!!max && y > Number(max.slice(0, 4))}
                    onClick={() => {
                      setYM((curr) => ({ ...curr, year: y }));
                      setMode("months");
                    }}
                  />
                ))}
              </div>
            )}

            <div className="mt-2 flex items-center justify-between text-micro text-fg-3">
              {/* Dot legend only when dots are drawn. */}
              <span className="flex items-center gap-1">
                {marked && (
                  <>
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent" />
                    {markLabel}
                  </>
                )}
                {onClear && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      onClear();
                      onClose();
                    }}
                    className="!rounded-full border border-separator !px-2.5 !py-1"
                  >
                    {L.noDate}
                  </Button>
                )}
              </span>
              <button
                type="button"
                onClick={() => {
                  onSelect(today);
                  onClose();
                }}
                className={`rounded-full border border-separator px-2.5 py-1 text-fg-2 hover:bg-fill ${FOCUS_RING}`}
              >
                {L.today}
              </button>
            </div>
          </motion.div>
        </>
      </Float>
    </>
  );
}

function Cell({
  label,
  isToday,
  isSelected,
  hasRecord,
  wide,
  disabled,
  onClick,
}: {
  label: string;
  isToday: boolean;
  isSelected: boolean;
  hasRecord: boolean;
  wide?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-selected={isSelected ? "" : undefined}
      data-today={isToday ? "" : undefined}
      className={`relative flex items-center justify-center rounded-control text-caption transition-colors ${FOCUS_RING} ${
        wide ? "py-2.5" : "aspect-square"
      } ${
        disabled
          ? "cursor-default text-fg-muted line-through" // disabled cells are exempt from 1.4.3; the strike-through marks them without colour
          : isSelected
            ? "bg-accent font-semibold text-accent-fg"
            : hasRecord
              ? "bg-fill text-fg hover:bg-fill-strong"
              : "text-fg-3 hover:bg-fill"
      } ${isToday && !isSelected && !disabled ? "ring-1 ring-accent-text" : ""}`}
    >
      {label}
      {hasRecord && !isSelected && !disabled && (
        <span className="absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-accent" />
      )}
    </button>
  );
}
