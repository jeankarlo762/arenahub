# Arquitetura do ArenaHub

O código é organizado **por área do negócio** (agendamentos, comandas, bar, quadras, clientes, mensalistas,
torneios...). Dentro de cada área, as camadas têm responsabilidades fixas. É o mesmo padrão do CRM MK, para quem
trabalha num entender o outro.

O padrão é **flexível**: as regras falam de responsabilidade, não de quantidade de arquivos. Uma área pequena
pode ter 3 arquivos; uma grande pode ter subpastas e um controller.

---

## Backend

```
backend/src/
  modules/<área>/
    <área>.routes.ts        HTTP: registra as rotas e o pré-handler de autenticação
    <área>.controller.ts    opcional (área grande): valida a entrada e chama o service
    <área>.schema.ts        validação zod e os tipos que saem dela
    <área>.service.ts       regra de negócio + acesso ao banco
    <área>.jobs.ts          agendadores da área (ex.: abrir comandas do dia)
    <área>.service.test.ts
    index.ts                o que outras áreas podem usar
  integrations/<api>/       WhatsApp, e-mail, clima, CRM, Asaas: conversa com a API externa, sem regra de negócio
  shared/
    config/                 env, banco, tenant-context (arena/unidade da requisição), jwt, fuso
    http/                   autenticação, módulos liberados, chave do CRM, erros, error-handler, paginação
    security/               senha, token, criptografia
    lib/                    datas, telefone, CPF/CNPJ
```

| Camada | Faz | Não faz |
|---|---|---|
| routes / controller | autentica, valida com o schema, chama o service, devolve a resposta | não acessa o banco |
| service | regra de negócio, transações, banco (Prisma) | não importa `fastify` |
| jobs | rodam a regra fora de uma requisição, dentro de `tenantStore.run(...)` | não duplicam regra do service |
| integrations | traduzem a API externa para tipos do ArenaHub | não decidem regra de negócio |

**Isolamento por arena.** O Prisma filtra sozinho pela arena e unidade do `tenant-context` (ver
`shared/config/database.ts`). Na requisição isso já vem do login. Fora dela (job, script) use
`tenantStore.run({ tenantId, unitId, user: null }, ...)`. Nunca filtre `tenantId` à mão em código novo.

**Erros.** O service lança `NotFoundError`, `ConflictError`, `ForbiddenError`, `BadRequestError` de
`shared/http/errors.ts`; o error-handler devolve o status certo. Código antigo usa
`Object.assign(new Error(msg), { statusCode })` e continua funcionando.

**Entre áreas.** Uma área usa outra só pelo `index.ts` dela. Ex.: agendamentos lança a quadra na comanda chamando
a regra de comandas, nunca escrevendo direto na tabela de outra área. Ler tabelas de outra área para relatório é ok.

---

## Frontend

```
frontend/src/
  features/<área>/
    api.ts                  chamadas HTTP da área (único lugar com o cliente HTTP)
    queries.ts              hooks de dados da área: useBookings(), useOpenOrder()...
    components/             partes da tela (linhas, menus, seções, formulários)
    pages/                  compõem os componentes; alvo de até ~300 linhas
    rules.ts                regras só de exibição (formatar, agrupar), nunca regra de negócio
    index.ts                o que outras features podem usar
  shared/ui/                Button, Modal, Badge, Menu... só com tokens do tema
  shared/lib/               cliente HTTP, datas, formatação
```

**Regra de negócio fica no backend.** A tela não decide "pode abrir comanda?", "pode transferir?": o backend
devolve isso (ex.: `actions` no agendamento) e a tela só mostra o que vier. Assim a regra mora num lugar só.

**Cores só pelo tema.** Use `text-fg`, `text-fg-muted`, `bg-surface`, `border-border`, `text-primary-soft-fg`,
`tone-*`. Cor fixa do Tailwind (`text-gray-500`, `bg-orange-50`) quebra o modo escuro e uma troca de marca.

---

## Como o padrão é garantido

`npm run lint` (backend e frontend) e o CI do GitHub em todo PR:

| Regra | Em `modules/`, `features/`, `shared/ui/` | No código antigo |
|---|---|---|
| rota/controller não importa o banco | erro | aviso |
| service não importa `fastify` | erro | aviso |
| área importada só pelo `index.ts` | erro | erro |
| HTTP só na camada de API (sem `axios` na tela) | erro | aviso |
| cor fixa do Tailwind | erro | aviso |
| arquivo com mais de 400 linhas | erro | aviso |

**Trava da dívida.** O CI roda `npm run lint:ci`, que aceita no máximo a quantidade de avisos de hoje
(`--max-warnings` no `package.json`). Mexeu numa tela antiga e criou um aviso novo: o CI falha. Reduziu avisos:
baixe o número no `lint:ci` no mesmo PR. A dívida só diminui.

---

## Andamento da migração

Uma área por PR, sem mudar comportamento. Quem mexer numa área antiga, de preferência a deixa no padrão.

- [x] Base: `shared/`, erros tipados, ESLint nos dois lados, trava no CI, este documento
- [x] Cache de dados com TanStack Query (`shared/lib/queryClient.ts`); primeira área: `features/courts`
  (`useCourts`, `useCourtsOccupancy`, `useInvalidateCourts`). O cache é apagado ao sair ou trocar de conta.
  Ao migrar uma tela: troque o `useEffect` + `useState` de busca pelo hook da área e, depois de salvar,
  chame o invalidate da área em vez de recarregar à mão.
- [ ] Área-modelo `comandas` (back e front)
- [ ] `agendamentos` (inclui `actions` vindas do backend e cache de dados na tela)
- [ ] Rotas que acessam o banco direto: `crm-admin`, `public` (reserva pública), `user`, `support`, `settings`, `audit`
- [ ] Demais áreas

Avisos atuais: backend 6, frontend 216 (194 cores fixas, 14 arquivos acima de 400 linhas, o resto hooks e `any`).
