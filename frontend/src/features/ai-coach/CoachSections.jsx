import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

/**
 * AI Coach's features as a list of headings, with at most one open at a time.
 * Each section is `{ id, title, hint, icon, Content }`. `Content` is first rendered when its
 * heading is opened, and stays mounted after that so closing it doesn't interrupt its work.
 */
export function CoachSections({ sections }) {
  const [openId, setOpenId] = useState(null);
  const [visited, setVisited] = useState([]);
  const listRef = useRef(null);

  // Closing a long section above the new one can push it out of view, so once both have
  // finished moving, the open heading goes to the top of the card.
  useEffect(() => {
    const section = openId && listRef.current?.querySelector(`[data-section="${openId}"]`);
    if (!section) return undefined;
    let isCurrent = true;
    const moves = listRef.current.getAnimations({ subtree: true }).filter((move) => move.transitionProperty === "grid-template-rows");
    Promise.allSettled(moves.map((move) => move.finished)).then(() => {
      const list = listRef.current;
      if (!isCurrent || !list) return;
      list.parentElement.scrollTo({ top: section.offsetTop - list.offsetTop, behavior: "smooth" });
    });
    return () => { isCurrent = false; };
  }, [openId]);

  const toggle = (id) => {
    setOpenId((current) => (current === id ? null : id));
    setVisited((ids) => (ids.includes(id) ? ids : [...ids, id]));
  };

  return (
    <div ref={listRef} className="ai-sections">
      {sections.map(({ id, title, hint, icon: Icon, Content }) => {
        const isOpen = id === openId;
        return (
          <section key={id} data-section={id} className={`ai-section ${isOpen ? "is-open" : ""}`}>
            <h3 className="ai-section-head">
              <button
                type="button"
                id={`ai-${id}-heading`}
                onClick={() => toggle(id)}
                aria-expanded={isOpen}
                aria-controls={`ai-${id}-panel`}
              >
                <Icon size={18} aria-hidden="true" />
                <span className="ai-section-title">
                  {title}
                  <span className="ai-section-hint">{hint}</span>
                </span>
                <ChevronDown size={18} className="ai-section-chevron" aria-hidden="true" />
              </button>
            </h3>
            <div id={`ai-${id}-panel`} className="ai-section-panel" role="region" aria-labelledby={`ai-${id}-heading`}>
              <div className="ai-section-clip">
                <div className="ai-section-body">{visited.includes(id) ? <Content /> : null}</div>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

export function CoachSkeleton({ label }) {
  return (
    <div className="ai-skeleton" role="status" aria-label={label}>
      <div className="skeleton-shimmer" style={{ width: "55%", height: 28 }} />
      <div className="skeleton-shimmer" style={{ width: "80%", height: 14 }} />
      <div className="skeleton-shimmer" style={{ width: "70%", height: 14 }} />
      <div className="skeleton-shimmer" style={{ height: 130 }} />
    </div>
  );
}
