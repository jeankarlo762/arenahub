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

---

# Fila persistente, orçamento rígido e classificação em camadas (2026-10-01)

Branch `developer`. Aditivo: nenhuma coluna/valor é removido. `npm start` (`prisma db push`) cria as colunas/tabelas novas;
o SQL equivalente está em `backend/prisma/migrations/20261001120000_investigation_queue_evidence/` (conferido: `prisma migrate diff`
do schema anterior + as duas migrations dá diff vazio). **Não rode nada disto em produção sem backup** (passo 0 acima).

## A. Configuração OBRIGATÓRIA (Railway → Variables)
Sem a janela obrigatória o provedor fica **bloqueado** (com o motivo na tela "Consumo"); o sistema nunca opera sem teto.

| Variável | Obrigatória para | Observação |
|---|---|---|
| `GOOGLE_PLACES_MONTHLY_BUDGET` (OBSOLETA — ver E2) | Google Places | **Sem default** (antes era 5.000, que vale para o SKU Pro). O FieldMask pede telefone/site/avaliação = SKU **Enterprise**, franquia gratuita documentada **1.000/mês**. Acima disso o provedor bloqueia (`ABOVE_DOCUMENTED_CAP`) salvo `API_QUOTA_ALLOW_ABOVE_DOCUMENTED_CAP=true`. |
| `TAVILY_MONTHLY_BUDGET` | Tavily | Franquia gratuita documentada: 1.000 créditos/mês; o código fixa `search_depth=basic` (1 crédito), `auto_parameters=false`. |
| `META_HOURLY_BUDGET` + `META_DAILY_BUDGET` | Instagram/Meta | Business Discovery não tem franquia mensal "grátis": o teto é nosso, conservador. |
| `*_DAILY_BUDGET` / `*_HOURLY_BUDGET` (opcionais) | todos | Também são checados na mesma transação. |
| `API_QUOTA_SAFETY_PERCENT` (10) | — | Fatia de cada janela que nunca é gasta. |
| `GOOGLE_PLACES_EXTERNAL_RESERVED`, `TAVILY_EXTERNAL_RESERVED` (0) | chave compartilhada | Consumo de OUTROS apps/console com a mesma chave **não é observável**: informe um valor conservador. |
| `API_OPERATION_BUDGETS` (JSON, opcional) | — | Ex.: `{"TAVILY:SEARCH_BASIC":{"D":40}}` — teto por operação. |
| `TAVILY_MAX_CALLS_PER_RUN` (30), `META_MAX_CALLS_PER_RUN` (60), `GOOGLE_PLACES_MAX_CALLS_PER_RUN` | — | Teto por execução (lote do worker / clique em Buscar). |

Demais (com default): `SEARCH_CACHE_TTL_HOURS` (168, positivo) / `SEARCH_CACHE_NEGATIVE_TTL_HOURS` (168), `META_CACHE_*` (720), `PLACES_CACHE_TTL_HOURS` (0 = sem cache),
`SITE_FACTS_TTL_HOURS` (168), `INVESTIGATION_WORKER` (true), `INVESTIGATION_CONCURRENCY` (3), `INVESTIGATION_POLL_MS`, `INVESTIGATION_LEASE_MS`,
`INVESTIGATION_MAX_ATTEMPTS` (5), `INVESTIGATION_BACKOFF_BASE_SEC` (60). Os tetos de consulta por lead (`MAX_TAVILY_SEARCHES_PER_LEAD`=3, Google) não mudaram.

## B. Como funciona (resumo operacional)
- **Orçamento**: toda chamada paga (inclusive retry) passa por cache → dedupe → reserva atômica (`ApiUsage`, `SELECT … FOR UPDATE`, hora+dia+mês+operação na mesma transação) → chamada. Não há devolução após erro. `force`/"Reverificar" nunca ignora orçamento. Falha do contador = bloqueia (fail-closed).
- **Decisão × andamento** (colunas separadas): `websiteStatus` (HAS_WEBSITE, PROBABLY_NO_WEBSITE, SOCIAL_ONLY, UNKNOWN, CONFLICT) e `investigationState` (PENDING, PROCESSING, WAITING_QUOTA, WAITING_RETRY, DONE, MANUAL_REVIEW) + próxima ação, tentativas, próxima execução e motivo da espera. Cota/erro/rate limit **nunca** viram "sem site".
- **Fila**: no próprio Postgres, claim com `FOR UPDATE SKIP LOCKED` e lease (recupera worker morto), backoff exponencial, máx. de tentativas → revisão manual. Auth inválida **pausa** a integração (tela "Consumo" → "Retomar integração" depois de corrigir a credencial).
- **Identidade**: URL (Google, busca, bio) é só candidata. Confirma com telefone exato em contato empresarial + nome, endereço completo + nome, ou link exato para o @ confirmado + nome (ou 2 sinais fortes independentes). 403/anti-bot/HTML vazio = "não avaliável". Homônimo/outra unidade = investigar. Plataformas compartilhadas (wixsite, `/site/<negócio>`) são separadas por subdomínio/caminho.
- **Negativo** (`PROBABLY_NO_WEBSITE`/`SOCIAL_ONLY`) só com investigação mínima completa e vigente (Google + Tavily nome+cidade+UF + telefone [+ bio do @ confirmado]), sem candidato pendente e sem etapa interrompida.
- **Score**: potencial comercial (`leadScore`), confiança da classificação (`websiteConfidence`, heurística) e prioridade de investigação (`investigationPriority`) são separados. Status nulo/UNKNOWN/CONFLICT não ganham bônus de "sem site"; mesmo celular não dá bônus de dono.
- **Campanha**: novo público "Só quem não tem site" (`publico: 'sem_site'`) leva só decisão de ausência com confiança ≥ 0,6.

## C. Reclassificar a base existente (SEMPRE simulação primeiro; só evidências armazenadas, zero chamada externa)
```bash
cd backend
npm run db:reclassify-websites                              # SIMULAÇÃO: de→para por decisão, motivos, quantos precisam investigar
npm run db:reclassify-websites -- --out relatorio.json      # relatório completo
# depois de conferir, COM BACKUP:
npm run db:reclassify-websites -- --apply --confirm-backup --keep-legacy --enqueue
```
- `--keep-legacy`: lead **sem evidência armazenada** mantém a decisão antiga até ser reinvestigado (migração gradual). Sem a flag, ele vira `UNKNOWN` (regras novas são mais estritas; "sem site" legado sem evidência não é herdado).
- `--enqueue`: enfileira quem ficou pendente; a investigação roda **sob orçamento** (mais lenta quando o orçamento é curto, nunca menos criteriosa).
- Preserva status comercial, responsável, notas, campanhas. `confirmedWebsite` vira histórico; a validade atual fica em `websiteConfirmation` (legado = não vigente até revalidar por HTTP).

## D. Medir a qualidade (sem inventar números)
```bash
npm run eval:websites -- --seed                              # exemplos SINTÉTICOS (regressão; não é medida real)
npm run eval:websites -- --export-sample 100 --out amostra.json   # amostra real com truth:null → rotule "HAS_WEBSITE"/"NO_WEBSITE"
npm run eval:websites -- --cases amostra.json --out relatorio.json
```
Calcula falso positivo de site, falso "sem site", precisão dos liberados, resolvido automático, revisão manual e consumo por lead resolvido, com IC 95% (Wilson).

## E. Revisão de 2026-10-02: elegibilidade, evidência do Google, ciclo das cotas, lease por token

Migration aditiva: `backend/prisma/migrations/20261002120000_eligibility_lease_tokens/` (`npm start` já aplica pelo `db push`; **backup antes**).
Colunas novas: `Prospect.websiteOutcome`, `Prospect.websiteValidUntil`, `Prospect.investigationLockToken`, `ApiCache.claimToken`, `Campaign.publico`, `CampaignRecipient.skipReason`.

**Efeito esperado no primeiro deploy (por desenho):** todo lead existente tem `websiteOutcome = NULL` → **nenhum** entra em campanha "só sem site" até uma investigação NOVA concluir com evidência vigente (a decisão antiga continua visível como histórico). Campanhas criadas antes desta migration NÃO têm o público gravado (o "só sem site" nunca foi persistido): ficam `publico = 'legacy_unverified'`, as RUNNING são **pausadas** e nenhuma envia nem inicia até revisão explícita (`POST /campaigns/:id/review-audience` com `{"publico":"todos"|"sem_site"}`; revisar não inicia a campanha). Nada é convertido para "todos".
`--keep-legacy` mantém a decisão antiga só como histórico (`websiteOutcome = LEGACY`), nunca como autorização.

### Variáveis novas
| Variável | Obrigatória | Observação |
|---|---|---|
| `GOOGLE_PLACES_QUOTA_RESET`, `TAVILY_QUOTA_RESET`, `META_QUOTA_RESET` | **sim** (sem elas o provedor BLOQUEIA: `INVALID_CONFIG`) | `FIXED` (calendário no fuso `*_QUOTA_TZ`; hora em UTC) · `ANCHOR_DAY:<1-28>` (ciclo mensal que reinicia nesse dia, 00:00 no fuso; só mensal) · `ROLLING` (limite móvel: soma de 60 min / 24 h / 30 dias; **política conservadora**). |
| `*_QUOTA_TZ` (`UTC`) | não | Fuso IANA do reset (ex.: `America/Sao_Paulo`). |
| `GOOGLE_PLACES_QUOTA_SHARED`, `TAVILY_QUOTA_SHARED` (`false`) | não | `true` = o projeto/conta tem outras aplicações → **exige** `*_EXTERNAL_RESERVED` explícito (senão bloqueia). Chaves diferentes nem sempre são franquias independentes. |
| `GOOGLE_PLACES_PRIOR_USAGE` + `GOOGLE_PLACES_PRIOR_USAGE_UNTIL` (idem `TAVILY_*`) | não | Consumo ANTERIOR ao contador, ainda dentro da janela do provedor, descontado do mensal até a data ISO informada. Os dois juntos ou bloqueia. |
| `GOOGLE_EVIDENCE_TTL_HOURS` (720) | não | Vigência da evidência do campo `websiteUri`. **Confira os termos do Google sobre armazenar/reutilizar conteúdo do Places** e ajuste. |
| `MAX_INTERNAL_PAGES_PER_CANDIDATE` (3) | não | Páginas internas (contato/sobre/unidades) lidas por candidato; teto por rodada continua em 8 páginas. |

### O que conferir NO CONSOLE de cada provedor (o código não sabe, não presume)
1. **Google Places**: em qual SKU o FieldMask cai (Enterprise: telefone/site), qual a franquia gratuita mensal desse SKU **e quando/em que fuso o ciclo reinicia** (mês-calendário vs. data de cobrança → `FIXED`/`ANCHOR_DAY`). Place Details (usado só para `placeId` sem evidência) é cobrado como outra operação do Places; aqui conta nas mesmas janelas do Google (conservador).
2. **Tavily**: se os créditos reiniciam no mês-calendário, na data de assinatura (`ANCHOR_DAY`) ou se o limite é móvel (`ROLLING`); e se outras aplicações usam a mesma conta/projeto.
3. **Meta**: o limite do Business Discovery é por janela móvel? (`ROLLING` é o conservador). Qual app/token é compartilhado com outros sistemas.
4. **Consumo anterior**: veja o consumo do ciclo atual no console e informe `*_PRIOR_USAGE`/`_UNTIL` ao ligar o contador novo; senão ele começa do zero e pode ultrapassar a franquia real.
**Mudar `*_QUOTA_RESET`, `*_QUOTA_TZ` ou a âncora NÃO zera o consumo:** a impressão digital do ciclo fica em `ApiQuotaConfig`; se a configuração difere dela (ou há consumo legado e o ciclo novo ≠ `FIXED|UTC`) o provedor fica **bloqueado** (`CONFIG_CHANGED`, visível em "Consumo") e o histórico é preservado. Para reabrir: confira o consumo do ciclo atual no console e rode `npx tsx prisma/reconcile-quota.ts --provider TAVILY --used M=<n> --note "quem/onde/quando"` (Meta: `--used H=.. --used D=..`). O contador nunca diminui; o ciclo anterior vai para `history`.

### Regras que mudaram (resumo)
- **Elegibilidade "só sem site"** (`no-website-eligibility.service.ts`, regra única usada no seletor da lista, na criação da campanha e **no momento do envio**): conclusão FINAL da investigação atual + andamento `DONE` + evidência vigente (`websiteValidUntil`) + cobertura completa (obrigatórias feitas, nada interrompido/vencido) + nenhum candidato pendente + versão do classificador aceita. Quem perde a elegibilidade depois de entrar na campanha vira `SKIPPED` com `skipReason` (o destinatário e o histórico ficam).
- **Google**: só vale como "consultado" a linha `LeadEvidence(GOOGLE, PLACE_FIELDS)` (data real da resposta, versão da coleta, resultado do `websiteUri`). Descoberta (Buscar) grava essa evidência da mesma resposta, inclusive de cache; `placeId` sem evidência vigente faz **uma** chamada de Place Details sob orçamento.
- **Meta**: só resposta com bio acessível conclui `META_BIO` e gera bônus. Conta inexistente/pessoal/não suportada ou Meta não configurada → cobertura alternativa EXPLÍCITA: a busca pelo @ (`TAVILY_HANDLE`) vira obrigatória.
- **`MAX_TAVILY_SEARCHES_PER_LEAD`** menor que a cobertura exigida **não** encolhe a investigação: o negativo fica pendente com `CONFIG_MAX_TAVILY_SEARCHES_PER_LEAD`.
- **Identidade**: unidade/filial avaliada antes de confirmar (telefone central + @ da marca + nome não bastam se os dados estruturados são de outra unidade); página multiempresa só confirma com sinais da MESMA entidade; Wix/Google Sites/`/site/<negócio>`/subdomínio com chave por plataforma (`usuario.wixsite.com/clinica-a` ≠ `/clinica-b`).
- **Datas**: `collectedAt` (coleta real) ≠ `recomputedAt` (recálculo) ≠ `manualConfirmedAt` ≠ `revalidatedAt` (só avança com evidência mais nova). Fato de página vencido é histórico: reinvestiga (`CONFIRMATION_EXPIRED`).
- **Lease**: token único por claim, renovação periódica, gravação de evidência e fechamento condicionados ao token; worker antigo recebe `LeaseLostError` e para sem novas chamadas. Mesmo princípio no claim do `ApiCache`.
- **HTTP grátis**: home acessível porém insuficiente → até `MAX_INTERNAL_PAGES_PER_CANDIDATE` páginas internas (contato > unidades > sobre) do mesmo host.

## E2. Google Places em duas etapas (2026-10-02)

| Etapa | Endpoint | Campos enviados (FieldMask) | Operação / orçamento |
|---|---|---|---|
| Descoberta | `POST places:searchText` | `places.id, places.displayName, places.formattedAddress, places.addressComponents, places.businessStatus, places.primaryType, places.types, places.googleMapsUri, nextPageToken` | `GOOGLE_TEXT_SEARCH_PRO` / `TEXT_SEARCH_PRO` (franquia documentada 5.000/mês) |
| Enriquecimento | `GET places/{placeId}` | `id, nationalPhoneNumber, internationalPhoneNumber, websiteUri, rating, userRatingCount` | `GOOGLE_PLACE_DETAILS_ENTERPRISE` / `PLACE_DETAILS_ENTERPRISE` (franquia documentada 1.000/mês) |

- `assertProMask()` impede o Text Search de ir a campo Enterprise (telefone, website, rating, userRatingCount, horários, reviews, priceLevel). **Confira no console/pricing do Google se esses campos caem mesmo nesses SKUs e nas franquias acima** (o código parte dessa premissa e cada operação tem teto duro na franquia documentada).
- Variáveis novas: `GOOGLE_TEXT_SEARCH_PRO_{MONTHLY,DAILY,HOURLY}_BUDGET`, `GOOGLE_PLACE_DETAILS_ENTERPRISE_{MONTHLY,DAILY,HOURLY}_BUDGET`, `*_MAX_CALLS_PER_RUN`, `*_EXTERNAL_RESERVED`, `*_PRIOR_USAGE(+_UNTIL)` por operação, `GOOGLE_DETAILS_ENRICH_MAX_PER_REQUEST` (25). As antigas `GOOGLE_PLACES_{MONTHLY,DAILY,HOURLY}_BUDGET`, `GOOGLE_PLACES_EXTERNAL_RESERVED`, `GOOGLE_PLACES_PRIOR_USAGE*` e `GOOGLE_PLACES_MAX_CALLS_PER_RUN` **deixam de valer** (sem as novas, cada operação fica `NOT_CONFIGURED`). `GOOGLE_PLACES_QUOTA_RESET/TZ/SHARED` valem para as duas operações. Se o contador antigo `GOOGLE_PLACES` tem consumo, as duas operações novas ficam em `CONFIG_CHANGED` até reconciliar (`npm run db:reconcile-quota -- --provider GOOGLE_PLACE_DETAILS_ENTERPRISE --used M=<n> --note "..."`, idem para o Pro).
- A busca cria leads **sem** telefone/site/nota/avaliações, em `PENDING` sem horário (`AWAITING_DETAILS_SELECTION`): o worker não os pega. "Enriquecer" seleciona só os priorizados (tipo do lugar x aba, endereço com número), sem duplicados (mesmo nome+endereço), sem Details vigente e **dentro do saldo do Details** (máx. `GOOGLE_DETAILS_ENRICH_MAX_PER_REQUEST` por clique); o resto continua aguardando. Fechados e fora da cidade já são descartados na descoberta.
- Antes do Details nada pago roda para o lead (nem Tavily nem Meta) e a classificação legada (`statusSite`) não roda: ausência de `websiteUri` na descoberta **nunca** vira "sem site" (decisão `UNKNOWN` até a evidência do Details). Lead sem telefone nunca entra em campanha de WhatsApp.
- Migration nova (aditiva, idempotente): `20261004120000_prospect_primary_type` (`Prospect.primaryType`), já incluída em `apply-pending-migrations.sh`.
- A tela "Consumo" mostra "Google Text Search Pro" e "Google Place Details Enterprise" separados (usado, saldo, bloqueio e próximo reset por janela).

## F. Atualizar o banco EXISTENTE (procedimento testado)

**Por que não `prisma migrate deploy`:** o histórico de migrations não se reaplica do zero (o banco nasceu com `db push`), e `npm start` roda `db push --accept-data-loss`. As 6 migrations pendentes (`20260930120000` … `20261004120000`) são **aditivas e idempotentes**; o script aplica todas numa **única transação** (falhou = nada mudou) e confere o resultado contra o schema.

**Precondições**
1. PostgreSQL ≥ 13 e as tabelas base (`Prospect`, `Campaign`, `CampaignRecipient`, `Nicho`) presentes. O script verifica.
2. Backend **parado** (ou ao menos `INVESTIGATION_WORKER=false` e nenhuma campanha enviando) durante a aplicação.
3. Backup feito: `pg_dump -Fc "$DATABASE_URL" > backup-$(date +%F).dump` e o arquivo conferido (`pg_restore -l backup.dump | head`).
4. Usuário do banco com permissão de `ALTER/CREATE TABLE`.
5. Primeiro ensaie num banco descartável: `ADMIN_DATABASE_URL=postgresql://user@host:5432/postgres backend/prisma/rehearse-migration.sh` (cria bancos temporários, **nunca** usa produção; `npm run test:db` também o executa).

**Aplicar**
```bash
cd backend
DATABASE_URL="postgresql://…produção…" prisma/apply-pending-migrations.sh --confirm-backup --out-dir ./pre-migracao
# depois suba o backend; `npm start` (db push) vira no-op porque o banco já bate com o schema
```
O script grava `./pre-migracao/campaign-status-before.csv` (status das campanhas antes de pausá-las) e imprime quantas campanhas foram pausadas.

**O que o ensaio prova** (`rehearse-migration.sh`, banco com o schema de produção `HEAD` + 200 leads, 4 campanhas, 40 destinatários): nenhuma linha perdida/alterada (md5 das colunas existentes); campanhas antigas `legacy_unverified` e a RUNNING pausada; tabelas novas criadas; `prisma migrate diff` vazio; reaplicar não muda nada nem repausa campanha já revisada; falha injetada no fim da transação deixa o banco **idêntico** (rollback total) e a aplicação corrigida conclui; `pg_restore --clean` do backup devolve o estado original.

**Recuperação**
- *Falha durante a aplicação* (exit 4): rollback automático; corrija a causa e rode de novo. Nada a restaurar.
- *Banco difere do schema depois* (exit 5): rode o `prisma migrate diff … --script` indicado e avalie; não suba o backend.
- *Problema depois de subir*: pare o backend e restaure `pg_restore --clean --if-exists -d "$DATABASE_URL" backup.dump` (volta colunas/status originais; tabelas novas ficam, inofensivas) e reimplante a versão anterior. Só o status das campanhas pausadas precisa do CSV se você optar por reverter sem restaurar o dump.
- A versão anterior do app ignora as colunas novas, então reverter o app sem tocar no banco também funciona (campanhas continuam pausadas).

## G. Limites reais
- Consumo de outros consumidores da mesma chave não é observável; o ciclo de reset é a SUA declaração (configuração), não uma leitura do provedor.
- Confiança é heurística, não calibrada. Nada garante 100%: o objetivo é precisão dos liberados; incerteza vai para revisão manual. **Os testes são sintéticos/comportamentais: não medem precisão real** (isso exige amostra real rotulada — seção D).
- Meta Business Discovery só lê contas Business/Creator; conta pessoal = bio ilegível (decisão segue pela cobertura alternativa, sem o bônus de bio).
- Wix: o 1º segmento do caminho é tratado como identificador do site; páginas do site "principal" da conta (sem slug) podem ser vistas como sites distintos (gera candidato a mais, nunca prova negativa).
- Unidade/filial: a prova da unidade vem de JSON-LD, do texto visível de contato/endereço/rodapé ("Cidade - UF") e das páginas internas lidas. Telefone/@ compartilhado (outro lead usa o mesmo) ou site multiunidade **sem** prova da unidade ficam `PLAUSIBLE`/`BRAND_OTHER_UNIT` (UNKNOWN). Limite: a detecção textual é heurística (padrão "Cidade - UF"); site de rede que não cita cidade em lugar nenhum e cujo telefone/@ não é compartilhado com outro lead da base ainda pode confirmar a unidade errada — revisão manual para redes.
- Testes de banco: `TEST_DATABASE_URL=… npm run test:db` (Postgres descartável com o schema aplicado).
