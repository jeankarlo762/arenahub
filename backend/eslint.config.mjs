import js from '@eslint/js'
import tseslint from 'typescript-eslint'

// ── Regras de arquitetura (ver ARCHITECTURE.md na raiz) ──
// Código novo em src/modules/ segue o padrão como ERRO. As pastas antigas (routes/, controllers/)
// recebem as mesmas regras como AVISO: a dívida fica visível sem travar o CI, e some conforme
// cada área migra para modules/.
// Em flat config, o último bloco que define uma regra para um arquivo substitui os anteriores,
// então cada bloco traz todas as restrições daquele tipo de arquivo.
const databaseInHttp = {
  regex: 'shared/config/database$',
  message: 'Rota/controller não acessa o banco: mova a consulta para o service do módulo.',
}
const otherModuleInternals = {
  regex: '^\\.\\./(?!\\.\\.)[^/]+/(?!index$).+',
  message: 'Importe outro módulo pelo index.ts dele (ex.: ../comandas), não por um arquivo interno.',
}
const fastifyInService = {
  name: 'fastify',
  message: 'Service não depende do Fastify: receba dados validados e lance erros de shared/http/errors.',
}
const moduleInternalsFromOutside = {
  regex: 'modules/[^/]+/.+',
  message: 'Importe o módulo pelo index.ts dele (ex.: ../modules/comandas), não por um arquivo interno.',
}

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'prisma/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'warn',
      // Log vai pelo logger (shared/config/logger.ts): JSON com campos pesquisáveis no Railway.
      'no-console': 'error',
      'no-restricted-imports': ['error', { patterns: [moduleInternalsFromOutside] }],
    },
  },
  // Pastas antigas: o padrão vale como aviso até a área migrar.
  {
    files: ['src/routes/**/*.ts', 'src/controllers/**/*.ts'],
    rules: { 'no-restricted-imports': ['warn', { patterns: [moduleInternalsFromOutside, databaseInHttp] }] },
  },
  {
    files: ['src/services/**/*.ts'],
    ignores: ['src/**/*.test.ts'],
    rules: { 'no-restricted-imports': ['warn', { paths: [fastifyInService], patterns: [moduleInternalsFromOutside] }] },
  },
  // Módulos: o padrão é obrigatório.
  {
    files: ['src/modules/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [otherModuleInternals] }] },
  },
  {
    files: ['src/modules/**/*.routes.ts', 'src/modules/**/*.controller.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [otherModuleInternals, databaseInHttp] }] },
  },
  {
    files: ['src/modules/**/*.service.ts', 'src/modules/**/*.jobs.ts'],
    rules: { 'no-restricted-imports': ['error', { paths: [fastifyInService], patterns: [otherModuleInternals] }] },
  },
  // Scripts de linha de comando e a validação do env (roda antes do logger existir) podem usar console.
  {
    files: ['src/scripts/**/*.ts', 'src/shared/config/env.ts', 'src/test/**/*.ts', 'src/**/*.test.ts'],
    rules: { 'no-console': 'off' },
  },
  {
    files: ['src/**/*.test.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
)
