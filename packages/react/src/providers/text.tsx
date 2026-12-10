"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";

/**
 * The words the components say on their own (loading, retry, cancel, the date picker, ...).
 *
 * Every component takes props for its text; this sets the defaults once for the whole app, including the text of
 * components used inside other components (the ConfirmSheet inside Modal, the ReadFailure inside ReadBlock).
 * A prop always wins over the dictionary.
 */
export type VitreoText = {
  /** Locale for numbers and dates (Intl). undefined = the browser's. */
  locale?: string;
  /** Spoken name of a loading placeholder. */
  loading: string;
  /** Visible "loading…" text. */
  loadingEllipsis: string;
  /** Retry button. */
  retry: string;
  cancel: string;
  /** Confirm button when nothing better is known. */
  confirm: string;
  /** Title of a confirmation when the caller gives none. */
  confirmTitle: string;
  /** Status line while a confirmation is busy. */
  busyNote: (action: string) => string;
  /** A read failed (sentence). `noun` may be "". */
  readFailed: (noun: string) => string;
  /** A group of rows failed to load (short, no period). */
  groupFailed: (what: string) => string;
  /** Nothing yet. */
  empty: (noun: string) => string;
  /** Select placeholder. */
  select: string;
  /** Unsaved changes in a Modal. */
  discard: { title: string; message: string; confirm: string; cancel: string };
  /** HoldButton: appended to the spoken name. */
  holdSuffix: string;
  /** HoldButton: hint after a short press. */
  holdHint: (seconds: number) => string;
  /** NumberStepper: tooltip of the value. */
  dragHint: string;
  /** TickScrubber: spoken when the value is outside the ticks. */
  outOfRange: (formatted: string) => string;
  /** DateField placeholder. */
  chooseDate: string;
  /** DateField text. `short` = the narrow form shown in the field. undefined = Intl with `locale`. */
  formatDate?: (date: string, short: boolean) => string;
  /** DatePicker. */
  datePicker: {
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
    markLabel: string;
  };
  /** ClockRange centre text (minutes → "7h 10m"). */
  duration: (minutes: number) => string;
  /** ClockRange spoken description; times arrive as "HH:MM". */
  clockRange: (label: string, start: string, end: string, target?: { start: string; end: string }) => string;
  /** Stat. */
  /** NumberStepper's plus sign. Japanese fonts draw an ASCII "+" smaller than the "−" beside it, so ja uses the fullwidth "＋" */
  plusSign: string;
  statRemaining: (n: string) => string;
  statDone: string;
  /** ThinkingTrace. */
  traceWorking: string;
  traceStopped: (step: string) => string;
  traceFinished: (steps: number) => string;
  traceState: { active: string; done: string; failed: string };
};

export const enText: VitreoText = {
  locale: undefined,
  loading: "Loading",
  loadingEllipsis: "Loading…",
  retry: "Try again",
  cancel: "Cancel",
  confirm: "Confirm",
  confirmTitle: "Are you sure?",
  busyNote: (action) => `${action}. This can't be closed until it finishes.`,
  readFailed: (noun) => (noun ? `Couldn't load ${noun}.` : "Couldn't load."),
  groupFailed: (what) => `Couldn't load ${what}`,
  empty: (noun) => `No ${noun} yet`,
  select: "Select",
  discard: {
    title: "Discard changes?",
    message: "Anything you haven't saved will be lost.",
    confirm: "Discard",
    cancel: "Keep editing",
  },
  holdSuffix: "(press and hold to confirm)",
  holdHint: (s) => `Press and hold for ${s} seconds`,
  dragHint: "Drag sideways to change quickly",
  outOfRange: (f) => `Outside the range (${f})`,
  chooseDate: "Choose date",
  formatDate: undefined,
  datePicker: {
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
    markLabel: "Has data",
  },
  duration: (span) => `${Math.floor(span / 60)}h${span % 60 ? ` ${span % 60}m` : ""}`,
  clockRange: (label, start, end, target) =>
    `${label}: ${start} to ${end}${target ? ` (target ${target.start}–${target.end})` : ""}`,
  plusSign: "+",
  statRemaining: (n) => `${n} to go`,
  statDone: "Done",
  traceWorking: "Working",
  traceStopped: (step) => `Stopped at “${step}”`,
  traceFinished: (n) => `Finished in ${n} ${n === 1 ? "step" : "steps"}`,
  traceState: { active: "running", done: "done", failed: "failed" },
};

const WEEK_JA = ["日", "月", "火", "水", "木", "金", "土"];

export const jaText: VitreoText = {
  locale: "ja-JP",
  loading: "読み込み中",
  loadingEllipsis: "読み込み中…",
  retry: "もう一度読み込む",
  cancel: "キャンセル",
  confirm: "実行する",
  confirmTitle: "実行しますか？",
  busyNote: (action) => `${action} 終わるまで閉じられません`,
  readFailed: (noun) => (noun ? `${noun}を読み込めませんでした。` : "読み込めませんでした。"),
  groupFailed: (what) => `${what}を読み込めませんでした`,
  empty: (noun) => `${noun}はまだありません`,
  select: "選択",
  discard: {
    title: "変更を破棄しますか？",
    message: "保存していない入力は失われます。",
    confirm: "破棄する",
    cancel: "キャンセル",
  },
  holdSuffix: "（長押しで確定）",
  holdHint: (s) => `押したまま${s}秒待ってください`,
  dragHint: "横に引くと一気に送れます",
  outOfRange: (f) => `目盛りの範囲外（${f}）`,
  chooseDate: "日付を選ぶ",
  formatDate: (date, short) => {
    const [y, m, d] = date.split("-").map(Number);
    if (!y || !m || !d) return date;
    const md = `${m}月${d}日（${WEEK_JA[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}）`;
    return short && y === new Date().getFullYear() ? md : `${y}年${md}`;
  },
  datePicker: {
    dialog: "日付を選択",
    today: "今日へ",
    noDate: "日付なし",
    switchUnit: "表示単位を切り替え",
    prevMonth: "前の月",
    nextMonth: "次の月",
    prevYear: "前の年",
    nextYear: "次の年",
    prevYears: "前の12年",
    nextYears: "次の12年",
    markLabel: "記録あり",
  },
  duration: (span) => `${Math.floor(span / 60)}時間${span % 60 ? `${span % 60}分` : ""}`,
  clockRange: (label, start, end, target) =>
    `${label}: ${start} から ${end}${target ? `（目標 ${target.start}〜${target.end}）` : ""}`,
  plusSign: "＋",
  statRemaining: (n) => `あと ${n}`,
  statDone: "達成",
  traceWorking: "作業中",
  traceStopped: (step) => `「${step}」で止まりました`,
  traceFinished: (n) => `${n} 手順で終わりました`,
  traceState: { active: "実行中", done: "済み", failed: "失敗" },
};

const TextContext = createContext<VitreoText>(enText);

/** The current dictionary. Components read their default text from here. */
export const useText = () => useContext(TextContext);

/**
 * Sets the components' default text. `text` may be partial; missing entries fall back to the outer dictionary
 * (English at the top). `GlassProvider` takes the same `text` prop, so most apps never mount this directly.
 */
export function TextProvider({ text, children }: { text?: Partial<VitreoText>; children: ReactNode }) {
  const outer = useContext(TextContext);
  const value = useMemo<VitreoText>(
    () =>
      text
        ? {
            ...outer,
            ...text,
            discard: { ...outer.discard, ...text.discard },
            datePicker: { ...outer.datePicker, ...text.datePicker },
            traceState: { ...outer.traceState, ...text.traceState },
          }
        : outer,
    [outer, text],
  );
  return <TextContext.Provider value={value}>{children}</TextContext.Provider>;
}
