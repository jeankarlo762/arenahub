# Skills do ArenaHub

50 skills em 5 categorias, adaptadas à stack (Fastify + Prisma + Vitest no backend; React + Vite + Tailwind no frontend). Cada skill fica em `.claude/skills/<nome>/SKILL.md` e é invocada pelo nome.


## Segurança de código (`sec-*`)

| Skill | Quando usar |
|---|---|
| `sec-autenticacao-jwt` | Revisa login, sessões, JWT e recuperação de senha. Use ao mexer em auth, tokens ou cookies. |
| `sec-autorizacao-multitenant` | Caça IDOR, falta de checagem de papel e vazamento entre arenas/tenants. Use em toda rota que recebe um ID. |
| `sec-validacao-entrada` | Valida toda entrada externa com schema (Zod/JSON Schema do Fastify). Use ao criar ou alterar rotas. |
| `sec-injecao-sql-comandos` | Rastreia entrada não confiável até sinks perigosos: SQL, shell, path, template. Use com `$queryRaw`, `exec`, `fs`. |
| `sec-xss-csrf-headers` | Protege o frontend e a API contra XSS, CSRF e falta de headers de segurança. Use ao renderizar HTML ou configurar CORS. |
| `sec-segredos-env` | Encontra e previne vazamento de credenciais em código, histórico git, logs e CI. Use antes de commitar config. |
| `sec-dependencias-supply-chain` | Audita dependências e pipeline de CI. Use ao adicionar pacote ou revisar lockfile. |
| `sec-upload-ssrf-requisicoes` | Segura uploads de arquivo e requisições HTTP de saída com URL vinda do usuário. |
| `sec-criptografia-dados-sensiveis` | Revisa criptografia, aleatoriedade e proteção de dados pessoais (LGPD). Use com CPF, pagamento, tokens. |
| `sec-revisao-diff-prelancamento` | Revisão de segurança de um diff/PR e gate pré-deploy. Use antes de merge ou release. |

## Código limpo e padrões de qualidade (`clean-*`)

| Skill | Quando usar |
|---|---|
| `clean-nomes-intencao` | Nomeia variáveis, funções e arquivos pela intenção. Use ao escrever ou revisar código novo. |
| `clean-funcoes-pequenas` | Mantém funções curtas, com uma responsabilidade e poucos parâmetros. |
| `clean-typescript-rigoroso` | Aplica TypeScript estrito. Use ao tipar ou ao ver `any`. |
| `clean-tratamento-erros` | Padroniza erros: tipados, com contexto, sem engolir exceções. |
| `clean-dry-duplicacao` | Remove duplicação de forma pragmática. Use quando o mesmo trecho aparece 3 vezes. |
| `clean-comentarios-docs` | Comenta o porquê, não o quê. Mantém documentação enxuta e atual. |
| `clean-estrutura-pastas-modulos` | Organiza pastas e módulos por domínio, com dependências em uma direção. |
| `clean-lint-formatacao` | Configura ESLint, Prettier e hooks para padrão automático. |
| `clean-react-componentes` | Padrões de componentes React limpos. Use ao criar ou refatorar UI. |
| `clean-git-commits-pr` | Boas práticas de commits, branches e PRs. |

## Correção de testes e bugs, validação de gargalos (`fix-*`)

| Skill | Quando usar |
|---|---|
| `fix-reproduzir-bug` | Reproduz o bug antes de corrigir. Use em qualquer relato de defeito. |
| `fix-causa-raiz-debug` | Debug sistemático até a causa raiz, não o sintoma. |
| `fix-testes-quebrados` | Diagnostica e conserta testes que falham, sem mascarar. |
| `fix-testes-flaky` | Elimina testes instáveis (flaky). |
| `fix-testes-unitarios-vitest` | Escreve bons testes unitários com Vitest. |
| `fix-testes-integracao-api` | Testes de integração das rotas Fastify com banco real de teste. |
| `fix-testes-e2e-frontend` | Testes de componentes e fluxos E2E do frontend. |
| `fix-gargalos-profiling` | Mede antes de otimizar: encontra o gargalo real. |
| `fix-queries-lentas-n-mais-1` | Detecta e corrige queries lentas e N+1 no Prisma. |
| `fix-concorrencia-race-conditions` | Resolve race conditions (ex.: dupla reserva do mesmo horário). |

## Otimização de código e qualidade (`perf-*`)

| Skill | Quando usar |
|---|---|
| `perf-banco-prisma` | Otimiza uso do banco com Prisma. |
| `perf-cache-estrategia` | Define cache correto e sua invalidação. |
| `perf-api-fastify` | Otimiza a camada HTTP do Fastify. |
| `perf-frontend-react-render` | Reduz renderizações e trabalho no React. |
| `perf-bundle-vite-carregamento` | Reduz bundle e melhora carregamento (Vite). |
| `perf-async-concorrencia-node` | Usa async/await corretamente e evita bloquear o Node. |
| `perf-memoria-vazamentos` | Acha e corrige vazamentos de memória. |
| `perf-observabilidade-logs-metricas` | Adiciona logs estruturados, métricas e tracing úteis. |
| `perf-build-ci-rapido` | Acelera build, testes e pipeline de CI. |
| `perf-qualidade-continua-metricas` | Mede qualidade de forma contínua e evita regressão. |

## Arquitetura e engenharia sênior (`arch-*`)

| Skill | Quando usar |
|---|---|
| `arch-arquitetura-em-camadas` | Separa rotas, serviços, repositórios e domínio no backend. |
| `arch-ddd-dominio-reservas` | Modela o domínio (quadras, reservas, torneios, financeiro) com linguagem ubíqua. |
| `arch-design-api-rest` | Desenha APIs REST consistentes e evolutivas. |
| `arch-modelagem-banco-migrations` | Modela o schema e conduz migrations com segurança. |
| `arch-frontend-arquitetura-estado` | Organiza o frontend: rotas, dados remotos e estado. |
| `arch-adr-decisoes-tecnicas` | Registra decisões de arquitetura (ADR) e avalia trade-offs. |
| `arch-escalabilidade-resiliencia` | Prepara o sistema para crescer e falhar com elegância. |
| `arch-deploy-cicd-railway` | Pipeline de deploy confiável no Railway/Vercel. |
| `arch-refatoracao-divida-tecnica` | Refatora com segurança e gerencia dívida técnica. |
| `arch-code-review-senior` | Faz code review de nível sênior: correção, risco e manutenibilidade. |
