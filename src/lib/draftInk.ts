/** Paint tools. Original geometry from the live layout, never screenshots of the UI. */
export type Kind = "shell" | "copy" | "piece" | "live";
export const limit = (n: number) => Math.max(0, Math.min(1, n));
const ease = (n: number) => { const x = limit(n); return x * x * (3 - 2 * x); };
const protectedText = "input,select,textarea,option,svg,[aria-hidden=true],[role=alert],[role=status],.risk-checks,.liquidation,.greeting,.table-scroll,.position-amount,.current-settings dd";
type TextRun = { node: Text; range: Range; end: number[] };
const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("zh", { granularity: "grapheme" }) : null;
function boundaries(s: string) {
  if (segmenter) return [...segmenter.segment(s)].map(x => x.index + x.segment.length);
  let end = 0; return [...s].map(char => (end += char.length));
}
/** Hide only unfinished glyphs via native Ranges. Selection, labels and real DOM text stay intact. */
export function inkText(el: HTMLElement, brush?: Highlight) {
  const runs: TextRun[] = [];
  if (brush) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      if (!node.data.trim() || node.parentElement?.closest(protectedText)) continue;
      const range = document.createRange(); range.selectNodeContents(node); brush.add(range);
      runs.push({ node, range, end: boundaries(node.data) });
    }
  }
  const total = runs.reduce((n, run) => n + run.end.length, 0);
  let previous = -1;
  return {
    count: total,
    write(f: number) {
      const visible = Math.floor(limit(f) * total);
      if (visible === previous) return;
      previous = visible;
      let left = visible;
      for (const { node, range, end } of runs) {
        const n = Math.min(end.length, left);
        if (node.isConnected) range.setStart(node, Math.min(node.length, n ? end[n - 1] : 0));
        left -= n;
      }
    },
    release() { for (const { range } of runs) brush?.delete(range); },
  };
}
export function outline(layer: HTMLElement, id: number) {
  const box = document.createElement("div"); box.className = "draft-box"; box.dataset.for = String(id);
  for (let i = 0; i < 4; i++) { const pin = document.createElement("i"); pin.className = "draft-pin"; box.append(pin); }
  const badge = document.createElement("span"); badge.className = "draft-size"; box.append(badge);
  layer.append(box);
  let label = "";
  return { box, paint(x: number, y: number, width: number, height: number, p: number, vw: number, vh: number) {
    const w = Math.max(1, width * ease((p - .015) / .28));
    const h = Math.max(1, height * ease((p - .11) / .25));
    const fade = Math.min(limit(p / .055), limit((1 - p) / .17));
    box.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    box.style.width = w.toFixed(1) + "px"; box.style.height = h.toFixed(1) + "px"; box.style.opacity = fade.toFixed(3);
    const text = Math.round(w) + " × " + Math.round(h);
    if (text !== label) { badge.textContent = label = text; }
    badge.style.left = Math.max(0, Math.min(Math.max(0, vw - 82 - x), Math.max(0, -x + 3))) + "px";
    box.style.setProperty("--tag-y", (y + h + 20 < vh ? h : Math.max(0, Math.min(h - 18, -y + 3))) + "px");
  }, remove() { box.remove(); } };
}
export function guides(layer: HTMLElement) {
  const lines = ["x","y"].map(a => { const v = document.createElement("i"); v.className = "draft-guide " + a; v.hidden = true; layer.append(v); return v; });
  return (x?: number, y?: number, alpha = 0) => {
    lines.forEach((v,i) => { v.hidden = x == null || y == null; if (!v.hidden) {
      v.style.transform = i ? `translateX(${x}px)` : `translateY(${y}px)`; v.style.opacity = String(alpha);
    } });
  };
}
