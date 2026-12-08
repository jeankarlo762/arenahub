# ArenaHub — Funcionalidades e Roadmap

Documento de referência das funcionalidades presentes no sistema e sugestões de evolução.
Última atualização: junho/2026.

---

## ✅ Funcionalidades presentes

### Acesso e conta
- **Multi-arena (multi-tenant):** cada arena tem seus próprios dados isolados.
- **Perfis de acesso:** Administrador e Operador. A administração das arenas fica no módulo ArenaHub do CRM MK.
- **Login seguro:** autenticação com JWT e sessão persistente.
- **Recuperação de senha:** via código enviado por SMS.
- **Modo escuro / claro.**
- **Menu lateral em grupos que abrem e fecham** (Principal, Operação, Pessoas, Arena, Crescimento, Gestão, Ajuda), cada um com sua cor; o grupo da página atual abre sozinho e o sistema lembra quais ficaram abertos. *(novo)*
- **Configurações → Estabelecimento:** logo da arena; **Aparência** com as cores da arena no sistema (temas prontos, "Usar as cores da logo", ajuste de cada cor, prévia ao vivo nos modos claro e escuro e correção automática de leitura: texto sobre a cor, links e item selecionado do menu sempre legíveis); horário em que a arena abre e fecha (limite da agenda, no painel e no link público) e duração única de cada agendamento para todas as quadras. *(novo)*
- **Configurações → Geral** lista todas as opções liga/desliga de uma vez, separadas por módulo. *(novo)*
- **PWA:** instala como aplicativo no celular e no computador.

### Quadras
- Cadastro de quadras (modalidade, capacidade, preço por horário, duração do slot, foto, descrição).
- Configuração de horários de funcionamento por dia da semana.
- Ativar/desativar quadras.

### Agendamentos
- Lista com filtros (cliente, data de criação, quadra, status).
- **Ordenação:** por data de criação (mais recente), crescente e decrescente. *(novo)*
- Visão em **calendário** por quadra.
- **Histórico** de agendamentos concluídos com exportação em **CSV**.
- Controle de status: Confirmado, Concluído, Cancelado, Não compareceu.
- Registro de pagamento por agendamento (dinheiro, cartão, PIX, transferência).
- Prevenção de conflito de horário e double booking.

### Agendamento automático (link público)
- Página pública onde o cliente reserva sozinho, sem app e sem criar conta.
- Consulta de disponibilidade em tempo real.
- **Pagamento pelo link público (Pix):** ao clicar em "Pagar e Reservar" abre o pagamento com QR Code e copia e cola do sinal (% em Configurações → Financeiro). O código vale 5 minutos (horário fica guardado); expirou, "Gerar novo código". Dois modos em Configurações → Financeiro → "Como confirmar o pagamento":
  - **Automático (Asaas):** a cobrança é criada na conta Asaas do próprio dono (API key dele) e a reserva só é criada quando o Asaas confirma que o Pix caiu (webhook cadastrado sozinho ao conectar + conferência na API do Asaas). "Já paguei" só confere — clicar sem pagar não reserva. Pix pago com o horário já ocupado é estornado automaticamente.
  - **Manual (chave Pix):** Pix estático na chave do dono, sem taxa; a reserva é criada quando o cliente clica em "Pagamento realizado" e o dono confere no extrato.
  Liga em Configurações → Geral → Link público → "Realizar pagamentos pelo link público". *(novo)*
- **Notificação automática no WhatsApp** ao confirmar a reserva. *(mensagem personalizável)*
- **Auto-cadastro do cliente** na plataforma ao agendar. *(novo)*

### Clientes
- Cadastro com nome, sobrenome e telefone.
- Busca por nome ou telefone.
- Histórico do cliente: agendamentos, consumo no bar e total gasto.

### Mensalistas *(antes "Locação")*
- Cadastro de clientes recorrentes com horário fixo.
- Planos (mensal, trimestral, semestral, anual ou personalizado) e recorrência diária/mensal.
- Controle de mensalidades e pagamentos, com alerta de mensalidade em atraso.
- Relatório de mensalistas ativos/inativos e receita estimada.

### Bar / Lanchonete
- Cadastro de produtos e categorias, com preço de custo e venda.
- Comandas por cliente/mesa, integradas ao caixa.
- Registro de transações e pagamentos parciais.

### Torneios
- Criação de torneios (individual, duplas ou times).
- Chaveamento automático e visualização em bracket.
- **Modo TV** para exibição em telão.
- Times, jogadores e pontuação configurável.

### Financeiro
- Entradas e saídas por origem (Quadras, Bar, Mensalistas).
- Configuração de taxas por método de pagamento.
- Controle do que foi pago e do que está pendente.

### Relatórios
- Receita diária.
- Ocupação e faturamento por origem.
- Ranking de produtos do bar e de quadras com mais mensalistas.

### Administração e suporte
- **Auditoria:** trilha de todas as ações (criação, edição, exclusão).
- **Suporte:** abertura de tickets com anexo, direto da plataforma.
- **Integrações:** conexão do WhatsApp via QR Code (Baileys) e editor da mensagem de confirmação.
- **Branding:** cor primária, logo e nome de exibição por arena.
- **Administração das arenas (no CRM MK, módulo ArenaHub):** gestão de arenas e módulos, usuários, auditoria global, alertas, segurança (master key) e integrações globais; o suporte às arenas é atendido no Suporte do CRM.
- **Conformidade LGPD:** política de privacidade, termos de uso e banner de consentimento.

---

## 💡 Sugestões de novas funcionalidades

### Reduzir faltas e aumentar ocupação
- **Lembrete automático no WhatsApp** algumas horas antes do horário (reduz no-show).
- **Confirmação de presença** pelo WhatsApp (botão "Vou / Não vou").
- **Fila de espera** para horários lotados — avisa o cliente quando vagar.
- **Recuperação de clientes inativos:** alerta de quem não reserva há X dias + mensagem automática.
- **Relatório de no-show por cliente**, com opção de exigir sinal de quem falta muito.

### Pagamentos
- **Pagamento online no agendamento automático** (PIX/cartão) — cobrança de sinal ou valor total antecipado.
- **Cobrança automática de mensalistas** (link de pagamento recorrente) + aviso de vencimento.
- **Comprovante/recibo** enviado por WhatsApp após o pagamento.
- **Painel de inadimplência** consolidado.

### Relacionamento com o cliente
- **Programa de fidelidade / pontos** por reservas e consumo.
- **Cupons e promoções por horário** (ex.: happy hour em horários vazios).
- **Aniversariantes do mês** (informativo) + mensagem automática de parabéns.
- **Avaliação pós-jogo (NPS)** para medir satisfação.

### Operação
- **Notificação ao dono** a cada nova reserva pelo link público.
- **Check-in por QR Code** na entrada da arena.
- **Controle de estoque do bar** com alerta de baixo estoque.
- **Gestão de aulas/professores** (agenda de aulinhas, turmas e planos).
- **Integração com Google Calendar / agenda do celular.**
- **Emissão de nota fiscal (NFC-e).**

### Informativos e painéis
- **Metas mensais** e comparativo mês a mês no Dashboard.
- **Horários de pico** (mapa de calor de ocupação por dia/hora).
- **DRE simplificado** (receita, custo, lucro) no financeiro.
- **Exportação de clientes** em CSV.
- **Resumo diário automático** enviado ao dono no WhatsApp (reservas, caixa, pendências).

---

> Priorização sugerida (maior impacto x menor esforço):
> 1. Lembrete + confirmação de presença no WhatsApp
> 2. Notificação ao dono a cada nova reserva
> 3. Pagamento online / sinal no agendamento automático
> 4. Cobrança automática e painel de inadimplência de mensalistas
