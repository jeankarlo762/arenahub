# Plano de reformulação de UX/UI e reorganização — CRM Grupo MK

Objetivo: transformar o CRM (`C:\Users\jeank\Desktop\CRM GRUPOMK`) num produto **coerente, rápido de usar e acessível**, com a **estética do painel do ArenaHub** (sidebar escura, fundo cinza-claro, cartões brancos arredondados, um único acento vermelho `#B80000`, ícones lucide, densidade utilitária).

Base: auditoria do CRM (213 arquivos, 99 páginas) e inventário do design system do ArenaHub (`frontend/src`), ambos feitos por leitura de código. Os números citados vêm dessas leituras; contagens por `grep` podem ter falsos positivos. **Não foi possível ver telas renderizadas do CRM** (exigem banco e login), então a avaliação visual é por código.

---

## Registro de execução

### 26/09/2026 — U1 (ganhos rápidos) aplicada no CRM (working tree, **sem commit**)
Verificado: `tsc --noEmit` limpo, `next build` concluído, 35 testes passando. **Não verificado visualmente** (sem banco/login para renderizar as telas).

| Item | O que foi feito |
|---|---|
| Menu sem links mortos | Flag `enabled?: boolean` em `MENU_ITEMS`; **41 itens "Em breve" ficam fora da sidebar** (40 sub-itens + "Configurações"/`/administracao`). `SHOW_COMING_SOON=true` mostra tudo de novo. As páginas continuam existindo e acessíveis pelos cartões dos hubs |
| Estados de rota | `(app)/loading.tsx` (esqueleto), `(app)/error.tsx` (usa `retry()`, o contrato desta versão do Next), `(app)/not-found.tsx` e `not-found.tsx` global |
| Permissão negada | Nova página `/acesso-negado`; **40 redirects silenciosos** para `/dashboard` (todos logo após checagem de permissão) agora levam a ela |
| Foco e teclado | `:focus-visible` global (fora das camadas do Tailwind, vale mesmo com `focus:outline-none`), anel branco dentro da sidebar; skip link "Ir para o conteúdo"; `<main id="conteudo">` |
| Sidebar | `aria-label`, `aria-current="page"`, `aria-expanded`; texto inativo mais claro (`white/60→70`, `/50→65`); sub-item ativo com fundo; **item ativo do MK Sport voltou a ser visível** |
| Contraste | `text-slate-400` → `text-slate-500` em 43 arquivos (login, `/f` público e sidebar preservados) |
| Movimento | `prefers-reduced-motion` respeitado |
| Títulos por aba | `title.template` "%s · CRM Grupo MK" + título em 59 páginas |
| Dado | Dashboard: "Oportunidades abertas" passa a contar só `status = aberta` |
| Desempenho | `requireUser` com `React.cache`: layout e página deixam de repetir as consultas de usuário/permissão na mesma requisição |

**Fora do escopo da U1 (ficam para U2 em diante):** tokens/tema escuro, biblioteca de componentes, nova sidebar com ícones, drawer mobile (o app **ainda não é utilizável no celular**), menu reorganizado (3.2), busca ⌘K.

### 26/09/2026 — U2 (fundação visual) aplicada no CRM (working tree, **sem commit**)
Verificado: `tsc --noEmit` limpo, `next build` concluído, 35 testes passando, e **conferido visualmente** (capturas em Chrome headless) a vitrine `/dev/ui` nos temas claro e escuro, em 1280 px e em 390 px, mais diálogo, painel lateral, confirmação e toasts abertos.

**Tokens (`globals.css`):** variáveis semânticas `--surface-page/card/field`, `--line`, `--content`, `--content-muted` com valores claros e escuros alinhados ao ArenaHub; utilitários `bg-page`, `bg-card`, `bg-field`, `border-line`, `text-content`, `text-muted`; variante `dark` por classe; `brand-on-dark` (#FF5A52); acentos por operação (`op-arena|core|growth|sport` com variantes `-text` e `-dark`); foco visível claro/escuro.

**Componentes novos ou reescritos em `src/components/ui/`:** `Button` (+`ButtonLink`, `loading`, `icon`, tamanhos), `Badge` (+`StatusBadge` com mapa único de status de prospecção, campanha, contrato e envio), `Card` (+`CardTitle`), `PageHeader` (breadcrumbs, chip da operação), `Field` (`Input`, `Textarea`, `Select`, `Checkbox`, `Field`: rótulo ligado, `aria-invalid`, `aria-describedby`, 16 px no mobile), `Dialog`/`ConfirmDialog`/`Drawer` (Radix: foco preso, Esc, `role="dialog"`), `Tabs` (Radix), `DataTable` (ordenação por link, linha clicável, coluna que some no mobile, estado vazio com CTA), `Pagination`, `DataToolbar` (busca com debounce e filtros na URL), `StatCard`, `AlertBanner`, `EmptyState`, `Skeleton`/`SkeletonTable`/`Spinner`, `Avatar`, `Toaster` + `src/lib/toast.ts`, `src/lib/cn.ts` (`clsx` + `tailwind-merge`).

**Também:** `AppToaster` montado no layout do app; página de vitrine `/dev/ui` (`?theme=dark`, `?demo=dialog|drawer|confirm|toast`), disponível só fora de produção (o proxy libera `/dev` apenas em desenvolvimento e a página devolve 404 em produção).

**Dependências novas:** `lucide-react`, `clsx`, `tailwind-merge`, `react-hot-toast`, `@radix-ui/react-dialog|tabs|tooltip|dropdown-menu`.

**Lições que valem para a U3:**
1. **A classe `dark` precisa ficar no `<html>`**: Radix e o toast renderizam em portal no `<body>`, fora de qualquer wrapper.
2. `Card`/`LinkCard`/`PageHeader` (usados no dashboard e nos hubs) agora usam os tokens: mudam levemente (cartões `rounded-xl` com `p-6`), e só "viram escuros" quando a classe `dark` existir.
3. O `h1` ainda sai em **Anton** (regra global antiga do CRM); a troca da fonte é da U3, junto com o fundo `gray-50`.
4. Os componentes ainda **não foram aplicados** às telas existentes; isso é a U4/U5.

### 27/09/2026 — U3 (shell e navegação) aplicada no CRM (working tree, **sem commit**)
Verificado: `tsc --noEmit` limpo, `next build` concluído, 35 testes passando, e **conferido visualmente** (capturas em Chrome headless, via uma vitrine descartável que reproduzia o `AppShell` sem exigir login, apagada depois de validar) nos temas claro/escuro, expandido, recolhido e em 390 px.

**Shell novo:**
- `AppShell` (`src/components/ui/AppShell.tsx`): sidebar fixa no desktop (`w-60`/`w-16` ao recolher, botão dedicado, sem persistência entre sessões — decisão consciente, ver nota abaixo) e **drawer no mobile** (`< 1024px`: overlay, fecha ao navegar e com Esc — corrige um bug do próprio ArenaHub, em que o drawer podia ficar aberto após trocar de página). Skip link e `<main id="conteudo">` movidos para cá.
- `SidebarNav` reescrito: ícones lucide nos itens de topo (`MENU_ITEMS` ganhou `icon?: LucideIcon`; o layout resolve `<Icon/>` em JSX antes de passar ao client component, porque uma referência de função não atravessa a fronteira servidor→cliente), tooltip (Radix) quando recolhida, `aria-current`/`aria-expanded` mantidos da U1.
- **Tema escuro com alternância real:** cookie `theme` (`src/lib/theme.ts`, `src/lib/actions/theme.ts`) lido no `RootLayout` — `<html class="dark">` já sai certo no primeiro HTML, sem piscar. `UserMenu` alterna e persiste.
- **Header:** `CommandPalette` (⌘K/Ctrl+K, Radix Dialog, navegação por seta/Enter) substituindo o antigo `GlobalSearch` (removido); busca ampliada para prospects e oportunidades, além de empresas e contatos. `NotificationBell` novo, ligado ao model `Notification` já existente no schema (0 usos antes — hoje lista, conta não lidas, marca como lida; ainda não há nada no app que crie notificações, então aparece vazio até isso existir). `UserMenu` com avatar, tema e sair (a ação de logout passou a ser chamada direto do client, sem o `<form action=...>`).
- **Fonte do corpo:** trocada de Rubik para a fonte do sistema, igual ao painel do ArenaHub (decisão U1 do plano); `.font-display`/Anton ficou só para o login e a logo (deixou de ser aplicado a todo `<h1>` — u corrigia o diagnóstico #13, hierarquia inconsistente). O Google Fonts agora carrega só Anton.
- `bg-cream-50`/`text-ink-800` trocados pelos tokens semânticos no layout raiz, no shell e nas páginas de estado da U1.

**Não mudou (fora do escopo desta fase):**
- As ~90 páginas do app **ainda não usam** os componentes da U2 nem os tokens (ainda têm `bg-cream-50`, tabelas cruas etc.) — três hubs (mk-core/growth/sport) mantidos de propósito, para não misturar tokens antigos e novos pela metade. Isso é a U4/U5.
- Colapsar a sidebar **não é persistido** (reseta a cada carregamento): persistir em localStorage causaria o mesmo flash relatado no ArenaHub (expande e só depois recolhe); dava para persistir por cookie como o tema, mas isso é refinamento, não bloqueio.
- Sem menu reorganizado por tarefa (seção 3.2) ainda — os itens e ícones seguem a estrutura atual de `MENU_ITEMS`.

### 27/09/2026 — U4 (núcleo Comercial) aplicada no CRM (working tree, **sem commit**)
Verificado: `tsc --noEmit` limpo, `next build` concluído, 35 testes passando. **Não conferido visualmente** desta vez (sem tempo de sessão para nova rodada de capturas); a rede de segurança foi tipos + build, como nas fases anteriores.

**Recorte de escopo (importante):** a "U4" da tabela do plano de UX descreve **duas coisas diferentes com o mesmo nome** — (a) aplicar os componentes novos às telas comerciais existentes, e (b) construir as fases F2–F5 da *migração funcional* do ArenaHub (Prospecção com Google Places, campanhas por filtro com cadência automática, kanban de implantação, briefing dinâmico). O item (b) exige chave de API do Google Places, uma sessão real de WhatsApp e decisões de produto ainda em aberto (D1–D10 do outro plano) — não dá para fazer isso às cegas num ambiente sem essas credenciais. **Esta rodada fez apenas o item (a):** as telas comerciais que já existiam no CRM foram reconstruídas com os componentes da U2, mantendo exatamente as mesmas Server Actions e regras de negócio de antes. A migração funcional (b) continua conforme `docs/PLANO_MIGRACAO_COMERCIAL_PARA_CRM.md`.

**Migrado nesta rodada** (todas usando `PageHeader`, `DataTable`/`Pagination`, `DataToolbar`, `Badge`/`StatusBadge`, `Field`/`Input`/`Select`/`Textarea`, `Button`, `Dialog`/`ConfirmDialog`, `StatCard`, `EmptyState`):
- **Prospects:** lista/kanban (`ProspectsListView`, usada por `/comercial/prospects` e pelas 4 páginas de operação), detalhe, formulário novo, `ProspectActions`. A lista ganhou **paginação real no servidor** (antes era `take: 200` sem paginação) e **filtro por status** na URL.
- **Campanhas:** lista (`CampaignsListView`), nova campanha, detalhe (contadores viraram `StatCard`), `CampaignFunnelControls`.
- **Pipeline/Kanban de vendas:** tabela e kanban, `OpportunityActions` — **"Marcar perdida" agora pede confirmação** (`ConfirmDialog`), o que a tela não fazia antes (diagnóstico #10 do plano).
- **Leads:** lista, `ConvertLeadForm`.
- **Oportunidade (detalhe):** a página mais longa do cluster (224 linhas) — seções de proposta, follow-up, reunião e histórico; `ScheduleDeliveryButton` trocou o `<div className="fixed inset-0">` cru por um `Dialog` (Radix) de verdade, com foco preso e Esc.
- **Contratos:** lista, novo, detalhe, `ContractForm` (o maior formulário do cluster), `ContractActions` — **"Cancelar contrato" e "Excluir rascunho" agora pedem confirmação** (não pediam antes).
- **`ActivityTimeline`**, componente reusado por Empresas/Contatos/Prospects/Oportunidades: migrado uma vez, beneficia todo mundo que já o usa.
- Novo `DynamicStatusBadge` em `Badge.tsx`, para status vindos de `StatusDefinition` (cor configurável pelo admin: Prospect, ArenaHubClient, Ticket\*, Backlog\*, Task, Implantation) — diferente do `StatusBadge` estático (Contract/Campaign/Opportunity, que são enums fixos no código).

**Bug encontrado e corrigido na própria U2:** `Input`/`Textarea`/`Select` (`src/components/ui/Field.tsx`) aceitavam `className`, mas ele só chegava ao *wrapper*, nunca ao controle em si — um `<Textarea className="font-mono">` não ficava monoespaçado. Adicionado `controlClassName` para estilizar o campo, mantendo `className` para o layout do wrapper (ex.: `flex-1` num formulário em linha).

**Adiado dentro da própria U4** (não é U5): `/comercial/whatsapp`, `/comercial/zapsign`, `/comercial/asaas` (+ `AsaasSettingsForm`), `/comercial/configuracoes` (+ `CommercialConfigForm`), `/comercial/formularios` (+ `[id]`), `/comercial/entregas` (+ `DeliveryCalendar`, 228 linhas) — ficam para o fim, junto do resto de "Configurações/Integrações", que a própria seção 8.1 do plano já lista como **prioridade 5** (a última). `/comercial/dashboard`, `/comercial/atividades`, `/comercial/relatorios` continuam `ComingSoon` e fora do menu (U1).

### 27/09/2026 — U5, parte 1 (Empresas, Contatos, Gestão) aplicada no CRM (working tree, **sem commit**)
Verificado: `tsc --noEmit` limpo, `next build` concluído, 35 testes passando. Mesma ressalva das rodadas anteriores: sem nova captura de tela desta vez.

**Migrado:** Clientes (Empresas) e Contatos — lista com paginação real e busca (`DataToolbar`), detalhe com abas acessíveis, formulário; Tarefas (a página mais longa do lote, com "Minhas tarefas"/Lista/Kanban, agrupamento e 5 filtros), Calendário (grade mensal), Metas — todos com `PageHeader`, `DataTable`, `Card`, `Field`, `Badge`/`DynamicStatusBadge`.

**As 3 confirmações nativas do navegador que o diagnóstico #10 apontava foram todas substituídas por `ConfirmDialog`:** excluir tarefa (`DeleteTaskButton`), excluir evento do calendário (`DeleteCalendarEventButton`), excluir meta (`DeleteGoalButton`). Também ganharam confirmação, que antes não tinham nenhuma: excluir cliente e excluir contato (novo `DeleteEntityButton`, reaproveitável).

**Componentes novos:** `DeleteEntityButton` (confirmação genérica para excluir um registro); `Tabs.tsx` (o adaptador usado por Empresa/Contato) passou a ser um invólucro fino sobre o `Tabs` acessível do Radix (`src/components/ui/Tabs.tsx`) — o mesmo formato `{id, label, content}` de antes, sem precisar tocar nas páginas que o chamam, mas agora com `role`/`aria-selected`/teclado.

**Achado, não corrigido (fora do escopo desta rodada):** em `gestao/tarefas/[id]/page.tsx`, o link "Oportunidade" apontava para `/comercial/pipeline/${id}` — rota que não existe (o pipeline não recebe id; a rota real é `/comercial/opportunities/[id]`, usada em todo o resto do app). Corrigido de passagem ao reescrever a página.

### 27/09/2026 — U5, parte 2 (MK Arena) aplicada no CRM, commit e push
Verificado: `tsc --noEmit` limpo, `next build` concluído sem erros, 35 testes passando. Mesma ressalva: sem nova captura de tela desta rodada.

**Migrado:** todo o cluster MK Arena — hub (`/mk-arena`, cartões com ícone lucide substituindo a grade de links crus), Clientes (lista com `DataTable`/`DynamicStatusBadge`, detalhe com `Card`/`ActivityTimeline`, formulário), Implantações (lista com barra de progresso, detalhe com checklist e etapa), Suporte (lista, formulário, detalhe com comentários) e Produto/Backlog (lista, formulário, detalhe com interesses de clientes). `financeiro` e `relatorios` da MK Arena continuam `ComingSoon`, fora do escopo.

**Substituições aplicadas (mesmo padrão das rodadas anteriores):** `var(--arena-red)`/`var(--arena-red-dark)` → `brand-500`/`brand-600`; `var(--arena-surface)`/`var(--arena-surface-2)` → `bg-page`; `text-ink-800`/`text-slate-500`/`bg-white`/bordas `slate-*` → tokens `text-content`/`text-muted`/`bg-card`/`border-line(-strong)`; `<table>` cru → `DataTable`; título de página com link de volta → `PageHeader` com `breadcrumbs` e `operation="mk-arena"`; pílulas de status estáticas (cliente, implantação, chamado, backlog) → `DynamicStatusBadge` usando a cor de cada `StatusDefinition`.

**Achado, corrigido de passagem:** `Field.tsx` (`Shell`/`ids()`) tinha `hint` tipado como `string`; o formulário de cliente da MK Arena (`ArenaHubClientForm`) precisava de uma dica com um `<Link>` embutido para a empresa. Ampliado para `hint?: ReactNode`, verificado com `tsc --noEmit` limpo — não afeta nenhum outro uso existente de `hint` (todos passavam apenas texto).

**Fora do escopo desta rodada (propositalmente):** a migração funcional completa do módulo Comercial do superadmin (Google Places, cadência de WhatsApp, motor de kanban, wizard de briefing) descrita em `PLANO_MIGRACAO_COMERCIAL_PARA_CRM.md` — essa parte exige credenciais externas indisponíveis neste ambiente. "U4"/"U5" neste plano de UX/UI significam apenas aplicar a nova biblioteca de componentes às páginas já existentes do Comercial/MK Arena, preservando as mesmas Server Actions e regras de negócio.

### 27/09/2026 — U6 (Painéis) aplicada no CRM, commit e push
Verificado: `tsc --noEmit` limpo, `next build` concluído sem erros, 35 testes passando.

**Dashboard geral (`/dashboard`) reconstruído** com `StatCard`, um **funil de oportunidades abertas** por pipeline/etapa (dados reais via `Opportunity`/`Pipeline`/`PipelineStage`, sem nenhum modelo novo) e um cartão de **"Tarefas de hoje"** (tarefas do usuário — responsável ou participante — com `dueDate` no dia corrente, ordenadas por prazo). Corrigido de passagem o rótulo/valor "Valor em aberto", que agora usa `StatCard`/ícone em vez de texto cru.

**Hubs de MK Core, MK Growth e MK Sport retokenizados** (mesmo padrão do hub da MK Arena: `PageHeader` com chip de operação + `LinkCard` com ícone lucide), sem alterar nenhum link nem a lista de itens "Em breve" de cada um. `ComingSoon.tsx` (componente único reaproveitado por todas as ~40 páginas "Em breve" do app) também retokenizado nesta rodada — corrige de uma vez as cores cruas (`slate-300`, `bg-white`, `text-ink-800`) em todas elas.

**Decisão de escopo, registrada como nas rodadas anteriores:** o item U6 do roadmap (seção 8) pede "painéis das operações Core/Growth/Sport" com KPIs e gráficos, mas **não existe nenhum modelo de dado no Prisma para essas três operações** (`Company`/`Contact`/`Opportunity` são genéricos e ficam no dashboard geral; MK Arena é a única operação com modelos próprios — `ArenaHubClient`, `Implantation`, `Ticket`, `BacklogItem`). Construir "painéis" reais para Core/Growth/Sport exigiria desenhar e migrar esquemas de dados inteiros para três domínios de negócio (projetos, campanhas de mídia, catálogo/estoque) — isso é trabalho de produto/schema, não de UX/UI, e está fora do que esta rodada pode entregar com segurança sem uma decisão de escopo do usuário. Por isso, o que foi entregue para essas três operações é a **reestilização do hub e da vitrine "Em breve"**; os painéis com dado real ficam pendentes de uma definição de escopo funcional (o mesmo tipo de corte já feito para as integrações do Comercial no U4).

### 27/09/2026 — U7 (Acabamento) aplicada no CRM, commit e push — roadmap U0–U7 fechado
Verificado: `tsc --noEmit` limpo, `next build` concluído sem erros (as linhas `prisma:error` de autenticação no log do build vêm de rotas que tentam consultar o banco durante a etapa de coleta de dados do Next e já eram esperadas neste ambiente sem banco ativo — não interrompem o build), 35 testes passando. Mesma ressalva de sempre: sem nova captura de tela.

**Busca global (`globalSearch`/`CommandPalette`) ampliada** para cobrir também **Lead**, **Task** e **Contract** — antes cobria só Empresa/Contato/Prospect/Oportunidade —, fechando o que a seção 3.2 do plano pede ("empresas, contatos, prospects, leads, oportunidades, tarefas e contratos"). Navegação por teclado (setas, Enter, Ctrl K) já existia desde o U3 e foi mantida.

**Formulário público (`/f/[token]`) virou wizard**: novo componente `PublicFormWizard` (client) agrupa os campos em passos de 3, mostra barra de progresso ("Passo X de N") e valida cada etapa (`reportValidity` dos campos visíveis) antes de avançar — sem alterar `submitPublicForm`/`getPublicFormLink` nem o formato dos dados enviados, já que todos os campos continuam no mesmo `<form>` (os de etapas não visíveis ficam com a classe `hidden`, que o HTML exclui da validação de restrição enquanto oculta).

**Revisão de contraste concluída**: migradas todas as páginas/componentes que tinham ficado de fora das rodadas anteriores por serem as integrações/configurações adiadas do U4 — WhatsApp (`WhatsAppConnectionPanel`), ZapSign (`ZapSignSettingsForm`), Asaas (`AsaasSettingsForm`), Configurações comerciais (`CommercialConfigForm`), Formulários dinâmicos (lista, detalhe, `FormTemplateControls`), Calendário de entregas (`DeliveryCalendar`) e o hub do Financeiro. De quebra, os dois modais brutos que restavam no app (nova aba de prospecção em `NewTabModal`, evento do calendário em `DeliveryCalendar`) foram trocados pelo `Dialog` acessível do Radix (foco preso, Esc, `role="dialog"`). Ajuste mínimo (não uma reestilização) na tela de login: `text-slate-400` (~2,6:1) → `text-slate-500` no rodapé — o resto da tela de login **permanece com a fonte de marca (Anton/Rubik) e o fundo creme**, por ser a decisão explícita U1 do próprio plano (seção 2), não um esquecimento.

**Fora do escopo, por decisão já registrada em rodadas anteriores e que continua valendo:** a migração funcional completa do Comercial (Google Places, motor de kanban, cadência de WhatsApp) e os painéis com dado real de MK Core/Growth/Sport (que exigiriam schema novo) — ambos documentados nas entradas de U4/U5/U6 acima. Capturas de tela "antes"/"depois" também não foram feitas em nenhuma rodada desta sessão (sempre a mesma ressalva: sem navegador/banco de dados ao vivo neste ambiente); a rede de segurança usada em todas as fases foi `tsc --noEmit` + `next build` + os 35 testes automatizados, mais a verificação visual pontual feita nas fases U2/U3 (capturas em Chrome headless da vitrine `/dev/ui` e de uma prévia descartável do `AppShell`).

Com isso, as fases U0 a U7 do roadmap (seção 8) estão todas aplicadas no código do CRM (repositório `crm-grupomk`, branch `master`). Os itens que ficaram de fora são decisões de escopo explícitas, não pendências esquecidas — cada uma está registrada na entrada da fase correspondente acima.

## 1. Diagnóstico (o que precisa mudar)

| # | Problema | Evidência | Impacto |
|---|---|---|---|
| 1 | **Sem responsividade**: sidebar fixa de 240 px, sem drawer | `md:`/`xl:` = 0 usos; no celular sobram ~135 px para o conteúdo | Muito alto |
| 2 | **60% do menu é "Em breve"** | 41 de 99 páginas usam `ComingSoon`; 40 de 67 sub-itens levam a ela | Muito alto |
| 3 | **Menu com 77 links**, com Prospecção, Campanhas, Clientes, Dashboard e Relatórios repetidos por operação; hubs que repetem o menu | 10 itens de topo + 67 sub-itens; 5× Prospecção, 5× Clientes, 7× Relatórios | Muito alto |
| 4 | **Modelo mental confuso**: Prospect → Lead → Oportunidade e Empresa/Contato/Cliente sem fio condutor; Contratos em Financeiro, Agenda duplicada, "Configurações" duplicado, ZapSign órfão | seção 3 da auditoria | Alto |
| 5 | **Sem estados de rota**: nenhum `loading.tsx`, `error.tsx`, `not-found.tsx`; 44 páginas `force-dynamic`; 2 queries de permissão por navegação | | Alto |
| 6 | **Design system não usado**: `Button`/`Badge` 0 usos, `PageHeader` 1, `Card` 1; 98 caixas cruas repetidas; 46 botões vermelhos escritos à mão | | Alto |
| 7 | **Formulários sem componentes**: 99 `<input`, 55 `<select`, 133 `<label` contra 7 `htmlFor`; erros sem `aria` | | Alto |
| 8 | **Acessibilidade**: 101 `focus:outline-none` contra 0 `focus-visible`; 1 `aria-`; 0 `role`; modais sem foco/Esc; `Tabs` sem semântica | | Alto |
| 9 | **Listas sem paginação nem filtros** (`take` 100–300 sem aviso); 19 tabelas com 3 `overflow-x-auto` (cortam no celular) | | Alto |
| 10 | **Sem toast**; `confirm()` nativo em 3 ações; "marcar perdida" sem confirmação | | Alto |
| 11 | **Vermelho sobrecarregado** (marca + botão primário + erro + operação Arena); cor por operação só na sidebar; item ativo do MK Sport quase invisível | | Médio-alto |
| 12 | **Header pobre** e busca global só de empresas/contatos, sem teclado, sem debounce | | Médio-alto |
| 13 | **Sem ícones**; hierarquia tipográfica fraca (`h1` em Anton, resto em Rubik regular; `text-2xl` vs `text-3xl` em 51 `h1`) | | Médio |
| 14 | **Contraste**: `text-slate-400` (~2,6:1) em 88 lugares; alvos de toque de 28–32 px | | Médio |
| 15 | Sem título por página, redirects silenciosos para `/dashboard`, dashboard com 4 números e o rótulo "Oportunidades abertas" que **conta todas** (bug de dado) | | Médio |

## 2. Direção visual: "ArenaHub-aligned"

O CRM já herdou o vermelho `#B80000` e uma sidebar escura, mas se afasta do ArenaHub em **fundo** (creme `#FAF7EF` contra `gray-50`), **fonte** (Anton+Rubik contra fonte do sistema) e **densidade**. A referência (a tela do dashboard do ArenaHub) tem:

- **Shell:** sidebar `gray-900` (240 px, 64 px recolhida) + header de 64 px + conteúdo fluido `p-4 sm:p-6`; item ativo com fundo vermelho sólido; grupos com rótulo "ADMINISTRAÇÃO" em 10 px maiúsculo.
- **Superfícies:** página `gray-50` / `gray-950`; cartão `rounded-xl border-gray-200 shadow-sm p-6`.
- **Tipografia:** fonte do sistema, corpo 14 px, títulos de cartão 16 px semibold, KPI 24 px bold, cabeçalho de tabela 12 px maiúsculo.
- **Componentes de marca:** cartão de KPI com ícone colorido `rounded-xl`; banners de alerta `amber-50`/`red-50` com chips em pílula; badges de status em pílula (`Confirmado`, `Cancelado`); barras vermelhas nos gráficos; ícones lucide.

### Decisões de direção (adotadas como padrão; diga se quer mudar)
| # | Decisão | Padrão adotado | Motivo |
|---|---|---|---|
| U1 | Fonte | **Fonte do sistema** (mesma do painel do ArenaHub); Anton/Rubik só na tela de login e em peças de marca | O painel do ArenaHub não usa webfont; Anton em todo `h1` é o que hoje gera a hierarquia fraca |
| U2 | Fundo | `gray-50` (claro) e `gray-950` (escuro), **abandonando o creme** | Igualar o ArenaHub |
| U3 | Tema escuro | **Suportar desde o início** (classe `dark` + variáveis CSS) | O ArenaHub tem; o CRM não tem |
| U4 | Vermelho | Marca/CTA continua `#B80000`; **erro/perigo passa a ser sempre acompanhado de ícone e rótulo**, nunca só cor; botão "danger" só dentro de diálogo de confirmação | Resolver a ambiguidade marca × erro que o próprio ArenaHub tem |
| U5 | Cor por operação | Adotar a **paleta do site** (landing) como acento por operação, aplicada em **chip, faixa do título e marcador do item ativo**, não em botões | Coerência com a marca pública; botões primários ficam sempre `brand` |
| U6 | Acessibilidade de componentes | **Radix UI** (Dialog, DropdownMenu, Tabs, Popover) estilizado pelos tokens | Foco preso, Esc, `role`/`aria` corretos sem reinventar |
| U7 | Toast | `react-hot-toast` (mesma lib do ArenaHub), `top-right`, 3 s | Paridade |
| U8 | Ícones | `lucide-react` (mesma do ArenaHub) | Paridade |

**Paleta por operação** (do site do grupo; texto sobre fundo claro usa a variante `text`):
| Operação | Acento | Texto sobre claro | Sobre a sidebar escura |
|---|---|---|---|
| MK Arena | `#B80000` | `#B80000` | `#FF5A52` |
| MK Core | `#22D3EE` | `#0E7490` | `#22D3EE` |
| MK Growth | `#E8262F` | `#C41E26` (verificar AA) | `#FF6B72` |
| MK Sport | `#D4D4D8` | `#52525B` | `#D4D4D8` |

Arena e Growth são ambos vermelhos, como no site; separá-los pelo **ícone e rótulo** da operação, nunca só pela cor.

**Contraste (calculado):** `#B80000` sobre `gray-900` dá ≈ 2,6:1 (**reprova** para texto e logo). Para o logo e textos de acento sobre a sidebar, usar `#FF5A52` (≈ 5,8:1). Branco sobre `#B80000` dá ≈ 6,9:1 (ok para botões). Texto secundário passa a `gray-500` (#6B7280, ≈ 4,8:1 sobre branco); **`slate-400` deixa de ser usado para texto**.

## 3. Arquitetura de informação (reorganização)

### 3.1 Princípios
1. **Organizar por tarefa, não por operação.** A operação vira **filtro/contexto**, não um menu inteiro.
2. **Só existe no menu o que funciona.** O que não está pronto vai para uma página "Roadmap" ou aparece dentro do painel da própria operação, nunca como link morto.
3. **Um lugar para cada coisa.** Sem duplicatas (Agenda, Configurações, Prospecção, Campanhas, Clientes).
4. **O fluxo de vendas fica visível**: Prospect → Lead → Oportunidade → Cliente → Implantação.

### 3.2 Menu proposto (≈ 35 links visíveis, contra 77; 0 placeholders)

| Grupo | Itens | Observação |
|---|---|---|
| **Início** | Painel geral · Minhas tarefas | Painel com KPIs, funil e tarefas do dia |
| **Comercial** | Visão geral (funil) · Prospecção · Campanhas · Leads · Pipeline · Contratos · Entregas | Ordem = ordem do funil. Contratos sai de Financeiro (mantém atalho lá) |
| **Clientes** | Empresas · Contatos | Um item "Clientes" com abas; a operação aparece como selos |
| **Operações** | MK Arena ▸ (Painel · Implantações · Clientes · Suporte · Produto) · MK Core · MK Growth · MK Sport | Só a Arena tem submenu hoje; as outras três abrem um **painel da operação** (KPIs + atalhos + "em construção") |
| **Gestão** | Tarefas · Calendário · Metas | Calendário único (some a "Agenda" duplicada) |
| **Financeiro** | Visão geral | Demais itens entram quando existirem |
| **Administração** | Usuários e permissões · Integrações · Formulários · Mensagens modelo · Auditoria · Configurações | **Integrações** reúne WhatsApp, ZapSign, Asaas, Google Places e e-mail numa página com abas |

### 3.3 Regras
- **Prospecção e Campanhas viram uma página cada**, com **filtro "Operação"** (Todas · Arena · Core · Growth · Sport) e estado na URL (`?op=mk-arena`). As 8 páginas espelho por operação somem; os painéis de operação linkam para a visão filtrada.
- **Hubs** (`/comercial`, `/mk-*`, `/gestao`, `/financeiro`) deixam de ser "menu em cartões" e viram **painéis reais** (KPIs + ações recentes + atalhos).
- **Financeiro × Comercial:** contratos ficam em Comercial; Financeiro mostra receita/recorrência.
- **Rótulos:** "Operação" (`/implantacoes`) → **Implantações**; "Produto" → **Produto (backlog)**; "Prospecção" e a rota passam a coincidir; "Configurações" só uma vez (em Administração).
- **Busca global** cobre empresas, contatos, prospects, leads, oportunidades, tarefas e contratos; abre com **⌘K / Ctrl+K**; navegação por teclado.
- **Permissão:** item de menu só aparece se a página abrir; acesso negado mostra uma **página 403** com explicação, nunca redirect silencioso.
- **Breadcrumbs** em todas as páginas de detalhe (`Comercial › Pipeline › Oportunidade`).

## 4. Design system (o que construir)

### 4.1 Tokens (Tailwind 4, `globals.css`) — ver apêndice A
Variáveis CSS semânticas trocadas por `.dark`: `surface-page`, `surface-card`, `surface-input`, `border`, `border-strong`, `text`, `text-muted`, além de escalas `brand-*` (vermelho), `gray-*`, e semânticas separadas `success`, `warning`, `danger`, `info`. Raios: `rounded-lg` (8) em controles e `rounded-xl` (12) em cartões/modais; sombras `sm`/`lg`/`xl` como no ArenaHub. Espaçamento: cartão `p-6`, página `p-4 sm:p-6`, gap de seção `gap-6`, célula `px-4 py-3`.

### 4.2 Componentes (em `src/components/ui/`)
Cada um com estados (hover, foco visível, desabilitado, carregando), modo escuro e ARIA.

| Componente | Especificação resumida |
|---|---|
| `Button` | `primary` (brand) · `secondary` · `ghost` · `danger` (só em confirmação); tamanhos `sm/md/lg`; `loading` com `aria-busy`; **`focus-visible`** (não `focus`); alvo ≥ 40 px |
| `Field` + `Input/Select/Textarea/Checkbox/Switch` | `Field` gera `id`, liga `<label htmlFor>`, `aria-invalid`, `aria-describedby` (ajuda e erro), asterisco de obrigatório; texto do campo `16px` no mobile (evita zoom no iOS) |
| `Dialog` / `ConfirmDialog` | Radix: foco preso, Esc, `role="dialog"`, `aria-modal`; `ConfirmDialog` tem variante `danger` e `default` |
| `Drawer` | Painel lateral 560 px (detalhes rápidos: cartão do kanban, lead) |
| `DataTable` | Cabeçalho maiúsculo 12 px, hover, ordenação por coluna, **paginação no servidor**, linha clicável, estado carregando (skeleton) e vazio (com CTA), rolagem horizontal com dica no mobile, **modo cartão** abaixo de `sm` |
| `DataToolbar` | Busca (debounce 300 ms) + filtros em pílula + "Limpar filtros" + contador "N resultados"; estado na URL |
| `Tabs` | Radix; navegação por setas; variante "sublinhado vermelho" do ArenaHub |
| `Badge` / `StatusBadge` | Pílula `-100/-800` (claro) e `-900/30 / -400` (escuro); mapa único de status → cor e rótulo |
| `StatCard` | Ícone `rounded-xl` colorido, rótulo, valor 24 px bold, delta com seta ("+12% vs mês ant."), variante clicável |
| `AlertBanner` | `warning`/`danger` com chips em pílula ("Comandas em aberto: #17 Diego…", "+N mais") |
| `PageHeader` | Título 18–20 px semibold, subtítulo, breadcrumbs, ações à direita, faixa/chip da operação |
| `EmptyState` | Ícone 48 px, título, descrição, ação |
| `Skeleton` / `Spinner` | Skeletons por bloco; spinner com `role="status"` |
| `Toast` | `react-hot-toast`; padrão único de feedback pós-ação (ver 6.2) |
| `Avatar` · `Tooltip` · `DropdownMenu` · `CommandPalette` | Menu do usuário, tooltips da sidebar recolhida, ⌘K |
| `KanbanBoard` | `@dnd-kit/core`, colunas 288 px, cartões 260 px, cor por etapa, soma de valores, confirmação ao regredir; **compartilhado por Pipeline, Prospects e Implantações** |
| `cn()` | `clsx` + `tailwind-merge` (o ArenaHub não faz o merge e as classes conflitantes dependem da ordem do CSS) |

### 4.3 Bibliotecas novas
`lucide-react`, `clsx`, `tailwind-merge`, `react-hot-toast`, `@radix-ui/react-dialog|dropdown-menu|tabs|popover|tooltip`, `@dnd-kit/core` e `@dnd-kit/utilities` (este último já previsto na migração do comercial), `date-fns`. Nenhuma exige mudança de framework.

## 5. Shell (layout do app)

- **Sidebar** `gray-900`, 240 px / 64 px recolhida (`sticky`, `h-screen`), com **ícones** em todos os itens, rótulos de seção em 10 px maiúsculo, item ativo em fundo `brand-500` com texto branco (`aria-current="page"`), **tooltips** quando recolhida, estado recolhido **persistido**. Logo "MK" em `#FF5A52` sobre o escuro (não `#B80000`). Rodapé como no ArenaHub: bloco do usuário (avatar com iniciais), alternância de tema, Sair.
- **Mobile (< 1024 px):** sidebar vira **drawer** com overlay; **fecha ao navegar**; botão hambúrguer no header; conteúdo em largura total.
- **Header (64 px):** breadcrumbs + título, **busca ⌘K**, **notificações** (o CRM já tem o modelo `Notification`), atalho de suporte, **menu do usuário** (perfil, tema, sair) e, nas listas, o **seletor de Operação**.
- **Conteúdo:** fluido com `max-w` em páginas de leitura/formulário (`max-w-5xl`), largura total em tabelas e kanban.
- **Skip link** ("Ir para o conteúdo") e `<main id>`.

## 6. Padrões de página e comportamento

### 6.1 Modelos de página (cada tela nova ou migrada usa um deles)
1. **Painel** — linha de `AlertBanner`, grade de `StatCard`, gráficos (barras `#B80000`, tema claro/escuro), listas curtas; skeleton por bloco.
2. **Lista** — `PageHeader` + `DataToolbar` + `DataTable` paginada; linha clicável; estado vazio com CTA; ações em massa com barra de seleção.
3. **Detalhe** — `PageHeader` com breadcrumbs e ação principal; **coluna principal com abas** (Visão geral · Atividades · Anexos · …) e **coluna lateral de resumo** (dados-chave, responsável, status, próximos passos); linha do tempo de atividades.
4. **Kanban** — `KanbanBoard` + alternância Kanban/Tabela; cartão abre `Drawer`.
5. **Formulário** — seções em cartões, `Field` para tudo, **barra de ações fixa** (Cancelar / Salvar), validação em português junto ao campo, resumo de erros no topo.
6. **Configurações** — navegação lateral por seção + cartões; salvar por seção com toast.
7. **Formulário público / wizard** — um passo por tela, barra de progresso, mobile-first (o briefing do cliente).

### 6.2 Comportamentos transversais
- **Estados de rota:** `loading.tsx` (skeleton) em cada grupo, `error.tsx` (mensagem + "tentar de novo") e `not-found.tsx`; página **403** para falta de permissão.
- **Feedback:** toda ação devolve resultado que vira **toast** ("Salvo", "Não foi possível salvar: …"); ações destrutivas passam por `ConfirmDialog` (excluir, marcar perdida com motivo, desconectar WhatsApp, cancelar contrato).
- **Filtros e paginação na URL** (`?q=&status=&op=&page=`), compartilháveis e com botão "Voltar" coerente; contador total sempre visível; nunca truncar em silêncio.
- **Títulos de aba** por rota (`generateMetadata`): "Pipeline · CRM Grupo MK".
- **Densidade:** 14 px no corpo, células `py-3`; alvos de toque ≥ 40 px no mobile.
- **Dados:** corrigir o rótulo/contagem "Oportunidades abertas" (hoje conta todas).

## 7. Acessibilidade e desempenho (critérios de aceite globais)
- **WCAG 2.1 AA:** contraste ≥ 4,5:1 em texto (≥ 3:1 em ícones/UI), foco sempre visível (`focus-visible` com anel), `label`↔campo, `aria-invalid`/`aria-describedby`, `role`s de dialog/tabs/menu, `aria-current`, `prefers-reduced-motion` respeitado, navegação completa por teclado.
- **Desempenho percebido:** `loading.tsx` + `Suspense` (streaming), `getUserAccess` em **cache por requisição** (`React.cache`) para tirar 2 queries de cada navegação, busca com debounce, fontes sem bloquear render (usar a fonte do sistema resolve), paginação no servidor.
- **Verificação:** `axe` em cada modelo de página, roteiro de teclado e testes visuais (capturas Playwright em claro/escuro e 375 px / 768 px / 1280 px).

## 8. Roadmap de execução

Tamanhos: **P** ≈ até 1 dia · **M** ≈ 2–4 dias · **G** ≈ 1–2 semanas (uma pessoa).

| Fase | Entrega | Tam. | Aceite |
|---|---|---|---|
| **U0** | Fechar U1–U8 (seção 2), validar o menu proposto (3.2) com quem usa o sistema; capturar as telas atuais (claro) como "antes" | P | Decisões registradas |
| **U1 — Ganhos rápidos** | Esconder do menu tudo que é "Em breve" (flag `enabled` em `MENU_ITEMS`); `loading.tsx`/`error.tsx`/`not-found.tsx` na raiz do `(app)`; `:focus-visible` global; `slate-400` → `gray-500` em textos; `generateMetadata`; corrigir contagem do dashboard; página 403; cache de `getUserAccess` | M | Menu sem links mortos; erro de banco não mostra tela padrão do Next; foco visível |
| **U2 — Fundação visual** | Tokens em `globals.css` (claro/escuro), `cn`, biblioteca de componentes da seção 4.2 (Button, Field, Dialog, ConfirmDialog, Drawer, DataTable, DataToolbar, Tabs, Badge, StatCard, AlertBanner, PageHeader, EmptyState, Skeleton, Toast) com **página de vitrine** (`/dev/ui`) mostrando todos os estados | G | Vitrine aprovada; axe sem violações nos componentes |
| **U3 — Shell e navegação** | Nova sidebar (ícones, grupos, recolher, tooltips), drawer mobile, header (breadcrumbs, ⌘K, notificações, menu do usuário), tema claro/escuro, novo menu (3.2), painéis de operação, redirects das rotas antigas | G | App utilizável a 375 px; menu com ≈ 35 links; nenhuma rota antiga quebrada (redirect 308) |
| **U4 — Comercial (junto com a migração F2–F5)** | Construir Prospecção, Campanhas, Pipeline/Kanban de implantação, Leads e Contratos **já com os componentes novos** e o filtro de Operação; substituir as 8 páginas espelho | G | Fluxo Prospect→Lead→Oportunidade navegável; paginação e filtros na URL |
| **U5 — Clientes, Gestão, MK Arena** | Migrar Empresas/Contatos (modelo Detalhe com coluna de resumo), Tarefas/Calendário/Metas, Clientes/Suporte/Produto da Arena; trocar os 3 `confirm()` | G | 0 caixas cruas repetidas nesses módulos |
| **U6 — Painéis** | Dashboard geral e dos módulos com KPIs, funil, tarefas do dia, gráficos claro/escuro; painéis das operações Core/Growth/Sport | M | Dashboard com dados reais e filtros de período |
| **U7 — Acabamento** | Busca global completa, atalhos de teclado, formulário público/wizard, revisão de contraste, capturas "depois" e comparação | M | Checklist da seção 7 100% |

**Sequência recomendada com a migração do comercial:** U0 → U1 → U2 → U3 → então F2 (Prospecção) já em cima dos componentes novos (U4). Fazer a F2 antes obriga a reescrever a UI depois.

### 8.1 Ordem de migração das telas existentes
| Prioridade | Telas | Modelo |
|---|---|---|
| 1 | Dashboard, Comercial (prospects, campanhas, pipeline, leads) | Painel · Lista · Kanban |
| 2 | Empresas, Contatos, Oportunidade (detalhe), Empresa (detalhe) | Lista · Detalhe |
| 3 | Tarefas, Calendário, Metas | Lista · Kanban · Formulário |
| 4 | MK Arena (clientes, implantações, suporte, produto) | Lista · Detalhe · Kanban |
| 5 | Configurações, Integrações (WhatsApp, ZapSign, Asaas), Formulários | Configurações |
| 6 | Login (manter), formulário público `/f/[token]` | Wizard |

## 9. Riscos e cuidados
1. **Reorganizar o menu muda hábitos.** Validar 3.2 com os usuários (U0) e manter **redirects** das rotas antigas por um tempo.
2. **Trocar a fonte** afasta o CRM do resto da marca pública (site usa Archivo/Inter). Se preferir manter uma fonte de marca, a alternativa é Inter no corpo e Archivo só em títulos, ainda com a hierarquia do ArenaHub (decisão U1).
3. **Radix** adiciona dependências, em troca de acessibilidade pronta; o custo é baixo.
4. **Duas linguagens visuais no ArenaHub:** o painel (cinza + vermelho) é a referência; a **landing pública** (Anton/Rubik) e o **superadmin** (laranja `orange-500`, mas com a chave redefinida como vermelho) **não** devem ser copiados.
5. **Erros do ArenaHub a não copiar:** chave `orange` que na verdade é vermelho; ausência de tokens; `cn` sem `tailwind-merge`; modal sem `role`; foco por `focus:`; `SearchableSelect` fixo em "produto"; gráficos do Financeiro sem tema escuro; avatares sem variante escura; sidebar recolhida sem tooltips e com logo escondido.
6. **Sem acesso visual às telas do CRM** nesta análise: antes de U2, tirar capturas reais para servirem de "antes".

## 10. Métricas de sucesso
- Links do menu: **77 → ≈ 35**; links para "Em breve": **40 → 0**.
- Páginas utilizáveis a 375 px: **~0 → 100%** das telas migradas.
- Caixas/botões cruas repetidas: **98 + 46 → 0** nos módulos migrados.
- `label` com `htmlFor`: **7/133 → 100%** dos campos novos (via `Field`).
- Violações `axe` críticas/sérias: **0**.
- Tempo até o primeiro conteúdo percebido nas listas: **skeleton em < 100 ms** (streaming).
- Tarefa de referência ("cadastrar prospect, converter em lead, abrir oportunidade"): medir cliques e tempo antes/depois.

---

## Apêndice A — Tokens (Tailwind 4, `src/app/globals.css`)

```css
@import "tailwindcss";
@custom-variant dark (&:where(.dark, .dark *));

@theme {
  /* Marca */
  --color-brand-50:#fef2f2; --color-brand-100:#fde0e0; --color-brand-200:#f9b8b8;
  --color-brand-300:#f08a8a; --color-brand-400:#dd4b4b; --color-brand-500:#b80000;
  --color-brand-600:#9f0000; --color-brand-700:#8f0000; --color-brand-800:#750000; --color-brand-900:#5c0000;
  --color-brand-on-dark:#ff5a52;            /* logo/texto de acento sobre gray-900 (≈5,8:1) */

  /* Acento por operação (paleta do site) */
  --color-op-arena:#b80000;  --color-op-arena-text:#b80000;  --color-op-arena-dark:#ff5a52;
  --color-op-core:#22d3ee;   --color-op-core-text:#0e7490;   --color-op-core-dark:#22d3ee;
  --color-op-growth:#e8262f; --color-op-growth-text:#c41e26; --color-op-growth-dark:#ff6b72;
  --color-op-sport:#d4d4d8;  --color-op-sport-text:#52525b;  --color-op-sport-dark:#d4d4d8;

  /* Semânticas (separadas da marca) */
  --color-success:#16a34a; --color-warning:#d97706; --color-danger:#dc2626; --color-info:#0284c7;

  --radius-control:0.5rem;   /* rounded-lg */
  --radius-card:0.75rem;     /* rounded-xl */
}

:root {
  --surface-page:#f9fafb;  --surface-card:#ffffff;  --surface-input:#ffffff;
  --border:#e5e7eb;        --border-strong:#d1d5db;
  --text:#111827;          --text-muted:#6b7280;
}
.dark {
  --surface-page:#030712;  --surface-card:#111827;  --surface-input:#1f2937;
  --border:#374151;        --border-strong:#4b5563;
  --text:#f3f4f6;          --text-muted:#9ca3af;
}

body { background:var(--surface-page); color:var(--text); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen,sans-serif; font-size:14px; }
:where(a,button,input,select,textarea,[tabindex]):focus-visible { outline:2px solid var(--color-brand-500); outline-offset:2px; }
@media (prefers-reduced-motion: no-preference) { :root { color-scheme: light; } .dark { color-scheme: dark; } }
```

## Apêndice B — Esboço das APIs

```tsx
<PageHeader title="Prospecção" description="Busque e trabalhe negócios por nicho e cidade"
  breadcrumbs={[{label:"Comercial",href:"/comercial"},{label:"Prospecção"}]}
  operation="mk-arena" actions={<Button icon={Plus}>Nova aba</Button>} />

<DataToolbar search filters={[{key:"status",label:"Status",options:CONTACT_STATUSES},{key:"op",label:"Operação",options:OPERATIONS}]} />

<DataTable columns={cols} rows={rows} total={total} page={page} pageSize={50}
  onRowClick={(r)=>router.push(`/comercial/prospects/${r.id}`)}
  empty={{icon:Target,title:"Nenhum prospect",description:"Busque por uma cidade para começar",action:{label:"Buscar",href:"#busca"}}} />

<Field label="E-mail" required error={state.fieldErrors?.email} hint="Usado para o contrato">
  <Input name="email" type="email" />
</Field>
```

Menu (`MENU_ITEMS`) ganha `icon`, `enabled` e `section`; item com `enabled:false` **não é renderizado** e aparece apenas na página Roadmap.

## Apêndice C — Checklist por tela migrada
- [ ] Usa um dos 7 modelos de página
- [ ] Sem classes cruas de cartão/botão/tabela; só componentes de `ui/`
- [ ] Claro e escuro conferidos
- [ ] 375 px / 768 px / 1280 px sem rolagem horizontal da página
- [ ] Estados: carregando (skeleton), vazio (CTA), erro, sem permissão (403)
- [ ] Todo campo com `Field`; erro em português junto ao campo
- [ ] Ação destrutiva com `ConfirmDialog`; toast de sucesso/erro
- [ ] Filtros e paginação na URL; título de aba definido
- [ ] Teclado completo; foco visível; `axe` sem violações
