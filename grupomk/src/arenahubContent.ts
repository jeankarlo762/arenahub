// ============================================================
// ArenaHub — conteúdo detalhado da aba dedicada (portado da landing page
// original do ArenaHub, que passou a viver só dentro do site do Grupo MK).
// ============================================================

export const PROBLEMS = [
  'Dois times confirmados no mesmo horário',
  'Cliente que "confirmou" pelo WhatsApp e não apareceu',
  'Comanda perdida no fim da noite agitada',
  'Agenda que só você entende — e para quando você some',
];

export const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Cadastre suas quadras',
    description: 'Configure cada quadra, modalidade, horários disponíveis e preços. Leva menos de 10 minutos.',
  },
  {
    step: '02',
    title: 'Compartilhe o link de reserva',
    description: 'Seu cliente acessa, escolhe o horário e reserva sozinho — sem precisar de app, só o navegador.',
  },
  {
    step: '03',
    title: 'Acompanhe tudo em tempo real',
    description: 'Agenda, caixa e financeiro sempre atualizados no painel. Você decide com dados, não com intuição.',
  },
];

export const FEATURES = [
  { icon: 'Calendar', title: 'Agendamento', description: 'Agenda visual por quadra, sem conflito de horário — bloqueio automático de dois times no mesmo lugar.' },
  { icon: 'Receipt', title: 'Comandas', description: 'Consumo do bar lançado e fechado em segundos, direto do celular, sem papel.' },
  { icon: 'DollarSign', title: 'Financeiro', description: 'Entradas, saídas e quem não pagou, na hora — exporta pra planilha quando precisar prestar contas.' },
  { icon: 'BarChart2', title: 'Relatórios', description: 'Ocupação e faturamento por quadra e horário, pra decidir preço e promoção com dado, não achismo.' },
  { icon: 'UtensilsCrossed', title: 'Lanchonete e Bar', description: 'Produtos com preço, foto e estoque, integrados à mesma comanda do cliente.' },
  { icon: 'CalendarCheck', title: 'Agendamento automático', description: 'Link público da arena — o cliente reserva sozinho, sem passar pelo WhatsApp.' },
  { icon: 'MessageCircle', title: 'Notificação WhatsApp', description: 'Confirmação da reserva cai automaticamente no WhatsApp do cliente, com quadra, dia, horário e valor.' },
  { icon: 'Repeat', title: 'Mensalistas', description: 'Horário fixo, cobrança recorrente e aviso automático de quem está em atraso.' },
  { icon: 'Users', title: 'Gestão de clientes', description: 'Histórico, contato e frequência de cada cliente — pra saber quem é fiel e quem some.' },
  { icon: 'Tag', title: 'Marketing e cupons', description: 'Cupons de desconto e promoções por turno pra lotar os horários mais fracos da agenda.' },
] as const;

export const BENEFITS = [
  {
    icon: 'TrendingUp',
    stat: '+65%',
    statLabel: 'de faturamento médio',
    title: 'Mais dinheiro entrando',
    description: 'Quadra vazia é prejuízo. Com agendamento online 24h, o cliente reserva às 23h de sábado sem te chamar — e a agenda amanhece cheia.',
  },
  {
    icon: 'Clock',
    stat: '3h/dia',
    statLabel: 'economizadas na operação',
    title: 'Seu tempo de volta',
    description: 'Chega de confirmar reserva no WhatsApp, anotar comanda em papel e fechar caixa no chute. O sistema faz isso — você foca no que importa.',
  },
  {
    icon: 'Users',
    stat: '+89%',
    statLabel: 'de confirmação de agendamento',
    title: 'Horário que não vira prejuízo',
    description: 'Toda reserva fica registrada e o horário ocupado some na hora — acabou o double booking e o buraco na agenda por esquecimento.',
  },
];

export const FAQ_ITEMS = [
  {
    question: 'Precisa instalar algum aplicativo?',
    answer: 'Não. O MK Arena roda 100% no navegador — tanto para você no painel quanto para seus clientes na hora de reservar.',
  },
  {
    question: 'Funciona no celular?',
    answer: 'Sim. O sistema é totalmente responsivo — você gerencia pelo celular e seus clientes reservam pelo celular deles.',
  },
  {
    question: 'Meus clientes precisam criar conta para reservar?',
    answer: 'Não. O cliente acessa o link, escolhe o horário e confirma com dados mínimos — sem criar conta ou baixar nada.',
  },
  {
    question: 'Como funciona o modelo de cobrança?',
    answer: 'Mensalidade recorrente, sem fidelidade — você pode cancelar quando quiser após o período inicial. Fale com a gente pra saber o que se aplica ao seu caso.',
  },
];
