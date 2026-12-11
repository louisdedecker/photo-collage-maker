import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import { timeLeft } from "./countdown";

const MINUTE = 60 * 1000;
const expiresAt = Date.UTC(2026, 11, 11, 16, 0);
const t = createTranslator({ locale: "en", messages: en, namespace: "Session" });

/** The top bar's text with `ms` left before the session is gone. */
function text(ms: number) {
  const left = timeLeft(expiresAt, expiresAt - ms);
  return { text: t("timeLeft", left.parts), warning: left.warning };
}

describe("timeLeft (M88)", () => {
  it("4 h: whole hours, no warning", () => {
    expect(text(240 * MINUTE)).toEqual({ text: "Deleted in 4 h", warning: false });
  });

  it("3 h 20 min, rounded down to the minute", () => {
    expect(text(200 * MINUTE)).toEqual({ text: "Deleted in 3 h 20 min", warning: false });
    expect(text(200 * MINUTE + 59_999)).toEqual({ text: "Deleted in 3 h 20 min", warning: false });
  });

  it("31 min: no warning yet", () => {
    expect(text(31 * MINUTE)).toEqual({ text: "Deleted in 31 min", warning: false });
  });

  it("30 min: the last 30 minutes warn", () => {
    expect(text(30 * MINUTE)).toEqual({ text: "Deleted in 30 min", warning: true });
    // Shown as 30 min: warns already, so the text and the colour agree.
    expect(text(30 * MINUTE + 59_999)).toEqual({ text: "Deleted in 30 min", warning: true });
  });

  it("1 min", () => {
    expect(text(MINUTE)).toEqual({ text: "Deleted in 1 min", warning: true });
  });

  it("under a minute, and past the end, never a negative time", () => {
    expect(text(59_999)).toEqual({ text: "Deleted in less than a minute", warning: true });
    expect(text(-5 * MINUTE)).toEqual({ text: "Deleted in less than a minute", warning: true });
  });

  it("the next change: just after the shown minute runs out", () => {
    expect(timeLeft(expiresAt, expiresAt - 200 * MINUTE - 15_000).nextChangeMs).toBe(15_001);
    expect(timeLeft(expiresAt, expiresAt - 200 * MINUTE).nextChangeMs).toBe(1);
    expect(timeLeft(expiresAt, expiresAt + MINUTE).nextChangeMs).toBeNull();
  });
});
