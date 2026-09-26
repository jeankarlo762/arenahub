# Deploy da Prospecção (enriquecimento, telefone E.164, dono do negócio, regras de aceitação)

Branch: `developer`. O backend roda `npx prisma db push --accept-data-loss` no `npm start`, então as **colunas** novas
são criadas sozinhas. Os `UPDATE`s de dados das migrations **não rodam** nesse fluxo. Nada aqui remove coluna nem
valor: `statusSite` é texto (não enum), então o `db push` não apaga nenhum status antigo.

## 0. Backup (antes de tudo)
No Railway (Postgres > Backups) gere um backup manual, ou:

```bash
pg_dump "$DATABASE_URL" -Fc -f backup-antes-prospeccao-$(date +%F).dump
```
Confirme que o arquivo não está vazio (`ls -lh`). Só siga depois disso.

## 1. Dependências novas (backend, já no `package.json`; o `npm install` do build instala)
- `libphonenumber-js` — telefone em E.164 e celular/fixo
- `undici` — health check dos sites com controle de certificado
- `tldts` — domínio registrável (eTLD+1) na comparação nome ↔ site

## 2. Variáveis de ambiente (Railway, serviço do backend)
| Variável | Obrigatória | Para quê |
|---|---|---|
| `GOOGLE_PLACES_API_KEY` | sim (com `PLACES_MOCK=false`) | busca no Places (New) |
| `PLACES_MOCK` | sim | `false` em produção; `true` gera leads de exemplo |
| `TAVILY_API_KEY` | não, mas necessária para achar Instagram/site | Railway > serviço > Variables > `TAVILY_API_KEY` = chave do Tavily. Sem ela a etapa é pulada; classificação, health check e score continuam. Plano grátis: 1.000 buscas/mês (1 crédito por busca) |

## 3. Migrations (colunas novas, todas aditivas, criadas pelo `db push`)
1. `20260925120000_add_site_classifier_fields` — siteUrl, linksEncontrados, fonte, verificadoEm
2. `20260926120000_add_lead_enrichment` — siteStatus, instagramHandle, foundWebsite, foundSiteStatus, foundWebsiteSource, enrichedAt, leadScore (+ índice `nichoId, leadScore`)
3. `20260926140000_add_enrichment_verificar` — instagramVerificar, foundWebsiteVerificar
4. `20260926150000_add_address_components` — addressComponents (JSONB)
5. `20260926160000_add_phone_e164` — phoneE164, phoneCountry, phoneMobile
6. `20260926170000_add_manual_flags` — instagramManual, siteManual
7. `20260926180000_add_site_check_reason` — siteCheckReason, foundSiteCheckReason
8. `20260926190000_add_owner_group` — ownerGroupId (+ índice)

Se preferir aplicar à mão em vez do `db push`: `npx prisma db execute --file prisma/migrations/<pasta>/migration.sql --schema prisma/schema.prisma`
(cada arquivo é só `ALTER TABLE ... ADD COLUMN`; a 2 tem `UPDATE`s, veja o passo 4).

## 4. Status antigos de `statusSite` (automático no boot)
Os valores antigos (`so_plataforma`, `site_quebrado`, `so_redes`, `sem_nada`, `so_link_rede`, `redireciona_rede`)
continuam aceitos nesta versão e são **remapeados sozinhos no boot do backend**, de forma idempotente
(`so_plataforma→so_ota`, `site_quebrado→fora_do_ar`, `sem_nada→sem_site`, `so_redes/so_link_rede/redireciona_rede →
so_instagram | so_facebook | link_bio` conforme o link). O log mostra `[boot] statusSite antigo remapeado em N lead(s)`;
nos boots seguintes não aparece (nada a remapear). Falha nesse passo não impede o backend de subir.
Não precisa rodar o SQL manual da migration 2.

## 5. Reprocessar os leads existentes (depois do primeiro deploy)
Sempre **simulação primeiro** (não grava nada), conferir a tabela, e só então `--apply`. Ordem: sites, depois scores.

```bash
cd backend
npm run db:reprocess-sites                 # simulação: o que seria limpo/reclassificado
npm run db:reprocess-sites -- --apply
npm run db:reprocess-scores                # simulação: telefone E.164, grupos de mesmo dono, score
npm run db:reprocess-scores -- --apply
```
- `db:reprocess-sites` reaplica as regras (blocklist, governo/instituições, agregador, similaridade, nome com a cidade,
  outro estado, mesmo site do Google) ao `foundWebsite` e ao `instagramHandle` salvos. **Nunca** remove o site que o dono
  cadastrou no Google, nem valores informados à mão.
- `db:reprocess-scores` preenche o E.164 que faltava, agrupa negócios com o mesmo **celular** (`ownerGroupId`) e recalcula
  o score de todos.
- Os dois são idempotentes: rodar de novo depois do `--apply` mostra 0 leads a atualizar.

## 6. Como verificar
- `GET /health` responde `ok`; o log do boot não tem erro de `remapear statusSite`.
- Na Prospecção: nenhum lead com site de diretório/agregador (econodata, booking, hotels-brazil...) como "site próprio";
  selo "Mesmo dono de N negócios" aparece só em celular repetido; filtro "Só celular" funciona.
- SQL rápido: `SELECT "statusSite", count(*) FROM "Prospect" GROUP BY 1;` — só valores novos (sem `so_redes` etc.).

## 7. Como reverter
- **Código:** redeploy do commit anterior no Railway. As colunas novas ficam no banco sem efeito (são opcionais).
- **Dados:** restaurar o backup do passo 0 (`pg_restore -c -d "$DATABASE_URL" backup-antes-prospeccao-AAAA-MM-DD.dump`).
  O reprocessamento só limpa `foundWebsite`/`instagramHandle`, muda `statusSite` de websiteUri de plataforma e recalcula
  score/grupos; não apaga leads.
- A busca web (Tavily) pode ser desligada removendo `TAVILY_API_KEY`.

## Comportamento a conferir
- Busca repetida com o mesmo `placeId` **atualiza** telefone, endereço, site, nota e nº de avaliações; não mexe em
  status, responsável, notas nem no enriquecimento.
- Deduplicação só por `placeId`. Mesmo telefone com `placeId`s diferentes **é salvo** e agrupado (`ownerGroupId`, só celular).
- Campanha de WhatsApp envia para o E.164 quando existe.
- Valores de `statusSite`: `sem_site`, `so_instagram`, `so_facebook`, `link_bio`, `so_ota`, `site_proprio`, `fora_do_ar`,
  `sem_https`, `certificado_invalido`, `verificar`.
