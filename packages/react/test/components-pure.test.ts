import { describe, it, expect } from "vitest";
import { DRAG_PX_PER_STEP, dragSteps, repeatInterval } from "../src/components/NumberStepper";
import { diffLabel, valueAt } from "../src/components/TickScrubber";
import { arcPath, durationLabel, minutesOf } from "../src/components/ClockRange";
import { foldedSummary } from "../src/components/ThinkingTrace";
import { formatStat } from "../src/components/Stat";
import { readFailedMessage } from "../src/components/ReadState";
import { formatFieldDate } from "../src/components/DateField";
import { todayLocal } from "../src/components/DatePicker";

describe("NumberStepper", () => {
  it("repeat interval shrinks with each repeat and bottoms out", () => {
    expect(repeatInterval(0)).toBe(160);
    expect(repeatInterval(1)).toBeLessThan(repeatInterval(0));
    expect(repeatInterval(100)).toBe(45);
  });
  it("drag inside the slop is a tap", () => {
    expect(dragSteps(5)).toBe(0);
    expect(dragSteps(-5)).toBe(0);
    expect(dragSteps(DRAG_PX_PER_STEP * 3 + 1)).toBe(3);
    expect(dragSteps(-DRAG_PX_PER_STEP * 2)).toBe(-2);
  });
});

describe("TickScrubber", () => {
  it("snaps to step and clamps", () => {
    expect(valueAt(0, 0, 100, 5)).toBe(0);
    expect(valueAt(0.51, 0, 100, 5)).toBe(50);
    expect(valueAt(2, 0, 100, 5)).toBe(100);
    expect(valueAt(0.33, 0, 1, 0.1)).toBe(0.3);
  });
  it("labels the difference, ±0 when unchanged", () => {
    const f = (v: number) => String(v);
    expect(diffLabel(0, f)).toBe("±0");
    expect(diffLabel(5, f)).toBe("+5");
    expect(diffLabel(-5, f)).toBe("−5");
  });
});

describe("ClockRange", () => {
  it("parses HH:MM", () => {
    expect(minutesOf("23:40")).toBe(1420);
    expect(minutesOf("7:05")).toBe(425);
    expect(minutesOf("24:00")).toBeNull();
    expect(minutesOf("nope")).toBeNull();
  });
  it("draws one arc across midnight, using the large-arc flag past 12h", () => {
    const d = arcPath(1420, 410, 62);
    expect(d.startsWith("M ")).toBe(true);
    expect(d).toMatch(/ A 62 62 0 0 1 /);
    expect(arcPath(0, 800, 62)).toMatch(/ A 62 62 0 1 1 /);
    expect(arcPath(100, 100, 62)).toBe("");
  });
  it("formats durations", () => {
    expect(durationLabel(430)).toBe("7h 10m");
    expect(durationLabel(420)).toBe("7h");
  });
});

describe("ThinkingTrace", () => {
  it("mentions the failed step first", () => {
    expect(
      foldedSummary([
        { id: "a", label: "Read", state: "done" },
        { id: "b", label: "Write", state: "failed" },
      ]),
    ).toBe("Stopped at “Write”");
    expect(foldedSummary([{ id: "a", label: "Read", state: "done" }])).toBe("Finished in 1 step");
  });
});

describe("Stat", () => {
  it("rounds floating point noise", () => {
    expect(formatStat(68.4 - 66)).toBe("2.4");
    expect(formatStat(1234.56)).toMatch(/^1.?234\.6$/);
  });
});

describe("ReadState", () => {
  it("builds the failure sentence", () => {
    expect(readFailedMessage("tasks")).toBe("Couldn't load tasks.");
    expect(readFailedMessage("")).toBe("Couldn't load.");
  });
});

describe("dates", () => {
  it("todayLocal is YYYY-MM-DD in local time", () => {
    expect(todayLocal(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
  it("formatFieldDate does not shift by timezone", () => {
    expect(formatFieldDate("2024-11-09", false, "en-US")).toBe("Sat, Nov 9, 2024");
    expect(formatFieldDate("bad")).toBe("bad");
  });
});
