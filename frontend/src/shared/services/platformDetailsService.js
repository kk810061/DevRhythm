const API_BASE = import.meta.env.VITE_API_URL || "";

// The backend route segment for each platform id used in the app.
const ROUTE_SEGMENT = {
  leetcode: "leetcode",
  codeforces: "codeforces",
  codechef: "codechef",
  geeksforgeeks: "gfg",
  github: "github",
};

const memoryCache = new Map();

export function getCachedPlatformDetails(platform, handle) {
  return memoryCache.get(`${platform}:${(handle || "").toLowerCase()}`) || null;
}

export async function fetchPlatformDetails(platform, handle, { force = false } = {}) {
  const segment = ROUTE_SEGMENT[platform];
  const cleanHandle = (handle || "").trim();
  if (!segment || !cleanHandle) return { success: false, error: "No handle connected for this platform." };

  const key = `${platform}:${cleanHandle.toLowerCase()}`;
  if (!force && memoryCache.has(key)) return { success: true, data: memoryCache.get(key) };

  const url = `${API_BASE}/api/platforms/${segment}/${encodeURIComponent(cleanHandle)}/details${force ? "?force=true" : ""}`;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) {
      return { success: false, error: data.error || `Request failed with status ${response.status}.` };
    }
    memoryCache.set(key, data);
    return { success: true, data };
  } catch (err) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      return { success: false, error: "The platform took too long to respond. Please try again." };
    }
    return { success: false, error: `Network request failed: ${err.message}.` };
  }
}

// Cumulative calendar across every connected platform: [{ date, count, submissions, problemCount, platforms, solvedUnknown? }].
export async function fetchCombinedActivity(handles = {}, { force = false } = {}) {
  const params = new URLSearchParams();
  const map = {
    leetcode: handles.leetcode,
    codeforces: handles.codeforces,
    codechef: handles.codechef,
    gfg: handles.geeksforgeeks || handles.gfg,
    github: handles.github,
  };
  for (const [key, value] of Object.entries(map)) {
    const clean = (value || "").trim();
    if (clean) params.set(key, clean);
  }
  if (![...params.keys()].length) return { success: false, error: "No platform handles connected." };
  if (force) params.set("force", "true");

  try {
    const response = await fetch(`${API_BASE}/api/platforms/activity?${params}`, {
      signal: AbortSignal.timeout ? AbortSignal.timeout(45000) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) {
      return { success: false, error: data.error || `Request failed with status ${response.status}.` };
    }
    return { success: true, data };
  } catch (err) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      return { success: false, error: "The platforms took too long to respond. Please try again." };
    }
    return { success: false, error: `Network request failed: ${err.message}.` };
  }
}
