import { describe, expect, it } from "vitest";
import { atScrollEnd, openingProgress, scrollProgress } from "../src/lib/blueprintProgress";

describe("blueprint timing and reachable scroll range", () => {
  it("runs opening strokes and stagger at 1.25x, not 25% off the duration", () => {
    for (const delay of [120, 120 + 7 * 172]) {
      for (const duration of [1620, 1900]) {
        for (const part of [0, 0.25, 0.5, 0.75, 1]) {
          expect(openingProgress((delay + duration * part) / 1.25, delay, duration)).toBeCloseTo(part, 12);
        }
      }
    }
  });

  it("uses 80% of the original stroke and lead-in distance on ordinary sections", () => {
    expect(scrollProgress(16, 2000, 20, 400)).toBe(0);
    expect(scrollProgress(176, 2000, 20, 400)).toBeCloseTo(0.5);
    expect(scrollProgress(336, 2000, 20, 400)).toBe(1);
  });

  it("fits even a tiny footer runway without completing an intermediate pause", () => {
    for (const available of [1.8, 22, 90.5, 200]) {
      const half = scrollProgress(available / 2, available, 20, 400);
      expect(half).toBeCloseTo(0.475);
      expect(scrollProgress(available * 0.9, available, 20, 400)).toBeGreaterThan(half);
      expect(scrollProgress(available, available, 20, 400)).toBe(1);
    }
    expect(scrollProgress(-20, 110, 20, 400)).toBe(0);
    expect(scrollProgress(0, 0, 20, 400)).toBe(0);
  });

  it("recognises real, non-scrollable and fractional page ends, not an ordinary pause", () => {
    expect(atScrollEnd(0, 0)).toBe(true);
    expect(atScrollEnd(398.75, 400)).toBe(false);
    expect(atScrollEnd(399.25, 400)).toBe(true);
    expect(atScrollEnd(401, 400)).toBe(true);
  });
});
