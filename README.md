# ARENA HUB

Sistema de gestão de arenas e quadras esportivas: agendamentos, reserva pública com Pix, comandas e bar,
mensalistas, rotativo, torneios, financeiro, landing page da arena e WhatsApp. Multiarena (cada arena é um
tenant, com uma ou mais unidades).

## Stack

| Parte | Tecnologias |
|---|---|
| Back-end (`backend/`) | Node.js 22, TypeScript estrito, Fastify 5, Prisma 5, PostgreSQL, Zod, JWT |
| Front-end (`frontend/`) | React 18, Vite, TypeScript estrito, Tailwind CSS, React Router 7, Zustand, Axios, React Hook Form |
| Site do Grupo MK (`grupomk/`) | React 19, Vite, Tailwind 4 |
| Testes | Vitest (back e front) |
| Deploy | Railway (configuração em `.railway/railway.ts`) |

O padrão de organização do código (camadas, regras e como o lint as garante) está em
[ARCHITECTURE.md](ARCHITECTURE.md).

## Rodar localmente

Pré-requisitos: Node.js 22 e um PostgreSQL (local, Docker ou um banco de desenvolvimento no Railway).

### Back-end

```bash
cd backend
cp .env.example .env      # preencha DATABASE_URL, JWT_SECRET e JWT_REFRESH_SECRET (32+ caracteres)
npm ci
npx prisma migrate deploy # cria as tabelas pelas migrations
npm run db:seed           # dados iniciais
npm run dev               # http://localhost:3001
```

### Front-end

```bash
cd frontend
cp .env.example .env      # VITE_API_URL=http://localhost:3001
npm ci
npm run dev               # http://localhost:5173
```

Usuários do seed:

| E-mail | Senha | Perfil |
|---|---|---|
| admin@quadras.com | admin123 | Administrador |
| operador@quadras.com | op123456 | Operador |

## Comandos úteis

| Onde | Comando | Faz |
|---|---|---|
| back e front | `npm test` | testes (Vitest) |
| back e front | `npm run lint` | lint com as regras de arquitetura |
| back e front | `npm run typecheck` | checagem de tipos |
| back | `npm run db:studio` | Prisma Studio |
| back | `TEST_DATABASE_URL=... npm run test:integration` | rotas de verdade contra um Postgres descartável |
| back | `DATABASE_URL=... npm run test:e2e-seed` | recria um Postgres descartável com a arena `arena-e2e` |
| front | `npm run build && npm run test:e2e` | Playwright: login, telas protegidas e reserva pelo link público (precisa da API na porta 3001) |

O CI do GitHub (`.github/workflows/ci.yml`) roda lint, tipos, build, testes, integração com Postgres e e2e com Playwright em todo PR. O Dependabot
(`.github/dependabot.yml`) abre PRs semanais de atualização contra a `developer`.

## Banco e migrations

Mudou o `schema.prisma`: crie a migration no mesmo PR (`npx prisma migrate dev --name o-que-mudou`). O CI
recria o banco do zero pelas migrations e falha se o resultado não bater com o schema.

O histórico começa em `prisma/migrations/20261208000000_baseline`. As 39 migrations antigas (que não montavam um
banco do zero) ficaram em `prisma/migrations-legacy/` só como registro. Produção e development ainda sobem com
`prisma db push` no `npm start`; a troca para `prisma migrate deploy` depende de rodar uma vez, com backup feito,
`DATABASE_URL=... npm run db:baseline -- --confirm-backup` em cada ambiente.

## Branches e deploy

| Branch | Ambiente no Railway | Endereço |
|---|---|---|
| `developer` | development (homologação, banco próprio) | `backend-development-*.up.railway.app` |
| `main` | production | arenahub.grupomksistemas.com.br e api.grupomksistemas.com.br |

Os PRs entram na `developer`, são conferidos em development e depois sobem para a `main`.
O builder do Railway é o Railpack; `.railway/railway.ts` está desatualizado em relação ao painel.

## Variáveis de ambiente principais (back-end)

| Variável | Obrigatória | Descrição |
|---|---|---|
| `DATABASE_URL` | sim | URL do PostgreSQL |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | sim | segredos dos tokens, 32+ caracteres |
| `ENCRYPTION_KEY` | recomendada | chave para criptografar segredos guardados no banco |
| `CORS_ORIGINS` | sim em produção | origens liberadas, separadas por vírgula |
| `FRONTEND_URL`, `BACKEND_URL` | não | URLs públicas usadas em links e OAuth |
| `TRUST_PROXY` | não | IP/CIDR do proxy confiável; sem valor, confia só na borda do Railway |

A lista completa, com as integrações (CRM, WhatsApp, e-mail), está em `backend/.env.example`.
