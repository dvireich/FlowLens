import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@xyflow/react/dist/style.css";
import "./styles.css";
import { App } from "./App";
import { ChromeSafeZoneProvider } from "./chromeSafeZone";

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("Root container #root not found in index.html");
}

createRoot(rootEl).render(
  <StrictMode>
    <ChromeSafeZoneProvider>
      <App />
    </ChromeSafeZoneProvider>
  </StrictMode>
);
