/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Paleta del encargo: #6B3E26 madera · #B87333 cobre · #F5EFE6 vapor · #24303A pizarra · #8FA9A0 salvia · #FFFFFF
        madera: { 900: '#24303A', 800: '#24303A', 700: '#6B3E26', 500: '#24303AC2', 300: '#6B3E2652', 200: '#6B3E262E' },
        vapor: { 50: '#F5EFE6', 100: '#FFFFFF', 200: '#8FA9A04D' },
        cobre: { 300: '#B87333', 500: '#B87333', 600: '#6B3E26', 700: '#6B3E26' },
        salvia: '#8FA9A0',
        musgo: { 700: '#24303A' },
        alerta: { 700: '#6B3E26', 50: '#FFFFFF' },
      },
      fontFamily: {
        titulo: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        texto: ['Mulish', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
