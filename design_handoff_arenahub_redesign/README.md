# Handoff: Redesign do painel ArenaHub (direção A)

## Visão geral
Redesign completo do painel administrativo do ArenaHub (`jeankarlo762/arenahub`, pasta `frontend/`), o sistema de gestão de arenas esportivas do Grupo MK / MK Arena. A direção A reorganiza o produto em torno da **operação do dia**: a primeira tela mostra o que está acontecendo nas quadras agora, o que precisa de ação e quem está chegando. Todas as telas do app (exceto Super Admin) foram redesenhadas, e há uma versão dedicada para celular.

## Sobre os arquivos de design
Os arquivos deste pacote são **referências de design feitas em HTML**: protótipos que mostram a aparência e o comportamento pretendidos. **Não são código de produção para copiar.** A tarefa é **recriar estes designs no frontend existente** (React 18 + TypeScript + Vite + Tailwind + Zustand + Lucide React), seguindo os padrões do repositório:
- tokens CSS em `frontend/src/index.css` e `tailwind.config.ts`
- componentes em `frontend/src/components/ui/*`
- `Layout`, `Sidebar` e `Header` em `frontend/src/components/layout/*`
- uma pasta por tela em `frontend/src/pages/*`

Os dados dos protótipos são fictícios (`arenahub-data.js`). Na implementação, use as APIs que já existem em `frontend/src/api/*`.

Para abrir os protótipos, sirva esta pasta por HTTP (ex.: `npx serve .`) e abra `ArenaHub Redesign A.dc.html`.

## Fora do escopo: NÃO implementar
- **Agendamentos (`/bookings`, pasta `frontend/src/pages/Bookings/`)**: a tela atual fica como está, com a lista, o calendário, os formulários e os modais de hoje. A seção "2. Agenda" e a gaveta de reserva do protótipo são só referência; **não alterar** `pages/Bookings/*`.
  - Os novos tokens, a fonte e o shell (barra lateral e header) também valem para essa página, porque ela usa o `Layout` comum. Não refaça a estrutura dela.
  - Links que no protótipo abrem a Agenda ("Reservar HH:MM", blocos da Linha do dia, "Abrir agenda →", "+ Novo → Reserva") devem levar para a `/bookings` atual. Se der, abra o formulário de nova reserva (`BookingForm`) ou o detalhe (`BookingDetail`) que já existem.
  - No menu, o item continua com o nome **"Agendamentos"** e aponta para `/bookings`.

## Fidelidade
**Alta fidelidade (hi-fi).** Cores, tipografia, espaçamentos, raios e estados são finais e seguem a identidade do Grupo MK. Recrie a interface fiel ao protótipo usando as bibliotecas do projeto.

## Identidade (Grupo MK)
- **Fonte:** Montserrat, pesos 400–900. Carregue com: `https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600;1,700;1,800;1,900&display=swap`
  - **Itálico** em títulos (700–900), botões, abas, menus, badges e números de destaque.
  - **Sem itálico** em corpo de texto, células de tabela e campos de formulário.
- **Cor primária:** vermelho MK `#B80000`, hover `#9F0000` (no escuro, hover `#D11A1A`). Use só na ação principal de cada bloco, item ativo do menu, indicador "agora" e barras de destaque.
- **Logo:** "MK" em Montserrat 900 itálico, cor `#B80000`, sobre um quadrado branco com raio de 8 px. Nunca direto no fundo escuro. Substitua pelo arquivo oficial quando existir.

## Tokens de design
Os valores abaixo substituem os do `index.css` atual. As chaves de tom continuam compatíveis com `tone.*` do Tailwind.

| Token | Claro | Escuro |
|---|---|---|
| `--bg` página | `#F7F7F8` | `#0B0B0D` |
| `--surface` cards | `#FFFFFF` | `#141417` |
| `--surface-2` hover, trilhos, chips | `#F1F1F3` | `#1C1C21` |
| `--border` | `#E7E7EA` | `#26262B` |
| `--fg` texto | `#111827` | `#F3F4F6` |
| `--muted` texto secundário | `#4B5563` | `#9CA3AF` |
| `--rail` barra lateral e abas mobile | `#111827` | `#0F0F12` |
| `--rail-2` hover na barra | `#1F2937` | `#1C1C21` |
| `--rail-fg` / `--rail-muted` | `#D1D5DB` / `#9CA3AF` | `#D1D5DB` / `#8B919C` |
| `--p` primária | `#B80000` | `#B80000` |
| `--p-soft` / `--p-soft-fg` | `#FEF2F2` / `#8F0000` | `#450A0A` / `#FECACA` |
| `--link` | `#B80000` | `#F08A8A` |
| `--g-bg` / `--g-fg` sucesso, pago, livre | `#DCFCE7` / `#14532D` | `#143C26` / `#BBF7D0` |
| `--a-bg` / `--a-fg` aguardando, a receber | `#FEF3C7` / `#78350F` | `#452F08` / `#FDE68A` |
| `--r-bg` / `--r-fg` erro, atraso | `#FEE2E2` / `#7F1D1D` | `#4C1418` / `#FECACA` |
| `--s-bg` / `--s-fg` reserva online | `#E0F2FE` / `#0C4A6E` | `#0C3450` / `#BAE6FD` |
| `--i-bg` / `--i-fg` mensalista | `#E0E7FF` / `#312E81` | `#23205A` / `#C7D2FE` |
| `--n-bg` / `--n-fg` balcão, neutro | `#F3F4F6` / `#374151` | `#262E3C` / `#D1D5DB` |
| `--c2` gráfico mensalistas | `#4338CA` | `#818CF8` |
| `--c3` gráfico bar | `#9CA3AF` | `#4B5563` |
| `--shadow` | `0 1px 2px rgba(17,24,39,.05), 0 1px 3px rgba(17,24,39,.04)` | `0 1px 2px rgba(0,0,0,.4)` |

- **Raios:** 8 px em botões e campos; 10 px em chips grandes e linhas internas; 12 px em cards; 16 px em modais e sheets; pílula (999 px) em badges e filtros.
- **Espaçamento:** múltiplos de 4. Gap padrão entre blocos: 20 px. Padding dos cards: 16–20 px. Padding do `main`: 24 px 28 px no desktop e 16 px 14 px no celular (96 px embaixo por causa das abas).
- **Tipografia (sistema):**

| Uso | Estilo |
|---|---|
| Título de página | 24 px, 800, itálico |
| Título de seção | 16 px, 700, itálico |
| Corpo | 14 px, 400–600 |
| Legendas | 12 px, cor `--muted` |
| Números de KPI | 24–28 px, 800, itálico, `letter-spacing: -.02em` |
| Cabeçalho de tabela | 11 px, 600, itálico, caixa alta, `letter-spacing: .05em`, `--muted` |

- **Botões:**
  - Primário: fundo `--p`, texto branco, 600 itálico, altura 38–46 px.
  - Secundário: fundo `--surface`, borda 1 px `--border`.
  - "Selecionado" em chips e segmentos: fundo `--fg`, texto `--bg`.
- **Toggle:** 40×24 px, fundo `--p` quando ligado e `--surface-2` quando desligado. Bolinha branca de 18 px.
- **Ícones:** Lucide (já usado no projeto), 14–18 px ao lado do texto.

## Shell (Layout)
- **Desktop (≥ 880 px):** barra lateral fixa de 248 px em `--rail`, de cima para baixo:
  - logo MK, "ArenaHub" e "MK Arena";
  - seletor de arena (foto 32 px, nome, cidade, ícone `chevrons-up-down`);
  - navegação agrupada:
    - **Operação:** Hoje, Agenda, Comandas (badge com nº de comandas abertas)
    - **Pessoas:** Clientes, Mensalistas (badge vermelho com nº em atraso)
    - **Arena:** Quadras, Torneios
    - **Crescimento:** Marketing, Site da arena, Link de reserva
    - **Gestão:** Financeiro, Relatórios, Auditoria, Configurações
  - rodapé: Suporte, Ver página de reserva, cartão do usuário (abre Minha conta) e botão Sair.
  - Item ativo: fundo `--p` com texto branco. Títulos de grupo: 10,5 px, itálico, caixa alta.
- **Header (sticky):**
  - título da página e subtítulo à esquerda;
  - busca "Buscar cliente, reserva…" com ⌘K (só a partir de 1240 px);
  - pílula com relógio e clima ("14:52 · 24° · 10% chuva");
  - botões de tema e de notificações;
  - botão primário "+ Novo" com menu: Reserva, Comanda, Cliente, Mensalista.
- **Celular (< 880 px):** some a barra lateral. O header fica compacto, com o MK à esquerda. Entra uma barra de abas fixa embaixo (Hoje, Agenda, Comandas, Clientes, Mais); "Mais" abre um sheet com todos os grupos. Na versão celular dedicada, a aba central é um botão "+" vermelho flutuante.

## Telas
Nos protótipos, todas as telas ficam em `ArenaHub Redesign A.dc.html`: lógica em `renderVals()` e métodos `*Vals()`, markup em blocos `<sc-if value="{{ s.<tela> }}">`.

1. **Hoje** (`/`), substitui o Dashboard:
   - 4 KPIs: Receita de hoje, Ocupação com barra, Reservas, A receber.
   - "Quadras agora": um card por quadra. Se está em jogo, mostra cliente, horário, barra de progresso e "termina em X min". Se está livre, mostra "Livre até HH:MM" e o botão "Reservar HH:MM", que abre a Agenda com o horário preenchido.
   - "Linha do dia": quadras × horas de 07 a 23, linha vermelha no horário atual, blocos coloridos pela origem (balcão, online, mensalista). Clicar num bloco abre a reserva na Agenda.
   - "Precisa de você": pagamentos pendentes, mensalidades atrasadas, comandas antigas e confirmações. Cada item tem uma ação e some quando é resolvido.
   - "Chegando": próximas 4 reservas, com botão de check-in.
2. **Agenda** (`/bookings`). **FORA DO ESCOPO: manter a tela atual.** Descrição mantida só como referência:
   - navegação de dia (setas e faixa de 7 dias com % de ocupação);
   - visão **Dia**: grade com colunas = quadras e linhas de 56 px por hora. Passar o mouse num horário livre mostra "+ HH:MM · R$ X"; clicar abre a gaveta "Nova reserva".
   - visão **Semana**: mapa de calor de ocupação (horas × dias).
   - **Gaveta** à direita, 420 px: detalhe da reserva (status, origem, quadra, valor, pagamento, forma de pagamento, "Receber R$ X", WhatsApp, Remarcar, Cancelar). No modo nova reserva: busca de cliente com sugestões, quadra, horários livres, duração (1h, 1h30, 2h), total e "Confirmar reserva".
3. **Comandas** (`/comandas` e `/bar`), em formato de caixa com 3 colunas:
   - lista de comandas abertas e botão "Nova comanda";
   - grade de produtos com filtro por categoria (cada toque soma 1 e mostra um badge com a quantidade);
   - ticket com controles −/+, total, forma de pagamento e "Fechar e receber R$ X".
4. **Clientes** (`/clients`):
   - busca, filtros (Todos, Frequentes, Mensalistas, Inativos 30d+) e Exportar CSV;
   - tabela à esquerda; perfil fixo à direita com visitas, ticket médio, faltas, quadra favorita, total gasto, últimas reservas, WhatsApp e Reservar.
5. **Mensalistas** (`/rentals`):
   - resumo: ativos, receita prevista, em atraso;
   - filtros: Todos, Em atraso, Vence esta semana, Em dia;
   - linhas com plano, valor, vencimento e uma bolinha por mês (últimos 6). Ações: "Cobrar no WhatsApp" e "Registrar pagamento".
6. **Quadras** (`/courts`): cards com foto, modalidade, status, preço por hora, ocupação da semana com mini-gráfico, reservas do dia, nº de mensalistas, Ver agenda e Preços e horários.
7. **Torneios** (`/tournaments`):
   - lista à esquerda com status e progresso de inscrições;
   - detalhe com abas Chave / Inscritos e o botão Modo TV;
   - a chave tem colunas por fase (quartas, semifinal, final) e cartões de jogo com placar; o vencedor fica em negrito e o perdedor com 50% de opacidade.
8. **Modo TV** (`/tournaments/:id/tv`): tela cheia escura com:
   - "Agora em quadra": placar de 64 px, 900 itálico;
   - "Próximos jogos";
   - cartão vermelho com QR para reservas.
9. **Financeiro** (`/financial`):
   - períodos: Semana, Mês, Trimestre;
   - KPIs: Entradas, Saídas, Resultado com margem, A receber;
   - gráfico de barras empilhadas (Quadras `--p`, Mensalistas `--c2`, Bar `--c3`);
   - "De onde vem" com formas de pagamento e taxas;
   - tabela de despesas fixas.
10. **Relatórios** (`/reports`): KPIs (ticket médio, ocupação, taxa de faltas, clientes ativos), ocupação por quadra, origem das reservas, novos × recorrentes, mais vendidos no bar e "Quem mais falta" (selo "Pedir sinal" a partir de 3 faltas).
11. **Marketing** (`/marketing`):
    - abas Cupons, Promoções, Estatísticas;
    - Cupons: tabela com código em monoespaçada, desconto, barra de uso, validade, status e toggle;
    - Promoções: cards com tipo e escopo, dias da semana, faixa de horário e toggle.
12. **Site da arena** (`/landing-page`):
    - alterna entre Editor e Site importado; toggle Publicado / Rascunho;
    - formulário (capa, cor, diferenciais, contato) à esquerda;
    - **prévia ao vivo** à direita, que muda enquanto você digita o título e escolhe a cor.
13. **Link de reserva** (`/auto-booking`):
    - URL com Copiar e Abrir;
    - slug com validação (`^[a-z0-9-]{3,}$`) e aviso de que links antigos param de funcionar;
    - opções: auto-cadastro, cupons, sinal via PIX, aviso à arena;
    - antecedência mínima e janela de agenda;
    - QR com "Baixar cartaz A4", prévia da mensagem do WhatsApp e métrica de reservas pelo link.
14. **Auditoria** (`/audit`): filtros por tipo, linha do tempo agrupada por dia (hora, avatar, "Usuário · ação", alvo, diferença em monoespaçada e badge do tipo).
15. **Configurações** (`/settings`): abas verticais:
    - Geral
    - Horários (dias, turnos com preço, intervalo entre reservas)
    - Taxas
    - Usuários (papéis e módulos)
    - Integrações (WhatsApp, ZapSign, Google Agenda, previsão do tempo)
    - Alertas (toggles)
16. **Suporte** (`/suporte`): chamados à esquerda; conversa à direita com balões (meus em `--fg`, do suporte em `--surface-2`), anexar e enviar.
17. **Minha conta** (`/minha-conta`): dados pessoais (e-mail bloqueado), papel, Aparência (Claro / Escuro) e sessões ativas com "Encerrar".
18. **Login** (`/login`): foto à esquerda com gradiente e frase "Sua arena no ritmo do jogo."; formulário à direita. No celular, só o formulário.
19. **Página pública de reserva** (`/agendamento/:slug`):
    - capa com foto, nome, cidade e horário de funcionamento, WhatsApp e Como chegar;
    - passos: esporte → dia → horário. Os horários aparecem por quadra; os ocupados ficam riscados; selos "−25%" (promoção) e "Nobre" (horário nobre);
    - resumo fixo com nome, WhatsApp, cupom e "Confirmar reserva";
    - tela de sucesso.

**Celular** (`ArenaHub Celular.dc.html`): 5 telas em moldura de iPhone (402×874), todas com alvos de toque de 44 px ou mais: Hoje, Agenda por quadra (lista vertical), Nova reserva como sheet inferior, Comanda e Mensalistas com cobrança.

## Interações e estado
- Tema: claro / escuro guardado em `localStorage('arenahub-theme')`; reaproveite o `ui.store.ts`.
- Cada reserva tem `status` (CONFIRMED, LIVE derivado do horário atual, COMPLETED, NO_SHOW), `source` (MANUAL = Balcão, PUBLIC = Online, RENTAL = Mensalista) e `payment.status`.
- O bloco "ao vivo" é calculado no cliente com o horário de Brasília (já existe em `HeaderClock.tsx`).
- "Precisa de você" junta: reservas concluídas sem pagamento, `rentalsApi.getOverduePayments()`, comandas abertas há mais de 1h e reservas da noite sem confirmação de presença.
- Gaveta e modais: fecham ao clicar no fundo (`rgba(0,0,0,.3)`) e no X.
- Transições: só hover de cor (o padrão do Tailwind `transition-colors`). O ponto "ao vivo" pulsa com `opacity 1 → .35`, 1,6 s, infinito.

## Arquivos
- `ArenaHub Redesign A.dc.html`: protótipo completo (desktop e responsivo). Abre direto no navegador; depende de `support.js` e `arenahub-data.js`.
- `ArenaHub Celular.dc.html`: telas dedicadas ao celular; usa `ios-frame.jsx` só como moldura.
- `arenahub-data.js`: dados fictícios e formatadores `brl()` / `hm()`.
- `grupomk/public/sport/*.jpg`: fotos das modalidades (vêm do próprio repositório).

## Assets
- Fotos: `beach-tennis.jpg`, `futevolei.jpg` e `volei-de-areia.jpg`, de `grupomk/public/sport/` no repositório.
- Ícones: Lucide (`lucide-react` no app; `lucide-static` no protótipo).
- Placeholders listrados (foto de capa, logo, QR code) indicam conteúdo que vem do usuário ou é gerado pelo sistema.
