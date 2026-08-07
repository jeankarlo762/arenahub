import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Paleta da marca MK — vermelho #B80000 como primária (era âmbar #F2B705).
        // Mantemos a CHAVE "orange" para não precisar renomear ~66 telas que já
        // usam classes orange-*; os valores agora são tons de vermelho.
        orange: {
          50:  '#fef2f2',
          100: '#fde0e0',
          200: '#f9b8b8',
          300: '#f08a8a',
          400: '#dd4b4b',
          500: '#B80000',
          600: '#9f0000',
          700: '#8f0000',
          800: '#750000',
          900: '#5c0000',
        },
        primary: {
          50:  '#fef2f2',
          100: '#fde0e0',
          500: '#B80000',
          600: '#9f0000',
          700: '#8f0000',
          900: '#5c0000',
        },
      },
    },
  },
  plugins: [],
} satisfies Config
