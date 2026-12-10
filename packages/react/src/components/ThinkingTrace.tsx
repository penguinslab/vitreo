"use client";

/**
 * Shows what an AI task is doing as a list of steps. **When done it folds into one line, which reopens on press.**
 *
 * A single "Working…" that stays for tens of seconds does not say whether it is stuck. Steps that keep arriving say
 * "progressing" without words, and the step where it failed stays visible (marked ✕).
 *
 * Prefixed with `AiMark`, since this is a record of AI work.
 *
 * Reference: Bencho "Thinking" (https://bencho.dev/blocks/thinking, MIT).
 */

import { useCallback, useId, useState } from "react";
import { AiMark } from "./AiMark";
import { Button } from "./Button";
import { enText, useText, type VitreoText } from "../providers/text";

export type TraceState = "active" | "done" | "failed";
export type TraceStep = { id: string; label: string; detail?: string; state: TraceState };

/**
 * Holds the step log. Call `step` / `update` / `finish` at milestones.
 * `step` **marks the previous step done before** pushing the next as active (never two running at once).
 */
export function useTrace() {
  const [steps, setSteps] = useState<TraceStep[]>([]);
  const [running, setRunning] = useState(false);

  const begin = useCallback(() => {
    setSteps([]);
    setRunning(true);
  }, []);
  const step = useCallback((id: string, label: string, detail?: string) => {
    setSteps((prev) => [
      ...prev.filter((s) => s.id !== id).map((s) => (s.state === "active" ? { ...s, state: "done" as const } : s)),
      { id, label, detail, state: "active" },
    ]);
  }, []);
  const update = useCallback((id: string, detail: string) => {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, detail } : s)));
  }, []);
  const finish = useCallback((ok: boolean) => {
    setSteps((prev) => prev.map((s) => (s.state === "active" ? { ...s, state: ok ? ("done" as const) : ("failed" as const) } : s)));
    setRunning(false);
  }, []);
  return { steps, running, begin, step, update, finish };
}

/** The folded one-liner. A failure is mentioned first. */
export function foldedSummary(steps: TraceStep[], text: Pick<VitreoText, "traceStopped" | "traceFinished"> = enText): string {
  const failed = steps.find((s) => s.state === "failed");
  if (failed) return text.traceStopped(failed.label);
  return text.traceFinished(steps.length);
}

function Mark({ state }: { state: TraceState }) {
  if (state === "done")
    return (
      <span className="text-fg-2" aria-hidden>
        ✓
      </span>
    );
  if (state === "failed")
    return (
      <span className="text-danger" aria-hidden>
        ✕
      </span>
    );
  // Only the running step pulses (stopped under reduced motion).
  return (
    <span className="text-info motion-safe:animate-pulse" aria-hidden>
      ●
    </span>
  );
}

export function ThinkingTrace({
  steps,
  running,
  workingLabel: workingProp,
  summary: summaryProp,
}: {
  steps: TraceStep[];
  running: boolean;
  workingLabel?: string;
  /** Override the folded one-liner (e.g. for localisation). */
  summary?: (steps: TraceStep[]) => string;
}) {
  const t = useText();
  const workingLabel = workingProp ?? t.traceWorking;
  const summary = summaryProp ?? ((s: TraceStep[]) => foldedSummary(s, t));
  const [open, setOpen] = useState(false);
  const listId = useId();
  if (steps.length === 0) return null;

  const expanded = running || open;
  return (
    <div className="rounded-control bg-fill px-3 py-2 text-caption">
      {running ? (
        <div className="flex items-center gap-1.5 text-fg-2">
          <AiMark />
          <span>{workingLabel}</span>
        </div>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((v) => !v)}
          className="min-h-11 w-full !justify-start gap-1.5 !px-0 text-left !font-normal hover:!bg-transparent"
        >
          <AiMark />
          <span className="flex-1">{summary(steps)}</span>
          <span aria-hidden className={`transition-transform duration-fast ease-standard motion-reduce:transition-none ${open ? "rotate-90" : ""}`}>
            ›
          </span>
        </Button>
      )}
      {/* Fold via grid row height (no need to measure the content). */}
      <div
        className={`grid transition-[grid-template-rows] duration-base ease-standard motion-reduce:transition-none ${expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
      >
        {/* While folded, also hide from assistive tech and focus (visual hiding alone would still read every step). */}
        <ol
          id={listId}
          aria-live={running ? "polite" : undefined}
          aria-hidden={!expanded || undefined}
          inert={!expanded || undefined}
          className="min-h-0 overflow-hidden"
        >
          {steps.map((s) => (
            <li key={s.id} className="mt-1.5 flex items-baseline gap-2">
              <Mark state={s.state} />
              {/* Failure is told by the ✕ (a 3:1 graphic) and the spoken state; red text on bg-fill fails AA. */}
              <span className="text-fg">{s.label}</span>
              {s.detail && <span className="font-data text-fg-2">{s.detail}</span>}
              <span className="sr-only"> ({t.traceState[s.state]})</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
