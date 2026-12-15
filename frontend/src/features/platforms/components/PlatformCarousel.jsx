import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { loopOffset, loopSlots, nearestTurn, slotX } from "./carouselLayout.js";

// Must match .pf-tab padding and .pf-tab-inner gap in platforms-page.css.
const TAB_PADDING = 28;
const NAME_GAP = 9;
const TURN_MS = 650;
const easeOut = (t) => 1 - (1 - t) ** 3;
const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Platform picker drawn as a looping carousel. The selected platform sits in the centre, larger
 * and in colour, with two platforms on each side, smaller and greyer the further out they are.
 * Selecting another platform turns the ring the short way round; a platform leaving one end
 * passes behind and comes back in at the other, so the ring never runs out.
 */
export function PlatformCarousel({ platforms, activeId, onSelect, isDark, logoFor, connected }) {
  const n = platforms.length;
  const side = Math.floor((n - 1) / 2);
  const rowRef = useRef(null);
  const tabRefs = useRef([]);
  const activeIndex = Math.max(0, platforms.findIndex((p) => p.id === activeId));

  // The ring's turn, as a fractional tab index. Kept unwrapped so it can keep turning one way.
  const [rotation, setRotation] = useState(activeIndex);
  const rotationRef = useRef(activeIndex);
  const [slots, setSlots] = useState(null);

  // Turn to the selected platform the short way round.
  useEffect(() => {
    const from = rotationRef.current;
    const to = nearestTurn(from, activeIndex, n);
    if (Math.abs(to - from) < 1e-3) return undefined;
    if (prefersReducedMotion()) {
      rotationRef.current = to;
      setRotation(to);
      return undefined;
    }
    let frame = 0;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / TURN_MS);
      rotationRef.current = from + (to - from) * easeOut(t);
      setRotation(rotationRef.current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [activeIndex, n]);

  // Size the slots for the widest platform name and the row's width. Runs again when the
  // window width or the fonts change.
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return undefined;
    const measure = () => {
      // A collapsed name keeps its full scrollWidth, so a logo-only tab still measures its full size.
      const logoWidth = (tabRefs.current[0]?.querySelector("img")?.offsetWidth || 19) + TAB_PADDING;
      const widest = Math.max(
        logoWidth,
        ...tabRefs.current.map((el) => {
          const name = el?.querySelector(".pf-tab-name")?.scrollWidth || 0;
          return logoWidth + (name ? NAME_GAP + name : 0);
        }),
      );
      setSlots(loopSlots({ widest, logoWidth, n, rowWidth: row.clientWidth }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    document.fonts?.ready.then(measure).catch(() => {});
    return () => observer.disconnect();
  }, [n]);

  const onKeyDown = (event) => {
    const moves = { ArrowLeft: activeIndex - 1, ArrowRight: activeIndex + 1, Home: 0, End: n - 1 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    const next = platforms[(moves[event.key] + n) % n];
    onSelect(next.id);
    requestAnimationFrame(() => rowRef.current?.querySelector(".pf-tab.is-active")?.focus());
  };

  return (
    <div
      ref={rowRef}
      className={`pf-tabs${slots ? " is-ready" : ""}`}
      role="tablist"
      aria-label="Platforms"
      onKeyDown={onKeyDown}
    >
      {platforms.map((p, i) => {
        const offset = loopOffset(i, rotation, n);
        const distance = Math.abs(offset);
        const selected = i === activeIndex;
        // Fades out over the last half step, so a platform is unseen as it passes behind.
        const fade = Math.min(1, Math.max(0, (side + 0.5 - distance) / 0.5));
        const compact = slots ? distance >= slots.compactFrom - 0.5 : false;
        return (
          <button
            key={p.id}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            className={`pf-tab${distance < 0.5 ? " is-active" : ""}${compact ? " is-compact" : ""}`}
            style={{
              "--tab-color": isDark ? p.darkColor : p.color,
              "--o": offset,
              "--d": distance,
              "--tx": `${slots ? slotX(offset, slots.xs) : 0}px`,
              "--pop": Math.max(0, 1 - distance),
              "--fade": fade,
              zIndex: Math.round((side + 1 - distance) * 10),
              pointerEvents: fade < 0.5 ? "none" : undefined,
            }}
            onClick={() => onSelect(p.id)}
            title={compact ? p.name : undefined}
          >
            <span className="pf-tab-inner">
              <img src={logoFor(p)} alt="" loading="lazy" />
              <span className="pf-tab-name">{p.name}</span>
            </span>
            {connected[p.id] ? null : <span className="visually-hidden">(not connected)</span>}
          </button>
        );
      })}
    </div>
  );
}
