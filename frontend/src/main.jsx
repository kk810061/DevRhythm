import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App.jsx";
import "./styles/palette.css";
import "./styles/global.css";
import "./styles/theme.css";
import { applyTheme, getInitialTheme } from "./shared/theme/theme.js";

// index.html sets the theme before first paint; this covers the case where that script did not run.
if (!document.documentElement.dataset.theme) applyTheme(getInitialTheme());

const rootElement = document.getElementById("root");
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
