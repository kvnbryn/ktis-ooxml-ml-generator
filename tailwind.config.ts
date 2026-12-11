import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        paper: "#F6F5F1",
        sheet: "#FFFFFF",
        ink: "#17191C",
        muted: "#5B616A",
        hairline: "#E2E0D8",
        cobalt: {
          DEFAULT: "#1A3A5C",
          dark: "#122943",
          soft: "#EDF2F7",
        },
        crimson: {
          DEFAULT: "#8E2424",
          soft: "#FDF2F2",
        },
        amber: {
          DEFAULT: "#9A5B13",
          soft: "#FEF7EC",
        },
        teal: {
          DEFAULT: "#115E59",
          soft: "#EFFAF8",
        },
      },
      fontFamily: {
        serif: ["var(--font-serif)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
