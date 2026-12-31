import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Initializes i18n before the first render, so the page never shows the wrong language.
import "./shared/i18n";
import App from "./App";
import { blockPageZoom } from "./app/blockPageZoom";
// Served from our own origin, so the typeface also renders offline.
import "@fontsource-variable/archivo/wdth.css";
import "./index.css";

blockPageZoom();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
