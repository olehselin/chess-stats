import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { polyfillCountryFlagEmojis } from "country-flag-emoji-polyfill";
import flagFontUrl from "country-flag-emoji-polyfill/dist/TwemojiCountryFlags.woff2?url";
import App from "./App";
import "./index.css";

// Chrome/Edge на Windows не мають emoji-прапорів: підключаємо шрифт із прапорами з нашої ж збірки (без CDN).
// Шрифт діє лише на символи прапорів (unicode-range), решта тексту не змінюється.
polyfillCountryFlagEmojis("Twemoji Country Flags", flagFontUrl);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
