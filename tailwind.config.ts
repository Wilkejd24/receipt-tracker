import type { Config } from "tailwindcss";

/** Ink & Peach brand: near-black + peach on warm paper, one green for money/links/success. */
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: "#111111", 700: "#2b2b2b", 800: "#1c1c1c" },
        peach: { 50: "#fdf6f0", 100: "#faeadd", 200: "#f5d7c0", 300: "#eec1a0", 400: "#e3a67c" },
        brand: { DEFAULT: "#1e6b4a", 700: "#175438", 100: "#ddefe6" },
        // Warm neutral scale replaces Tailwind's cool slate.
        slate: {
          50: "#faf7f4", 100: "#f2eee9", 200: "#e4e0db", 300: "#d3cec7", 400: "#a9a9a9",
          500: "#6b6b6b", 600: "#555555", 700: "#3d3d3d", 800: "#222222", 900: "#111111",
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
