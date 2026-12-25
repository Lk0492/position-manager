import { limit, type Kind } from "./draftInk";

// Double the previous 1.25× rate: 2.5× the original drawing speed.
export const drawRate = 2.5;

// scrollHeight and clientHeight are integers; scrollTop may be fractional.
export function atScrollEnd(scrollY: number, maxScroll: number) {
  return maxScroll - scrollY <= 1;
}

export function strokeDuration(kind: Kind) {
  return kind === "shell" ? 1900 : 1620;
}

/** A short stagger preserves the drafting sequence without creating a long queue. */
export function batchDelay(index: number, opening: boolean) {
  return opening
    ? Math.min(120 + index * 172, 760)
    : Math.min(index * 92, 360);
}

/** Once visible, every stroke follows the clock, not the remaining scroll distance. */
export function drawingProgress(elapsedMs: number, delayMs: number, durationMs: number) {
  return limit((elapsedMs * drawRate - delayMs) / durationMs);
}
