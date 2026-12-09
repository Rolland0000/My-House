import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Initializes i18n before the first render, so the page never shows the wrong language.
import "./shared/i18n";
import App from "./App";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
