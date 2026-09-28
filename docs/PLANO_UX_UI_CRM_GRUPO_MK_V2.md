# Plano de alinhamento visual: CRM Grupo MK → estética do ArenaHub (v2)

## 0. Por que uma v2

O plano anterior (`PLANO_UX_UI_CRM_GRUPO_MK.md`) foi escrito e executado (fases U0–U7, todas aplicadas e publicadas em `crm-grupomk`/`master`) **sem inspecionar o código-fonte real do ArenaHub** — ele descrevia a estética do ArenaHub de memória/observação visual. Este documento parte de uma auditoria fresca de ambos os projetos, feita agora, e serve como a versão de referência daqui para frente. Não assume nada do plano anterior.

**Achado mais importante desta auditoria:** o painel administrativo do ArenaHub **não é o app Next.js na raiz deste repositório** (esse é o site institucional/landing do Grupo MK). O painel real é uma SPA Vite + React em `frontend/` (nome do pacote: `mtquadras-frontend`) — páginas em `frontend/src/pages/*`, shell em `frontend/src/components/layout/*`, componentes em `frontend/src/components/ui/*`. É essa base que serve de referência de estética, não a landing page pública.

## 1. Estado atual do CRM Grupo MK (auditoria de hoje)

- **Design system próprio já existe e está maduro**: `src/components/ui/*` no CRM tem ~16 componentes (Button, Badge, Card, DataTable, DataToolbar, Dialog, Feedback/EmptyState/Skeleton/StatCard, Field, Tabs, PageHeader, SidebarNav, AppShell, CommandPalette, UserMenu, NotificationBell, Toaster) — não é um esqueleto, é uma biblioteca funcional e consistente.
- **Tokens em `globals.css`** cobrem claro/escuro (`--surface-page/card/field`, `--line/--line-strong`, `--content/--content-muted`) e acentos por operação (`--color-op-arena/core/growth/sport`, com variante `-text` e `-dark`).
- **Fonte**: stack de sistema no corpo; Anton restrita a `.font-display` (login/marca) — já bate com o ArenaHub real (ver seção 2.3).
- **Shell**: sidebar escura com colapso, tema claro/escuro persistido, drawer mobile, busca global (Ctrl/Cmd+K) — mais completo que o shell real do ArenaHub (que não tem busca global nem `PageHeader`/`DataTable` genéricos).
- **Gaps concretos encontrados** (não são "falta de estilo", é migração incompleta):
  1. **~19 arquivos** ainda usam `<input>`/`<select>` cru em vez do componente `Field` — principalmente formulários e ações inline de Comercial/Gestão/MK Arena (ex.: `mk-arena/clientes/page.tsx`, `gestao/tarefas/page.tsx`, `components/ProspectForm.tsx`, `components/mk-arena/*Actions.tsx`). Lista completa no relatório de auditoria desta sessão.
  2. **Dois componentes de Tabs em paralelo**: `src/components/Tabs.tsx` (legado, adaptador fino) e `src/components/ui/Tabs.tsx` (Radix, novo) — o legado ainda não foi eliminado, só contornado.
  3. **42 de 101 páginas** sob `src/app/(app)` são stubs `<ComingSoon/>` — não é dívida de estilo, é funcionalidade não construída (MK Core/Growth/Sport quase inteiros, Financeiro além de Contratos, parte de Gestão/Comercial). Fica de fora deste plano de UX/UI; é decisão de produto (ver seção 5).
  4. Cor de marca e acentos por operação não foram conferidos byte-a-byte contra o ArenaHub real até agora — ver seção 3.

## 2. Design system real do ArenaHub (fonte da verdade, `frontend/`)

### 2.1 Cores
Tokens em `frontend/src/index.css:15-60` (variáveis RGB "canal a canal", ex. `247 247 248`, usadas como `rgb(var(--x) / <alpha>)`), com `:root` (claro) e `.dark` (escuro):

| Token | Claro | Escuro |
|---|---|---|
| `background` (página) | `247 247 248` | `11 11 13` |
| `surface` (card) | `255 255 255` | `20 20 23` |
| `surface-hover` | `241 241 243` | `28 28 33` |
| `border` | `231 231 234` | `38 38 43` |
| `divider` | `240 240 242` | `31 31 35` |
| `fg` (texto) | `17 24 39` | `243 244 246` |
| `fg-muted` | `75 85 99` | `156 163 175` |
| `primary-soft` / `-fg` | `254 226 226` / `127 29 29` | `69 10 10` / `254 202 202` |

**Cor de marca**: `#B80000` (vermelho), definida em `tailwind.config.ts`, **sob a chave Tailwind `orange`** — um comentário no próprio arquivo explica que a marca mudou de âmbar (`#F2B705`) para vermelho, mas a chave `orange` foi mantida para não renomear ~66 telas que já usavam `orange-*`. Ou seja: `bg-orange-500` no ArenaHub renderiza vermelho. **Isto é uma armadilha, não um padrão a copiar** — o CRM já faz certo ao ter `brand-*` com o nome correto; não introduzir uma chave `orange` disfarçada no CRM.

**Acentos por status/módulo**: dez pares "tone" (bg/fg/solid) — green, amber, orange, red, sky, blue, indigo, purple, slate, gray —, cada um com valor claro e escuro (`index.css:27-36` e `50-59`). **Só que existe um segundo sistema de cor de status em paralelo**: `Badge.tsx` usa classes Tailwind cruas (`bg-green-100 dark:bg-green-900/30` etc.), não os tokens `tone-*`. Os dois sistemas coexistem e não são a mesma fonte da verdade — é uma inconsistência real do ArenaHub, não um padrão para replicar.

### 2.2 Inconsistência de tokens nos próprios componentes
Só `Button`, `Modal` e `ThemeToggle` usam consistentemente os tokens semânticos (`surface`/`border`/`fg`). `Card`, `Table`, `Header` e `Input` usam classes Tailwind cruas (`bg-white dark:bg-gray-900`, `border-gray-200 dark:border-gray-700` etc.) — funcionam porque coincidem visualmente com os tokens, mas não são a mesma variável. **O CRM Grupo MK já está mais consistente que o próprio ArenaHub nisso** (todo o `ui/*` do CRM usa as classes Tailwind geradas a partir de `--color-page/card/border/content/muted`, sem hardcode paralelo). Recomendação: **não regredir** o CRM para imitar essa inconsistência.

### 2.3 Fonte
Stack de sistema no painel inteiro (`index.css:121`). Anton + Rubik só na landing pública (`.landing-page-scope`, `index.css:1-5,63-110`) — bate exatamente com o que o CRM já implementa.

### 2.4 Shell
- **Sidebar** (`Sidebar.tsx`): fixa, `bg-gray-900 text-white` — **sempre escura, independente do tema claro/escuro** (não segue token). Largura `w-60` expandida / `w-16` colapsada / oculta no mobile. Item ativo = `bg-orange-500 text-white` (vermelho sólido); inativo = `text-gray-300 hover:bg-gray-700`. Seção "Administração" isolada por um rótulo maiúsculo cinza, visível só para `role === 'ADMIN'`.
- **Header**: `h-16`, `bg-white dark:bg-gray-900`, borda inferior cinza crua (não token). Breadcrumb + título à esquerda; badge de acesso temporário, toggle de tema, botão de suporte e sino de notificação à direita.
- **Card**: `rounded-xl border shadow-sm`, padding `p-6` por padrão.
- **Modal**: overlay com blur, `role="dialog"`/`aria-modal`, Esc fecha, tamanhos sm/md/lg/xl.

O CRM já replica esse shell (sidebar escura fixa, colapso, header com breadcrumb/tema/notificações/busca) — a única diferença de fundo é que o CRM faz a sidebar reagir ao tema via tokens enquanto o ArenaHub a mantém hardcoded escura sempre. **Isso não é um defeito do CRM**: manter a sidebar sempre escura (como o ArenaHub) é uma escolha estética válida e mais simples; deixá-la seguir o tema (como o CRM faz hoje) é uma variação razoável. Ver decisão D1 abaixo.

### 2.5 Componentes
Sem `PageHeader`, `Tabs` genérico ou `DataTable` genérico no ArenaHub — cada tela do ArenaHub monta cabeçalho e abas na mão; só existe `Table.tsx` (sem paginação embutida, sem toolbar de filtro). **O CRM já tem uma cobertura maior de componentes reutilizáveis do que o próprio ArenaHub** (`PageHeader`, `DataTable` com paginação/ordenação por URL, `DataToolbar`, `CommandPalette`, `DynamicStatusBadge`). Não é para "nivelar por baixo" — ver decisão D2.

Ícones: `lucide-react` nos dois projetos, mesma convenção (`size={16|18|20}` inline, sem wrapper). Nenhuma mudança necessária aqui.

### 2.6 Acessibilidade
ArenaHub tem foco visível em botões/inputs (`focus:ring`), `Modal` com `role="dialog"`/Esc, mas **sem skip-link, sem `:focus-visible` global sistemático e sem roving-tabindex em tabelas/sidebar**. O CRM já implementa skip-link, `:focus-visible` global e Radix (que dá foco preso + Esc de graça) em Dialog/Tabs/DropdownMenu — **o CRM está à frente do ArenaHub em acessibilidade**. Não regredir.

## 3. Decisões de alinhamento (D1–D5)

Estas são escolhas de produto, não deduções técnicas — o usuário decide, o plano só declara qual é a opção recomendada e por quê.

| # | Decisão | Recomendação | Alternativa |
|---|---|---|---|
| D1 | Sidebar deve ficar **sempre escura** (como o ArenaHub real) ou **seguir o tema claro/escuro** (como o CRM faz hoje)? | Manter como está no CRM (segue o tema) — é uma melhoria, não uma divergência que confunda o usuário final. | Forçar sempre escura, para fidelidade 1:1 visual com o ArenaHub. |
| D2 | O CRM deve **manter** seus componentes que o ArenaHub não tem (`PageHeader`, `DataTable` paginado, `CommandPalette`, `DataToolbar`)? | Manter — remover seria regressão funcional sem ganho de fidelidade visual perceptível. | Recriar as telas do CRM replicando exatamente a estrutura HTML "cada tela monta na mão" do ArenaHub. |
| D3 | Sistema de cor de status: o CRM usa **um único sistema** (`DynamicStatusBadge` lendo `StatusDefinition.color` do banco); o ArenaHub tem **dois sistemas paralelos** (`tone-*` tokens + classes cruas do `Badge.tsx`). Copiar a duplicidade ou manter a solução única do CRM? | Manter a solução única do CRM (é estritamente melhor: 1 fonte da verdade, cor configurável por admin). | Reintroduzir duas paletas de status para "bater exatamente" com o ArenaHub. |
| D4 | Vermelho de marca: ArenaHub usa `#B80000` sob a chave Tailwind `orange` (armadilha de nome). CRM já usa `#B80000` sob `brand-*` (nome correto). Confirmar que é a mesma cor exata. | Confirmar `#B80000` em ambos (já bate) e **não** copiar o nome de chave `orange` — manter `brand-*` no CRM. | — |
| D5 | Os 42 módulos "Em breve" (MK Core/Growth/Sport quase inteiros, Financeiro além de Contratos) — isso é escopo de **produto/dado**, não de estilo. Entra neste plano? | Não — exigiria desenhar schema novo para 3 domínios de negócio inteiros. Fica como decisão separada, fora deste plano de UX/UI. | Incluir como fase futura, se o usuário confirmar que quer esse escopo agora. |

## 4. Fases de execução (assumindo D1–D4 na coluna "Recomendação")

| Fase | Entrega | Tam. | Critério de aceite |
|---|---|---|---|
| **F1 — Confirmação de cor** | Conferir `#B80000` e a rampa de vermelho do CRM (`brand-50..900`) contra a rampa `orange-*`/`tone-red-*` do ArenaHub (`tailwind.config.ts`), byte a byte; ajustar se houver desvio de tom. | P | Rampa de vermelho idêntica nos dois projetos, tela a tela comparada. |
| **F2 — Fechar a migração de formulários** | Migrar os ~19 arquivos que ainda usam `<input>`/`<select>` cru para `Field`/`Select`/`Textarea` (lista: `mk-arena/clientes/page.tsx`, `mk-arena/implantacoes/page.tsx`, `mk-arena/produto/page.tsx`+`[id]`, `mk-arena/suporte/page.tsx`, `gestao/calendario/page.tsx`, `gestao/tarefas/page.tsx`, `comercial/campaigns/novo/page.tsx`, `components/AttachmentsPanel.tsx`, `components/ConvertLeadForm.tsx`, `components/ProspectForm.tsx`, `components/ProspectActions.tsx`, `components/gestao/TaskActions.tsx`, `components/gestao/TaskForm.tsx`, `components/mk-arena/ArenaHubClientActions.tsx`, `components/mk-arena/BacklogActions.tsx`, `components/mk-arena/ImplantationActions.tsx`, `components/mk-arena/TicketActions.tsx`). | M | 0 `<input>`/`<select>` fora de `Field.tsx`/`CommandPalette.tsx`/`DataToolbar.tsx` (os 3 arquivos onde é o próprio primitivo). |
| **F3 — Eliminar o `Tabs.tsx` legado** | Migrar as telas que ainda importam `src/components/Tabs.tsx` para `src/components/ui/Tabs.tsx` diretamente; apagar o adaptador. | P | 1 único componente de Tabs no repo. |
| **F4 — Auditoria de contraste final** | Rodar `axe`/checklist manual nas telas tocadas em F1–F3, claro e escuro, 375/768/1280 px. | P | 0 violação de contraste ≥ AA nas telas auditadas. |
| **F5 — Documentar as divergências intencionais** | Registrar D1–D4 (e a recomendação adotada) no `README`/`ARCHITECTURE.md` do CRM, para que a próxima pessoa não "corrija" essas diferenças achando que são bugs. | P | Seção "Divergências intencionais do ArenaHub" existe e está correta. |

**Fora deste plano, por decisão D5**: construir os módulos "Em breve" de MK Core/Growth/Sport e do Financeiro — é trabalho de schema/produto, não de UX/UI.

## 5. O que este plano explicitamente não muda

- Server Actions, modelos Prisma, regras de negócio — zero alterações funcionais, só apresentação (mesma disciplina do plano anterior).
- Estrutura de menu/rotas já definida no plano anterior (U1/U3) — não é reaberta aqui.
- A tela de login mantém a identidade de marca própria (Anton/Rubik, fundo creme) — confirmado como intencional nos dois planos.
