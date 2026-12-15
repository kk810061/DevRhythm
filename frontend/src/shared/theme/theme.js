import { useSyncExternalStore } from "react";

// A UI preference, not app data. It sits outside the `opportunity_os_` prefix so
// clearLegacyBrowserData() in apiClient.js leaves it alone.
export const THEME_STORAGE_KEY = "devrhythm_theme";
export const THEMES = ["light", "dark"];

// Browser chrome colour per theme; keep in step with the inline script in index.html.
const THEME_COLORS = { light: "#f7f7f5", dark: "#111211" };
const listeners = new Set();
// The theme a running crossfade is switching to; the DOM changes a frame later.
let pendingTheme = null;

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
  if (pendingTheme) return pendingTheme;
  const current = document.documentElement.dataset.theme;
  return isTheme(current) ? current : getInitialTheme();
}

function commitTheme(theme) {
  pendingTheme = null;
  const root = document.documentElement;
  // Hold every element's own transitions for the switch, so hover and press transitions don't
  // also ease the new colours on top of the crossfade. Released two frames later.
  root.classList.add("theme-switching");
  const release = () => root.classList.remove("theme-switching");
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => requestAnimationFrame(release));
  else setTimeout(release, 50);
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", THEME_COLORS[theme]);
  listeners.forEach((listener) => listener());
}

export function applyTheme(theme, { animate = false } = {}) {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  if (animate && !reduce && typeof document.startViewTransition === "function") {
    // The browser swaps the theme in one step and crossfades a snapshot of the old look into the
    // new one on the GPU (timing in theme.css). Easing every element's colours instead meant
    // hundreds of transitions and a full repaint on each frame, which made switching stutter.
    pendingTheme = theme;
    document.startViewTransition(() => commitTheme(theme));
    return;
  }
  // No View Transitions support, or reduced motion: switch instantly.
  commitTheme(theme);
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
