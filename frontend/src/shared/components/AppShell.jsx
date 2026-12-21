import { Moon, Sun, UserRound } from "lucide-react";
import { FlowButton } from "../../components/ui/FlowButton.jsx";
import PillNav from "../../components/ui/PillNav.jsx";
import { useAppContext } from "../context/AppContext.jsx";
import { useTheme } from "../theme/theme.js";
import { ConnectionBanner } from "./ConnectionBanner.jsx";
import { avatarSrc } from "../avatars.js";

const brandLogo = `${import.meta.env.BASE_URL}devrhythm-growth-logo.png`;

export function AppShell({ navigation, activePage, onNavigate, children }) {
  const {
    profile,
    user,
    isSessionLoading,
    openAuthPage,
  } = useAppContext();
  const { isDark, toggleTheme } = useTheme();

  const profileImage = avatarSrc(profile.profileImage || user?.profileImage, user?._id);

  const pageHref = (id) => (id === "overview" ? "/" : `/${id}`);
  const pillItems = navigation.map(({ id, label, icon: Icon, badge }) => ({
    id,
    label,
    href: pageHref(id),
    icon: <Icon aria-hidden="true" />,
    ariaLabel: badge !== undefined ? `${label}, ${badge} notifications` : undefined,
  }));

  // Real links so middle-click and Ctrl/Cmd-click still open a new tab; plain clicks stay in the app.
  const handlePillClick = (item, _index, event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigate(item.id);
  };

  return (
    <div className="app-shell">

      <a href="#main-content" className="skip-to-content">
        Skip to main content
      </a>

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {`Current page: ${activePage}`}
      </div>

      <header className="site-nav-shell" role="banner">
        <button className="site-brand" onClick={() => onNavigate("overview")} type="button" aria-label="DevRhythm home">
          <span className="brand-mark"><img src={brandLogo} width="32" height="32" alt="" aria-hidden="true" /></span>
          <span>DevRhythm</span>
        </button>

        <div className="site-pill-nav">
          <PillNav
            items={pillItems}
            activeHref={pageHref(activePage)}
            onItemClick={handlePillClick}
            theme={isDark ? "dark" : "light"}
            itemStyle="plain"
            surface="none"
            hoverEffect="dot"
            indicator="pill"
            ariaLabel="Main navigation"
          />
        </div>

        <div className="site-nav-auth">
          <button
            type="button"
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
            aria-pressed={isDark}
            title={isDark ? "Light theme" : "Dark theme"}
          >
            {isDark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
          </button>
          {user ? (
            <button
              className="nav-profile-button"
              onClick={() => onNavigate("profile")}
              aria-label={`View user profile for ${profile.name || "User"}`}
              title="Profile"
              type="button"
              aria-current={activePage === "profile" ? "page" : undefined}
            >
              <span className="avatar" aria-hidden="true">
                <img src={profileImage} alt="" />
              </span>
            </button>
          ) : isSessionLoading ? (
            // Still checking a saved sign-in: hold the avatar's place rather than offer to sign in.
            <span className="nav-profile-button nav-profile-pending" aria-hidden="true" />
          ) : (
            <FlowButton text="Sign In / Register" icon={UserRound} onClick={openAuthPage} className="nav-auth-flow" />
          )}
        </div>
      </header>

      <main className="main-area" id="main-content" tabIndex="-1" role="main">
        <ConnectionBanner />
        {children}
      </main>
    </div>
  );
}
