// Platforms DevRhythm can connect to, in the order they appear across the app.
export const PLATFORMS = [
  { id: "leetcode", name: "LeetCode", tagline: "Interview problems", color: "#f59e0b", darkColor: "#fbbf24", logo: "leetcode/f59e0b", url: (h) => `https://leetcode.com/u/${h}` },
  { id: "codeforces", name: "Codeforces", tagline: "Rated contests", color: "#2563eb", darkColor: "#60a5fa", logo: "codeforces/2563eb", url: (h) => `https://codeforces.com/profile/${h}` },
  { id: "codechef", name: "CodeChef", tagline: "Contests and stars", color: "#b45309", darkColor: "#f59e0b", logo: "codechef/b45309", url: (h) => `https://www.codechef.com/users/${h}` },
  { id: "geeksforgeeks", name: "GeeksforGeeks", tagline: "Practice track", color: "#059669", darkColor: "#34d399", logo: "geeksforgeeks/059669", url: (h) => `https://www.geeksforgeeks.org/user/${h}/` },
  { id: "github", name: "GitHub", tagline: "Open source", color: "#7c3aed", darkColor: "#a78bfa", logo: "github/171717", darkLogo: "github/f5f5f5", url: (h) => `https://github.com/${h}` },
];

export const PLATFORM_IDS = PLATFORMS.map((p) => p.id);

// What a platform username may contain; an empty value means "not connected".
export const HANDLE_PATTERN = /^[A-Za-z0-9_.-]*$/;

export function platformLogo(platform, isDark) {
  return `https://cdn.simpleicons.org/${isDark && platform.darkLogo ? platform.darkLogo : platform.logo}`;
}

export function readHandles(profile) {
  const h = profile?.platformHandles || {};
  return {
    leetcode: (h.leetcode || "").trim(),
    codeforces: (h.codeforces || "").trim(),
    codechef: (h.codechef || "").trim(),
    geeksforgeeks: (h.geeksforgeeks || h.gfg || "").trim(),
    github: (h.github || "").trim(),
  };
}
