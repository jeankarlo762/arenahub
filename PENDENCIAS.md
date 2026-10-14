# Pendências pós-merge (origin/main → developer)

Estado em 05/10/2026: a `main` remota está em 0eb935b, com o merge da `developer` (reforma da Prospecção + mudanças do Jean) e os mocks corrigidos. O deploy é manual (Jean).

## Antes do deploy (feito manualmente pelo Jean)

- [x] **Deploy automático na `main`: RESOLVIDO.** O deploy é manual, feito pelo Jean; o push na `main` (0eb935b, 05/10/2026) não publica sozinho. As pendências abaixo continuam valendo **antes de o Jean rodar o deploy**.
- [ ] **Configurar no Railway (Variables do serviço do backend) as variáveis novas do `backend/.env.example` ANTES do deploy** (o push da `main` já foi feito, mas o deploy é manual). Sem elas o código sobe, mas os provedores externos ficam BLOQUEADOS (o `.env.example` marca como OBRIGATÓRIO: sem teto de orçamento e sem ciclo de reset o provedor nunca opera). Copiar os valores do `.env.example` e conferir cada um no console do provedor:
  - **Obrigatórias para os provedores operarem:** `TAVILY_MONTHLY_BUDGET`, `TAVILY_DAILY_BUDGET`, `META_HOURLY_BUDGET`, `META_DAILY_BUDGET`, `GOOGLE_TEXT_SEARCH_PRO_MONTHLY_BUDGET`, `GOOGLE_TEXT_SEARCH_PRO_DAILY_BUDGET`, `GOOGLE_PLACE_DETAILS_ENTERPRISE_MONTHLY_BUDGET`, `GOOGLE_PLACE_DETAILS_ENTERPRISE_DAILY_BUDGET`, `GOOGLE_PLACES_QUOTA_RESET`, `TAVILY_QUOTA_RESET`, `META_QUOTA_RESET`.
  - **Demais (têm default no código, definir se quiser outro valor):** `API_QUOTA_SAFETY_PERCENT`, `API_QUOTA_ALLOW_ABOVE_DOCUMENTED_CAP`, `TAVILY_EXTERNAL_RESERVED`, `GOOGLE_PLACES_QUOTA_TZ`, `TAVILY_QUOTA_TZ`, `GOOGLE_PLACES_QUOTA_SHARED`, `TAVILY_QUOTA_SHARED`, `GOOGLE_EVIDENCE_TTL_HOURS`, `MAX_INTERNAL_PAGES_PER_CANDIDATE`, `MAX_GOOGLE_PAGES_PER_QUERY`, `GOOGLE_TEXT_SEARCH_PRO_MAX_CALLS_PER_RUN`, `GOOGLE_PLACE_DETAILS_ENTERPRISE_MAX_CALLS_PER_RUN`, `GOOGLE_DETAILS_ENRICH_MAX_PER_REQUEST`, `GOOGLE_TEXT_SEARCH_PRO_EXTERNAL_RESERVED`, `GOOGLE_PLACE_DETAILS_ENTERPRISE_EXTERNAL_RESERVED`.
  - **Opcionais (comentadas no exemplo):** `TAVILY_PRIOR_USAGE`/`TAVILY_PRIOR_USAGE_UNTIL`, `GOOGLE_PLACE_DETAILS_ENTERPRISE_PRIOR_USAGE`/`_PRIOR_USAGE_UNTIL` (os pares andam juntos).
  - Também conferir `TAVILY_API_KEY` (opcional, mas sem ela a busca web é pulada) e as credenciais do Google Places/Meta, que não são novas.
  - Lista extraída do diff do `.env.example`; a classificação "obrigatória" vem dos comentários dele e não foi validada rodando o backend sem as variáveis.
- [ ] **2 testes do `backend/src/services/investigation.db.test.ts` falhando** (banco real; rodar com `TEST_DATABASE_URL` apontando para um banco descartável, nunca produção — o teste faz `TRUNCATE` em `Prospect`, `Campaign` etc.):
  - `Google: evidência com proveniência > Enriquecer: só os PRIORIZADOS dentro do saldo do Details são enfileirados…` (esperado 10, recebeu 26; linha ~562).
  - `procedimento de atualização do banco existente > prisma/rehearse-migration.sh…` (esperado 0 tabelas novas após a falha, obtido 5).
- [ ] **Rodar `backend/prisma/rehearse-migration.sh` de novo com o HEAD certo.** O script usa `git show HEAD:backend/prisma/schema.prisma` como "schema de produção". Na execução anterior o HEAD já continha o schema novo, o que provavelmente explica o 5 em vez de 0 (hipótese, a confirmar). Rodar com HEAD no último commit antes das mudanças de schema, ou ajustar o script para receber a referência.
- [ ] **Conferir quais das 8 migrations novas já rodaram em produção** (`prisma migrate status` com a URL de produção, só leitura, ou `SELECT migration_name, finished_at FROM _prisma_migrations WHERE migration_name >= '20260929'`). São 20260929120000 a 20261004120000. O Jean não criou migrations: as colunas dele (`Booking.rentalId`, `Campaign.estado`) entram só por `db push`.

## Mudança de processo de deploy

- [~] **`--accept-data-loss` removido do `start`** (agora `prisma db push` falha em vez de apagar dados). Falta ainda migrar para `prisma migrate deploy`: **Trocar o `prisma db push` do script `start` do backend por `prisma migrate deploy`** (alinhar com o Jean). Hoje cada subida pode apagar coluna/tabela que não esteja no schema. Isso exige que as colunas do Jean ganhem migration (`Booking.rentalId`/índice, `Campaign.estado`) e que o histórico de `_prisma_migrations` de produção esteja consistente com a pasta `backend/prisma/migrations`.

## Limpeza (resquícios do commit d89ab5f)

O filtro `somenteSemSiteNenhum` / `semSiteNenhum` foi removido no merge, substituído por `websiteStatus` (decisão do site). Ainda sobram:

- [ ] `SitePill` em `frontend/src/pages/SuperAdmin/Prospeccao/shared.tsx` (a lista usa `ClassificationPill`; o `LeadDrawer.tsx` ainda importa `SitePill`; o `classification.test.ts` proíbe `<SitePill` na lista).
- [ ] Campos `foundSiteStatus` e `foundWebsiteVerificar` usados só para o rótulo "site próprio achado" em `shared.tsx` e `frontend/src/api/lead.api.ts` (conferir antes se algo mais depende deles, p.ex. o backend e o schema).
- [ ] Estilos adicionados pelo d89ab5f em `frontend/src/index.css` e `frontend/tailwind.config.ts`.

## Observações

- O filtro "só sem site" na tela da Prospecção hoje é o chip **Decisão do site → Provavelmente sem site** (`PROBABLY_NO_WEBSITE`). O `somenteLiberados` (decisão com confiança mínima) só existe no backend e no público `sem_site` da Campanha; não há controle dele na Prospecção.
- Os mocks de `lead-dedupe.service.test.ts` e `details-selection.test.ts` foram corrigidos (5 falhas que já existiam antes do merge). Suíte do backend sem banco: 526 passam, 39 pulados.
