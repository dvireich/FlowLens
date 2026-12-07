import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@xyflow/react/dist/style.css";
import "./fonts.css";
import "./styles.css";
import { App } from "./App";
import { ChromeSafeZoneProvider } from "./chromeSafeZone";
import { I18nProvider, readCachedLanguage } from "./i18n";

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("Root container #root not found in index.html");
}

createRoot(rootEl).render(
  <StrictMode>
    <I18nProvider initialLanguage={readCachedLanguage()}>
      <ChromeSafeZoneProvider>
        <App />
      </ChromeSafeZoneProvider>
    </I18nProvider>
  </StrictMode>
);
