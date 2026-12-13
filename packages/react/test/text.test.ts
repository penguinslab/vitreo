import { describe, it, expect } from "vitest";
import { enText, jaText } from "../src/providers/text";
import { foldedSummary } from "../src/components/ThinkingTrace";
import { readFailedMessage } from "../src/components/ReadState";
import { durationLabel } from "../src/components/ClockRange";

describe("text dictionaries", () => {
  it("ja has every key en has", () => {
    expect(Object.keys(jaText).sort()).toEqual(Object.keys(enText).sort());
    expect(Object.keys(jaText.datePicker).sort()).toEqual(Object.keys(enText.datePicker).sort());
    expect(Object.keys(jaText.discard).sort()).toEqual(Object.keys(enText.discard).sort());
  });
  it("en gives the default wording", () => {
    expect(durationLabel(430)).toBe("7h 10m");
    expect(durationLabel(420)).toBe("7h");
    expect(readFailedMessage("tasks")).toBe("Couldn't load tasks.");
    expect(foldedSummary([{ id: "a", label: "x", state: "done" }])).toBe("Finished in 1 step");
  });
  it("ja", () => {
    expect(jaText.duration(430)).toBe("7時間10分");
    expect(jaText.duration(420)).toBe("7時間");
    expect(durationLabel(430, jaText)).toBe("7時間10分");
    expect(jaText.plusSign).toBe("＋");
    expect(enText.plusSign).toBe("+");
    expect(readFailedMessage("タスク", jaText)).toBe("タスクを読み込めませんでした。");
    expect(readFailedMessage("", jaText)).toBe("読み込めませんでした。");
    expect(foldedSummary([{ id: "a", label: "検索", state: "failed" }], jaText)).toBe("「検索」で止まりました");
    expect(jaText.formatDate!("2001-02-03", false)).toBe("2001年2月3日（土）");
    const y = new Date().getFullYear();
    expect(jaText.formatDate!(`${y}-01-01`, true)).toMatch(/^1月1日（.）$/);
  });
});
