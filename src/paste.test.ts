import { describe, expect, it } from "vitest";
import {
  clampPasteDelay,
  countPasteLines,
  hasLineBreak,
  needsPasteConfirmation,
  normalizeLineBreaks,
  shouldPacePaste,
  splitPasteLines,
} from "./paste";

describe("multiline paste helpers", () => {
  it("only treats pastes with line breaks as multiline", () => {
    expect(hasLineBreak("show version")).toBe(false);
    expect(hasLineBreak("show version\r")).toBe(true);
    expect(hasLineBreak("show version\n")).toBe(true);
  });

  it("counts submitted lines without adding one for the trailing break", () => {
    expect(countPasteLines("")).toBe(0);
    expect(countPasteLines("show version")).toBe(1);
    expect(countPasteLines("show version\r")).toBe(1);
    expect(countPasteLines("show version\r\nshow clock\r\n")).toBe(2);
    expect(countPasteLines("a\nb\nc")).toBe(3);
    expect(countPasteLines("a\r\n\r\nb")).toBe(3);
  });

  it("normalises every line ending to the carriage return the terminal sends", () => {
    expect(normalizeLineBreaks("a\r\nb\nc\rd")).toBe("a\rb\rc\rd");
  });

  it("splits on line boundaries and keeps each trailing carriage return", () => {
    expect(splitPasteLines("")).toEqual([]);
    expect(splitPasteLines("show version")).toEqual(["show version"]);
    expect(splitPasteLines("a\nb\n")).toEqual(["a\r", "b\r"]);
    expect(splitPasteLines("a\r\nb")).toEqual(["a\r", "b"]);
    expect(splitPasteLines("a\r\rb\r")).toEqual(["a\r", "\r", "b\r"]);
    expect(splitPasteLines("\n")).toEqual(["\r"]);
  });

  it("keeps the pasted text byte-for-byte apart from line endings", () => {
    const text = "interface Gi0/1\r\n description uplink\n no shutdown\r\n";
    expect(splitPasteLines(text).join("")).toBe(normalizeLineBreaks(text));
    expect(countPasteLines(text)).toBe(3);
  });

  it("clamps the delay typed into the dialog", () => {
    expect(clampPasteDelay(0)).toBe(0);
    expect(clampPasteDelay(-25)).toBe(0);
    expect(clampPasteDelay(12.6)).toBe(13);
    expect(clampPasteDelay(90_000)).toBe(60_000);
    expect(clampPasteDelay(Number.NaN)).toBe(0);
  });

  it("confirms every multiline paste while the prompt is enabled", () => {
    expect(needsPasteConfirmation("show version", true)).toBe(false);
    expect(needsPasteConfirmation("show version\nshow clock", true)).toBe(true);
    expect(needsPasteConfirmation("show version\nshow clock", false)).toBe(false);
  });

  it("paces only when a delay is set and more than one line remains", () => {
    expect(shouldPacePaste(["a\r", "b\r"], 0)).toBe(false);
    expect(shouldPacePaste(["a\r"], 200)).toBe(false);
    expect(shouldPacePaste(["a\r", "b\r"], 200)).toBe(true);
  });
});
