import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, RotateCw, Link2 } from "lucide-react";
import { useAppContext } from "../../shared/context/AppContext.jsx";
import { useTheme } from "../../shared/theme/theme.js";
import { fetchPlatformDetails, getCachedPlatformDetails } from "../../shared/services/platformDetailsService.js";
import { PLATFORMS, PLATFORM_IDS, platformLogo, readHandles } from "./platformMeta.js";
import { LeetCodeView } from "./components/LeetCodeView.jsx";
import { CodeforcesView } from "./components/CodeforcesView.jsx";
import { CodeChefView } from "./components/CodeChefView.jsx";
import { GfgView } from "./components/GfgView.jsx";
import { GitHubView } from "./components/GitHubView.jsx";
import { PlatformCarousel } from "./components/PlatformCarousel.jsx";
import "./platforms-page.css";


/* ------------------------------ Platform views ------------------------------ */

const VIEWS = {
  leetcode: LeetCodeView,
  codeforces: CodeforcesView,
  codechef: CodeChefView,
  geeksforgeeks: GfgView,
  github: GitHubView,
};

/* ---------------------------------- Page ---------------------------------- */

export function PlatformsPage() {
  const { profile, setActivePage } = useAppContext();
  const { isDark } = useTheme();

  const handles = readHandles(profile);

  // A link can open a specific tab with /platforms?tab=<id>; otherwise start on the first connected platform.
  const [activeId, setActiveIdState] = useState(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("tab");
    if (PLATFORM_IDS.includes(fromUrl)) return fromUrl;
    return PLATFORMS.find((p) => handles[p.id])?.id || PLATFORMS[0].id;
  });
  const setActiveId = (id) => {
    setActiveIdState(id);
    window.history.replaceState(window.history.state, "", `/platforms?tab=${id}`);
  };
  const platform = PLATFORMS.find((p) => p.id === activeId);
  const handle = handles[activeId];

  const key = `${activeId}:${handle.toLowerCase()}`;
  const [results, setResults] = useState({});
  const requested = useRef(new Set());
  const entry = results[key] || {};
  const data = entry.data || getCachedPlatformDetails(activeId, handle);
  const error = entry.error || "";
  // No data and no error yet means the first request for this tab is in flight.
  const loading = Boolean(handle) && (entry.loading || (!data && !error));

  const runFetch = useCallback((platformId, platformHandle, force) => {
    const resultKey = `${platformId}:${platformHandle.toLowerCase()}`;
    fetchPlatformDetails(platformId, platformHandle, { force }).then((result) => {
      setResults((prev) => ({
        ...prev,
        [resultKey]: result.success
          ? { data: result.data, error: "", loading: false }
          : { data: prev[resultKey]?.data, error: result.error, loading: false },
      }));
    });
  }, []);

  useEffect(() => {
    if (!handle || requested.current.has(key) || getCachedPlatformDetails(activeId, handle)) return;
    requested.current.add(key);
    runFetch(activeId, handle, false);
  }, [activeId, handle, key, runFetch]);

  const refresh = () => {
    if (!handle) return;
    setResults((prev) => ({ ...prev, [key]: { data, error: "", loading: true } }));
    runFetch(activeId, handle, true);
  };

  const color = isDark ? platform.darkColor : platform.color;
  const logoFor = (p) => platformLogo(p, isDark);
  const View = VIEWS[activeId];

  return (
    <main className="page-content platforms-page" style={{ "--pc": color }}>
      <h1 className="visually-hidden">Platform Stats</h1>
      <PlatformCarousel
        platforms={PLATFORMS}
        activeId={activeId}
        onSelect={setActiveId}
        isDark={isDark}
        logoFor={logoFor}
        connected={handles}
      />

      <div className="pf-body" role="tabpanel" aria-label={`${platform.name} statistics`}>
        {!handle ? (
          <div className="pf-empty">
            <img src={logoFor(platform)} alt="" />
            <h2>Connect your {platform.name} handle</h2>
            <p>Add your {platform.name} username on your Profile page to see its stats here.</p>
            <button type="button" className="pf-btn" onClick={() => setActivePage("profile")}>
              <Link2 size={13} /> Go to Profile
            </button>
          </div>
        ) : (
          <>
            <div className="pf-identity">
              <div className="pf-identity-main">
                {data?.avatar ? <img className="pf-avatar" src={data.avatar} alt="" /> : <img className="pf-avatar pf-avatar--logo" src={logoFor(platform)} alt="" />}
                <div>
                  <h2>{data?.name || handle}</h2>
                  <span className="pf-handle">@{data?.handle || handle}{data?.bio ? ` · ${data.bio}` : ""}</span>
                </div>
              </div>
              <div className="pf-identity-actions">
                {data?.syncedAt ? <span className="pf-synced">Updated {new Date(data.syncedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span> : null}
                <button type="button" className="pf-btn" onClick={refresh} disabled={loading}>
                  <RotateCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
                </button>
                <a className="pf-btn" href={platform.url(handle)} target="_blank" rel="noreferrer">
                  Profile <ExternalLink size={12} />
                </a>
              </div>
            </div>

            {error ? (
              <div className="pf-error" role="alert">
                <span>{error}</span>
                <button type="button" className="pf-btn" onClick={refresh}>Try again</button>
              </div>
            ) : null}

            {data ? <View d={data} /> : loading ? <PlatformSkeleton /> : null}
          </>
        )}
      </div>
    </main>
  );
}

function PlatformSkeleton() {
  return (
    <div className="pf-skeleton" aria-busy="true" aria-label="Loading platform statistics">
      <div className="pf-stats">
        {Array.from({ length: 8 }, (_, i) => <div key={i} className="pf-stat pf-shimmer" />)}
      </div>
      <div className="pf-panel pf-panel--wide pf-shimmer" style={{ height: 210 }} />
    </div>
  );
}
