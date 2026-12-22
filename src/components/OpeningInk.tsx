import { useEffect, useState } from "react";

const reduce = "(prefers-reduced-motion: reduce)";
const highContrast = "(forced-colors: active)";

/** One short entrance per fresh page. A restored page, deep link or preference change never replays it. */
export function useOpeningInk() {
  const [drawing, setDrawing] = useState(() =>
    !location.hash && !matchMedia(reduce).matches && !matchMedia(highContrast).matches,
  );
  useEffect(() => {
    if (!drawing) return;
    const preferences = [matchMedia(reduce), matchMedia(highContrast)];
    const finish = () => setDrawing(false);
    const onPreference = () => { if (preferences.some((query) => query.matches)) finish(); };
    const onRestore = (event: PageTransitionEvent) => { if (event.persisted) finish(); };
    preferences.forEach((query) => query.addEventListener("change", onPreference));
    window.addEventListener("pageshow", onRestore);
    onPreference();
    // No work per frame. Release even if CSS animations are disabled or interrupted.
    const timer = window.setTimeout(finish, 1560);
    return () => {
      window.clearTimeout(timer);
      preferences.forEach((query) => query.removeEventListener("change", onPreference));
      window.removeEventListener("pageshow", onRestore);
    };
  }, [drawing]);
  return drawing;
}

/** Decorative only. No canvas, copied artwork, focus target or pointer-blocking layer. */
export function InkTrace({ kind }: { kind: "rail" | "frame" }) {
  return (
    <svg className={`ink-trace ink-${kind}`} aria-hidden="true" focusable="false" fill="none">
      {(["ink-line", "ink-point"] as const).map((part) =>
        kind === "rail" ? (
          <line key={part} className={part} pathLength="1"
            x1="0" y1="4" x2="100%" y2="4" />
        ) : (
          <rect key={part} className={part} pathLength="1" x="1" y="1" />
        ),
      )}
    </svg>
  );
}
