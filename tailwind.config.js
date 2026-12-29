const { colors } = require("./src/theme/tokens");

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        ...colors,
        slate: {
          700: "#233658",
          800: "#233658",
        },
      },
      fontFamily: {
        heading: ["PlusJakartaSans_700Bold", "sans-serif"],
        "heading-semibold": ["PlusJakartaSans_600SemiBold", "sans-serif"],
        body: ["Inter_400Regular", "sans-serif"],
        "body-medium": ["Inter_500Medium", "sans-serif"],
      },
    },
  },
  plugins: [],
};
