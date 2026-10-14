import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        // Fonte da marca (Grupo MK). Títulos, botões, menus e badges usam o
        // itálico; texto corrido, tabelas e campos ficam sem itálico.
        sans: ['Montserrat', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        // Sombras com um tom do próprio fundo (não cinza chapado), mais
        // naturais no claro e quase invisíveis no escuro.
        card: '0 1px 2px rgb(var(--shadow) / 0.06), 0 1px 1px rgb(var(--shadow) / 0.04)',
        lift: '0 12px 28px -12px rgb(var(--shadow) / 0.28), 0 2px 6px -2px rgb(var(--shadow) / 0.10)',
        pop: '0 24px 60px -18px rgb(var(--shadow) / 0.45)',
        glow: '0 0 0 4px rgb(184 0 0 / 0.14)',
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.22, 1, 0.36, 1)',
        spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
      },
      keyframes: {
        'fade-up': { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'scale-in': { from: { opacity: '0', transform: 'translateY(8px) scale(0.97)' }, to: { opacity: '1', transform: 'none' } },
        'scale-out': { from: { opacity: '1', transform: 'none' }, to: { opacity: '0', transform: 'translateY(6px) scale(0.98)' } },
        pop: { '0%': { transform: 'scale(0.6)', opacity: '0' }, '60%': { transform: 'scale(1.08)', opacity: '1' }, '100%': { transform: 'scale(1)' } },
      },
      animation: {
        'fade-up': 'fade-up 420ms cubic-bezier(0.22, 1, 0.36, 1) backwards',
        'fade-in': 'fade-in 240ms ease-out both',
        'scale-in': 'scale-in 260ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'scale-out': 'scale-out 180ms ease-in both',
        pop: 'pop 420ms cubic-bezier(0.34, 1.56, 0.64, 1) backwards',
      },
      // Qualquer `border`/`divide` sem cor explícita usa o token (evita o gray-200 padrão do Tailwind, que fica branco no dark).
      borderColor: { DEFAULT: 'rgb(var(--border) / <alpha-value>)' },
      divideColor: { DEFAULT: 'rgb(var(--border) / <alpha-value>)' },
      colors: {
        background: 'rgb(var(--background) / <alpha-value>)',
        surface: 'rgb(var(--surface) / <alpha-value>)',
        'surface-hover': 'rgb(var(--surface-hover) / <alpha-value>)',
        border: 'rgb(var(--border) / <alpha-value>)',
        divider: 'rgb(var(--divider) / <alpha-value>)',
        fg: 'rgb(var(--fg) / <alpha-value>)',
        'fg-muted': 'rgb(var(--fg-muted) / <alpha-value>)',
        'primary-soft': 'rgb(var(--primary-soft) / <alpha-value>)',
        overlay: 'rgb(var(--overlay) / <alpha-value>)',
        'primary-soft-fg': 'rgb(var(--primary-soft-fg) / <alpha-value>)',
        tone: {
        green: { bg: 'rgb(var(--tone-green-bg) / <alpha-value>)', fg: 'rgb(var(--tone-green-fg) / <alpha-value>)', solid: 'rgb(var(--tone-green-solid) / <alpha-value>)' },
        amber: { bg: 'rgb(var(--tone-amber-bg) / <alpha-value>)', fg: 'rgb(var(--tone-amber-fg) / <alpha-value>)', solid: 'rgb(var(--tone-amber-solid) / <alpha-value>)' },
        orange: { bg: 'rgb(var(--tone-orange-bg) / <alpha-value>)', fg: 'rgb(var(--tone-orange-fg) / <alpha-value>)', solid: 'rgb(var(--tone-orange-solid) / <alpha-value>)' },
        red: { bg: 'rgb(var(--tone-red-bg) / <alpha-value>)', fg: 'rgb(var(--tone-red-fg) / <alpha-value>)', solid: 'rgb(var(--tone-red-solid) / <alpha-value>)' },
        sky: { bg: 'rgb(var(--tone-sky-bg) / <alpha-value>)', fg: 'rgb(var(--tone-sky-fg) / <alpha-value>)', solid: 'rgb(var(--tone-sky-solid) / <alpha-value>)' },
        blue: { bg: 'rgb(var(--tone-blue-bg) / <alpha-value>)', fg: 'rgb(var(--tone-blue-fg) / <alpha-value>)', solid: 'rgb(var(--tone-blue-solid) / <alpha-value>)' },
        indigo: { bg: 'rgb(var(--tone-indigo-bg) / <alpha-value>)', fg: 'rgb(var(--tone-indigo-fg) / <alpha-value>)', solid: 'rgb(var(--tone-indigo-solid) / <alpha-value>)' },
        purple: { bg: 'rgb(var(--tone-purple-bg) / <alpha-value>)', fg: 'rgb(var(--tone-purple-fg) / <alpha-value>)', solid: 'rgb(var(--tone-purple-solid) / <alpha-value>)' },
        slate: { bg: 'rgb(var(--tone-slate-bg) / <alpha-value>)', fg: 'rgb(var(--tone-slate-fg) / <alpha-value>)', solid: 'rgb(var(--tone-slate-solid) / <alpha-value>)' },
        gray: { bg: 'rgb(var(--tone-gray-bg) / <alpha-value>)', fg: 'rgb(var(--tone-gray-fg) / <alpha-value>)', solid: 'rgb(var(--tone-gray-solid) / <alpha-value>)' },
        pink: { bg: 'rgb(var(--tone-pink-bg) / <alpha-value>)', fg: 'rgb(var(--tone-pink-fg) / <alpha-value>)', solid: 'rgb(var(--tone-pink-solid) / <alpha-value>)' },
      },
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
        // Neutros da marca. Muitas telas antigas usam gray-* direto em vez dos
        // tokens; remapear a escala deixa tudo no mesmo cinza neutro (levemente
        // frio, sem o azulado do gray padrão) e casa com bg-surface/border.
        gray: {
          50:  '#F7F7F8',
          100: '#F1F1F3',
          200: '#E7E7EA',
          300: '#D4D4D8',
          400: '#A1A1AA',
          500: '#71717A',
          600: '#52525B',
          700: '#303036',
          800: '#1E1E23',
          900: '#141417',
          950: '#0B0B0D',
        },
        // Ouro de premiação (campeão, pódio) — só em torneios.
        gold: {
          100: '#FBF1D3',
          300: '#F2D27A',
          400: '#E8B931',
          500: '#C99A12',
          700: '#7A5A06',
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
