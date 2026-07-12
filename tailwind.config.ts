import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Dark, techy chrome for the editor shell (distinct from artwork palette).
        panel: "#0d1117",
        "panel-raised": "#161b22",
        "panel-line": "#232a33",
        ink: "#e6edf3",
        "ink-dim": "#8b949e",
        accent: "#4c8dff",
      },
      fontFamily: {
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
