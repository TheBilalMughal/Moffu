/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'media',
  theme: {
    extend: {
      colors: {
        brand: {
          50:  '#F3F0FF',
          100: '#E9E3FF',
          200: '#D8CCFF',
          300: '#B9A5FF',
          400: '#9478F8',
          500: '#6C55E8',
          600: '#5A42D1',
          700: '#4A33B8',
          800: '#3B268F',
          900: '#2C1A6B',
        },
        surface: {
          DEFAULT: '#F9FAFB',
          card:    '#FFFFFF',
          raised:  '#F3F4F6',
          border:  '#E5E7EB',
        },
      },
      fontFamily: {
        sans: ['System'],
      },
    },
  },
  plugins: [],
};
