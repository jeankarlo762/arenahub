# Pendências pós-merge (origin/main → developer)

Estado em 05/10/2026: a `developer` contém o merge da `origin/main` (22dd2ae) e os mocks corrigidos. A `main` local está igual à `developer`; **a `main` remota ainda NÃO foi atualizada**.

## Antes de qualquer push na `main` / deploy

- [ ] **Confirmar no Railway se o push na `main` dispara deploy automático.** O repo tem `railway.json`, `railway.toml` e `nixpacks.toml`, mas o gatilho fica na configuração do Railway/GitHub. Se disparar, fazer os itens abaixo ANTES do push.
- [ ] **2 testes do `backend/src/services/investigation.db.test.ts` falhando** (banco real; rodar com `TEST_DATABASE_URL` apontando para um banco descartável, nunca produção — o teste faz `TRUNCATE` em `Prospect`, `Campaign` etc.):
  - `Google: evidência com proveniência > Enriquecer: só os PRIORIZADOS dentro do saldo do Details são enfileirados…` (esperado 10, recebeu 26; linha ~562).
  - `procedimento de atualização do banco existente > prisma/rehearse-migration.sh…` (esperado 0 tabelas novas após a falha, obtido 5).
- [ ] **Rodar `backend/prisma/rehearse-migration.sh` de novo com o HEAD certo.** O script usa `git show HEAD:backend/prisma/schema.prisma` como "schema de produção". Na execução anterior o HEAD já continha o schema novo, o que provavelmente explica o 5 em vez de 0 (hipótese, a confirmar). Rodar com HEAD no último commit antes das mudanças de schema, ou ajustar o script para receber a referência.
- [ ] **Conferir quais das 8 migrations novas já rodaram em produção** (`prisma migrate status` com a URL de produção, só leitura, ou `SELECT migration_name, finished_at FROM _prisma_migrations WHERE migration_name >= '20260929'`). São 20260929120000 a 20261004120000. O Jean não criou migrations: as colunas dele (`Booking.rentalId`, `Campaign.estado`) entram só por `db push`.

## Mudança de processo de deploy

- [ ] **Trocar o `prisma db push --accept-data-loss` do script `start` do backend por `prisma migrate deploy`** (alinhar com o Jean). Hoje cada subida pode apagar coluna/tabela que não esteja no schema. Isso exige que as colunas do Jean ganhem migration (`Booking.rentalId`/índice, `Campaign.estado`) e que o histórico de `_prisma_migrations` de produção esteja consistente com a pasta `backend/prisma/migrations`.

## Limpeza (resquícios do commit d89ab5f)

O filtro `somenteSemSiteNenhum` / `semSiteNenhum` foi removido no merge, substituído por `websiteStatus` (decisão do site). Ainda sobram:

- [ ] `SitePill` em `frontend/src/pages/SuperAdmin/Prospeccao/shared.tsx` (a lista usa `ClassificationPill`; o `LeadDrawer.tsx` ainda importa `SitePill`; o `classification.test.ts` proíbe `<SitePill` na lista).
- [ ] Campos `foundSiteStatus` e `foundWebsiteVerificar` usados só para o rótulo "site próprio achado" em `shared.tsx` e `frontend/src/api/lead.api.ts` (conferir antes se algo mais depende deles, p.ex. o backend e o schema).
- [ ] Estilos adicionados pelo d89ab5f em `frontend/src/index.css` e `frontend/tailwind.config.ts`.

## Observações

- O filtro "só sem site" na tela da Prospecção hoje é o chip **Decisão do site → Provavelmente sem site** (`PROBABLY_NO_WEBSITE`). O `somenteLiberados` (decisão com confiança mínima) só existe no backend e no público `sem_site` da Campanha; não há controle dele na Prospecção.
- Os mocks de `lead-dedupe.service.test.ts` e `details-selection.test.ts` foram corrigidos (5 falhas que já existiam antes do merge). Suíte do backend sem banco: 526 passam, 39 pulados.
