import type { Config } from 'tailwindcss'

const brandScale = (steps: number[]) =>
  Object.fromEntries(steps.map((n) => [n, `rgb(var(--brand-${n}) / <alpha-value>)`]))

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: { sans: ['Sora', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'] },
      boxShadow: { card: 'var(--shadow)' },
      // Visual Pulso: cantos mais amplos em toda a escala (campos 12px, cartões 20px).
      borderRadius: { md: '10px', lg: '12px', xl: '16px', '2xl': '20px', '3xl': '28px' },
      // Qualquer `border`/`divide` sem cor explícita usa o token (evita o gray-200 padrão do Tailwind, que fica branco no dark).
      borderColor: { DEFAULT: 'rgb(var(--border) / <alpha-value>)' },
      divideColor: { DEFAULT: 'rgb(var(--border) / <alpha-value>)' },
      colors: {
        // Visual Pulso: as classes gray-* fixas das telas antigas passam a usar os neutros grafite.
        gray: { 50: '#F4F5F7', 100: '#EEF0F4', 200: '#DEE2E8', 300: '#C3CAD5', 400: '#9AA3B2', 500: '#6B7585', 600: '#566070', 700: '#2C323C', 800: '#1F242C', 900: '#14171C', 950: '#0B0D10' },
        background: 'rgb(var(--background) / <alpha-value>)',
        surface: 'rgb(var(--surface) / <alpha-value>)',
        'surface-hover': 'rgb(var(--surface-hover) / <alpha-value>)',
        border: 'rgb(var(--border) / <alpha-value>)',
        divider: 'rgb(var(--divider) / <alpha-value>)',
        fg: 'rgb(var(--fg) / <alpha-value>)',
        'fg-muted': 'rgb(var(--fg-muted) / <alpha-value>)',
        'primary-soft': 'rgb(var(--primary-soft) / <alpha-value>)',
        rail: { DEFAULT: 'rgb(var(--rail) / <alpha-value>)', 2: 'rgb(var(--rail-2) / <alpha-value>)', fg: 'rgb(var(--rail-fg) / <alpha-value>)', muted: 'rgb(var(--rail-muted) / <alpha-value>)' },
        link: 'rgb(var(--link) / <alpha-value>)',
        chart: { 2: 'rgb(var(--c2) / <alpha-value>)', 3: 'rgb(var(--c3) / <alpha-value>)' },
        overlay: 'rgb(var(--overlay) / <alpha-value>)',
        'primary-soft-fg': 'rgb(var(--primary-soft-fg) / <alpha-value>)',
        // Texto sobre a cor primária e item selecionado do menu — ajustados à cor da arena (utils/arenaTheme.ts).
        'on-brand': 'rgb(var(--brand-fg) / <alpha-value>)',
        'nav-active': { DEFAULT: 'rgb(var(--nav-active) / <alpha-value>)', fg: 'rgb(var(--nav-active-fg) / <alpha-value>)' },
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
        // Paleta da marca — padrão vermelho MK #B80000, trocada pela cor primária da arena
        // (Configurações → Estabelecimento) via CSS variables (--brand-*, ver index.css e utils/arenaTheme.ts).
        // Mantemos a CHAVE "orange" para não precisar renomear ~66 telas que já usam classes orange-*.
        orange: brandScale([50, 100, 200, 300, 400, 500, 600, 700, 800, 900]),
        primary: brandScale([50, 100, 500, 600, 700, 900]),
      },
    },
  },
  plugins: [],
} satisfies Config
