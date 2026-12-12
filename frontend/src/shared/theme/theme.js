import { useSyncExternalStore } from "react";

// A UI preference, not app data. It sits outside the `opportunity_os_` prefix so
// clearLegacyBrowserData() in apiClient.js leaves it alone.
export const THEME_STORAGE_KEY = "devrhythm_theme";
export const THEMES = ["light", "dark"];

// Browser chrome colour per theme; keep in step with the inline script in index.html.
const THEME_COLORS = { light: "#f7f7f5", dark: "#111211" };
const TRANSITION_MS = 220;

const listeners = new Set();
let transitionTimer;

const isTheme = (value) => THEMES.includes(value);

export function getStoredTheme() {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(value) ? value : null;
  } catch {
    return null;
  }
}

export function getSystemTheme() {
  if (typeof window === "undefined" || !window.matchMedia) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

// The explicit choice wins; otherwise follow the OS.
export function getInitialTheme() {
  return getStoredTheme() ?? getSystemTheme();
}

export function getTheme() {
  if (typeof document === "undefined") return "light";
  const current = document.documentElement.dataset.theme;
  return isTheme(current) ? current : getInitialTheme();
}

export function applyTheme(theme, { animate = false } = {}) {
  const root = document.documentElement;
  if (animate) {
    // Colours ease only while switching, so normal interactions keep their own timing.
    // The CSS rule for this class sits behind prefers-reduced-motion: no-preference.
    root.classList.add("theme-transition");
    clearTimeout(transitionTimer);
    transitionTimer = setTimeout(() => root.classList.remove("theme-transition"), TRANSITION_MS + 40);
  }
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", THEME_COLORS[theme]);
  listeners.forEach((listener) => listener());
}

export function setTheme(theme) {
  if (!isTheme(theme)) return;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Storage can be unavailable (private mode); the choice still applies for this visit.
  }
  applyTheme(theme, { animate: true });
}

export function toggleTheme() {
  setTheme(getTheme() === "dark" ? "light" : "dark");
}

function subscribe(listener) {
  listeners.add(listener);
  const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
  // Follow OS changes only while the user has not picked a theme themselves.
  const onSystemChange = () => {
    if (!getStoredTheme()) applyTheme(getSystemTheme(), { animate: true });
  };
  mq?.addEventListener("change", onSystemChange);
  return () => {
    listeners.delete(listener);
    mq?.removeEventListener("change", onSystemChange);
  };
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getTheme, () => "light");
  return { theme, isDark: theme === "dark", setTheme, toggleTheme };
}
