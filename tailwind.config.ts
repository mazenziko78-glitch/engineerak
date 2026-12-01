import type { Config } from "tailwindcss";

/**
 * Brand tokens. Every colour is a CSS variable defined in src/app/globals.css,
 * so components never contain a raw hex. The default Tailwind palette is removed on purpose.
 */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  darkMode: ["selector", '[data-theme="dark"]'],
  theme: {
    colors: {
      transparent: "transparent",
      current: "currentColor",
      // Brand palette (section 3)
      orange: "var(--orange)",
      ink: "var(--ink)",
      night: "var(--night)",
      paper: "var(--paper)",
      graphite: "var(--graphite)",
      mist: "var(--mist)",
      blueprint: "var(--blueprint)",
      // Semantic tokens that flip in dark mode. Prefer these in components.
      bg: "var(--bg)",
      fg: "var(--fg)",
      muted: "var(--fg-muted)",
      faint: "var(--faint)",
      line: "var(--line-soft)",
      grid: "var(--grid)",
      link: "var(--link)",
      ok: "var(--ok)",
    },
    // Type scale: 56 / 40 / 28 / 20 / 16 / 14 px. Nothing smaller than 14.
    fontSize: {
      display: ["3.5rem", { lineHeight: "1.1" }],
      h1: ["2.5rem", { lineHeight: "1.15" }],
      h2: ["1.75rem", { lineHeight: "1.25" }],
      h3: ["1.25rem", { lineHeight: "1.35" }],
      body: ["1rem", { lineHeight: "1.6" }],
      small: ["0.875rem", { lineHeight: "1.5" }],
    },
    // Square or barely rounded corners (0-4 px).
    borderRadius: { none: "0", sm: "2px", DEFAULT: "2px", md: "4px" },
    borderWidth: { DEFAULT: "1px", 0: "0", 2: "2px", 3: "3px", 4: "4px" },
    extend: {
      fontFamily: { sans: ["var(--font-stack)"] },
      maxWidth: { page: "72rem" },
    },
  },
  plugins: [],
};
export default config;
