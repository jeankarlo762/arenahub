# Deploy da Prospecção (enriquecimento, telefone E.164, dados do Google)

Branch: `developer`. O deploy do backend roda `npx prisma db push` no `npm start`, então as **colunas** novas são
criadas sozinhas. Os `UPDATE`s de dados das migrations **não rodam** nesse fluxo (veja "Dados existentes").

## Dependência nova
- `libphonenumber-js` (backend). Já está em `backend/package.json`; o `npm install` do build instala.

## Variáveis de ambiente (backend)
| Variável | Obrigatória | Para quê |
|---|---|---|
| `GOOGLE_PLACES_API_KEY` | sim (com `PLACES_MOCK=false`) | busca no Places (New) |
| `PLACES_MOCK` | sim | `false` em produção; `true` gera leads de exemplo |
| `TAVILY_API_KEY` | não | enriquecimento por busca web (Instagram e site). Sem ela a etapa é pulada; classificação, health check e score continuam. Grátis: 1.000 buscas/mês (1 crédito por busca) |

## Migrations (em ordem)
1. `20260925120000_add_site_classifier_fields` — siteUrl, linksEncontrados, fonte, verificadoEm
2. `20260926120000_add_lead_enrichment` — siteStatus, instagramHandle, foundWebsite, foundSiteStatus, foundWebsiteSource, enrichedAt, leadScore (+ índice `nichoId, leadScore`) e os UPDATEs abaixo
3. `20260926140000_add_enrichment_verificar` — instagramVerificar, foundWebsiteVerificar
4. `20260926150000_add_address_components` — addressComponents (JSONB)
5. `20260926160000_add_phone_e164` — phoneE164, phoneCountry, phoneMobile

Todas só adicionam colunas com default seguro (nulo, `false` ou `0`), sem perda de dados.

## Dados existentes (rodar uma vez após o primeiro deploy)
No `20260926120000_add_lead_enrichment/migration.sql`, rodar apenas a parte depois de `-- Nova taxonomia de statusSite`
(remapeia `so_plataforma`→`so_ota`, `site_quebrado`→`fora_do_ar`, `so_redes`→`so_instagram|so_facebook|link_bio`,
preenche `instagramHandle` e faz o backfill de `leadScore`):

```bash
cd backend
sed -n '/^-- Nova taxonomia/,$p' prisma/migrations/20260926120000_add_lead_enrichment/migration.sql > /tmp/upd.sql
npx prisma db execute --file /tmp/upd.sql --schema prisma/schema.prisma
```

Telefone em E.164 e `addressComponents` dos leads antigos: clicar em **Enriquecer** em cada aba (a fila preenche o
E.164 em segundo plano). `addressComponents` só vem de uma nova busca no Places para o mesmo lead.

## Comportamento a conferir
- Busca repetida com o mesmo `placeId` **atualiza** telefone, endereço, site, nota e nº de avaliações; não mexe em
  status, responsável, notas nem no enriquecimento.
- Deduplicação por `placeId` e, sem ele, por telefone (E.164).
- Campanha de WhatsApp envia para o E.164 quando existe.
- Novos valores de `statusSite`: `sem_site`, `so_instagram`, `so_facebook`, `link_bio`, `so_ota`, `site_proprio`,
  `fora_do_ar`, `sem_https`, `verificar`.
