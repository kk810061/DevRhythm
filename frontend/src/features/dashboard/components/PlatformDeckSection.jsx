import { useEffect, useRef, useState } from "react";
import FanDeckCard from "../../../components/ui/fan-deck-card.jsx";
import { useAppContext } from "../../../shared/context/AppContext.jsx";
import { useTheme } from "../../../shared/theme/theme.js";
import { PLATFORMS, platformLogo, readHandles } from "../../platforms/platformMeta.js";

/** Platforms the app connects to: a centred fan deck of their cards, with their names underneath. */
export function PlatformDeckSection() {
  const { profile, setActivePage } = useAppContext();
  const { isDark } = useTheme();
  const handles = readHandles(profile);

  // The card under the pointer lights up its name below; the names don't drive the deck.
  const [deckHover, setDeckHover] = useState(null);

  // The deck starts as a pile and fans out the first time it scrolls into view, then stays open
  // until the page is reloaded.
  const stageRef = useRef(null);
  const [dealt, setDealt] = useState(false);
  useEffect(() => {
    const el = stageRef.current;
    if (!el || dealt) return undefined;
    if (typeof IntersectionObserver === "undefined") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- no observer to wait on, so open straight away
      setDealt(true);
      return undefined;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setDealt(true);
          io.disconnect();
        }
      },
      { threshold: 0.45 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [dealt]);

  const openPlatform = (id) => setActivePage("platforms", { search: `?tab=${id}` });

  const cards = PLATFORMS.map((p) => ({
    id: p.id,
    title: p.name,
    meta: handles[p.id] ? `@${handles[p.id]}` : "Not connected",
    blurb: p.tagline,
    tint: isDark ? p.darkColor : p.color,
    art: <img className="platform-deck-logo" src={platformLogo(p, isDark)} alt="" draggable={false} />,
  }));

  return (
    <section className="platform-deck-section" aria-labelledby="platform-deck-heading">
      <div className="platform-deck-copy">
        <h2 id="platform-deck-heading">Platforms you can connect</h2>
        <p>Pick a platform to see its full stats.</p>
      </div>

      <div className="platform-deck-stage" ref={stageRef} data-dealt={dealt || undefined}>
        <FanDeckCard
          cards={cards}
          label="Connectable platforms"
          theme={isDark ? "night" : "paper"}
          alwaysOpen={dealt}
          fixed
          showControls={false}
          onHoverChange={setDeckHover}
          onPick={(card) => openPlatform(card.id)}
        />
      </div>

      <ul className="platform-deck-list">
        {PLATFORMS.map((p) => {
          const isFocus = p.id === deckHover;
          return (
            <li key={p.id}>
              <button
                type="button"
                className={`platform-deck-name${isFocus ? " is-focus" : ""}`}
                style={{ "--platform-color": isDark ? p.darkColor : p.color }}
                onClick={() => openPlatform(p.id)}
              >
                <span className="platform-deck-name-label">{p.name}</span>
                <span className="platform-deck-name-status">
                  {handles[p.id] ? `@${handles[p.id]}` : "Not connected"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
