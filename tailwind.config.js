import defaultTheme from "tailwindcss/defaultTheme";

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      // Шрифт-поліфіл прапорів першим: він покриває лише символи прапорів.
      fontFamily: { sans: ['"Twemoji Country Flags"', ...defaultTheme.fontFamily.sans] },
    },
  },
  plugins: [],
};
