/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
        serif: ['"Fraunces"', 'Georgia', 'serif'],
      },
      colors: {
        encre: { DEFAULT: '#14213d', 50: '#f4f6fb', 100: '#e6ebf5', 200: '#c9d3e8', 600: '#2b3f6b', 700: '#1d2c50', 900: '#0d1529' },
        illegal: { DEFAULT: '#b42318', bg: '#fef3f2', bord: '#fecdca' },
        abusif: { DEFAULT: '#b54708', bg: '#fffaeb', bord: '#fedf89' },
        conforme: { DEFAULT: '#067647', bg: '#ecfdf3', bord: '#abefc6' },
      },
      boxShadow: { carte: '0 1px 2px rgba(16,24,40,.04), 0 1px 3px rgba(16,24,40,.06)' },
    },
  },
  plugins: [],
}
