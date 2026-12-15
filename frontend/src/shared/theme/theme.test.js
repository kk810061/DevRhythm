import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { THEME_STORAGE_KEY, applyTheme, getInitialTheme, getTheme, setTheme, toggleTheme } from "./theme.js";

// Vitest runs in Node here, so stand in for the few browser APIs the module touches.
function stubBrowser({ stored = null, systemDark = false } = {}) {
  const store = new Map(stored ? [[THEME_STORAGE_KEY, stored]] : []);
  const meta = { content: "", setAttribute(_name, value) { this.content = value; } };
  const root = {
    dataset: {},
    style: {},
    classList: { add: vi.fn(), remove: vi.fn() },
  };
  vi.stubGlobal("localStorage", {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  });
  vi.stubGlobal("window", {
    matchMedia: (query) => ({
      matches: query === "(prefers-color-scheme: dark)" && systemDark,
      addEventListener() {},
      removeEventListener() {},
    }),
  });
  vi.stubGlobal("document", {
    documentElement: root,
    querySelector: (selector) => (selector === 'meta[name="theme-color"]' ? meta : null),
  });
  return { store, root, meta };
}

describe("theme", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("follows the OS preference when the user has not chosen", () => {
    stubBrowser({ systemDark: true });
    expect(getInitialTheme()).toBe("dark");
    stubBrowser({ systemDark: false });
    expect(getInitialTheme()).toBe("light");
  });

  it("prefers the stored choice over the OS preference", () => {
    stubBrowser({ stored: "light", systemDark: true });
    expect(getInitialTheme()).toBe("light");
  });

  it("ignores an unknown stored value", () => {
    stubBrowser({ stored: "sepia", systemDark: true });
    expect(getInitialTheme()).toBe("dark");
  });

  it("applies the theme to the root element and browser chrome colour", () => {
    const { root, meta } = stubBrowser();
    applyTheme("dark");
    expect(root.dataset.theme).toBe("dark");
    expect(root.style.colorScheme).toBe("dark");
    expect(meta.content).toBe("#111211");
    // Element transitions are held for the switch and released shortly after.
    expect(root.classList.add).toHaveBeenCalledWith("theme-switching");
    vi.runAllTimers();
    expect(root.classList.remove).toHaveBeenCalledWith("theme-switching");
  });

  it("stores an explicit choice under a key the legacy cleanup keeps", () => {
    const { store, root } = stubBrowser();
    setTheme("dark");
    expect(store.get(THEME_STORAGE_KEY)).toBe("dark");
    expect(THEME_STORAGE_KEY.startsWith("opportunity_os_")).toBe(false);
    // Without View Transitions support the switch is instant.
    expect(root.dataset.theme).toBe("dark");
  });

  it("crossfades with a view transition when the browser supports it", () => {
    const { root } = stubBrowser();
    applyTheme("light");
    let update;
    document.startViewTransition = vi.fn((callback) => {
      update = callback;
    });
    toggleTheme();
    expect(document.startViewTransition).toHaveBeenCalledTimes(1);
    // The DOM changes when the browser runs the update, but the new theme is reported at once,
    // so a second click during the fade toggles back rather than repeating the same switch.
    expect(root.dataset.theme).toBe("light");
    expect(getTheme()).toBe("dark");
    update();
    expect(root.dataset.theme).toBe("dark");
  });

  it("toggles between light and dark", () => {
    const { root, store } = stubBrowser();
    applyTheme("light");
    toggleTheme();
    expect(root.dataset.theme).toBe("dark");
    toggleTheme();
    expect(root.dataset.theme).toBe("light");
    expect(store.get(THEME_STORAGE_KEY)).toBe("light");
  });
});
