import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'

// ── Regras de arquitetura do frontend (ver ARCHITECTURE.md na raiz) ──
// Código novo em src/features/ segue o padrão como ERRO; o código antigo (pages/, components/)
// recebe as mesmas regras como AVISO, para a dívida aparecer sem travar o CI.

// HTTP só na camada de API (src/api hoje, features/<área>/api.ts no padrão novo).
const httpOutsideApi = {
  paths: [{ name: 'axios', message: 'Chame a API pela camada de API (features/<área>/api.ts ou src/api), não com axios direto na tela.' }],
}

// Cor fixa do Tailwind (gray-500, orange-400...) quebra o modo escuro e o rebranding: use os tokens do tema
// (text-fg, text-fg-muted, bg-surface, border-border, text-primary-soft-fg, tone-*).
const HARD_COLOR = String.raw`\b(?:text|bg|border|ring|from|to|via|fill|stroke|divide|placeholder)-(?:gray|slate|zinc|neutral|stone|orange|red|green|blue|amber|yellow)-\d{2,3}\b`
const hardCodedColors = [
  { selector: `Literal[value=/${HARD_COLOR}/]`, message: 'Cor fixa do Tailwind: use um token do tema (text-fg, bg-surface, border-border, tone-*).' },
  { selector: `TemplateElement[value.raw=/${HARD_COLOR}/]`, message: 'Cor fixa do Tailwind: use um token do tema (text-fg, bg-surface, border-border, tone-*).' },
]

// Tela grande demais mistura busca de dados, regra e layout: quebre em componentes da feature.
const maxLines = { max: 400, skipBlankLines: true, skipComments: true }

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', '*.config.*', 'server.mjs'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'warn',
      // Código antigo: padrão como aviso.
      'no-restricted-imports': ['warn', httpOutsideApi],
      'no-restricted-syntax': ['warn', ...hardCodedColors],
      'max-lines': ['warn', maxLines],
    },
  },
  // A camada de API e o cliente HTTP podem usar axios.
  {
    files: ['src/api/**/*.ts', 'src/features/*/api.ts', 'src/shared/lib/**/*.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },
  // Padrão novo: obrigatório.
  {
    files: ['src/features/**/*.{ts,tsx}', 'src/shared/ui/**/*.{ts,tsx}'],
    ignores: ['src/features/*/api.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        ...httpOutsideApi,
        patterns: [{ regex: '^\\.\\./\\.\\./[^/]+/(?!index$).+', message: 'Importe outra feature pelo index.ts dele, não por um arquivo interno.' }],
      }],
      'no-restricted-syntax': ['error', ...hardCodedColors],
      'max-lines': ['error', maxLines],
    },
  },
)
