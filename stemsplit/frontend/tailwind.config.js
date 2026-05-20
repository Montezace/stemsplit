/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
    "./app/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ["'Syne'", "sans-serif"],
        body: ["'DM Sans'", "sans-serif"],
        mono: ["'JetBrains Mono'", "monospace"],
      },
      colors: {
        void: "#040407",
        "void-2": "#080810",
        surface: "#0d0d1a",
        "surface-2": "#121220",
        border: "#1e1e35",
        "border-bright": "#2d2d50",
        muted: "#3d3d65",
        "text-dim": "#6b6b9a",
        "text-mid": "#9191c0",
        "text-bright": "#d4d4f0",
        white: "#f0f0ff",
        // Accent: electric indigo → violet
        accent: "#7c6af7",
        "accent-glow": "#9b8bff",
        "accent-dim": "#3d3580",
        teal: "#00e5c8",
        "teal-dim": "#00876a",
        rose: "#ff4d6d",
        amber: "#ffa94d",
      },
      boxShadow: {
        glow: "0 0 40px rgba(124,106,247,0.25)",
        "glow-sm": "0 0 20px rgba(124,106,247,0.18)",
        "glow-teal": "0 0 30px rgba(0,229,200,0.2)",
        "glow-rose": "0 0 30px rgba(255,77,109,0.2)",
        glass: "0 8px 32px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.05)",
      },
      backdropBlur: {
        xs: "4px",
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4,0,0.6,1) infinite",
        "spin-slow": "spin 8s linear infinite",
        shimmer: "shimmer 2s linear infinite",
        float: "float 6s ease-in-out infinite",
        "waveform": "waveform 1.4s ease-in-out infinite",
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        float: {
          "0%,100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-8px)" },
        },
        waveform: {
          "0%,100%": { transform: "scaleY(0.3)" },
          "50%": { transform: "scaleY(1)" },
        },
      },
    },
  },
  plugins: [],
};
