import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronDown, Link2, UserRound } from "lucide-react";
import { EmptyState } from "../../shared/components/EmptyState.jsx";
import { useAppContext } from "../../shared/context/AppContext.jsx";
import { readHandles } from "../platforms/platformMeta.js";
import { CoachSections, CoachSkeleton } from "./CoachSections.jsx";
import { WeekSummary } from "./WeekSummary.jsx";
import "./ai-coach.css";

// Each AI feature is one entry here; the card lists them and opens one at a time.
const SECTIONS = [
  {
    id: "week",
    title: "Your week summary",
    hint: "What went well, what needs attention and what to do next",
    icon: CalendarDays,
    Content: WeekSummary,
  },
];

/** The AI Coach logo: practice bars rising to a spark. */
function CoachMark({ size = 26 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" fill="currentColor" aria-hidden="true">
      <rect x="3" y="14" width="4" height="9" rx="2" />
      <rect x="10" y="9" width="4" height="14" rx="2" />
      <rect x="17" y="15" width="4" height="8" rx="2" />
      <path d="M19 1.5c.6 3.2 1.8 4.4 5 5-3.2.6-4.4 1.8-5 5-.6-3.2-1.8-4.4-5-5 3.2-.6 4.4-1.8 5-5Z" />
    </svg>
  );
}

/**
 * AI Coach: a logo in the bottom-right corner of every page that grows into a card, and shrinks
 * back into the logo. Both are one element that changes size; see ai-coach.css for the motion.
 * Collapsing only hides the card's content, so a review that is being written carries on, and
 * it stays as it was when moving between pages.
 */
export function AiCoachWidget() {
  const [isOpen, setIsOpen] = useState(false);
  // Nothing loads until the card is first opened.
  const [wasOpened, setWasOpened] = useState(false);
  const cardRef = useRef(null);
  const logoRef = useRef(null);

  // Whichever of the two is showing gets the focus, but not when the page first loads.
  useEffect(() => {
    if (!wasOpened) return;
    (isOpen ? cardRef : logoRef).current?.focus({ preventScroll: true });
  }, [isOpen, wasOpened]);

  const open = () => {
    setWasOpened(true);
    setIsOpen(true);
  };
  const collapse = () => setIsOpen(false);

  return (
    <div
      className={`ai-coach ${isOpen ? "is-open" : ""}`}
      onKeyDown={(event) => { if (event.key === "Escape" && isOpen) collapse(); }}
    >
      <button
        ref={logoRef}
        type="button"
        className="ai-logo"
        onClick={open}
        aria-label="Open AI Coach"
        title="AI Coach"
        aria-expanded={isOpen}
        aria-controls="ai-coach-card"
      >
        <CoachMark />
      </button>

      <section ref={cardRef} id="ai-coach-card" className="ai-card" role="dialog" aria-labelledby="ai-coach-title" tabIndex={-1}>
        <header className="ai-card-head">
          <h2 id="ai-coach-title">AI Coach</h2>
          <button type="button" className="ai-card-button" onClick={collapse} aria-label="Collapse AI Coach" title="Collapse">
            <ChevronDown size={19} aria-hidden="true" />
          </button>
        </header>
        <div className="ai-card-body">
          {wasOpened ? <CoachContent onLeave={collapse} /> : null}
        </div>
      </section>
    </div>
  );
}

function CoachContent({ onLeave }) {
  const { user, profile, isSessionLoading, openAuthPage, setActivePage } = useAppContext();
  const isConnected = Object.values(readHandles(profile)).some(Boolean);

  if (isSessionLoading) return <CoachSkeleton label="Loading AI Coach" />;
  if (!user) {
    return (
      <EmptyState
        compact
        icon={CoachMark}
        title="Sign in to use AI Coach"
        message="AI Coach reviews your own practice, so it needs your account."
        actionLabel="Sign in"
        actionIcon={UserRound}
        onAction={openAuthPage}
      />
    );
  }
  if (!isConnected) {
    return (
      <EmptyState
        compact
        icon={CoachMark}
        title="Connect a platform first"
        message="Add at least one username on your Profile page so there is practice to review."
        actionLabel="Go to Profile"
        actionIcon={Link2}
        onAction={() => {
          onLeave();
          setActivePage("profile");
        }}
      />
    );
  }
  // Keyed by account, so switching accounts never shows the previous one's summary.
  return <CoachSections key={user._id} sections={SECTIONS} />;
}
