// ============================================================
// ArenaHub — Conteúdo centralizado
// Edite aqui para atualizar textos, placeholders e dados.
// ============================================================

export const LINKS = {
  whatsapp: 'https://wa.me/5548991221256?text=Ol%C3%A1!%20Tenho%20interesse%20no%20ArenaHub.',
  contact: 'contato@mksistemas.com.br',
  instagram: '@mksistemas.com.br',
};

export const SOCIAL_PROOF = [
  { value: 'Menos', label: 'tempo perdido confirmando por WhatsApp' },
  { value: 'Mais', label: 'controle da agenda e do caixa' },
  { value: 'Menos', label: 'reserva esquecida e no-show' },
];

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
  {
    icon: 'Calendar',
    title: 'Agendamento',
    description: 'Agenda visual por quadra, sem conflito de horário.',
    explanation: 'Cada quadra tem sua própria grade de horários, com status colorido (livre, ocupado, alugado) atualizado na hora. Marca um horário e o ArenaHub bloqueia automaticamente qualquer conflito — sem dois times confirmados no mesmo lugar.',
    preview: 'agenda',
  },
  {
    icon: 'Receipt',
    title: 'Comandas',
    description: 'Consumo na mesa lançado e fechado em segundos.',
    explanation: 'Abre uma comanda por cliente ou por quadra, lança os produtos do bar direto do celular e fecha a conta no cartão, PIX ou dinheiro. Tudo cai automaticamente no financeiro — sem papel, sem esquecer de cobrar.',
    preview: 'receipt',
  },
  {
    icon: 'DollarSign',
    title: 'Financeiro',
    description: 'Entradas, saídas e quem não pagou, na hora.',
    explanation: 'Painel com o total do período, o que já entrou, o que está pendente e o número de transações — filtrável por dia, semana, mês ou por origem (quadra, bar, mensalista). Exporta pra planilha quando precisar prestar contas.',
    preview: 'finance',
  },
  {
    icon: 'BarChart2',
    title: 'Relatórios',
    description: 'Ocupação e faturamento pra decidir com dados.',
    explanation: 'Veja qual quadra fatura mais, qual horário lota primeiro e como o caixa se comportou nos últimos dias. Decide preço, horário nobre e promoção com número, não com achismo.',
    preview: 'reports',
  },
  {
    icon: 'UtensilsCrossed',
    title: 'Lanchonete e Bar',
    description: 'Comandas do bar integradas ao caixa. Fecha tudo junto, sem erro.',
    explanation: 'Cadastra os produtos com preço e foto, controla o estoque e lança tudo na mesma comanda do cliente. Na hora de fechar, o bar já está somado com a quadra — um único pagamento, sem conta perdida no fim da noite.',
    preview: 'bar',
  },
  {
    icon: 'CalendarCheck',
    title: 'Agendamento automático',
    description: 'Cliente reserva sozinho pelo link, sem precisar te chamar.',
    explanation: 'Você compartilha um link único da sua arena. O cliente escolhe quadra, dia e horário livre, confirma os dados e pronto — a reserva cai direto na sua agenda, sem passar pelo WhatsApp.',
    preview: 'booking',
  },
  {
    icon: 'MessageCircle',
    title: 'Notificação WhatsApp',
    description: 'Cliente recebe a confirmação da reserva direto no WhatsApp, na hora.',
    explanation: 'Assim que a reserva é feita (por você ou pelo link público), o cliente recebe a confirmação automaticamente no WhatsApp — com quadra, dia, horário e valor. Menos "vai que ele esquece", menos no-show.',
    preview: 'whatsapp',
  },
  {
    icon: 'Repeat',
    title: 'Mensalistas',
    description: 'Horário fixo, cobrança recorrente e controle de quem pagou a mensalidade.',
    explanation: 'Cadastra o cliente fixo com dia e horário da semana, valor da mensalidade e vencimento. O ArenaHub avisa quem está em atraso — sem precisar abrir uma planilha pra lembrar quem já pagou.',
    preview: 'rentals',
  },
  {
    icon: 'Users',
    title: 'Gestão de clientes',
    description: 'Histórico, contatos e frequência de cada cliente.',
    explanation: 'Cada cliente vira um cadastro com telefone, histórico de reservas e frequência. Serve pra identificar quem some, quem é fiel e pra quem vale a pena mandar uma promoção.',
    preview: 'clients',
  },
  {
    icon: 'Tag',
    title: 'Marketing e cupons',
    description: 'Cupons de desconto e promoções por dia ou horário pra lotar sua agenda.',
    explanation: 'Cria cupons de desconto pro link público e promoções por turno (ex.: 20% na quadra de terça à tarde). O cliente digita o cupom na hora de reservar e o desconto entra automaticamente no total.',
    preview: 'coupons',
  },
] as const;

export const BENEFITS = [
  {
    icon: 'TrendingUp',
    stat: '+35%',
    statLabel: 'de faturamento médio',
    title: 'Mais dinheiro entrando',
    description: 'Quadra vazia é prejuízo. Com agendamento online 24h, seu cliente reserva às 23h de sábado sem precisar te chamar — e você acorda com a agenda cheia.',
  },
  {
    icon: 'Clock',
    stat: '3h/dia',
    statLabel: 'economizadas na operação',
    title: 'Seu tempo de volta',
    description: 'Chega de confirmar reserva no WhatsApp, anotar comanda em papel e fechar caixa na base do chute. O sistema faz tudo isso. Você foca no que importa.',
  },
  {
    icon: 'Users',
    stat: '38%',
    statLabel: 'menos no-show',
    title: 'Horário que não vira prejuízo',
    description: 'Sem registro, cliente esquece. Com o sistema, toda reserva fica registrada e o horário ocupado some na hora — acabou o double booking e o buraco na agenda.',
  },
];

export const TESTIMONIALS = [
  {
    name: 'Dono de arena',
    arena: 'Beach tennis',
    text: '"Antes eu vivia no WhatsApp confirmando horário. Com o agendamento automático, o cliente reserva sozinho e eu só apareço pra abrir a quadra."',
  },
  {
    name: 'Gestora de quadras',
    arena: 'Futebol society',
    text: '"O controle financeiro mudou a rotina. O sistema mostra quem pagou e quem não pagou — sem constrangimento, sem esquecimento."',
  },
  {
    name: 'Administrador de arena',
    arena: 'Poliesportiva',
    text: '"Depois que passamos a registrar toda reserva no sistema, o no-show caiu bastante e a quadra ficou mais cheia."',
  },
  {
    name: 'Responsável por espaço esportivo',
    arena: 'Beach tennis',
    text: '"A comanda integrada ao caixa foi o que eu mais precisava. Acabou o problema de comanda perdida no fim da noite — tudo fecha certinho."',
  },
  {
    name: 'Proprietário de arena',
    arena: 'Futebol society',
    text: '"A implantação foi rápida e logo minha equipe não precisava mais ficar no celular gerenciando reserva."',
  },
  {
    name: 'Gestor de clube esportivo',
    arena: 'Modalidades variadas',
    text: '"O relatório de ocupação ajudou a enxergar horários que pareciam fracos mas só estavam mal divulgados. Hoje esses horários enchem."',
  },
];

export const FAQ_ITEMS = [
  {
    question: 'Precisa instalar algum aplicativo?',
    answer: 'Não. O ArenaHub roda 100% no navegador — tanto para você no painel quanto para seus clientes na hora de reservar. Sem download, sem instalação.',
  },
  {
    question: 'Funciona no celular?',
    answer: 'Sim. O sistema é totalmente responsivo. Você gerencia a arena pelo celular e seus clientes reservam pelo celular deles.',
  },
  {
    question: 'Meus clientes precisam criar conta para reservar?',
    answer: 'Não. Com o agendamento automático, o cliente acessa, escolhe o horário e confirma com dados mínimos — sem precisar criar conta ou baixar nada.',
  },
  {
    question: 'Como funciona o controle financeiro?',
    answer: 'Cada reserva e consumo de comanda fica registrado no sistema. Você vê em tempo real o que entrou, o que está pendente e o histórico de pagamentos por cliente.',
  },
  {
    question: 'Como funciona o modelo de cobrança?',
    answer: 'Trabalhamos com uma mensalidade recorrente. As condições de implantação (configuração inicial, onboarding e treinamento da equipe) variam conforme o plano — consulte nosso time pra saber o que se aplica ao seu caso. Sem fidelidade — você pode cancelar quando quiser após o período inicial.',
  },
  {
    question: 'Consigo migrar minha agenda atual para o sistema?',
    answer: 'Sim. Nossa equipe te ajuda a importar sua agenda durante o onboarding. Você não começa do zero.',
  },
];
