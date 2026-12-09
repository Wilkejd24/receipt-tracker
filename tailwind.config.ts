import type { Config } from "tailwindcss";

/**
 * Christ Community Church brand (Brand Refresh R1, from the CCC design system).
 * Porcelain ground, Charcoal text, Terracotta as the one accent, Espresso for dark fields.
 * The old names stay so every screen picks the brand up: `ink` is Charcoal, `brand` is the accessible
 * Terracotta used for links and active states, `peach` is the warm Alabaster wash, `slate` is the warm
 * Charcoal ramp, and `red`/`amber` are the brand's Clay and Sand status colors.
 */
export default {
  content: ["./src/**/*.{ts,tsx}"],
  // Hover styles only where a real pointer can hover, so a tapped button does not stay "hovered" on a phone.
  future: { hoverOnlyWhenSupported: true },
  theme: {
    extend: {
      fontFamily: {
        sans: ['"SF Pro Text"', "-apple-system", "BlinkMacSystemFont", '"Inter"', '"Helvetica Neue"', "Arial", "sans-serif"],
        display: ['"SF Pro Display"', "-apple-system", "BlinkMacSystemFont", '"Inter"', '"Helvetica Neue"', "Arial", "sans-serif"],
        mono: ['"Roboto Mono"', "ui-monospace", '"SF Mono"', "Menlo", "monospace"],
      },
      colors: {
        ink: { DEFAULT: "#302f2e", 700: "#454443", 800: "#242322" }, // Charcoal
        espresso: { DEFAULT: "#5f483d" },
        terracotta: { DEFAULT: "#be6f42", deep: "#945733", dark: "#764529", 50: "#deb7a0", 10: "#f8f1ec" },
        porcelain: { DEFAULT: "#f7f3eb", 50: "#fbf9f5" },
        alabaster: { DEFAULT: "#ebe0c9", 50: "#f5f0e4", 40: "#f7f3e9" },
        seafoam: { DEFAULT: "#93a9a6", deep: "#515d5b", 20: "#e9eeed" },
        sage: { deep: "#526753", soft: "#e7ebe7" },
        brand: { DEFAULT: "#764529", 700: "#945733", 100: "#f8f1ec" }, // links, active states
        peach: { 50: "#fbf9f4", 100: "#f7f3e9", 200: "#f5f0e4", 300: "#ebe0c9", 400: "#cdb587" }, // Alabaster
        slate: {
          50: "#f7f3eb", 100: "#efe9de", 200: "#e6e0d6", 300: "#d6d5d5", 400: "#acacab",
          500: "#6e6d6d", 600: "#595958", 700: "#454443", 800: "#302f2e", 900: "#242322",
        },
        red: { 50: "#f3e8e6", 100: "#ecdad6", 200: "#e0c3bd", 500: "#b26757", 600: "#9a5546", 700: "#804a3f", 800: "#6e3f36", 900: "#5a332c" }, // Clay
        amber: { 50: "#f2ece1", 400: "#cdb587", 500: "#b39c6c", 700: "#71644a", 900: "#574c37" }, // Sand
      },
      borderRadius: { sm: "6px", md: "8px", lg: "8px", xl: "12px", "2xl": "12px" },
      boxShadow: {
        sm: "0 1px 2px rgba(95,72,61,.06), 0 4px 12px rgba(95,72,61,.08)",
        md: "0 2px 4px rgba(95,72,61,.06), 0 12px 28px rgba(95,72,61,.12)",
        lg: "0 24px 60px rgba(95,72,61,.20)",
      },
    },
  },
  plugins: [],
} satisfies Config;
