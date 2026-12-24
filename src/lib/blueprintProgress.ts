import { limit } from "./draftInk";

const drawRate = 1.25;

// scrollHeight and clientHeight are integers; scrollTop may be fractional.
export function atScrollEnd(scrollY: number, maxScroll: number) {
  return maxScroll - scrollY <= 1;
}

export function openingProgress(elapsedMs: number, delayMs: number, durationMs: number) {
  // Scale the whole score, including the gap before each subject, not just its stroke.
  return limit((elapsedMs * drawRate - delayMs) / durationMs);
}

/**
 * Distances in CSS pixels from the moment the subject's top crosses the viewport's bottom:
 * travelled is the distance scrolled so far; available is all the way to the physical page end.
 * Compress the lead-in AND stroke together when the normal interval doesn't fit.
 */
export function scrollProgress(travelled: number, available: number, lead: number, stroke: number) {
  if (travelled <= 0 || available <= 0) return 0;
  const full = lead + stroke;
  const runway = Math.min(full / drawRate, available);
  if (travelled >= runway) return 1;
  return limit((travelled / runway * full - lead) / stroke);
}
