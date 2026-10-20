# Plano de execução — migrar o módulo Comercial do Super Admin (ArenaHub) para o CRM Grupo MK

Origem: `C:\Users\jeank\Desktop\arenahub` (Fastify 4 + Prisma 5 + React/Vite, módulo em `/superadmin/comercial/*`, `/superadmin/pipeline`, `/superadmin/briefing`, `/superadmin/contratos`, `/superadmin/integracoes/*`).
Destino: `C:\Users\jeank\Desktop\CRM GRUPOMK` (Next.js 16 App Router, Server Actions, NextAuth v5, Prisma 6, Tailwind 4, Railway).

Este documento tem duas partes: **A) o plano** (decisões, fases, critérios de aceite) e **B) a especificação para replicar** (modelos, regras, constantes, telas). Quem executar deve ler os arquivos-fonte citados; aqui estão os fatos levantados por leitura integral dos dois projetos.

> Pré-requisito de quem executar no destino: o `AGENTS.md` do CRM avisa que este Next.js 16 tem mudanças de API. Ler `node_modules/next/dist/docs/` antes de escrever código (em especial `middleware.ts` vs `proxy.ts`, Route Handlers, `serverActions.bodySizeLimit`).

---

# REGISTRO DE EXECUÇÃO

Decisões D1–D10 adotadas conforme as recomendações da seção A2 (sua instrução: "faça o que você ver que faz mais sentido"). Nada foi commitado nem publicado.

## 18/10/2026 — Super Admin vira o módulo "ArenaHub" do CRM (F10 concluída)
Branches `feat/superadmin-para-crm` (ArenaHub) e `feat/modulo-arenahub` (CRM `crm-mk`, Fastify + React — não o Next.js descrito abaixo).
- **ArenaHub:** saem o painel `/superadmin` (frontend), as rotas `/api/superadmin/*`, pipeline, briefing (inclusive o link público), contratos e ZapSign. O login de contas sem arena é recusado. Entra a API de administração `/api/integrations/crm/admin/*` (mesma chave `CRM_PROVISION_API_KEY`), com os mesmos caminhos e respostas do antigo `/api/superadmin`. O núcleo de provisionamento ficou em `tenant-provisioning.service.ts` e `provision.schema.ts`.
- **Suporte:** os tickets continuam nascendo no ArenaHub e são espelhados no Suporte do CRM (`/api/public/support`); as respostas da equipe voltam por sincronização (`crm-support-sync.service.ts`, a cada 2 min e ao abrir a conversa).
- **Site:** `POST /api/public/leads` repassa o lead para o funil do CRM (`/api/public/site-leads`).
- **Variáveis novas no ArenaHub:** `CRM_URL`, `CRM_INBOUND_API_KEY` (= `SUPPORT_INBOUND_API_KEY` do CRM), `CRM_FRONTEND_URL` e `BACKEND_URL` (obrigatória para conectar o Gmail).
- As tabelas do comercial (`PipelineLead`, `Briefing*`, `Contract`, `ZapSignConfig`) **continuam no banco**: nenhum dado foi apagado. Removê-las é um passo separado, depois de conferir que os imports para o CRM estão completos.

## 26/09/2026 — F0 e parte da F1 (no CRM, branch `master`, working tree)
**Feito**
- `prisma/schema.prisma`: campos novos em `Prospect` (`contactName`, `siteStatus`, `siteDestination`, `whatsappDigits`, `searchTabId`), `Campaign` (público por filtro e variações), `CampaignMessage.messageUsed`, `Implantation` (campos do kanban), `Company` (`legalName`, `address`), `ArenaHubClient` (`phone2`, `externalTenantId`), `Contract.implantationId`, `FormTemplate.kind`; modelos novos `ProspectSearchLog` e `ImplantationStageConfig`. Tudo **aditivo**: nenhum comportamento atual muda.
- Migration `prisma/migrations/20260926210000_comercial_migracao_fundacao/migration.sql` (gerada por `prisma migrate diff`, com backfill de `whatsappDigits`).
- Código puro portado, com **35 testes** passando (`npm test`): `src/lib/br-document.ts`, `src/lib/prospect-utils.ts` (cidades, ranking, cadência, normalização, constantes), `src/lib/site-classifier.ts` (com guarda de SSRF).
- Vitest 2.1 instalado (a versão 5 exige `@types/node` ≥ 22 e o CRM usa 20).

**Não testado:** a migration não foi aplicada em banco (não há Postgres local nesta máquina). Antes de subir, rodar `prisma migrate deploy` num banco de teste.

**Achados novos (mudam o plano)**
1. **O CRM já tem um fluxo próprio de implantação** com 8 etapas: `venda_realizada → coleta_de_dados → configuracao → importacao → treinamento → validacao → go_live → concluido` (`src/lib/actions/implantations.ts`, botão "avançar etapa", contagem no dashboard do MK Arena). Na F5 é preciso **unificar** com as 7 etapas do ArenaHub. Proposta de mapeamento para a migration de dados: `venda_realizada→CADASTRO`, `coleta_de_dados→FICHA_TECNICA`, `configuracao→CONFIGURACAO`, `importacao→CONFIGURACAO`, `treinamento→VALIDACAO`, `validacao→VALIDACAO`, `go_live→PRONTO_ENTREGA`, `concluido→ENTREGA_RECENTE`. Por isso o default de `Implantation.stage` **não foi alterado** na F1.
2. **O working tree do CRM tinha alterações não commitadas** (escopo por `operationId` em prospects/abas, Asaas, configurações comerciais, entregas em `Opportunity`) **sem migration**: as tabelas `commercial_settings`, `commercial_message_templates`, `asaas_config` e as colunas `operationId` e `opportunities.scheduledDeliveryAt/deliveryMeetLink` não existem em nenhuma migration commitada. Sem elas, `prisma migrate deploy` em produção não cria essas estruturas. Não incluí isso na minha migration; o SQL correspondente foi gerado e guardado no scratchpad da sessão e deve virar uma migration própria, decidida por quem é dono desse trabalho.
3. Trocar os status de prospect (D7), o cliente Places (D5) e a UI de prospecção mexem em arquivos com essas alterações pendentes (`prospects/page.tsx`, `prospect-search.ts`, `prospects.ts`), então ficam para a F2, depois que esse trabalho for commitado ou combinado.

**Próximos passos:** (a) definir o destino das alterações pendentes do CRM; (b) F2 (Prospecção): Places API New, seed dos 8 status com migração dos valores antigos, permissões novas, telas.

---

# PARTE A — PLANO

## A1. Conclusão principal: não é uma cópia, é uma fusão

O CRM **já tem cerca de metade** do comercial. Migrar é, na maior parte, **completar e reconciliar**, não portar do zero.

| Área | Origem (ArenaHub) | Destino (CRM) hoje | Situação |
|---|---|---|---|
| Prospecção: abas por nicho, busca Google Places, cota, aviso de busca repetida, filtros, paginação, ações em massa, importar/exportar | Completa (`Prospeccao.tsx`, `lead.service.ts`) | Backend de busca pronto (`google-places.ts`, `actions/prospect-search.ts`), **tela não ligada**; sem abas, cota, filtros, importação, exportação | **Grande lacuna (UI + regras)** |
| Classificação do site (sem_nada / redireciona_rede / …) | `site-classifier.service.ts` | Não existe | **Portar** |
| Campanhas de WhatsApp por filtro (status, nicho, cidade, limite, variações, delay, duplicar, pausar) | Completa | Existe por lista/template, só `{{nome}}`; sem variações, sem alvo por status, sem cadência, sem UI de delay; ações sem checagem de permissão; supressão ignorada no disparo real | **Lacuna média + correções** |
| Cadência de contato (Contato 1/2/3, Sem retorno) | Avança a cada envio com sucesso | Não existe; statuses de prospect são outros | **Portar** |
| Kanban de implantação (7 etapas, DnD, cores, follow-up 3/7/10/15) | `PipelineLead` + `Pipeline/*` | `Implantation` mínimo (`stage`, checklist); pipeline de **vendas** (`Opportunity`) é outra coisa | **Grande lacuna** |
| Briefing dinâmico (CADASTRO/TÉCNICO), wizard público | `Briefing*` + `DynamicForm.tsx` (930 linhas) | `FormTemplate/FormField/FormLink/FormResponse` genéricos (7 tipos), `/f/[token]` | **Estender** |
| Contratos + ZapSign | Completo | Completo (`/financeiro/contratos`, webhook, PDF) | **Ligar ao kanban; corrigir CNPJ** |
| Calendário de entregas + mensagem `DELIVERY_INVITE` + link Meet padrão | Completo | Existe (`/comercial/entregas`, `CommercialSettings`, template) | **Reapontar para Implantação** |
| Configurações comerciais | Meet + templates | Existe | OK |
| ZapSign (config/webhook) | Completo | Completo | OK |
| Asaas | Config + subconta + Pagamentos | Só config | **Opcional (D6)** |
| Provisionamento de arena (criar tenant, quadras, bar…) | Acoplado ao domínio ArenaHub | Não existe (não existe tenant no CRM) | **Decisão D1** |
| Dashboard comercial, Relatórios | Placeholder | Placeholder | **Fora (construir depois)** |

## A2. Decisões que você precisa tomar antes de começar

Cada uma tem recomendação. Sem D1, D2 e D4 não dá para começar as fases 4 a 8.

| # | Decisão | Recomendação | Por quê |
|---|---|---|---|
| **D1** | Criar tenant / auto-configurar arena (hoje `pipeline-provisioning.service.ts`) | **Manter o código no ArenaHub** e o CRM chamar uma API interna protegida por token de serviço | Esse código importa `courtService`, `barService`, `businessHoursService`, `marketingService`… (domínio arena). Portar duplicaria regra e o CRM não tem tenant |
| **D2** | Onde vive o kanban | **Estender `Implantation`** (+ `ImplantationStageConfig`) em vez de criar um modelo novo | O CRM já tem `ArenaHubClient → Implantation` e a tela `/mk-arena/implantacoes` |
| **D3** | Responsáveis `Max` / `Jean` (fixos no código) | Virar usuários do CRM (`Prospect.ownerId`) | O CRM já tem `ownerId → User` |
| **D4** | Migrar dados de produção? (prospects, campanhas, leads do pipeline, contratos, respostas de briefing) | **Sim** para prospects, nichos, leads do pipeline, contratos e briefings; **não** para o histórico de destinatários de campanhas (só as campanhas em si, como concluídas) | Existem clientes reais em `ENTREGA_RECENTE` |
| **D5** | API do Google Places | Usar a **Places API (New)** como no ArenaHub (`places:searchText` + FieldMask, 1 chamada por cidade) | O CRM usa a API legada (1 busca + 1 *details* por lugar) e traz no máximo 20 resultados por cidade; custo e cota diferem |
| **D6** | Escopo opcional: Gmail OAuth (e-mail), Asaas subconta/Pagamentos, WhatsApp Cloud | **Fora do MVP.** WhatsApp Cloud é das arenas (não comercial). E-mail e Asaas entram numa fase opcional | Nenhum deles é usado pelo fluxo comercial hoje |
| **D7** | Statuses de prospect (CRM: `nao_trabalhado, em_contato, qualificado, convertido, descartado`) | Substituir pelos 8 da cadência e migrar: `nao_trabalhado→nao_contatado`, `em_contato→contato_1`, `qualificado→negociando`, `convertido→fechado`, `descartado→recusado` | A cadência automática depende de `contato_1/2/3` |
| **D8** | Entregas hoje em `Opportunity.scheduledDeliveryAt` (CRM) vs `PipelineLead.scheduledDeliveryAt` (ArenaHub) | Passar a agendar em `Implantation`; o calendário lê de Implantação | Entrega é do onboarding, não da venda |
| **D9** | Formulário público "Tenho interesse" (`POST /api/public/leads`, consumido pelo site do ArenaHub) | O CRM expõe um endpoint público equivalente (com *rate limit*) e o site passa a chamá-lo | Senão o lead do site continua caindo no ArenaHub |
| **D10** | Réplicas | **Uma única réplica** do CRM | WhatsApp (socket em memória), loop de campanha e `setInterval` são por processo |

## A3. Ordem de execução (fases)

Tamanhos: **P** ≈ até 1 dia, **M** ≈ 2 a 4 dias, **G** ≈ 1 a 2 semanas (uma pessoa).

| Fase | Entrega | Tam. | Depende de |
|---|---|---|---|
| **F0** | Decisões D1–D10, ambiente, branch, backup, ler docs do Next 16 | P | — |
| **F1** | Fundação: schema/migrations, seed de status e permissões, utilitários (CNPJ/telefone, site-classifier, cidades), Places New, criptografia já existente | M | F0 |
| **F2** | **Prospecção completa** | G | F1 |
| **F3** | **Campanhas** (alvo por filtro, variações, cadência, pausar/retomar, duplicar) + correções de segurança | M | F2 |
| **F4** | Formulários/Briefing (kind, tipos especiais, wizard público, reordenação, trava por contrato) | G | F1 |
| **F5** | **Kanban de implantação** (7 etapas, DnD, cores, regras de transição, drawer, follow-ups, arquivados, entrega) | G | F1, F4 |
| **F6** | Contratos ligados ao kanban + avanço automático ao assinar | M | F5 |
| **F7** | Integração com o ArenaHub (API de provisionamento nos dois lados) | M | F5, D1 |
| **F8** | Configurações comerciais + Integrações (ZapSign, Asaas teste) + formulário público de interesse | P | F1 |
| **F9** | Migração de dados de produção (script idempotente) | M | F2–F6 |
| **F10** | Testes, revisão de permissões/auditoria, responsividade, virada e desligamento do comercial no ArenaHub | M | tudo |
| **F11 (opcional)** | Gmail OAuth + envio de e-mail em campanha, Asaas subconta/Pagamentos, dashboard e relatórios comerciais | G | F10 |

Sequência sugerida de entrega em produção (cada passo é publicável sozinho): F1 → F2 → F3 → F4 → F5 → F6 → F7 → F8 → F9 → F10.

## A4. Detalhamento por fase

### F0 — Preparação
1. Fechar D1–D10 (seção A2).
2. Criar branch no CRM (`feat/comercial-migracao`) e um Postgres de teste (o README do CRM diz que o schema foi gerado sem banco local; validar as migrations num banco real antes de tudo).
3. Backup do Postgres de produção do ArenaHub e do CRM.
4. Inventariar valores reais de produção que a migração precisa mapear (rodar no CRM e no ArenaHub):
   - `SELECT stage, count(*) FROM implantations GROUP BY 1;` (CRM) — mapear os valores atuais (default `venda_realizada`) para as 7 etapas novas.
   - `SELECT status, count(*) FROM prospects GROUP BY 1;` (CRM).
   - `SELECT status, count(*) FROM "Prospect" GROUP BY 1;` e `SELECT stage, count(*) FROM "PipelineLead" GROUP BY 1;` (ArenaHub).
5. Confirmar variáveis de ambiente do destino (ver B9).

### F1 — Fundação
**Schema (Prisma, ver B1):** `Prospect` (+campos), `ProspectSearchTab` (vira o "nicho"), `ProspectSearchLog`, `Campaign`/`CampaignMessage` (+campos), `Implantation` (+campos), `ImplantationStageConfig`, `FormTemplate.kind`, `Company` (+`legalName`, `address`), `Contract.implantationId`, `ArenaHubClient` (+`phone2`, `externalTenantId`).
**Seed:** `StatusDefinition` de prospect com os 8 status e cores (B2); permissões novas (B7); templates `DELIVERY_INVITE` (já existe) e formulários padrão (B5); estágios do kanban (B3).
**Código de suporte** (portar de `backend/src`, adaptando para `src/lib/`):
- `services/site-classifier.service.ts` → `src/lib/site-classifier.ts` (inclui guarda de SSRF e lista `BLOCKED_DOMAINS`, B4).
- `utils/br-document.ts` → `src/lib/br-document.ts` (`isValidCNPJ`, `isValidBrazilianPhone`) + validadores de CPF/CNPJ do front (`frontend/src/utils/format.ts`: `formatPhone`, `formatCPFCNPJ`, `isValidCPFOrCNPJ`, `formatCEP`, `formatBRLInput`, `parseBRLInput`, `fetchAddressByCEP` via ViaCEP).
- `parseCidades`, `splitCidade`, `compareLeads` (de `lead.service.ts`) → `src/lib/prospect-utils.ts`, **com testes** (B8).
- Trocar `google-places.ts` para Places API New (D5) e suportar `PLACES_MOCK`.
**Critério de aceite:** `prisma migrate deploy` limpo num banco vazio e num banco com dados atuais; seed idempotente; testes unitários dos utilitários passando.

### F2 — Prospecção completa
Rota: `/comercial/prospects` (e as páginas por operação `/mk-*/prospeccao`, que já reusam `OperationProspeccaoPage`). Spec de tela em B6.1.
Tarefas:
1. **Abas por nicho** = `ProspectSearchTab` (criar, apagar com confirmação "e todos os leads dela", trocar de aba zera filtros). Ligar o `NewTabModal` já existente (corrigir o bug: o botão chama `setOpen(false)` antes do resultado).
2. **Busca:** campo de cidades (`"Tubarão, Itajaí - SC"`), máx. 10 cidades, UF propagada, dedupe global por `googlePlaceId`, classificação do site com concorrência 5, retorno `{encontrados, novos, duplicados}` (B4.2).
3. **Cota mensal** (5000, exibida "X de Y", vermelha ≥ 90%) contando `ProspectSearchLog` sem `mock`. **Decidir se bloqueia** ao atingir o limite (hoje, na origem e no destino, só informa; recomendo bloquear com confirmação).
4. **Aviso de busca repetida** (janela de 7 dias por nicho+cidade; a checagem hoje é feita no front, mover para a action).
5. **Filtros** (situação do site, cidade, status, responsável, nota mínima 3/3.5/4/4.5, avaliações mín./máx.), **paginação** 25/50/100/200 (padrão 50), contador "N de M". Na origem os filtros são no cliente sobre a lista inteira do nicho; no CRM fazer **no servidor** (paginação real) para escalar.
6. **Tabela** com as 11 colunas (B6.1), edição inline de status, responsável e notas (salva no blur, Esc cancela, máx. 2000), link de WhatsApp com mensagem padrão.
7. **Ações em massa:** aplicar status, aplicar responsável, excluir (a seleção é limpa ao mudar filtro/aba; "selecionar todos os N filtrados").
8. **Importar planilha** (`.csv/.xlsx/.xls`, até 5000 linhas, prévia editável, dedupe por WhatsApp normalizado, linhas com aviso vêm desmarcadas) e **Exportar** (CSV com BOM UTF-8 e `\r\n`; XLSX com cabeçalho em negrito e congelado; neutralizar fórmulas prefixando `'` em `= + - @`; respeitando filtros). Implementar como **Route Handlers** (`POST /api/comercial/prospects/import-preview`, `GET /api/comercial/prospects/export`), não Server Actions (upload e download binário; o limite padrão de corpo de Server Action é baixo).
   Biblioteca: o CRM tem `xlsx@0.18.5` **instalado e não usado**, e a versão do npm tem vulnerabilidades conhecidas; como esta rota processa arquivo enviado por usuário, **usar `exceljs` + `csv-parse`** como na origem.
9. Permissões e auditoria em toda action (B7): hoje `updateProspectOwner`/`bulkImportProspects` etc. já checam permissão; manter o padrão `requireUser` → `hasPermission` → zod → `logAudit`.
**Aceite:** dá para prospectar do zero (criar aba → buscar 2 cidades → ver classificação → filtrar → marcar em lote → exportar) sem sair da tela; busca repetida avisa; cota atualiza; importação ignora duplicados; nenhuma action sem checagem de permissão.

### F3 — Campanhas
Rotas: `/comercial/campaigns`, `/comercial/campaigns/novo`, `/comercial/campaigns/[id]`, `/mk-*/campanhas`. Spec em B6.2 e B4.3.
Tarefas:
1. Estender `Campaign`: `audienceKind` (`list` | `filter`), `targetStatus`, `searchTabId`, `city`, `sendLimit`, `messageVariations String[]` (1 a 20, até 1000 caracteres cada), `delayMinSec/MaxSec` (a UI grava um **delay único**, igual nos dois campos). Manter a campanha por lista já existente.
2. Ao criar por filtro: selecionar prospects com `status = targetStatus`, `whatsapp != null` e filtros de aba/cidade; **se `sendLimit > 0`, ordenar por `compareLeads` (menos site, mais nota, mais avaliações) e cortar**; congelar destinatários em `CampaignMessage` (nome = contato ou negócio); erro claro se nenhum lead casar.
3. **Disparo** (`lib/campaign-dispatch.ts` já existe): escolher variação **ao acaso** por destinatário; guardar `messageUsed`; **avançar a cadência** após cada envio com sucesso (`nao_contatado→contato_1→contato_2→contato_3→sem_retorno`, só se o status ainda for o `targetStatus`); **respeitar `SuppressionEntry`** (hoje ignorada); só uma campanha `em_andamento` por vez (409); exigir WhatsApp conectado (409); retomar campanha em andamento no boot (já existe).
4. **Ações:** iniciar, pausar, retomar, **duplicar** (nome + " (cópia)", copia alvo, variações, delay, limite, cidade), excluir (bloqueado se em andamento).
5. **UI:** cartão com contadores e barra de progresso `(enviadas+falhas)/total`; atualização automática (lista a cada 5 s, detalhe a cada 4 s enquanto em andamento, QR a cada 3 s) via componente cliente que consulta um Route Handler `GET` de status; detalhe com tabela de destinatários (nome, WhatsApp, status, mensagem usada, erro no `title`).
6. **Correções no que já existe** (achados do levantamento): `createCampaign`, `bulkMarkSent`, `adjustFunnelCounts`, `connect/disconnect WhatsApp`, `start/pause` só chamam `requireUser` — **exigir permissão e auditar**; remover ou proteger as ações "simuladas" de e-mail/SMS; `campaign-dispatch.ts` deve tratar dois processos (uma réplica, D10).
**Aceite:** campanha por filtro respeita limite e ordenação; cadência avança; pausar/retomar sem duplicar envio; usuário sem permissão recebe erro; supressão respeitada.
**Risco a comunicar:** disparo em massa por Baileys (número não oficial) pode levar o número a ser banido pelo WhatsApp. A origem não tem limite diário, aquecimento nem "digitando…". Recomendo, no mínimo, limite diário configurável e delay mínimo.

### F4 — Formulários / Briefing
Spec em B5. Tarefas:
1. `FormTemplate.kind` (`generic` | `cadastro` | `tecnico`); **um template ativo por `kind`** (ativar um desativa os outros do mesmo tipo, em transação); não excluir template que tem respostas.
2. Tipos de campo: 7 genéricos (já existem) + `BUSINESS_INFO` (só `cadastro`) + `COURTS_LIST`, `BUSINESS_HOURS`, `PAYMENT_FEES`, `BAR_PRODUCTS`, `BAR_CATEGORIES`, `USERS`, `TIME_PERIODS`, `COUPONS`, `PUBLIC_SLUG` (só `tecnico`), com validação por Zod (B5.3). O tipo `PUBLIC_SLUG` existe na origem mas **falta** no modal do editor e no `briefing.api.ts` — incluir no destino.
3. **Reordenar campos** (o editor do CRM não reordena; a origem usa setas ↑↓, sem DnD).
4. **Link público por implantação:** campo `Implantation.briefingToken` (12 hex, reaproveitado, sem expiração) e página pública `/briefing/[token]` (adicionar `/briefing` a `PUBLIC_PATHS` do middleware e `/api/public/briefing` ao rate limit). Ela mostra o menu Cadastro/Técnico; **Técnico bloqueado até o contrato estar `assinado`**; wizard **um campo por página** com barra de progresso, "Voltar/Continuar/Enviar", validação de obrigatórios e volta à primeira página inválida.
5. **Efeito colateral do Cadastro** (`BUSINESS_INFO`): atualiza os dados do cliente (Company/Contact/ArenaHubClient) e, se ainda não houver tenant, aciona a criação (D1, na F7).
6. Sem trava de reenvio: cada envio cria uma nova `FormResponse`; a última vale.
7. Mostrar respostas no drawer do kanban, com o formatador de resumo (B6.3).
**Aceite:** montar template no editor, gerar link, preencher no celular, ver respostas no cartão; Técnico só abre depois de assinar.

### F5 — Kanban de implantação
Spec em B3 e B6.3. Rota: `/mk-arena/implantacoes` (lista/quadro) e drawer de detalhe.
Tarefas:
1. **Modelo:** estender `Implantation` (B1) e criar `ImplantationStageConfig`. As 7 etapas fixas: `CADASTRO, CONTRATO, FICHA_TECNICA, CONFIGURACAO, VALIDACAO, PRONTO_ENTREGA, ENTREGA_RECENTE` + etapas customizadas `CUSTOM_<uuid>`; cor editável por etapa.
2. **Quadro** com `@dnd-kit/core` (`PointerSensor`, distância 6), colunas de 288 px com `border-t-4` na cor da etapa, cartões de 260 px. Instalar `@dnd-kit/core` e `@dnd-kit/utilities` (o CRM ainda não os tem).
3. **Regras de transição** (`assertStageTransition`, B3.2) e regras do arraste: regredir pede confirmação; arrastar para CONTRATO sem contrato abre o painel do contrato; arrastar para ENTREGA_RECENTE sem `deliveredAt` pede "marcar como entregue".
4. **Cartão** com sub-status derivado por etapa e botões por etapa (B3.3).
5. **Drawer** com abas Visão geral, Configuração, Briefing, Contrato, Follow-up (B6.3).
6. **Follow-ups 3/7/10/15 dias** (só depois de entregue), **arquivar/desarquivar** e a tela "Clientes arquivados", **agendar entrega** (data/hora + link Meet com padrão de `CommercialSettings`), mover o **calendário de entregas** para ler de `Implantation`.
7. **Novo lead** ("+ Novo lead", B6.3): campos, máscaras e validações (CPF/CNPJ com dígito verificador, CEP com ViaCEP, valores em BRL).
8. Conversão Prospect → implantação: na origem **não há botão** (o lead do pipeline nasce à mão ou do formulário "Tenho interesse"). No CRM já existe Prospect → Lead → Oportunidade → Venda; **definir o gatilho** (recomendo: ganhar a oportunidade da operação MK Arena cria `ArenaHubClient` + `Implantation` em `CADASTRO`; hoje `sale-automation.ts` é só um *stub* que loga).
9. Mapear as etapas atuais de `Implantation` para as novas (F0.4) na migration de dados.
**Aceite:** todo o fluxo A→G da seção B3.1 funciona no CRM sem tocar no ArenaHub, exceto os passos de tenant (F7).

### F6 — Contratos
1. `Contract.implantationId` (único). Botão "Criar contrato" no cartão/drawer: cria a partir dos dados do cliente (`clientName/Document/Email/Phone/Address`, `monthlyValue`) e, se a etapa for `CADASTRO`, avança para `CONTRATO`.
2. **Ao assinar** (webhook ZapSign já existente em `/api/webhooks/zapsign/[secret]` ou "marcar como assinado"): se a implantação está em `CONTRATO`, avançar para `FICHA_TECNICA` (melhor esforço; log de erro sem falhar o webhook). Isso também libera o formulário Técnico.
3. **Corrigir o PDF:** o CNPJ da contratada é o placeholder `00.000.000/0001-00` **nos dois projetos** e o texto das cláusulas traz aviso "revisar com jurídico". Obter o CNPJ e as cláusulas finais.
4. Estados: `rascunho → enviado → assinado` (+ `cancelado`, hoje sem endpoint que o defina; o CRM tem `cancel`). Editar/excluir só em rascunho. `downloadContractPdf` e `closeOpportunityWon` hoje sem `hasPermission`: corrigir.
**Aceite:** enviar contrato ao ZapSign, assinar na sandbox, ver a etapa avançar sozinha e o Técnico liberar.

### F7 — Integração com o ArenaHub (D1)
**No ArenaHub** (`backend/src/routes`, novo `crm-integration.routes.ts`, autenticado por `Authorization: Bearer <ARENAHUB_SERVICE_TOKEN>` comparado com `timingSafeEqual`, sem JWT de usuário):
- `POST /api/integrations/crm/tenants` — equivale a `createTenantFromLead` (`name, email, phone, phone2, mrrValue, setupFee, document, legalName, ownerName`). Idempotente por e-mail (409 se ativo, reativa se inativo, como `createOrReactivateTenant`).
- `POST /api/integrations/crm/tenants/:id/provision` — equivale a `provisionTenant`/`autoConfigure`, recebendo o payload do briefing Técnico já convertido (B5.4). Retorna `generatedPasswords`.
- `GET /api/integrations/crm/tenants/:id/status` — `{ courtsCount, active }` (o CRM precisa do número de quadras para validar a etapa `VALIDACAO`).
**No CRM:** cliente HTTP (`src/lib/arenahub-api.ts`), env `ARENAHUB_API_URL` e `ARENAHUB_SERVICE_TOKEN`, gravar `ArenaHubClient.externalTenantId`; botões "Criar tenant" e "Auto configuração" do cartão chamam esses endpoints; a "Configuração manual" (`ConfiguracaoPage`, 631 linhas) **permanece no ArenaHub** (link externo) na primeira entrega.
**Segurança:** não replicar o usuário de suporte automático (`suportemk-<slug>@gmail.com` com a **senha fixa `MK@suporte!`** no código, em `tenant.service.ts`). Gerar senha aleatória e entregá-la por canal seguro, ou usar o `MasterKey`.
**Aceite:** criar tenant e provisionar uma arena de teste a partir do CRM; erros do ArenaHub aparecem como mensagem amigável (a origem devolve 502 do Places/ZapSign/Asaas como 500).

### F8 — Configurações e integrações
- `/comercial/configuracoes`: link Meet padrão + templates (`DELIVERY_INVITE` com `{arena} {dono} {data} {hora} {meetLink}`). Já existe; conferir e adicionar o botão "Copiar mensagem ao cliente" no calendário.
- `/comercial/zapsign`, `/comercial/asaas` (config + testar conexão): já existem. Corrigir: a origem expõe o `webhookSecret` **em texto puro** no GET; no CRM manter exibido só na tela de admin.
- Endpoint público de interesse (D9): `POST /api/public/leads` com `{contactName, arenaName, address?, phone, email}`, *rate limit* 5/min, cria `Company` + `ArenaHubClient` + `Implantation(CADASTRO)` com nota "Origem: formulário do site público".
- Permissões: `commercial.integration:administer`, `commercial.settings:administer` (hoje reaproveita `commercial.opportunity:administer`).

### F9 — Migração de dados
Script idempotente (`prisma/migrate-from-arenahub.ts`, `tsx`) com dois clientes Prisma (origem somente leitura), rodável várias vezes:
- `Nicho` → `ProspectSearchTab` (`name = niche = nome`; `cities = cidades distintas dos leads`).
- `Prospect` → `Prospect` (mapa de campos em B1.2), dedupe por `googlePlaceId`, senão por WhatsApp normalizado.
- `PipelineLead` → `Company` (+`Contact` do dono) + `ArenaHubClient` (`mensalidade`, `valorImplantacao`, `externalTenantId = tenantId`) + `Implantation` (etapa, datas, follow-ups, `archived`).
- `Contract` → `Contract` (`implantationId`), preservando `zapsignToken`, `signUrl`, `signedPdfUrl` (necessário para o webhook continuar casando).
- `BriefingTemplate/Field` → `FormTemplate(kind)/FormField`; `BriefingResponse` → `FormResponse`.
- `Campaign` → `Campaign(concluida/pausada)`; **não** migrar `CampaignRecipient` (D4).
- Registrar um relatório (criados / ignorados / erros) e um modo `--dry-run`.
- Depois da migração, **reconfigurar no painel do ZapSign** a URL do webhook para o CRM (`/api/webhooks/zapsign/<secret>`), pois hoje aponta para o ArenaHub (`/api/zapsign/webhook/<secret>`); contratos `enviado` ainda em aberto só assinam no lugar certo depois disso.

### F10 — Qualidade e virada
1. Testes (B8), revisão de permissões e auditoria (todas as actions novas), responsividade (mobile do wizard público e do kanban), acessibilidade básica.
2. **Ensaio da virada** com cópia dos bancos.
3. **Virada:** congelar o comercial no ArenaHub (somente leitura) → rodar F9 → validar contagens → apontar webhook do ZapSign e o site "Tenho interesse" para o CRM → remover o menu Comercial do superadmin do ArenaHub (manter as rotas até estabilizar).
4. **Rollback:** enquanto o ArenaHub estiver em somente leitura e sem apagar dados, voltar é trocar o webhook e o link do site.
5. **Só depois de ~30 dias estáveis**, remover do ArenaHub: rotas `lead/campaign/pipeline/briefing`, serviços e telas comerciais, e os modelos que ficarem sem uso. **Não remover** `pipeline-provisioning`, `tenant.service`, `crm-integration.routes` (F7 depende deles) nem a lógica de tenants.

---

# PARTE B — ESPECIFICAÇÃO PARA REPLICAR

## B0. Mapa arquivo a arquivo (origem → destino)

| Origem (ArenaHub) | Destino (CRM) |
|---|---|
| `backend/prisma/schema.prisma` (Nicho, Prospect, BuscaLog, Campaign, CampaignRecipient, PipelineLead, PipelineStageConfig, Contract, Briefing*, CommercialSettings, CommercialMessageTemplate) | `prisma/schema.prisma` — ver B1 (estender, não copiar) |
| `backend/src/services/lead.service.ts` | `src/lib/actions/prospect-search.ts`, `src/lib/actions/prospects.ts`, `src/lib/prospect-utils.ts` |
| `backend/src/services/places.service.ts` | `src/lib/google-places.ts` (reescrever para Places API New) |
| `backend/src/services/site-classifier.service.ts` | `src/lib/site-classifier.ts` |
| `backend/src/services/campaign.service.ts` | `src/lib/actions/campaigns.ts`, `src/lib/campaign-dispatch.ts`, `src/lib/whatsapp.ts` (já tem sessão Baileys) |
| `backend/src/services/pipeline.service.ts`, `pipeline-stage-config.service.ts` | `src/lib/actions/implantations.ts`, `src/lib/implantation-stages.ts` |
| `backend/src/services/pipeline-provisioning.service.ts`, `tenant.service.ts` | **ficam no ArenaHub** (D1); expostos por `crm-integration.routes.ts` |
| `backend/src/services/contract.service.ts`, `contract-pdf.service.ts`, `zapsign.service.ts` | `src/lib/actions/contracts.ts`, `src/lib/contract-pdf.ts`, `src/lib/zapsign.ts` (já existem; ajustar) |
| `backend/src/services/briefing.service.ts`, `schemas/briefing.schema.ts` | `src/lib/actions/forms.ts`, `src/lib/form-field-types.ts`, `src/lib/briefing-schemas.ts` |
| `backend/src/services/commercial-settings.service.ts` | `src/lib/commercial-settings.ts`, `src/lib/message-template.ts` (já existem) |
| `backend/src/utils/crypto.ts` | `src/lib/crypto.ts` (já existe, mesmo formato AES-256-GCM) |
| `backend/src/utils/br-document.ts` | `src/lib/br-document.ts` |
| `frontend/src/pages/SuperAdmin/Prospeccao.tsx` (815 l.) | `src/components/prospects/*` + `src/app/(app)/comercial/prospects/page.tsx` |
| `frontend/src/pages/SuperAdmin/Campanha.tsx` (599 l.) | `src/components/campaigns/*` + páginas `comercial/campaigns/*` |
| `frontend/src/pages/SuperAdmin/Pipeline/*` | `src/components/implantations/*` + `src/app/(app)/mk-arena/implantacoes/*` |
| `frontend/src/pages/SuperAdmin/Briefing/*` | `src/app/(app)/comercial/formularios/*` (editor) |
| `frontend/src/pages/BriefingPublic/*` (`DynamicForm.tsx` 930 l.) | `src/app/briefing/[token]/*` |
| `frontend/src/pages/SuperAdmin/ComercialConfiguracoes.tsx`, `Integracoes/*` | `src/app/(app)/comercial/configuracoes`, `zapsign`, `asaas` (já existem) |
| `frontend/src/pages/SuperAdmin/Pipeline/DeliveryCalendar.tsx` | `src/components/DeliveryCalendar.tsx` (já existe) |
| `frontend/src/utils/format.ts`, `constants/shared.ts` | `src/lib/format.ts`, `src/lib/constants.ts` |

**Tradução de padrões:** rota Fastify → Server Action (`"use server"`, `useActionState`) ou Route Handler quando há arquivo/streaming/webhook; `preHandler authenticate + requireSuperAdmin` → `requireUser()` + `hasPermission(access, módulo, ação)`; `throw Object.assign(new Error, {statusCode})` → devolver `{ error }` da action (o `errorHandler` da origem mapeia `ZodError`→400 com `details` por campo; no CRM usar `fieldErrors` no padrão `XFormState`); middleware Prisma de auditoria → chamadas explícitas a `logAudit`; polling `axios` → componente cliente + Route Handler `GET`; toasts `react-hot-toast` → o padrão do CRM (não há biblioteca de toast hoje).

## B1. Modelos de dados

### B1.1 Alterações no `schema.prisma` do CRM (proposta)

```prisma
// --- Prospecção ---
model Prospect {
  // (campos existentes mantidos)
  contactName      String?
  siteStatus       String  @default("sem_nada")   // sem_nada | so_link_rede | redireciona_rede | site_proprio
  siteDestination  String?                         // URL final após redirects (origem: destinoReal)
  whatsappDigits   String?                         // só dígitos, para dedupe rápido
  searchTabId      String?
  searchTab        ProspectSearchTab? @relation(fields: [searchTabId], references: [id], onDelete: Cascade)
  @@index([status])
  @@index([state])
  @@index([searchTabId, siteStatus])
  @@index([whatsappDigits])
}

model ProspectSearchTab {           // = "Nicho" da origem
  // existentes: name, niche, cities[], createdBy, order, operationId
  prospects Prospect[]
  campaigns Campaign[]
  logs      ProspectSearchLog[]
}

model ProspectSearchLog {           // substitui buscas_log e GooglePlacesUsage
  id        String   @id @default(cuid())
  tabId     String
  city      String
  calls     Int      @default(1)
  mock      Boolean  @default(false)
  createdAt DateTime @default(now())
  tab       ProspectSearchTab @relation(fields: [tabId], references: [id], onDelete: Cascade)
  @@index([tabId, city, createdAt])
  @@index([createdAt])
  @@map("prospect_search_logs")
}

// --- Campanhas ---
model Campaign {
  // existentes mantidos (name, operationId, channel, listId, segmentId, templateId, status, scheduledAt, delayMinSec, delayMaxSec)
  audienceKind      String   @default("list")   // list | filter
  targetStatus      String?
  searchTabId       String?
  city              String?
  sendLimit         Int?                          // null/0 = sem limite
  messageVariations String[]                      // 1..20, cada uma 1..1000 chars
  searchTab         ProspectSearchTab? @relation(fields: [searchTabId], references: [id], onDelete: SetNull)
  searchTabName     String?                       // snapshot do nome do nicho
}
model CampaignMessage { messageUsed String? }      // (sentAt e error já existem)

// --- Implantação (kanban) ---
model Implantation {
  // existentes: clientId, stage, startedAt, completedAt, checklistItems, tasks
  stage                   String    @default("CADASTRO")  // 7 fixas ou CUSTOM_<uuid>
  stageChangedAt          DateTime  @default(now())
  archived                Boolean   @default(false)
  briefingToken           String?   @unique              // 12 hex
  technicalBriefingSentAt DateTime?
  validatedAt             DateTime?
  scheduledDeliveryAt     DateTime?
  deliveryMeetLink        String?
  deliveredAt             DateTime?
  followUp3At   DateTime?
  followUp7At   DateTime?
  followUp10At  DateTime?
  followUp15At  DateTime?
  contract      Contract?
  @@index([stage])
}
model ImplantationStageConfig {
  id       String  @id @default(cuid())
  stageKey String  @unique          // "CADASTRO".. ou "CUSTOM_<uuid>"
  label    String
  color    String  @default("#ef4444")
  isCustom Boolean @default(false)
  position Int     @default(0)
  @@map("implantation_stage_configs")
}

// --- Formulários ---
model FormTemplate { kind String @default("generic") }   // generic | cadastro | tecnico
// FormField.fieldType passa a aceitar os tipos especiais (B5.2)

// --- Contrato, cliente, empresa ---
model Contract       { implantationId String? @unique; implantation Implantation? @relation(fields: [implantationId], references: [id], onDelete: SetNull) }
model ArenaHubClient { phone2 String?; externalTenantId String? @unique }
model Company        { legalName String?; address String? }
```

Migrations: **gerar com `prisma migrate dev`** num banco real (na origem as migrations estão defasadas e a produção usa `db push --accept-data-loss`; no destino usar sempre migration versionada).

### B1.2 Mapa de campos `Prospect` (origem → destino)

| Origem | Destino |
|---|---|
| `arenaName` | `name` (nome do negócio) |
| `contactName` | `contactName` (novo) |
| `placeId` | `googlePlaceId` |
| `nichoId` | `searchTabId` |
| `state`, `city`, `address`, `whatsapp`, `instagram`, `website`, `googleMapsUrl`, `notes` | iguais |
| `destinoReal` | `siteDestination` |
| `statusSite` | `siteStatus` |
| `avaliacao` / `numAvaliacoes` | `rating` / `ratingCount` |
| `responsavel` (`Max`/`Jean`/null) | `ownerId` (D3) |
| `status` (8 valores) | `status` (mesmos 8, D7) |
| `sports`, `courtsInfo`, `currentSystem` | **não migrar** (existem no schema da origem, sem uso nas telas) |

### B1.3 Modelos da origem, para referência

`Prospect`, `Nicho`, `BuscaLog`, `Campaign`, `CampaignRecipient`, `PipelineLead`, `PipelineStageConfig`, `Contract`, `BriefingTemplate`, `BriefingField`, `BriefingResponse`, `CommercialSettings`, `CommercialMessageTemplate`, `ZapSignConfig`, `AsaasConfig`, `TenantPaymentAccount`, `WhatsAppCloudConfig`, `EmailConfig`, `SystemAlert` — definição completa em `backend/prisma/schema.prisma` (a origem **não usa enums Prisma**; tudo é `String` validado no Zod/service).

## B2. Constantes

**Status de contato** (cor sugerida; usar `StatusDefinition entityType="prospect"`):
`nao_contatado` → `contato_1` → `contato_2` → `contato_3` → `sem_retorno`; manuais: `negociando`, `fechado`, `recusado`.
**Situação do site** (`siteStatus`), com ordem de qualidade para o ranking (menor = mais prioritário): `sem_nada`=0, `redireciona_rede`=1, `so_link_rede`=2, `site_proprio`=3. Rótulos: "Sem nada", "Redireciona p/ rede", "Só link de rede", "Site próprio"; cores verde, âmbar, laranja, cinza.
**Ranking (`compareLeads`):** primeiro `SITE_RANK`, depois `rating` desc, depois `ratingCount` desc.
**Limites:** `MAX_CIDADES=10`, `CLASSIFY_CONCURRENCY=5`, `COTA_MENSAL=5000`, `DIAS_BUSCA_REPETIDA=7`, importação máx. 5000 linhas, exclusão em lote máx. 5000, nota mínima `[3, 3.5, 4, 4.5]`, página `[25, 50, 100, 200]` (padrão 50).
**Campanha:** variações 1–20 (≤1000 caracteres), `limite` 0–5000, delay ≥ 1 s (≤ 3600).
**Status de campanha** (origem → destino): `DRAFT→rascunho`, `RUNNING→em_andamento`, `PAUSED→pausada`, `DONE→concluida`. Destinatário: `PENDING→pendente`, `SENT→enviado`, `FAILED→falhou`.
**Contrato:** `DRAFT→SENT→SIGNED` (+`CANCELLED`) ↔ `rascunho→enviado→assinado→cancelado`.
**Etapas do kanban e rótulos:** `CADASTRO` Cadastro, `CONTRATO` Contrato, `FICHA_TECNICA` Ficha técnica, `CONFIGURACAO` Configuração, `VALIDACAO` Validação, `PRONTO_ENTREGA` Pronto para entrega, `ENTREGA_RECENTE` Entregas recentes. Cor padrão `#ef4444`.
**Regex:** cupom `/^[A-Z0-9-]{3,24}$/`; slug público `/^[a-z0-9]+(-[a-z0-9]+)*$/` (3–40, reservados: `admin, api, superadmin, app, www, login, agendamento, booking`); e-mail simples.
**Pagamento (taxas):** `CREDIT_CARD, DEBIT_CARD, PIX, TRANSFER` (dinheiro fora); `WEEKDAY_LABELS`, `ROLE_LABELS` (Administrador/Operador).

## B3. Kanban de implantação

### B3.1 Fluxo de ponta a ponta
1. **CADASTRO** — gerar link do briefing (aba Briefing), enviar ao cliente; ele responde o Cadastro (`BUSINESS_INFO` atualiza os dados).
2. **CONTRATO** — "Criar contrato" → "Enviar p/ assinatura" (ZapSign) ou "Marcar como assinado".
3. **FICHA_TECNICA** — cliente preenche o Técnico (liberado após assinatura); time pode "Marcar como enviado".
4. **CONFIGURACAO** — "Criar tenant" e "Auto configuração" (F7) ou configuração manual.
5. **VALIDACAO** — "Marcar como validado".
6. **PRONTO_ENTREGA** — "Agendar entrega" (data/hora + Meet).
7. **ENTREGA_RECENTE** — marcar como entregue; follow-ups 3/7/10/15 dias.
Perdidos vão para "arquivados" (com restauração). **Não se apaga** lead com contrato ou tenant (409 "arquive em vez de excluir").

### B3.2 Regras de transição (`assertStageTransition`)

| Destino | Exige |
|---|---|
| `CADASTRO` | nada |
| `CONTRATO` | tenant |
| `FICHA_TECNICA` | contrato com status assinado |
| `CONFIGURACAO` | tenant |
| `VALIDACAO` | tenant + ao menos 1 quadra no tenant |
| `PRONTO_ENTREGA` | tenant + `validatedAt` |
| `ENTREGA_RECENTE` | tenant |
| `CUSTOM_*` | nada |

Automáticas: assinar contrato em `CONTRATO` → `FICHA_TECNICA`; vincular contrato em `CADASTRO` → `CONTRATO`; `markValidated` (exige tenant) seta `validatedAt` e, se estiver em `VALIDACAO`/`CONFIGURACAO`, vai para `PRONTO_ENTREGA`; `markDelivered` (exige tenant) seta `deliveredAt` e vai para `ENTREGA_RECENTE`; `scheduleDelivery` (exige tenant) **não muda de etapa**; `toggleFollowUp(3|7|10|15)` exige `deliveredAt`.
Etapas customizadas: criar (`CUSTOM_<uuid>`, posição = última+1), reordenar (a lista deve conter **todas** as customizadas, senão 400), excluir (404 se não é customizada; 409 se houver cartões nela). Cor das fixas: *upsert* por `stageKey`.

### B3.3 Cartão e drawer
- **Cartão** (260 px, `border-l-[3px]` na cor da etapa; arrasta só pelo cabeçalho; clicar abre o drawer): arena, contato, telefone com copiar; **sub-status por etapa** — CADASTRO: "Aguardando preenchimento" (tem token) ou "Pendente"; CONTRATO: "Pendente" ou "Aguardando assinatura"; FICHA_TECNICA: "Preenchida" / "Enviado" / "Pendente"; VALIDACAO: "Concluída"/"Pendente"; PRONTO_ENTREGA: "Agendada"/"Pendente"; status do contrato; data/hora agendada; em ENTREGA_RECENTE chips 3d/7d/10d/15d (verde = feito).
- **Botões por etapa:** editar e arquivar (sempre); FICHA_TECNICA sem envio: "Marcar como enviado"; FICHA_TECNICA/CONFIGURACAO com resposta técnica: "Auto configuração"; CONFIGURACAO: "Configuração manual"; VALIDACAO: "Marcar como validado"; PRONTO_ENTREGA: "Agendar/Reagendar entrega".
- **Auto configuração:** modal bloqueante ("pode levar até 30 segundos — não feche"); ao terminar, se houver senhas geradas, modal "Arena provisionada" com lista `nome <email> — senha` e "Copiar senhas".
- **Drawer** (560 px, sobreposição com blur): cabeçalho com a etapa e "Nesta etapa há X"; abas **Visão geral** (contato, CPF/CNPJ, endereço, dono, razão social, telefone 2, MRR, taxa de implantação, tenant), **Configuração**, **Briefing** (copiar link; respostas por seção, com `formatBriefingAnswer`: BOOLEAN Sim/Não; MULTISELECT juntando por vírgula; COURTS_LIST "N quadra(s)"; BUSINESS_HOURS "N dia(s)"; PAYMENT_FEES "N forma(s)"; BAR_PRODUCTS "N produto(s) de bar"), **Contrato** (criar, baixar PDF, enviar, marcar assinado, ver link) e **Follow-up**.
- **Novo lead** — campos: `arenaName`*, `contactName`*, `email`*, `phone`* (máscara), `document` (CPF/CNPJ com dígito verificador; 11 ou 14 dígitos), CEP (ViaCEP preenche `address`), `mrrValue`, `setupFee` (máscara BRL, ≥ 0), `notes`.

## B4. Prospecção e campanhas — regras

### B4.1 Classificação do site (`classifySite`)
Sem URL/URL inválida → `sem_nada`. Domínio na lista de bloqueio → `so_link_rede`. Senão seguir até **5 redirects** (HEAD; fallback GET em 405/403/501 ou erro de rede): destino bloqueado → `redireciona_rede`; senão `site_proprio`. Guardar a URL final (`siteDestination`); `instagram` só se o destino final for instagram.com. Timeout 6 s, User-Agent `Mozilla/5.0 (compatible; <Bot>/1.0)`. **Guarda de SSRF obrigatória** (`isPrivateHost`: localhost, `.local`, `.internal`, IPv6 entre colchetes, faixas 10/127/0/169.254/172.16–31/192.168). Comparação de host sem `www.`, por igualdade ou sufixo `.dominio`.
`BLOCKED_DOMAINS`: **redes/mensageiros** wa.me, whatsapp.com, api.whatsapp.com, instagram.com, facebook.com, fb.com, fb.me, youtube.com, youtu.be, tiktok.com, t.me, telegram.me, twitter.com, x.com, linkedin.com, pinterest.com, kwai.com; **link-in-bio** linktr.ee, beacons.ai, bio.link, linkin.bio, lnk.bio, campsite.bio, taplink.cc, carrd.co, solo.to, msha.ke, linkpop.com, allmylinks.com, bio.site, linke.to; **encurtadores** bit.ly, tinyurl.com, goo.gl, is.gd, cutt.ly, rb.gy, ow.ly, t.co, tiny.cc, shorturl.at; **perfis do Google** business.site, g.page, maps.app.goo.gl, google.com.

### B4.2 Busca (`buscarLeads`)
Aba inexistente → 404. `parseCidades` divide por vírgula, propaga a UF da última cidade para as sem UF e remove duplicadas; vazio ou > 10 → 400. Para cada cidade: 1 chamada ao Places (`"<niche> em <cidade>"`, `languageCode: pt-BR`) e 1 registro em `ProspectSearchLog` (`mock = PLACES_MOCK==='true'`). Dedupe por `googlePlaceId` contra **todo o banco** (qualquer aba). Classificar sites novos (concorrência 5), inserir ignorando duplicados. `splitCidade("Tubarão - SC")` → `{city, state}`. Retorna `{cidades, encontrados, novos, duplicados}`.
**Places API (New):** `POST https://places.googleapis.com/v1/places:searchText`, headers `X-Goog-Api-Key` e `X-Goog-FieldMask: places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.websiteUri,places.rating,places.userRatingCount`. Erros: chave ausente → mensagem clara; resposta não OK → erro amigável (a origem devolve 502). `PLACES_MOCK=true` devolve 6 lugares falsos (`mock-<slug>-<i>`) sem chamar a API e **não conta na cota**. Sem paginação (1 chamada por cidade).
**Cota:** soma de `calls` desde o dia 1 do mês, `mock=false`. **Busca repetida:** cidades já buscadas no mesmo nicho nos últimos 7 dias → `{cidade, diasAtras}`; texto do aviso: `Você já buscou "{nicho}" em "{cidade}" há N dias. Buscar de novo mesmo assim?` (0 = "hoje", 1 = "há 1 dia").

### B4.3 Campanha
Criação, ordenação/corte, disparo, cadência e retomada: ver F3. Loop: (1) reler a campanha, sair se não estiver em andamento; (2) pegar o primeiro destinatário pendente por `createdAt` (se não houver, marcar concluída); (3) escolher variação ao acaso e enviar; (4) marcar enviado (`sentAt`) ou falhou (`error`); (5) avançar a cadência; (6) esperar `delayMin + random*(delayMax-delayMin)` s. Envio pelo Baileys: `resolveJid` testa as variações do número brasileiro com `onWhatsApp` (`55+DDD+9+8` e `55+DDD+8`); número inexistente → falha sem alerta. Envia só texto.

### B4.4 Importar / exportar
Colunas do **export**: Nome, Cidade, Estado, Endereço, WhatsApp, Instagram, Site, Situação do site, Avaliação, Nº de avaliações, Google Maps, Status de contato, Responsável, Notas; arquivo `leads-<slug do nicho>.<csv|xlsx>`. **Import:** cabeçalhos em português via mapa de aliases (`HEADER_ALIASES`, em `lead.routes.ts`), prévia **sem persistir** (`{rows, totalRows, truncated}`), avisos "Nome não encontrado" e "WhatsApp não encontrado" (linhas com aviso vêm desmarcadas), dedupe por WhatsApp normalizado contra o banco e dentro da planilha, retorno `{created, skipped}`.
**Link de WhatsApp por linha:** `https://wa.me/{55+dígitos}?text=…` (acrescenta 55 se faltar). Mensagem: "Olá! Encontrei a {arena} no Google e queria conversar rapidinho sobre a presença digital de vocês. Posso falar com o responsável?".

## B5. Formulários / Briefing

**B5.1 Modelo de uso:** um template **ativo** por `kind`; template com respostas não pode ser excluído; ao ativar, desativar os demais do mesmo `kind`.
**B5.2 Tipos de campo:** genéricos `TEXT, TEXTAREA, NUMBER, SELECT, MULTISELECT, BOOLEAN, DATE`; só `cadastro`: `BUSINESS_INFO`; só `tecnico`: `COURTS_LIST, BUSINESS_HOURS, PAYMENT_FEES, BAR_PRODUCTS, BAR_CATEGORIES, USERS, TIME_PERIODS, COUPONS, PUBLIC_SLUG`. `assertFieldTypeAllowed` impõe a restrição por tipo de template.
**B5.3 Validações:** `BUSINESS_INFO` — nomes ≥ 2 caracteres com ao menos uma letra; CNPJ com dígito verificador (14 dígitos); telefone BR com 10–11 dígitos e DDD 11–99; `phone2 ≠ phone`. `PUBLIC_SLUG` — regex e reservados (B2). `USERS` — mínimo 1, **sem senha** (a senha é gerada no provisionamento). `COURTS_LIST` — nome, tipo, preço/hora, duração (padrão 60), capacidade opcional; começa com 1 linha e não remove a última. `BUSINESS_HOURS` — exatamente 7 dias (padrão 08:00–22:00) + `bufferMinutes` 0–120 (passo 5). `PAYMENT_FEES` 0–100. Obrigatórios: na origem, o padrão marca `BUSINESS_INFO`, `COURTS_LIST`, `BUSINESS_HOURS` e `PUBLIC_SLUG` como obrigatórios.
**B5.4 Provisionamento a partir do Técnico** (`buildProvisionInputFromBriefing`, roda no ArenaHub — F7): usa a **última** resposta técnica (409 se não houver ou se o template foi excluído); exige quadras e 7 dias de horário (409); usuários extras recebem senha aleatória `randomBytes(6).toString('base64url')`; cria, numa transação de 30 s e de forma idempotente (pula se já houver quadras), quadras, horários, taxas, categorias e produtos do bar, clientes, usuários, faixas de horário, cupons e `bookingSlug`.
**B5.5 Templates padrão (seed `seed-standard-briefing.ts`):** "Cadastro padrão MK" (1 campo `BUSINESS_INFO`, obrigatório) e "Ficha técnica padrão MK" (9 campos: `COURTS_LIST`*, `BUSINESS_HOURS`*, `TIME_PERIODS`, `PAYMENT_FEES`, `BAR_CATEGORIES`, `BAR_PRODUCTS`, `COUPONS`, `USERS`, `PUBLIC_SLUG`*), ambos ativos, mais a mensagem `DELIVERY_INVITE`. (* = obrigatório)
**B5.6 Página pública:** carrega `{lead:{arenaName, contactName}, templates, answeredTypes, technicalUnlocked}`; 404 amigável ("Link não encontrado…"); erro de rede com "Tentar novamente"; se tudo já foi respondido vai a "Tudo pronto!"; após enviar uma seção mostra "Recebemos suas informações!". Rate limit 20/min por IP. Envio `POST /briefing/:token/:kind`.

## B6. Telas (especificação de UI)

### B6.1 Prospecção
Título "Prospecção". Cabeçalho: botões CSV, XLSX e "Importar planilha" (desabilitados sem aba ou sem leads). Linha de cota. **Abas** em pílula (a ativa em destaque), botão tracejado "+ Nova aba" (nome ≤ 80). **Busca:** campo "Cidades separadas por vírgula. Ex: Tubarão, Itajaí - SC" + "Buscar" ("Buscando…"). **Filtros** (B2). **Tabela:** checkbox, Negócio (nota e nº de avaliações, "4.5 (123)"), Cidade ("cidade - UF"), Endereço (truncado), Telefone, Site (selo + globo com o destino), Instagram (`@handle` extraído por regex de `instagram.com/<handle>`; vazio "—"), Contato (select colorido), Responsável (select), Notas (clique abre textarea 2000; salva no blur, Esc cancela), ação WhatsApp. **Barra de seleção** com "N selecionado(s)", "Selecionar todos os N filtrados", "Limpar seleção", aplicar status/responsável (não limpa a seleção) e excluir (confirmação). Estados: carregando, vazio ("Nenhum lead nessa aba ainda. Busque por uma ou mais cidades."), sem resultado de filtro. Erros por aviso na tela.

### B6.2 Campanhas
Título "Campanha" ("Disparo em massa de WhatsApp pra prospects, com variação de mensagem e delay entre envios"), botão "+ Nova campanha". **Cartão de conexão do WhatsApp** (badge Conectado/Aguardando QR/Desconectado; conectar/desconectar; QR com aviso "expira em ~60 s"). **Lista** em grade de 2 colunas. **Modal de criação:** nome*, "Enviar para prospects com status", nicho, cidade (recarrega ao trocar o nicho), mensagens (variações, contador n/20, "+ Adicionar variação", remover se >1), delay (segundos, ≥ 1), limite (0–5000; texto "dos melhores para os piores (menos site, mais avaliações)"). **Detalhe:** três contadores e tabela com rolagem.

### B6.3 Demais
Calendário de entregas (mês navegável, dia atual destacado, evento `HH:mm Arena`, modal com link do Meet, "Copiar mensagem ao cliente" que renderiza `DELIVERY_INVITE`, "Ver no Pipeline"). Configurações (link Meet padrão + templates com `{arena} {dono} {data} {hora} {meetLink}` — "nenhuma mensagem é enviada automaticamente, sempre é você quem copia e cola"). Clientes arquivados (busca, etapa ao arquivar, "Desarquivar"). Menu do módulo Comercial na origem: Dashboard (placeholder), Prospecção, Campanha, Kanban, Clientes arquivados, Configurações; no CRM os itens entram em `MENU_ITEMS` (`src/lib/permissions.ts`).

## B7. Permissões, auditoria, segurança

**Módulos novos em `MODULES` (`prisma/seed.ts`) e atribuição às roles Diretoria/Administrador (e Vendedor onde fizer sentido):** `commercial.campaign`, `commercial.form`, `commercial.settings`, `commercial.integration`; kanban usa `arenahub.implantation`; contratos `contract`; prospecção `commercial.prospect`. Toda action: `requireUser` → `hasPermission` → zod → operação → `logAudit`. Auditar (a origem só audita `PipelineLead`, `Contract`, `MasterKey`, `Tenant`): criar/editar/excluir aba, buscar, importar, alterar status/responsável em lote, excluir em lote, criar/iniciar/pausar/excluir campanha, mudança de etapa, arquivar, agendar entrega, criar/enviar/assinar contrato.
**Segurança:** segredos de integrações criptografados com o `src/lib/crypto.ts` existente (AES-256-GCM, formato `base64(iv).base64(tag).base64(cipher)`, chave = `sha256(ENCRYPTION_KEY ?? NEXTAUTH_SECRET ?? AUTH_SECRET)`); **definir `ENCRYPTION_KEY` própria** (com o fallback, girar o segredo de sessão invalida os tokens guardados); a sessão do Baileys hoje é guardada **em texto puro** no Postgres (considerar criptografar); *rate limit* nas rotas públicas (briefing 20/min, interesse 5/min, webhooks 60–120/min); webhook do ZapSign valida o segredo do caminho com `timingSafeEqual`; não replicar a senha fixa de suporte.

## B8. Testes
O CRM não tem infraestrutura de testes. Adicionar **Vitest** (a origem usa `vitest ^2.1`) e cobrir no mínimo: `parseCidades`, `splitCidade`, `compareLeads`, `classifySite` (incluindo bloqueio de SSRF), validadores de CNPJ/CPF/telefone, `assertStageTransition`, regras de cadência, deduplicação de importação e o mapeamento de campos da migração. Manual: roteiro de aceite de cada fase (seção A4).

## B9. Ambiente do destino

| Variável | Uso | Nova? |
|---|---|---|
| `DATABASE_URL`, `AUTH_SECRET`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL` | base | não |
| `ENCRYPTION_KEY` (≥ 32) | segredos das integrações | recomendada |
| `GOOGLE_PLACES_API_KEY` | busca (hoje **não documentada** no `.env.example`) | documentar |
| `PLACES_MOCK` (`true`/`false`) | modo simulado | sim |
| `ZAPSIGN_API_TOKEN`, `ZAPSIGN_BASE_URL` | fallback do ZapSign | já existe |
| `ARENAHUB_API_URL`, `ARENAHUB_SERVICE_TOKEN` | F7 | sim |
| `APP_URL` | montar o link do briefing e do webhook | sim |

**Dependências novas no CRM:** `@dnd-kit/core`, `@dnd-kit/utilities`, `exceljs`, `csv-parse`, `date-fns` (calendário, se ainda não usar), `vitest` (dev). Já existem: `pdfkit`, `qrcode`, `@whiskeysockets/baileys`, `zod`, `pino`. Dispensáveis: `react-hook-form`, `axios`, `zustand`, `react-router-dom` (a origem os usa; no CRM valem Server Actions + `useActionState`). `@hapi/boom` e `pino` não estão declarados na origem (vêm do Baileys); o CRM já os lista.

## B10. Fora do escopo desta migração
Telas de tenants (`/superadmin/tenants`, usuários de tenant, dashboard de arena, suporte por tenant), `MasterKey`, WhatsApp Cloud/Embedded Signup (das arenas), Gmail OAuth (sem uso comercial hoje), Google Calendar (**não existe** na origem), Dashboard e Relatórios comerciais (placeholders nos dois projetos), a tela "Configuração manual" de provisionamento (fica no ArenaHub na primeira entrega), Alertas de falha de envio de todos os tenants.

## B11. Riscos e pontos de atenção
1. **Volume de UI:** `Prospeccao.tsx` (815 linhas), `Campanha.tsx` (599), `LeadDetailDrawer.tsx` (626), `DynamicForm.tsx` (930) e `ConfiguracaoPage.tsx` (631) são as maiores peças; planejar a F2, F4 e F5 como as mais longas.
2. **WhatsApp não oficial:** risco de bloqueio do número e dependência de processo persistente; uma réplica só (D10); *lock* em banco se um dia houver mais de uma.
3. **Regras só no backend da origem** (não dedutíveis pelo front): ordenação e corte do limite da campanha, avanço do card ao assinar, liberação do Técnico, janela de 7 dias da busca repetida, cota mensal, cadência. Todas estão descritas neste documento.
4. **Lacunas das migrations da origem** (existem no schema, não nas migrations): tabela `buscas_log`, `Prospect.responsavel`, `Campaign.cidade/limite`, `TenantWhatsAppCloud`, `Tenant.landingSlug/trialExpiresAt`. Ao exportar dados, usar o **schema atual** (banco de produção), não as migrations.
5. **Nomes que confundem:** "Lead" no CRM = prospect qualificado antes da oportunidade; "Lead do pipeline" na origem = cliente em onboarding (vira `Implantation`); "Nicho" = `ProspectSearchTab`; "MK Arena" = operação do CRM, e "ArenaHub" continua sendo o produto SaaS.
6. **CNPJ da contratada** é placeholder nos dois projetos; contratos assinados hoje têm esse dado errado. Decidir se reemite.
7. **`README` do CRM está desatualizado** (diz "Fases 1–3"); atualizar `PLANO_EXECUCAO.md` e o README ao final.
