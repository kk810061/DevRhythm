import { useRef, useState } from "react";
import "./fan-deck-card.css";

/**
 * Fan Deck
 * A stack of cards that behaves like a hand of them. Rest, and it's a tidy
 * pile with the top card showing. Reach for it and the cards fan out in an
 * arc so you can see them all; the one you're over lifts. Swipe or use the
 * arrow keys to deal through them.
 *
 * Ported from the TypeScript/Tailwind original to plain JSX + CSS for this app,
 * with three additions:
 *  - onPick(card): when given, clicking a card calls it instead of bringing the card to the top.
 *  - onHoverChange(id | null): reports the card under the pointer or keyboard focus.
 *  - highlightId: lifts a card (and fans the hand) from outside, e.g. a linked list of names.
 *  - alwaysOpen: keep the hand fanned instead of folding back into a pile.
 *  - showControls: hide the previous/next buttons and caption under the hand.
 *  - fixed: lay the cards out left to right in the order given and never reorder them
 *    (no dealing, swiping or bringing to the top). Each card sits on top of the one to its left.
 *
 * Card shape: { id, title, meta, blurb?, art, tint }
 */
export function FanDeckCard({
  cards,
  label = "Card deck",
  theme = "paper",
  motion = "full",
  className = "",
  onPick,
  onHoverChange,
  onTopChange,
  highlightId = null,
  alwaysOpen = false,
  showControls = true,
  fixed = false,
}) {
  const [order, setOrder] = useState(() => cards.map((c) => c.id)); // order[0] is on top
  const [open, setOpen] = useState(false);
  const [over, setOver] = useState(null);
  const [lifting, setLifting] = useState(null);
  const swipe = useRef(null);
  const n = cards.length;
  const reduced = () =>
    motion === "reduced" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const hover = (id) => {
    setOver(id);
    onHoverChange?.(id);
  };

  /** Bring a card to the top: it lifts clear of the hand first, then tucks in. */
  const toTop = (id) => {
    if (fixed || !id || order[0] === id || lifting) return;
    const next = [id, ...order.filter((x) => x !== id)];
    onTopChange?.(id);
    if (reduced()) {
      setOrder(next);
      return;
    }
    setLifting(id);
    window.setTimeout(() => setOrder(next), 230);
    window.setTimeout(() => setLifting(null), 560);
  };
  const deal = (dir) => toTop(dir === 1 ? order[1] : order[n - 1]);

  const onKey = (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      deal(1);
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      deal(-1);
    }
  };

  const shownOver = over ?? highlightId;
  const top = cards.find((c) => c.id === order[0]);

  return (
    <section
      className={`fd fd--${theme} ${className}`}
      data-motion={motion}
      data-open={alwaysOpen || open || Boolean(highlightId) || undefined}
      aria-label={label}
      onPointerEnter={(e) => {
        if (e.pointerType !== "touch") setOpen(true);
      }}
      onPointerLeave={() => {
        setOpen(false);
        hover(null);
      }}
      onFocus={() => setOpen(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setOpen(false);
          hover(null);
        }
      }}
      onKeyDown={onKey}
    >
      <div
        className="fd__hand"
        onPointerDown={(e) => {
          swipe.current = { x: e.clientX, t: e.timeStamp };
        }}
        onPointerUp={(e) => {
          const s = swipe.current;
          swipe.current = null;
          if (!s) return;
          const dx = e.clientX - s.x;
          if (Math.abs(dx) > 40 && e.timeStamp - s.t < 600) {
            swipe.current = { swiped: true };
            deal(dx < 0 ? 1 : -1);
          }
        }}
      >
        {cards.map((c, p) => {
          // Fixed: given order runs left to right. Otherwise the top card is on the right and
          // deeper cards fan to the left, so each one's left corner and title show.
          const i = fixed ? n - 1 - p : order.indexOf(c.id);
          const f = n > 1 ? 0.5 - i / (n - 1) : 0;
          const lift = lifting === c.id;
          const isTop = i === 0;
          return (
            <button
              key={c.id}
              type="button"
              className="fd__card"
              data-top={isTop || undefined}
              data-over={shownOver === c.id || undefined}
              data-lift={lift || undefined}
              style={{
                "--i": i,
                "--f": f,
                "--a": Math.abs(f),
                "--r": `${(i % 2 ? -1 : 1) * i * 1.5}deg`,
                "--tint": c.tint,
                // Layering never changes on hover: the pointed-at card rises within its own layer.
                zIndex: lift ? 100 : n - i,
              }}
              onPointerEnter={() => hover(c.id)}
              onPointerLeave={() => {
                if (over === c.id) hover(null);
              }}
              onFocus={() => hover(c.id)}
              onClick={() => {
                if (swipe.current?.swiped) {
                  swipe.current = null;
                  return;
                }
                if (onPick) onPick(c);
                else toTop(c.id);
              }}
              aria-current={isTop || undefined}
              aria-label={onPick ? `Open ${c.title}` : isTop ? `${c.title}, ${c.meta}. On top.` : `Bring ${c.title} to the top`}
              tabIndex={fixed || isTop ? 0 : -1}
            >
              {/* The button stays in place as the hit area; only the face lifts, so hover never flickers. */}
              <span className="fd__face">
                <span className="fd__art" aria-hidden="true">
                  {c.art}
                </span>
                <span className="fd__body">
                  <span className="fd__meta">{c.meta}</span>
                  <span className="fd__title">{c.title}</span>
                  {c.blurb ? <span className="fd__blurb">{c.blurb}</span> : null}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {showControls && (
      <div className="fd__ctl">
        <button type="button" onClick={() => deal(-1)} aria-label="Previous card">
          ←
        </button>
        <span aria-live="polite">
          {top?.title} · {cards.findIndex((c) => c.id === order[0]) + 1} of {n}
        </span>
        <button type="button" onClick={() => deal(1)} aria-label="Next card">
          →
        </button>
      </div>
      )}
    </section>
  );
}

export default FanDeckCard;
