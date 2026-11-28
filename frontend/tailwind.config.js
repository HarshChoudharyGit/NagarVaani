/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#183A35',
          dark: '#112925',
          light: '#234f49',
        },
        background: '#F6F5F0',
        secondary: {
          DEFAULT: '#D9E8DF',
          hover: '#c8dcce',
        },
        accent: {
          DEFAULT: '#D18A48',
          hover: '#be7837',
        },
        charcoal: '#242A27',
        muted: '#777D77',
        border: '#E4E2DA',
      },
      fontFamily: {
        sans: ['Inter', 'Manrope', 'system-ui', '-apple-system', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
