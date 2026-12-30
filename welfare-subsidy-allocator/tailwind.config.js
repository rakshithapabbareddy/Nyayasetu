/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          orange: '#F59E0B',
          orangeHover: '#D97706',
          secondary: '#FFB84D',
          light: '#FFD8A8',
          peach: '#FFF0D9',
          cream: '#FFF9F0',
          ink: '#26364A',
          muted: '#64748B',
        },
        navy: {
          50: '#F1F5F9',
          100: '#E2E8F0',
          200: '#CBD5E1',
          600: '#334155',
          700: '#2E4159',
          800: '#26364A',
          900: '#1B2838',
        },
        tealx: {
          50: '#FFF0D9',
          100: '#FFD8A8',
          500: '#FFB84D',
          600: '#F59E0B',
          700: '#D97706',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
