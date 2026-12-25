import { describe, expect, it } from "vitest";
import { atScrollEnd, batchDelay, drawingProgress, drawRate, strokeDuration } from "../src/lib/blueprintProgress";

describe("blueprint clock and reachable viewport end", () => {
  it("doubles the previous 1.25x speed without changing stroke order", () => {
    expect(drawRate).toBe(2.5);
    for (const opening of [true, false]) {
      for (const index of [0, 2, 18, 100]) {
        const delay = batchDelay(index, opening);
        for (const duration of [strokeDuration("copy"), strokeDuration("shell")]) {
          for (const part of [0, .25, .43, .75, 1]) {
            const previousElapsed = (delay + duration * part) / 1.25;
            expect(drawingProgress(previousElapsed / 2, delay, duration)).toBeCloseTo(part, 12);
          }
        }
      }
    }
    expect(strokeDuration("copy") / drawRate).toBe(648);
    expect(strokeDuration("shell") / drawRate).toBe(760);
  });

  it("never creates an unbounded stagger queue as more items enter together", () => {
    for (const opening of [true, false]) {
      const maximum = (batchDelay(10000, opening) + strokeDuration("shell")) / drawRate;
      expect(maximum).toBeLessThanOrEqual(opening ? 1064 : 904);
      expect(drawingProgress(maximum, batchDelay(10000, opening), strokeDuration("shell"))).toBe(1);
    }
    expect(batchDelay(0, true)).toBeLessThan(batchDelay(1, true));
    expect(batchDelay(0, false)).toBeLessThan(batchDelay(1, false));
  });

  it("finishes from elapsed time without needing any scroll delta", () => {
    expect(drawingProgress(0, 0, 1620)).toBe(0);
    expect(drawingProgress(324, 0, 1620)).toBe(.5);
    expect(drawingProgress(648, 0, 1620)).toBe(1);
    expect(drawingProgress(10000, 0, 1620)).toBe(1);
  });

  it("recognises real, non-scrollable and fractional page ends", () => {
    expect(atScrollEnd(0, 0)).toBe(true);
    expect(atScrollEnd(398.75, 400)).toBe(false);
    expect(atScrollEnd(399.25, 400)).toBe(true);
    expect(atScrollEnd(401, 400)).toBe(true);
  });
});
