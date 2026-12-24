import { useLayoutEffect, useRef } from "react";
import { guides, inkText, limit, outline, type Kind } from "./draftInk";
import { atScrollEnd, openingProgress, scrollProgress } from "./blueprintProgress";

/** Explicit paint subjects. A trading warning, balance, saved trade or live quote is never concealed. */
const groups: [Kind, string][] = [
  ["shell", ".site-header,.hero,#parameters,#plan,#history,.principles article,.loss-reminder,footer"],
  ["copy", ".site-header nav a,.hero h1,.hero p,.panel-heading h2,.panel-heading .eyebrow,.panel-heading .unit-tag,.section-divider>span,.form-footnote,#parameters>label,.model-note summary,.history-header h2,.history-header .eyebrow,.history-subhead>span,.principles-heading h2,.principles-heading .eyebrow,.principles article>span,.principles article h3,.principles article p,.principles article strong,.loss-reminder>strong,.loss-reminder>div>span,footer>div>span,footer a"],
  ["piece", ".brand,.appearance-control,.local-badge,.current-settings>div,.fields>.field,.direction-field,.section-divider button,.target-hint,.symbol-entry,.symbol-tags,.form-actions>button,.empty-results .position-hero,.empty-results .plan-placeholder,.jump-to-price,.history-actions button,.history-filter button,.history-empty"],
  ["live", ".greeting,.table-scroll,.results:not(.empty-results) .position-hero,.results:not(.empty-results) .metric,.liquidation,.risk-heading,.risk-item,.metric-disclosure summary,.notice"],
];
const all = groups.map(([, selector]) => selector).join(",");
const reduced = "(prefers-reduced-motion: reduce)", forced = "(forced-colors: active)";
type Subject = {
  el: HTMLElement; id: number; kind: Kind; x: number; y: number; w: number; h: number;
  progress: number; delay: number | null; dx: number; dy: number;
  text?: ReturnType<typeof inkText>; ruler?: ReturnType<typeof outline>; textRect?: Range;
};

export function useBlueprint() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = ref.current, layer = root?.querySelector<HTMLElement>(".draft-layer");
    if (!root || !layer || location.hash || !("IntersectionObserver" in window)
      || matchMedia(reduced).matches || matchMedia(forced).matches) return;
    const brush = typeof Highlight === "function" && CSS.highlights ? new Highlight() : undefined;
    if (brush) CSS.highlights.set("pm-unwritten", brush); else root.dataset.draftFallback = "";
    root.dataset.draft = "on";
    const drawGuides = guides(layer), preferences = [matchMedia(reduced), matchMedia(forced)];
    const subjects = new Map<HTMLElement, Subject>(), complete = new WeakSet<HTMLElement>();
    const nearby = new Set<Subject>(), intro = new Set<Subject>();
    const immediate = new WeakSet<Element>();
    const start = performance.now();
    let ticket = 0, serial = 0, disposed = false, dirty = true, scanNeeded = false, first = true;
    let sx = window.scrollX, sy = window.scrollY;
    function measure(s: Subject) {
      const box = (s.textRect || s.el).getBoundingClientRect();
      s.x = box.left + sx - s.dx; s.y = box.top + sy - s.dy; s.w = box.width; s.h = box.height;
    }
    function finish(s: Subject) {
      s.ruler?.remove(); s.text?.release(); s.textRect = undefined;
      for (const name of ["--spread-x","--spread-y","--unwritten"]) s.el.style.removeProperty(name);
      delete s.el.dataset.draftPhase; delete s.el.dataset.draftKind; delete s.el.dataset.draftP;
      delete s.el.dataset.draftId;
      nearby.delete(s); intro.delete(s); subjects.delete(s.el); complete.add(s.el); io.unobserve(s.el);
    }
    function addAll() {
      const newOnes: Subject[] = [];
      for (const el of root!.querySelectorAll<HTMLElement>(all)) {
        if (subjects.has(el) || complete.has(el) || (el.closest("#parameters,#plan,#history") && immediate.has(el.closest("#parameters,#plan,#history")!))) continue;
        const kind = groups.find(([, selector]) => el.matches(selector))![0];
        const s: Subject = { el, id: ++serial, kind, progress: -1, delay: null, x: 0,y: 0,w: 0,h: 0,dx: 0,dy: 0 };
        if (kind === "copy") { s.textRect = document.createRange(); s.textRect.selectNodeContents(el); }
        measure(s);
        if (!s.w || !s.h) continue;
        subjects.set(el,s); io.observe(el); newOnes.push(s);
        el.dataset.draftId = String(s.id); el.dataset.draftKind = kind; el.dataset.draftPhase = "wire";
        if (kind === "copy" || kind === "piece") s.text = inkText(el,brush);
      }
      if (first) {
        const visible = newOnes.filter(s => s.y - sy < innerHeight && s.y + s.h > sy);
        visible.sort((a,b) => Math.round(a.y / 24) - Math.round(b.y / 24) || a.x - b.x || a.id - b.id);
        visible.forEach((s,i) => { s.delay = 120 + i * 172; intro.add(s); nearby.add(s); });
        first = false;
      }
    }
    function schedule() { if (!disposed && !ticket && !document.hidden) ticket = requestAnimationFrame(paint); }
    function paint(now: number) {
      ticket = 0; if (disposed) return;
      sx = window.scrollX; sy = window.scrollY;
      if (scanNeeded) { scanNeeded = false; addAll(); }
      if (dirty) { for (const s of subjects.values()) measure(s); dirty = false; }
      let liveClock = false, visiblePens = 0, guideOn = false;
      // The native root scroller defines the reachable end (including after a resize).
      const viewport = document.scrollingElement || document.documentElement;
      const vh = viewport.clientHeight, vw = viewport.clientWidth;
      const maxScroll = Math.max(0, viewport.scrollHeight - vh);
      const stroke = Math.max(205, Math.min(420, vh * .48));
      if (atScrollEnd(sy, maxScroll)) {
        // A scrollbar drag, End key, or restored/short page can beat IntersectionObserver.
        // Release only subjects actually in this viewport; skipped middle sections keep their own scroll progress.
        for (const s of subjects.values()) {
          if (s.y < sy + vh && s.y + s.h > sy) finish(s);
        }
      }
      // IntersectionObserver only narrows the set. For lower content progress is geometric,
      // not an intersection-triggered timer: a paused scroll stays on the same drawing.
      for (const s of new Set([...intro, ...nearby])) {
        if (!s.el.isConnected) { finish(s); continue; }
        const y = s.y - sy, x = s.x - sx;
        if (y + s.h < -2) { finish(s); continue; }
        const inView = y < vh && y + s.h > 0;
        const stagger = (s.kind === "shell" ? 0 : 18) + limit(x / vw) * 40;
        const opening = s.delay !== null;
        const p = Math.max(s.progress, opening
          ? openingProgress(now - start, s.delay!, s.kind === "shell" ? 1900 : 1620)
          : scrollProgress(vh - y, maxScroll + vh - s.y, 8 + stagger, stroke));
        if (p >= 1) { finish(s); continue; }
        if (opening) liveClock = true;
        if (!inView && !opening) continue;
        if (Math.abs(p - s.progress) > .0008) {
          s.progress = p; s.el.dataset.draftP = String(Math.round(p*1000));
          const written = limit((p - .43) / .40);
          s.el.dataset.draftPhase = p < .43 ? "wire" : "develop";
          s.text?.write(written);
          if (s.kind === "copy" || s.kind === "piece") {
            const residual = (1 - written) ** 2;
            const dx = residual * (x + s.w / 2 < vw / 2 ? 14 : -14), dy = residual * 9;
            s.dx = s.kind === "copy" ? dx : 0; s.dy = s.kind === "copy" ? dy : 0;
            s.el.style.setProperty("--spread-x", dx.toFixed(2) + "px"); s.el.style.setProperty("--spread-y", dy.toFixed(2) + "px");
            if (!brush) s.el.style.setProperty("--unwritten", (100 - written*100).toFixed(1) + "%");
          }
        }
        if (inView && p > .012 && p < .99) {
          s.ruler ??= outline(layer!,s.id);
          s.ruler.paint(x+s.dx,y+s.dy,s.w,s.h,p,vw,vh);
          visiblePens++;
          if (!guideOn && p > .05 && p < .48) { drawGuides(x+s.dx,y+s.dy,.4 * Math.min(1,p*6)); guideOn = true; }
        } else if (s.ruler) { s.ruler.remove(); s.ruler = undefined; }
      }
      if (!guideOn) drawGuides();
      root!.toggleAttribute("data-pen-visible", visiblePens > 0 || liveClock);
      if (liveClock) schedule();
    }
    const io = new IntersectionObserver(entries => {
      for (const e of entries) {
        const s = subjects.get(e.target as HTMLElement); if (!s) continue;
        if (e.isIntersecting) nearby.add(s);
        else if (e.boundingClientRect.bottom < 0 && (nearby.has(s) || intro.has(s))) finish(s);
        else if (!intro.has(s)) { nearby.delete(s); s.ruler?.remove(); s.ruler = undefined; }
      }
      schedule();
    },{rootMargin:"90px 0px",threshold:0});
    const resized = () => { dirty = true; scanNeeded = true; schedule(); };
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(resized) : null;
    ro?.observe(root);
    const changes = new MutationObserver(records => {
      if (!records.some(r => !layer.contains(r.target) && Array.from(r.addedNodes).concat(Array.from(r.removedNodes)).some(n => n instanceof Element))) return;
      for (const s of subjects.values()) if (!s.el.isConnected) finish(s);
      resized();
    });
    function engage(e: Event) {
      const target = e.target; if (!(target instanceof Element)) return;
      if (target.closest("[data-draft-skip]")) { if(e.type==="click") stop(); return; }
      if (target.closest("a[href^='#']")) { stop(); return; }
      const region = target.closest("#parameters,#plan,#history");
      if (region) immediate.add(region);
      const plan = e.type === "submit" ? root!.querySelector("#plan") : null;
      if (plan) immediate.add(plan);
      for (const s of subjects.values()) if ((region && region.contains(s.el)) || plan?.contains(s.el) || s.el.contains(target)) finish(s);
      schedule();
    }
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") stop(); };
    const restore = (e: PageTransitionEvent) => { if (e.persisted) stop(); };
    const pref = () => { if (preferences.some(q => q.matches)) stop(); };
    const visible = () => { if (!document.hidden) resized(); };
    function stop() {
      if (disposed) return; disposed = true;
      cancelAnimationFrame(ticket); io.disconnect(); ro?.disconnect(); changes.disconnect();
      for (const s of subjects.values()) finish(s);
      layer!.replaceChildren(); delete root!.dataset.draft; delete root!.dataset.draftFallback; delete root!.dataset.penVisible;
      if (brush) CSS.highlights.delete("pm-unwritten");
      window.removeEventListener("scroll",schedule); window.removeEventListener("resize",resized);
      window.visualViewport?.removeEventListener("resize",resized);
      window.removeEventListener("keydown",escape); window.removeEventListener("pageshow",restore);
      window.removeEventListener("hashchange",stop); window.removeEventListener("beforeprint",stop);
      document.removeEventListener("visibilitychange",visible);
      for (const e of ["focusin","pointerdown","click","submit"]) root!.removeEventListener(e,engage,true);
      preferences.forEach(q => q.removeEventListener("change",pref));
    }
    addAll(); schedule();
    changes.observe(root,{subtree:true,childList:true}); preferences.forEach(q => q.addEventListener("change",pref));
    window.addEventListener("scroll",schedule,{passive:true}); window.addEventListener("resize",resized);
    window.visualViewport?.addEventListener("resize",resized);
    window.addEventListener("keydown",escape); window.addEventListener("pageshow",restore);
    window.addEventListener("hashchange",stop); window.addEventListener("beforeprint",stop);
    document.addEventListener("visibilitychange",visible);
    for (const e of ["focusin","pointerdown","click","submit"]) root.addEventListener(e,engage,true);
    void document.fonts?.ready.then(() => { if (!disposed) resized(); });
    return stop;
  },[]);
  return ref;
}
