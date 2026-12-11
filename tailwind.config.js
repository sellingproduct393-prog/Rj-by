/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        night: {
          950: '#050505',
          900: '#0B0B0C',
          850: '#111113',
          800: '#17181B',
          700: '#222429',
          600: '#313438',
        },
        gold: {
          300: '#F7E08A',
          400: '#F2CE5F',
          500: '#E8B93B',
          600: '#D19E1F',
          700: '#A87A14',
        },
      },
      fontFamily: {
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        gold: '0 0 0 1px rgba(232,185,59,0.35), 0 8px 30px rgba(232,185,59,0.15)',
        card: '0 10px 40px rgba(0,0,0,0.5)',
      },
    },
  },
  plugins: [],
};
